import type { Card, GameMode, ResultRow } from '../../../shared/src/types';
import { REWARDS, cardValue } from '../../../shared/src/rules';

export function handValue(hand: Card[]): number {
  return hand.reduce((s, c) => s + cardValue(c.rank), 0);
}

export interface ScoringSeat {
  index: number;
  name: string;
  avatar: number;
  hand: Card[];
  forfeited: boolean;
  /** true when the seat ended the match under AI control (original player never returned) */
  aiControlled: boolean;
  humanTurns: number;
  aiTurns: number;
}

/**
 * Competition ranking ("1224") by a numeric key, lower is better.
 * Returns position for each item, starting at `start`.
 */
export function competitionRank<T>(items: T[], key: (t: T) => number, start = 1): Map<T, number> {
  const sorted = items.slice().sort((a, b) => key(a) - key(b));
  const out = new Map<T, number>();
  sorted.forEach((item, i) => {
    if (i > 0 && key(sorted[i - 1]) === key(item)) out.set(item, out.get(sorted[i - 1])!);
    else out.set(item, start + i);
  });
  return out;
}

/**
 * §5.3 finishing order + §6 rewards.
 * Winner is 1st. Other players are ordered by remaining hand value (lower is better) with
 * competition ranking. Forfeited players are placed after everyone who finished the match.
 */
export function computeResults(mode: GameMode, seats: ScoringSeat[], winner: number): ResultRow[] {
  const finishers = seats.filter((s) => s.index !== winner && !s.forfeited);
  const forfeits = seats.filter((s) => s.index !== winner && s.forfeited);
  const pos = new Map<ScoringSeat, number>();
  pos.set(seats[winner], 1);
  competitionRank(finishers, (s) => handValue(s.hand), 2).forEach((v, k) => pos.set(k, v));
  competitionRank(forfeits, (s) => handValue(s.hand), 2 + finishers.length).forEach((v, k) => pos.set(k, v));

  const rows = seats.map((s): ResultRow => {
    const position = pos.get(s)!;
    const base = REWARDS[mode][position - 1] ?? { gold: 0, xp: 0 };
    let gold = base.gold;
    let xp = base.xp;
    const total = s.humanTurns + s.aiTurns;
    if (s.forfeited) {
      gold = 0;
      xp = 0;
    } else if (s.aiControlled) {
      // §6.2: Final reward = Position reward × (Human turns ÷ Total turns), rounded down.
      // §8.1: AI-controlled turns do not generate human gameplay XP — same proportion applied.
      const ratio = total === 0 ? 0 : s.humanTurns / total;
      gold = Math.floor(gold * ratio);
      xp = Math.floor(xp * ratio);
    }
    return {
      seat: s.index,
      name: s.name,
      avatar: s.avatar,
      position,
      cardsLeft: s.hand.length,
      handValue: handValue(s.hand),
      gold,
      xp,
      cardPack: position === 1 && mode !== 'friendly' && !s.aiControlled && !s.forfeited,
      aiControlled: s.aiControlled,
      aiAssisted: s.aiTurns > 0,
      forfeited: s.forfeited,
      humanTurns: s.humanTurns,
      aiTurns: s.aiTurns,
    };
  });
  return rows.sort((a, b) => a.position - b.position || a.seat - b.seat);
}
