import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { GameView } from '@shared/types';
import { MODE_LABEL } from '@shared/rules';
import { call, notify, useApp } from '../lib/store';
import {
  BONUS_GOLD_PER_REWARD,
  getBonusGold,
  isMatchRewardClaimed,
  isNativeAdsAvailable,
  maybeShowInterstitialOnMatchExit,
  showRewardedForMatch,
  subscribeRewardedReady,
} from '../lib/admob';
import {
  WEB_BONUS_GOLD,
  getWebBonusGold,
  isWebMatchRewardClaimed,
  maybeShowWebInterstitialOnMatchExit,
  showWebRewardedForMatch,
  webAdConfig,
} from '../lib/webAds';
import { Avatar } from '../components/Avatar';
import { Button, Panel } from '../components/ui';
import { WebBannerAd } from '../components/WebBannerAd';

const ORD = ['', '1st', '2nd', '3rd', '4th'];

function Crown() {
  return (
    <svg viewBox="0 0 64 44" className="h-14 w-20 drop-shadow-[0_0_18px_rgba(255,190,80,.55)]" aria-hidden>
      <path d="M6 38L2 10l16 12L32 2l14 20 16-12-4 28z" fill="#F5B83D" stroke="#B9791A" strokeWidth="2" strokeLinejoin="round" />
      <rect x="6" y="36" width="52" height="6" rx="2" fill="#E19B22" />
      <circle cx="32" cy="24" r="4" fill="#C52E43" />
    </svg>
  );
}

export function Results({ game }: { game: GameView }) {
  const r = game.result!;
  const mine = r.rows.find((x) => x.seat === game.you)!;
  const won = mine.position === 1;
  const mode = game.settings.mode;
  const playerId = useApp((s) => s.playerId);
  const nativeAds = isNativeAdsAvailable();
  const webRewardConfigured = !nativeAds && webAdConfig.hasRewarded();
  const matchKey = `${game.roomCode ?? mode}-${game.turnNumber}-${r.rows.map((x) => `${x.seat}:${x.handValue}`).join(',')}`;

  const [rewardReady, setRewardReady] = useState(false);
  const [rewardClaimed, setRewardClaimed] = useState(() =>
    nativeAds ? isMatchRewardClaimed(matchKey) : isWebMatchRewardClaimed(playerId, matchKey),
  );
  const [bonusGold, setBonusGold] = useState(() =>
    nativeAds ? getBonusGold() : getWebBonusGold(playerId),
  );
  const [watchingAd, setWatchingAd] = useState(false);
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    if (!nativeAds) return;
    return subscribeRewardedReady(setRewardReady);
  }, [nativeAds]);

  const watchNativeRewarded = async () => {
    if (watchingAd || rewardClaimed) return;
    setWatchingAd(true);
    const res = await showRewardedForMatch(matchKey);
    setWatchingAd(false);
    setBonusGold(res.totalGold);
    if (res.granted) {
      setRewardClaimed(true);
      notify(`+${res.amount} Bonus Gold earned! Total: ${res.totalGold} G`);
    } else if (res.reason === 'already_claimed') {
      setRewardClaimed(true);
      notify('Reward already claimed for this match');
    } else if (res.reason === 'unavailable') {
      notify('No reward video available right now — try again shortly', 'error');
    } else {
      notify('Watch the full video to earn your bonus reward');
    }
  };

  const watchWebRewarded = async () => {
    if (watchingAd || rewardClaimed) return;
    setWatchingAd(true);
    const res = await showWebRewardedForMatch(playerId, matchKey);
    setWatchingAd(false);
    setBonusGold(res.totalGold);
    if (res.granted) {
      setRewardClaimed(true);
      notify(`+${res.amount} Gold earned! Bonus wallet: ${res.totalGold} G`);
    } else if (res.reason === 'already_claimed') {
      setRewardClaimed(true);
      notify('Reward already claimed for this match');
    } else if (res.reason === 'closed_early') {
      notify('Ad closed before completion — no gold awarded');
    } else if (res.reason === 'unsupported') {
      notify('Rewarded web ads are not supported in this browser/viewport', 'error');
    } else if (res.reason === 'unavailable' || res.reason === 'not_configured') {
      notify('No rewarded ad available right now — please try again later', 'error');
    }
  };

  const handleInterstitial = async () => {
    if (nativeAds) await maybeShowInterstitialOnMatchExit();
    else await maybeShowWebInterstitialOnMatchExit();
  };

  const playAgain = async () => {
    if (navigating) return;
    setNavigating(true);
    await handleInterstitial();
    await call('game:dismiss');
    if (mode !== 'friendly') await call('queue:join', { mode });
    setNavigating(false);
  };
  const home = async () => {
    if (navigating) return;
    setNavigating(true);
    await handleInterstitial();
    await call('game:dismiss');
    if (mode === 'friendly') await call('room:leave');
    setNavigating(false);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--ad-banner-h,0px))] max-w-lg flex-col px-5 pb-8 pt-8 sm:min-h-0 sm:pt-16">
      <div className="text-center">
        <div className="font-display text-xs font-bold uppercase tracking-[0.3em] text-ivory/50">{MODE_LABEL[mode]} · Match result</div>
        <motion.div initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }} className="mt-5 flex flex-col items-center">
          {won && <Crown />}
          <h1 className={`mt-2 font-display text-5xl font-bold italic ${won ? 'text-ivory' : 'text-ivory/90'}`}>
            {won ? 'You Won!' : mine.forfeited ? 'Forfeited' : `${ORD[mine.position]} place`}
          </h1>
          {mine.aiControlled && <p className="mt-2 text-sm text-amber-300">AI-controlled result</p>}
        </motion.div>
        {mode !== 'friendly' && (
          <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="mt-5 flex justify-center gap-3">
            <span className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 font-display font-bold text-amber-300">+{mine.gold} Gold</span>
            <span className="rounded-xl border border-ivory/25 bg-ivory/5 px-4 py-2 font-display font-bold">+{mine.xp} XP</span>
            {mine.cardPack && <span className="rounded-xl bg-crimson px-4 py-2 font-display font-bold shadow-glow">+1 Pack</span>}
          </motion.div>
        )}
      </div>

      <Panel className="mt-8 divide-y divide-white/5">
        {r.rows.map((row, i) => (
          <motion.div
            key={row.seat}
            initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.5 + i * 0.1 }}
            className={`flex items-center gap-3 px-4 py-3 ${row.seat === game.you ? 'bg-crimson/10' : ''}`}
          >
            <span className={`grid h-8 w-10 place-items-center rounded-lg font-display text-sm font-bold ${row.position === 1 ? 'bg-amber-400 text-obsidian' : 'bg-white/10'}`}>
              {ORD[row.position]}
            </span>
            <Avatar name={row.name} avatar={row.avatar} size={38} dim={row.forfeited} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {row.name} {row.seat === game.you && <span className="text-ivory/50">(You)</span>}
              </div>
              <div className="text-xs text-ivory/50">
                {row.forfeited ? 'Forfeited' : row.cardsLeft === 0 ? 'Discarded every card' : `${row.cardsLeft} card${row.cardsLeft === 1 ? '' : 's'} left · value ${row.handValue}`}
                {row.aiAssisted && !row.forfeited && <span className="ml-1 text-amber-300">· {row.aiControlled ? 'AI-controlled' : 'AI-assisted'}</span>}
              </div>
            </div>
            {mode !== 'friendly' && (
              <div className="text-right text-xs leading-tight">
                <div className="font-display font-bold text-amber-300">{row.gold} G</div>
                <div className="text-ivory/50">{row.xp} XP</div>
              </div>
            )}
          </motion.div>
        ))}
      </Panel>
      {mode === 'friendly' && <p className="mt-3 text-center text-xs text-ivory/45">Friendly matches don’t award Gold, XP or rating.</p>}
      {mode === 'ranked' && <p className="mt-3 text-center text-xs text-ivory/45">Glicko-2 rating updates need the account backend and aren’t in this build.</p>}

      {nativeAds && (
        <Panel className="mt-4 flex flex-col items-center gap-2 p-4 text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
            Bonus Gold Wallet · {bonusGold} G
          </div>
          {rewardClaimed ? (
            <p className="text-sm font-medium text-emerald-300">+{BONUS_GOLD_PER_REWARD} Bonus Gold claimed for this match!</p>
          ) : (
            <Button
              variant="muted"
              className="w-full border border-amber-400/40 text-amber-200 hover:bg-amber-400/15"
              onClick={watchNativeRewarded}
              disabled={watchingAd || !rewardReady}
            >
              {watchingAd
                ? 'Loading reward video…'
                : rewardReady
                  ? `Watch Ad for +${BONUS_GOLD_PER_REWARD} Gold`
                  : 'Reward Ad loading…'}
            </Button>
          )}
          <p className="text-[11px] text-ivory/45">Optional. Saved locally on this device after completing the video.</p>
        </Panel>
      )}

      {webRewardConfigured && (
        <Panel className="mt-4 flex flex-col items-center gap-2 p-4 text-center">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
            Bonus Gold Wallet · {bonusGold} G
          </div>
          {rewardClaimed ? (
            <p className="text-sm font-medium text-emerald-300">+{WEB_BONUS_GOLD} Gold claimed for this match!</p>
          ) : (
            <Button
              variant="muted"
              className="w-full border border-amber-400/40 text-amber-200 hover:bg-amber-400/15"
              onClick={watchWebRewarded}
              disabled={watchingAd}
            >
              {watchingAd ? 'Loading rewarded ad…' : `Watch an Ad and Earn +${WEB_BONUS_GOLD} Gold`}
            </Button>
          )}
          <p className="text-[11px] text-ivory/45">Optional. Gold is awarded only after completing the ad and saved for this player.</p>
        </Panel>
      )}

      <div className="mt-auto space-y-3 pt-6 sm:mt-8">
        <Button className="w-full" disabled={navigating || watchingAd} onClick={playAgain}>{mode === 'friendly' ? 'Back to room' : 'Play again'}</Button>
        <Button variant="outline" className="w-full" disabled={navigating || watchingAd} onClick={home}>Back to home</Button>
      </div>
      <WebBannerAd placement="results" className="mt-5" />
    </div>
  );
}
