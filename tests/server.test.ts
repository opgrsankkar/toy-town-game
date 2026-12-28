import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';
import { serve } from '../src/server/index.ts';
import { cleanName, parse, type FromServer } from '../src/shared/wire.ts';

const KEY = 'correct-horse-battery';
async function open(dataDir: string | null = null, key: string | null = KEY) {
  const dist = mkdtempSync(join(tmpdir(), 'tt-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'index.html'), 'BOARD');
  writeFileSync(join(dist, 'phone.html'), 'PHONE');
  writeFileSync(join(dist, 'assets/a.js'), '1');
  const app = serve({ key, dataDir, dist, secure: false });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const port = (app.server.address() as AddressInfo).port, url = `http://127.0.0.1:${port}`;
  const d = await fetch(url + '/door', { method: 'POST', body: KEY });
  const cookie = (d.headers.get('set-cookie') ?? '').split(';')[0];
  return { app, port, url, cookie };
}
type State = Extract<FromServer, { t: 'state' }>;
async function client(port: number, cookie: string, from = '192.0.2.5') {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { cookie, 'x-forwarded-for': from } }), got: FromServer[] = [];
  ws.on('message', (d) => got.push(JSON.parse(d.toString())));
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  ws.on('error', () => {});
  return {
    ws, got,
    say: (m: unknown) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    async until<T extends FromServer['t']>(t: T, ok: (m: Extract<FromServer, { t: T }>) => boolean = () => true) {
      for (let i = 0; i < 300; i++) {
        const m = got.findLast((x) => x.t === t && ok(x as never));
        if (m) return m as Extract<FromServer, { t: T }>;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`never got ${t}`);
    },
  };
}

test('nothing is served without the passphrase', async () => {
  const { app, url, cookie, port } = await open();
  for (const p of ['/', '/play', '/assets/a.js', '/healthz', '/invite', '/nope', '/ws']) {
    const r = await fetch(url + p), body = await r.text();
    assert.equal(r.status, 401, p);
    assert.ok(!/BOARD|PHONE/.test(body) && !body.includes(KEY));
  }
  assert.equal((await fetch(url + '/door', { method: 'POST', body: 'wrong' })).status, 403);
  assert.equal(await (await fetch(url + '/', { headers: { cookie } })).text(), 'BOARD');
  assert.equal(await (await fetch(url + '/play', { headers: { cookie } })).text(), 'PHONE');
  assert.equal((await fetch(url + '/healthz', { headers: { authorization: 'Bearer ' + KEY } })).status, 200);
  assert.ok(!cookie.includes(KEY), 'the cookie must not hold the passphrase');
  // The word in the QR code lets a phone in, but isn't the passphrase.
  const invite = await (await fetch(url + '/invite', { headers: { cookie } })).text();
  assert.ok(invite.length >= 20 && !invite.includes(KEY));
  assert.equal((await fetch(url + '/door', { method: 'POST', body: invite })).status, 204);
  for (const headers of [{}, { cookie: 'tuppenny=guess' }, { cookie, origin: 'https://elsewhere.example' }]) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    await new Promise<void>((r, j) => { ws.on('open', () => j(new Error('let in'))); ws.on('error', () => r()); });
  }
  await app.stop();
});
test('guessing is slowed down', async () => {
  const { app, url } = await open();
  const got: number[] = [];
  for (let i = 0; i < 12; i++) got.push((await fetch(url + '/door', { method: 'POST', body: 'no' + i })).status);
  assert.deepEqual(got.slice(-2), [429, 429]);
  assert.equal((await fetch(url + '/door', { method: 'POST', body: KEY })).status, 429);
  await app.stop();
});
test('strangers guessing cannot lock the players out, or slip past by guessing all at once', async () => {
  const { app, url } = await open();
  const say = (body: string, from: string) => fetch(url + '/door', { method: 'POST', body, headers: { 'x-forwarded-for': from } }).then((r) => r.status);
  const burst = await Promise.all(Array.from({ length: 40 }, (_, i) => say('no' + i, '203.0.113.1')));
  assert.equal(burst.filter((s) => s === 403).length, 10);
  await Promise.all(Array.from({ length: 80 }, (_, i) => say('no', '198.51.100.' + i)));
  assert.equal(await say('no', '198.51.100.1'), 429, 'a second wrong guess has to wait');
  assert.equal(await say(KEY, '192.0.2.7'), 204, 'a player still gets in');
  await app.stop();
});
test('files outside the site stay out of reach', async () => {
  const { app, port, cookie } = await open();
  for (const p of ['/../package.json', '/..%2f..%2fetc/passwd', '/%00', '/assets/%2e%2e/%2e%2e/x', '/%E0%A4%A']) {
    const got = await new Promise<string>((r) => {
      const s = connect(port, '127.0.0.1', () => s.write(`GET ${p} HTTP/1.1\r\nHost: x\r\nCookie: ${cookie}\r\nConnection: close\r\n\r\n`));
      let b = '';
      s.on('data', (d) => (b += d));
      s.on('close', () => r(b));
    });
    assert.match(got, /^HTTP\/1\.1 40[04]/, p);
  }
  await app.stop();
});
test('rubbish cannot stop the server', async () => {
  const { app, port, cookie } = await open();
  const c = await client(port, cookie);
  for (const m of ['', '{', 'null', '[]', '7', '{"t":"nope"}', '{"t":"join"}', '{"t":"join","room":{"a":1}}', '{"t":"bid","n":"5"}', '{"t":"bid","n":1e99}', '{"t":"sell","i":-1}', '{"t":"__proto__"}', '{"__proto__":{"t":"open"}}', '{"t":"seat","name":["x"]}', '{"t":"roll"}', '{"t":"start","len":"constructor"}']) c.say(m);
  c.ws.send(Buffer.from([1, 2, 3]));
  c.say({ t: 'ping' });
  await c.until('pong');
  // Too big, and a broken frame: only that connection goes.
  const big = await client(port, cookie);
  const closed = new Promise((r) => big.ws.on('close', r));
  big.say('x'.repeat(5000));
  await closed;
  const raw = connect(port, '127.0.0.1', () => raw.write(`GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nCookie: ${cookie}\r\n\r\n`));
  raw.on('error', () => {});
  await new Promise((r) => raw.once('data', r));
  raw.write(Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff]));
  await new Promise((r) => raw.on('close', r));
  c.got.length = 0;
  c.say({ t: 'ping' });
  await c.until('pong');
  // Too fast: ignored, then shown out.
  const fast = await client(port, cookie), out = new Promise<number>((r) => fast.ws.on('close', r));
  for (let i = 0; i < 200; i++) fast.say({ t: 'ping' });
  assert.equal(await out, 1008);
  assert.ok(fast.got.length < 60);
  await app.stop();
});
test('a phone and a tablet get back in, even after the server restarts', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tt-data-'));
  let s = await open(dir);
  const tab = await client(s.port, s.cookie);
  const me = 'the-secret-number-of-this-tablet';
  tab.say({ t: 'open', me });
  const code = (await tab.until('state')).code;
  const phones = [];
  for (const name of ['Asha', 'Ravi']) {
    const p = await client(s.port, s.cookie);
    p.say({ t: 'join', room: code });
    await p.until('state');
    p.say({ t: 'seat', name });
    phones.push({ p, token: (await p.until('seat')).token });
  }
  tab.say({ t: 'start', len: 'normal' });
  await tab.until('state', (m) => m.game.phase.k === 'roll');
  phones[0].p.say({ t: 'roll' });
  const before = await tab.until('state', (m) => m.events.some((e) => e.t === 'roll'));
  // Nobody is told anybody else's token.
  assert.ok(!JSON.stringify(tab.got).includes(phones[0].token) && !JSON.stringify(phones[1].p.got).includes(phones[0].token));
  // A stranger can't act for a player.
  const spy = await client(s.port, s.cookie);
  spy.say({ t: 'join', room: code, token: 'A'.repeat(32) });
  assert.equal((await spy.until('state')).you, null);
  await s.app.stop();
  assert.equal(readdirSync(dir).length, 1);
  assert.ok(!readFileSync(join(dir, `${code}.json`), 'utf8').includes(KEY));
  s = await open(dir);
  const again = await client(s.port, s.cookie);
  again.say({ t: 'join', room: code, token: phones[0].token });
  const st: State = await again.until('state');
  assert.equal(st.you, 0);
  assert.deepEqual(st.game.players, before.game.players);
  const t2 = await client(s.port, s.cookie);
  t2.say({ t: 'rooms', me });
  assert.deepEqual((await t2.until('rooms')).rooms, [{ code, names: ['Asha', 'Ravi'], playing: true }]);
  t2.say({ t: 'board', room: code });
  assert.equal((await t2.until('state')).code, code);
  await s.app.stop();
});
test('one address can only keep a few towns, and never pushes out anybody else', async () => {
  const { app, port, cookie } = await open(null, null);
  const other = await client(port, cookie, '192.0.2.9');
  other.say({ t: 'open' });
  const theirs = (await other.until('state')).code, all = [];
  for (let i = 0; i < 8; i++) {
    const c = await client(port, cookie);
    c.say({ t: 'open' });
    await c.until('state');
    all.push(c);
  }
  const c = await client(port, cookie);
  c.say({ t: 'open' });
  assert.match((await c.until('no')).why, /too many/);
  all[0].ws.close();
  await new Promise((r) => setTimeout(r, 60));
  c.say({ t: 'open' });
  await c.until('state');
  assert.equal(app.town.rooms.size, 9);
  assert.ok(app.town.rooms.has(theirs));
  await app.stop();
});
test('without a passphrase anyone gets in, but strangers cannot find a town or its players', async () => {
  const { app, port, url } = await open(null, null);
  assert.equal(await (await fetch(url + '/')).text(), 'BOARD');
  assert.equal(await (await fetch(url + '/invite')).text(), '');
  const home = await client(port, '', '192.0.2.1'), phone = await client(port, '', '192.0.2.2'), stranger = await client(port, '', '192.0.2.3');
  const me = 'the-secret-number-of-this-tablet';
  home.say({ t: 'open', me });
  const { code } = await home.until('state');
  phone.say({ t: 'join', room: code });
  await phone.until('state');
  phone.say({ t: 'seat', name: 'Olive' });
  await home.until('state', (m) => m.game.players.length === 1);
  stranger.say({ t: 'rooms' });
  assert.deepEqual((await stranger.until('rooms')).rooms, []);
  // Even on the same address, as phones on mobile data can be.
  const near = await client(port, '', '192.0.2.1');
  near.say({ t: 'rooms' });
  assert.deepEqual((await near.until('rooms')).rooms, []);
  home.say({ t: 'rooms', me });
  assert.equal((await home.until('rooms')).rooms[0].code, code);
  // Going through the codes is stopped after twenty wrong ones, even if the next is right.
  for (let i = 0; i < 20; i++) stranger.say({ t: 'join', room: code === 'AAAA' ? 'BBBB' : 'AAAA' });
  await stranger.until('gone');
  await new Promise((r) => setTimeout(r, 1200));
  stranger.say({ t: 'join', room: code });
  assert.match((await stranger.until('no')).why, /wrong codes/);
  assert.ok(!stranger.got.some((m) => m.t === 'state'));
  await app.stop();
});
test('players on different networks share a town, and a phone keeps its seat when it changes network', async () => {
  const { app, port } = await open(null, null);
  const board = await client(port, '', '192.168.0.20');
  board.say({ t: 'open' });
  const { code } = await board.until('state'), from = ['192.168.0.21', '203.0.113.8', '198.51.100.44'], phones = [];
  for (const [i, ip] of from.entries()) {
    const p = await client(port, '', ip);
    p.say({ t: 'join', room: code });
    await p.until('state');
    p.say({ t: 'seat', name: 'Player ' + i });
    phones.push(p);
    await p.until('seat');
  }
  assert.equal((await board.until('state', (m) => m.online.length === 3)).game.players.length, 3);
  const { token } = await phones[0].until('seat');
  phones[0].ws.close();
  await board.until('state', (m) => m.online.length === 2);
  const again = await client(port, '', '203.0.113.200');
  again.say({ t: 'join', room: code, token });
  assert.equal((await again.until('state')).you, 0);
  await app.stop();
});
test('names are tidied', () => {
  assert.equal(cleanName('  Asha \u202e\n  Rao  '), 'Asha Rao');
  assert.equal(cleanName('x'.repeat(50)).length, 14);
  assert.equal(cleanName('\u200b\u0000'), '');
  assert.equal(cleanName('<b>Ravi</b>'), '<b>Ravi</b>');
  assert.equal(parse('{"t":"seat","name":"   "}'), null);
});
