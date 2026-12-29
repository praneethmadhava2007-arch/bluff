// Phone frames with small, real-component renderings of BLUFF screens for the app promo.
import type { ReactNode } from 'react';
import type { Card, Rank, Suit } from '@shared/types';
import { Avatar } from '../Avatar';
import { CardBack, CardFace } from '../PlayingCard';
import { JesterHat } from '../Brand';
import { PACKS, PackArt } from './packs';

export function Phone({ children, className = '', tilt = 0 }: { children: ReactNode; className?: string; tilt?: number }) {
  return (
    <div
      className={`relative shrink-0 rounded-[34px] border-[6px] border-[#0b0b0d] bg-[#0b0b0d] shadow-[0_30px_60px_-20px_rgba(0,0,0,.8),0_0_0_1px_rgba(244,237,227,.12),0_0_40px_rgba(197,46,67,.25)] ${className}`}
      style={{ width: 196, height: 404, transform: tilt ? `rotate(${tilt}deg)` : undefined }}
      aria-hidden
    >
      <div className="absolute left-1/2 top-1.5 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-black" />
      <div className="relative h-full w-full overflow-hidden rounded-[28px] bg-obsidian">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_50%_0%,rgba(197,46,67,.35),transparent_60%)]" />
        <div className="relative flex h-full flex-col px-3 pb-3 pt-7 text-ivory">{children}</div>
      </div>
    </div>
  );
}

const c = (rank: number, suit: Suit, id: string): Card => ({ id, rank: rank as Rank, suit });

function MiniHeader({ title }: { title: string }) {
  return (
    <div className="mb-2 flex items-center justify-between text-[9px] font-semibold text-ivory/70">
      <span>‹</span>
      <span className="font-display text-[11px] font-bold text-ivory">{title}</span>
      <span>⋯</span>
    </div>
  );
}

/** In-match table screen. */
export function ScreenTable() {
  const names = ['Aarav_21', 'Mira_07', 'Dev_18'];
  return (
    <>
      <MiniHeader title="Classic Match" />
      <div className="relative flex-1">
        <div className="table-felt absolute inset-x-[16%] bottom-[4%] top-[10%] rounded-[999px]" />
        <div className="absolute left-1/2 top-0 flex -translate-x-1/2 flex-col items-center"><Avatar name={names[0]} avatar={0} size={30} /><span className="text-[8px]">{names[0]}</span></div>
        <div className="absolute left-0 top-[44%] flex flex-col items-center"><Avatar name={names[1]} avatar={4} size={30} /><span className="text-[8px]">{names[1]}</span></div>
        <div className="absolute right-0 top-[44%] flex flex-col items-center"><Avatar name={names[2]} avatar={2} size={30} /><span className="text-[8px]">{names[2]}</span></div>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <span className="text-[7px] font-bold uppercase tracking-[0.25em] text-ivory/60">Now playing</span>
          <span className="font-display text-sm font-bold italic">QUEENS</span>
          <div className="relative h-14 w-12">
            {[-10, 4, -3].map((r, i) => (
              <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${r}deg)` }}><CardBack width={34} /></div>
            ))}
          </div>
          <span className="rounded-full bg-obsidian/85 px-2 py-0.5 text-[8px] font-semibold">Mira_07: 2 × Jacks</span>
        </div>
      </div>
      <div className="relative mt-1 h-[58px]">
        {[c(1, 'S', 'a'), c(10, 'H', 'b'), c(12, 'D', 'c'), c(12, 'C', 'd'), c(13, 'H', 'e')].map((card, i) => (
          <div key={card.id} className="absolute bottom-0" style={{ left: 10 + i * 30, transform: i === 2 || i === 3 ? 'translateY(-8px)' : undefined }}>
            <CardFace card={card} width={40} className={i === 2 || i === 3 ? 'ring-2 ring-crimson' : ''} />
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-center font-display text-[9px] font-bold uppercase">
        <span className="rounded-md border border-ivory/60 py-1.5">Challenge</span>
        <span className="rounded-md bg-crimson py-1.5">Play 2 as Q</span>
      </div>
    </>
  );
}

const RANKS = ['Legend', 'Mastermind', 'Strategist', 'Tactician', 'Trickster', 'Deceiver', 'Pretender', 'Novice'];

/** Ranked ladder screen (BLUFF-themed rank names from the spec). */
export function ScreenRanked() {
  return (
    <>
      <MiniHeader title="Ranked Season" />
      <div className="mb-2 rounded-xl border border-crimson/40 bg-crimson/15 p-2 text-center">
        <div className="text-[8px] uppercase tracking-widest text-ivory/60">Your rank</div>
        <div className="font-display text-base font-bold italic">Tactician</div>
        <div className="mx-auto mt-1 h-1.5 w-4/5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[62%] rounded-full bg-crimson" /></div>
      </div>
      <div className="flex-1 space-y-1">
        {RANKS.map((r, i) => (
          <div key={r} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-[10px] ${r === 'Tactician' ? 'bg-ivory text-obsidian' : 'bg-white/5'}`}>
            <span className="font-display font-bold opacity-60">{8 - i}</span>
            <span className="flex-1 font-semibold">{r}</span>
            {i === 0 && <span>👑</span>}
          </div>
        ))}
      </div>
      <div className="mt-2 rounded-lg bg-crimson py-1.5 text-center font-display text-[10px] font-bold uppercase">Find ranked match</div>
    </>
  );
}

/** Private room with friends. */
export function ScreenFriends() {
  return (
    <>
      <MiniHeader title="Friendly Room" />
      <div className="mx-auto mb-2 rounded-xl border border-dashed border-crimson/60 px-4 py-1.5 text-center">
        <div className="text-[7px] uppercase tracking-widest text-ivory/55">Room code</div>
        <div className="font-display text-base font-bold tracking-[0.2em]">BLF982</div>
      </div>
      <div className="flex-1 space-y-1">
        {[['Kranthi_85', 5, true], ['Aarav_21', 0, true], ['Mira_07', 4, true], ['Dev_18', 2, false]].map(([n, a, r]) => (
          <div key={n as string} className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1.5 text-[10px]">
            <Avatar name={n as string} avatar={a as number} size={20} />
            <span className="flex-1 font-semibold">{n}</span>
            <span className={`grid h-4 w-4 place-items-center rounded-full text-[8px] ${r ? 'bg-emerald-500' : 'border border-ivory/30'}`}>{r ? '✓' : '…'}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-center font-display text-[9px] font-bold uppercase">
        <span className="rounded-md border border-ivory/60 py-1.5">Invite</span>
        <span className="rounded-md bg-crimson py-1.5">Start</span>
      </div>
    </>
  );
}

/** Global leaderboard. */
export function ScreenLeaderboard() {
  const rows: [string, number, number][] = [['ShadowAce', 2384, 6], ['Mira_07', 2311, 4], ['TrickyTej', 2265, 3], ['Aarav_21', 2198, 0], ['Nova_X', 2150, 7], ['Kranthi_85', 2102, 5]];
  return (
    <>
      <MiniHeader title="Leaderboard" />
      <div className="mb-2 grid grid-cols-3 gap-1 rounded-lg bg-white/5 p-0.5 text-center text-[9px] font-semibold">
        <span className="rounded-md bg-crimson py-1">Global</span><span className="py-1 text-ivory/60">Regional</span><span className="py-1 text-ivory/60">Friends</span>
      </div>
      <div className="flex-1 space-y-1">
        {rows.map(([n, r, a], i) => (
          <div key={n} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[10px] ${n === 'Kranthi_85' ? 'bg-crimson/25 ring-1 ring-crimson' : 'bg-white/5'}`}>
            <span className={`w-4 text-center font-display font-bold ${i < 3 ? 'text-amber-300' : 'text-ivory/50'}`}>{i + 1}</span>
            <Avatar name={n} avatar={a} size={18} />
            <span className="flex-1 font-semibold">{n}</span>
            <span className="font-display font-bold tabular-nums">{r}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Player profile. */
export function ScreenProfile() {
  return (
    <>
      <MiniHeader title="Profile" />
      <div className="flex flex-col items-center">
        <div className="rounded-full p-0.5 ring-2 ring-crimson shadow-glow"><Avatar name="Kranthi_85" avatar={5} size={56} /></div>
        <div className="mt-1.5 font-display text-sm font-bold">Kranthi_85</div>
        <div className="text-[9px] text-ivory/55">Level 24 · Tactician</div>
      </div>
      <div className="my-2 grid grid-cols-3 gap-1 text-center">
        {[['412', 'Matches'], ['57%', 'Win rate'], ['96', 'Bluffs']].map(([v, l]) => (
          <div key={l} className="rounded-lg bg-white/5 py-1.5"><div className="font-display text-xs font-bold">{v}</div><div className="text-[7px] uppercase tracking-wider text-ivory/50">{l}</div></div>
        ))}
      </div>
      <div className="text-[8px] font-bold uppercase tracking-widest text-ivory/50">Achievements</div>
      <div className="mt-1 grid grid-cols-4 gap-1">
        {['🎯', '🃏', '🔥', '🏆', '🤝', '⭐', '🎭', '👑'].map((e, i) => (
          <div key={i} className={`grid aspect-square place-items-center rounded-lg text-sm ${i < 5 ? 'bg-crimson/20 ring-1 ring-crimson/50' : 'bg-white/5 opacity-40'}`}>{e}</div>
        ))}
      </div>
    </>
  );
}

/** Expansion pack collection. */
export function ScreenPacks() {
  return (
    <>
      <MiniHeader title="Expansion Packs" />
      <div className="grid flex-1 grid-cols-2 place-items-center gap-1">
        {PACKS.slice(0, 4).map((t) => <PackArt key={t.id} theme={t} width={78} />)}
      </div>
      <div className="mt-1 flex items-center justify-center gap-1 text-[9px] text-ivory/60"><JesterHat className="w-3" /> Collect themed card designs</div>
    </>
  );
}
