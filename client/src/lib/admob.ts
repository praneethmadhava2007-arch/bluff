import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents,
  type AdMobBannerSize,
  type AdMobError,
  type AdMobRewardItem,
} from '@capacitor-community/admob';

// Build-time flag: set VITE_ADMOB_TESTING=true ONLY during dev verification.
// In production builds this constant is false so Vite tree-shakes test IDs out of the bundle.
const USE_TEST_ADS = import.meta.env.VITE_ADMOB_TESTING === 'true';

export const ADMOB_APP_ID = 'ca-app-pub-8047049549481634~9822430250';

const AD_UNIT_IDS = USE_TEST_ADS
  ? {
      banner: 'ca-app-pub-3940256099942544/6300978111',
      interstitial: 'ca-app-pub-3940256099942544/1033173712',
      rewarded: 'ca-app-pub-3940256099942544/5224354917',
    }
  : {
      banner: 'ca-app-pub-8047049549481634/5299208800',
      interstitial: 'ca-app-pub-8047049549481634/7168346757',
      rewarded: 'ca-app-pub-8047049549481634/6893014581',
    };

// Frequency caps for interstitial ads.
const INTERSTITIAL_EVERY_N_GAMES = 3;
const INTERSTITIAL_COOLDOWN_MS = 60_000;
const BANNER_RETRY_DELAYS_MS = [5_000, 15_000, 45_000];
const BONUS_GOLD_PER_REWARD = 50;

const STORAGE_GAMES_KEY = 'bluff.admob.completedGames';
const STORAGE_LAST_INT_KEY = 'bluff.admob.lastInterstitialAt';
const STORAGE_BONUS_GOLD_KEY = 'bluff.bonusGold';
const STORAGE_CLAIMED_KEY = 'bluff.admob.claimedMatches';

const log = (event: string, detail?: unknown) => {
  if (detail !== undefined) console.info(`[AdMob] ${event}`, detail);
  else console.info(`[AdMob] ${event}`);
};

const warn = (event: string, detail?: unknown) => {
  if (detail !== undefined) console.warn(`[AdMob] ${event}`, detail);
  else console.warn(`[AdMob] ${event}`);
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

function readClaimedMatches(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CLAIMED_KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

function markMatchClaimed(matchKey: string): void {
  const claimed = readClaimedMatches();
  claimed.add(matchKey);
  // Cap history to the latest 100 matches so storage never grows unbounded.
  const trimmed = [...claimed].slice(-100);
  writeStr(STORAGE_CLAIMED_KEY, JSON.stringify(trimmed));
}

export function isMatchRewardClaimed(matchKey: string): boolean {
  return readClaimedMatches().has(matchKey);
}

export function getBonusGold(): number {
  return readNum(STORAGE_BONUS_GOLD_KEY);
}

function addBonusGold(amount: number): number {
  const next = getBonusGold() + amount;
  writeStr(STORAGE_BONUS_GOLD_KEY, String(next));
  return next;
}

export function isNativeAdsAvailable(): boolean {
  return Capacitor.isNativePlatform();
}

export function getAdMode(): 'test' | 'production' {
  return USE_TEST_ADS ? 'test' : 'production';
}

export { BONUS_GOLD_PER_REWARD };

// ── State ─────────────────────────────────────────────────────────────────────
let initPromise: Promise<void> | null = null;
let initialized = false;
let listenersAttached = false;
const listenerHandles: PluginListenerHandle[] = [];

// Banner state
let bannerRequested = false;
let bannerVisible = false;
let bannerRetryCount = 0;
let bannerRetryTimer: ReturnType<typeof setTimeout> | null = null;

// Interstitial state
let interstitialReady = false;
let interstitialLoading = false;
let interstitialShowing = false;
let interstitialDoneWaiters: Array<() => void> = [];

// Rewarded state
let rewardedReady = false;
let rewardedLoading = false;
let rewardedShowing = false;
let activeRewardCallback: ((granted: boolean, amount: number, totalGold: number) => void) | null = null;
let activeRewardMatchKey: string | null = null;
let rewardEarnedThisShow = false;
const rewardedAvailabilityListeners = new Set<(ready: boolean) => void>();

function notifyRewardedAvailability() {
  rewardedAvailabilityListeners.forEach((fn) => fn(rewardedReady));
}

export function subscribeRewardedReady(fn: (ready: boolean) => void): () => void {
  rewardedAvailabilityListeners.add(fn);
  fn(rewardedReady);
  return () => {
    rewardedAvailabilityListeners.delete(fn);
  };
}

export function isRewardedReady(): boolean {
  return rewardedReady;
}

function setBannerInset(px: number) {
  document.documentElement.style.setProperty('--ad-banner-h', `${Math.max(0, Math.round(px))}px`);
}

function clearBannerRetry() {
  if (bannerRetryTimer) {
    clearTimeout(bannerRetryTimer);
    bannerRetryTimer = null;
  }
}

function scheduleBannerRetry() {
  if (!bannerRequested || bannerRetryTimer || bannerRetryCount >= BANNER_RETRY_DELAYS_MS.length) return;
  const delay = BANNER_RETRY_DELAYS_MS[bannerRetryCount++];
  log(`Banner retry scheduled in ${delay / 1000}s (attempt ${bannerRetryCount}/${BANNER_RETRY_DELAYS_MS.length})`);
  bannerRetryTimer = setTimeout(() => {
    bannerRetryTimer = null;
    if (!bannerVisible) void showBanner();
  }, delay);
}

function settleInterstitialWaiters() {
  const waiters = interstitialDoneWaiters;
  interstitialDoneWaiters = [];
  waiters.forEach((fn) => fn());
}

function settleActiveReward(granted: boolean, amount: number) {
  const cb = activeRewardCallback;
  activeRewardCallback = null;
  activeRewardMatchKey = null;
  rewardedShowing = false;
  rewardEarnedThisShow = false;
  if (cb) cb(granted, amount, getBonusGold());
}

async function attachListenersOnce() {
  if (listenersAttached) return;
  listenersAttached = true;

  const track = async (p: Promise<PluginListenerHandle>) => {
    listenerHandles.push(await p);
  };

  // Banner listeners
  await track(
    AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
      bannerVisible = true;
      bannerRetryCount = 0;
      clearBannerRetry();
      log('Banner loaded');
    }),
  );
  await track(
    AdMob.addListener(BannerAdPluginEvents.SizeChanged, (info: AdMobBannerSize) => {
      setBannerInset(info.height);
      log('Banner size changed', info);
    }),
  );
  await track(
    AdMob.addListener(BannerAdPluginEvents.FailedToLoad, (error: AdMobError) => {
      bannerVisible = false;
      setBannerInset(0);
      warn('Banner failed to load', error);
      scheduleBannerRetry();
    }),
  );
  await track(
    AdMob.addListener(BannerAdPluginEvents.AdImpression, () => {
      log('Banner displayed (impression)');
    }),
  );
  await track(
    AdMob.addListener(BannerAdPluginEvents.Closed, () => {
      log('Banner overlay closed');
    }),
  );

  // Interstitial listeners
  await track(
    AdMob.addListener(InterstitialAdPluginEvents.Loaded, (info) => {
      interstitialLoading = false;
      interstitialReady = true;
      log('Interstitial loaded', info);
    }),
  );
  await track(
    AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, (error: AdMobError) => {
      interstitialLoading = false;
      interstitialReady = false;
      warn('Interstitial failed to load', error);
    }),
  );
  await track(
    AdMob.addListener(InterstitialAdPluginEvents.Showed, () => {
      interstitialShowing = true;
      log('Interstitial displayed');
    }),
  );
  await track(
    AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, (error: AdMobError) => {
      interstitialShowing = false;
      interstitialReady = false;
      warn('Interstitial failed to show', error);
      settleInterstitialWaiters();
      void preloadInterstitial();
    }),
  );
  await track(
    AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => {
      interstitialShowing = false;
      interstitialReady = false;
      log('Interstitial dismissed');
      settleInterstitialWaiters();
      void preloadInterstitial();
    }),
  );

  // Rewarded listeners
  await track(
    AdMob.addListener(RewardAdPluginEvents.Loaded, (info) => {
      rewardedLoading = false;
      rewardedReady = true;
      notifyRewardedAvailability();
      log('Rewarded ad loaded', info);
    }),
  );
  await track(
    AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (error: AdMobError) => {
      rewardedLoading = false;
      rewardedReady = false;
      notifyRewardedAvailability();
      warn('Rewarded ad failed to load', error);
    }),
  );
  await track(
    AdMob.addListener(RewardAdPluginEvents.Showed, () => {
      rewardedShowing = true;
      log('Rewarded ad displayed');
    }),
  );
  await track(
    AdMob.addListener(RewardAdPluginEvents.FailedToShow, (error: AdMobError) => {
      rewardedReady = false;
      notifyRewardedAvailability();
      warn('Rewarded ad failed to show', error);
      settleActiveReward(false, 0);
      void preloadRewarded();
    }),
  );
  await track(
    AdMob.addListener(RewardAdPluginEvents.Rewarded, (reward: AdMobRewardItem) => {
      // Strictly grant once per completed show — never on open or dismiss alone.
      if (rewardEarnedThisShow || !activeRewardMatchKey) return;
      if (isMatchRewardClaimed(activeRewardMatchKey)) {
        warn('Reward already claimed for match', activeRewardMatchKey);
        return;
      }
      rewardEarnedThisShow = true;
      markMatchClaimed(activeRewardMatchKey);
      const total = addBonusGold(BONUS_GOLD_PER_REWARD);
      log('Reward earned', { sdkReward: reward, granted: BONUS_GOLD_PER_REWARD, total });
    }),
  );
  await track(
    AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
      const earned = rewardEarnedThisShow;
      rewardedReady = false;
      notifyRewardedAvailability();
      log('Rewarded ad dismissed', { earned });
      settleActiveReward(earned, earned ? BONUS_GOLD_PER_REWARD : 0);
      void preloadRewarded();
    }),
  );

  // Foreground resume hook: recover banner after offline/background if needed & keep ads preloaded.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !initialized) return;
    if (bannerRequested && !bannerVisible) {
      bannerRetryCount = 0;
      void showBanner();
    }
    if (!interstitialReady && !interstitialLoading) void preloadInterstitial();
    if (!rewardedReady && !rewardedLoading) void preloadRewarded();
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Initialize Google AdMob once, show the adaptive bottom banner, and preload
 * interstitial & rewarded ads on native Android/iOS builds. No-ops on web.
 */
export function initAdMobAndShowBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      log(`Initializing SDK (mode=${getAdMode()})`);
      await attachListenersOnce();
      await AdMob.initialize({ initializeForTesting: USE_TEST_ADS });
      initialized = true;
      log('SDK initialized successfully');

      await showBanner();
      void preloadInterstitial();
      void preloadRewarded();
    } catch (err) {
      warn('SDK initialization failed', err);
      initPromise = null;
      initialized = false;
      setBannerInset(0);
    }
  })();

  return initPromise;
}

export async function showBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  bannerRequested = true;
  if (!initialized) {
    await initAdMobAndShowBanner();
    return;
  }
  if (bannerVisible) return;

  try {
    log(`Requesting banner ad (${AD_UNIT_IDS.banner})`);
    await AdMob.showBanner({
      adId: AD_UNIT_IDS.banner,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: USE_TEST_ADS,
    });
  } catch (err) {
    bannerVisible = false;
    setBannerInset(0);
    warn('Banner show error', err);
    scheduleBannerRetry();
  }
}

export async function hideBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !bannerVisible) return;
  try {
    await AdMob.hideBanner();
    bannerVisible = false;
    setBannerInset(0);
    log('Banner hidden');
  } catch (err) {
    warn('Banner hide error', err);
  }
}

export async function removeBanner(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  bannerRequested = false;
  clearBannerRetry();
  try {
    await AdMob.removeBanner();
  } catch (err) {
    warn('Banner remove error', err);
  } finally {
    bannerVisible = false;
    setBannerInset(0);
    log('Banner removed');
  }
}

export async function preloadInterstitial(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized || interstitialReady || interstitialLoading) return;
  interstitialLoading = true;
  try {
    log(`Requesting interstitial ad (${AD_UNIT_IDS.interstitial})`);
    await AdMob.prepareInterstitial({
      adId: AD_UNIT_IDS.interstitial,
      isTesting: USE_TEST_ADS,
      immersiveMode: true,
    });
  } catch (err) {
    interstitialLoading = false;
    interstitialReady = false;
    warn('Interstitial prepare error', err);
  }
}

/**
 * Call when leaving a completed match (e.g. from Results screen).
 * Enforces: max 1 interstitial per 3 completed games + 60s cooldown.
 * Never blocks navigation if an ad is unavailable or fails.
 */
export async function maybeShowInterstitialOnMatchExit(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const completed = readNum(STORAGE_GAMES_KEY) + 1;
  writeStr(STORAGE_GAMES_KEY, String(completed));

  const lastAt = readNum(STORAGE_LAST_INT_KEY);
  const cooledDown = Date.now() - lastAt >= INTERSTITIAL_COOLDOWN_MS;
  const eligible = completed % INTERSTITIAL_EVERY_N_GAMES === 0 && cooledDown;

  if (!eligible) {
    log('Interstitial skipped (frequency cap)', { completed, every: INTERSTITIAL_EVERY_N_GAMES, cooledDown });
    if (!interstitialReady) void preloadInterstitial();
    return false;
  }

  if (interstitialShowing) return false;
  if (!interstitialReady) {
    log('Interstitial skipped (not preloaded yet)');
    void preloadInterstitial();
    return false;
  }

  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (shown: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      resolve(shown);
    };
    const guard = setTimeout(() => finish(false), 12_000);
    interstitialDoneWaiters.push(() => finish(true));

    writeStr(STORAGE_LAST_INT_KEY, String(Date.now()));
    interstitialReady = false;
    AdMob.showInterstitial().catch((err) => {
      interstitialShowing = false;
      warn('Interstitial show error', err);
      settleInterstitialWaiters();
      finish(false);
      void preloadInterstitial();
    });
  });
}

export async function preloadRewarded(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !initialized || rewardedReady || rewardedLoading) return;
  rewardedLoading = true;
  try {
    log(`Requesting rewarded ad (${AD_UNIT_IDS.rewarded})`);
    await AdMob.prepareRewardVideoAd({
      adId: AD_UNIT_IDS.rewarded,
      isTesting: USE_TEST_ADS,
      immersiveMode: true,
    });
  } catch (err) {
    rewardedLoading = false;
    rewardedReady = false;
    notifyRewardedAvailability();
    warn('Rewarded prepare error', err);
  }
}

export interface RewardResult {
  granted: boolean;
  amount: number;
  totalGold: number;
  reason?: 'not_native' | 'already_claimed' | 'busy' | 'unavailable';
}

/**
 * Show a voluntary rewarded ad for a specific completed match.
 * Grants +50 Bonus Gold strictly after AdMob fires RewardAdPluginEvents.Rewarded.
 */
export async function showRewardedForMatch(matchKey: string): Promise<RewardResult> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: false, amount: 0, totalGold: getBonusGold(), reason: 'not_native' };
  }
  if (isMatchRewardClaimed(matchKey)) {
    return { granted: false, amount: 0, totalGold: getBonusGold(), reason: 'already_claimed' };
  }
  if (rewardedShowing) {
    return { granted: false, amount: 0, totalGold: getBonusGold(), reason: 'busy' };
  }
  if (!rewardedReady) {
    await preloadRewarded();
    if (!rewardedReady) {
      return { granted: false, amount: 0, totalGold: getBonusGold(), reason: 'unavailable' };
    }
  }

  return new Promise<RewardResult>((resolve) => {
    let settled = false;
    const finish = (result: RewardResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    activeRewardMatchKey = matchKey;
    rewardEarnedThisShow = false;
    activeRewardCallback = (granted, amount, totalGold) => {
      finish({ granted, amount, totalGold });
    };

    rewardedReady = false;
    notifyRewardedAvailability();
    AdMob.showRewardVideoAd().catch((err) => {
      warn('Rewarded show error', err);
      settleActiveReward(false, 0);
      void preloadRewarded();
    });
  });
}

/** Remove all registered native listeners (for teardown/tests). */
export async function cleanupAdMobListeners(): Promise<void> {
  clearBannerRetry();
  while (listenerHandles.length) {
    const h = listenerHandles.pop();
    try {
      await h?.remove();
    } catch { /* ignore */ }
  }
  listenersAttached = false;
}
