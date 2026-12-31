import { useState } from 'react';
import { motion } from 'framer-motion';
import { call, useSticky } from '../lib/store';
import { Avatar } from '../components/Avatar';
import { Button, Panel } from '../components/ui';
import { AppIcon, Wordmark } from '../components/Brand';
import { HowToPlay } from '../components/HowToPlay';

function ModeCard({ title, subtitle, tag, onClick, icon }: { title: string; subtitle: string; tag?: string; onClick: () => void; icon: string }) {
  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="group flex w-full items-center gap-4 rounded-2xl border border-crimson/40 bg-gradient-to-r from-crimson/25 to-obsidian-800 p-4 text-left transition hover:border-crimson hover:shadow-glow"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-crimson text-2xl shadow-glow">{icon}</span>
      <span className="flex-1">
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          {title}
          {tag && <span className="rounded-md bg-ivory px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-obsidian">{tag}</span>}
        </span>
        <span className="text-sm text-ivory/65">{subtitle}</span>
      </span>
      <span className="text-2xl text-ivory/40 transition group-hover:translate-x-1 group-hover:text-ivory">›</span>
    </motion.button>
  );
}

export function Home() {
  const profile = useSticky((s) => s.profile);
  const [code, setCode] = useState('');
  const [rules, setRules] = useState(false);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col px-5 pb-10 pt-5">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={profile.name} avatar={profile.avatar} size={42} />
          <div>
            <div className="font-display font-bold leading-tight">{profile.name}</div>
            <div className="text-xs text-ivory/50">Guest · this tab</div>
          </div>
        </div>
        <button onClick={() => setRules(true)} className="rounded-xl border border-ivory/25 px-3 py-2 text-sm font-semibold text-ivory/85 hover:bg-white/5">
          How to play
        </button>
      </header>

      <div className="my-10 flex flex-col items-center gap-4">
        <AppIcon className="h-16 w-16" />
        <Wordmark size="lg" />
        <p className="font-display text-lg italic text-ivory/70">Simple. Social. Strategic.</p>
      </div>

      <div className="space-y-3">
        <ModeCard icon="🏆" title="Ranked" tag="4 humans" subtitle="Competitive matchmaking. No AI, ever." onClick={() => call('queue:join', { mode: 'ranked' })} />
        <ModeCard icon="♠" title="Classic" subtitle="Casual matchmaking with Gold & XP." onClick={() => call('queue:join', { mode: 'classic' })} />
      </div>

      <Panel className="mt-6 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold">Friendly</h2>
          <span className="text-xs text-ivory/50">Private room · no rating</span>
        </div>
        <Button className="w-full" onClick={() => call('room:create')} icon={<span>＋</span>}>Create room</Button>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length >= 4) call('room:join', { code: code.trim() });
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            placeholder="ROOM CODE"
            maxLength={6}
            className="min-w-0 flex-1 rounded-xl border border-ivory/20 bg-obsidian px-4 py-3 font-display text-lg font-bold tracking-[0.3em] text-ivory outline-none placeholder:tracking-widest placeholder:text-ivory/30 focus:border-crimson"
          />
          <Button variant="outline" disabled={code.length < 4}>Join</Button>
        </form>
      </Panel>

      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </div>
  );
}
