import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FRIENDLY_CHALLENGE_OPTIONS, FRIENDLY_TIMER_OPTIONS } from '@shared/rules';
import { call, notify, useSticky } from '../lib/store';
import { Avatar } from '../components/Avatar';
import { Button, Panel } from '../components/ui';
import { HowToPlay } from '../components/HowToPlay';
import { WebBannerAd } from '../components/WebBannerAd';

function Chips({ options, value, onPick, disabled, suffix = '' }: { options: number[]; value: number; onPick: (n: number) => void; disabled: boolean; suffix?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          disabled={disabled}
          onClick={() => onPick(o)}
          className={`min-w-12 rounded-lg px-3 py-1.5 font-display text-sm font-bold transition ${
            o === value ? 'bg-crimson text-white shadow-glow' : 'border border-ivory/20 text-ivory/75 enabled:hover:border-ivory/60'
          } disabled:cursor-default`}
        >
          {o}{suffix}
        </button>
      ))}
    </div>
  );
}

export function Lobby() {
  const lobby = useSticky((s) => s.lobby);
  const [rules, setRules] = useState(false);
  const me = lobby.seats.find((s) => s.playerId === lobby.you);
  const isHost = lobby.hostId === lobby.you;
  const allReady = lobby.seats.length === 4 && lobby.seats.every((s) => s.ready && s.connected);
  const { turnSeconds, challenges } = lobby.settings;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lobby.code);
      notify('Room code copied');
    } catch {
      notify(`Room code: ${lobby.code}`);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--ad-banner-h,0px))] max-w-xl flex-col px-5 pb-8 pt-5">
      <header className="flex items-center justify-between">
        <button onClick={() => call('room:leave')} className="rounded-lg px-2 py-1 text-ivory/70 hover:text-ivory">‹ Leave</button>
        <h1 className="font-display text-lg font-bold">Friendly Room</h1>
        <button onClick={() => setRules(true)} className="rounded-lg px-2 py-1 text-sm text-ivory/70 hover:text-ivory">Rules</button>
      </header>

      <button onClick={copy} className="group mx-auto mt-6 flex flex-col items-center rounded-2xl border border-dashed border-crimson/60 px-8 py-4 hover:bg-crimson/10">
        <span className="text-xs font-semibold uppercase tracking-[0.25em] text-ivory/55">Room code · tap to copy</span>
        <span className="mt-1 font-display text-4xl font-bold tracking-[0.25em]">{lobby.code}</span>
      </button>

      <Panel className="mt-6 divide-y divide-white/5">
        {[0, 1, 2, 3].map((i) => {
          const s = lobby.seats[i];
          return (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <AnimatePresence mode="wait">
                {s ? (
                  <motion.div key={s.playerId} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex flex-1 items-center gap-3">
                    <Avatar name={s.name} avatar={s.avatar} size={40} dim={!s.connected} />
                    <div className="flex-1">
                      <div className="font-semibold">
                        {s.name} {s.playerId === lobby.you && <span className="text-ivory/50">(You)</span>}
                      </div>
                      <div className="text-xs text-ivory/50">{s.isHost ? 'Host' : 'Joined'}</div>
                    </div>
                    {isHost && s.playerId !== lobby.you && (
                      <button onClick={() => call('room:kick', { playerId: s.playerId })} className="rounded-md px-2 py-1 text-xs text-ivory/40 hover:bg-white/5 hover:text-crimson-400">
                        Remove
                      </button>
                    )}
                    <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${s.ready ? 'bg-emerald-500/90 text-white' : 'border border-ivory/25 text-ivory/30'}`}>
                      {s.ready ? '✓' : '…'}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-1 items-center gap-3 text-ivory/35">
                    <div className="grid h-10 w-10 place-items-center rounded-full border-2 border-dashed border-ivory/20">?</div>
                    Waiting for player…
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </Panel>

      <Panel className="mt-4 space-y-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold">Match settings</h2>
          {!isHost && <span className="text-xs text-ivory/45">Set by host</span>}
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-ivory/55">Turn timer</div>
          <Chips options={FRIENDLY_TIMER_OPTIONS} value={turnSeconds} suffix="s" disabled={!isHost}
            onPick={(n) => call('room:settings', { turnSeconds: n, challenges })} />
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-ivory/55">Challenges per player</div>
          <Chips options={FRIENDLY_CHALLENGE_OPTIONS} value={challenges} disabled={!isHost}
            onPick={(n) => call('room:settings', { turnSeconds, challenges: n })} />
        </div>
        <p className="text-xs text-ivory/45">Friendly matches award no Gold, XP or rating. Changing settings resets ready status.</p>
      </Panel>

      <div className="mt-auto flex gap-3 pt-6">
        <Button variant={me?.ready ? 'muted' : 'outline'} className="flex-1" onClick={() => call('room:ready', { ready: !me?.ready })}>
          {me?.ready ? 'Not ready' : 'Ready'}
        </Button>
        {isHost && (
          <Button className="flex-1" disabled={!allReady} onClick={() => call('room:start')}>
            Start match
          </Button>
        )}
      </div>
      {!allReady && (
        <p className="mt-3 text-center text-sm text-ivory/50">
          {lobby.seats.length < 4 ? `Share the code — ${4 - lobby.seats.length} more needed.` : 'Waiting for everyone to be ready…'}
        </p>
      )}
      <WebBannerAd placement="lobby" className="mt-4" />
      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </div>
  );
}
