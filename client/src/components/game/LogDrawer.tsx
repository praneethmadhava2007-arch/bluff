import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { LogEntry } from '@shared/types';

/** Bottom-sheet match log for phones and tablets (desktop keeps its side panel). */
export function LogDrawer({ open, onClose, log }: { open: boolean; onClose: () => void; log: LogEntry[] }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close match log" className="absolute inset-0 h-full w-full cursor-default bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Match log"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 500) && onClose()}
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[65dvh] max-w-xl flex-col rounded-t-3xl border-x border-t border-crimson/40 bg-[#120c0e]/95 shadow-[0_-10px_40px_rgba(0,0,0,.6),0_0_30px_rgba(197,46,67,.25)] backdrop-blur"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-white/20" aria-hidden />
            <div className="flex items-center justify-between px-5 pb-2 pt-3">
              <h2 className="font-display text-xs font-bold uppercase tracking-[0.25em] text-ivory/60">Match log</h2>
              <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full text-2xl leading-none text-ivory/60 hover:bg-white/5 hover:text-ivory" aria-label="Close match log">×</button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col-reverse gap-2 overflow-y-auto overscroll-contain px-5 pb-2">
              {log.length === 0 && <p className="text-sm text-ivory/45">Nothing yet.</p>}
              {[...log].reverse().map((l) => (
                <div key={l.id} className={`text-[15px] leading-snug ${l.kind === 'challenge' ? 'text-crimson-400' : l.kind === 'system' ? 'text-ivory/50' : l.kind === 'win' ? 'font-bold text-ivory' : 'text-ivory/85'}`}>
                  {l.text}
                </div>
              ))}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
