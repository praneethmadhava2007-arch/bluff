import { createBluffServer } from '../server/src/index';

// Vercel Functions entry point: exports the HTTP server (Express + Socket.IO) on Fluid Compute.
// Clients connect with `path: '/api/server/socket.io'` and `transports: ['websocket']`.
const { http } = createBluffServer({}, { socketPath: '/api/server/socket.io' });

export default http;
