import type { Card, Suit } from '@shared/types';
import { RANK_LABEL } from '@shared/rules';
import { JesterHat } from './Brand';

const SUIT: Record<Suit, { sym: string; red: boolean }> = {
  S: { sym: '♠', red: false },
  H: { sym: '♥', red: true },
  D: { sym: '♦', red: true },
  C: { sym: '♣', red: false },
};

/** Ivory card face per the Brand Kit "Card & Game Visual Style". Sizes in px via width; height keeps 5:7. */
export function CardFace({ card, width = 64, className = '' }: { card: Card; width?: number; className?: string }) {
  const s = SUIT[card.suit];
  const color = s.red ? '#C52E43' : '#171719';
  const label = RANK_LABEL[card.rank];
  const face = card.rank >= 11 || card.rank === 1;
  return (
    <div
      className={`relative select-none overflow-hidden rounded-[10%/7%] bg-ivory shadow-card ring-1 ring-black/10 ${className}`}
      style={{ width, height: width * 1.4, color }}
    >
      <div className="absolute left-[9%] top-[5%] flex flex-col items-center leading-none" style={{ fontSize: width * 0.27 }}>
        <span className="font-display font-bold tracking-tight">{label}</span>
        <span style={{ fontSize: width * 0.22 }}>{s.sym}</span>
      </div>
      <div className="absolute bottom-[5%] right-[9%] flex rotate-180 flex-col items-center leading-none" style={{ fontSize: width * 0.27 }}>
        <span className="font-display font-bold tracking-tight">{label}</span>
        <span style={{ fontSize: width * 0.22 }}>{s.sym}</span>
      </div>
      <div className="absolute inset-0 grid place-items-center">
        {face ? (
          <div
            className="grid place-items-center rounded-[12%] border"
            style={{ width: width * 0.5, height: width * 0.72, borderColor: color + '55', background: color + '0d' }}
          >
            <span className="font-display font-bold leading-none" style={{ fontSize: width * 0.36 }}>{label}</span>
            <span className="leading-none" style={{ fontSize: width * 0.22 }}>{s.sym}</span>
          </div>
        ) : (
          <span className="leading-none" style={{ fontSize: width * 0.5 }}>{s.sym}</span>
        )}
      </div>
    </div>
  );
}

/** Crimson card back with the jester mark. */
export function CardBack({ width = 64, className = '', style }: { width?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={`card-back relative select-none overflow-hidden rounded-[10%/7%] shadow-card ${className}`}
      style={{ width, height: width * 1.4, ...style }}
    >
      <div className="absolute inset-[6%] grid place-items-center rounded-[8%/6%] border border-ivory/35">
        <JesterHat className="w-[58%] opacity-90" />
      </div>
    </div>
  );
}
