import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameView, SeatView } from '@shared/types';
import { MODE_LABEL, RANK_LABEL, RANK_NAME, RANK_PLURAL } from '@shared/rules';
import { call, notify } from '../lib/store';
import { CardBack } from '../components/PlayingCard';
import { JesterHat } from '../components/Brand';
import { Button, Modal } from '../components/ui';
import { HowToPlay } from '../components/HowToPlay';
import { SeatBadge, ChallengePips } from '../components/game/SeatBadge';
import { Hand } from '../components/game/Hand';
import { RevealOverlay } from '../components/game/RevealOverlay';
import { relPos, useCountdown, useElementSize, useMediaQuery } from '../components/game/hooks';

interface Flight { id: number; from: [number, number]; to: [number, number]; count: number; delay: number }

const plural = (n: number, r: GameView['requiredRank']) => (n === 1 ? RANK_NAME[r] : RANK_PLURAL[r]);

export function Game({ game }: { game: GameView }) {
  const isWide = useMediaQuery('(min-width: 1024px)');
  const isTall = useMediaQuery('(min-height: 820px)');
  const cardW = isWide && isTall ? 78 : isWide ? 66 : 56;
  const you = game.you;
  const me = game.seats[you];
  const myTurn = game.phase === 'turn' && game.currentTurn === you && me.control === 'human';
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmExit, setConfirmExit] = useState(false);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tableRef, table] = useElementSize<HTMLDivElement>();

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

  // "Your turn" cue
  const [turnCue, setTurnCue] = useState(0);
  useEffect(() => {
    if (myTurn) setTurnCue((n) => n + 1);
  }, [myTurn, game.turnNumber]);

  // ── card flights: discard → pile, pile → taker ──
  const [flights, setFlights] = useState<Flight[]>([]);
  const lastTurn = useRef(game.turnNumber);
  const lastReveal = useRef<string | null>(null);
  const seatVec = (seat: number): [number, number] => {
    const p = relPos(seat, you);
    const w = table.w / 2, h = table.h / 2;
    return [[0, h + 90], [-w + 34, 0], [0, -h + 34], [w - 34, 0]][p] as [number, number];
  };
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
    await call('game:discard', { cardIds: [...selected] });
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
  const badge = (s: SeatView, size = isWide ? 58 : 48) => (
    <SeatBadge
      seat={s} size={size}
      isTurn={game.phase === 'turn' && game.currentTurn === s.index}
      deadline={game.deadline} turnSeconds={game.settings.turnSeconds} maxChallenges={game.settings.challenges}
    />
  );
  const ld = game.lastDiscard;
  const ldName = ld ? (ld.seat === you ? 'You' : game.seats[ld.seat].name) : '';
  const lastLog = game.log[game.log.length - 1];
  const turnName = game.currentTurn !== null ? game.seats[game.currentTurn].name : '';

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      {/* header */}
      <header className="flex shrink-0 items-center justify-between px-3 py-2 sm:px-5">
        <button onClick={() => setConfirmExit(true)} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-ivory/70 hover:bg-white/5 hover:text-ivory">✕ Exit</button>
        <div className="text-center leading-tight">
          <div className="font-display text-sm font-bold">{MODE_LABEL[game.settings.mode]} Match</div>
          <div className="text-[11px] text-ivory/50">
            {game.settings.mode === 'friendly' ? `Room ${game.roomCode} · ` : ''}Turn {game.turnNumber + 1}
          </div>
        </div>
        <button onClick={() => setRules(true)} className="grid h-8 w-8 place-items-center rounded-full border border-ivory/25 text-sm font-bold text-ivory/70 hover:text-ivory" aria-label="Rules">i</button>
      </header>

      <div className="flex min-h-0 flex-1 justify-center gap-6 px-2 lg:px-6">
        <main className="flex min-h-0 w-full max-w-[600px] flex-1 flex-col">
          {/* ticker (mobile) */}
          <div className="h-6 shrink-0 truncate px-2 text-center text-xs text-ivory/55 lg:hidden">
            <AnimatePresence mode="wait">
              {lastLog && (
                <motion.span key={lastLog.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="inline-block">
                  {lastLog.text}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* table */}
          <div ref={tableRef} className="relative min-h-[300px] flex-1">
            <div className="table-felt absolute inset-x-[15%] bottom-[7%] top-[10%] rounded-[999px] sm:inset-x-[17%]">
              <span className="absolute left-1/2 top-[-3px] h-[5px] w-16 -translate-x-1/2 rounded-full bg-crimson-400 shadow-[0_0_14px_#E04A5F]" />
              <span className="absolute bottom-[-3px] left-1/2 h-[5px] w-16 -translate-x-1/2 rounded-full bg-crimson-400 shadow-[0_0_14px_#E04A5F]" />
              <JesterHat className="pointer-events-none absolute left-1/2 top-[63%] w-[34%] -translate-x-1/2 opacity-[0.07]" />

              {/* center */}
              <div className={`absolute inset-0 flex flex-col items-center justify-center gap-3 transition-opacity ${game.phase === 'reveal' ? 'opacity-0' : ''}`}>
                <RankPrompt game={game} />
                <Pile count={game.pileCount} cardW={cardW} />
                <AnimatePresence mode="wait">
                  {ld && game.phase !== 'reveal' && (
                    <motion.div
                      key={game.turnNumber}
                      initial={{ opacity: 0, scale: 0.8, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }}
                      className={`max-w-[90%] rounded-full px-3 py-1 text-center text-xs font-semibold shadow-lg ${ld.final ? 'bg-ivory text-obsidian' : 'bg-obsidian/85 text-ivory'}`}
                    >
                      {ldName}: {ld.count} × {plural(ld.count, ld.rank)}
                      {ld.timeout && <span className="opacity-60"> (auto)</span>}
                      {ld.challengeable && <span className="ml-1 text-crimson-400">•</span>}
                    </motion.div>
                  )}
                </AnimatePresence>
                {game.phase === 'finalWindow' && ld && <FinalWindow game={game} name={ldName} />}
              </div>

              <AnimatePresence>
                {game.reveal && <RevealOverlay reveal={game.reveal} seats={game.seats} you={you} cardWidth={Math.min(cardW, 60)} />}
              </AnimatePresence>
            </div>

            {/* seats */}
            <div className="absolute left-1/2 top-1 -translate-x-1/2">{badge(seatAt(2))}</div>
            <div className="absolute left-2 top-1/2 -translate-y-1/2 sm:left-3">{badge(seatAt(1))}</div>
            <div className="absolute right-2 top-1/2 -translate-y-1/2 sm:right-3">{badge(seatAt(3))}</div>

            {/* flights */}
            <div className="pointer-events-none absolute left-1/2 top-[48%] z-40">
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

          {/* you + actions + hand */}
          <section className="shrink-0 pb-[max(env(safe-area-inset-bottom),10px)]">
            <div className="flex items-center gap-3 px-2">
              {badge(me, isWide ? 52 : 44)}
              <div className="min-w-0 flex-1">
                <AnimatePresence mode="wait">
                  {myTurn ? (
                    <motion.div key={`turn-${turnCue}`} initial={{ x: -10, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="inline-block -skew-x-6 rounded-lg bg-crimson px-3 py-1 font-display text-sm font-bold uppercase italic tracking-wide shadow-glow">
                      Your turn — play {RANK_PLURAL[game.requiredRank]}
                    </motion.div>
                  ) : me.control === 'ai' ? (
                    <div className="text-sm text-ivory/60">AI is playing for you…</div>
                  ) : (
                    <div className="truncate text-sm text-ivory/60">
                      {game.phase === 'reveal' ? 'Revealing cards…' : game.phase === 'finalWindow' ? 'Last-card challenge window' : `${turnName}’s turn`}
                    </div>
                  )}
                </AnimatePresence>
                <div className="mt-1 text-[11px] text-ivory/40">{game.hand.length} cards · {selected.size}/4 selected</div>
              </div>
            </div>

            <div className="mt-1 px-1">
              <Hand cards={game.hand} selected={selected} onToggle={toggle} active={myTurn} cardWidth={cardW} />
            </div>

            <div className="mt-2 flex gap-2 px-2">
              <Button
                variant="outline"
                className={`flex-1 !px-3 ${game.canChallenge ? 'challenge-ready !border-crimson-400 !text-white' : ''}`}
                disabled={!game.canChallenge || busy}
                onClick={challenge}
                title="Challenge the last discard (B)"
              >
                <span className="flex flex-col items-center leading-tight">
                  <span>Challenge</span>
                  <ChallengePips left={me.challengesLeft} max={game.settings.challenges} />
                </span>
              </Button>
              <Button className="flex-[1.4] !px-3" disabled={!myTurn || selected.size === 0 || busy} onClick={play} title="Play selected cards (Enter)">
                {selected.size > 0 ? `Play ${selected.size} as ${RANK_LABEL[game.requiredRank]}` : 'Discard'}
              </Button>
            </div>
          </section>
        </main>

        {/* desktop log */}
        <aside className="hidden w-72 shrink-0 flex-col py-4 lg:flex">
          <div className="mb-2 font-display text-xs font-bold uppercase tracking-[0.25em] text-ivory/50">Match log</div>
          <div className="flex flex-1 flex-col-reverse gap-1.5 overflow-y-auto rounded-2xl border border-white/5 bg-obsidian-800/60 p-3">
            {[...game.log].reverse().map((l) => (
              <div key={l.id} className={`text-sm leading-snug ${l.kind === 'challenge' ? 'text-crimson-400' : l.kind === 'system' ? 'text-ivory/50' : l.kind === 'win' ? 'font-bold text-ivory' : 'text-ivory/80'}`}>
                {l.text}
              </div>
            ))}
          </div>
          <div className="mt-3 text-xs text-ivory/40">Shortcuts: <kbd>Enter</kbd> play · <kbd>B</kbd> challenge</div>
        </aside>
      </div>

      <Modal open={confirmExit} onClose={() => setConfirmExit(false)} title="Leave match?">
        <p className="text-ivory/75">
          {game.settings.mode === 'ranked'
            ? 'Leaving a Ranked match counts as a forfeit. You won’t get rewards for this match.'
            : 'AI will take over your seat and you won’t be able to rejoin. Rewards are reduced to the turns you played yourself.'}
        </p>
        <div className="mt-6 flex gap-3">
          <Button variant="outline" className="flex-1" onClick={() => setConfirmExit(false)}>Stay</Button>
          <Button className="flex-1" onClick={() => call('game:exit')}>Leave</Button>
        </div>
      </Modal>
      <HowToPlay open={rules} onClose={() => setRules(false)} />
    </div>
  );
}

function RankPrompt({ game }: { game: GameView }) {
  return (
    <div className="flex flex-col items-center">
      <span className="font-display text-[10px] font-bold uppercase tracking-[0.3em] text-ivory/60">Now playing</span>
      <motion.span
        key={game.requiredRank}
        initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="font-display text-2xl font-bold uppercase italic tracking-wide text-ivory drop-shadow-[0_2px_8px_rgba(0,0,0,.5)] sm:text-3xl"
      >
        {RANK_PLURAL[game.requiredRank]}
      </motion.span>
    </div>
  );
}

function Pile({ count, cardW }: { count: number; cardW: number }) {
  const layers = Math.min(count, 6);
  const rots = useMemo(() => Array.from({ length: 6 }, (_, i) => ((i * 37) % 23) - 11), []);
  const w = cardW * 0.9;
  return (
    <div className="relative" style={{ width: w * 1.3, height: w * 1.4 * 1.1 }}>
      {layers === 0 ? (
        <div className="absolute inset-[6%] grid place-items-center rounded-xl border-2 border-dashed border-ivory/20 text-[10px] font-semibold uppercase tracking-widest text-ivory/35">Pile</div>
      ) : (
        Array.from({ length: layers }, (_, i) => (
          <div key={i} className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${rots[i]}deg) translateY(${-i}px)` }}>
            <CardBack width={w} />
          </div>
        ))
      )}
      {count > 0 && (
        <motion.span key={count} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="absolute -bottom-1 -right-2 z-10 grid h-7 min-w-7 place-items-center rounded-full bg-ivory px-1.5 font-display text-sm font-bold text-obsidian shadow-lg">
          {count}
        </motion.span>
      )}
    </div>
  );
}

function FinalWindow({ game, name }: { game: GameView; name: string }) {
  const left = useCountdown(game.deadline);
  return (
    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-xl bg-crimson px-3 py-1.5 text-center shadow-glow-lg">
      <div className="font-display text-xs font-bold uppercase tracking-wider">{name} played their last cards!</div>
      <div className="text-[11px] text-white/80">Challenge now or they win · {Math.ceil(left)}s</div>
    </motion.div>
  );
}
