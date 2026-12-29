// "Automatic Safe Play" (§7.4): the AI plays truthful discards or strategic bluffs and never challenges.
import type { Card, Rank } from '../../../shared/src/types';
import { MAX_DISCARD, cardValue, nextRank } from '../../../shared/src/rules';
import { cryptoRng, type Rng } from './deck';

export interface AiContext {
  hand: Card[];
  requiredRank: Rank;
  pileCount: number;
  opponentCounts: number[];
  /** Times the AI's own discards were exposed this match — makes it more careful. */
  timesCaught: number;
}

/** Ranks this seat will be asked for on its next few turns (every 4th rank in a 4-player game). */
function upcomingOwnRanks(r: Rank, turns = 3): Set<Rank> {
  const out = new Set<Rank>();
  let cur = r;
  for (let t = 0; t < turns; t++) {
    for (let i = 0; i < 4; i++) cur = nextRank(cur);
    out.add(cur);
  }
  return out;
}

export function chooseAiDiscard(ctx: AiContext, rng: Rng = cryptoRng): string[] {
  const { hand, requiredRank, pileCount, opponentCounts, timesCaught } = ctx;
  const matching = hand.filter((c) => c.rank === requiredRank);
  const others = hand.filter((c) => c.rank !== requiredRank);
  const keep = upcomingOwnRanks(requiredRank);

  // Bluff fodder: cards we won't be asked for soon, highest value first (lower leftover hand value is better §5.3).
  const fodder = others
    .slice()
    .sort((a, b) => Number(keep.has(a.rank)) - Number(keep.has(b.rank)) || cardValue(b.rank) - cardValue(a.rank));

  // An opponent close to finishing makes everyone more suspicious; a large pile makes getting caught costly.
  const danger = Math.min(...opponentCounts) <= 3;
  const riskBudget = Math.max(0.05, 0.3 - pileCount * 0.012 - timesCaught * 0.05 - (danger ? 0.1 : 0));

  // Finishing move: everything left fits in one discard.
  if (hand.length <= MAX_DISCARD) {
    if (others.length === 0 || rng(100) < 55) return hand.map((c) => c.id);
  }

  if (matching.length > 0) {
    const picks = matching.slice(0, MAX_DISCARD).map((c) => c.id);
    if (picks.length < MAX_DISCARD && fodder.length > 0 && rng(1000) < riskBudget * 1000) {
      picks.push(fodder[0].id); // slip one extra card in
    }
    return picks;
  }

  // Nothing truthful to play — must bluff. Usually one card; two when the pile is small and the hand is big.
  const n = pileCount < 4 && hand.length > 8 && rng(100) < 35 ? 2 : 1;
  return fodder.slice(0, Math.min(n, fodder.length)).map((c) => c.id);
}
