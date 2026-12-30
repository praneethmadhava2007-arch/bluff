// Connection, identity and a tiny global store fed by server events.
import { io, type Socket } from 'socket.io-client';
import { useRef, useSyncExternalStore } from 'react';
import type {
  ClientToServer, GameView, LobbyView, Profile, QueueView, ServerToClient,
} from '@shared/types';

export interface Notice { id: number; text: string; tone: 'info' | 'error' }

export interface AppState {
  connected: boolean;
  ready: boolean; // hello completed
  playerId: string;
  profile: Profile | null;
  lobby: LobbyView | null;
  queue: QueueView | null;
  game: GameView | null;
  clockOffset: number; // serverNow - Date.now()
  notices: Notice[];
}

function randomId(len: number) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Identity lives in sessionStorage: survives refresh (reconnection) but each tab is its own player,
// which makes local four-tab testing possible.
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

/** Like useApp, but keeps the last non-null value (screens stay renderable during their exit animation). */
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
  setTimeout(() => set({ notices: state.notices.filter((x) => x.id !== n.id) }), 3800);
}

const serverUrl = import.meta.env.VITE_SERVER_URL?.trim().replace(/\/+$/, '') || undefined;
const socketPath = import.meta.env.VITE_SOCKET_PATH?.trim() || undefined;
export const socket: Socket<ServerToClient, ClientToServer> = io(serverUrl, {
  ...(socketPath ? { path: socketPath } : {}),
  transports: ['websocket', 'polling'],
});

socket.on('connect', () => {
  set({ connected: true });
  socket.emit('hello', { playerId: ident.id, token: ident.token }, (res) => {
    if (!res.ok) {
      // Stale or rejected identity: start fresh.
      sessionStorage.removeItem('bluff.id');
      sessionStorage.removeItem('bluff.token');
      location.reload();
      return;
    }
    const data = res.data as { playerId: string; profile: Profile | null };
    let profile = data.profile;
    set({ ready: true, profile });
    // Re-register a profile we created earlier in this tab if the server restarted.
    const saved = sessionStorage.getItem('bluff.profile');
    if (!profile && saved) {
      try {
        const p = JSON.parse(saved) as Profile;
        socket.emit('profile:set', p, (r) => r.ok && set({ profile: p }));
      } catch { /* ignore */ }
    }
  });
});
socket.on('disconnect', () => set({ connected: false, ready: false }));

// The browser knows about lost network before Socket.IO's heartbeat does: show it right away,
// and reconnect as soon as the network is back (the server re-syncs the seat and hand on hello).
window.addEventListener('offline', () => set({ connected: false }));
window.addEventListener('online', () => {
  if (socket.connected) set({ connected: true });
  else socket.connect();
});
socket.on('lobby:state', (lobby) => set({ lobby }));
socket.on('queue:state', (queue) => set({ queue }));
socket.on('game:state', (game) => {
  set({ game, clockOffset: game ? game.serverNow - Date.now() : state.clockOffset });
});
socket.on('notice', (n) => notify(n.text, n.tone));

/** Wait briefly for the post-reconnect `hello` handshake so actions tapped mid-reconnect don't fail with "Not connected". */
function waitForReady(timeoutMs = 3000): Promise<boolean> {
  if (state.ready) return Promise.resolve(true);
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      if (state.ready) return resolve(true);
      if (Date.now() - start >= timeoutMs) return resolve(false);
      setTimeout(check, 50);
    };
    check();
  });
}

type Events = keyof ClientToServer;
/** Emit with ack as a promise; surfaces server errors as toasts. */
export async function call(ev: Events, payload?: unknown): Promise<boolean> {
  if (!state.ready && ev !== 'hello') {
    await waitForReady();
  }
  return new Promise((resolve) => {
    const ack = (res: { ok: boolean; error?: string }) => {
      if (!res.ok) notify(res.error ?? 'Something went wrong', 'error');
      resolve(res.ok);
    };
    if (payload === undefined) (socket.emit as any)(ev, ack);
    else (socket.emit as any)(ev, payload, ack);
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
