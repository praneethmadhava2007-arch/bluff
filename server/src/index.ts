import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import { Server } from 'socket.io';
import { instrument } from '@socket.io/admin-ui';
import bcrypt from 'bcryptjs';
import type { ClientToServer, ServerToClient } from '../../shared/src/types';
import { RoomManager } from './rooms/roomManager';
import { registerHandlers } from './sockets/handlers';
import type { GameOptions } from './engine/game';
import { log } from './logger';
import { BLUFF_VERSION } from '../../shared/src/version';

const ADMIN_UI_ORIGIN = 'https://admin.socket.io';

export interface ServerOptions {
  /** Override Socket.IO mount path (e.g. '/api/server/socket.io' on Vercel). */
  socketPath?: string;
}

export function createBluffServer(gameOptions: Partial<GameOptions> = {}, serverOptions: ServerOptions = {}) {
  const app = express();
  const http = createServer(app);
  const adminUiPassword = process.env.ADMIN_UI_PASSWORD;
  const origins = process.env.CORS_ORIGIN?.split(',');
  const io = new Server<ClientToServer, ServerToClient>(http, {
    path: serverOptions.socketPath ?? '/socket.io',
    // Heartbeat: notice a silently dropped connection (Wi-Fi loss, sleeping phone) within ~20s instead of ~45s.
    pingInterval: 10_000,
    pingTimeout: 10_000,
    cors: {
      // `true` reflects the request origin. With an explicit list, the hosted Admin UI is added when enabled.
      origin: origins ? (adminUiPassword ? [...origins, ADMIN_UI_ORIGIN] : origins) : true,
      credentials: true,
    },
  });
  const rooms = new RoomManager(io, gameOptions);
  registerHandlers(io, rooms);

  // ── Socket.IO Admin UI (https://admin.socket.io) — only when a password is configured ──
  if (adminUiPassword) {
    instrument(io as unknown as Server, {
      auth: { type: 'basic', username: process.env.ADMIN_UI_USER ?? 'admin', password: bcrypt.hashSync(adminUiPassword, 10) },
      mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
    });
    log.info('admin-ui:enabled', { namespace: '/admin', user: process.env.ADMIN_UI_USER ?? 'admin' });
  }

  app.get(['/health', '/api/server'], (_req, res) => {
    res.json({ ok: true, version: BLUFF_VERSION, sockets: io.engine.clientsCount, rooms: rooms.rooms.size, players: rooms.players.size });
  });

  // ── JSON admin endpoint: who is online, rooms, matches, queues. Requires ADMIN_TOKEN. ──
  const adminToken = process.env.ADMIN_TOKEN;
  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    const given = (req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? String(req.query.token ?? ''));
    const ok = !!adminToken && given.length === adminToken.length && timingSafeEqual(Buffer.from(given), Buffer.from(adminToken));
    if (!ok) {
      log.warn('admin:denied', { ip: req.ip, path: req.path });
      return res.status(adminToken ? 401 : 404).json({ error: adminToken ? 'Unauthorized' : 'Not found' });
    }
    next();
  };
  app.get('/admin/connections', requireAdmin, async (_req, res) => {
    const sockets = await io.fetchSockets();
    res.json({
      at: new Date().toISOString(),
      sockets: sockets.map((s) => ({
        id: s.id,
        player: s.data.playerId ?? null,
        ip: (s.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ?? s.handshake.address,
        connectedAt: s.handshake.time,
        userAgent: s.handshake.headers['user-agent'] ?? null,
      })),
      ...rooms.snapshot(),
    });
  });

  // Serve the built client in production (when running standalone, not as a Vercel Function).
  if (!process.env.VERCEL) {
    const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/dist');
    if (existsSync(dist)) {
      app.use(express.static(dist));
      app.get('*', (_req, res) => res.sendFile(resolve(dist, 'index.html')));
    }
  }
  return { app, http, io, rooms };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT ?? 3001);
  const { http } = createBluffServer();
  http.listen(port, () => log.info('server:listening', { url: `http://localhost:${port}`, version: BLUFF_VERSION, admin: !!process.env.ADMIN_TOKEN }));
}
