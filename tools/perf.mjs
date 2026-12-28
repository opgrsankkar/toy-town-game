// How fast is it? node tools/perf.mjs <room> [size] [scale] [cpu slowdown] [quality]
import { chromium } from 'playwright-core';
const [room, s = '1280x800', scale = '1.5', slow = '1', q = ''] = process.argv.slice(2), [width, height] = s.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: +scale });
await c.request.post('http://127.0.0.1:5188/door', { data: 'only-for-testing' });
await c.addInitScript((r) => localStorage.setItem('tuppenny.board', JSON.stringify(r)), room);
const p = await c.newPage(), cdp = await c.newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: +slow });
p.on('console', (m) => console.log('>', m.text()));
const t = Date.now();
await p.goto('http://127.0.0.1:5188/' + (q ? '?q=' + q : ''));
await p.waitForSelector('body[data-ready]', { timeout: 60000 });
const ready = Date.now() - t;
await p.waitForSelector('.tag', { timeout: 8000 }); await p.waitForTimeout(1500);
const f = await p.evaluate(() => new Promise((r) => { const d = []; let l = performance.now(), n = l; const go = (x) => { d.push(x - l); l = x; x - n < 4000 ? requestAnimationFrame(go) : (d.sort((a, b) => a - b), r({ fps: (1000 * d.length) / (x - n), p95: d[(d.length * 0.95) | 0] })); }; requestAnimationFrame(go); }));
console.log(`${s}@${scale} cpu/${slow} ${q || 'auto'}: ready ${ready} ms, ${f.fps.toFixed(0)} fps, slowest 5% ${f.p95.toFixed(0)} ms, ${await p.evaluate(() => JSON.stringify(window.townInfo?.()))}`);
await b.close();
