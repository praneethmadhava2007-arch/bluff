import type { ReactNode } from 'react';
import type { Card, Rank, Suit } from '@shared/types';
import { AppIcon } from '../Brand';
import { CardBack, CardFace } from '../PlayingCard';
import { Carousel } from './Carousel';
import { Phone, ScreenFriends, ScreenLeaderboard, ScreenPacks, ScreenProfile, ScreenRanked, ScreenTable } from './PhoneMockup';

import { StoreButtons } from './StoreButtons';

const card = (rank: number, suit: Suit): Card => ({ id: `${rank}${suit}`, rank: rank as Rank, suit });

/** Fanned playing cards behind the phones. */
function CardArt({ variant }: { variant: number }) {
  const sets: Card[][] = [
    [card(1, 'S'), card(13, 'H'), card(12, 'C'), card(11, 'D')],
    [card(12, 'H'), card(12, 'S'), card(12, 'D')],
    [card(1, 'H'), card(1, 'C'), card(10, 'S')],
  ];
  const cards = sets[variant % sets.length];
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div className="absolute left-0 top-[34%]">
        {cards.map((c, i) => (
          <div key={c.id} className="absolute left-0 top-0" style={{ transform: `translate(${i * 16}px, ${i * 10}px) rotate(${-24 + i * 9}deg)`, transformOrigin: '50% 100%' }}>
            <CardFace card={c} width={72} />
          </div>
        ))}
      </div>
      <div className="absolute bottom-6 right-0">
        {[0, 1].map((i) => (
          <div key={i} className="absolute bottom-0 right-0" style={{ transform: `translate(${-i * 18}px, ${-i * 6}px) rotate(${16 + i * 10}deg)` }}>
            <CardBack width={66} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Slide({ phone, title, text, variant }: { phone: ReactNode; title: string; text: string; variant: number }) {
  return (
    <div className="relative flex flex-col items-center gap-5 pb-1 pt-2 sm:flex-row sm:items-center sm:gap-6">
      <div className="relative flex h-[420px] w-full max-w-[320px] shrink-0 items-center justify-center pl-14 sm:w-[320px]">
        <CardArt variant={variant} />
        <div className="relative">{phone}</div>
      </div>
      <div className="max-w-xs text-center sm:text-left">
        <div className="font-display text-xs font-bold uppercase tracking-[0.3em] text-crimson-400">Coming to the app</div>
        <h3 className="mt-1 font-display text-2xl font-bold">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-ivory/70">{text}</p>
      </div>
    </div>
  );
}

export const APP_FEATURES = [
  { key: 'ranked', icon: '🏆', title: 'Ranked matches', text: 'Climb from Novice to Legend in seasonal ranked play — four real players, every match.', phone: <ScreenRanked /> },
  { key: 'classic', icon: '♠', title: 'Classic matches', text: 'Quick casual games with Gold and XP rewards, whenever you have five minutes.', phone: <ScreenTable /> },
  { key: 'friends', icon: '🤝', title: 'Play with friends', text: 'Private rooms with a code. Set the timer and challenges, then call each other’s bluffs.', phone: <ScreenFriends /> },
  { key: 'leaderboard', icon: '🌍', title: 'Global leaderboard', text: 'See where you stand globally, in your region and among your friends.', phone: <ScreenLeaderboard /> },
  { key: 'profile', icon: '🎭', title: 'Player profiles', text: 'Show off your level, win rate, achievements and favourite card designs.', phone: <ScreenProfile /> },
  { key: 'packs', icon: '🃏', title: 'Exclusive expansion packs', text: 'Collect themed card designs and table styles. Cosmetic only — they never change the game.', phone: <ScreenPacks /> },
] as const;

export function AppPanel() {
  return (
    <section id="app" aria-labelledby="app-heading" className="glow-panel relative flex h-full flex-col overflow-hidden rounded-3xl p-5 sm:p-7">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-crimson/30 blur-3xl" />
      <header className="relative flex items-center gap-4">
        <AppIcon className="h-14 w-14 shrink-0" />
        <div>
          <h2 id="app-heading" className="font-display text-3xl font-bold italic tracking-tight sm:text-4xl">BLUFF APP</h2>
          <p className="text-ivory/70">The complete BLUFF experience.</p>
        </div>
      </header>

      <Carousel
        className="relative mt-4"
        label="BLUFF app features"
        slides={APP_FEATURES.map((f, i) => ({
          key: f.key,
          title: f.title,
          node: (
            <Slide
              variant={i}
              title={f.title}
              text={f.text}
              phone={<Phone tilt={-3}>{f.phone}</Phone>}
            />
          ),
        }))}
      />

      <ul className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {APP_FEATURES.map((f) => (
          <li key={f.key} className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[.03] px-3 py-2 text-sm">
            <span aria-hidden className="text-base">{f.icon}</span>
            <span className="font-medium text-ivory/85">{f.title}</span>
          </li>
        ))}
      </ul>

      <div className="relative mt-6">
        <StoreButtons />
      </div>
    </section>
  );
}
