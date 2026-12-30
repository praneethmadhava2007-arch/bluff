import { useRef, useState } from 'react';
import { JesterHat, Wordmark } from '../components/Brand';
import { HowToPlay } from '../components/HowToPlay';
import { AppPanel } from '../components/landing/AppPanel';
import { OnlinePanel } from '../components/landing/OnlinePanel';
import { WebBannerAd } from '../components/WebBannerAd';

/** Public landing page: BLUFF App promo + BLUFF Online guest entry. */
export function Landing() {
  const nameInput = useRef<HTMLInputElement>(null);
  const [rules, setRules] = useState(false);

  const goToPlay = () => {
    document.getElementById('play')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => nameInput.current?.focus({ preventScroll: true }), 450);
  };

  return (
    <div className="flex min-h-[calc(100dvh-var(--ad-banner-h,0px))] flex-col">
      <a href="#play" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-crimson focus:px-3 focus:py-2">
        Skip to play
      </a>
      <nav className="sticky top-0 z-40 border-b border-white/5 bg-obsidian/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2" aria-label="BLUFF home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-crimson shadow-glow"><JesterHat className="w-6" /></span>
            <Wordmark size="sm" className="hidden pb-1 sm:inline-block" />
          </a>
          <div className="ml-auto hidden items-center gap-1 text-sm font-medium text-ivory/75 md:flex">
            <a href="#play" className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-ivory">Play online</a>
            <a href="#app" className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-ivory">BLUFF App</a>
            <button type="button" onClick={() => setRules(true)} className="rounded-lg px-3 py-2 hover:bg-white/5 hover:text-ivory">How to play</button>
          </div>
          <button type="button" onClick={() => setRules(true)} className="ml-auto rounded-lg px-3 py-2 text-sm font-medium text-ivory/75 hover:text-ivory md:hidden">Rules</button>
          <button type="button" onClick={goToPlay} className="rounded-xl bg-crimson px-4 py-2 font-display text-sm font-bold uppercase tracking-wide shadow-glow transition hover:bg-crimson-400 md:ml-2">
            Play now
          </button>
        </div>
      </nav>

      <main id="top" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-8 pt-6 sm:px-6 sm:pt-8">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:gap-6">
          {/* On phones the guest-play panel comes first. */}
          <div className="order-2 min-w-0 lg:order-1"><AppPanel /></div>
          <div className="order-1 min-w-0 lg:order-2">
            <OnlinePanel ref={nameInput} pending={null} clearPending={() => {}} />
          </div>
        </div>
      </main>

      <WebBannerAd placement="landing" className="mx-auto max-w-7xl px-4 pb-2" />

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-ivory/45 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2"><JesterHat className="w-5 opacity-60" /> BLUFF — Simple. Social. Strategic.</div>
          <div>No real-money play. Expansion packs shown are design concepts.</div>
        </div>
      </footer>
      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </div>
  );
}
