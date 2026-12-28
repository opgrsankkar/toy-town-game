// Photographs set moments: writes ready-made games into the test server's folder, then opens them.
// node tools/scenes.mjs <data folder> <out> <scene,scene…> [tablet sizes] [phone sizes]      (start tools/try.sh with DATA=<data folder>)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { worth } from '../src/shared/game.ts';
import { SHOPS, SPACES } from '../src/shared/town.ts';
const [data, out, want = 'all', tabs = '1280x800', phos = '390x844'] = process.argv.slice(2), base = 'http://127.0.0.1:5188', scale = Number(process.env.SCALE ?? 1.5);
const shops = [1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 22, 23], pieces = ['whale', 'fox', 'owl', 'toadstool', 'cactus', 'teapot', 'balloon', 'van'], names = ['Olive', 'Bram', 'Priya', 'Dot', 'Kofi', 'Grandpa Joe', 'Mei', 'Theo'];
function game(n, own, phase, at = [], extra = {}) {
  const lots = Object.fromEntries(shops.map((i, k) => [i, { owner: k < own ? [0, 2, 1, 3, 0, 1, 2, 0, 3, 1, 2, 0, 1, 3, 2, 0][k] % n : null, level: 0 }]));
  return { players: Array.from({ length: n }, (_, id) => ({ id, name: names[id], piece: pieces[id], money: [34, 21, 47, 8, 40, 29, 15, 52][id], at: at[id] ?? [8, 13, 2, 17, 0, 0, 21, 5][id], out: false, tickets: id % 3 === 0 ? 1 : 0, did: { steps: 200 - id * 9, took: [40, 61, 30, 12, 20, 8, 9, 70][id], paid: 30 + id * 5, built: id % 4, letters: 3 + (id % 3), swaps: id === 5 ? 4 : 1, won: id === 6 ? 5 : 1, wished: id === 3 ? 9 : 0 } })), turn: 0, round: 9, rounds: 34, well: 6, lots, letters: [], offers: 0, phase, dice: [3, 5], ...extra };
}
/** Finishes a few districts and improves them, and gives everybody something to be proud of. */
function whole(g) {
  const set = (o, ...l) => l.forEach(([i, level]) => (g.lots[i] = { owner: o, level }));
  if (g.phase.k === 'roll') { set(0, [1, 1], [2, 2], [22, 3], [23, 1]); set(1, [8, 1], [9, 2], [10, 3]); set(2, [12, 1], [13, 2], [14, 3]); set(3, [4, 0], [5, 0], [6, 0], [16, 2], [17, 1], [18, 3]); }
  else if (g.players.length === 3) { set(1, [2, 0], [9, 0], [12, 0]); set(2, [4, 0], [5, 0], [1, 0], [8, 0], [10, 0]); }
  else { set(0, [1, 0], [9, 0], [10, 0]); set(1, [8, 0], [2, 0]); }
  return g;
}
// The moments below were written for the first, smaller town: numbers there become places here.
const FIRST = ['gate', 'buns', 'jam', 'post1', 'hats', 'socks', 'yarn', 'wind', 'boats', 'ducks', 'fish', 'post2', 'apples', 'honey', 'seeds', 'toll', 'clocks', 'kites', 'toys', 'post3', 'well', 'rest', 'stars', 'inn'];
const to = (i) => SPACES.findIndex((s) => s.id === FIRST[i]);
function moved(g) {
  const ph = g.phase, many = g.players.length > 4;
  if (ph.i !== undefined) ph.i = to(ph.i);
  if (ph.k === 'trade') for (const b of [ph.give, ph.want]) b.shops = b.shops.map(to);
  const fresh = Object.fromEntries(SHOPS.map(({ i }, k) => [i, { owner: ph.k !== 'lobby' && many ? k % g.players.length : null, level: 0 }]));
  g.lots = { ...fresh, ...Object.fromEntries(Object.entries(g.lots).map(([i, l]) => [to(i), l])) };
  for (const p of g.players) p.at = to(p.at);
}
const late = () => Date.now() + 60000;
const S = {
  HAAA: ['lobby4', game(4, 0, { k: 'lobby' })], HBBB: ['lobby8', game(8, 0, { k: 'lobby' })], HCCC: ['empty', game(1, 0, { k: 'lobby' })],
  RAAA: ['roll4', game(4, 9, { k: 'roll' })], RBBB: ['roll8', game(8, 16, { k: 'roll' })], RCCC: ['roll2', game(2, 3, { k: 'roll' })],
  BAAA: ['buy', game(4, 7, { k: 'buy', i: 14 }, [14])],
  AAAA: ['auction', game(4, 9, { k: 'auction', i: 22, bid: 11, by: 2, folded: [1], ends: late() }, [22])],
  DAAA: ['debt', game(4, 12, { k: 'debt', who: 0, owes: 16, to: 2 }, [23])],
  TAAA: ['trade', whole(game(4, 12, { k: 'trade', from: 0, to: 1, give: { shops: [1], money: 5 }, want: { shops: [8], money: 0 }, ends: late() }))],
  TBBB: ['bigtrade', whole(game(3, 14, { k: 'trade', from: 1, to: 2, give: { shops: [2, 9, 12], money: 0 }, want: { shops: [4, 5], money: 12 }, ends: late() }))],
  WAAA: ['built', whole(game(4, 16, { k: 'roll' }))],
  NAAA: ['nearly', { ...whole(game(4, 13, { k: 'roll' })), round: 9, rounds: 10 }],
  EBBB: ['over8', game(8, 16, { k: 'over', rank: [7, 2, 0, 4, 1, 5, 6, 3] })],
  EAAA: ['over', game(5, 16, { k: 'over', rank: [2, 0, 4, 1, 3] })],
};
for (const [, g] of Object.values(S)) moved(g);
S.DAAA[1].players[0].money = 5;
for (const [, g] of Object.values(S)) if (g.phase.k === 'over') g.phase.rank = g.players.map((p) => p.id).sort((a, b) => worth(g, b) - worth(g, a));
mkdirSync(data, { recursive: true });
mkdirSync(out, { recursive: true });
if (!process.env.SHARE) for (const [code, [, g]] of Object.entries(S)) writeFileSync(`${data}/${code}.json`, JSON.stringify({ v: 1, code, game: g, tokens: Object.fromEntries(g.players.map((p) => ['seat-token-for-testing-' + p.id, p.id])), touched: Date.now() }));
// SHARE=1 uses the server and games another run has just set up, so several can go at once.
if (!process.env.SHARE) execFileSync('tools/try.sh', { env: { ...process.env, DATA: data, NOBUILD: '1' } });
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
const phone = async (code, name, who, s) => { const { c, p } = await open(size(s), true, { seat: { code, token: 'seat-token-for-testing-' + who } }, '/play'); await p.waitForSelector('.act > *'); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/phone-${name}-${who}-${s}.png` });
  if (name === 'roll4' && who === 0) {
    await p.locator('.aside').last().click(); await p.waitForTimeout(500); await p.locator('.few .pick').first().click(); await p.waitForTimeout(700);
    for (const n of [0, 2]) await p.locator('.tile').nth(n).click();
    await p.locator('.step').nth(1).click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/phone-swapping-${s}.png` });
  }
  if (name === 'built' && who === 0) {
    const tap = async (sel, as) => { await p.locator(sel).first().click(); await p.waitForTimeout(700); if (as) await p.screenshot({ path: `${out}/phone-${as}-${s}.png` }); };
    await tap('.aside >> nth=0', 'improve'); await tap('.quiet'); await tap('.aside >> nth=1', 'who'); if (await p.locator('.pieces .pick').count()) await tap('.pieces .pick >> nth=0', 'swap');
    if (await p.locator('.tile').count()) await tap('.tile >> nth=0', 'swap-on');
    await tap('.self', 'me');
  } await c.close(); };
const tablet = async (code, name, s) => { const { c, p } = await open(size(s), false, { board: code }, '/'); await p.waitForSelector('#lobby .code[aria-label], .tag', { state: 'visible' }); await p.waitForTimeout(name.startsWith('over') ? 9000 : 1500); await p.screenshot({ path: `${out}/tablet-${name}-${s}.png` }); await c.close(); };
if (want === 'none') { await b.close(); process.exit(0); }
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
  if (phos !== '-') await Promise.all(phos.split(',').flatMap((s) => [phone(code, name, 0, s), ...(['auction', 'over', 'trade', 'bigtrade'].includes(name) ? [phone(code, name, name === 'trade' ? 1 : 2, s)] : name === 'roll4' ? [phone(code, name, 1, s)] : [])]));
  for (const c of socks) await c.close();
}
await b.close();
