// Player avatars. No illustrated avatar assets were supplied, so these are brand-palette monogram badges.
export const AVATARS: { bg: string; fg: string; ring: string; mark: string }[] = [
  { bg: 'linear-gradient(135deg,#E04A5F,#86192D)', fg: '#F4EDE3', ring: '#C52E43', mark: '♥' },
  { bg: 'linear-gradient(135deg,#F4EDE3,#D9CDBB)', fg: '#171719', ring: '#F4EDE3', mark: '♠' },
  { bg: 'linear-gradient(135deg,#3A3840,#171719)', fg: '#F4EDE3', ring: '#77747A', mark: '♣' },
  { bg: 'linear-gradient(135deg,#9A979D,#5E5B62)', fg: '#FFFFFF', ring: '#9A979D', mark: '♦' },
  { bg: 'linear-gradient(135deg,#F4EDE3,#E9C9CE)', fg: '#A8233A', ring: '#E04A5F', mark: '♥' },
  { bg: 'linear-gradient(135deg,#C52E43,#3A0F18)', fg: '#FFFFFF', ring: '#E04A5F', mark: '♦' },
  { bg: 'linear-gradient(135deg,#29272B,#0E0E10)', fg: '#E04A5F', ring: '#C52E43', mark: '♠' },
  { bg: 'linear-gradient(135deg,#E9DFD1,#9A979D)', fg: '#29272B', ring: '#E9DFD1', mark: '♣' },
];

export function Avatar({ name, avatar, size = 48, dim = false }: { name: string; avatar: number; size?: number; dim?: boolean }) {
  const a = AVATARS[avatar % AVATARS.length];
  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full font-display font-bold ${dim ? 'opacity-50 grayscale' : ''}`}
      style={{ width: size, height: size, background: a.bg, color: a.fg, fontSize: size * 0.42, boxShadow: `0 0 0 2px ${a.ring}55` }}
    >
      <span className="leading-none">{name.slice(0, 1).toUpperCase()}</span>
      <span className="absolute bottom-[8%] right-[14%] leading-none opacity-60" style={{ fontSize: size * 0.22 }}>
        {a.mark}
      </span>
    </div>
  );
}
