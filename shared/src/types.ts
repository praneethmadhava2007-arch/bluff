// Shared types between the BLUFF server and client.
// The server is authoritative; the client only ever receives a per-player view.

export type Suit = 'S' | 'H' | 'D' | 'C';
/** 1 = Ace, 2–10, 11 = Jack, 12 = Queen, 13 = King */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

export type GameMode = 'ranked' | 'classic' | 'friendly';

export interface GameSettings {
  mode: GameMode;
  turnSeconds: number;
  challenges: number;
}

export interface Profile {
  name: string;
  avatar: number; // index into the avatar palette
}

export type SeatControl = 'human' | 'ai';

export interface SeatView {
  index: number;
  playerId: string;
  name: string;
  avatar: number;
  cardCount: number;
  challengesLeft: number;
  control: SeatControl;
  connected: boolean;
  forfeited: boolean;
  exited: boolean;
  /** Seconds-since-epoch deadline for the reconnect window, if disconnected */
  reconnectDeadline: number | null;
}

export interface DiscardView {
  seat: number;
  count: number;
  rank: Rank;
  challengeable: boolean;
  final: boolean;
  timeout: boolean;
}

export interface RevealView {
  challenger: number;
  challenged: number;
  cards: Card[];
  rank: Rank;
  truthful: boolean;
  /** Seat that takes the pile */
  taker: number;
  pileCount: number;
}

export type GamePhase = 'dealing' | 'turn' | 'reveal' | 'finalWindow' | 'ended';

/** Present while cards are being dealt. Card k (0–51) goes to seat (firstSeat + k) % 4. */
export interface DealingView {
  startedAt: number; // server epoch ms
  totalMs: number;
  firstSeat: number;
}

export interface ResultRow {
  seat: number;
  name: string;
  avatar: number;
  position: number;
  cardsLeft: number;
  handValue: number;
  gold: number;
  xp: number;
  cardPack: boolean;
  aiControlled: boolean;
  aiAssisted: boolean;
  forfeited: boolean;
  humanTurns: number;
  aiTurns: number;
}

export interface GameResult {
  winner: number;
  rows: ResultRow[];
}

export interface GameView {
  roomCode: string;
  settings: GameSettings;
  phase: GamePhase;
  you: number;
  seats: SeatView[];
  hand: Card[];
  currentTurn: number | null;
  requiredRank: Rank;
  pileCount: number;
  lastDiscard: DiscardView | null;
  deadline: number | null;
  serverNow: number;
  reveal: RevealView | null;
  canChallenge: boolean;
  log: LogEntry[];
  result: GameResult | null;
  turnNumber: number;
  dealing: DealingView | null;
}

export interface LogEntry {
  id: number;
  text: string;
  kind: 'play' | 'challenge' | 'system' | 'win';
}

export interface LobbySeat {
  playerId: string;
  name: string;
  avatar: number;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface LobbyView {
  code: string;
  hostId: string;
  settings: GameSettings;
  seats: LobbySeat[];
  you: string;
  inGame: boolean;
}

export interface QueueView {
  mode: 'ranked' | 'classic';
  waiting: number;
}

export interface ServerToClient {
  'hello:ok': (p: { playerId: string; profile: Profile | null }) => void;
  'lobby:state': (v: LobbyView | null) => void;
  'queue:state': (v: QueueView | null) => void;
  'game:state': (v: GameView | null) => void;
  'notice': (p: { text: string; tone: 'info' | 'error' }) => void;
}

export type Ack = (res: { ok: true; data?: unknown } | { ok: false; error: string }) => void;

export interface ClientToServer {
  'hello': (p: { playerId: string; token: string }, ack: Ack) => void;
  'profile:set': (p: Profile, ack: Ack) => void;
  'room:create': (ack: Ack) => void;
  'room:join': (p: { code: string }, ack: Ack) => void;
  'room:leave': (ack: Ack) => void;
  'room:ready': (p: { ready: boolean }, ack: Ack) => void;
  'room:settings': (p: { turnSeconds: number; challenges: number }, ack: Ack) => void;
  'room:kick': (p: { playerId: string }, ack: Ack) => void;
  'room:start': (ack: Ack) => void;
  'queue:join': (p: { mode: 'ranked' | 'classic' }, ack: Ack) => void;
  'queue:leave': (ack: Ack) => void;
  'game:discard': (p: { cardIds: string[]; turn?: number }, ack: Ack) => void;
  /** The current player's highlighted cards, so a timeout discards exactly those. */
  'game:select': (p: { cardIds: string[] }, ack: Ack) => void;
  'game:challenge': (ack: Ack) => void;
  'game:exit': (ack: Ack) => void;
  'game:dismiss': (ack: Ack) => void;
}
