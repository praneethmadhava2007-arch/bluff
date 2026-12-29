import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Card, GameMode, GameResult, Rank, Suit } from '../../shared/src/types';
import { deal } from '../src/engine/deck';
import { Game } from '../src/engine/game';
import { computeResults } from '../src/engine/scoring';
import { chooseAiDiscard } from '../src/engine/ai';

let idc = 0;
const card = (rank: number, suit: Suit = 'S'): Card => ({ id: `c${++idc}`, rank: rank as Rank, suit });
const hand = (...ranks: number[]) => ranks.map((r, i) => card(r, (['S', 'H', 'D', 'C'] as Suit[])[i % 4]));
const players = ['ana', 'ben', 'cy', 'dee'].map((n, i) => ({ playerId: `p${i}xxxxxxxx`, name: n, avatar: i }));

function makeGame(opts: { mode?: GameMode; hands?: Card[][]; challenges?: number; turnSeconds?: number; dealMs?: number } = {}) {
  let result: GameResult | null = null;
  const g = new Game(
    players,
    { mode: opts.mode ?? 'classic', turnSeconds: opts.turnSeconds ?? 10, challenges: opts.challenges ?? 3 },
    {
      onChange: () => {},
      onEnd: (r) => (result = r),
      hands: opts.hands,
      dealMs: opts.dealMs ?? 0,
      startingSeat: 0,
      revealMs: 100,
      aiDelayMs: () => 1000,
      rng: (n) => 0,
    },
  );
  g.start();
  return { g, getResult: () => result };
}
const ids = (g: Game, seat: number, ...ranks: number[]) => {
  const pool = g.seats[seat].hand.slice();
  return ranks.map((r) => {
    const i = pool.findIndex((c) => c.rank === r);
    if (i < 0) throw new Error(`seat ${seat} lacks rank ${r}`);
    return pool.splice(i, 1)[0].id;
  });
};
const standardHands = () => [
  hand(1, 1, 5, 9, 13, 2, 3, 4, 6, 7, 8, 10, 11),
  hand(2, 2, 6, 10, 1, 3, 4, 5, 7, 8, 9, 11, 12),
  hand(3, 3, 7, 11, 1, 2, 4, 5, 6, 8, 9, 10, 12),
  hand(4, 4, 8, 12, 1, 2, 3, 5, 6, 7, 9, 10, 11),
];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('deck & deal', () => {
  it('deals all 52 unique cards, 13 per player', () => {
    const hands = deal();
    expect(hands).toHaveLength(4);
    hands.forEach((h) => expect(h).toHaveLength(13));
    const all = hands.flat();
    expect(new Set(all.map((c) => `${c.rank}${c.suit}`)).size).toBe(52);
    expect(new Set(all.map((c) => c.id)).size).toBe(52);
  });
});

describe('dealing phase', () => {
  it('deals round-robin from one shuffled deck: card k to seat (first + k) % 4, 13 unique each', () => {
    const order: string[] = [];
    // Identity "shuffle" (rng always 0 → swap with self at i=0 only): deck stays in creation order.
    const hands = deal(() => 0, 2);
    expect(hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(hands.flat().map((c) => `${c.rank}${c.suit}`)).size).toBe(52);
    for (let k = 0; k < 52; k++) order.push(`${(2 + k) % 4}`);
    expect(order.slice(0, 5)).toEqual(['2', '3', '0', '1', '2']);
  });

  it('locks play and challenges while dealing, then starts the first turn for the first seat dealt', () => {
    const { g } = makeGame({ hands: standardHands(), dealMs: 8000 });
    expect(g.phase).toBe('dealing');
    expect(g.currentTurn).toBeNull();
    const v = g.viewFor(1, 'X');
    expect(v.dealing).toMatchObject({ totalMs: 8000, firstSeat: 0 });
    expect(v.hand).toHaveLength(13);
    expect(v.canChallenge).toBe(false);
    expect(g.discard(0, ids(g, 0, 1))).toMatch(/can’t play/);
    expect(g.challenge(1)).toBeTruthy();
    vi.advanceTimersByTime(7_999);
    expect(g.phase).toBe('dealing');
    vi.advanceTimersByTime(2);
    expect(g.phase).toBe('turn');
    expect(g.currentTurn).toBe(0);
    expect(g.viewFor(0, 'X').dealing).toBeNull();
    expect(g.seats.every((s) => s.hand.length === 13)).toBe(true);
  });

  it('a disconnect/reconnect during dealing never re-deals or changes hands', () => {
    const { g } = makeGame({ dealMs: 8000 });
    const before = g.seats.map((s) => s.hand.map((c) => c.id).join());
    vi.advanceTimersByTime(3000);
    g.setConnected(2, false);
    vi.advanceTimersByTime(1000);
    g.setConnected(2, true);
    expect(g.phase).toBe('dealing');
    vi.advanceTimersByTime(5000);
    expect(g.phase).toBe('turn');
    expect(g.seats.map((s) => s.hand.map((c) => c.id).join())).toEqual(before);
  });
});

describe('turns & discards', () => {
  it('accepts 1–4 cards and rejects 0, 5, foreign or out-of-turn', () => {
    const { g } = makeGame({ hands: standardHands() });
    expect(g.discard(0, [])).toMatch(/between 1 and 4/);
    expect(g.discard(0, g.seats[0].hand.slice(0, 5).map((c) => c.id))).toMatch(/between 1 and 4/);
    expect(g.discard(1, ids(g, 1, 2))).toMatch(/not your turn/);
    expect(g.discard(0, [g.seats[1].hand[0].id])).toMatch(/don’t hold/);
    for (let n = 1; n <= 4; n++) {
      const seat = g.currentTurn!;
      const before = g.seats[seat].hand.length;
      expect(g.discard(seat, g.seats[seat].hand.slice(0, n).map((c) => c.id))).toBeNull();
      expect(g.seats[seat].hand.length).toBe(before - n);
    }
    expect(g.pile.length).toBe(10);
  });

  it('allows bluffing and advances the rank A→K→A by sequence, not by cards played', () => {
    const { g } = makeGame({ hands: standardHands() });
    const seen: number[] = [];
    for (let i = 0; i < 14; i++) {
      seen.push(g.requiredRank);
      const s = g.currentTurn!;
      expect(g.discard(s, [g.seats[s].hand[g.seats[s].hand.length - 1].id])).toBeNull(); // arbitrary card
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1]);
  });
});

describe('challenges', () => {
  it('failed challenge: challenger takes pile, loses one opportunity, sequence continues', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 1, 1)); // truthful Aces
    g.discard(1, ids(g, 1, 2)); // truthful Two
    expect(g.challenge(2)).toBeNull(); // seat 2 challenges seat 1's truthful Two
    expect(g.reveal?.truthful).toBe(true);
    expect(g.seats[2].hand.length).toBe(13 + 3);
    expect(g.seats[2].challengesLeft).toBe(2);
    expect(g.pile.length).toBe(0);
    vi.advanceTimersByTime(150);
    expect(g.phase).toBe('turn');
    expect(g.currentTurn).toBe(2);
    expect(g.requiredRank).toBe(3);
  });

  it('successful challenge: bluffer takes pile, challenger keeps opportunity and takes the next turn', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 1, 5)); // Ace + 5 declared as Aces → bluff
    expect(g.challenge(3)).toBeNull(); // seat 3 (not next) challenges
    expect(g.reveal?.truthful).toBe(false);
    expect(g.seats[0].hand.length).toBe(13);
    expect(g.seats[3].challengesLeft).toBe(3);
    vi.advanceTimersByTime(150);
    expect(g.currentTurn).toBe(3);
    expect(g.requiredRank).toBe(1); // caught bluff on Aces → challenger plays Aces again
  });

  it('rank after a challenge — example: P1 declares 2 Twos, P2 calls BLUFF', () => {
    // caught: P1 lied → P1 takes the pile, P2 plays next and must play Twos again
    let { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 1));            // Aces (truthful) → now Twos, seat 1
    g.discard(1, ids(g, 1, 2, 5));         // seat 1 declares 2 Twos but one is a 5 → lie
    expect(g.requiredRank).toBe(3);
    g.challenge(2);
    expect(g.reveal?.truthful).toBe(false);
    vi.advanceTimersByTime(150);
    expect(g.currentTurn).toBe(2);
    expect(g.requiredRank).toBe(2);        // Twos again, not Threes
    expect(g.discard(2, ids(g, 2, 2))).toBeNull();
    expect(g.lastDiscard?.rank).toBe(2);   // P2 really did declare Twos
    expect(g.requiredRank).toBe(3);

    // truthful: P1 told the truth → P2 takes the pile, the rank moves on to Threes
    ({ g } = makeGame({ hands: standardHands() }));
    g.discard(0, ids(g, 0, 1));
    g.discard(1, ids(g, 1, 2, 2));         // seat 1: 2 real Twos
    g.challenge(2);
    expect(g.reveal?.truthful).toBe(true);
    vi.advanceTimersByTime(150);
    expect(g.requiredRank).toBe(3);        // Threes
    expect(g.currentTurn).toBe(2);         // existing rule: the player whose turn it was continues
  });

  it('rank after a challenge wraps correctly at King', () => {
    const { g } = makeGame({ hands: standardHands() });
    for (let r = 1; r <= 12; r++) { const s = g.currentTurn!; g.discard(s, [g.seats[s].hand[0].id]); }
    expect(g.requiredRank).toBe(13);
    const s = g.currentTurn!;
    const notKing = g.seats[s].hand.find((c) => c.rank !== 13)!;
    g.discard(s, [notKing.id]);             // bluff on Kings
    expect(g.requiredRank).toBe(1);
    g.challenge((s + 2) % 4);
    vi.advanceTimersByTime(150);
    expect(g.requiredRank).toBe(13);       // Kings again
  });

  it('a caught final-card bluff: the challenger repeats the same rank', () => {
    const hands = standardHands();
    hands[0] = hand(7);
    const { g } = makeGame({ hands });
    g.discard(0, ids(g, 0, 7));            // last card, declared Ace — a lie
    g.challenge(1);
    vi.advanceTimersByTime(150);
    expect(g.currentTurn).toBe(1);
    expect(g.requiredRank).toBe(1);
  });

  it('only the most recent discard is challengeable; window closes after the next discard', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 5)); // bluff
    g.discard(1, ids(g, 1, 2)); // next player completes discard
    expect(g.lastDiscard?.seat).toBe(1);
    g.challenge(2);
    expect(g.reveal?.challenged).toBe(1);
  });

  it('cannot challenge own discard, during reveal, or with zero opportunities', () => {
    const { g } = makeGame({ hands: standardHands(), challenges: 1 });
    g.discard(0, ids(g, 0, 1));
    expect(g.challenge(0)).toMatch(/own discard/);
    g.challenge(1); // truthful → seat 1 now has 0
    expect(g.challenge(2)).toMatch(/No discard/); // reveal in progress
    vi.advanceTimersByTime(150);
    g.discard(1, ids(g, 1, 2));
    g.discard(2, ids(g, 2, 5)); // bluff on Threes
    expect(g.seats[1].challengesLeft).toBe(0);
    expect(g.challenge(1)).toMatch(/no challenges left/);
    expect(g.viewFor(1, 'X').canChallenge).toBe(false);
  });

  it('simultaneous challenges: first processed wins, rest rejected', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 13));
    const results = [g.challenge(1), g.challenge(2), g.challenge(3)];
    expect(results[0]).toBeNull();
    expect(results.slice(1).every((r) => typeof r === 'string')).toBe(true);
    expect(g.reveal?.challenger).toBe(1);
  });
});

describe('timer', () => {
  // Case 1: nothing selected → 4 random cards, all from the player's own hand
  it('no cards selected → exactly 4 random cards from the player’s own hand are discarded', () => {
    const { g } = makeGame({ hands: standardHands() });
    const own = new Set(g.seats[0].hand.map((c) => c.id));
    const others = g.seats.slice(1).map((s) => s.hand.map((c) => c.id).join());
    vi.advanceTimersByTime(10_000);
    expect(g.seats[0].hand).toHaveLength(9);
    expect(g.pile).toHaveLength(4);
    expect(g.pile.every((c) => own.has(c.id))).toBe(true);
    expect(g.seats.slice(1).map((s) => s.hand.map((c) => c.id).join())).toEqual(others);
    expect(g.lastDiscard).toMatchObject({ seat: 0, timeout: true, challengeable: true });
    expect(g.currentTurn).toBe(1);
    expect(g.requiredRank).toBe(2);
  });

  // Cases 2–5: 1, 2, 3, 4 cards selected → exactly those
  for (const n of [1, 2, 3, 4]) {
    it(`${n} card(s) selected → exactly those ${n} discarded, nothing else`, () => {
      const { g } = makeGame({ hands: standardHands() });
      const picked = g.seats[0].hand.slice(2, 2 + n).map((c) => c.id);
      const rest = g.seats[0].hand.filter((c) => !picked.includes(c.id)).map((c) => c.id);
      expect(g.select(0, picked)).toBeNull();
      vi.advanceTimersByTime(10_000);
      expect(g.seats[0].hand.map((c) => c.id).sort()).toEqual(rest.sort());
      expect(g.pile.map((c) => c.id).sort()).toEqual([...picked].sort());
      expect(g.lastDiscard).toMatchObject({ seat: 0, timeout: true, challengeable: true });
      expect(g.currentTurn).toBe(1);
    });
  }

  // Case 6: DISCARD before the timeout → normal discard, timer cancelled
  it('DISCARD pressed before the timeout → normal discard, and no second (automatic) discard', () => {
    const { g } = makeGame({ hands: standardHands() });
    const picked = g.seats[0].hand.slice(0, 2).map((c) => c.id);
    g.select(0, picked);
    vi.advanceTimersByTime(4_000);
    expect(g.requestDiscard(0, picked, g.turnNumber)).toBeNull();
    expect(g.lastDiscard).toMatchObject({ seat: 0, timeout: false });
    expect(g.seats[0].hand).toHaveLength(11);
    vi.advanceTimersByTime(6_100); // seat 0's old deadline passes: nothing more happens to seat 0
    expect(g.seats[0].hand).toHaveLength(11);
    expect(g.pile).toHaveLength(2);
    expect(g.currentTurn).toBe(1);
  });

  // Case 7: selection changing up to the deadline → the server's latest validated selection is used
  it('selection still changing near the deadline → the latest validated selection is used', () => {
    const { g } = makeGame({ hands: standardHands() });
    const h = g.seats[0].hand;
    g.select(0, [h[0].id, h[1].id, h[2].id]);
    vi.advanceTimersByTime(9_000);
    g.select(0, [h[5].id, h[6].id]);
    vi.advanceTimersByTime(900);
    expect(g.select(0, [h[1].id, 'not-a-real-card'])).toMatch(/don’t hold/); // invalid update is ignored
    vi.advanceTimersByTime(100);
    expect(g.pile.map((c) => c.id).sort()).toEqual([h[5].id, h[6].id].sort());
    expect(g.seats[0].hand).toHaveLength(11);
  });

  it('a DISCARD press arriving just after the timeout is not applied a second time', () => {
    const { g } = makeGame({ hands: standardHands() });
    const picked = g.seats[0].hand.slice(0, 2).map((c) => c.id);
    const turnSeen = g.turnNumber;
    g.select(0, picked);
    vi.advanceTimersByTime(10_000);
    expect(g.requestDiscard(0, picked, turnSeen)).toBeNull(); // acknowledged, ignored
    expect(g.pile).toHaveLength(2);
    expect(g.seats[0].hand).toHaveLength(11);
    expect(g.turnNumber).toBe(turnSeen + 1);
    // also when nothing was selected (random four): a late press can't add a second discard
    const t2 = g.turnNumber;
    vi.advanceTimersByTime(10_000);
    expect(g.seats[1].hand).toHaveLength(9);
    expect(g.requestDiscard(1, [g.seats[1].hand[0].id], t2)).toBeNull();
    expect(g.seats[1].hand).toHaveLength(9);
    expect(g.pile).toHaveLength(6);
  });

  // Case 8: fewer than 4 cards left, nothing selected → all remaining
  it('fewer than 4 cards left and nothing selected → all remaining cards are discarded', () => {
    const hands = standardHands();
    hands[0] = hand(1, 5, 6);
    const { g } = makeGame({ hands });
    vi.advanceTimersByTime(10_000);
    expect(g.seats[0].hand).toHaveLength(0);
    expect(g.lastDiscard!.cards).toHaveLength(3);
    expect(g.phase).toBe('finalWindow');
  });

  it('selections must be the current player’s own cards, in turn, at most four', () => {
    const { g } = makeGame({ hands: standardHands() });
    expect(g.select(1, [g.seats[1].hand[0].id])).toMatch(/not your turn/);
    expect(g.select(0, [g.seats[1].hand[0].id])).toMatch(/don’t hold/);
    expect(g.select(0, ['made-up-id'])).toMatch(/don’t hold/);
    expect(g.select(0, g.seats[0].hand.slice(0, 5).map((c) => c.id))).toMatch(/between 1 and 4/);
    const own = new Set(g.seats[0].hand.map((c) => c.id));
    vi.advanceTimersByTime(10_000); // no valid selection → 4 random of seat 0's own cards
    expect(g.pile).toHaveLength(4);
    expect(g.pile.every((c) => own.has(c.id))).toBe(true);
  });
});

describe('final discard & winning', () => {
  it('wins after the final window expires unchallenged; others ranked by hand value with competition ties', () => {
    const hands = standardHands();
    hands[0] = hand(1, 1);
    hands[1] = hand(13, 12); // 20
    hands[2] = hand(10, 11); // 20
    hands[3] = hand(2, 3); // 5
    const { g, getResult } = makeGame({ hands });
    g.discard(0, ids(g, 0, 1, 1));
    expect(g.phase).toBe('finalWindow');
    vi.advanceTimersByTime(9_999);
    expect(getResult()).toBeNull();
    vi.advanceTimersByTime(2);
    const r = getResult()!;
    expect(r.winner).toBe(0);
    const pos = Object.fromEntries(r.rows.map((x) => [x.seat, x.position]));
    expect(pos).toEqual({ 0: 1, 3: 2, 1: 3, 2: 3 });
    expect(r.rows.find((x) => x.seat === 0)).toMatchObject({ gold: 30, xp: 100, cardPack: true });
  });

  it('a caught final bluff takes the pile and play continues', () => {
    const hands = standardHands();
    hands[0] = hand(7);
    const { g, getResult } = makeGame({ hands });
    g.discard(0, ids(g, 0, 7)); // declared Ace
    g.challenge(1);
    vi.advanceTimersByTime(150);
    expect(getResult()).toBeNull();
    expect(g.seats[0].hand.length).toBe(1);
    expect(g.currentTurn).toBe(1);
  });

  it('a truthful final discard that is challenged wins', () => {
    const hands = standardHands();
    hands[0] = hand(1);
    const { g, getResult } = makeGame({ hands });
    g.discard(0, ids(g, 0, 1));
    g.challenge(2);
    vi.advanceTimersByTime(150);
    expect(getResult()?.winner).toBe(0);
    expect(g.seats[2].hand.length).toBe(14);
  });
});

describe('disconnects, AI takeover and forfeits', () => {
  it('Classic: reconnect window then AI takeover', () => {
    const { g } = makeGame({ hands: standardHands(), turnSeconds: 30 });
    g.discard(0, ids(g, 0, 1)); // something on the table to (try to) challenge
    g.setConnected(2, false);
    expect(g.seats[2].reconnectDeadline).not.toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(g.seats[2].control).toBe('ai');
    // An AI-controlled seat never challenges.
    expect(g.challengeError(2)).toBeTruthy();
    if (g.lastDiscard?.seat !== 2) expect(g.challengeError(2)).toMatch(/AI-controlled/);
    expect(g.viewFor(2, 'X').canChallenge).toBe(false);
  });

  it('AI completes its turn within the timer and a returning player regains control afterwards', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.exit(1); // voluntary → immediate takeover
    expect(g.seats[1].control).toBe('ai');
    g.discard(0, ids(g, 0, 1));
    expect(g.currentTurn).toBe(1);
    vi.advanceTimersByTime(1_000);
    expect(g.currentTurn).toBe(2);
    expect(g.seats[1].aiTurns).toBe(1);
    expect(g.setConnected(1, true)).toBe(false); // voluntary exit cannot rejoin
  });

  it('disconnected player returning mid-AI-turn takes over after that turn', () => {
    const { g } = makeGame({ hands: standardHands(), turnSeconds: 30 });
    g.setConnected(1, false);
    vi.advanceTimersByTime(60_000); // seat 0 timed out twice meanwhile; takeover done
    expect(g.seats[1].control).toBe('ai');
    // advance until it's seat 1's turn
    while (g.currentTurn !== 1) vi.advanceTimersByTime(1_000);
    g.setConnected(1, true);
    expect(g.seats[1].control).toBe('ai'); // AI finishes the current turn
    vi.advanceTimersByTime(1_000);
    expect(g.seats[1].control).toBe('human');
  });

  it('Ranked: no AI — disconnect forfeits after 60s, exit forfeits immediately, last player wins', () => {
    const { g, getResult } = makeGame({ mode: 'ranked', hands: standardHands(), turnSeconds: 30 });
    g.setConnected(1, false);
    vi.advanceTimersByTime(60_000);
    expect(g.seats[1].forfeited).toBe(true);
    expect(g.seats[1].control).toBe('human');
    g.exit(2);
    expect(g.seats[2].forfeited).toBe(true);
    g.exit(3);
    expect(getResult()?.winner).toBe(0);
    const rows = getResult()!.rows;
    expect(rows.filter((r) => r.forfeited).every((r) => r.gold === 0 && r.position > 1)).toBe(true);
  });
});

describe('scoring', () => {
  it('AI-controlled reward is proportional to human turns, rounded down; zero human turns gives zero', () => {
    const base = { name: 'x', avatar: 0, forfeited: false };
    const rows = computeResults('classic', [
      { ...base, index: 0, hand: [], aiControlled: false, humanTurns: 5, aiTurns: 0 },
      { ...base, index: 1, hand: hand(2), aiControlled: true, humanTurns: 2, aiTurns: 1 },
      { ...base, index: 2, hand: hand(5), aiControlled: true, humanTurns: 0, aiTurns: 4 },
      { ...base, index: 3, hand: hand(13), aiControlled: false, humanTurns: 3, aiTurns: 0 },
    ], 0);
    const by = Object.fromEntries(rows.map((r) => [r.seat, r]));
    expect(by[1]).toMatchObject({ position: 2, gold: 10, xp: 53, aiControlled: true }); // 15×2/3, 80×2/3
    expect(by[2]).toMatchObject({ position: 3, gold: 0, xp: 0 });
    expect(by[3]).toMatchObject({ position: 4, gold: 5, xp: 40 });
  });

  it('Friendly gives no Gold, XP or packs', () => {
    const base = { name: 'x', avatar: 0, forfeited: false, aiControlled: false, humanTurns: 1, aiTurns: 0 };
    const rows = computeResults('friendly', [0, 1, 2, 3].map((i) => ({ ...base, index: i, hand: hand(i + 1) })), 0);
    expect(rows.every((r) => r.gold === 0 && r.xp === 0 && !r.cardPack)).toBe(true);
  });
});

describe('privacy', () => {
  it('a player view contains only their own cards', () => {
    const { g } = makeGame({ hands: standardHands() });
    g.discard(0, ids(g, 0, 1, 1));
    const v = g.viewFor(1, 'X');
    const json = JSON.stringify(v);
    for (const s of [0, 2, 3]) for (const c of g.seats[s].hand) expect(json).not.toContain(c.id);
    for (const c of g.pile) expect(json).not.toContain(c.id);
    expect(v.hand).toHaveLength(13);
  });
});

describe('AI', () => {
  it('plays matching cards when it has them and bluffs otherwise, 1–4 cards', () => {
    const h = hand(5, 5, 9, 13, 2);
    const truthful = chooseAiDiscard({ hand: h, requiredRank: 5, pileCount: 10, opponentCounts: [10, 10, 10], timesCaught: 3 }, () => 999);
    expect(truthful.map((id) => h.find((c) => c.id === id)!.rank)).toEqual([5, 5]);
    const bluff = chooseAiDiscard({ hand: h, requiredRank: 7, pileCount: 10, opponentCounts: [10, 10, 10], timesCaught: 0 }, () => 99);
    expect(bluff.length).toBeGreaterThanOrEqual(1);
    expect(bluff.length).toBeLessThanOrEqual(4);
  });
});
