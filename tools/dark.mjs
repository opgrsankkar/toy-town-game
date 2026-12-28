// Opens the board and a phone in a browser that forces dark mode on every page, to see that ours stays as it was painted.
// node tools/dark.mjs <out> <CODE>      after tools/scenes.mjs <data> <out> none
import { chromium } from 'playwright-core';
const [out, code] = process.argv.slice(2), base = 'http://127.0.0.1:5188';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--blink-settings=forceDarkModeEnabled=true'] });
await Promise.all([['/', { board: code }, { width: 1180, height: 820 }], ['/play', { seat: { code, token: 'seat-token-for-testing-0' } }, { width: 390, height: 664 }]].map(async ([path, store, viewport]) => {
  const c = await b.newContext({ viewport, colorScheme: 'dark' });
  await c.request.post(base + '/door', { data: 'only-for-testing', headers: { 'content-type': 'text/plain' } });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem('tuppenny.' + k, JSON.stringify(v)); }, store);
  const p = await c.newPage();
  await p.goto(base + path);
  await p.waitForSelector('body[data-ready], .act > *', { timeout: 40000 });
  await p.waitForTimeout(path === '/' ? 7500 : 2000);
  await p.screenshot({ path: `${out}/dark${path === '/' ? '-board' : '-phone'}.png` });
}));
await b.close();
