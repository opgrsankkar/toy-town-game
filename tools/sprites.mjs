// Photographs the models for the phones: node tools/sprites.mjs <dev server> [only-prefix]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [url, only] = process.argv.slice(2), dir = new URL('../src/sprites/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1500, height: 1500 } });
p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${url}/studio.html${only ? '?only=' + only : ''}`);
await p.waitForSelector('body[data-ready]', { timeout: 90000 });
const shots = await p.evaluate(() => window.shots);
for (const [n, d] of Object.entries(shots)) writeFileSync(`${dir}${n}.webp`, Buffer.from(d.split(',')[1], 'base64'));
if (process.argv[4]) await p.screenshot({ path: process.argv[4], fullPage: true });
console.log(Object.keys(shots).length, 'pictures');
await b.close();
