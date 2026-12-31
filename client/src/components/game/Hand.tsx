import { AnimatePresence, motion } from 'framer-motion';
import type { Card } from '@shared/types';
import { CardFace } from '../PlayingCard';
import { useElementSize } from './hooks';

export function Hand({
  cards, selected, onToggle, active, cardWidth,
}: {
  cards: Card[]; selected: Set<string>; onToggle: (id: string) => void; active: boolean; cardWidth: number;
}) {
  const [ref, { w }] = useElementSize<HTMLDivElement>();
  const n = cards.length;
  // Overlap so the whole hand fits in one row; never less than ~22% of a card visible.
  const step = n <= 1 ? cardWidth : Math.max(cardWidth * 0.22, Math.min(cardWidth * 0.62, (w - cardWidth - 8) / (n - 1)));
  const total = n <= 1 ? cardWidth : cardWidth + step * (n - 1);
  const offset = Math.max(0, (w - total) / 2);

  return (
    <div ref={ref} className="relative w-full overflow-visible" style={{ height: cardWidth * 1.4 + 22 }}>
      <AnimatePresence initial={false}>
        {cards.map((c, i) => {
          const sel = selected.has(c.id);
          return (
            <motion.button
              key={c.id}
              layout
              initial={{ opacity: 0, y: 40, scale: 0.8 }}
              animate={{ opacity: 1, y: sel ? -18 : 0, scale: 1, x: 0 }}
              exit={{ opacity: 0, y: -60, scale: 0.7, transition: { duration: 0.25 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              whileHover={active ? { y: sel ? -22 : -8 } : undefined}
              onClick={() => onToggle(c.id)}
              className="absolute bottom-0 rounded-[10%/7%] outline-none focus-visible:ring-2 focus-visible:ring-ivory"
              style={{ left: offset + i * step, zIndex: i }}
              aria-pressed={sel}
              aria-label={`${c.rank} of ${c.suit}`}
            >
              <CardFace card={c} width={cardWidth} className={sel ? 'ring-[3px] ring-crimson shadow-glow-lg' : ''} />
            </motion.button>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
