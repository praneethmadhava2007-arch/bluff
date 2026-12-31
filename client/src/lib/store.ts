
// Connection, identity and a tiny global store fed by server events.
import { io, type Socket } from 'socket.io-client';
import { useRef, useSyncExternalStore } from 'react';
import type {
  ClientToServer, GameView, LobbyView, Profile, QueueView, ServerToClient,
} from '@shared/types';

export interface Notice {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export interface AppState {
  connected: boolean;
  ready: boolean;
  playerId: string;
  profile: Profile | null;
  lobby: LobbyView | null;
  queue: QueueView | null;
  game: GameView | null;
  clockOffset: number;
  notices: Notice[];
}

function randomId(len: number) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Identity lives in sessionStorage.
function identity() {
  let id = sessionStorage.getItem('bluff.id');
  let token = sessionStorage.getItem('bluff.token');

  if (!id || !token) {
    id = 'p_' + randomId(10);
    token = randomId(24);
    sessionStorage.setItem('bluff.id', id);
    sessionStorage.setItem('bluff.token', token);
  }

  return { id, token };
}

const ident = identity();

let state: AppState = {
  connected: false,
  ready: false,
  playerId: ident.id,
  profile: null,
  lobby: null,
  queue: null,
  game: null,
  clockOffset: 0,
  notices: [],
};

const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => sel(state),
  );
}

export const getState = () => state;

/** Keeps the last non-null value during exit animations. */
export function useSticky<T>(sel: (s: AppState) => T | null): T {
  const v = useApp(sel);
  const ref = useRef<T | null>(v);

  if (v !== null) ref.current = v;

  return ref.current as T;
}

let noticeId = 0;

export function notify(text: string, tone: Notice['tone'] = 'info') {
  const n = { id: ++noticeId, text, tone };

  set({ notices: [...state.notices.slice(-3), n] });

  setTimeout(() => {
    set({ notices: state.notices.filter((x) => x.id !== n.id) });
  }, 3800);
}

// Production mobile builds connect to Render.
// Local development and normal website deployment use their current origin.
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || window.location.origin;

export const socket: Socket<ServerToClient, ClientToServer> = io(
  SERVER_URL,
  {
    transports: ['websocket', 'polling'],
  }
);

socket.on('connect', () => {
  set({ connected: true });

  socket.emit('hello', { playerId: ident.id, token: ident.token }, (res) => {
    if (!res.ok) {
      sessionStorage.removeItem('bluff.id');
      sessionStorage.removeItem('bluff.token');
      location.reload();
      return;
    }

    const data = res.data as {
      playerId: string;
      profile: Profile | null;
    };

    let profile = data.profile;

    set({ ready: true, profile });

    // Re-register a profile created earlier in this tab if server restarted.
    const saved = sessionStorage.getItem('bluff.profile');

    if (!profile && saved) {
      try {
        const p = JSON.parse(saved) as Profile;
        socket.emit('profile:set', p, (r) => {
          if (r.ok) set({ profile: p });
        });
      } catch {
        // Ignore invalid saved profile.
      }
    }
  });
});

socket.on('disconnect', () => {
  set({ connected: false, ready: false });
});

socket.on('lobby:state', (lobby) => set({ lobby }));

socket.on('queue:state', (queue) => set({ queue }));

socket.on('game:state', (game) => {
  set({
    game,
    clockOffset: game
      ? game.serverNow - Date.now()
      : state.clockOffset,
  });
});

socket.on('notice', (n) => notify(n.text, n.tone));

type Events = keyof ClientToServer;

/** Emit with acknowledgement as a promise. */
export function call(ev: Events, payload?: unknown): Promise<boolean> {
  return new Promise((resolve) => {
    const ack = (res: { ok: boolean; error?: string }) => {
      if (!res.ok) {
        notify(res.error ?? 'Something went wrong', 'error');
      }

      resolve(res.ok);
    };

    if (payload === undefined) {
      (socket.emit as any)(ev, ack);
    } else {
      (socket.emit as any)(ev, payload, ack);
    }
  });
}

export async function saveProfile(p: Profile) {
  const ok = await call('profile:set', p);

  if (ok) {
    sessionStorage.setItem('bluff.profile', JSON.stringify(p));
    localStorage.setItem('bluff.lastName', p.name);
    set({ profile: p });
  }

  return ok;
}

export const serverNow = () => Date.now() + state.clockOffset;
