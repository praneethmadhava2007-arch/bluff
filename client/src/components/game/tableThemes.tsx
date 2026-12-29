// Selectable table styles for the game screen. Purely cosmetic and saved per player in this browser:
// they never change gameplay and other players keep their own choice.
import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

export type TableShape = 'stadium' | 'octagon' | 'round';
export type TableThemeId = 'neon' | 'midnight' | 'wood' | 'cyber' | 'classic' | 'floating';

export interface TableTheme {
  id: TableThemeId;
  name: string;
  shape: TableShape;
  /** where the BLUFF wordmark sits relative to the turn pill */
  crest: 'above' | 'below';
  /** page background class */
  bg: string;
  /** class for the rail (outer ring) and felt (playing surface) */
  rail: string;
  felt: string;
  /** turn pill style */
  pill: 'dark' | 'lined' | 'hex';
  /** wordmark colour class */
  word: string;
  /** narrower oval for the round table */
  maxAspect?: number;
}

export const TABLE_THEMES: TableTheme[] = [
  { id: 'neon', name: 'Crimson Neon', shape: 'stadium', crest: 'below', bg: 'tbg-neon', rail: 'rail-neon', felt: 'felt-neon', pill: 'dark', word: 'word-ghost' },
  { id: 'midnight', name: 'Midnight', shape: 'stadium', crest: 'below', bg: 'tbg-midnight', rail: 'rail-midnight', felt: 'felt-midnight', pill: 'lined', word: 'word-slate' },
  { id: 'wood', name: 'Wooden Lounge', shape: 'stadium', crest: 'below', bg: 'tbg-wood', rail: 'rail-wood', felt: 'felt-wood', pill: 'dark', word: 'word-tan' },
  { id: 'cyber', name: 'Cyber Octagon', shape: 'octagon', crest: 'above', bg: 'tbg-cyber', rail: 'rail-cyber', felt: 'felt-cyber', pill: 'hex', word: 'word-rose' },
  { id: 'classic', name: 'Classic Suits', shape: 'stadium', crest: 'above', bg: 'tbg-classic', rail: 'rail-classic', felt: 'felt-classic', pill: 'dark', word: 'word-rose' },
  { id: 'floating', name: 'Floating Cards', shape: 'round', crest: 'above', bg: 'tbg-floating', rail: 'rail-floating', felt: 'felt-floating', pill: 'dark', word: 'word-rose', maxAspect: 1.4 },
];

const KEY = 'bluff.tableTheme';
const DEFAULT: TableThemeId = 'classic';

function readTheme(): TableThemeId {
  try {
    const v = localStorage.getItem(KEY) as TableThemeId | null;
    return v && TABLE_THEMES.some((t) => t.id === v) ? v : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** The player's chosen table style, persisted in localStorage and synced across this browser's tabs. */
export function useTableTheme(): [TableTheme, (id: TableThemeId) => void] {
  const [id, setId] = useState<TableThemeId>(readTheme);
  useEffect(() => {
    const on = (e: StorageEvent) => e.key === KEY && setId(readTheme());
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);
  const choose = (next: TableThemeId) => {
    setId(next);
    try {
      localStorage.setItem(KEY, next);
    } catch { /* private mode: keep it for this session only */ }
  };
  return [TABLE_THEMES.find((t) => t.id === id) ?? TABLE_THEMES[4], choose];
}

/** Octagon corner cuts in % of width (cx) and height (cy): wide table, or tall table for phones. */
const octCuts = (portrait: boolean) => (portrait ? { cx: 19.8, cy: 9 } : { cx: 9, cy: 19.8 });
const OCT = ({ cx, cy }: { cx: number; cy: number }) =>
  `polygon(${cx}% 0, ${100 - cx}% 0, 100% ${cy}%, 100% ${100 - cy}%, ${100 - cx}% 100%, ${cx}% 100%, 0 ${100 - cy}%, 0 ${cy}%)`;

/**
 * The table itself: rail + felt in the theme's shape. Children render on the felt.
 * Stadium = pill-shaped table with round ends; octagon = angular cyber table; round = oval ring.
 */
export function TableSurface({ theme, width, portrait = false, children }: { theme: TableTheme; width: number; portrait?: boolean; children?: ReactNode }) {
  const inset = Math.max(8, width * (portrait ? 0.035 : 0.022));
  if (theme.shape === 'octagon') {
    const { cx, cy } = octCuts(portrait);
    return (
      <>
        {/* glow + rail drawn as SVG so the neon edge follows the cut corners */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polygon points={`${cx},0 ${100 - cx},0 100,${cy} 100,${100 - cy} ${100 - cx},100 ${cx},100 0,${100 - cy} 0,${cy}`} className="oct-rail" vectorEffect="non-scaling-stroke" />
          {/* bright neon segments on the diagonals */}
          {[[cx, 0, 0, cy], [100 - cx, 0, 100, cy], [100, 100 - cy, 100 - cx, 100], [0, 100 - cy, cx, 100]].map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="oct-neon" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className={`absolute ${theme.felt}`} style={{ inset, clipPath: OCT({ cx, cy }) }}>
          {children}
        </div>
      </>
    );
  }
  const radius = '9999px';
  const round = theme.shape === 'round';
  return (
    <>
      <div className={`absolute inset-0 ${theme.rail}`} style={{ borderRadius: round ? '50%' : radius }} />
      <div className={`absolute ${theme.felt}`} style={{ inset, borderRadius: round ? '50%' : radius }}>
        <div className="absolute inset-[6px] border border-white/[.07]" style={{ borderRadius: round ? '50%' : radius }} />
        {children}
      </div>
    </>
  );
}

/** Background decoration behind the table (floating cards for that theme). */
export function TableBackdrop({ theme }: { theme: TableTheme }) {
  if (theme.id !== 'floating') return null;
  const cards = [
    { x: '6%', y: '14%', r: -18, d: 0 }, { x: '84%', y: '10%', r: 22, d: 1.2 },
    { x: '4%', y: '58%', r: 14, d: 2.1 }, { x: '88%', y: '56%', r: -14, d: 0.6 },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {cards.map((c, i) => (
        <motion.div
          key={i}
          className="absolute h-[70px] w-[50px] rounded-md border border-[#ff8a9a]/40 bg-gradient-to-br from-[#c0405a]/45 to-[#5b1424]/30 shadow-[0_0_18px_rgba(232,56,79,.35)] sm:h-[92px] sm:w-[66px]"
          style={{ left: c.x, top: c.y }}
          initial={{ rotate: c.r }}
          animate={{ y: [0, -10, 0], rotate: [c.r, c.r + 4, c.r] }}
          transition={{ duration: 6, repeat: Infinity, delay: c.d, ease: 'easeInOut' }}
        >
          <span className="absolute inset-0 grid place-items-center text-xl text-white/35">{['♠', '♦', '♥', '♣'][i]}</span>
        </motion.div>
      ))}
    </div>
  );
}

/** Small preview used in the table-style picker. */
export function ThemeSwatch({ theme, selected, onClick }: { theme: TableTheme; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`group flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold transition ${
        selected ? 'border-crimson bg-crimson/15 text-ivory shadow-glow' : 'border-white/10 text-ivory/70 hover:border-white/30 hover:text-ivory'
      }`}
    >
      <span className={`relative block h-[54px] w-[92px] overflow-hidden rounded-lg ${theme.bg}`}>
        <span className="absolute inset-x-[10%] inset-y-[16%]">
          <TableSurface theme={theme} width={74} />
        </span>
      </span>
      {theme.name}
    </button>
  );
}
