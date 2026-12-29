import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as ioc, type Socket } from 'socket.io-client';
import type { GameView, LobbyView } from '../../shared/src/types';
import { createBluffServer } from '../src/index';

let url = '';
let srv: ReturnType<typeof createBluffServer>;

beforeAll(async () => {
  srv = createBluffServer({ revealMs: 150, dealMs: 600 });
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

  it('dealing: everyone sees the same deal timing, only their own 13 cards, and no actions until it ends', async () => {
    const cs = await Promise.all([0, 1, 2, 3].map((i) => connect(`deal${i}`)));
    await emit(cs[0], 'room:create');
    await until(() => !!cs[0].lobby);
    for (const c of cs.slice(1)) await emit(c, 'room:join', { code: cs[0].lobby!.code });
    for (const c of cs) await emit(c, 'room:ready', { ready: true });
    await emit(cs[0], 'room:start');
    await until(() => cs.every((c) => c.game?.phase === 'dealing'));
    const d = cs.map((c) => JSON.stringify(c.game!.dealing));
    expect(new Set(d).size).toBe(1);
    expect(cs.every((c) => c.game!.hand.length === 13 && c.game!.currentTurn === null)).toBe(true);
    // actions are refused while dealing
    expect((await emit(cs[0], 'game:discard', { cardIds: [cs[0].game!.hand[0].id] })).ok).toBe(false);
    expect((await emit(cs[1], 'game:challenge')).ok).toBe(false);
    // a player who refreshes mid-deal rejoins the same deal with the same hand
    const hand = cs[3].game!.hand.map((c) => c.id).sort();
    cs[3].s.close();
    const back = await connect('', cs[3].id, cs[3].token);
    await until(() => !!back.game);
    expect(back.game!.phase).toBe('dealing');
    expect(JSON.stringify(back.game!.dealing)).toBe(d[0]);
    expect(back.game!.hand.map((c) => c.id).sort()).toEqual(hand);
    // play begins for everyone, for the first seat dealt
    const all = [cs[0], cs[1], cs[2], back];
    await until(() => all.every((c) => c.game?.phase === 'turn'));
    const first = JSON.parse(d[0]).firstSeat;
    expect(all.every((c) => c.game!.currentTurn === first)).toBe(true);
    // no opponent card ever reached a client
    const hands = all.map((c) => c.game!.hand.map((x) => x.id));
    all.forEach((c, i) => {
      const raw = c.raw.join('');
      hands.forEach((h, j) => j !== i && h.forEach((id) => expect(raw).not.toContain(id)));
    });
    all.forEach((c) => c.s.close());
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

  it('timeout over Socket.IO discards exactly the highlighted cards; foreign ids are refused', async () => {
    const cs = await friendlyMatch('tmo');
    const turn = cs[0].game!.currentTurn!;
    const me = cs[turn];
    const other = cs[(turn + 1) % 4];
    // can't select someone else's cards, or when it isn't your turn
    expect((await emit(me, 'game:select', { cardIds: [other.game!.hand[0].id] })).ok).toBe(false);
    expect((await emit(other, 'game:select', { cardIds: [other.game!.hand[0].id] })).ok).toBe(false);
    const picked = me.game!.hand.slice(3, 5).map((c) => c.id);
    expect((await emit(me, 'game:select', { cardIds: picked })).ok).toBe(true);
    await until(() => cs.every((c) => c.game!.lastDiscard?.seat === turn), 13_000);
    expect(me.game!.hand).toHaveLength(11);
    expect(me.game!.hand.some((c) => picked.includes(c.id))).toBe(false);
    expect(cs.every((c) => c.game!.seats[turn].cardCount === 11 && c.game!.lastDiscard!.count === 2 && c.game!.lastDiscard!.timeout)).toBe(true);
    cs.forEach((c) => c.s.close());
  }, 25_000);

  it('rank after a challenge is decided by the server and identical for all four players', async () => {
    const cs = await friendlyMatch('rank');
    const g0 = () => cs[0].game!;
    // 1) caught bluff: the player on turn plays a card that is NOT the required rank; the next player challenges
    let turn = g0().currentTurn!;
    let mover = cs[turn];
    let rank = mover.game!.requiredRank;
    let lie = mover.game!.hand.find((c) => c.rank !== rank)!;
    expect((await emit(mover, 'game:discard', { cardIds: [lie.id], turn: mover.game!.turnNumber })).ok).toBe(true);
    let challenger = cs[(turn + 1) % 4];
    await until(() => challenger.game!.canChallenge);
    expect((await emit(challenger, 'game:challenge')).ok).toBe(true);
    await until(() => cs.every((c) => c.game!.phase === 'turn' && c.game!.pileCount === 0));
    expect(cs.every((c) => c.game!.requiredRank === rank)).toBe(true);                  // same rank for everyone
    expect(cs.every((c) => c.game!.currentTurn === (turn + 1) % 4)).toBe(true);         // challenger plays next
    // 2) failed challenge: the player on turn plays a TRUE card (find a turn where they hold one), next player challenges
    for (let guard = 0; guard < 20; guard++) {
      turn = g0().currentTurn!;
      mover = cs[turn];
      rank = mover.game!.requiredRank;
      const truth = mover.game!.hand.find((c) => c.rank === rank);
      if (truth) {
        await emit(mover, 'game:discard', { cardIds: [truth.id], turn: mover.game!.turnNumber });
        challenger = cs[(turn + 1) % 4];
        await until(() => challenger.game!.canChallenge);
        expect((await emit(challenger, 'game:challenge')).ok).toBe(true);
        await until(() => cs.every((c) => c.game!.phase === 'turn' && c.game!.pileCount === 0));
        const next = (rank % 13) + 1;
        expect(cs.every((c) => c.game!.requiredRank === next)).toBe(true);              // moved on
        expect(cs.every((c) => c.game!.currentTurn === (turn + 1) % 4)).toBe(true);
        cs.forEach((c) => c.s.close());
        return;
      }
      // no true card: play any card and move on without a challenge
      await emit(mover, 'game:discard', { cardIds: [mover.game!.hand[0].id], turn: mover.game!.turnNumber });
      await until(() => g0().currentTurn !== turn);
    }
    throw new Error('no truthful play found');
  }, 30_000);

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

  it('presence: a quick refresh never shows offline; a real drop shows red for everyone and recovers', async () => {
    const cs = await friendlyMatch('pres');
    const seen: boolean[][] = cs.map(() => []);
    cs.forEach((c, i) => c.s.on('game:state', (v: GameView | null) => v && seen[i].push(v.seats[1].connected)));
    const victim = cs[1];
    const hand = victim.game!.hand.map((c) => c.id).sort();
    // 1) quick refresh: reconnect within the grace period
    victim.s.close();
    await wait(300);
    const quick = await connect('', victim.id, victim.token);
    await until(() => !!quick.game);
    await wait(2500);
    expect([0, 2, 3].every((i) => !seen[i].includes(false))).toBe(true);
    // 2) real drop: everyone sees seat 1 offline
    quick.s.close();
    await until(() => [0, 2, 3].every((i) => cs[i].game!.seats[1].connected === false), 4000);
    // 3) reconnect: everyone sees it online again, same seat, cards intact unless a timeout discard happened
    const back = await connect('', victim.id, victim.token);
    await until(() => [0, 2, 3].every((i) => cs[i].game!.seats[1].connected === true), 3000);
    expect(back.game!.you).toBe(1);
    const now = back.game!.hand.map((c) => c.id);
    expect(now.every((id) => hand.includes(id)) || now.length > hand.length).toBe(true);
    [cs[0], cs[2], cs[3], back].forEach((c) => c.s.close());
  }, 20_000);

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
