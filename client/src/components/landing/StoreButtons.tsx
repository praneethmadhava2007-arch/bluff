import { STORE_LINKS } from '../../config';

function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
      <path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z" />
    </svg>
  );
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path d="M4 2.8v18.4c0 .5.5.8.9.6L14 12 4.9 2.2c-.4-.2-.9.1-.9.6z" fill="#34A0FF" />
      <path d="M14 12l3.2-3.2L5.6 2.1c-.3-.2-.5-.1-.7 0L14 12z" fill="#3BCB6B" />
      <path d="M14 12l-9.1 9.8c.2.1.4.2.7 0l11.6-6.6L14 12z" fill="#F0435A" />
      <path d="M17.2 8.8L14 12l3.2 3.2 3.6-2.1c.6-.4.6-1.3 0-1.7l-3.6-2.6z" fill="#FFC83A" />
    </svg>
  );
}

function StoreButton({ href, glyph, small, big }: { href: string | null; glyph: JSX.Element; small: string; big: string }) {
  const body = (
    <>
      {glyph}
      <span className="flex flex-col text-left leading-tight">
        <span className="text-[10px] font-medium uppercase tracking-wider opacity-75">{href ? small : 'Coming soon to'}</span>
        <span className="font-display text-base font-bold">{big}</span>
      </span>
    </>
  );
  const base = 'relative flex min-w-[168px] flex-1 items-center gap-3 rounded-xl border px-4 py-2.5 transition';
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${base} border-ivory/30 bg-black text-ivory hover:border-crimson hover:shadow-glow`}>
        {body}
      </a>
    );
  }
  return (
    <div aria-disabled="true" title={`${big} release coming soon`} className={`${base} cursor-default border-ivory/15 bg-black/50 text-ivory/70`}>
      {body}
      <span className="absolute -right-2 -top-2 rounded-md bg-crimson px-1.5 py-0.5 font-display text-[9px] font-bold uppercase tracking-wider text-white shadow-glow">Coming soon</span>
    </div>
  );
}

export function StoreButtons() {
  return (
    <div className="flex flex-wrap gap-3">
      <StoreButton href={STORE_LINKS.appStore} glyph={<AppleGlyph />} small="Download on the" big="App Store" />
      <StoreButton href={STORE_LINKS.googlePlay} glyph={<PlayGlyph />} small="Get it on" big="Google Play" />
    </div>
  );
}
