import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as ioc, type Socket } from 'socket.io-client';
import type { GameView, LobbyView } from '../../shared/src/types';
import { createBluffServer } from '../src/index';

let url = '';
let srv: ReturnType<typeof createBluffServer>;

beforeAll(async () => {
  srv = createBluffServer({ revealMs: 150 });
  await new Promise<void>((r) => srv.http.listen(0, r));
  url = `http://localhost:${(srv.http.address() as AddressInfo).port}`;
});
afterAll(() => {
  srv.io.close();
  srv.http.close();
});

interface Client {
  s: Socket;
  id: string;
  token: string;
  game: GameView | null;
  lobby: LobbyView | null;
  raw: string[]; // every payload received, for leak checks
}

let n = 0;
async function connect(name: string, id = `player-${++n}-${Math.random().toString(36).slice(2)}`, token = 'tok-' + id + '-secret-123'): Promise<Client> {
  const s = ioc(url, { transports: ['websocket'], forceNew: true });
  const c: Client = { s, id, token, game: null, lobby: null, raw: [] };
  s.onAny((_ev, payload) => c.raw.push(JSON.stringify(payload)));
  s.on('game:state', (v) => (c.game = v));
  s.on('lobby:state', (v) => (c.lobby = v));
  await new Promise<void>((r) => s.on('connect', () => r()));
  const res = await emit(c, 'hello', { playerId: id, token });
  expect(res.ok).toBe(true);
  if (name) expect((await emit(c, 'profile:set', { name, avatar: 1 })).ok).toBe(true);
  return c;
}
function emit(c: Client, ev: string, ...args: unknown[]): Promise<any> {
  return new Promise((r) => (c.s.emit as any)(ev, ...args, r));
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(fn: () => boolean, ms = 3000) {
  const t = Date.now();
  while (!fn()) {
    if (Date.now() - t > ms) throw new Error('timeout waiting for condition');
    await wait(10);
  }
}

async function friendlyMatch(prefix: string) {
  const cs = await Promise.all([0, 1, 2, 3].map((i) => connect(`${prefix}${i}`)));
  expect((await emit(cs[0], 'room:create')).ok).toBe(true);
  await until(() => !!cs[0].lobby);
  const code = cs[0].lobby!.code;
  for (const c of cs.slice(1)) expect((await emit(c, 'room:join', { code })).ok).toBe(true);
  expect((await emit(cs[0], 'room:start')).ok).toBe(false); // not ready yet
  for (const c of cs) await emit(c, 'room:ready', { ready: true });
  expect((await emit(cs[0], 'room:start')).ok).toBe(true);
  await until(() => cs.every((c) => c.game?.phase === 'turn'));
  return cs;
}

describe('multiplayer over Socket.IO', () => {
  it('four players join a room, each gets 13 private cards, and nobody receives another player’s cards', async () => {
    const cs = await friendlyMatch('priv');
    const hands = cs.map((c) => c.game!.hand);
    hands.forEach((h) => expect(h).toHaveLength(13));
    expect(new Set(hands.flat().map((c) => c.id)).size).toBe(52);
    cs.forEach((c, i) => {
      const others = hands.filter((_, j) => j !== i).flat();
      const all = c.raw.join('\n');
      for (const card of others) expect(all).not.toContain(card.id);
    });
    // fifth player can't join a running match
    const late = await connect('priv_late');
    expect((await emit(late, 'room:join', { code: cs[0].game!.roomCode })).ok).toBe(false);
    [...cs, late].forEach((c) => c.s.close());
  });

  it('simultaneous BLUFF calls produce exactly one challenge', async () => {
    const cs = await friendlyMatch('sim');
    const turn = cs[0].game!.currentTurn!;
    const mover = cs[turn];
    const res = await emit(mover, 'game:discard', { cardIds: [mover.game!.hand[0].id] });
    expect(res.ok).toBe(true);
    await until(() => cs.every((c) => c.game?.lastDiscard?.seat === turn));
    const others = cs.filter((_, i) => i !== turn);
    const results = await Promise.all(others.map((c) => emit(c, 'game:challenge')));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    await until(() => cs.every((c) => c.game?.phase === 'reveal'));
    const reveals = cs.map((c) => JSON.stringify(c.game!.reveal));
    expect(new Set(reveals).size).toBe(1);
    const total = cs[0].game!.seats.reduce((s, x) => s + x.cardCount, 0);
    expect(total).toBe(52);
    cs.forEach((c) => c.s.close());
  });

  it('a player can refresh/reconnect and keep their exact hand and seat', async () => {
    const cs = await friendlyMatch('rc');
    const victim = cs[2];
    const handBefore = victim.game!.hand.map((c) => c.id).sort();
    victim.s.close();
    await until(() => cs[0].game!.seats[2].connected === false);
    expect(cs[0].game!.seats[2].reconnectDeadline).not.toBeNull();
    const back = await connect('', victim.id, victim.token);
    await until(() => !!back.game);
    expect(back.game!.you).toBe(2);
    expect(back.game!.hand.map((c) => c.id).sort()).toEqual(handBefore);
    await until(() => cs[0].game!.seats[2].connected === true);
    // wrong token is rejected
    const imposter = ioc(url, { transports: ['websocket'], forceNew: true });
    const r: any = await new Promise((res) => imposter.emit('hello', { playerId: victim.id, token: 'x'.repeat(20) }, res));
    expect(r.ok).toBe(false);
    [cs[0], cs[1], cs[3], back].forEach((c) => c.s.close());
    imposter.close();
  });

  it('Ranked matchmaking starts only with four humans', async () => {
    const cs = await Promise.all([0, 1, 2].map((i) => connect(`rk${i}`)));
    for (const c of cs) expect((await emit(c, 'queue:join', { mode: 'ranked' })).ok).toBe(true);
    await wait(100);
    expect(cs.every((c) => c.game === null)).toBe(true);
    const fourth = await connect('rk3');
    await emit(fourth, 'queue:join', { mode: 'ranked' });
    const all = [...cs, fourth];
    await until(() => all.every((c) => c.game?.settings.mode === 'ranked'));
    expect(new Set(all.map((c) => c.game!.you)).size).toBe(4);
    // voluntary exit in ranked forfeits (no AI)
    await emit(fourth, 'game:exit');
    await until(() => cs[0].game!.seats.some((s) => s.forfeited && s.exited));
    expect(cs[0].game!.seats.every((s) => s.control === 'human')).toBe(true);
    all.forEach((c) => c.s.close());
  });

  it('a full match plays to completion with results for everyone', async () => {
    const cs = await friendlyMatch('full');
    // Everyone discards up to 4 cards each turn; nobody challenges. Game must end.
    const t0 = Date.now();
    while (!cs.every((c) => c.game?.phase === 'ended') && Date.now() - t0 < 20_000) {
      const g = cs[0].game!;
      if (g.phase === 'turn' && g.currentTurn !== null) {
        const p = cs[g.currentTurn];
        await until(() => p.game!.currentTurn === g.currentTurn && p.game!.phase === 'turn');
        await emit(p, 'game:discard', { cardIds: p.game!.hand.slice(0, 4).map((c) => c.id) });
      }
      await wait(5);
    }
    // wait out the final challenge window (10s default)
    await until(() => cs.every((c) => c.game?.phase === 'ended'), 12_000);
    const res = cs[0].game!.result!;
    expect(res.rows).toHaveLength(4);
    expect(res.rows[0].position).toBe(1);
    expect(res.rows[0].cardsLeft).toBe(0);
    expect(res.rows.every((r) => r.gold === 0 && r.xp === 0)).toBe(true); // Friendly
    // play again → back to lobby
    for (const c of cs) expect((await emit(c, 'game:dismiss')).ok).toBe(true);
    await until(() => cs.every((c) => c.game === null && c.lobby?.inGame === false && c.lobby.seats.length === 4));
    cs.forEach((c) => c.s.close());
  }, 40_000);
});
