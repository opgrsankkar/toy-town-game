// Photographs set moments: writes ready-made games into the test server's folder, then opens them.
// node tools/scenes.mjs <data folder> <out> <scene,scene…> [tablet sizes] [phone sizes]      (start tools/try.sh with DATA=<data folder>)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
const [data, out, want = 'all', tabs = '1280x800', phos = '390x844'] = process.argv.slice(2), base = 'http://127.0.0.1:5188', scale = Number(process.env.SCALE ?? 1.5);
const shops = [1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 22, 23], pieces = ['whale', 'fox', 'owl', 'toadstool', 'cactus', 'teapot', 'balloon', 'van'], names = ['Olive', 'Bram', 'Priya', 'Dot', 'Kofi', 'Grandpa Joe', 'Mei', 'Theo'];
function game(n, own, phase, at = [], extra = {}) {
  const lots = Object.fromEntries(shops.map((i, k) => [i, { owner: k < own ? [0, 2, 1, 3, 0, 1, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0][k] % n : null, level: 0 }]));
  return { players: Array.from({ length: n }, (_, id) => ({ id, name: names[id], piece: pieces[id], money: [34, 21, 47, 8, 40, 29, 15, 52][id], at: at[id] ?? [8, 13, 2, 17, 0, 0, 21, 5][id], out: false })), turn: 0, round: 9, rounds: 34, well: 6, lots, letters: [], phase, dice: [3, 5], ...extra };
}
const late = () => Date.now() + 60000;
const S = {
  HAAA: ['lobby4', game(4, 0, { k: 'lobby' })], HBBB: ['lobby8', game(8, 0, { k: 'lobby' })], HCCC: ['empty', game(1, 0, { k: 'lobby' })],
  RAAA: ['roll4', game(4, 9, { k: 'roll' })], RBBB: ['roll8', game(8, 16, { k: 'roll' })], RCCC: ['roll2', game(2, 3, { k: 'roll' })],
  BAAA: ['buy', game(4, 7, { k: 'buy', i: 14 }, [14])],
  AAAA: ['auction', game(4, 9, { k: 'auction', i: 22, bid: 11, by: 2, folded: [1], ends: late() }, [22])],
  DAAA: ['debt', game(4, 12, { k: 'debt', who: 0, owes: 16, to: 2 }, [23])],
  EAAA: ['over', game(5, 16, { k: 'over', rank: [2, 0, 4, 1, 3] })],
};
S.DAAA[1].players[0].money = 5;
mkdirSync(data, { recursive: true });
mkdirSync(out, { recursive: true });
for (const [code, [, g]] of Object.entries(S)) writeFileSync(`${data}/${code}.json`, JSON.stringify({ v: 1, code, game: g, tokens: Object.fromEntries(g.players.map((p) => ['seat-token-for-testing-' + p.id, p.id])), touched: Date.now() }));
execFileSync('tools/try.sh', { env: { ...process.env, DATA: data, NOBUILD: '1' } });
await new Promise((r) => setTimeout(r, 700));
const b = process.env.SAFARI ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] }), list = Object.entries(S).filter(([, [n]]) => want === 'all' || want.split(',').includes(n));
const size = (s) => { const [width, height] = s.split('x').map(Number); return { width, height }; };
const open = async (viewport, touch, store, url) => {
  const c = await b.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await c.request.post(base + '/door', { data: 'only-for-testing', headers: { 'content-type': 'text/plain' } });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem('tuppenny.' + k, JSON.stringify(v)); }, store);
  const p = await c.newPage();
  await p.route('**/invite', (r) => r.fulfill({ body: '' }));
  p.on('console', (m) => (m.type() === 'error' || process.env.LOG) && console.log(m.text()));
  p.on('pageerror', (e) => console.log(e.message, (e.stack ?? '').split('\n')[1]));
  await p.goto(base + url);
  await p.waitForSelector('body[data-ready]', { timeout: 60000 });
  return { c, p };
};
const phone = async (code, name, who, s) => { const { c, p } = await open(size(s), true, { seat: { code, token: 'seat-token-for-testing-' + who } }, '/play'); await p.waitForSelector('.act > *'); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/phone-${name}-${who}-${s}.png` }); await c.close(); };
const tablet = async (code, name, s) => { const { c, p } = await open(size(s), false, { board: code }, '/'); await p.waitForSelector('#lobby .code[aria-label], .tag', { state: 'visible' }); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/tablet-${name}-${s}.png` }); await c.close(); };
for (const [code, [name, g]] of list) {
  // The other phones are here too, so the board shows nobody missing.
  const socks = [];
  if (tabs !== '-') {
    const c = await b.newContext(); await c.request.post(base + '/door', { data: 'only-for-testing', headers: { 'content-type': 'text/plain' } });
    const p = await c.newPage(); await p.goto(base + '/healthz');
    await p.evaluate(([code, n]) => { for (let i = 0; i < n; i++) { const w = new WebSocket(`ws://${location.host}/ws`); w.onopen = () => w.send(JSON.stringify({ t: 'join', room: code, token: 'seat-token-for-testing-' + i })); (window.keep ??= []).push(w); } }, [code, g.players.length]);
    socks.push(c);
    for (const s of tabs.split(',')) await tablet(code, name, s);
  }
  if (phos !== '-') await Promise.all(phos.split(',').flatMap((s) => [phone(code, name, 0, s), ...(name === 'auction' || name === 'over' ? [phone(code, name, 2, s)] : name === 'roll4' ? [phone(code, name, 1, s)] : [])]));
  for (const c of socks) await c.close();
}
await b.close();
