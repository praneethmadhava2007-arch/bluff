import { Modal } from './ui';

const STEPS: [string, string][] = [
  ['Goal', 'Be the first to get rid of all 13 of your cards. Four players, one 52-card deck, no jokers.'],
  ['Your turn', 'The table asks for a rank — Aces first, then 2, 3 … King, then back to Aces. Place 1–4 cards face down and claim they all match. You have 10 seconds; if time runs out, the cards you’ve highlighted are played for you — with nothing highlighted, four random cards are played.'],
  ['Bluffing', 'Your cards don’t have to match. If even one card is wrong, it’s a bluff.'],
  ['Challenge', 'Think someone lied? Hit CHALLENGE before the next player finishes their discard. Caught bluffer takes the whole pile and you play next. If they told the truth, you take the pile and lose one of your 3 challenges.'],
  ['Winning', 'Your last cards must survive the challenge window. Get caught bluffing and you pick up the pile. Everyone else is ranked by the value left in hand (A = 1, face cards = 10) — lower is better.'],
];

export function HowToPlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="How to Play">
      <ol className="space-y-4">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-crimson font-display text-sm font-bold">{i + 1}</span>
            <div>
              <div className="font-display font-bold">{t}</div>
              <p className="text-sm leading-relaxed text-ivory/75">{d}</p>
            </div>
          </li>
        ))}
      </ol>
    </Modal>
  );
}
