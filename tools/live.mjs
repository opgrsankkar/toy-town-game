// Opens the real address with the private link, the way a tablet would, and checks a phone can follow the QR code.
// node tools/live.mjs <file holding the tablet link>      Nothing secret is printed.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const link = readFileSync(process.argv[2], 'utf8').match(/https:\/\/\S+/)[0], base = new URL(link).origin, key = new URL(link).hash.slice(3);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', `--host-resolver-rules=MAP ${new URL(link).host} ${process.env.AT ?? '192.168.0.100'}`] });
const hide = (s) => String(s).replaceAll(key, '<key>');
const watch = (p, n) => { p.on('console', (m) => m.type() === 'error' && console.log(n, hide(m.text()))); p.on('pageerror', (e) => console.log(n, hide(e.message))); p.on('websocket', (w) => console.log(n, 'socket', hide(w.url()))); };
const t = await (await b.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
watch(t, 'tablet');
await t.goto(link);
await t.waitForSelector('body[data-ready]', { timeout: 60000 });
console.log('tablet in; key left in the address bar:', t.url().includes(key));
await t.waitForSelector('#door .big, #lobby .code', { state: 'visible' });
if (await t.locator('#door .big').isVisible()) await t.locator('#door .big').click();
await t.waitForSelector('#lobby .code[aria-label]');
const code = await t.locator('#lobby .code').getAttribute('aria-label'), invite = await t.evaluate(() => fetch('/invite').then((r) => r.text()));
console.log('town open; invite differs from the key:', invite !== key && !key.includes(invite));
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
watch(p, 'phone');
await p.goto(`${base}/play#r=${code}&k=${invite}`);
await p.waitForSelector('.namebox', { timeout: 15000 });
await p.fill('.namebox', 'Test');
await p.locator('.act > .wide').click();
await p.waitForSelector('.hello');
console.log('phone in the town, address shows invite:', p.url().includes(invite));
await b.close();
