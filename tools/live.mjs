// Opens the real address the way people do: a tablet, and a phone following its QR code. Takes the test player out again.
// node tools/live.mjs <address>      AT=<ip> goes to that machine whatever the name says.
import { chromium } from 'playwright-core';
const base = new URL(process.argv[2]).origin, at = process.env.AT;
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', ...(at ? [`--host-resolver-rules=MAP ${new URL(base).host} ${at}`] : [])] });
const watch = (p, n) => { p.on('console', (m) => m.type() === 'error' && console.log(n, m.text())); p.on('pageerror', (e) => console.log(n, e.message)); p.on('websocket', (w) => console.log(n, 'socket', w.url())); };
const t = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
watch(t, 'tablet');
await t.goto(base + '/');
await t.waitForSelector('#lobby .code[aria-label]', { timeout: 40000 });
const code = await t.locator('#lobby .code').getAttribute('aria-label');
console.log('tablet has a town');
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
watch(p, 'phone');
await p.goto(`${base}/play#r=${code}`);
await p.waitForSelector('.namebox', { timeout: 15000 });
await p.fill('.namebox', 'Test');
await p.locator('.act > .wide').click();
await p.waitForSelector('.hello');
console.log('phone is in');
await p.locator('.wide.quiet').click();
await p.waitForSelector('.namebox');
console.log('phone has left');
await b.close();
