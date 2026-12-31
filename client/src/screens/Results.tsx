import { motion } from 'framer-motion';
import type { GameView } from '@shared/types';
import { MODE_LABEL } from '@shared/rules';
import { call } from '../lib/store';
import { Avatar } from '../components/Avatar';
import { Button, Panel } from '../components/ui';

const ORD = ['', '1st', '2nd', '3rd', '4th'];

function Crown() {
  return (
    <svg viewBox="0 0 64 44" className="h-14 w-20 drop-shadow-[0_0_18px_rgba(255,190,80,.55)]" aria-hidden>
      <path d="M6 38L2 10l16 12L32 2l14 20 16-12-4 28z" fill="#F5B83D" stroke="#B9791A" strokeWidth="2" strokeLinejoin="round" />
      <rect x="6" y="36" width="52" height="6" rx="2" fill="#E19B22" />
      <circle cx="32" cy="24" r="4" fill="#C52E43" />
    </svg>
  );
}

export function Results({ game }: { game: GameView }) {
  const r = game.result!;
  const mine = r.rows.find((x) => x.seat === game.you)!;
  const won = mine.position === 1;
  const mode = game.settings.mode;

  const playAgain = async () => {
    await call('game:dismiss');
    if (mode !== 'friendly') await call('queue:join', { mode });
  };
  const home = async () => {
    await call('game:dismiss');
    if (mode === 'friendly') await call('room:leave');
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-5 pb-8 pt-8 sm:min-h-0 sm:pt-16">
      <div className="text-center">
        <div className="font-display text-xs font-bold uppercase tracking-[0.3em] text-ivory/50">{MODE_LABEL[mode]} · Match result</div>
        <motion.div initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="mt-5 flex flex-col items-center">
          {won && <Crown />}
          <h1 className={`mt-2 font-display text-5xl font-bold italic ${won ? 'text-ivory' : 'text-ivory/90'}`}>
            {won ? 'You Won!' : mine.forfeited ? 'Forfeited' : `${ORD[mine.position]} place`}
          </h1>
          {mine.aiControlled && <p className="mt-2 text-sm text-amber-300">AI-controlled result</p>}
        </motion.div>
        {mode !== 'friendly' && (
          <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="mt-5 flex justify-center gap-3">
            <span className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 font-display font-bold text-amber-300">+{mine.gold} Gold</span>
            <span className="rounded-xl border border-ivory/25 bg-ivory/5 px-4 py-2 font-display font-bold">+{mine.xp} XP</span>
            {mine.cardPack && <span className="rounded-xl bg-crimson px-4 py-2 font-display font-bold shadow-glow">+1 Pack</span>}
          </motion.div>
        )}
      </div>

      <Panel className="mt-8 divide-y divide-white/5">
        {r.rows.map((row, i) => (
          <motion.div
            key={row.seat}
            initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.1 }}
            className={`flex items-center gap-3 px-4 py-3 ${row.seat === game.you ? 'bg-crimson/10' : ''}`}
          >
            <span className={`grid h-8 w-10 place-items-center rounded-lg font-display text-sm font-bold ${row.position === 1 ? 'bg-amber-400 text-obsidian' : 'bg-white/10'}`}>
              {ORD[row.position]}
            </span>
            <Avatar name={row.name} avatar={row.avatar} size={38} dim={row.forfeited} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {row.name} {row.seat === game.you && <span className="text-ivory/50">(You)</span>}
              </div>
              <div className="text-xs text-ivory/50">
                {row.forfeited ? 'Forfeited' : row.cardsLeft === 0 ? 'Discarded every card' : `${row.cardsLeft} card${row.cardsLeft === 1 ? '' : 's'} left · value ${row.handValue}`}
                {row.aiAssisted && !row.forfeited && <span className="ml-1 text-amber-300">· {row.aiControlled ? 'AI-controlled' : 'AI-assisted'}</span>}
              </div>
            </div>
            {mode !== 'friendly' && (
              <div className="text-right text-xs leading-tight">
                <div className="font-display font-bold text-amber-300">{row.gold} G</div>
                <div className="text-ivory/50">{row.xp} XP</div>
              </div>
            )}
          </motion.div>
        ))}
      </Panel>
      {mode === 'friendly' && <p className="mt-3 text-center text-xs text-ivory/45">Friendly matches don’t award Gold, XP or rating.</p>}
      {mode === 'ranked' && <p className="mt-3 text-center text-xs text-ivory/45">Glicko-2 rating updates need the account backend and aren’t in this build.</p>}

      <div className="mt-auto space-y-3 pt-8 sm:mt-10">
        <Button className="w-full" onClick={playAgain}>{mode === 'friendly' ? 'Back to room' : 'Play again'}</Button>
        <Button variant="outline" className="w-full" onClick={home}>Back to home</Button>
      </div>
    </div>
  );
}
