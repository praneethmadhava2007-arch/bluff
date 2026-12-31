import { useState } from 'react';
import { motion } from 'framer-motion';
import { USERNAME_RE } from '@shared/rules';
import { saveProfile } from '../lib/store';
import { AVATARS, Avatar } from '../components/Avatar';
import { Button } from '../components/ui';
import { AppIcon, Wordmark } from '../components/Brand';

export function ProfileSetup() {
  const [name, setName] = useState(localStorage.getItem('bluff.lastName') ?? '');
  const [avatar, setAvatar] = useState(Math.floor(Math.random() * AVATARS.length));
  const [busy, setBusy] = useState(false);
  const valid = USERNAME_RE.test(name);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 py-10">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-6 flex flex-col items-center gap-5">
        <AppIcon className="h-20 w-20" />
        <Wordmark size="lg" />
        <p className="text-center text-ivory/70">A multiplayer bluffing card game for everyone.</p>
      </motion.div>

      <form
        className="w-full space-y-6 rounded-2xl border border-crimson/30 bg-obsidian-800/70 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy) return;
          setBusy(true);
          await saveProfile({ name, avatar });
          setBusy(false);
        }}
      >
        <h1 className="font-display text-2xl font-bold">Set up your profile</h1>
        <div className="flex justify-center">
          <Avatar name={name || '?'} avatar={avatar} size={88} />
        </div>
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-ivory/60">Player name</label>
          <input
            autoFocus
            value={name}
            maxLength={16}
            onChange={(e) => setName(e.target.value.replace(/\s/g, ''))}
            placeholder="e.g. Kranthi_85"
            className="w-full rounded-xl border border-ivory/20 bg-obsidian px-4 py-3 text-lg text-ivory outline-none placeholder:text-ivory/30 focus:border-crimson"
          />
          <p className={`mt-1.5 text-xs ${name && !valid ? 'text-crimson-400' : 'text-ivory/45'}`}>
            3–16 characters: letters, numbers and underscores.
          </p>
        </div>
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-widest text-ivory/60">Avatar</label>
          <div className="grid grid-cols-8 gap-2">
            {AVATARS.map((_, i) => (
              <button
                type="button"
                key={i}
                onClick={() => setAvatar(i)}
                className={`rounded-full p-0.5 transition ${avatar === i ? 'ring-2 ring-crimson ring-offset-2 ring-offset-obsidian-800' : 'opacity-70 hover:opacity-100'}`}
                aria-label={`Avatar ${i + 1}`}
              >
                <Avatar name={name || 'B'} avatar={i} size={34} />
              </button>
            ))}
          </div>
        </div>
        <Button className="w-full" disabled={!valid || busy}>Continue</Button>
      </form>
    </div>
  );
}
