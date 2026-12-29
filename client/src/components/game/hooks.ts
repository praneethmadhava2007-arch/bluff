import { useEffect, useRef, useState } from 'react';
import { serverNow } from '../../lib/store';

/** Seconds remaining until a server-clock deadline, refreshed ~10×/s. */
export function useCountdown(deadline: number | null): number {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, (deadline - now) / 1000) : 0;
}

export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** Table position of a seat relative to the viewer: 0 bottom (you), 1 left, 2 top, 3 right (turn order is clockwise). */
export const relPos = (seat: number, you: number) => (seat - you + 4) % 4;
