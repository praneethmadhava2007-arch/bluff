// Card-dealing animation. The server has already dealt the cards (round-robin from one shuffled deck)
// and sends only `dealing` timing plus each player's own hand. Every client replays the same sequence
// from the server clock: card k (0–51) leaves the deck at shuffleMs + k·perCardMs and goes to seat
// (firstSeat + k) % 4. A player who reconnects mid-deal simply resumes at the current point.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { DealingView } from '@shared/types';
import { DEAL } from '@shared/rules';
import { serverNow } from '../../lib/store';
import { CardBack } from '../PlayingCard';

const TOTAL_CARDS = 52;

export interface DealProgress {
  active: boolean;
  /** cards that have left the deck */
  started: number;
  /** cards that have reached their player */
  landed: number;
  /** still shuffling (before the first card) */
  shuffling: boolean;
  /** all cards landed: time to flip the local hand face-up */
  revealing: boolean;
  firstSeat: number;
}

const countBefore = (t: number) => Math.max(0, Math.min(TOTAL_CARDS, Math.floor((t - DEAL.shuffleMs) / DEAL.perCardMs) + 1));

/** Deal progress from the server clock; re-renders only when a card starts or lands. */
export function useDealProgress(dealing: DealingView | null): DealProgress {
  const compute = (): DealProgress => {
    if (!dealing) return { active: false, started: TOTAL_CARDS, landed: TOTAL_CARDS, shuffling: false, revealing: false, firstSeat: 0 };
    // Scale the timeline if the server uses a different total (e.g. tests).
    const nominal = DEAL.shuffleMs + 51 * DEAL.perCardMs + DEAL.flightMs + DEAL.revealMs;
    const t = ((serverNow() - dealing.startedAt) * nominal) / Math.max(1, dealing.totalMs);
    const started = t < DEAL.shuffleMs ? 0 : countBefore(t);
    const landed = t < DEAL.shuffleMs + DEAL.flightMs ? 0 : countBefore(t - DEAL.flightMs);
    return { active: true, started, landed, shuffling: t < DEAL.shuffleMs, revealing: landed >= TOTAL_CARDS, firstSeat: dealing.firstSeat };
  };
  const [p, setP] = useState(compute);
  useEffect(() => {
    if (!dealing) {
      setP(compute());
      return;
    }
    let raf = 0;
    const tick = () => {
      const next = compute();
      setP((prev) =>
        prev.started === next.started && prev.landed === next.landed && prev.shuffling === next.shuffling && prev.active === next.active
          ? prev
          : next,
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealing?.startedAt, dealing?.totalMs, dealing?.firstSeat]);
  return p;
}

/** How many of the landed cards belong to `seat`. */
export function dealtTo(p: DealProgress, seat: number): number {
  const offset = (seat - p.firstSeat + 4) % 4;
  return p.landed <= offset ? 0 : Math.ceil((p.landed - offset) / 4);
}

/**
 * Deck in the centre, the cards in flight, and a neat face-down stack beside each opponent.
 * Coordinates are relative to the table centre. `targets[seat]` is where that seat's cards land.
 */
export function DealLayer({
  progress, targets, you, cardW, portrait,
}: {
  progress: DealProgress; targets: Record<number, [number, number]>; you: number; cardW: number; portrait: boolean;
}) {
  const deckW = cardW * (portrait ? 0.78 : 0.82);
  const stackW = Math.max(22, cardW * (portrait ? 0.42 : 0.45));
  const left = TOTAL_CARDS - progress.started;
  // Per-card jitter so the flights look hand-thrown but identical on every client.
  const jitter = useMemo(() => Array.from({ length: TOTAL_CARDS }, (_, k) => ({ r: ((k * 47) % 21) - 10, spin: ((k * 29) % 30) - 15 })), []);
  const inFlight: number[] = [];
  for (let k = progress.landed; k < progress.started; k++) inFlight.push(k);

  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-30" aria-hidden>
      {/* deck */}
      {left > 0 && (
        <motion.div
          className="absolute"
          style={{ left: -deckW / 2, top: -(deckW * 1.4) / 2 }}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25 }}
        >
          {Array.from({ length: Math.min(6, Math.ceil(left / 9)) }, (_, i) => (
            <motion.div
              key={i}
              className="absolute left-0 top-0"
              animate={
                progress.shuffling
                  ? { x: [0, i % 2 ? 14 : -14, 0], rotate: [0, i % 2 ? 6 : -6, 0], y: -i * 1.2 }
                  : { x: 0, rotate: 0, y: -i * 1.2 }
              }
              transition={progress.shuffling ? { duration: 0.3, repeat: 1, delay: i * 0.02 } : { duration: 0.2 }}
            >
              <CardBack width={deckW} />
            </motion.div>
          ))}
          <span className="absolute -bottom-2 -right-3 z-10 grid h-6 min-w-6 place-items-center rounded-full bg-ivory px-1.5 font-display text-xs font-bold text-obsidian shadow-lg">
            {left}
          </span>
        </motion.div>
      )}

      {/* cards in flight */}
      {inFlight.map((k) => {
        const seat = (progress.firstSeat + k) % 4;
        const [tx, ty] = targets[seat] ?? [0, 0];
        const j = jitter[k];
        const mine = seat === you;
        const w = mine ? cardW * 0.8 : stackW;
        return (
          <motion.div
            key={k}
            className="absolute"
            style={{ left: -w / 2, top: -(w * 1.4) / 2 }}
            initial={{ x: 0, y: -4, rotate: j.r, scale: deckW / w, opacity: 1 }}
            animate={{ x: tx, y: ty, rotate: j.r + j.spin, scale: 1 }}
            transition={{ duration: DEAL.flightMs / 1000, ease: [0.2, 0.7, 0.3, 1] }}
          >
            <CardBack width={w} />
          </motion.div>
        );
      })}

      {/* opponents' face-down stacks */}
      {[0, 1, 2, 3].filter((s) => s !== you).map((seat) => {
        const n = dealtTo(progress, seat);
        const [tx, ty] = targets[seat] ?? [0, 0];
        const shown = Math.min(n, 7);
        return (
          <div key={seat} className="absolute" style={{ left: tx - stackW / 2, top: ty - (stackW * 1.4) / 2 }}>
            {Array.from({ length: shown }, (_, i) => (
              <motion.div
                key={i}
                className="absolute left-0 top-0"
                initial={{ scale: 1.25, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1, x: i * 1.4, y: -i * 1.4, rotate: (i % 3) - 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
              >
                <CardBack width={stackW} />
              </motion.div>
            ))}
            {n > 0 && (
              <motion.span key={n} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="absolute -right-3 -top-3 z-10 grid h-5 min-w-5 place-items-center rounded-full bg-crimson px-1 font-display text-[10px] font-bold text-white shadow">
                {n}
              </motion.span>
            )}
          </div>
        );
      })}
    </div>
  );
}

