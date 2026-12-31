// Minimal structured logger. One line per event: timestamp, level, event, key=value fields.
// LOG_LEVEL=debug|info|warn|error (default info). LOG_FORMAT=json for machine-readable lines.
type Level = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const min = ORDER[(process.env.LOG_LEVEL as Level) ?? 'info'] ?? ORDER.info;
const json = process.env.LOG_FORMAT === 'json';
const silent = process.env.NODE_ENV === 'test' || !!process.env.VITEST;

function fmt(v: unknown): string {
  if (typeof v === 'string') return /\s/.test(v) ? JSON.stringify(v) : v;
  return JSON.stringify(v);
}

function write(level: Level, event: string, fields: Record<string, unknown> = {}) {
  if (silent || ORDER[level] < min) return;
  const ts = new Date().toISOString();
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null));
  const line = json
    ? JSON.stringify({ ts, level, event, ...clean })
    : `${ts} ${level.toUpperCase().padEnd(5)} ${event.padEnd(18)} ${Object.entries(clean).map(([k, v]) => `${k}=${fmt(v)}`).join(' ')}`;
  (level === 'error' ? console.error : console.log)(line);
}

export const log = {
  debug: (e: string, f?: Record<string, unknown>) => write('debug', e, f),
  info: (e: string, f?: Record<string, unknown>) => write('info', e, f),
  warn: (e: string, f?: Record<string, unknown>) => write('warn', e, f),
  error: (e: string, f?: Record<string, unknown>) => write('error', e, f),
};
