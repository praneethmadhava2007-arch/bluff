import { motion } from 'framer-motion';
import type { SeatView } from '@shared/types';
import { Avatar } from '../Avatar';
import { useCountdown } from './hooks';

const ONLINE = '#22C55E';
const OFFLINE = '#EF4444';

/**
 * Presence dot beside a player's name on the game table. Status is server-authoritative (seat.connected).
 * Colour and glow fade smoothly between states; the text label appears only on hover or keyboard focus.
 */
export function ConnectionDot({ online, size = 8 }: { online: boolean; size?: number }) {
  const color = online ? ONLINE : OFFLINE;
  const label = online ? 'Online' : 'Offline';
  return (
    <span className="group/dot relative inline-flex shrink-0 items-center" tabIndex={0} aria-label={label} role="img">
      <span
        className="inline-block rounded-full"
        data-presence={online ? 'online' : 'offline'}
        style={{
          width: size,
          height: size,
          background: color,
          boxShadow: `0 0 0 1.5px rgba(0,0,0,.45), 0 0 6px 1px ${color}AA, 0 0 12px ${color}55`,
          transition: 'background-color .45s ease, box-shadow .45s ease',
        }}
      />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-[#0d0a0b]/95 px-2 py-1 text-[11px] font-semibold text-ivory opacity-0 shadow-lg transition-opacity duration-150 group-hover/dot:opacity-100 group-focus-visible/dot:opacity-100"
      >
        <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: color }} />
        {online ? 'Player online' : 'Player offline'}
      </span>
    </span>
  );
}

function TimerRing({ size, deadline, total }: { size: number; deadline: number | null; total: number }) {
  const left = useCountdown(deadline);
  const r = size / 2 + 5;
  const c = 2 * Math.PI * r;
  const frac = deadline ? Math.min(1, left / total) : 0;
  const urgent = left <= 3;
  return (
    <svg className="pointer-events-none absolute -rotate-90" width={size + 14} height={size + 14} style={{ left: -7, top: -7 }} aria-hidden>
      <circle cx={size / 2 + 7} cy={size / 2 + 7} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={3.5} />
      <circle
        cx={size / 2 + 7} cy={size / 2 + 7} r={r} fill="none"
        stroke={urgent ? '#FF5468' : '#F4EDE3'} strokeWidth={3.5} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
        style={{ transition: 'stroke-dashoffset .1s linear' }}
      />
    </svg>
  );
}

/** Remaining challenge opportunities shown as hearts (3 by default). */
export function ChallengeHearts({ left, max, size = 11 }: { left: number; max: number; size?: number }) {
  return (
    <span className="flex items-center gap-[2px]" aria-label={`${left} of ${max} challenges left`} title={`${left} challenge${left === 1 ? '' : 's'} left`}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} viewBox="0 0 24 22" width={size} height={size * 0.92} aria-hidden>
          <path
            d="M12 21s-9-5.6-9-12.2C3 5 5.6 2.5 8.6 2.5c1.6 0 2.7.7 3.4 1.8.7-1.1 1.8-1.8 3.4-1.8 3 0 5.6 2.5 5.6 6.3C21 15.4 12 21 12 21z"
            fill={i < left ? '#E8384F' : 'rgba(255,255,255,.14)'}
            stroke={i < left ? '#FF8A9A' : 'rgba(255,255,255,.18)'}
            strokeWidth="1.2"
            style={i < left ? { filter: 'drop-shadow(0 0 2px rgba(232,56,79,.8))' } : undefined}
          />
        </svg>
      ))}
    </span>
  );
}

/** Small card icon + count. */
function CardCount({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-0.5 font-display text-[11px] font-bold tabular-nums text-ivory/90">
      <svg viewBox="0 0 12 16" width="9" height="12" aria-hidden><rect x=".5" y=".5" width="11" height="15" rx="2" fill="#C52E43" stroke="#F4EDE3" strokeOpacity=".8" /></svg>
      {n}
    </span>
  );
}

export function SeatBadge({
  seat, isTurn, deadline, turnSeconds, maxChallenges, isYou = false, online, size = 54,
}: {
  seat: SeatView; isTurn: boolean; deadline: number | null; turnSeconds: number; maxChallenges: number;
  isYou?: boolean; online: boolean; size?: number;
}) {
  return (
    <motion.div className="flex flex-col items-center" animate={{ scale: isTurn ? 1.08 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
      <div className="relative" style={{ width: size, height: size }}>
        {isTurn && (
          <motion.span
            className="absolute -inset-3 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(232,56,79,.55), transparent 70%)' }}
            animate={{ opacity: [0.55, 1, 0.55] }}
            transition={{ duration: 1.4, repeat: Infinity }}
            aria-hidden
          />
        )}
        {isTurn && <TimerRing size={size} deadline={deadline} total={turnSeconds} />}
        <div className={`relative rounded-full p-[3px] ${isTurn ? 'bg-gradient-to-b from-[#FF8A9A] to-crimson' : 'bg-gradient-to-b from-ivory/80 to-ivory/40'}`}
          style={{ boxShadow: isTurn ? '0 0 18px rgba(232,56,79,.9)' : '0 4px 12px rgba(0,0,0,.5)' }}>
          <Avatar name={seat.name} avatar={seat.avatar} size={size - 6} dim={seat.forfeited} />
        </div>
        {seat.control === 'ai' && (
          <span className="absolute -right-2 -top-1 rounded-md bg-ivory px-1 py-px font-display text-[10px] font-bold text-obsidian shadow">AI</span>
        )}
      </div>

      <div
        className={`relative z-10 -mt-2 flex max-w-[112px] items-center gap-1.5 sm:max-w-[140px] rounded-full border px-2 py-[3px] shadow-lg ${
          isTurn ? 'border-[#FF8A9A] bg-crimson' : 'border-white/15 bg-[#120d0f]/90'
        }`}
      >
        <ConnectionDot online={online} />
        <span className={`min-w-0 truncate text-[12px] font-semibold ${isYou ? 'text-[#86EFAC]' : 'text-ivory'}`}>{isYou ? 'You' : seat.name}</span>
        <CardCount n={seat.cardCount} />
      </div>
      <div className="mt-1 flex h-3 items-center">
        {seat.forfeited ? (
          <span className="text-[10px] font-bold uppercase tracking-wider text-crimson-400">Forfeited</span>
        ) : (
          <ChallengeHearts left={seat.challengesLeft} max={maxChallenges} />
        )}
      </div>
    </motion.div>
  );
}
