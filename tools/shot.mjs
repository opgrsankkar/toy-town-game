// Screenshots with the real GPU: node tools/shot.mjs <url> <out.png> [width] [height] [scale] [wait ms]
import { chromium } from 'playwright-core';
const [url, out, w = 1280, h = 800, s = 1, wait = 300] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +s });
p.on('console', (m) => console.log(m.type(), m.text().slice(0, 300)));
p.on('pageerror', (e) => console.log('PAGEERROR', e.stack?.slice(0, 600)));
await p.goto(url);
await p.waitForSelector('body[data-ready]', { timeout: 40000 }).catch(() => console.log('not ready'));
await p.waitForTimeout(+wait);
await p.screenshot({ path: out });
await b.close();
