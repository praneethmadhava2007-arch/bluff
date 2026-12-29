import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
  ClientToServer, GameMode, GameSettings, LobbyView, Profile, QueueView, ServerToClient,
} from '../../../shared/src/types';
import {
  AVATAR_COUNT, DEFAULT_CHALLENGES, DEFAULT_TURN_SECONDS, FRIENDLY_CHALLENGE_OPTIONS, FRIENDLY_TIMER_OPTIONS, PLAYERS,
  USERNAME_RE,
} from '../../../shared/src/rules';
import { Game, type GameOptions } from '../engine/game';
import { log } from '../logger';

type IO = Server<ClientToServer, ServerToClient>;
type Sock = Socket<ClientToServer, ServerToClient>;

export interface Player {
  id: string;
  token: string;
  profile: Profile | null;
  socketId: string | null;
  roomCode: string | null;
  queue: 'ranked' | 'classic' | null;
  lobbyDropTimer: NodeJS.Timeout | null;
  /** Pending in-match "went offline" broadcast; cancelled if the player is back within the grace period. */
  offlineTimer: NodeJS.Timeout | null;
}

export interface Room {
  code: string;
  mode: GameMode;
  settings: GameSettings;
  hostId: string;
  members: string[]; // lobby order
  ready: Set<string>;
  game: Game | null;
  seatOf: Map<string, number>;
  /** players still looking at this room's match (or results) */
  viewers: Set<string>;
  cleanupTimer: NodeJS.Timeout | null;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOBBY_DROP_MS = 30_000;
const RESULTS_TTL_MS = 10 * 60_000;
const STALE_PLAYER_MS = 15 * 60_000;
const PRESENCE_GRACE_MS = 2_000;

export class RoomManager {
  players = new Map<string, Player>();
  rooms = new Map<string, Room>();
  queues: Record<'ranked' | 'classic', string[]> = { ranked: [], classic: [] };

  constructor(private io: IO, private gameOptions: Partial<GameOptions> = {}, private presenceGraceMs = PRESENCE_GRACE_MS) {}

  // ───────────────────────────── identity ─────────────────────────────

  hello(socket: Sock, playerId: string, token: string): Player | string {
    if (typeof playerId !== 'string' || typeof token !== 'string' || playerId.length < 8 || token.length < 16) {
      return 'Invalid session';
    }
    let p = this.players.get(playerId);
    if (p && p.token !== token) return 'Session rejected';
    if (!p) {
      p = { id: playerId, token, profile: null, socketId: null, roomCode: null, queue: null, lobbyDropTimer: null, offlineTimer: null };
      this.players.set(playerId, p);
    }
    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      old?.emit('notice', { text: 'You opened BLUFF somewhere else.', tone: 'error' });
      old?.disconnect(true);
    }
    p.socketId = socket.id;
    socket.data.playerId = p.id;
    if (p.lobbyDropTimer) clearTimeout(p.lobbyDropTimer);
    p.lobbyDropTimer = null;
    // Back within the grace period (page refresh, brief network blip): others never saw them go offline.
    if (p.offlineTimer) clearTimeout(p.offlineTimer);
    p.offlineTimer = null;

    // Re-sync: reconnect to an active room / match.
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    if (room) {
      if (room.game && room.viewers.has(p.id)) {
        const seat = room.seatOf.get(p.id)!;
        const ok = room.game.setConnected(seat, true);
        if (!ok) {
          room.viewers.delete(p.id);
          p.roomCode = null;
          this.sendHome(p);
        } else {
          this.emitGame(room);
          if (room.mode === 'friendly') this.emitLobby(room);
        }
      } else {
        this.emitLobby(room);
      }
    } else {
      p.roomCode = null;
    }
    return p;
  }

  disconnect(socket: Sock) {
    const p = this.byId(socket.data.playerId);
    if (!p || p.socketId !== socket.id) return;
    p.socketId = null;
    this.leaveQueue(p);
    // Forget guests who stay offline with nothing in progress.
    setTimeout(() => {
      if (!p.socketId && !p.roomCode && this.players.get(p.id) === p) this.players.delete(p.id);
    }, STALE_PLAYER_MS);
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    if (!room) return;
    if (room.game && room.viewers.has(p.id) && room.game.phase !== 'ended') {
      // Server-authoritative presence: broadcast "offline" only if the player hasn't reconnected
      // within a short grace period, so a refresh or momentary blip doesn't flash red for everyone.
      const game = room.game;
      const seat = room.seatOf.get(p.id)!;
      if (p.offlineTimer) clearTimeout(p.offlineTimer);
      p.offlineTimer = setTimeout(() => {
        p.offlineTimer = null;
        if (!p.socketId && room.game === game) game.setConnected(seat, false);
      }, this.presenceGraceMs);
      return;
    }
    if (!room.game || room.game.phase === 'ended') {
      // In a lobby: hold the seat briefly so a page refresh doesn't lose it.
      this.emitLobby(room);
      p.lobbyDropTimer = setTimeout(() => {
        p.lobbyDropTimer = null;
        if (!p.socketId && p.roomCode === room.code) this.leaveRoom(p);
      }, LOBBY_DROP_MS);
    }
  }

  setProfile(p: Player, profile: Profile): string | null {
    if (!profile || typeof profile.name !== 'string') return 'Invalid profile';
    const name = profile.name.trim();
    if (!USERNAME_RE.test(name)) return 'Username must be 3–16 letters, numbers or underscores';
    const avatar = Number.isInteger(profile.avatar) ? Math.abs(profile.avatar) % AVATAR_COUNT : 0;
    if (p.roomCode || p.queue) return 'You can’t change your profile during a match';
    const lower = name.toLowerCase();
    for (const other of this.players.values()) {
      const active = !!other.socketId || !!other.roomCode;
      if (other.id !== p.id && active && other.profile && other.profile.name.toLowerCase() === lower) {
        return 'That username is taken';
      }
    }
    p.profile = { name, avatar };
    return null;
  }

  // ───────────────────────────── friendly rooms ─────────────────────────────

  createRoom(p: Player): string | null {
    if (!p.profile) return 'Set up your profile first';
    if (p.roomCode || p.queue) return 'You’re already in a room or queue';
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    const room: Room = {
      code,
      mode: 'friendly',
      settings: { mode: 'friendly', turnSeconds: DEFAULT_TURN_SECONDS, challenges: DEFAULT_CHALLENGES },
      hostId: p.id,
      members: [p.id],
      ready: new Set(),
      game: null,
      seatOf: new Map(),
      viewers: new Set(),
      cleanupTimer: null,
    };
    this.rooms.set(code, room);
    p.roomCode = code;
    this.emitLobby(room);
    return null;
  }

  joinRoom(p: Player, rawCode: string): string | null {
    if (!p.profile) return 'Set up your profile first';
    if (p.roomCode || p.queue) return 'You’re already in a room or queue';
    const code = String(rawCode ?? '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room || room.mode !== 'friendly') return 'Room not found';
    if (room.game && room.game.phase !== 'ended') return 'That match has already started'; // §6.3 no mid-match joins
    if (room.members.length >= PLAYERS) return 'Room is full';
    room.members.push(p.id);
    p.roomCode = code;
    this.emitLobby(room);
    return null;
  }

  leaveRoom(p: Player): string | null {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    p.roomCode = null;
    if (!room) return null;
    if (room.game && room.viewers.has(p.id) && room.game.phase !== 'ended') {
      room.game.exit(room.seatOf.get(p.id)!);
    }
    room.viewers.delete(p.id);
    room.members = room.members.filter((id) => id !== p.id);
    room.ready.delete(p.id);
    this.sendHome(p);
    if (room.members.length === 0 && room.viewers.size === 0) return this.closeRoom(room), null;
    if (room.hostId === p.id && room.members.length > 0) {
      // §6.3 host authority transfers to another connected player.
      room.hostId = room.members.find((id) => this.byId(id)?.socketId) ?? room.members[0];
    }
    this.emitLobby(room);
    return null;
  }

  setReady(p: Player, ready: boolean): string | null {
    const room = this.lobbyRoom(p);
    if (typeof room === 'string') return room;
    if (ready) room.ready.add(p.id);
    else room.ready.delete(p.id);
    this.emitLobby(room);
    return null;
  }

  updateSettings(p: Player, turnSeconds: number, challenges: number): string | null {
    const room = this.lobbyRoom(p);
    if (typeof room === 'string') return room;
    if (room.hostId !== p.id) return 'Only the host can change settings';
    if (!FRIENDLY_TIMER_OPTIONS.includes(turnSeconds)) return 'Invalid turn timer';
    if (!FRIENDLY_CHALLENGE_OPTIONS.includes(challenges)) return 'Invalid challenge count';
    room.settings = { ...room.settings, turnSeconds, challenges };
    room.ready.clear(); // everyone re-confirms after a rule change
    this.emitLobby(room);
    return null;
  }

  kick(p: Player, targetId: string): string | null {
    const room = this.lobbyRoom(p);
    if (typeof room === 'string') return room;
    if (room.hostId !== p.id) return 'Only the host can remove players';
    if (targetId === p.id) return 'You can’t remove yourself';
    const target = this.byId(targetId);
    if (!target || target.roomCode !== room.code) return 'Player not in room';
    this.leaveRoom(target);
    this.socketOf(target)?.emit('notice', { text: 'The host removed you from the room.', tone: 'error' });
    return null;
  }

  startFriendly(p: Player): string | null {
    const room = this.lobbyRoom(p);
    if (typeof room === 'string') return room;
    if (room.hostId !== p.id) return 'Only the host can start the match';
    if (room.members.length !== PLAYERS) return 'Waiting for four players'; // §6.3 no AI pre-fill
    if (!room.members.every((id) => room.ready.has(id) && this.byId(id)?.socketId)) return 'Everyone must be ready';
    this.startGame(room);
    return null;
  }

  // ───────────────────────────── matchmaking ─────────────────────────────

  joinQueue(p: Player, mode: 'ranked' | 'classic'): string | null {
    if (mode !== 'ranked' && mode !== 'classic') return 'Unknown mode';
    if (!p.profile) return 'Set up your profile first';
    if (p.roomCode) return 'Leave your room first';
    if (p.queue) this.leaveQueue(p);
    p.queue = mode;
    this.queues[mode].push(p.id);
    this.matchmake(mode);
    return null;
  }

  leaveQueue(p: Player) {
    if (!p.queue) return;
    const mode = p.queue;
    this.queues[mode] = this.queues[mode].filter((id) => id !== p.id);
    p.queue = null;
    this.socketOf(p)?.emit('queue:state', null);
    this.emitQueue(mode);
  }

  private matchmake(mode: 'ranked' | 'classic') {
    // Four humans only — no AI fill (§6.1, §6.2).
    this.queues[mode] = this.queues[mode].filter((id) => this.byId(id)?.socketId);
    while (this.queues[mode].length >= PLAYERS) {
      const ids = this.queues[mode].splice(0, PLAYERS);
      let code = '';
      do code = 'M' + Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
      while (this.rooms.has(code));
      const room: Room = {
        code, mode,
        settings: { mode, turnSeconds: DEFAULT_TURN_SECONDS, challenges: DEFAULT_CHALLENGES },
        hostId: ids[0], members: ids, ready: new Set(ids), game: null, seatOf: new Map(), viewers: new Set(), cleanupTimer: null,
      };
      this.rooms.set(code, room);
      for (const id of ids) {
        const pl = this.byId(id)!;
        pl.queue = null;
        pl.roomCode = code;
        this.socketOf(pl)?.emit('queue:state', null);
      }
      this.startGame(room);
    }
    this.emitQueue(mode);
  }

  // ───────────────────────────── match ─────────────────────────────

  private startGame(room: Room) {
    room.game?.destroy();
    room.seatOf = new Map(room.members.map((id, i) => [id, i]));
    room.viewers = new Set(room.members);
    room.ready.clear();
    const players = room.members.map((id) => {
      const pr = this.byId(id)!.profile!;
      return { playerId: id, name: pr.name, avatar: pr.avatar };
    });
    const game = new Game(players, room.settings, {
      ...this.gameOptions,
      onChange: () => {
        this.emitGame(room);
        if (game.phase !== 'ended' && !game.hasHumans()) setImmediate(() => this.closeRoom(room));
      },
      onEnd: () => this.onGameEnd(room),
      onLog: (e) => log.info('match:event', { room: room.code, kind: e.kind, text: e.text }),
    });
    room.game = game;
    log.info('match:start', { room: room.code, mode: room.mode, players: players.map((x) => x.name).join(',') });
    if (room.mode === 'friendly') this.emitLobby(room);
    game.start();
  }

  private onGameEnd(room: Room) {
    const res = room.game?.result;
    log.info('match:end', {
      room: room.code, mode: room.mode, turns: room.game?.turnNumber,
      standings: res?.rows.map((r) => `${r.position}.${r.name}`).join(' '),
    });
    // Players who left mid-match lose their room seat; the rest can play again.
    if (room.mode === 'friendly') {
      room.members = room.members.filter((id) => room.viewers.has(id));
      if (!room.members.includes(room.hostId) && room.members.length) room.hostId = room.members[0];
      this.emitLobby(room);
    }
    room.cleanupTimer = setTimeout(() => this.closeRoom(room), RESULTS_TTL_MS);
  }

  discard(p: Player, cardIds: string[], turn?: number): string | null {
    const ctx = this.gameCtx(p);
    if (typeof ctx === 'string') return ctx;
    if (!Array.isArray(cardIds)) return 'Invalid cards';
    return ctx.game.requestDiscard(ctx.seat, cardIds.map(String), Number.isInteger(turn) ? turn : undefined);
  }

  select(p: Player, cardIds: string[]): string | null {
    const ctx = this.gameCtx(p);
    if (typeof ctx === 'string') return ctx;
    if (!Array.isArray(cardIds) || cardIds.length > 4) return 'Invalid cards';
    return ctx.game.select(ctx.seat, cardIds.map(String));
  }

  challenge(p: Player): string | null {
    const ctx = this.gameCtx(p);
    if (typeof ctx === 'string') return ctx;
    return ctx.game.challenge(ctx.seat);
  }

  exitGame(p: Player): string | null {
    const ctx = this.gameCtx(p);
    if (typeof ctx === 'string') return ctx;
    if (p.offlineTimer) clearTimeout(p.offlineTimer);
    p.offlineTimer = null;
    const room = this.rooms.get(p.roomCode!)!;
    ctx.game.exit(ctx.seat);
    room.viewers.delete(p.id);
    if (room.mode === 'friendly') room.members = room.members.filter((id) => id !== p.id);
    p.roomCode = null;
    this.sendHome(p);
    if (room.game && room.game.phase !== 'ended' && !room.game.hasHumans()) this.closeRoom(room);
    return null;
  }

  /** Leave the results screen. Friendly players return to the room lobby. */
  dismiss(p: Player): string | null {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    if (!room || !room.game || room.game.phase !== 'ended') return 'No finished match';
    room.viewers.delete(p.id);
    this.socketOf(p)?.emit('game:state', null);
    if (room.mode === 'friendly') {
      if (room.viewers.size === 0) {
        room.game = null;
        if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
        room.cleanupTimer = null;
      }
      this.emitLobby(room);
    } else {
      p.roomCode = null;
      room.members = room.members.filter((id) => id !== p.id);
      if (room.viewers.size === 0) this.closeRoom(room);
    }
    return null;
  }

  /** Read-only overview for the admin endpoint. Contains no hidden cards. */
  snapshot() {
    return {
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.profile?.name ?? null, online: !!p.socketId, socket: p.socketId, room: p.roomCode, queue: p.queue,
      })),
      rooms: [...this.rooms.values()].map((r) => ({
        code: r.code, mode: r.mode, host: this.byId(r.hostId)?.profile?.name ?? null,
        settings: { turnSeconds: r.settings.turnSeconds, challenges: r.settings.challenges },
        lobby: r.members.map((id) => ({ name: this.byId(id)?.profile?.name, ready: r.ready.has(id), online: !!this.byId(id)?.socketId })),
        match: r.game ? {
          phase: r.game.phase, turn: r.game.turnNumber, pile: r.game.pile.length,
          currentTurn: r.game.currentTurn === null ? null : r.game.seats[r.game.currentTurn].name,
          seats: r.game.seats.map((s) => ({
            name: s.name, cards: s.hand.length, challengesLeft: s.challengesLeft, control: s.control,
            connected: s.connected, exited: s.exited, forfeited: s.forfeited,
          })),
        } : null,
      })),
      queues: { ranked: this.queues.ranked.length, classic: this.queues.classic.length },
    };
  }

  // ───────────────────────────── helpers ─────────────────────────────

  byId(id: string | undefined): Player | undefined {
    return id ? this.players.get(id) : undefined;
  }

  private socketOf(p: Player): Sock | undefined {
    return p.socketId ? (this.io.sockets.sockets.get(p.socketId) as Sock | undefined) : undefined;
  }

  private lobbyRoom(p: Player): Room | string {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    if (!room || room.mode !== 'friendly') return 'You’re not in a room';
    if (room.game && room.viewers.size > 0) return 'Match in progress';
    return room;
  }

  private gameCtx(p: Player): { game: Game; seat: number } | string {
    const room = p.roomCode ? this.rooms.get(p.roomCode) : null;
    if (!room?.game || !room.viewers.has(p.id)) return 'You’re not in a match';
    return { game: room.game, seat: room.seatOf.get(p.id)! };
  }

  private sendHome(p: Player) {
    const s = this.socketOf(p);
    s?.emit('game:state', null);
    s?.emit('lobby:state', null);
  }

  private closeRoom(room: Room) {
    if (!this.rooms.has(room.code)) return;
    log.info('room:closed', { room: room.code, mode: room.mode });
    room.game?.destroy();
    if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
    this.rooms.delete(room.code);
    for (const id of new Set([...room.members, ...room.viewers])) {
      const pl = this.byId(id);
      if (pl && pl.roomCode === room.code) {
        pl.roomCode = null;
        this.sendHome(pl);
      }
    }
  }

  emitLobby(room: Room) {
    if (room.mode !== 'friendly') return;
    for (const id of room.members) {
      const pl = this.byId(id);
      const s = pl && this.socketOf(pl);
      if (!s) continue;
      const view: LobbyView = {
        code: room.code,
        hostId: room.hostId,
        settings: room.settings,
        you: id,
        inGame: !!room.game && room.viewers.has(id),
        seats: room.members.map((mid) => {
          const m = this.byId(mid)!;
          return {
            playerId: mid, name: m.profile?.name ?? '?', avatar: m.profile?.avatar ?? 0,
            ready: room.ready.has(mid), connected: !!m.socketId, isHost: mid === room.hostId,
          };
        }),
      };
      s.emit('lobby:state', view);
    }
  }

  private emitGame(room: Room) {
    const game = room.game;
    if (!game) return;
    for (const id of room.viewers) {
      const pl = this.byId(id);
      const s = pl && this.socketOf(pl);
      if (s) s.emit('game:state', game.viewFor(room.seatOf.get(id)!, room.code));
    }
  }

  private emitQueue(mode: 'ranked' | 'classic') {
    const view: QueueView = { mode, waiting: this.queues[mode].length };
    for (const id of this.queues[mode]) {
      const pl = this.byId(id);
      if (pl) this.socketOf(pl)?.emit('queue:state', view);
    }
  }
}
