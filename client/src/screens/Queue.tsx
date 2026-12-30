import { motion } from 'framer-motion';
import { MODE_LABEL } from '@shared/rules';
import { call, useSticky } from '../lib/store';
import { Button } from '../components/ui';
import { CardBack } from '../components/PlayingCard';

export function Queue() {
  const q = useSticky((s) => s.queue);
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--ad-banner-h,0px))] max-w-md flex-col items-center justify-center gap-8 px-6 text-center">
      <div className="relative h-40 w-56">
        {[0, 1, 2, 3].map((i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-1/2"
            style={{ marginLeft: -36, marginTop: -50 }}
            animate={{ rotate: [-24 + i * 16, -18 + i * 12, -24 + i * 16], x: [(-1.5 + i) * 26, (-1.5 + i) * 30, (-1.5 + i) * 26], opacity: i < q.waiting ? 1 : 0.25 }}
            transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.12 }}
          >
            <CardBack width={72} />
          </motion.div>
        ))}
      </div>
      <div>
        <div className="font-display text-xs font-bold uppercase tracking-[0.3em] text-crimson-400">{MODE_LABEL[q.mode]} match</div>
        <h1 className="mt-2 font-display text-3xl font-bold">Finding players…</h1>
        <p className="mt-2 text-ivory/65">
          <span className="font-display text-2xl font-bold text-ivory">{q.waiting}</span> / 4 ready
        </p>
        <p className="mt-3 text-sm text-ivory/45">
          {q.mode === 'ranked' ? 'Ranked matches only start with four real players.' : 'Classic matches start with four real players — no bots fill seats.'}
        </p>
      </div>
      <Button variant="outline" onClick={() => call('queue:leave')}>Cancel</Button>
    </div>
  );
}
