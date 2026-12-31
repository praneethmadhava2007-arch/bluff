import { motion } from 'framer-motion';
import type { RevealView, SeatView } from '@shared/types';
import { RANK_PLURAL } from '@shared/rules';
import { CardBack, CardFace } from '../PlayingCard';

export function RevealOverlay({ reveal, seats, you, cardWidth }: { reveal: RevealView; seats: SeatView[]; you: number; cardWidth: number }) {
  const challenger = seats[reveal.challenger];
  const challenged = seats[reveal.challenged];
  const taker = seats[reveal.taker];
  const name = (i: number, s: SeatView) => (i === you ? 'You' : s.name);
  const flipDelay = 0.45;
  return (
    <motion.div
      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 rounded-[inherit] bg-obsidian/85 px-3 backdrop-blur-sm"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    >
      <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-center">
        <div className="font-display text-xs font-bold uppercase tracking-[0.25em] text-ivory/60">Challenge</div>
        <div className="font-display text-lg font-bold">
          {name(reveal.challenger, challenger)} → {name(reveal.challenged, challenged)}
        </div>
        <div className="text-sm text-ivory/60">claimed {reveal.cards.length} × {RANK_PLURAL[reveal.rank]}</div>
      </motion.div>

      <div className="flex gap-2" style={{ perspective: 800 }}>
        {reveal.cards.map((c, i) => {
          const wrong = c.rank !== reveal.rank;
          return (
            <motion.div
              key={c.id}
              className="relative"
              style={{ width: cardWidth, height: cardWidth * 1.4, transformStyle: 'preserve-3d' }}
              initial={{ rotateY: 180, y: 20 }}
              animate={{ rotateY: 0, y: 0 }}
              transition={{ delay: flipDelay + i * 0.18, duration: 0.55, ease: 'easeOut' }}
            >
              <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
                <CardFace card={c} width={cardWidth} className={wrong ? 'ring-[3px] ring-crimson' : 'ring-2 ring-emerald-400/80'} />
                <motion.span
                  className={`absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-white shadow ${wrong ? 'bg-crimson' : 'bg-emerald-500'}`}
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: flipDelay + i * 0.18 + 0.5 }}
                >
                  {wrong ? '✕' : '✓'}
                </motion.span>
              </div>
              <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
                <CardBack width={cardWidth} />
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.div
        initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: -3 }}
        transition={{ delay: flipDelay + reveal.cards.length * 0.18 + 0.45, type: 'spring', stiffness: 300, damping: 14 }}
        className={`rounded-xl px-5 py-2 font-display text-2xl font-bold italic uppercase tracking-wide shadow-xl ${
          reveal.truthful ? 'bg-ivory text-obsidian' : 'bg-crimson text-white shadow-glow-lg'
        }`}
      >
        {reveal.truthful ? 'It was the truth!' : 'Bluff caught!'}
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        transition={{ delay: flipDelay + reveal.cards.length * 0.18 + 0.75 }}
        className="text-center text-sm text-ivory/80"
      >
        <b>{name(reveal.taker, taker)}</b> {reveal.taker === you ? 'take' : 'takes'} the pile ({reveal.pileCount} cards)
        {reveal.truthful && <span className="block text-xs text-ivory/55">{name(reveal.challenger, challenger)} lost a challenge</span>}
      </motion.div>
    </motion.div>
  );
}
