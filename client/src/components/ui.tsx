import { motion, AnimatePresence } from 'framer-motion';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useApp } from '../lib/store';

type Variant = 'primary' | 'outline' | 'ghost' | 'muted';

export function Button({
  variant = 'primary', className = '', children, icon, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: ReactNode }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-crimson text-white hover:bg-crimson-400 shadow-[0_8px_24px_-8px_rgba(197,46,67,.7)] disabled:bg-crimson/40 disabled:shadow-none',
    outline: 'border-2 border-ivory/80 text-ivory hover:bg-ivory/10 disabled:border-ivory/25 disabled:text-ivory/40',
    ghost: 'text-ivory/80 hover:text-ivory hover:bg-white/5',
    muted: 'bg-slate/40 text-ivory hover:bg-slate/55 disabled:opacity-40',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 font-display text-[15px] font-bold uppercase tracking-wide transition active:scale-[.97] disabled:cursor-not-allowed ${styles[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-crimson/25 bg-obsidian-800/80 backdrop-blur ${className}`}>{children}</div>;
}

export function Toasts() {
  const notices = useApp((s) => s.notices);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {notices.map((n) => (
          <motion.div
            key={n.id}
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            className={`rounded-xl px-4 py-2.5 text-sm font-medium shadow-xl ${
              n.tone === 'error' ? 'bg-crimson text-white' : 'border border-ivory/15 bg-obsidian-700 text-ivory'
            }`}
          >
            {n.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConnectionBanner() {
  const connected = useApp((s) => s.connected);
  if (connected) return null;
  return (
    <div
      className="fixed inset-x-0 z-[90] flex items-center justify-center gap-2 bg-crimson py-2 text-sm font-semibold text-white"
      style={{ bottom: 'var(--ad-banner-h, 0px)' }}
    >
      <span className="h-2 w-2 animate-ping rounded-full bg-white" /> Reconnecting to BLUFF…
    </div>
  );
}

export function Modal({ open, onClose, children, title, wide = false }: { open: boolean; onClose: () => void; children: ReactNode; title: string; wide?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-label={title}
            initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
            className={`max-h-[88dvh] w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} overflow-y-auto rounded-2xl border border-crimson/40 bg-obsidian-800 p-6 shadow-glow`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">{title}</h2>
              <button onClick={onClose} className="rounded-lg p-1 text-2xl leading-none text-ivory/60 hover:text-ivory" aria-label="Close">×</button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-ivory/20 border-t-crimson ${className}`} />;
}
