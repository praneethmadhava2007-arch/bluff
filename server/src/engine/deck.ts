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

/**
 * Shuffles one deck and deals all 52 cards round-robin, one at a time, starting with `firstSeat`:
 * card k goes to seat (firstSeat + k) % 4, so after 13 rounds every player holds 13 unique cards (§2.1).
 * The client animation replays exactly this order.
 */
export function deal(rng: Rng = cryptoRng, firstSeat = 0): Card[][] {
  const deck = shuffle(createDeck(), rng);
  const hands: Card[][] = Array.from({ length: PLAYERS }, () => []);
  deck.forEach((card, k) => hands[(firstSeat + k) % PLAYERS].push(card));
  if (hands.some((h) => h.length !== HAND_SIZE)) throw new Error('Deal failed');
  return hands;
}

export function sortHand(hand: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 };
  return hand.slice().sort((a, b) => a.rank - b.rank || suitOrder[a.suit] - suitOrder[b.suit]);
}
