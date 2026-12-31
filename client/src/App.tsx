import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from './lib/store';
import { ConnectionBanner, Spinner, Toasts } from './components/ui';
import { AppIcon, Wordmark } from './components/Brand';
import { ProfileSetup } from './screens/ProfileSetup';
import { Home } from './screens/Home';
import { Queue } from './screens/Queue';
import { Lobby } from './screens/Lobby';
import { Game } from './screens/Game';
import { Results } from './screens/Results';

function Splash() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-6">
      <AppIcon className="h-24 w-24" />
      <Wordmark size="lg" />
      <div className="flex items-center gap-3 text-sm text-ivory/60"><Spinner /> Connecting…</div>
    </div>
  );
}

export default function App() {
  const ready = useApp((s) => s.ready);
  const profile = useApp((s) => s.profile);
  const game = useApp((s) => s.game);
  const lobby = useApp((s) => s.lobby);
  const queue = useApp((s) => s.queue);

  let screen: { key: string; node: JSX.Element };
  if (!ready && !game) screen = { key: 'splash', node: <Splash /> };
  else if (game && game.phase === 'ended' && game.result) screen = { key: 'results', node: <Results game={game} /> };
  else if (game) screen = { key: 'game', node: <Game game={game} /> };
  else if (!profile) screen = { key: 'profile', node: <ProfileSetup /> };
  else if (lobby) screen = { key: 'lobby', node: <Lobby /> };
  else if (queue) screen = { key: 'queue', node: <Queue /> };
  else screen = { key: 'home', node: <Home /> };

  return (
    <>
      <AnimatePresence mode="wait">
        <motion.div key={screen.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {screen.node}
        </motion.div>
      </AnimatePresence>
      <Toasts />
      <ConnectionBanner />
    </>
  );
}
