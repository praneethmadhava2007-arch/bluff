// BLUFF brand marks drawn from the approved Brand Kit v1.0 (jester-hat icon, italic wordmark, crimson swoosh).

export function JesterHat({ className = '', color = '#F4EDE3' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 120 92" className={className} aria-hidden fill={color}>
      <path d="M31 66C27 54 21 48 14 45C29 41 40 46 45 55C45 35 57 19 77 13C67 25 67 40 72 55C80 45 92 42 106 45C99 49 93 56 89 66Q60 58 31 66Z" />
      <circle cx="13" cy="45" r="7" />
      <circle cx="78" cy="12" r="7" />
      <circle cx="107" cy="45" r="7" />
      <path d="M30 71Q60 62 90 71L88 79Q60 71 32 79Z" />
    </svg>
  );
}

export function Swoosh({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 20" className={className} aria-hidden preserveAspectRatio="none">
      <path d="M8 18C60 4 130 1 196 6C130 6 70 10 18 20Z" fill="#C52E43" />
    </svg>
  );
}

export function Wordmark({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const text = { sm: 'text-2xl', md: 'text-4xl', lg: 'text-6xl', xl: 'text-7xl sm:text-8xl' }[size];
  return (
    <div className={`relative inline-block ${className}`}>
      <span className={`wordmark block ${text} text-ivory`}>BLUFF</span>
      <Swoosh className="absolute -bottom-[0.18em] left-[12%] h-[0.28em] w-[78%]" />
    </div>
  );
}

export function AppIcon({ className = '' }: { className?: string }) {
  return (
    <div className={`grid place-items-center rounded-[28%] bg-gradient-to-br from-crimson-400 via-crimson to-crimson-700 shadow-glow ${className}`}>
      <JesterHat className="w-[70%]" />
    </div>
  );
}
