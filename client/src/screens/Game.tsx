import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameView, SeatView } from '@shared/types';
import { MODE_LABEL, RANK_LABEL, RANK_NAME, RANK_PLURAL } from '@shared/rules';
import { call, notify, socket, useApp } from '../lib/store';
import { CardBack } from '../components/PlayingCard';
import { JesterHat } from '../components/Brand';
import { Modal } from '../components/ui';
import { HowToPlay } from '../components/HowToPlay';
import { WebBannerAd } from '../components/WebBannerAd';
import { SeatBadge } from '../components/game/SeatBadge';
import { Hand } from '../components/game/Hand';
import { RevealOverlay } from '../components/game/RevealOverlay';
import { LogDrawer } from '../components/game/LogDrawer';
import { DealLayer, dealtTo, useDealProgress } from '../components/game/DealAnimation';
import { relPos, useCountdownSeconds, useElementSize, useMediaQuery } from '../components/game/hooks';
import { TABLE_THEMES, TableBackdrop, TableSurface, ThemeSwatch, useTableTheme, type TableTheme } from '../components/game/tableThemes';

interface Flight { id: number; from: [number, number]; to: [number, number]; count: number; delay: number }

const plural = (n: number, r: GameView['requiredRank']) => (n === 1 ? RANK_NAME[r] : RANK_PLURAL[r]);

export function Game({ game }: { game: GameView }) {
  const isWide = useMediaQuery('(min-width: 1024px)');
  const isTablet = useMediaQuery('(min-width: 640px)');
  const isTall = useMediaQuery('(min-height: 820px)');
  const socketOnline = useApp((s) => s.connected);
  const cardW = isWide ? (isTall ? 80 : 70) : isTablet ? 64 : 52;
  const seatSize = isWide ? 62 : isTablet ? 56 : 46;
  const you = game.you;
  const me = game.seats[you];
  const myTurn = game.phase === 'turn' && game.currentTurn === you && me.control === 'human';
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmExit, setConfirmExit] = useState(false);
  const [rules, setRules] = useState(false);
  const [settings, setSettings] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [theme, setTheme] = useTableTheme();
  const [busy, setBusy] = useState(false);
  const [areaRef, area] = useElementSize<HTMLDivElement>();

  // Phones (< 640px wide) get their own portrait layout: a vertical oval with seats around it.
  // Tablets, laptops and desktops keep the wide-oval layout below, unchanged.
  const portrait = !isTablet;
  // Room for the seats that stick out above/below the rail (avatar + name tag + hearts).
  const topRoom = portrait ? seatSize * 1.4 : seatSize * 0.78;
  const bottomRoom = portrait ? seatSize * 1.3 : seatSize * 1.05;
  let tw: number;
  let th: number;
  let tableTop: number;
  if (portrait) {
    // Side seats straddle the rail, so leave half a name tag (max 112px) of room on each side.
    const gutter = 60;
    const availW = Math.max(160, area.w - gutter * 2);
    const availHp = Math.max(200, area.h - topRoom - bottomRoom);
    // width / height: 0.56 (tall phones) … 0.8 (short phones); the round style is a little fuller.
    const minA = theme.shape === 'round' ? 0.66 : 0.56;
    const aspectP = Math.min(0.8, Math.max(minA, availW / availHp));
    tw = Math.min(availW, availHp * aspectP);
    th = tw / aspectP;
    tableTop = topRoom + Math.max(0, (area.h - topRoom - bottomRoom - th) / 2);
  } else {
    const availH = Math.max(1, area.h - seatSize * 0.78 - seatSize * 1.05);
    const maxAspect = theme.maxAspect ?? 1.75;
    const minAspect = Math.min(maxAspect, theme.shape === 'round' ? 1.22 : isTablet ? 1.45 : 1.38);
    const aspect = Math.min(maxAspect, Math.max(minAspect, (area.w - seatSize * 1.1) / availH));
    const gutterX = isTablet ? seatSize * 0.62 : seatSize * 0.55;
    tw = Math.max(240, Math.min(area.w - gutterX * 2, (area.h - topRoom - bottomRoom) * aspect, 980));
    th = tw / aspect;
    const spare = Math.max(0, area.h - topRoom - bottomRoom - th);
    tableTop = topRoom + spare / 2;
  }
  const tableLeft = (area.w - tw) / 2;
  /** Portrait side seats sit in the upper part of the rail so the centre stays clear. */
  const SIDE_TOP = 0.3;

  // Drop selections that are no longer in hand / when the turn passes.
  useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(game.hand.map((c) => c.id));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [game.hand]);
  useEffect(() => {
    if (!myTurn) setSelected(new Set());
  }, [myTurn]);
  // Keep the server's copy of your highlighted cards current: if your timer runs out, the server
  // discards exactly these (and nothing else). Sent on every change during your own turn.
  useEffect(() => {
    if (!myTurn) return;
    socket.emit('game:select', { cardIds: [...selected] }, () => {});
  }, [selected, myTurn, game.turnNumber]);

  // ── card flights: discard → pile, pile → taker ──
  const [flights, setFlights] = useState<Flight[]>([]);
  const lastTurn = useRef(game.turnNumber);
  const lastReveal = useRef<string | null>(null);
  const seatVec = (seat: number): [number, number] => {
    const p = relPos(seat, you);
    const w = tw / 2, h = th / 2;
    const sideY = portrait ? (SIDE_TOP - 0.5) * th : 0;
    return [[0, h + 80], [-w, sideY], [0, -h], [w, sideY]][p] as [number, number];
  };
  // ── dealing: same server-timed sequence on every client ──
  const deal = useDealProgress(game.phase === 'dealing' ? game.dealing : null);
  const tableBoxRef = useRef<HTMLDivElement>(null);
  const handWrapRef = useRef<HTMLDivElement>(null);
  const [handTarget, setHandTarget] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    if (!deal.active || !tableBoxRef.current || !handWrapRef.current) return;
    const t = tableBoxRef.current.getBoundingClientRect();
    const h = handWrapRef.current.getBoundingClientRect();
    // Your cards fly into the middle of your hand, below the table.
    setHandTarget([h.left + h.width / 2 - (t.left + t.width / 2), h.top + Math.min(h.height / 2, cardW * 0.9) - (t.top + t.height / 2)]);
  }, [deal.active, tw, th, area.w, area.h, cardW]);
  const dealTargets: Record<number, [number, number]> = {};
  for (let s = 0; s < 4; s++) {
    if (s === you) dealTargets[s] = handTarget;
    else {
      // Land a little inside the rail, in front of the opponent's seat, so cards never leave the screen.
      const [x, y] = seatVec(s);
      dealTargets[s] = [x * 0.66, y * (relPos(s, you) === 2 ? 0.6 : 0.66)];
    }
  }

  useEffect(() => {
    const add = (f: Omit<Flight, 'id'>) => {
      const id = Math.random();
      setFlights((fl) => [...fl, { ...f, id }]);
      setTimeout(() => setFlights((fl) => fl.filter((x) => x.id !== id)), (f.delay + 1.2) * 1000);
    };
    if (game.turnNumber > lastTurn.current && game.lastDiscard) {
      add({ from: seatVec(game.lastDiscard.seat), to: [0, 0], count: game.lastDiscard.count, delay: 0 });
    }
    lastTurn.current = game.turnNumber;
    const key = game.reveal ? `${game.reveal.challenger}-${game.reveal.challenged}-${game.reveal.cards[0]?.id}` : null;
    if (game.reveal && key !== lastReveal.current) {
      add({ from: [0, 0], to: seatVec(game.reveal.taker), count: Math.min(8, game.reveal.pileCount), delay: 2.25 });
    }
    lastReveal.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.turnNumber, game.reveal]);

  const toggle = (id: string) => {
    if (game.phase === 'dealing') return;
    if (!myTurn) return notify(game.phase === 'turn' ? 'Wait for your turn' : 'Hold on…');
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size >= 4) {
        notify('You can play at most 4 cards', 'error');
        return prev;
      } else next.add(id);
      return next;
    });
  };

  const play = async () => {
    if (!myTurn || selected.size < 1 || busy) return;
    setBusy(true);
    // The turn number lets the server ignore this press if the timer already submitted the same selection.
    await call('game:discard', { cardIds: [...selected], turn: game.turnNumber });
    setBusy(false);
  };
  const challenge = async () => {
    if (!game.canChallenge || busy) return;
    setBusy(true);
    await call('game:challenge');
    setBusy(false);
  };

  // Keyboard: Enter = play, B = challenge
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Enter') play();
      if (e.key.toLowerCase() === 'b') challenge();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const seatAt = (p: number) => game.seats[(you + p) % 4];
  const badge = (s: SeatView) => (
    <SeatBadge
      seat={deal.active ? { ...s, cardCount: dealtTo(deal, s.index) } : s}
      size={seatSize}
      isYou={s.index === you}
      // Presence is server-authoritative; for yourself, your own socket state is the truth.
      online={s.index === you ? socketOnline && s.connected : s.connected}
      isTurn={game.phase === 'turn' && game.currentTurn === s.index}
      deadline={game.deadline}
      turnSeconds={game.settings.turnSeconds}
      maxChallenges={game.settings.challenges}
    />
  );
  const ld = game.lastDiscard;
  const ldName = ld ? (ld.seat === you ? 'You' : game.seats[ld.seat].name) : '';
  const lastLog = game.log[game.log.length - 1];

  return (
    <div className={`relative flex flex-col overflow-hidden ${theme.bg}`} style={{ height: 'calc(100dvh - var(--ad-banner-h, 0px))' }}>
      <TableBackdrop theme={theme} />
      {/* header */}
      <header className="relative flex shrink-0 items-center justify-between px-3 py-2 sm:px-5" style={{ paddingTop: 'max(env(safe-area-inset-top), 8px)' }}>
        <button onClick={() => setConfirmExit(true)} className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/30 text-lg text-ivory/80 hover:border-crimson hover:text-ivory max-sm:h-10 max-sm:w-10" aria-label="Leave match">‹</button>
        <div className="text-center leading-tight max-lg:pointer-events-none max-lg:absolute max-lg:left-1/2 max-lg:-translate-x-1/2">
          <div className="font-display text-sm font-bold">{MODE_LABEL[game.settings.mode]} Match</div>
          <div className="text-[11px] text-ivory/50">
            {game.settings.mode === 'friendly' ? `Room ${game.roomCode} · ` : ''}Turn {game.turnNumber + 1}
          </div>
        </div>
        <div className="flex items-center gap-2">
        <button onClick={() => setLogOpen(true)} className="relative grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/30 text-ivory/80 hover:border-crimson hover:text-ivory max-sm:h-10 max-sm:w-10 lg:hidden" aria-label="Open match log">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" fill="currentColor" /><circle cx="3.5" cy="12" r="1" fill="currentColor" /><circle cx="3.5" cy="18" r="1" fill="currentColor" /></svg>
        </button>
        <button onClick={() => setSettings(true)} className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/30 text-ivory/80 hover:border-crimson hover:text-ivory max-sm:h-10 max-sm:w-10" aria-label="Table settings">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
        </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 justify-center gap-6 px-2 lg:px-6">
        <main className="flex min-h-0 w-full max-w-[980px] flex-1 flex-col">
          {/* ticker (mobile/tablet) */}
          <button type="button" onClick={() => setLogOpen(true)} className="block h-5 w-full shrink-0 truncate px-2 text-center text-xs text-ivory/55 lg:hidden" aria-label="Latest event — open match log">
            <AnimatePresence mode="wait">
              {lastLog && (
                <motion.span key={lastLog.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="inline-block">
                  {lastLog.text}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          {/* table area */}
          <div ref={areaRef} className="relative min-h-[270px] flex-1">
            {area.w > 0 && (
              <div ref={tableBoxRef} className="absolute" style={{ left: tableLeft, top: tableTop, width: tw, height: th }}>
                {/* rail + felt */}
                <TableSurface theme={theme} width={tw} portrait={portrait}>
                  <TableCenter game={game} you={you} cardW={cardW} ldName={ldName} tableH={th} theme={theme} portrait={portrait} />
                </TableSurface>

                {/* seats on the rim */}
                <div className="absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-[62%]">{badge(seatAt(2))}</div>
                {portrait ? (
                  <>
                    <div className="absolute left-0 z-20" style={{ top: `${SIDE_TOP * 100}%`, transform: 'translate(-50%, -50%)' }}>{badge(seatAt(1))}</div>
                    <div className="absolute right-0 z-20" style={{ top: `${SIDE_TOP * 100}%`, transform: 'translate(50%, -50%)' }}>{badge(seatAt(3))}</div>
                  </>
                ) : (
                  <>
                    <div className="absolute left-0 z-20" style={{ top: '50%', transform: `translate(-${seatSize * 0.55}px, -50%)` }}>{badge(seatAt(1))}</div>
                    <div className="absolute right-0 z-20" style={{ top: '50%', transform: `translate(${seatSize * 0.55}px, -50%)` }}>{badge(seatAt(3))}</div>
                  </>
                )}
                <div className="absolute bottom-0 left-1/2 z-20 -translate-x-1/2 translate-y-[58%]">{badge(me)}</div>

                <AnimatePresence>
                  {game.reveal && (
                    <div className="absolute inset-[-4px] z-30 overflow-hidden rounded-[36px]">
                      <RevealOverlay reveal={game.reveal} seats={game.seats} you={you} cardWidth={Math.min(cardW, Math.max(40, th * 0.22))} />
                    </div>
                  )}
                </AnimatePresence>

                {deal.active && <DealLayer progress={deal} targets={dealTargets} you={you} cardW={cardW} portrait={portrait} />}

                {/* flights */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-40">
                  {flights.map((f) =>
                    Array.from({ length: f.count }, (_, i) => (
                      <motion.div
                        key={`${f.id}-${i}`}
                        className="absolute"
                        style={{ left: -cardW * 0.35, top: -cardW * 0.49 }}
                        initial={{ x: f.from[0] + i * 6, y: f.from[1], opacity: 0, rotate: -20 + i * 8, scale: 0.9 }}
                        animate={{ x: f.to[0] + i * 3, y: f.to[1], opacity: [0, 1, 1, 0], rotate: (i - f.count / 2) * 6, scale: 0.7 }}
                        transition={{ delay: f.delay + i * 0.05, duration: 0.6, ease: 'easeOut', opacity: { times: [0, 0.1, 0.8, 1], delay: f.delay + i * 0.05, duration: 0.7 } }}
                      >
                        <CardBack width={cardW * 0.7} />
                      </motion.div>
                    )),
                  )}
                </div>
              </div>
            )}
          </div>

          {/* hand + actions */}
          <section className="shrink-0 pb-[max(env(safe-area-inset-bottom),10px)]">
            <div className="flex items-center justify-between px-3 text-[11px] text-ivory/45">
              <span>{me.control === 'ai' ? 'AI is playing for you…' : `${deal.active ? dealtTo(deal, you) : game.hand.length} cards`}</span>
              <span>{myTurn ? `${selected.size}/4 selected` : ''}</span>
            </div>
            <div className="px-1" ref={handWrapRef}>
              <Hand
                cards={game.hand} selected={selected} onToggle={toggle} active={myTurn} cardWidth={cardW}
                maxRows={portrait ? 3 : 1} minStrip={portrait ? 22 : 0}
                dealtCount={deal.active ? dealtTo(deal, you) : undefined}
                faceDown={deal.active && !deal.revealing}
                flipIn={deal.active && deal.revealing}
              />
            </div>
            <div className="mx-auto mt-1 flex max-w-[560px] items-stretch gap-5 px-3 max-sm:gap-4">
              <button
                type="button"
                onClick={challenge}
                disabled={!game.canChallenge || busy}
                title="Challenge the last discard (B)"
                className={`flex min-w-0 flex-none w-[calc((100%-20px)*0.4)] max-sm:w-[calc((100%-16px)*0.4)] flex-col items-center justify-center whitespace-nowrap rounded-2xl border-2 py-2 max-sm:min-h-[52px] font-display text-[15px] font-bold uppercase tracking-wide transition active:scale-[.97] disabled:cursor-not-allowed ${
                  game.canChallenge
                    ? 'challenge-ready border-[#FF8A9A] bg-[#1a1013] text-white'
                    : 'border-white/25 bg-[#141012] text-ivory/45'
                }`}
              >
                Challenge
                <span role="img" className="mt-1 flex gap-1" aria-label={`${me.challengesLeft} challenges left`}>
                  {Array.from({ length: game.settings.challenges }, (_, i) => (
                    <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < me.challengesLeft ? 'bg-[#E8384F] shadow-[0_0_4px_#E8384F]' : 'bg-white/15'}`} />
                  ))}
                </span>
              </button>
              <button
                type="button"
                onClick={play}
                disabled={!myTurn || selected.size === 0 || busy}
                title="Discard selected cards (Enter)"
                className="min-w-0 flex-none w-[calc((100%-20px)*0.6)] max-sm:w-[calc((100%-16px)*0.6)] truncate whitespace-nowrap rounded-2xl px-2 max-sm:min-h-[52px] bg-gradient-to-b from-[#E0414F] to-[#A8233A] py-2 font-display text-[15px] font-bold uppercase tracking-wide text-white shadow-[0_8px_24px_-8px_rgba(197,46,67,.9),inset_0_1px_0_rgba(255,255,255,.25)] transition hover:brightness-110 active:scale-[.97] disabled:cursor-not-allowed disabled:from-[#5a1a25] disabled:to-[#3d1018] disabled:text-white/45 disabled:shadow-none"
              >
                {selected.size > 0 ? `Discard ${selected.size} as ${RANK_LABEL[game.requiredRank]}` : 'Discard'}
              </button>
            </div>
          </section>
        </main>

        {/* desktop match log */}
        <aside className="hidden w-72 shrink-0 flex-col py-4 lg:flex">
          <div className="mb-2 font-display text-xs font-bold uppercase tracking-[0.25em] text-ivory/50">Match log</div>
          <div className="flex flex-1 flex-col-reverse gap-1.5 overflow-y-auto rounded-2xl border border-crimson/20 bg-black/35 p-3 backdrop-blur">
            {[...game.log].reverse().map((l) => (
              <div key={l.id} className={`text-sm leading-snug ${l.kind === 'challenge' ? 'text-crimson-400' : l.kind === 'system' ? 'text-ivory/50' : l.kind === 'win' ? 'font-bold text-ivory' : 'text-ivory/80'}`}>
                {l.text}
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-ivory/40">Shortcuts: <kbd>Enter</kbd> discard · <kbd>B</kbd> challenge</div>
        </aside>
      </div>

      <WebBannerAd placement="game" />

      <Modal open={confirmExit} onClose={() => setConfirmExit(false)} title="Leave match?">
        <p className="text-ivory/75">
          {game.settings.mode === 'ranked'
            ? 'Leaving a Ranked match counts as a forfeit. You won’t get rewards for this match.'
            : 'AI will take over your seat and you won’t be able to rejoin. Rewards are reduced to the turns you played yourself.'}
        </p>
        <div className="mt-6 flex gap-3">
          <button onClick={() => setConfirmExit(false)} className="flex-1 rounded-xl border-2 border-ivory/80 py-3 font-display font-bold uppercase">Stay</button>
          <button onClick={() => call('game:exit')} className="flex-1 rounded-xl bg-crimson py-3 font-display font-bold uppercase">Leave</button>
        </div>
      </Modal>
      <Modal open={settings} onClose={() => setSettings(false)} title="Table settings">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-ivory/55">Table style</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TABLE_THEMES.map((t) => (
            <ThemeSwatch key={t.id} theme={t} selected={t.id === theme.id} onClick={() => setTheme(t.id)} />
          ))}
        </div>
        <p className="mt-3 text-xs text-ivory/45">Only changes how the table looks for you. Other players keep their own style.</p>
        <button
          onClick={() => { setSettings(false); setRules(true); }}
          className="mt-5 w-full rounded-xl border-2 border-ivory/70 py-2.5 font-display font-bold uppercase tracking-wide hover:bg-white/5"
        >
          How to play
        </button>
      </Modal>
      <LogDrawer open={logOpen} onClose={() => setLogOpen(false)} log={game.log} />
      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </div>
  );
}

/** Centre of the felt: BLUFF crest, the face-down pile, the last declaration and the turn/rank pill. */
function TableCenter({ game, you, cardW, ldName, tableH, theme, portrait = false }: { game: GameView; you: number; cardW: number; ldName: string; tableH: number; theme: TableTheme; portrait?: boolean }) {
  const ld = game.lastDiscard;
  const pileW = portrait ? Math.min(cardW * 0.9, tableH * 0.13) : Math.min(cardW * 0.82, tableH * 0.2);
  // Short portrait tables (small phones) and short wide tables use the compact centre stack.
  const compact = portrait ? tableH < 380 : tableH < 230;
  const hasPile = game.pileCount > 0;
  if (game.phase === 'dealing') {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.6, 1, 0.6] }}
          transition={{ duration: 1.4, repeat: Infinity }}
          className="turn-pill rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase tracking-[0.2em] text-ivory"
          style={{ transform: `translateY(${Math.max(56, cardW * 0.82 * 0.7 + 30)}px)` }}
        >
          Dealing…
        </motion.span>
      </div>
    );
  }
  return (
    <div className={`absolute inset-0 flex flex-col items-center justify-center ${compact ? 'gap-1' : 'gap-2'} ${portrait ? (compact ? 'px-2 pt-[10%]' : 'px-3 pt-[22%]') : ''} transition-opacity ${game.phase === 'reveal' ? 'opacity-0' : ''}`}>
      {/* crest: prominent on an empty table, a watermark once cards are down */}
      <motion.div
        className="pointer-events-none flex flex-col items-center"
        animate={{ opacity: hasPile ? 0.22 : theme.crest === 'below' ? 0.55 : 1, scale: hasPile ? 0.9 : 1 }}
        style={hasPile ? { position: 'absolute', top: portrait ? '30%' : '16%' } : undefined}
      >
        <JesterHat className={compact ? 'w-10' : 'w-14 sm:w-16'} color={theme.id === 'midnight' ? '#9C8E99' : theme.id === 'wood' ? '#E2A592' : '#F6A3AE'} />
        {theme.crest === 'above' && <Wordmark theme={theme} compact={compact} />}
      </motion.div>

      {hasPile && <Pile count={game.pileCount} w={pileW} />}

      <AnimatePresence mode="wait">
        {ld && game.phase !== 'finalWindow' && (
          <motion.div
            key={game.turnNumber}
            initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="max-w-[96%] truncate rounded-full bg-black/45 sm:max-w-[88%] px-3.5 py-1 max-sm:px-3 text-center text-[13px] font-semibold text-ivory sm:text-sm"
          >
            {ldName} played {ld.count} × {plural(ld.count, ld.rank)}{ld.timeout ? ' (auto)' : ''}
          </motion.div>
        )}
      </AnimatePresence>

      {game.phase === 'finalWindow' && ld ? <FinalWindow game={game} name={ldName} /> : <TurnPill game={game} you={you} compact={compact} variant={theme.pill} />}
      {theme.crest === 'below' && !hasPile && game.phase !== 'finalWindow' && <Wordmark theme={theme} compact={compact} />}
    </div>
  );
}

function Wordmark({ theme, compact }: { theme: TableTheme; compact: boolean }) {
  return (
    <span className={`table-wordmark ${theme.word} font-display font-bold italic leading-none ${compact ? 'text-xl' : 'text-3xl sm:text-4xl'}`}>BLUFF</span>
  );
}

function TurnPill({ game, you, compact, variant }: { game: GameView; you: number; compact: boolean; variant: TableTheme['pill'] }) {
  const secs = useCountdownSeconds(game.deadline);
  const mine = game.currentTurn === you && game.phase === 'turn';
  const who = game.currentTurn === null ? '' : mine ? 'YOUR TURN' : `${game.seats[game.currentTurn].name.toUpperCase()}’S TURN`;
  const body = (
    <>
      <div className={`font-display font-bold uppercase tracking-wide text-white ${compact ? 'text-[11px]' : 'text-[12px]'}`}>{who || 'BLUFF'}</div>
      <div className={`flex items-center justify-center gap-1.5 font-medium leading-tight text-ivory/85 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
        Play {RANK_PLURAL[game.requiredRank]}
        {game.deadline && game.phase === 'turn' && (
          <span className={`rounded px-1 font-display text-[11px] font-bold leading-[1.35] tabular-nums ${secs <= 3 ? 'bg-[#E8384F] text-white' : 'bg-white/10'}`}>{secs}s</span>
        )}
      </div>
    </>
  );
  const pad = compact ? 'px-3 py-0.5' : 'px-4 py-1';
  return (
    <motion.div
      key={`${game.currentTurn}-${game.requiredRank}`}
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className="flex items-center gap-3"
    >
      {variant === 'lined' && <span className="pill-lines" aria-hidden />}
      {variant === 'hex' ? (
        <div className={`turn-pill-hex ${mine ? 'drop-shadow-[0_0_12px_rgba(255,77,99,.8)]' : ''}`}>
          <div className={`text-center ${compact ? 'px-5 py-0.5' : 'px-7 py-1'}`}>{body}</div>
        </div>
      ) : (
        <div className={`turn-pill relative rounded-2xl text-center ${mine ? 'turn-pill-mine' : ''} ${pad}`}>{body}</div>
      )}
      {variant === 'lined' && <span className="pill-lines" aria-hidden />}
    </motion.div>
  );
}

function Pile({ count, w }: { count: number; w: number }) {
  const layers = Math.min(count, 6);
  const rots = useMemo(() => Array.from({ length: 6 }, (_, i) => ((i * 37) % 23) - 11), []);
  return (
    <div className="relative" style={{ width: w * 1.35, height: w * 1.4 * 1.08 }}>
      {Array.from({ length: layers }, (_, i) => (
        <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${rots[i]}deg) translateY(${-i}px)` }}>
          <CardBack width={w} />
        </div>
      ))}
      <motion.span key={count} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="absolute -bottom-1 -right-1 z-10 grid h-6 min-w-6 place-items-center rounded-full bg-ivory px-1.5 font-display text-xs font-bold text-obsidian shadow-lg">
        {count}
      </motion.span>
    </div>
  );
}

function FinalWindow({ game, name }: { game: GameView; name: string }) {
  const secs = useCountdownSeconds(game.deadline);
  return (
    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-2xl border border-[#FF8A9A] bg-crimson px-4 py-1.5 text-center shadow-glow-lg">
      <div className="font-display text-xs font-bold uppercase tracking-wider">{name} played their last cards!</div>
      <div className="text-[11px] text-white/85">Challenge now or they win · {secs}s</div>
    </motion.div>
  );
}
