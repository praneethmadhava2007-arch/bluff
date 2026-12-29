import type { Server, Socket } from 'socket.io';
import type { Ack, ClientToServer, ServerToClient } from '../../../shared/src/types';
import type { Player, RoomManager } from '../rooms/roomManager';
import { log } from '../logger';

type IO = Server<ClientToServer, ServerToClient>;
type Sock = Socket<ClientToServer, ServerToClient>;

function reply(ack: Ack | undefined, err: string | null, data?: unknown) {
  if (typeof ack !== 'function') return;
  ack(err ? { ok: false, error: err } : { ok: true, data });
}

/** Client IP, honouring a reverse proxy's X-Forwarded-For when present. */
function clientIp(socket: Sock): string {
  const fwd = socket.handshake.headers['x-forwarded-for'];
  return (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0].trim() || socket.handshake.address;
}

/** What to record about an action's payload. Never logs card identities. */
function describe(event: string, payload: unknown): Record<string, unknown> {
  const p = (payload ?? {}) as Record<string, unknown>;
  switch (event) {
    case 'game:discard': return { cards: Array.isArray(p.cardIds) ? p.cardIds.length : undefined };
    case 'room:join': return { code: p.code };
    case 'room:ready': return { ready: p.ready };
    case 'room:settings': return { turnSeconds: p.turnSeconds, challenges: p.challenges };
    case 'room:kick': return { target: p.playerId };
    case 'queue:join': return { mode: p.mode };
    case 'profile:set': return { name: p.name };
    default: return {};
  }
}

export function registerHandlers(io: IO, rooms: RoomManager) {
  io.on('connection', (socket: Sock) => {
    const ip = clientIp(socket);
    log.info('socket:connect', {
      socket: socket.id, ip, transport: socket.conn.transport.name,
      ua: socket.handshake.headers['user-agent']?.slice(0, 80), online: io.of("/").sockets.size,
    });
    socket.conn.once('upgrade', () => log.debug('socket:upgrade', { socket: socket.id, transport: socket.conn.transport.name }));

    const who = (p: Player) => ({ player: p.id, name: p.profile?.name, room: p.roomCode ?? undefined });

    // Every action requires a completed hello; resolve the player per call.
    const withPlayer =
      <A extends unknown[]>(event: string, fn: (p: Player, ...args: A) => string | null) =>
      (...args: [...A, Ack]) => {
        const ack = args[args.length - 1] as Ack;
        const payload = args.length > 1 ? args[0] : undefined;
        const p = rooms.byId(socket.data.playerId);
        if (!p || p.socketId !== socket.id) {
          log.warn(event, { socket: socket.id, error: 'Not connected' });
          return reply(ack, 'Not connected');
        }
        try {
          const err = fn(p, ...(args.slice(0, -1) as A));
          if (err) log.warn(event, { ...who(p), ...describe(event, payload), error: err });
          else log.info(event, { ...who(p), ...describe(event, payload) });
          reply(ack, err);
        } catch (e) {
          log.error(event, { ...who(p), error: e instanceof Error ? e.stack : String(e) });
          reply(ack, 'Something went wrong');
        }
      };

    socket.on('hello', (payload, ack) => {
      const res = rooms.hello(socket, payload?.playerId, payload?.token);
      if (typeof res === 'string') {
        log.warn('hello', { socket: socket.id, ip, player: payload?.playerId, error: res });
        return reply(ack, res);
      }
      log.info('hello', { socket: socket.id, ip, player: res.id, name: res.profile?.name, room: res.roomCode ?? undefined });
      reply(ack, null, { playerId: res.id, profile: res.profile });
    });

    socket.on('profile:set', withPlayer('profile:set', (p, profile) => rooms.setProfile(p, profile)));
    socket.on('room:create', withPlayer('room:create', (p) => rooms.createRoom(p)));
    socket.on('room:join', withPlayer('room:join', (p, payload) => rooms.joinRoom(p, payload?.code)));
    socket.on('room:leave', withPlayer('room:leave', (p) => rooms.leaveRoom(p)));
    socket.on('room:ready', withPlayer('room:ready', (p, payload) => rooms.setReady(p, !!payload?.ready)));
    socket.on('room:settings', withPlayer('room:settings', (p, s) => rooms.updateSettings(p, Number(s?.turnSeconds), Number(s?.challenges))));
    socket.on('room:kick', withPlayer('room:kick', (p, payload) => rooms.kick(p, String(payload?.playerId))));
    socket.on('room:start', withPlayer('room:start', (p) => rooms.startFriendly(p)));
    socket.on('queue:join', withPlayer('queue:join', (p, payload) => rooms.joinQueue(p, payload?.mode)));
    socket.on('queue:leave', withPlayer('queue:leave', (p) => (rooms.leaveQueue(p), null)));
    socket.on('game:discard', withPlayer('game:discard', (p, payload) => rooms.discard(p, payload?.cardIds, payload?.turn)));
    // Selection updates are frequent, so they are not logged at info level.
    socket.on('game:select', (payload, ack) => {
      const p = rooms.byId(socket.data.playerId);
      if (!p || p.socketId !== socket.id) return reply(ack, 'Not connected');
      const err = rooms.select(p, payload?.cardIds);
      log.debug('game:select', { player: p.id, cards: Array.isArray(payload?.cardIds) ? payload.cardIds.length : undefined, error: err ?? undefined });
      reply(ack, err);
    });
    socket.on('game:challenge', withPlayer('game:challenge', (p) => rooms.challenge(p)));
    socket.on('game:exit', withPlayer('game:exit', (p) => rooms.exitGame(p)));
    socket.on('game:dismiss', withPlayer('game:dismiss', (p) => rooms.dismiss(p)));

    socket.on('disconnect', (reason) => {
      const p = rooms.byId(socket.data.playerId);
      log.info('socket:disconnect', {
        socket: socket.id, ip, reason, player: p?.id, name: p?.profile?.name, room: p?.roomCode ?? undefined,
        online: io.of("/").sockets.size,
      });
      rooms.disconnect(socket);
    });
  });

  io.engine.on('connection_error', (err: { code: number; message: string; req?: { headers?: Record<string, string> } }) => {
    log.warn('socket:conn_error', { code: err.code, message: err.message, origin: err.req?.headers?.origin });
  });
}
