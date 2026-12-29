import { forwardRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { USERNAME_RE } from '@shared/rules';
import { call, saveProfile, useApp } from '../../lib/store';
import { AVATARS, Avatar } from '../Avatar';
import { Button } from '../ui';
import { HowToPlay } from '../HowToPlay';

const STEPS: [string, string, string][] = [
  ['🃏', 'Play 1–4 cards face down', 'Claim they match the rank on the table: Aces, then 2, 3 … King.'],
  ['🎭', 'Bluff if you need to', 'Your cards don’t have to match. One wrong card makes it a bluff.'],
  ['⚡', 'Call the bluff', 'Challenge before the next player discards. Wrong guess? You take the pile.'],
  ['👑', 'Empty your hand', 'First to get rid of every card — and survive the last challenge — wins.'],
];

export type PendingAction = 'friends' | null;

/** Right-hand "BLUFF ONLINE" panel: guest entry, then the existing play options (matchmaking / rooms). */
export const OnlinePanel = forwardRef<HTMLInputElement, { pending: PendingAction; clearPending: () => void }>(function OnlinePanel(
  { pending, clearPending }, inputRef,
) {
  const profile = useApp((s) => s.profile);
  const connected = useApp((s) => s.ready);
  const [editing, setEditing] = useState(false);
  const [rules, setRules] = useState(false);
  const showForm = !profile || editing;

  return (
    <section id="play" aria-labelledby="play-heading" className="glow-panel relative flex h-full flex-col overflow-hidden rounded-3xl p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-crimson/25 blur-3xl" />
      <header className="relative">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'animate-pulse bg-amber-400'}`} />
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-ivory/55">{connected ? 'Servers online' : 'Connecting…'}</span>
        </div>
        <h2 id="play-heading" className="mt-2 font-display text-3xl font-bold italic tracking-tight sm:text-4xl">BLUFF ONLINE</h2>
        <p className="text-ivory/70">Play the multiplayer bluffing card game online.</p>
      </header>

      <div className="relative mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.2em] text-ivory/70">How to play</h3>
          <button type="button" onClick={() => setRules(true)} className="text-xs font-semibold text-crimson-400 hover:text-crimson hover:underline">Full rules</button>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2">
          {STEPS.map(([icon, t, d], i) => (
            <li key={t} className="flex gap-3 rounded-xl border border-white/5 bg-white/[.03] p-3">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-crimson/20 text-lg" aria-hidden>
                {icon}
                <span className="absolute -left-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-crimson font-display text-[10px] font-bold">{i + 1}</span>
              </span>
              <div>
                <div className="text-sm font-semibold">{t}</div>
                <p className="text-xs leading-snug text-ivory/60">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="relative mt-6 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          {showForm ? (
            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <GuestForm
                ref={inputRef}
                initialName={editing ? profile?.name : undefined}
                initialAvatar={editing ? profile?.avatar : undefined}
                pending={pending}
                onDone={async () => {
                  setEditing(false);
                  if (pending === 'friends') {
                    clearPending();
                    await call('room:create');
                  }
                }}
                onCancel={editing ? () => setEditing(false) : undefined}
              />
            </motion.div>
          ) : (
            <motion.div key="modes" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <PlayOptions onEdit={() => setEditing(true)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </section>
  );
});

const GuestForm = forwardRef<HTMLInputElement, {
  initialName?: string; initialAvatar?: number; pending: PendingAction; onDone: () => void; onCancel?: () => void;
}>(function GuestForm({ initialName, initialAvatar, pending, onDone, onCancel }, ref) {
  const [name, setName] = useState(initialName ?? localStorage.getItem('bluff.lastName') ?? '');
  const [avatar, setAvatar] = useState(initialAvatar ?? Math.floor(Math.random() * AVATARS.length));
  const [busy, setBusy] = useState(false);
  const ready = useApp((s) => s.ready);
  const valid = USERNAME_RE.test(name);

  return (
    <form
      className="rounded-2xl border border-crimson/35 bg-obsidian/60 p-4 sm:p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy || !ready) return;
        setBusy(true);
        const ok = await saveProfile({ name, avatar });
        setBusy(false);
        if (ok) onDone();
      }}
    >
      {pending === 'friends' && (
        <p className="mb-3 rounded-lg bg-crimson/15 px-3 py-2 text-sm text-ivory/85">Pick a nickname and we’ll open a private room for you and your friends.</p>
      )}
      <label htmlFor="nickname" className="mb-2 block text-xs font-semibold uppercase tracking-widest text-ivory/60">Guest nickname</label>
      <div className="flex items-center gap-3">
        <Avatar name={name || '?'} avatar={avatar} size={48} />
        <input
          id="nickname"
          ref={ref}
          value={name}
          maxLength={16}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_]/g, ''))}
          placeholder="e.g. Kranthi_85"
          aria-describedby="nickname-help"
          className="min-w-0 flex-1 rounded-xl border border-ivory/20 bg-obsidian px-4 py-3 text-lg text-ivory outline-none transition placeholder:text-ivory/30 focus:border-crimson focus:shadow-glow"
        />
      </div>
      <p id="nickname-help" className={`mt-1.5 text-xs ${name && !valid ? 'text-crimson-400' : 'text-ivory/45'}`}>
        3–16 characters: letters, numbers and underscores.
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Avatar">
        {AVATARS.map((_, i) => (
          <button
            type="button"
            key={i}
            role="radio"
            aria-checked={avatar === i}
            aria-label={`Avatar ${i + 1}`}
            onClick={() => setAvatar(i)}
            className={`rounded-full p-0.5 transition ${avatar === i ? 'ring-2 ring-crimson ring-offset-2 ring-offset-obsidian' : 'opacity-60 hover:opacity-100'}`}
          >
            <Avatar name={name || 'B'} avatar={i} size={28} />
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button className="flex-1 !py-3.5 !text-base" disabled={!valid || busy || !ready}>
          {busy ? 'Entering…' : 'Enter game'} <span aria-hidden>→</span>
        </Button>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ivory/55">
        <span aria-hidden>✓</span> No account required — play instantly as a guest.
      </p>
    </form>
  );
});

/** The existing play options (formerly the Home screen): Ranked/Classic matchmaking, Friendly rooms. */
function PlayOptions({ onEdit }: { onEdit: () => void }) {
  const profile = useApp((s) => s.profile)!;
  const [code, setCode] = useState('');
  if (!profile) return null;
  return (
    <div className="rounded-2xl border border-crimson/35 bg-obsidian/60 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <Avatar name={profile.name} avatar={profile.avatar} size={44} />
        <div className="min-w-0 flex-1">
          <div className="text-xs text-ivory/55">Playing as</div>
          <div className="truncate font-display text-lg font-bold">{profile.name}</div>
        </div>
        <button type="button" onClick={onEdit} className="rounded-lg border border-ivory/20 px-3 py-1.5 text-xs font-semibold text-ivory/75 hover:border-ivory/50 hover:text-ivory">
          Change
        </button>
      </div>

      {/* The website is the guest trial: Classic matchmaking only. Ranked stays in the app and on the server. */}
      <div className="mt-4">
        <ModeButton icon="♠" title="Classic" subtitle="Quick match with 3 other players · Gold & XP" onClick={() => call('queue:join', { mode: 'classic' })} />
      </div>

      <div className="mt-4 border-t border-white/5 pt-4">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="font-display font-bold">Play with friends</span>
          <span className="text-xs text-ivory/50">Private room</span>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="sm:flex-1" onClick={() => call('room:create')}>Create room</Button>
          <form
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim().length >= 4) call('room:join', { code: code.trim() });
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="CODE"
              maxLength={6}
              aria-label="Room code"
              className="min-w-0 flex-1 rounded-xl border border-ivory/20 bg-obsidian px-3 py-2.5 font-display font-bold tracking-[0.25em] text-ivory outline-none placeholder:tracking-widest placeholder:text-ivory/30 focus:border-crimson"
            />
            <Button variant="outline" className="!px-4" disabled={code.length < 4}>Join</Button>
          </form>
        </div>
      </div>
    </div>
  );
}

function ModeButton({ icon, title, subtitle, onClick }: { icon: string; title: string; subtitle: string; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="group flex w-full items-center gap-4 rounded-xl border border-crimson/40 bg-gradient-to-r from-crimson/25 to-transparent p-3.5 text-left transition hover:border-crimson hover:shadow-glow"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-crimson text-xl" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display font-bold">{title}</span>
        <span className="block truncate text-xs text-ivory/60">{subtitle}</span>
      </span>
      <span aria-hidden className="text-xl text-ivory/40 transition group-hover:translate-x-0.5 group-hover:text-ivory">›</span>
    </motion.button>
  );
}
