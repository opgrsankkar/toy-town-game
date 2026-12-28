// Plays a real game with a tablet and several phones, and photographs it.
// node tools/play.mjs <out> [players=4] [tablet=1280x800] [phone=390x844] [seconds=60] [scale=2]
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
const [out, n = '4', tab = '1280x800', pho = '390x844', secs = '60', scale = '2'] = process.argv.slice(2);
const base = process.env.BASE ?? 'http://127.0.0.1:5188', key = process.env.KEY ?? 'only-for-testing';
mkdirSync(out, { recursive: true });
const size = (s) => { const [width, height] = s.split('x').map(Number); return { width, height }; };
const names = ['Olive', 'Bram', 'Priya', 'Dot', 'Kofi', 'Grandpa Joe', 'Mei', 'Theo'];
const b = process.env.SAFARI ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const errors = [];
// ROOM=<code> joins a game made by scenes.mjs instead of starting one.
const room = process.env.ROOM;
async function page(viewport, touch, keep = {}) {
  const c = await b.newContext({ viewport, deviceScaleFactor: Number(scale), hasTouch: touch, isMobile: touch });
  await c.request.post(base + '/door', { data: key, headers: { 'content-type': 'text/plain' } });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem('tuppenny.' + k, JSON.stringify(v)); }, keep);
  const p = await c.newPage();
  // Pictures must not carry a way in, so the QR code only holds the plain address.
  await p.route('**/invite', (r) => r.fulfill({ body: '' }));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(e.message + (e.stack ?? '').split('\n')[1]));
  return p;
}
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a), seen = new Set();
const snap = async (p, name, max = 1) => { for (let i = 1; i <= max; i++) { const k = max > 1 ? `${name}-${i}` : name; if (!seen.has(k)) { seen.add(k); await p.screenshot({ path: `${out}/${k}.png` }).catch(() => {}); log(k); return; } } };
const tablet = await page(size(tab), false, room ? { board: room } : {});
await tablet.goto(base + '/');
await tablet.waitForSelector('body[data-ready]', { timeout: 60000 });
const phones = [];
if (room) {
  await Promise.all(Array.from({ length: Number(n) }, async (_, i) => { const p = await page(size(pho), true, { seat: { code: room, token: 'seat-token-for-testing-' + i } }); phones[i] = p; await p.goto(base + '/play'); await p.waitForSelector('.act > *'); }));
} else {
const fresh = tablet.locator('#door .big');
await tablet.waitForSelector('#door .big, #lobby .code', { state: 'visible' });
if (await fresh.isVisible()) await fresh.click();
await tablet.waitForSelector('#lobby .code[aria-label]');
const code = await tablet.locator('#lobby .code').getAttribute('aria-label');
log('town', code);
for (let i = 0; i < Number(n); i++) {
  const p = await page(size(pho), true);
  phones.push(p);
  await p.goto(`${base}/play${i ? '#r=' + code : ''}`);
  if (!i) { await p.waitForSelector('.codebox'); await p.locator('.codebox').pressSequentially(code.slice(0, 2)); await p.waitForTimeout(400); await snap(p, 'phone-code'); await p.locator('.codebox').pressSequentially(code.slice(2)); }
  await p.waitForSelector('.namebox');
  await p.fill('.namebox', names[i]);
  if (i === 2) { await p.waitForTimeout(500); await snap(p, 'phone-join'); }
  await p.locator('.act > .wide').click();
  await p.waitForSelector('.hello');
}
await phones[1].waitForTimeout(700);
await snap(phones[1], 'phone-ready');
await tablet.waitForTimeout(900);
await snap(tablet, 'tablet-lobby');
await tablet.locator('.go').click();
await tablet.waitForTimeout(2300);
await snap(tablet, 'tablet-start');
}
let rolls = 0, buys = 0;
const asked = {}, count = { build: 0, trade: 0 };
const end = Date.now() + Number(secs) * 1000;
const kind = (p) => p.evaluate(() => document.querySelector('.act')?.dataset.k ?? '').catch(() => '');
const board = async () => {
  while (Date.now() < end) {
    const s = await tablet.evaluate(() => (document.querySelector('#card > :not(.bye)')?.className ?? '') + (document.querySelector('.total') ? ' total' : '') + (document.querySelector('.float') ? ' float' : '')).catch(() => '');
    if (s.includes('auction')) await snap(tablet, 'tablet-auction', 2);
    else if (s.includes('trade')) await snap(tablet, 'tablet-trade', 2);
    else if (s.includes('pass')) await snap(tablet, 'tablet-pass', 3);
    else if (s.includes('offer')) await snap(tablet, 'tablet-offer', 2);
    else if (s.includes('post')) { await tablet.waitForTimeout(1300); await snap(tablet, 'tablet-letter'); }
    else if (s.includes('over')) { await tablet.waitForTimeout(6500); await snap(tablet, 'tablet-over'); }
    else if (s.includes('total')) await snap(tablet, 'tablet-dice', 2);
    else if (s.includes('float')) await snap(tablet, 'tablet-pay', 3);
    await tablet.waitForTimeout(150);
  }
};
const hand = async (p, i) => {
  while (Date.now() < end) {
    const k = await kind(p);
    if (k && !['watch', 'there'].includes(k)) { await p.waitForTimeout(k === 'auction' ? 100 : 450); if ((await kind(p)) === k) await snap(p, 'phone-' + k, k === 'slip' ? 4 : 1); }
    if (k === 'watch' && rolls > 5) await snap(p, 'phone-watch');
    const tap = (s) => p.locator(s).click({ timeout: 900 }).catch(() => {});
    if (k === 'roll') {
      const more = p.locator('.aside');
      if ((await more.count()) && asked[i] !== rolls && Math.random() < 0.6) { asked[i] = rolls; await more.nth(Math.floor(Math.random() * (await more.count()))).click({ timeout: 900 }).catch(() => {}); }
      else { rolls++; await tap('.roll'); }
    } else if (k === 'build') await p.locator('.better:not([disabled]), .quiet').first().click({ timeout: 900 }).catch(() => {}).then(() => count.build++);
    else if (k === 'who') await tap('.few .pick >> nth=0');
    else if (k === 'swap') {
      const t = p.locator('.tray').nth(1).locator('.tile'), u = p.locator('.tray').nth(0).locator('.tile');
      if (await u.count()) await u.first().click().catch(() => {});
      if (await t.count()) await t.first().click().catch(() => {});
      if ((await u.count()) + (await t.count())) await tap('.main'); else await tap('.other');
    } else if (k === 'trade') { count.trade++; await tap(count.trade % 3 ? '.main' : '.other'); }
    else if (k === 'buy') { buys++; await tap(buys % 4 === 2 ? '.other' : '.main'); }
    else if (k === 'auction') { if ((i + buys) % 3 === 0) await tap('.fold'); else { await p.waitForTimeout(500 + i * 350); await tap('.up' + [1, 2, 5][i % 3]); } }
    else if (k === 'debt') await tap('.sell');
    await p.waitForTimeout(250);
  }
};
await Promise.all([board(), ...phones.map(hand)]);
await snap(tablet, 'tablet-late');
for (const p of phones.slice(0, 2)) await snap(p, 'phone-late', 2);
console.log('rolls', rolls, count, 'errors', errors.length, [...new Set(errors)].slice(0, 6));
await b.close();
