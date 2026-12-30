import { useEffect, useId, useState } from 'react';
import { mountWebBannerSlot, webAdConfig } from '../lib/webAds';

/**
 * Responsive Google Ad Manager (GPT) banner ad for web browsers only.
 * Renders nothing (0px, no placeholder box) when:
 * - running inside the native Capacitor Android app (AdMob handles native banners),
 * - VITE_GAM_BANNER_UNIT_PATH is not configured, or
 * - GPT reports an empty slot / no fill / ad blocker.
 */
export function WebBannerAd({ placement, className = '' }: { placement: 'landing' | 'lobby' | 'game' | 'results'; className?: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const divId = `bluff-gpt-${placement}-${reactId}`;
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    if (!webAdConfig.hasBanner()) return;
    let cleanup: (() => void) | undefined;
    let alive = true;
    void mountWebBannerSlot(divId, (isFilled) => {
      if (alive) setFilled(isFilled);
    }).then((fn) => {
      if (alive) cleanup = fn;
      else fn();
    });
    return () => {
      alive = false;
      cleanup?.();
    };
  }, [divId]);

  if (!webAdConfig.hasBanner()) return null;

  return (
    <div
      data-ad-placement={placement}
      aria-label="Advertisement"
      className={`flex w-full shrink-0 flex-col items-center justify-center overflow-hidden ${filled ? 'py-1.5' : 'h-0 py-0'} ${className}`}
    >
      {filled && <span className="mb-0.5 text-[9px] uppercase tracking-[0.2em] text-ivory/35">Advertisement</span>}
      <div id={divId} className="flex min-h-0 items-center justify-center" />
    </div>
  );
}
