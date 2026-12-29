import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';

export function ArrowButton({ dir, onClick, label, className = '' }: { dir: 'prev' | 'next'; onClick: () => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-ivory/25 bg-obsidian/70 text-xl text-ivory backdrop-blur transition hover:border-crimson hover:bg-crimson hover:shadow-glow active:scale-95 ${className}`}
    >
      <span aria-hidden className="-mt-0.5">{dir === 'prev' ? '‹' : '›'}</span>
    </button>
  );
}

/**
 * One-slide-at-a-time carousel: arrows, dots, swipe/drag, keyboard arrows and gentle autoplay
 * (paused while hovered, focused, or after the user interacts; disabled for reduced-motion users).
 */
export function Carousel({
  slides, label, autoplayMs = 5500, className = '',
}: {
  slides: { key: string; title: string; node: ReactNode }[]; label: string; autoplayMs?: number; className?: string;
}) {
  const [[index, dir], setState] = useState<[number, number]>([0, 1]);
  const [paused, setPaused] = useState(false);
  const interacted = useRef(false);
  const n = slides.length;

  const go = useCallback((to: number, d: number) => setState([((to % n) + n) % n, d]), [n]);
  const next = useCallback(() => setState(([i]) => [(i + 1) % n, 1]), [n]);
  const prev = () => setState(([i]) => [(i - 1 + n) % n, -1]);
  const user = (fn: () => void) => () => {
    interacted.current = true;
    fn();
  };

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (paused || reduce || interacted.current || !autoplayMs) return;
    const t = setTimeout(next, autoplayMs);
    return () => clearTimeout(t);
  }, [index, paused, autoplayMs, next]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    interacted.current = true;
    if (info.offset.x < -50 || info.velocity.x < -400) next();
    else if (info.offset.x > 50 || info.velocity.x > 400) prev();
  };

  return (
    <div
      className={`relative ${className}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') user(next)();
        if (e.key === 'ArrowLeft') user(prev)();
      }}
    >
      <div className="relative overflow-hidden">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={slides[index].key}
            custom={dir}
            variants={{
              enter: (d: number) => ({ x: d > 0 ? '60%' : '-60%', opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => ({ x: d > 0 ? '-60%' : '60%', opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ x: { type: 'spring', stiffness: 260, damping: 30 }, opacity: { duration: 0.25 } }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={onDragEnd}
            className="cursor-grab touch-pan-y active:cursor-grabbing"
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${n}: ${slides[index].title}`}
          >
            {slides[index].node}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-4 flex items-center justify-center gap-4">
        <ArrowButton dir="prev" onClick={user(prev)} label="Previous slide" />
        <div className="flex items-center gap-2">
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={user(() => go(i, i > index ? 1 : -1))}
              aria-label={`Go to slide ${i + 1}: ${s.title}`}
              aria-current={i === index}
              className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-crimson shadow-[0_0_8px_#C52E43]' : 'w-2 bg-ivory/25 hover:bg-ivory/50'}`}
            />
          ))}
        </div>
        <ArrowButton dir="next" onClick={user(next)} label="Next slide" />
      </div>
    </div>
  );
}
