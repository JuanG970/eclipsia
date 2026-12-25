import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { TEASERS } from './teasers';

declare const __UNLOCK__: number; // fixed at build time: there is no setting or variable that changes it
const UNLOCK = __UNLOCK__;
const HOST = process.env.HOST || '127.0.0.1', PORT = +(process.env.PORT || 3100);
const DATA = process.env.DATA_DIR || resolve('data');
const ROOT = dirname(fileURLToPath(import.meta.url)), TEASER = join(ROOT, 'teaser'), GAME = join(ROOT, 'game');
const open = () => Date.now() >= UNLOCK;
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function sendFile(req: IncomingMessage, res: ServerResponse, base: string, rel: string, immutable: boolean): boolean {
  const f = normalize(join(base, rel)); if (f !== base && !f.startsWith(base + sep)) return false;
  if (!existsSync(f) || !statSync(f).isFile() || f.endsWith('.map') || f.endsWith('.br')) return false;
  const br = existsSync(f + '.br') && /\bbr\b/.test(String(req.headers['accept-encoding'] || '')), file = br ? f + '.br' : f;
  const s = statSync(file), tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
  if (req.headers['if-none-match'] === tag) { res.writeHead(304); res.end(); return true; }
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'content-length': s.size, etag: tag, vary: 'accept-encoding', ...(br ? { 'content-encoding': 'br' } : {}), 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
  if (req.method === 'HEAD') res.end(); else { const f = createReadStream(file); f.on('error', () => res.destroy()); res.on('close', () => f.destroy()); /* a download that is cut off lets go of its file */ f.pipe(res); }
  return true;
}
/** The address of whoever is asking, as the web server in front of this one tells it. Everybody in the same house has the same one, or at least the first half of it. */
function home(req: IncomingMessage): string {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',').pop()!.trim() || req.socket.remoteAddress || '', v4 = ip.match(/(\d+\.){3}\d+$/)?.[0]; if (v4 || !ip.includes(':')) return v4 || ip;
  const [a, b] = ip.split('::'), l = a.split(':'), r = b ? b.split(':') : []; return (b === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r]).slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}
const http = createServer((req, res) => {
  const path = (() => { try { return decodeURIComponent(new URL(req.url || '/', 'http://x').pathname); } catch { return '/'; } })();
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  if (path === '/api/estado') { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify({ now: Date.now(), unlock: UNLOCK, open: open(), teasers: TEASERS.filter(t => Date.now() >= Date.parse(t.at)), next: TEASERS.find(t => Date.now() < Date.parse(t.at))?.at })); return; }
  if (path.startsWith('/espera/')) { if (!sendFile(req, res, TEASER, path.slice(8), false)) { res.writeHead(404); res.end(); } return; }
  if (path === '/api/cerca' && open() && rooms) { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify({ waiting: rooms.near(home(req), new URL(req.url!, 'http://x').searchParams.get('mine') || '') })); return; }
  if (!open()) { // nothing of the game leaves the server before the hour
    if (path === '/' || path === '/index.html') { sendFile(req, res, TEASER, 'index.html', false); return; }
    res.writeHead(path.startsWith('/assets') ? 403 : 404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end('Not yet.'); return;
  }
  if (path === '/' || path === '/index.html') { if (!sendFile(req, res, GAME, 'index.html', false)) sendFile(req, res, TEASER, 'index.html', false); return; }
  if (!sendFile(req, res, GAME, path.slice(1), path.startsWith('/assets/'))) { res.writeHead(404); res.end(); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false /* a move is some 11 kB, and one thing less that a phone can get wrong */ });
http.on('upgrade', (req, sock, head) => {
  const path = (req.url || '').split('?')[0];
  if (path === '/ws-prueba') { wss.handleUpgrade(req, sock, head, ws => echo(ws)); return; }
  if (path === '/ws' && open() && rooms) { wss.handleUpgrade(req, sock, head, ws => rooms!.connect(ws, home(req))); return; }
  sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
});
/** Connection test: sends back whatever it gets, and tells both visitors if the other one is testing too. */
const testers = new Set<WebSocket>();
function echo(ws: WebSocket) {
  if (testers.size > 40) { ws.close(); return; }
  testers.add(ws); const tell = () => testers.forEach(w => w.send(JSON.stringify({ t: 'n', n: testers.size }))); tell(); let n = 0;
  const kill = setTimeout(() => ws.close(), 10 * 60e3);
  ws.on('message', d => { if (++n > 2000) return ws.close(); ws.send(JSON.stringify({ t: 'e', d: String(d).slice(0, 64) })); }); ws.on('close', () => { clearTimeout(kill); testers.delete(ws); tell(); }); ws.on('error', () => {});
}
// The game's own server code is only part of releases that include the game.
let rooms: { connect(ws: WebSocket, from?: string): void; near(from: string, mine?: string): boolean; flush(): void } | null = null;
declare const __GAME__: boolean;
if (__GAME__) { const m = await import('./rooms'); rooms = new m.Rooms(DATA); }
http.listen(PORT, HOST, () => console.log(`Eclipsia at http://${HOST}:${PORT} · opens ${new Date(UNLOCK).toISOString()} · ${open() ? 'open' : 'locked'}${rooms ? '' : ' · countdown only'}`));
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { rooms?.flush(); wss.clients.forEach(c => c.close(1012, 'restart')); http.close(); setTimeout(() => process.exit(0), 300); });
process.on('uncaughtException', e => console.error('uncaught', e)); process.on('unhandledRejection', e => console.error('unhandled', e));
