// Approved values from the BLUFF Game Design & Gameplay Logic Specification v1.0.
import type { GameMode, Rank } from './types';

export const PLAYERS = 4;
export const HAND_SIZE = 13;
export const MAX_DISCARD = 4;
export const DEFAULT_TURN_SECONDS = 25; // §4.1
export const DEFAULT_CHALLENGES = 3; // §3.1
export const RECONNECT_SECONDS = 60; // §6.1, §6.2, §7.3
export const REVEAL_MS = 2600; // presentation pause after a challenge (not a rule value)

/**
 * Dealing animation timing (presentation only, not a rule value). The server holds the first turn for
 * DEAL_TOTAL_MS so every client can play the same 52-card deal from the server clock.
 */
export const DEAL = { shuffleMs: 600, perCardMs: 125, flightMs: 380, revealMs: 650 };
export const DEAL_TOTAL_MS = DEAL.shuffleMs + 51 * DEAL.perCardMs + DEAL.flightMs + DEAL.revealMs; // ≈ 8.0 s

export const FRIENDLY_TIMER_OPTIONS = [10, 15, 20, 30];
export const FRIENDLY_CHALLENGE_OPTIONS = [1, 2, 3, 4, 5];

export const RANK_LABEL: Record<Rank, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K',
};
export const RANK_NAME: Record<Rank, string> = {
  1: 'Ace', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten',
  11: 'Jack', 12: 'Queen', 13: 'King',
};
export const RANK_PLURAL: Record<Rank, string> = {
  1: 'Aces', 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines',
  10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings',
};

/** §2.3 — Ace → … → King → Ace */
export function nextRank(r: Rank): Rank {
  return (r === 13 ? 1 : r + 1) as Rank;
}

/** §5.3 — card values for finishing order */
export function cardValue(r: Rank): number {
  return r >= 10 ? 10 : r;
}

export interface PositionReward { gold: number; xp: number }

/** §6.1, §6.2, §6.3 */
export const REWARDS: Record<GameMode, PositionReward[]> = {
  ranked: [
    { gold: 70, xp: 150 },
    { gold: 20, xp: 120 },
    { gold: 12, xp: 100 },
    { gold: 8, xp: 80 },
  ],
  classic: [
    { gold: 30, xp: 100 },
    { gold: 15, xp: 80 },
    { gold: 10, xp: 60 },
    { gold: 5, xp: 40 },
  ],
  friendly: [
    { gold: 0, xp: 0 },
    { gold: 0, xp: 0 },
    { gold: 0, xp: 0 },
    { gold: 0, xp: 0 },
  ],
};

/** §7.2 */
export const AI_TAKEOVER_ALLOWED: Record<GameMode, boolean> = {
  ranked: false,
  classic: true,
  friendly: true,
};

export const MODE_LABEL: Record<GameMode, string> = {
  ranked: 'Ranked',
  classic: 'Classic',
  friendly: 'Friendly',
};

/** §17.4 username rules */
export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export const AVATAR_COUNT = 8;
