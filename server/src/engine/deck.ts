import { randomBytes, randomInt } from 'node:crypto';
import type { Card, Rank, Suit } from '../../../shared/src/types';
import { HAND_SIZE, PLAYERS } from '../../../shared/src/rules';

export type Rng = (maxExclusive: number) => number;
export const cryptoRng: Rng = (max) => randomInt(max);

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

/** One standard 52-card deck, no jokers (§2.1). Card ids are random per deal so they leak nothing. */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) {
      deck.push({ id: randomBytes(5).toString('hex'), rank: r as Rank, suit });
    }
  }
  return deck;
}

/** Fisher–Yates shuffle using a cryptographic RNG by default. */
export function shuffle<T>(items: T[], rng: Rng = cryptoRng): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deals all 52 cards: 13 to each of the 4 players (§2.1). */
export function deal(rng: Rng = cryptoRng): Card[][] {
  const deck = shuffle(createDeck(), rng);
  const hands: Card[][] = [];
  for (let p = 0; p < PLAYERS; p++) hands.push(deck.slice(p * HAND_SIZE, (p + 1) * HAND_SIZE));
  return hands;
}

export function sortHand(hand: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 };
  return hand.slice().sort((a, b) => a.rank - b.rank || suitOrder[a.suit] - suitOrder[b.suit]);
}
