import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { parse } from '../shared/wire.ts';
import { GATE } from './gate.ts';
import { Town, type Peer } from './rooms.ts';

export interface Options {
  /** The passphrase, or null for a town anyone may walk into. */
  key: string | null;
  dataDir: string | null;
  dist: string;
  /** Extra origins that may open a socket, besides the address the page came from. */
  secure: boolean;
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream' };
const COOKIE = 'tuppenny';
const LIMITS = { bytes: 1024, perSecond: 12, burst: 30, sockets: 400, socketsPerHost: 80, tries: 10, triesAll: 60 };

const same = (a: string, b: string) => {
  const x = createHmac('sha256', 'cmp').update(a).digest(), y = createHmac('sha256', 'cmp').update(b).digest();
  return timingSafeEqual(x, y);
};
/** Only the proxy can reach this server, so the last address it adds is the real one. */
const host = (q: IncomingMessage) => String(q.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || q.socket.remoteAddress || '?';

export function serve(o: Options) {
  if (o.key !== null && o.key.length < 8) throw new Error('TOWN_KEY must be at least 8 characters');
  const town = new Town(o.dataDir), dist = resolve(o.dist);
  // The pages name their scripts by content, so this changes whenever the game does.
  const made = createHash('sha256');
  for (const f of ['index.html', 'phone.html']) if (existsSync(join(dist, f))) made.update(readFileSync(join(dist, f)));
  const version = made.digest('hex').slice(0, 12);
  const secret = o.key ?? randomBytes(24).toString('base64url');
  // The cookie is made from the passphrase but can't be turned back into it.
  const pass = createHmac('sha256', secret).update('tuppenny-town door v1').digest('base64url');
  // The link in the tablet's QR code opens the door too, without giving the passphrase away.
  const invite = o.key === null ? '' : createHmac('sha256', secret).update('tuppenny-town invite v1').digest('base64url').slice(0, 24);
  const allowed = (q: IncomingMessage) => {
    if (o.key === null) return true;
    const c = (q.headers.cookie ?? '').split(/;\s*/).find((x) => x.startsWith(COOKIE + '='));
    if (c && same(c.slice(COOKIE.length + 1), pass)) return true;
    const a = q.headers.authorization ?? '';
    return a.startsWith('Bearer ') && same(a.slice(7), secret);
  };
  const HEAD = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  };

  // Guessing the passphrase is slowed down for each address, and for everyone together.
  let tries = new Map<string, number>(), all = 0;
  const minute = setInterval(() => ((tries = new Map()), (all = 0)), 60e3);

  const door = (q: IncomingMessage, r: ServerResponse) => {
    if (o.key === null) return void r.writeHead(204, HEAD).end();
    const who = host(q);
    // When strangers are guessing from many addresses, somebody who hasn't got it wrong yet still gets a try.
    const full = () => { const had = tries.get(who) ?? 0; return had >= LIMITS.tries || (all >= LIMITS.triesAll && had > 0); };
    const wait = () => void r.writeHead(429, { ...HEAD, 'Retry-After': '60' }).end();
    if (full()) return wait();
    let body = '';
    q.setEncoding('utf8');
    q.on('data', (d: string) => {
      body += d;
      if (body.length > 400) q.destroy();
    });
    q.on('error', () => {});
    q.on('end', () => {
      // Asked again here, or many guesses sent at the same moment would all slip past.
      if (full()) return wait();
      const said = body.trim();
      if (!same(said, secret) && !same(said, invite)) {
        tries.set(who, (tries.get(who) ?? 0) + 1);
        all++;
        return void r.writeHead(403, HEAD).end();
      }
      r.writeHead(204, { ...HEAD, 'Set-Cookie': `${COOKIE}=${pass}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${o.secure ? '; Secure' : ''}` }).end();
    });
  };

  const server = createServer((q, r) => {
    try {
      const path = (q.url ?? '/').split('?')[0];
      if (q.method === 'POST' && path === '/door') return door(q, r);
      if (q.method !== 'GET' && q.method !== 'HEAD') return void r.writeHead(405, HEAD).end();
      if (!allowed(q)) {
        // The same small page for every address: it asks for the passphrase and gives nothing away.
        return void r.writeHead(401, { ...HEAD, 'Content-Security-Policy': GATE.csp, 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' }).end(GATE.html);
      }
      if (path === '/healthz') return void r.writeHead(200, { ...HEAD, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('ok');
      if (path === '/invite') return void r.writeHead(200, { ...HEAD, 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(invite);
      const file = path === '/' ? 'index.html' : path === '/play' ? 'phone.html' : path.slice(1);
      let full: string;
      try {
        full = resolve(dist, normalize(decodeURIComponent(file)));
      } catch {
        return void r.writeHead(400, HEAD).end();
      }
      if (!full.startsWith(dist + '/') || full.includes('\0') || !existsSync(full) || !statSync(full).isFile()) return void r.writeHead(404, HEAD).end();
      const ext = extname(full);
      r.writeHead(200, { ...HEAD, 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Content-Length': statSync(full).size, 'Cache-Control': path.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache' });
      if (q.method === 'HEAD') return void r.end();
      createReadStream(full).on('error', () => r.destroy()).pipe(r);
    } catch {
      if (!r.headersSent) r.writeHead(500, HEAD);
      r.end();
    }
  });
  server.headersTimeout = 10e3;
  server.requestTimeout = 15e3;

  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.bytes, perMessageDeflate: false });
  const perHost = new Map<string, number>();
  server.on('upgrade', (q, sock, head) => {
    sock.on('error', () => sock.destroy());
    const refuse = (n: number, s: string) => sock.end(`HTTP/1.1 ${n} ${s}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    const who = host(q);
    let origin = '';
    try {
      origin = q.headers.origin ? new URL(q.headers.origin).host : '';
    } catch {
      return refuse(403, 'Forbidden');
    }
    if ((q.url ?? '').split('?')[0] !== '/ws') return refuse(404, 'Not Found');
    if (!allowed(q)) return refuse(401, 'Unauthorized');
    if (q.headers.origin && origin !== q.headers.host) return refuse(403, 'Forbidden');
    if (wss.clients.size >= LIMITS.sockets || (perHost.get(who) ?? 0) >= LIMITS.socketsPerHost) return refuse(503, 'Busy');
    wss.handleUpgrade(q, sock, head, (ws) => welcome(ws, who));
  });

  const alive = new WeakSet<WebSocket>();
  function welcome(ws: WebSocket, who: string) {
    perHost.set(who, (perHost.get(who) ?? 0) + 1);
    alive.add(ws);
    let tokens = LIMITS.burst, last = Date.now(), strikes = 0;
    const peer: Peer = {
      room: null, seat: null, token: null, who,
      send: (m) => {
        // A phone that has stopped reading is cut off rather than filling memory.
        if (ws.readyState !== ws.OPEN) return;
        if (ws.bufferedAmount > 512 * 1024) return ws.terminate();
        ws.send(JSON.stringify(m));
      },
    };
    peer.send({ t: 'hi', v: version });
    // A malformed or oversized frame ends that connection, never the server.
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => alive.add(ws));
    ws.on('close', () => {
      const n = (perHost.get(who) ?? 1) - 1;
      if (n > 0) perHost.set(who, n);
      else perHost.delete(who);
      town.leave(peer);
    });
    ws.on('message', (data, binary) => {
      const now = Date.now();
      tokens = Math.min(LIMITS.burst, tokens + ((now - last) / 1000) * LIMITS.perSecond);
      last = now;
      if (tokens < 1) {
        if (++strikes > 60) ws.close(1008, 'too fast');
        return;
      }
      tokens--;
      const m = binary ? null : parse(data.toString());
      if (!m) {
        if (++strikes > 60) ws.close(1008, 'not understood');
        return;
      }
      try {
        town.hear(peer, m);
      } catch (e) {
        console.error('a message was refused:', (e as Error).name, (e as Error).stack?.split('\n')[1]?.trim());
      }
    });
  }
  const heart = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate();
      else {
        alive.delete(ws);
        ws.ping();
      }
    }
  }, 20e3);
  const beat = setInterval(() => town.beat(), 500);
  const stop = () => {
    clearInterval(minute);
    clearInterval(heart);
    clearInterval(beat);
    town.save();
    for (const ws of wss.clients) ws.terminate();
    server.closeAllConnections();
    return new Promise<void>((done) => server.close(() => done()));
  };
  return { server, town, stop };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const key = process.env.TOWN_KEY ?? (process.env.TOWN_KEY_FILE ? readFileSync(process.env.TOWN_KEY_FILE, 'utf8').trim() : '');
  // Leaving the passphrase out has to be said in so many words, never the result of a missing file.
  const free = process.env.TOWN_OPEN === 'yes' && !key;
  if (!key && !free) {
    console.error('Set TOWN_KEY to a passphrase, or TOWN_OPEN=yes to let anyone in.');
    process.exit(1);
  }
  const app = serve({ key: free ? null : key, dataDir: process.env.DATA_DIR ?? './data', dist: process.env.DIST ?? join(import.meta.dirname, '../../dist'), secure: process.env.INSECURE_COOKIE !== '1' });
  const port = Number(process.env.PORT ?? 3000);
  app.server.listen(port, () => console.log(`Tuppenny Town is open on port ${port}, with ${app.town.rooms.size} saved games.`));
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => void app.stop().then(() => process.exit(0)));
}
