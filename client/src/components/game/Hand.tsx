import { AnimatePresence, motion } from 'framer-motion';
import type { Card } from '@shared/types';
import { CardBack, CardFace } from '../PlayingCard';
import { useElementSize } from './hooks';

const LIFT = 26; // px reserved above the cards for the selected/hover lift

/**
 * The player's hand as a gentle fan. Cards overlap to fit; selected cards lift and glow.
 * With `maxRows` > 1 (phones), a large hand wraps onto extra rows instead of squeezing every card
 * below a comfortable tap width, so each card keeps a visible, selectable strip.
 */
export function Hand({
  cards, selected, onToggle, active, cardWidth, maxRows = 1, minStrip = 0, dealtCount, faceDown = false, flipIn = false,
}: {
  cards: Card[]; selected: Set<string>; onToggle: (id: string) => void; active: boolean; cardWidth: number;
  maxRows?: number; minStrip?: number;
  /** While dealing: only the first `dealtCount` cards have arrived (others keep their slot, invisible). */
  dealtCount?: number;
  /** While dealing: show card backs. */
  faceDown?: boolean;
  /** Flip cards face-up as they render (the reveal at the end of the deal). */
  flipIn?: boolean;
}) {
  const [ref, { w }] = useElementSize<HTMLDivElement>();
  const n = cards.length;
  const stepFor = (count: number) =>
    count <= 1 ? cardWidth : Math.max(cardWidth * 0.2, Math.min(cardWidth * 0.72, (w - cardWidth - 12) / (count - 1)));

  // Fewest rows that keep every card's visible strip at least `minStrip` wide.
  let rows = 1;
  while (rows < maxRows && n > 1 && stepFor(Math.ceil(n / rows)) < minStrip) rows++;
  const perRow = Math.ceil(n / Math.max(rows, 1));
  const rowGap = cardWidth * 1.4 * 0.5; // later rows overlap the lower half of earlier rows; corner indices stay visible

  const rowLayout = Array.from({ length: rows }, (_, r) => {
    const count = Math.min(perRow, n - r * perRow);
    const step = stepFor(count);
    const total = count <= 1 ? cardWidth : cardWidth + step * (count - 1);
    const mid = (count - 1) / 2;
    return {
      count, step, mid,
      offset: Math.max(0, (w - total) / 2),
      spread: Math.min(2.2, 26 / Math.max(count, 1)), // degrees per card from the centre
    };
  });
  const arc = cardWidth * 0.012; // px of drop per card² from the centre
  const last = rowLayout[rows - 1] ?? { mid: 0, spread: 0 };
  const maxMid = Math.max(...rowLayout.map((r) => r.mid), 0);
  const height =
    LIFT + (rows - 1) * rowGap + cardWidth * 1.4 + maxMid * maxMid * arc +
    Math.sin((Math.abs(last.mid) * last.spread * Math.PI) / 180) * cardWidth * 0.55 + 4;

  return (
    // Cards hang from the top (room above for lifting); the container is tall enough for the arc's drop
    // and the outer cards' rotation, so the hand never overlaps the buttons below.
    <div ref={ref} className="relative w-full" style={{ height }}>
      <AnimatePresence initial={false}>
        {cards.map((c, idx) => {
          const r = Math.floor(idx / perRow);
          const i = idx - r * perRow;
          const L = rowLayout[r];
          const sel = selected.has(c.id);
          const d = i - L.mid;
          const arrived = dealtCount === undefined || idx < dealtCount;
          return (
            <motion.button
              key={c.id}
              layout
              initial={{ opacity: 0, y: 40, scale: 0.8 }}
              animate={{ opacity: arrived ? 1 : 0, y: (sel ? -22 : 0) + d * d * arc + (arrived ? 0 : -24), rotate: d * L.spread, scale: 1 }}
              exit={{ opacity: 0, y: -70, scale: 0.7, transition: { duration: 0.25 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              whileHover={active ? { y: (sel ? -26 : -12) + d * d * arc } : undefined}
              onClick={() => onToggle(c.id)}
              className={`absolute origin-bottom rounded-[10%/7%] outline-none focus-visible:ring-2 focus-visible:ring-ivory ${active ? 'cursor-pointer' : 'cursor-default'}`}
              style={{ left: L.offset + i * L.step, top: LIFT + r * rowGap, zIndex: r * 100 + i, pointerEvents: arrived ? undefined : 'none', perspective: 600 }}
              aria-pressed={sel}
              aria-label={`${c.rank} of ${c.suit}`}
            >
              {faceDown ? (
                <CardBack width={cardWidth} />
              ) : (
                <motion.div
                  key="face"
                  initial={flipIn ? { rotateY: 90 } : false}
                  animate={{ rotateY: 0 }}
                  transition={{ duration: 0.32, delay: flipIn ? i * 0.025 : 0, ease: 'easeOut' }}
                >
                  <CardFace
                    card={c}
                    width={cardWidth}
                    className={sel ? 'ring-[3px] ring-crimson-400 shadow-glow-lg' : active ? '' : 'brightness-[.92]'}
                  />
                </motion.div>
              )}
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
