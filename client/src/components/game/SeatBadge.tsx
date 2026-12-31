import { motion } from 'framer-motion';
import type { SeatView } from '@shared/types';
import { Avatar } from '../Avatar';
import { useCountdown } from './hooks';

function TimerRing({ size, deadline, total }: { size: number; deadline: number | null; total: number }) {
  const left = useCountdown(deadline);
  const r = size / 2 + 5;
  const c = 2 * Math.PI * r;
  const frac = deadline ? Math.min(1, left / total) : 0;
  const urgent = left <= 3;
  return (
    <svg className="pointer-events-none absolute -rotate-90" width={size + 14} height={size + 14} style={{ left: -7, top: -7 }}>
      <circle cx={size / 2 + 7} cy={size / 2 + 7} r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth={3.5} />
      <circle
        cx={size / 2 + 7} cy={size / 2 + 7} r={r} fill="none"
        stroke={urgent ? '#FF5468' : '#F4EDE3'} strokeWidth={3.5} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
        style={{ transition: 'stroke-dashoffset .1s linear' }}
      />
    </svg>
  );
}

export function ChallengePips({ left, max }: { left: number; max: number }) {
  return (
    <div className="flex items-center gap-[3px]" title={`${left} challenge${left === 1 ? '' : 's'} left`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`h-2 w-2 rotate-45 rounded-[2px] transition ${i < left ? 'bg-crimson-400 shadow-[0_0_6px_#C52E43]' : 'bg-white/15'}`} />
      ))}
    </div>
  );
}

export function SeatBadge({
  seat, isTurn, deadline, turnSeconds, maxChallenges, compact = false, size = 54,
}: {
  seat: SeatView; isTurn: boolean; deadline: number | null; turnSeconds: number; maxChallenges: number; compact?: boolean; size?: number;
}) {
  const reconnectLeft = useCountdown(seat.reconnectDeadline);
  const away = !seat.connected && seat.control === 'human' && !seat.forfeited;
  return (
    <motion.div layout className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
      <div className="relative" style={{ width: size, height: size }}>
        {isTurn && <TimerRing size={size} deadline={deadline} total={turnSeconds} />}
        <motion.div animate={isTurn ? { scale: [1, 1.05, 1] } : { scale: 1 }} transition={{ duration: 1.4, repeat: isTurn ? Infinity : 0 }}>
          <Avatar name={seat.name} avatar={seat.avatar} size={size} dim={seat.forfeited || away} />
        </motion.div>
        {seat.control === 'ai' && (
          <span className="absolute -right-2 -top-1 rounded-md bg-ivory px-1 py-px font-display text-[10px] font-bold text-obsidian shadow">AI</span>
        )}
        <span className="absolute -bottom-1 -right-2 flex items-center gap-0.5 rounded-md border border-ivory/30 bg-obsidian px-1.5 py-px font-display text-xs font-bold tabular-nums shadow">
          <span className="inline-block h-2.5 w-[7px] rounded-[2px] bg-crimson" />
          {seat.cardCount}
        </span>
      </div>
      <div className="max-w-[92px] truncate text-center text-xs font-semibold text-ivory/90">{seat.name}</div>
      {seat.forfeited ? (
        <span className="text-[10px] font-bold uppercase tracking-wider text-crimson-400">Forfeited</span>
      ) : away ? (
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Offline {Math.ceil(reconnectLeft)}s</span>
      ) : (
        <ChallengePips left={seat.challengesLeft} max={maxChallenges} />
      )}
    </motion.div>
  );
}
