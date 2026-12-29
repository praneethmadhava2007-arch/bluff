// Authoritative BLUFF match state machine. Implements spec §2–§7.
import type {
  Card, DealingView, DiscardView, GamePhase, GameResult, GameSettings, GameView, LogEntry, Rank, RevealView, SeatControl, SeatView,
} from '../../../shared/src/types';
import {
  AI_TAKEOVER_ALLOWED, DEAL_TOTAL_MS, MAX_DISCARD, PLAYERS, RANK_NAME, RANK_PLURAL, RECONNECT_SECONDS, REVEAL_MS, nextRank,
} from '../../../shared/src/rules';
import { cryptoRng, deal, sortHand, type Rng } from './deck';
import { chooseAiDiscard } from './ai';
import { computeResults } from './scoring';

export interface SeatInit { playerId: string; name: string; avatar: number }

interface Seat extends SeatInit {
  index: number;
  hand: Card[];
  challengesLeft: number;
  control: SeatControl;
  connected: boolean;
  exited: boolean;
  forfeited: boolean;
  pendingReturn: boolean;
  reconnectDeadline: number | null;
  humanTurns: number;
  aiTurns: number;
  timesCaught: number;
  takeovers: { at: number; until: number | null; reason: 'disconnect' | 'exit' }[];
}

interface Discard {
  seat: number;
  cards: Card[];
  rank: Rank;
  challengeable: boolean;
  final: boolean;
  timeout: boolean;
}

export interface GameOptions {
  onChange: () => void;
  onEnd: (result: GameResult) => void;
  onLog?: (entry: LogEntry) => void;
  rng?: Rng;
  aiDelayMs?: () => number;
  revealMs?: number;
  startingSeat?: number;
  hands?: Card[][]; // for tests
  /** How long the dealing phase lasts before the first turn. Default DEAL_TOTAL_MS; 0 skips it (tests). */
  dealMs?: number;
}

type Err = string | null;

export class Game {
  readonly seats: Seat[];
  readonly settings: GameSettings;
  phase: GamePhase = 'dealing';
  dealing: DealingView | null = null;
  private readonly firstSeat: number;
  private dealTimer: NodeJS.Timeout | null = null;
  /** Cards the current player has highlighted (validated, own cards only). Used if their timer runs out. */
  private selection = new Map<number, string[]>();
  /** The discard the server submitted on a timeout, so a DISCARD press racing it is not applied twice. */
  private lastAutoDiscard: { seat: number; turn: number } | null = null;
  currentTurn: number | null = null;
  requiredRank: Rank = 1;
  pile: Card[] = [];
  lastDiscard: Discard | null = null;
  reveal: RevealView | null = null;
  deadline: number | null = null;
  result: GameResult | null = null;
  turnNumber = 0;
  private log: LogEntry[] = [];
  private logId = 0;
  private turnTimer: NodeJS.Timeout | null = null;
  private aiTimer: NodeJS.Timeout | null = null;
  private revealTimer: NodeJS.Timeout | null = null;
  private reconnectTimers = new Map<number, NodeJS.Timeout>();
  private rng: Rng;
  private opts: GameOptions;

  constructor(players: SeatInit[], settings: GameSettings, opts: GameOptions) {
    if (players.length !== PLAYERS) throw new Error('BLUFF requires exactly four players');
    this.settings = settings;
    this.opts = opts;
    this.rng = opts.rng ?? cryptoRng;
    // The first player to act also receives the first card of the deal.
    this.firstSeat = opts.startingSeat ?? this.rng(PLAYERS);
    const hands = opts.hands ?? deal(this.rng, this.firstSeat);
    this.seats = players.map((p, i) => ({
      ...p,
      index: i,
      hand: sortHand(hands[i]),
      challengesLeft: settings.challenges,
      control: 'human',
      connected: true,
      exited: false,
      forfeited: false,
      pendingReturn: false,
      reconnectDeadline: null,
      humanTurns: 0,
      aiTurns: 0,
      timesCaught: 0,
      takeovers: [],
    }));
  }

  /**
   * Begins the match: a dealing phase (cards are already dealt server-side; clients animate it),
   * then the first turn. Nobody can play or challenge until dealing finishes.
   */
  start() {
    this.requiredRank = 1;
    const dealMs = this.opts.dealMs ?? DEAL_TOTAL_MS;
    if (dealMs <= 0) return this.beginPlay();
    this.phase = 'dealing';
    this.currentTurn = null;
    this.dealing = { startedAt: Date.now(), totalMs: dealMs, firstSeat: this.firstSeat };
    this.deadline = this.dealing.startedAt + dealMs;
    this.addLog('system', 'Shuffling and dealing 13 cards to each player…');
    this.dealTimer = setTimeout(() => {
      this.dealTimer = null;
      this.beginPlay();
    }, dealMs);
    this.opts.onChange();
  }

  private beginPlay() {
    if (this.phase === 'ended') return;
    this.dealing = null;
    this.phase = 'turn';
    this.currentTurn = this.seats[this.firstSeat].forfeited ? this.nextActive(this.firstSeat) : this.firstSeat;
    this.addLog('system', `${this.seats[this.currentTurn].name} starts. First rank: Aces.`);
    this.schedule();
    this.opts.onChange();
  }

  // ───────────────────────────── Player actions ─────────────────────────────

  discard(seatIdx: number, cardIds: string[], timeout = false): Err {
    if (this.phase !== 'turn') return 'You can’t play right now';
    if (this.currentTurn !== seatIdx) return 'It’s not your turn';
    const seat = this.seats[seatIdx];
    const unique = [...new Set(cardIds)];
    if (unique.length < 1 || unique.length > MAX_DISCARD) return 'Select between 1 and 4 cards';
    const cards = unique.map((id) => seat.hand.find((c) => c.id === id));
    if (cards.some((c) => !c)) return 'You don’t hold those cards';

    this.selection.delete(seatIdx);

    // Completing this discard closes the previous discard's challenge window (§3.2).
    if (this.lastDiscard) this.lastDiscard.challengeable = false;

    seat.hand = seat.hand.filter((c) => !unique.includes(c.id));
    this.pile.push(...(cards as Card[]));
    if (seat.control === 'ai') seat.aiTurns++;
    else seat.humanTurns++;
    this.turnNumber++;

    const final = seat.hand.length === 0;
    this.lastDiscard = { seat: seatIdx, cards: cards as Card[], rank: this.requiredRank, challengeable: true, final, timeout };
    const n = unique.length;
    this.addLog(
      'play',
      `${seat.name}${timeout ? ' (timed out)' : ''} played ${n} × ${n === 1 ? RANK_NAME[this.requiredRank] : RANK_PLURAL[this.requiredRank]}${final ? ' — last cards!' : ''}`,
    );
    this.requiredRank = nextRank(this.requiredRank); // §2.3 each completed discard advances the rank

    // §7.3 returning player resumes control after the AI completes its current turn.
    if (seat.pendingReturn) this.restoreHuman(seat);

    if (final) {
      this.phase = 'finalWindow';
      this.currentTurn = null;
      if (!this.anyoneCanChallenge()) {
        this.finish(seatIdx);
        return null;
      }
    } else {
      this.currentTurn = this.nextActive(seatIdx);
    }
    this.schedule();
    this.opts.onChange();
    return null;
  }

  /**
   * Records the player's highlighted cards during their own turn. Only the current human player may
   * set it, with 0–4 distinct cards they actually hold.
   */
  select(seatIdx: number, cardIds: string[]): Err {
    if (this.phase !== 'turn' || this.currentTurn !== seatIdx) return 'It’s not your turn';
    const seat = this.seats[seatIdx];
    if (seat.control !== 'human') return 'Your seat is AI-controlled';
    const unique = [...new Set(cardIds)];
    if (unique.length > MAX_DISCARD) return 'Select between 1 and 4 cards';
    if (!unique.every((id) => seat.hand.some((c) => c.id === id))) return 'You don’t hold those cards';
    if (unique.length === 0) this.selection.delete(seatIdx);
    else this.selection.set(seatIdx, unique);
    return null;
  }

  /**
   * A DISCARD press. `turn` is the turn number the player saw; if the server already submitted this
   * player's selection on timeout for that same turn, the press is acknowledged without a second discard.
   */
  requestDiscard(seatIdx: number, cardIds: string[], turn?: number): Err {
    const a = this.lastAutoDiscard;
    if (turn !== undefined && a && a.seat === seatIdx && a.turn === turn) return null;
    return this.discard(seatIdx, cardIds);
  }

  challenge(seatIdx: number): Err {
    const err = this.challengeError(seatIdx);
    if (err) return err;
    const ld = this.lastDiscard!;
    const challenger = this.seats[seatIdx];
    const challenged = this.seats[ld.seat];
    const truthful = ld.cards.every((c) => c.rank === ld.rank); // §2.5
    const taker = truthful ? challenger : challenged;
    const pileCount = this.pile.length;

    ld.challengeable = false;
    taker.hand = sortHand([...taker.hand, ...this.pile]);
    this.pile = [];

    let nextTurn: number | null;
    let winner: number | null = null;
    if (!truthful) {
      // §3.3 challenger keeps their opportunity and takes the next turn.
      // Caught bluff: the challenger plays the SAME rank again (the discard didn't stand, so the
      // advance made when it was played is undone). A truthful discard keeps the advanced rank.
      challenged.timesCaught++;
      nextTurn = seatIdx;
      this.requiredRank = ld.rank;
      this.addLog('challenge', `${challenger.name} called BLUFF on ${challenged.name} — caught! ${challenged.name} takes ${pileCount} cards.`);
    } else {
      // §3.4 challenger takes the pile and loses one opportunity; normal turn sequence continues.
      challenger.challengesLeft--;
      this.addLog('challenge', `${challenger.name} called BLUFF on ${challenged.name} — it was the truth. ${challenger.name} takes ${pileCount} cards.`);
      if (ld.final) {
        winner = ld.seat; // §5.2 truthful final discard wins
        nextTurn = null;
      } else {
        nextTurn = this.currentTurn ?? this.nextActive(ld.seat);
      }
    }

    this.reveal = {
      challenger: seatIdx, challenged: ld.seat, cards: ld.cards, rank: ld.rank, truthful, taker: taker.index, pileCount,
    };
    this.phase = 'reveal';
    this.deadline = null;
    this.clearTurnTimers();
    this.revealTimer = setTimeout(() => {
      this.revealTimer = null;
      this.reveal = null;
      if (winner !== null) return this.finish(winner);
      this.phase = 'turn';
      this.currentTurn = nextTurn;
      this.schedule();
      this.opts.onChange();
    }, this.opts.revealMs ?? REVEAL_MS);
    this.opts.onChange();
    return null;
  }

  challengeError(seatIdx: number): Err {
    if (this.phase !== 'turn' && this.phase !== 'finalWindow') return 'No discard can be challenged right now';
    const ld = this.lastDiscard;
    if (!ld || !ld.challengeable) return 'The challenge window has closed';
    if (ld.seat === seatIdx) return 'You can’t challenge your own discard';
    const s = this.seats[seatIdx];
    if (s.forfeited || s.exited) return 'You are no longer in this match';
    if (s.control !== 'human') return 'Your seat is AI-controlled';
    if (s.challengesLeft <= 0) return 'You have no challenges left'; // §3.5
    return null;
  }

  // ───────────────────────────── Connection & exits ─────────────────────────────

  /** Returns false when the player may not reclaim the seat. */
  setConnected(seatIdx: number, connected: boolean): boolean {
    const seat = this.seats[seatIdx];
    if (this.phase === 'ended') return true;
    if (seat.exited || seat.forfeited) return !connected ? true : false;
    if (connected) {
      const t = this.reconnectTimers.get(seatIdx);
      if (t) clearTimeout(t);
      this.reconnectTimers.delete(seatIdx);
      if (!seat.connected) {
        this.selection.delete(seatIdx);
        seat.connected = true;
        seat.reconnectDeadline = null;
        if (seat.control === 'ai') {
          if (this.currentTurn === seatIdx && this.phase === 'turn') seat.pendingReturn = true;
          else this.restoreHuman(seat);
        } else {
          this.addLog('system', `${seat.name} reconnected.`);
        }
        this.opts.onChange();
      }
      return true;
    }
    if (!seat.connected) return true;
    seat.connected = false;
    seat.pendingReturn = false;
    if (seat.control === 'ai') return true; // already AI-controlled, nothing to wait for
    seat.reconnectDeadline = Date.now() + RECONNECT_SECONDS * 1000;
    this.addLog('system', `${seat.name} disconnected — ${RECONNECT_SECONDS}s to reconnect.`);
    this.reconnectTimers.set(
      seatIdx,
      setTimeout(() => this.reconnectExpired(seatIdx), RECONNECT_SECONDS * 1000),
    );
    this.opts.onChange();
    return true;
  }

  /** Voluntary exit (§6.1 forfeits in Ranked; §6.2/§6.3 immediate AI takeover, no rejoin). */
  exit(seatIdx: number): Err {
    if (this.phase === 'ended') return null;
    const seat = this.seats[seatIdx];
    if (seat.exited || seat.forfeited) return null;
    const t = this.reconnectTimers.get(seatIdx);
    if (t) clearTimeout(t);
    this.reconnectTimers.delete(seatIdx);
    seat.exited = true;
    seat.connected = false;
    seat.pendingReturn = false;
    seat.reconnectDeadline = null;
    if (!AI_TAKEOVER_ALLOWED[this.settings.mode]) {
      this.forfeit(seatIdx, `${seat.name} left the match and forfeited.`);
    } else {
      this.takeover(seat, 'exit');
    }
    this.opts.onChange();
    return null;
  }

  /** True while at least one seat is a human who is present or may still come back. */
  hasHumans(): boolean {
    return this.seats.some((s) => !s.forfeited && !s.exited && (s.control === 'human' || !s.connected));
  }

  destroy() {
    this.clearTurnTimers();
    if (this.dealTimer) clearTimeout(this.dealTimer);
    this.dealTimer = null;
    if (this.revealTimer) clearTimeout(this.revealTimer);
    this.reconnectTimers.forEach((t) => clearTimeout(t));
    this.reconnectTimers.clear();
  }

  // ───────────────────────────── Views ─────────────────────────────

  viewFor(seatIdx: number, roomCode: string): GameView {
    const seats: SeatView[] = this.seats.map((s) => ({
      index: s.index,
      playerId: s.playerId,
      name: s.name,
      avatar: s.avatar,
      cardCount: s.hand.length,
      challengesLeft: s.challengesLeft,
      control: s.control,
      connected: s.connected,
      forfeited: s.forfeited,
      exited: s.exited,
      reconnectDeadline: s.reconnectDeadline,
    }));
    const ld: DiscardView | null = this.lastDiscard
      ? {
          seat: this.lastDiscard.seat,
          count: this.lastDiscard.cards.length,
          rank: this.lastDiscard.rank,
          challengeable: this.lastDiscard.challengeable,
          final: this.lastDiscard.final,
          timeout: this.lastDiscard.timeout,
        }
      : null;
    return {
      roomCode,
      settings: this.settings,
      phase: this.phase,
      you: seatIdx,
      seats,
      hand: this.seats[seatIdx].hand, // only ever the viewer's own cards
      currentTurn: this.currentTurn,
      requiredRank: this.requiredRank,
      pileCount: this.pile.length,
      lastDiscard: ld,
      deadline: this.deadline,
      serverNow: Date.now(),
      reveal: this.reveal,
      canChallenge: this.challengeError(seatIdx) === null,
      log: this.log.slice(-30),
      result: this.result,
      turnNumber: this.turnNumber,
      dealing: this.dealing,
    };
  }

  // ───────────────────────────── Internals ─────────────────────────────

  private schedule() {
    this.clearTurnTimers();
    if (this.phase === 'turn' && this.currentTurn !== null) {
      this.deadline = Date.now() + this.settings.turnSeconds * 1000;
      this.turnTimer = setTimeout(() => this.onTurnTimeout(), this.settings.turnSeconds * 1000);
      if (this.seats[this.currentTurn].control === 'ai') this.scheduleAi();
    } else if (this.phase === 'finalWindow') {
      // The final discard has no "next discard" to close its window, so it gets one full turn-length window.
      this.deadline = Date.now() + this.settings.turnSeconds * 1000;
      this.turnTimer = setTimeout(() => this.onFinalWindowExpired(), this.settings.turnSeconds * 1000);
    } else {
      this.deadline = null;
    }
  }

  private scheduleAi() {
    if (this.aiTimer) clearTimeout(this.aiTimer);
    const delay = this.opts.aiDelayMs ? this.opts.aiDelayMs() : 900 + this.rng(1600);
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      const idx = this.currentTurn;
      if (this.phase !== 'turn' || idx === null) return;
      const seat = this.seats[idx];
      if (seat.control !== 'ai') return;
      const ids = chooseAiDiscard({
        hand: seat.hand,
        requiredRank: this.requiredRank,
        pileCount: this.pile.length,
        opponentCounts: this.seats.filter((s) => s.index !== idx && !s.forfeited).map((s) => s.hand.length),
        timesCaught: seat.timesCaught,
      }, this.rng);
      this.discard(idx, ids);
    }, delay);
  }

  private clearTurnTimers() {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    if (this.aiTimer) clearTimeout(this.aiTimer);
    this.turnTimer = null;
    this.aiTimer = null;
  }

  /**
   * Turn timer expired (server-side, once per turn: the timer is cleared whenever the turn ends).
   * - Cards highlighted (validated selection, re-checked against the hand): discard exactly those.
   * - Nothing highlighted: discard 4 random cards from the player's own hand, or all of them if fewer
   *   than 4 remain (§4.2).
   * Either way the discard is face down and challengeable, and the next player's turn starts.
   */
  private onTurnTimeout() {
    this.turnTimer = null;
    const idx = this.currentTurn;
    if (this.phase !== 'turn' || idx === null) return;
    const seat = this.seats[idx];
    const picked = (this.selection.get(idx) ?? []).filter((id) => seat.hand.some((c) => c.id === id));
    this.selection.delete(idx);
    this.lastAutoDiscard = { seat: idx, turn: this.turnNumber };

    if (picked.length > 0) {
      this.discard(idx, picked, true);
      return;
    }
    if (seat.control === 'ai') {
      // Safety net only: the AI normally acts well before the timer.
      this.discard(idx, chooseAiDiscard({
        hand: seat.hand, requiredRank: this.requiredRank, pileCount: this.pile.length,
        opponentCounts: this.seats.filter((s) => s.index !== idx && !s.forfeited).map((s) => s.hand.length),
        timesCaught: seat.timesCaught,
      }, this.rng), true);
      return;
    }
    // No selection: 4 random cards from this player's remaining hand (all of them if fewer remain).
    const pool = seat.hand.map((c) => c.id);
    const random: string[] = [];
    const n = Math.min(MAX_DISCARD, pool.length);
    while (random.length < n) random.push(pool.splice(this.rng(pool.length), 1)[0]);
    this.discard(idx, random, true);
  }

  private onFinalWindowExpired() {
    this.turnTimer = null;
    if (this.phase !== 'finalWindow' || !this.lastDiscard) return;
    this.lastDiscard.challengeable = false;
    this.finish(this.lastDiscard.seat);
  }

  private reconnectExpired(seatIdx: number) {
    this.reconnectTimers.delete(seatIdx);
    const seat = this.seats[seatIdx];
    if (seat.connected || seat.exited || seat.forfeited || this.phase === 'ended') return;
    seat.reconnectDeadline = null;
    if (!AI_TAKEOVER_ALLOWED[this.settings.mode]) {
      this.forfeit(seatIdx, `${seat.name} did not reconnect and forfeited.`);
    } else {
      this.takeover(seat, 'disconnect');
    }
    this.opts.onChange();
  }

  private takeover(seat: Seat, reason: 'disconnect' | 'exit') {
    if (seat.control === 'ai') return;
    seat.control = 'ai';
    seat.takeovers.push({ at: Date.now(), until: null, reason });
    this.addLog('system', `${seat.name} is now controlled by AI.`);
    if (this.phase === 'turn' && this.currentTurn === seat.index) this.scheduleAi();
  }

  private restoreHuman(seat: Seat) {
    seat.control = 'human';
    seat.pendingReturn = false;
    const t = seat.takeovers[seat.takeovers.length - 1];
    if (t && t.until === null) t.until = Date.now();
    this.addLog('system', `${seat.name} is back in control.`);
  }

  private forfeit(seatIdx: number, message: string) {
    const seat = this.seats[seatIdx];
    seat.forfeited = true;
    seat.connected = false;
    this.addLog('system', message);
    const active = this.seats.filter((s) => !s.forfeited);
    if (active.length === 1) return this.finish(active[0].index);
    if (this.phase === 'finalWindow' && this.lastDiscard?.seat === seatIdx) {
      this.phase = 'turn';
      this.currentTurn = this.nextActive(seatIdx);
      this.schedule();
    } else if (this.phase === 'turn' && this.currentTurn === seatIdx) {
      this.currentTurn = this.nextActive(seatIdx);
      this.schedule();
    }
  }

  private nextActive(from: number): number {
    for (let i = 1; i <= PLAYERS; i++) {
      const idx = (from + i) % PLAYERS;
      if (!this.seats[idx].forfeited) return idx;
    }
    return from;
  }

  private anyoneCanChallenge(): boolean {
    const ld = this.lastDiscard;
    if (!ld) return false;
    return this.seats.some((s) => s.index !== ld.seat && !s.forfeited && !s.exited && s.control === 'human' && s.challengesLeft > 0);
  }

  private finish(winner: number) {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    this.currentTurn = null;
    this.deadline = null;
    this.reveal = null;
    this.destroy();
    const rows = computeResults(
      this.settings.mode,
      this.seats.map((s) => ({
        index: s.index, name: s.name, avatar: s.avatar, hand: s.hand, forfeited: s.forfeited,
        aiControlled: s.control === 'ai', humanTurns: s.humanTurns, aiTurns: s.aiTurns,
      })),
      winner,
    );
    this.result = { winner, rows };
    this.addLog('win', `${this.seats[winner].name} wins!`);
    this.opts.onChange();
    this.opts.onEnd(this.result);
  }

  private addLog(kind: LogEntry['kind'], text: string) {
    const entry = { id: ++this.logId, kind, text };
    this.log.push(entry);
    this.opts.onLog?.(entry);
    if (this.log.length > 60) this.log.shift();
  }
}
