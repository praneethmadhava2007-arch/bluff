// BLUFF Expansion Packs — promotional visual concepts only (no purchases, no randomised rewards, no gameplay effect).
import { useId } from 'react';
import type { Card } from '@shared/types';
import { RANK_LABEL } from '@shared/rules';

export interface PackTheme {
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** packaging gradient stops */
  pack: [string, string, string];
  accent: string;
  ink: string; // text colour on the pack
  cardFace: { bg: string; red: string; black: string };
}

export const PACKS: PackTheme[] = [
  {
    id: 'crimson', name: 'Classic Crimson', tagline: 'The original deck',
    description: 'The signature BLUFF look: deep crimson, ivory trim and the jester crown at the centre of every card.',
    pack: ['#E04A5F', '#C52E43', '#6E1424'], accent: '#F4EDE3', ink: '#F4EDE3',
    cardFace: { bg: '#F4EDE3', red: '#C52E43', black: '#171719' },
  },
  {
    id: 'midnight', name: 'Midnight', tagline: 'After-hours elegance',
    description: 'Ink-blue backs with a silver crescent and scattered stars, made for late-night tables.',
    pack: ['#2B3A67', '#151C38', '#07091A'], accent: '#C9D3EA', ink: '#E7ECF8',
    cardFace: { bg: '#EEF1F8', red: '#B0304A', black: '#151C38' },
  },
  {
    id: 'gold', name: 'Royal Gold', tagline: 'Fit for the court',
    description: 'Obsidian and gold leaf with a filigree crown frame — the deck a Mastermind would deal.',
    pack: ['#3A2E12', '#1B160A', '#0E0B05'], accent: '#E8B84A', ink: '#F5D88C',
    cardFace: { bg: '#FBF4E2', red: '#A8233A', black: '#2A2110' },
  },
  {
    id: 'neon', name: 'Neon', tagline: 'Arcade after dark',
    description: 'Electric magenta and cyan line-work on black, glowing like a back-alley arcade sign.',
    pack: ['#2A0F3A', '#12061C', '#05020A'], accent: '#FF3EA5', ink: '#7DF9FF',
    cardFace: { bg: '#F6F2FB', red: '#E0207F', black: '#1A0B27' },
  },
  {
    id: 'cosmic', name: 'Cosmic', tagline: 'Bluff across the galaxy',
    description: 'A violet nebula, a ringed planet and a field of stars on every card back.',
    pack: ['#6B3FA0', '#2E1655', '#120726'], accent: '#C8A6FF', ink: '#F1E8FF',
    cardFace: { bg: '#F3EEFB', red: '#B02E6A', black: '#22113F' },
  },
  {
    id: 'festival', name: 'Festival', tagline: 'Lights, colour, celebration',
    description: 'Marigold, saffron and rangoli patterns for game nights with family and friends.',
    pack: ['#FFB13B', '#E2611F', '#8E1E3A'], accent: '#FFE08A', ink: '#FFF6E0',
    cardFace: { bg: '#FFF7E8', red: '#C8361F', black: '#3B1A12' },
  },
];

/** Theme-specific artwork drawn inside a 100×140 card-back viewBox. */
function BackArt({ t, uid }: { t: PackTheme; uid: string }) {
  switch (t.id) {
    case 'crimson':
      return (
        <g>
          <pattern id={`p${uid}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3" height="8" fill="#fff" opacity=".07" />
          </pattern>
          <rect width="100" height="140" fill={`url(#p${uid})`} />
          <Jester x={50} y={72} s={0.42} fill={t.accent} />
        </g>
      );
    case 'midnight':
      return (
        <g>
          {STARS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.35 + (i % 3) * 0.2} />)}
          <circle cx="50" cy="66" r="20" fill={t.accent} />
          <circle cx="58" cy="60" r="18" fill={t.pack[1]} />
          <Jester x={50} y={112} s={0.18} fill={t.accent} />
        </g>
      );
    case 'gold':
      return (
        <g fill="none" stroke={t.accent} strokeWidth="1.1">
          <rect x="14" y="16" width="72" height="108" rx="6" />
          <rect x="18" y="20" width="64" height="100" rx="4" opacity=".6" />
          {[[14, 16], [86, 16], [14, 124], [86, 124]].map(([x, y], i) => (
            <path key={i} d={`M${x} ${y + (y < 70 ? 12 : -12)} Q${x} ${y} ${x + (x < 50 ? 12 : -12)} ${y}`} strokeWidth="2.2" />
          ))}
          <path d="M50 34 C60 44 60 58 50 64 C40 58 40 44 50 34Z M50 106 C60 96 60 82 50 76 C40 82 40 96 50 106Z" opacity=".5" />
          <Jester x={50} y={72} s={0.36} fill={t.accent} />
        </g>
      );
    case 'neon':
      return (
        <g fill="none" strokeWidth="1.2">
          {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1="0" x2="100" y1={92 + i * 9} y2={92 + i * 9} stroke="#7DF9FF" opacity={0.15 + i * 0.08} />)}
          {[-3, -2, -1, 0, 1, 2, 3].map((i) => <line key={`v${i}`} x1={50 + i * 6} y1="92" x2={50 + i * 26} y2="140" stroke="#7DF9FF" opacity=".35" />)}
          <circle cx="50" cy="58" r="26" stroke={t.accent} strokeWidth="2" style={{ filter: `drop-shadow(0 0 3px ${t.accent})` }} />
          <Jester x={50} y={60} s={0.34} fill="none" stroke={t.accent} />
        </g>
      );
    case 'cosmic':
      return (
        <g>
          <radialGradient id={`n${uid}`} cx="35%" cy="35%" r="70%">
            <stop offset="0" stopColor="#FF7AC8" stopOpacity=".55" />
            <stop offset=".5" stopColor="#7B4CD6" stopOpacity=".35" />
            <stop offset="1" stopColor="#120726" stopOpacity="0" />
          </radialGradient>
          <rect width="100" height="140" fill={`url(#n${uid})`} />
          {STARS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r * 0.9} fill="#fff" opacity={0.5} />)}
          <circle cx="50" cy="72" r="17" fill="#C8A6FF" />
          <circle cx="45" cy="67" r="6" fill="#fff" opacity=".25" />
          <ellipse cx="50" cy="74" rx="32" ry="8" fill="none" stroke="#F1E8FF" strokeWidth="2.2" transform="rotate(-18 50 74)" opacity=".85" />
        </g>
      );
    case 'festival':
    default:
      return (
        <g>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <ellipse key={i} cx="50" cy="70" rx="8" ry="24" fill={i % 2 ? t.accent : '#fff'} opacity={i % 2 ? 0.9 : 0.35}
              transform={`rotate(${i * 22.5} 50 70)`} />
          ))}
          <circle cx="50" cy="70" r="9" fill={t.pack[2]} />
          <circle cx="50" cy="70" r="4" fill={t.accent} />
          {[[18, 22], [82, 22], [18, 118], [82, 118]].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              {[0, 1, 2, 3].map((k) => <ellipse key={k} rx="2.5" ry="6" fill={t.accent} transform={`rotate(${k * 45})`} />)}
            </g>
          ))}
        </g>
      );
  }
}

const STARS: [number, number, number][] = [
  [12, 14, 0.9], [30, 28, 0.6], [74, 12, 1.1], [88, 34, 0.7], [20, 52, 0.6], [84, 62, 0.9], [10, 92, 1], [30, 120, 0.7],
  [62, 106, 0.6], [90, 120, 1], [70, 130, 0.6], [44, 18, 0.5],
];

function Jester({ x, y, s, fill, stroke }: { x: number; y: number; s: number; fill: string; stroke?: string }) {
  return (
    <g transform={`translate(${x - 60 * s} ${y - 46 * s}) scale(${s})`} fill={fill} stroke={stroke} strokeWidth={stroke ? 4 : 0}>
      <path d="M31 66C27 54 21 48 14 45C29 41 40 46 45 55C45 35 57 19 77 13C67 25 67 40 72 55C80 45 92 42 106 45C99 49 93 56 89 66Q60 58 31 66Z" />
      <circle cx="13" cy="45" r="7" />
      <circle cx="78" cy="12" r="7" />
      <circle cx="107" cy="45" r="7" />
      <path d="M30 71Q60 62 90 71L88 79Q60 71 32 79Z" />
    </g>
  );
}

/** Unique card-back artwork for a pack theme. */
export function ThemedCardBack({ theme, width = 80, className = '' }: { theme: PackTheme; width?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 140" width={width} height={width * 1.4} className={`shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,.45)] ${className}`} role="img" aria-label={`${theme.name} card back`}>
      <defs>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.pack[0]} />
          <stop offset=".55" stopColor={theme.pack[1]} />
          <stop offset="1" stopColor={theme.pack[2]} />
        </linearGradient>
        <clipPath id={`c${uid}`}><rect x="0" y="0" width="100" height="140" rx="9" /></clipPath>
      </defs>
      <g clipPath={`url(#c${uid})`}>
        <rect width="100" height="140" fill={`url(#g${uid})`} />
        <BackArt t={theme} uid={uid} />
      </g>
      <rect x="1" y="1" width="98" height="138" rx="8.5" fill="none" stroke={theme.accent} strokeOpacity=".85" strokeWidth="2" />
      <rect x="6" y="6" width="88" height="128" rx="5" fill="none" stroke={theme.accent} strokeOpacity=".35" strokeWidth="1" />
    </svg>
  );
}

/** A sample card face in the pack's palette (for previews). */
export function ThemedCardFace({ theme, card, width = 80 }: { theme: PackTheme; card: Pick<Card, 'rank' | 'suit'>; width?: number }) {
  const red = card.suit === 'H' || card.suit === 'D';
  const color = red ? theme.cardFace.red : theme.cardFace.black;
  const sym = { S: '♠', H: '♥', D: '♦', C: '♣' }[card.suit];
  const label = RANK_LABEL[card.rank];
  return (
    <div className="relative shrink-0 overflow-hidden rounded-[9%/6.5%] shadow-card" style={{ width, height: width * 1.4, background: theme.cardFace.bg, color, boxShadow: `inset 0 0 0 2px ${theme.accent}55, 0 6px 16px rgba(0,0,0,.45)` }}>
      <div className="absolute left-[9%] top-[5%] flex flex-col items-center font-display font-bold leading-none" style={{ fontSize: width * 0.24 }}>
        {label}<span style={{ fontSize: width * 0.2 }}>{sym}</span>
      </div>
      <div className="absolute bottom-[5%] right-[9%] flex rotate-180 flex-col items-center font-display font-bold leading-none" style={{ fontSize: width * 0.24 }}>
        {label}<span style={{ fontSize: width * 0.2 }}>{sym}</span>
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <div className="grid place-items-center rounded-[14%] border-2" style={{ width: width * 0.52, height: width * 0.74, borderColor: theme.pack[1], background: `linear-gradient(160deg, ${theme.pack[0]}22, ${theme.pack[1]}33)` }}>
          <span className="font-display font-bold leading-none" style={{ fontSize: width * 0.34 }}>{label}</span>
          <span className="leading-none" style={{ fontSize: width * 0.2 }}>{sym}</span>
        </div>
      </div>
    </div>
  );
}

/** Foil booster-style packaging with crimped edges. */
export function PackArt({ theme, width = 170 }: { theme: PackTheme; width?: number }) {
  const uid = useId().replace(/:/g, '');
  const teeth = 12;
  const tw = 160 / teeth;
  const top = Array.from({ length: teeth }, (_, i) => `L${10 + i * tw + tw / 2} 4 L${10 + (i + 1) * tw} 10`).join(' ');
  const bottom = Array.from({ length: teeth }, (_, i) => `L${170 - i * tw - tw / 2} 236 L${170 - (i + 1) * tw} 230`).join(' ');
  const outline = `M10 10 ${top} L170 230 ${bottom} Z`;
  return (
    <svg viewBox="0 0 180 240" width={width} height={(width * 240) / 180} className="drop-shadow-[0_18px_30px_rgba(0,0,0,.55)]" role="img" aria-label={`${theme.name} pack artwork`}>
      <defs>
        <linearGradient id={`pg${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.pack[0]} />
          <stop offset=".5" stopColor={theme.pack[1]} />
          <stop offset="1" stopColor={theme.pack[2]} />
        </linearGradient>
        <linearGradient id={`sh${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".45" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".55" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`pc${uid}`}><path d={outline} /></clipPath>
      </defs>
      <path d={outline} fill={`url(#pg${uid})`} />
      <g clipPath={`url(#pc${uid})`}>
        {/* crimp bands */}
        <rect x="0" y="0" width="180" height="24" fill="#000" opacity=".22" />
        <rect x="0" y="216" width="180" height="24" fill="#000" opacity=".22" />
        {Array.from({ length: 18 }, (_, i) => <line key={i} x1={14 + i * 9} y1="10" x2={14 + i * 9} y2="22" stroke="#fff" strokeOpacity=".12" />)}
        {Array.from({ length: 18 }, (_, i) => <line key={`b${i}`} x1={14 + i * 9} y1="218" x2={14 + i * 9} y2="230" stroke="#fff" strokeOpacity=".12" />)}
        {/* window with a fanned card back */}
        <g transform="translate(90 112)">
          <g transform="rotate(-14) translate(-58 -42)">
            <ThemedCardBack theme={theme} width={60} />
          </g>
          <g transform="rotate(10) translate(-2 -46)">
            <ThemedCardBack theme={theme} width={60} />
          </g>
        </g>
        {/* foil sheen */}
        <rect x="-60" y="0" width="140" height="240" fill={`url(#sh${uid})`} transform="skewX(-18)" className="pack-sheen" />
      </g>
      <path d={outline} fill="none" stroke={theme.accent} strokeOpacity=".7" strokeWidth="1.5" />
      <text x="90" y="44" textAnchor="middle" fill={theme.ink} fontFamily="'Space Grotesk', Inter, sans-serif" fontWeight="700" fontStyle="italic" fontSize="15" letterSpacing="1.5">BLUFF</text>
      <text x="90" y="186" textAnchor="middle" fill={theme.ink} fontFamily="'Space Grotesk', Inter, sans-serif" fontWeight="700" fontSize={theme.name.length > 12 ? 13 : 15} letterSpacing=".5">{theme.name.toUpperCase()}</text>
      <text x="90" y="202" textAnchor="middle" fill={theme.ink} opacity=".7" fontFamily="Inter, sans-serif" fontSize="8.5" letterSpacing="2">EXPANSION PACK</text>
    </svg>
  );
}
