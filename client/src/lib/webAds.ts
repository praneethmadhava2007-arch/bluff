/**
 * Google Ad Manager (GPT) web advertising integration for the Bluff website.
 *
 * Strict separation from native mobile AdMob (`admob.ts`):
 * - Runs ONLY in web browsers (`!Capacitor.isNativePlatform()`).
 * - Uses ONLY real Google Ad Manager ad unit paths supplied via Vite env vars:
 *     VITE_GAM_BANNER_UNIT_PATH        e.g. /123456789/bluff_banner
 *     VITE_GAM_INTERSTITIAL_UNIT_PATH  e.g. /123456789/bluff_interstitial
 *     VITE_GAM_REWARDED_UNIT_PATH      e.g. /123456789/bluff_rewarded
 * - Never falls back to mobile AdMob IDs or fake placeholder ads.
 * - Dynamically loads `gpt.js` only when at least one web ad unit path is configured.
 */
import { Capacitor } from '@capacitor/core';

export const WEB_BONUS_GOLD = 50;

const BANNER_PATH = import.meta.env.VITE_GAM_BANNER_UNIT_PATH?.trim() || '';
const INTERSTITIAL_PATH = import.meta.env.VITE_GAM_INTERSTITIAL_UNIT_PATH?.trim() || '';
const REWARDED_PATH = import.meta.env.VITE_GAM_REWARDED_UNIT_PATH?.trim() || '';

const GPT_SCRIPT_SRC = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
const INTERSTITIAL_EVERY_N_GAMES = 3;
const INTERSTITIAL_COOLDOWN_MS = 60_000;

const KEY_GAMES = 'bluff.webads.completedGames';
const KEY_LAST_INT = 'bluff.webads.lastInterstitialAt';
const bonusGoldKey = (playerId: string) => `bluff.webads.bonusGold.${playerId}`;
const claimedKey = (playerId: string) => `bluff.webads.claimed.${playerId}`;

// Minimal GPT typings (avoid adding heavy external type packages).
interface GptSizeMappingBuilder {
  addSize(viewport: [number, number], sizes: Array<[number, number]>): GptSizeMappingBuilder;
  build(): unknown;
}
interface GptSlot {
  addService(service: GptPubAdsService): GptSlot;
  defineSizeMapping(mapping: unknown): GptSlot;
  getSlotElementId(): string;
}
interface GptSlotRenderEndedEvent {
  slot: GptSlot;
  isEmpty: boolean;
  size: [number, number] | null;
}
interface GptRewardedSlotReadyEvent {
  slot: GptSlot;
  makeRewardedVisible(): void;
}
interface GptRewardedSlotGrantedEvent {
  slot: GptSlot;
  payload: { amount: number; type: string } | null;
}
interface GptRewardedSlotClosedEvent {
  slot: GptSlot;
}
interface GptPubAdsService {
  enableSingleRequest(): void;
  disableInitialLoad(): void;
  collapseEmptyDivs(collapseBeforeAdFetch?: boolean): void;
  addEventListener(name: 'slotRenderEnded', cb: (e: GptSlotRenderEndedEvent) => void): void;
  addEventListener(name: 'rewardedSlotReady', cb: (e: GptRewardedSlotReadyEvent) => void): void;
  addEventListener(name: 'rewardedSlotGranted', cb: (e: GptRewardedSlotGrantedEvent) => void): void;
  addEventListener(name: 'rewardedSlotClosed', cb: (e: GptRewardedSlotClosedEvent) => void): void;
  refresh(slots?: GptSlot[]): void;
}
interface GoogleTag {
  cmd: Array<() => void>;
  apiReady?: boolean;
  enums: {
    OutOfPageFormat: {
      INTERSTITIAL: number;
      REWARDED: number;
    };
  };
  pubads(): GptPubAdsService;
  sizeMapping(): GptSizeMappingBuilder;
  defineSlot(adUnitPath: string, sizes: Array<[number, number]>, divId: string): GptSlot | null;
  defineOutOfPageSlot(adUnitPath: string, format: number): GptSlot | null;
  destroySlots(slots?: GptSlot[]): boolean;
  enableServices(): void;
  display(slotOrId: string | GptSlot): void;
}

declare global {
  interface Window {
    googletag?: GoogleTag;
  }
}

const isWeb = () => !Capacitor.isNativePlatform();

export const webAdConfig = {
  bannerPath: BANNER_PATH,
  interstitialPath: INTERSTITIAL_PATH,
  rewardedPath: REWARDED_PATH,
  hasBanner: () => isWeb() && BANNER_PATH.length > 0,
  hasInterstitial: () => isWeb() && INTERSTITIAL_PATH.length > 0,
  hasRewarded: () => isWeb() && REWARDED_PATH.length > 0,
  hasAny: () => isWeb() && (BANNER_PATH.length > 0 || INTERSTITIAL_PATH.length > 0 || REWARDED_PATH.length > 0),
};

const info = (msg: string, detail?: unknown) => {
  if (detail !== undefined) console.info(`[WebAds] ${msg}`, detail);
  else console.info(`[WebAds] ${msg}`);
};
const warn = (msg: string, detail?: unknown) => {
  if (detail !== undefined) console.warn(`[WebAds] ${msg}`, detail);
  else console.warn(`[WebAds] ${msg}`);
};

function readNum(key: string): number {
  try {
    const n = Number(localStorage.getItem(key) ?? '0');
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}
function writeStr(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch { /* ignore storage errors */ }
}

export function getWebBonusGold(playerId: string): number {
  return readNum(bonusGoldKey(playerId));
}

function readClaimed(playerId: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(claimedKey(playerId)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function isWebMatchRewardClaimed(playerId: string, matchKey: string): boolean {
  return readClaimed(playerId).has(matchKey);
}

function claimWebMatchReward(playerId: string, matchKey: string, amount: number): number {
  const claimed = readClaimed(playerId);
  claimed.add(matchKey);
  writeStr(claimedKey(playerId), JSON.stringify([...claimed].slice(-100)));
  const total = getWebBonusGold(playerId) + amount;
  writeStr(bonusGoldKey(playerId), String(total));
  return total;
}

// ── Lazy GPT loader (single script tag, single service init) ──────────────────
let gptLoadPromise: Promise<GoogleTag | null> | null = null;
let servicesEnabled = false;
let globalListenersAttached = false;

const renderHandlers = new Map<string, (filled: boolean, size: [number, number] | null) => void>();

export function ensureGptReady(): Promise<GoogleTag | null> {
  if (!webAdConfig.hasAny()) {
    return Promise.resolve(null);
  }
  if (gptLoadPromise) return gptLoadPromise;

  gptLoadPromise = new Promise<GoogleTag | null>((resolve) => {
    window.googletag = window.googletag ?? ({ cmd: [] } as unknown as GoogleTag);

    const onReady = () => {
      const gt = window.googletag;
      if (!gt) return resolve(null);
      gt.cmd.push(() => {
        if (!servicesEnabled) {
          const pubads = gt.pubads();
          // SPA pattern: prevent display() from firing an extra request before refresh([slot]).
          pubads.disableInitialLoad();
          pubads.enableSingleRequest();
          pubads.collapseEmptyDivs(true);
          if (!globalListenersAttached) {
            globalListenersAttached = true;
            pubads.addEventListener('slotRenderEnded', (ev) => {
              const id = ev.slot.getSlotElementId();
              const handler = renderHandlers.get(id);
              if (handler) handler(!ev.isEmpty, ev.size);
              if (ev.isEmpty) warn(`Slot empty / no fill: ${id}`);
              else info(`Slot rendered: ${id}`, ev.size);
            });
          }
          gt.enableServices();
          servicesEnabled = true;
          info('GPT services enabled');
        }
        resolve(gt);
      });
    };

    if (document.querySelector(`script[src="${GPT_SCRIPT_SRC}"]`)) {
      onReady();
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.src = GPT_SCRIPT_SRC;
    script.crossOrigin = 'anonymous';
    script.onload = onReady;
    script.onerror = () => {
      warn('Failed to load Google Publisher Tag (likely ad blocker or network issue)');
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return gptLoadPromise;
}

// ── Responsive Banner Ads ─────────────────────────────────────────────────────
export async function mountWebBannerSlot(
  divId: string,
  onRender: (filled: boolean, size: [number, number] | null) => void,
): Promise<() => void> {
  if (!webAdConfig.hasBanner()) {
    onRender(false, null);
    return () => {};
  }

  let activeSlot: GptSlot | null = null;
  let cancelled = false;
  renderHandlers.set(divId, onRender);

  const gt = await ensureGptReady();
  if (!gt || cancelled) {
    renderHandlers.delete(divId);
    onRender(false, null);
    return () => {};
  }

  gt.cmd.push(() => {
    if (cancelled || !document.getElementById(divId)) return;
    try {
      const mapping = gt
        .sizeMapping()
        .addSize([1024, 0], [[728, 90], [970, 90]])
        .addSize([768, 0], [[728, 90], [468, 60]])
        .addSize([0, 0], [[320, 50], [320, 100]])
        .build();

      const slot = gt.defineSlot(
        BANNER_PATH,
        [[320, 50], [320, 100], [468, 60], [728, 90], [970, 90]],
        divId,
      );
      if (!slot) {
        warn(`Banner slot could not be defined for ${divId}`);
        onRender(false, null);
        return;
      }
      activeSlot = slot;
      slot.defineSizeMapping(mapping).addService(gt.pubads());
      info(`Requesting banner slot ${divId} (${BANNER_PATH})`);
      gt.display(divId);
      gt.pubads().refresh([slot]);
    } catch (err) {
      warn('Banner display error', err);
      onRender(false, null);
    }
  });

  return () => {
    cancelled = true;
    renderHandlers.delete(divId);
    if (activeSlot && window.googletag) {
      const toDestroy = activeSlot;
      activeSlot = null;
      window.googletag.cmd.push(() => {
        try {
          window.googletag?.destroySlots([toDestroy]);
        } catch { /* ignore */ }
      });
    }
  };
}

// ── Web Interstitial Ads (natural transition only) ────────────────────────────
let interstitialSlot: GptSlot | null = null;
let interstitialRequesting = false;

export async function maybeShowWebInterstitialOnMatchExit(): Promise<boolean> {
  if (!webAdConfig.hasInterstitial()) return false;

  const completed = readNum(KEY_GAMES) + 1;
  writeStr(KEY_GAMES, String(completed));
  const lastAt = readNum(KEY_LAST_INT);
  const cooledDown = Date.now() - lastAt >= INTERSTITIAL_COOLDOWN_MS;
  const eligible = completed % INTERSTITIAL_EVERY_N_GAMES === 0 && cooledDown;

  if (!eligible) {
    info('Web interstitial skipped (frequency cap)', { completed, every: INTERSTITIAL_EVERY_N_GAMES, cooledDown });
    return false;
  }
  if (interstitialRequesting) return false;

  const gt = await ensureGptReady();
  if (!gt) return false;

  interstitialRequesting = true;
  writeStr(KEY_LAST_INT, String(Date.now()));

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (shown: boolean) => {
      if (settled) return;
      settled = true;
      interstitialRequesting = false;
      resolve(shown);
    };
    const timer = setTimeout(() => done(false), 4_000);

    gt.cmd.push(() => {
      try {
        if (interstitialSlot) {
          gt.destroySlots([interstitialSlot]);
          interstitialSlot = null;
        }
        const slot = gt.defineOutOfPageSlot(INTERSTITIAL_PATH, gt.enums.OutOfPageFormat.INTERSTITIAL);
        if (!slot) {
          warn('Web interstitial unsupported on this viewport/browser');
          clearTimeout(timer);
          done(false);
          return;
        }
        interstitialSlot = slot;
        slot.addService(gt.pubads());
        info(`Requesting web interstitial (${INTERSTITIAL_PATH})`);
        renderHandlers.set(slot.getSlotElementId(), (filled) => {
          clearTimeout(timer);
          renderHandlers.delete(slot.getSlotElementId());
          done(filled);
        });
        gt.display(slot);
        gt.pubads().refresh([slot]);
      } catch (err) {
        clearTimeout(timer);
        warn('Web interstitial error', err);
        done(false);
      }
    });
  });
}

// ── Web Rewarded Ads (GPT OutOfPageFormat.REWARDED) ───────────────────────────
export interface WebRewardResult {
  granted: boolean;
  amount: number;
  totalGold: number;
  reason?: 'not_configured' | 'already_claimed' | 'busy' | 'unsupported' | 'unavailable' | 'closed_early';
}

let rewardedBusy = false;
let rewardedListenersAttached = false;
let activeRewardSlot: GptSlot | null = null;
let activeRewardResolve: ((res: WebRewardResult) => void) | null = null;
let activeRewardCtx: { playerId: string; matchKey: string } | null = null;
let activeRewardGranted = false;

function finalizeWebReward(reason?: WebRewardResult['reason']) {
  const resolve = activeRewardResolve;
  const ctx = activeRewardCtx;
  const granted = activeRewardGranted;
  const slot = activeRewardSlot;

  activeRewardResolve = null;
  activeRewardCtx = null;
  activeRewardSlot = null;
  activeRewardGranted = false;
  rewardedBusy = false;

  if (slot && window.googletag) {
    window.googletag.cmd.push(() => {
      try {
        window.googletag?.destroySlots([slot]);
      } catch { /* ignore */ }
    });
  }

  if (resolve) {
    const totalGold = ctx ? getWebBonusGold(ctx.playerId) : 0;
    resolve({
      granted,
      amount: granted ? WEB_BONUS_GOLD : 0,
      totalGold,
      reason: granted ? undefined : (reason ?? 'closed_early'),
    });
  }
}

/**
 * Request and display a genuine Google Ad Manager GPT rewarded web ad.
 * Grants +50 Gold ONLY when GPT fires `rewardedSlotGranted`.
 * Closing early without completion yields `granted: false`.
 */
export async function showWebRewardedForMatch(playerId: string, matchKey: string): Promise<WebRewardResult> {
  if (!webAdConfig.hasRewarded()) {
    return { granted: false, amount: 0, totalGold: getWebBonusGold(playerId), reason: 'not_configured' };
  }
  if (isWebMatchRewardClaimed(playerId, matchKey)) {
    return { granted: false, amount: 0, totalGold: getWebBonusGold(playerId), reason: 'already_claimed' };
  }
  if (rewardedBusy) {
    return { granted: false, amount: 0, totalGold: getWebBonusGold(playerId), reason: 'busy' };
  }

  const gt = await ensureGptReady();
  if (!gt) {
    return { granted: false, amount: 0, totalGold: getWebBonusGold(playerId), reason: 'unavailable' };
  }

  rewardedBusy = true;
  activeRewardCtx = { playerId, matchKey };
  activeRewardGranted = false;

  return new Promise<WebRewardResult>((resolve) => {
    activeRewardResolve = resolve;
    const timeout = setTimeout(() => {
      if (rewardedBusy && !activeRewardGranted) {
        warn('Rewarded ad timed out waiting for fill');
        finalizeWebReward('unavailable');
      }
    }, 12_000);

    gt.cmd.push(() => {
      try {
        const pubads = gt.pubads();
        if (!rewardedListenersAttached) {
          rewardedListenersAttached = true;

          pubads.addEventListener('rewardedSlotReady', (event) => {
            if (!activeRewardSlot || event.slot !== activeRewardSlot) return;
            clearTimeout(timeout);
            info('Rewarded slot ready — displaying ad');
            // Player explicitly clicked "Watch an Ad and Earn +50 Gold", so show immediately.
            event.makeRewardedVisible();
          });

          pubads.addEventListener('rewardedSlotGranted', (event) => {
            if (!activeRewardSlot || event.slot !== activeRewardSlot || !activeRewardCtx) return;
            if (activeRewardGranted) return;
            if (isWebMatchRewardClaimed(activeRewardCtx.playerId, activeRewardCtx.matchKey)) return;
            activeRewardGranted = true;
            const total = claimWebMatchReward(activeRewardCtx.playerId, activeRewardCtx.matchKey, WEB_BONUS_GOLD);
            info('Web rewarded ad granted!', { payload: event.payload, granted: WEB_BONUS_GOLD, total });
          });

          pubads.addEventListener('rewardedSlotClosed', (event) => {
            if (!activeRewardSlot || event.slot !== activeRewardSlot) return;
            clearTimeout(timeout);
            info('Web rewarded slot closed', { granted: activeRewardGranted });
            finalizeWebReward(activeRewardGranted ? undefined : 'closed_early');
          });
        }

        const slot = gt.defineOutOfPageSlot(REWARDED_PATH, gt.enums.OutOfPageFormat.REWARDED);
        if (!slot) {
          clearTimeout(timeout);
          warn('GPT rewarded ads unsupported on this browser/viewport');
          finalizeWebReward('unsupported');
          return;
        }
        activeRewardSlot = slot;
        renderHandlers.set(slot.getSlotElementId(), (filled) => {
          renderHandlers.delete(slot.getSlotElementId());
          if (!filled) {
            clearTimeout(timeout);
            warn('Web rewarded ad returned empty / no fill');
            finalizeWebReward('unavailable');
          }
        });
        slot.addService(pubads);
        info(`Requesting web rewarded ad (${REWARDED_PATH})`);
        gt.display(slot);
        pubads.refresh([slot]);
      } catch (err) {
        clearTimeout(timeout);
        warn('Web rewarded ad error', err);
        finalizeWebReward('unavailable');
      }
    });
  });
}
