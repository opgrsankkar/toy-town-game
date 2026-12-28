// Measures how clearly every piece of text on the tablet or phone stands out from what is really behind it.
// node tools/contrast.mjs <page: / or /play> <width>x<height> <CODE,CODE>    after tools/scenes.mjs <data> <out> none
import { chromium } from 'playwright-core';
const [path, size, codes, least = '4.5'] = process.argv.slice(2), base = process.env.BASE ?? 'http://127.0.0.1:5188', [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
for (const code of codes.split(',')) {
  const c = await b.newContext({ viewport: { width, height }, isMobile: path !== '/', hasTouch: path !== '/' });
  await c.request.post(base + '/door', { data: process.env.KEY ?? 'only-for-testing', headers: { 'content-type': 'text/plain' } });
  await c.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem('tuppenny.' + k, JSON.stringify(v)); }, path === '/' ? { board: code } : { seat: { code, token: 'seat-token-for-testing-0' } });
  const p = await c.newPage();
  await p.goto(base + path);
  await p.waitForSelector('body[data-ready]', { timeout: 60000 });
  await p.waitForTimeout(code.startsWith('E') ? 8000 : 1500);
  // Take the ink away and look at the cloth underneath.
  const texts = await p.evaluate(() => {
    const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode, e = t.parentElement;
      if (!t.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || ['SCRIPT', 'STYLE'].includes(e.tagName)) continue;
      const r = document.createRange(); r.selectNodeContents(t);
      const q = r.getBoundingClientRect(), s = getComputedStyle(e);
      let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
      if (q.width > 2 && q.x >= 0 && q.y >= 0 && q.right <= innerWidth && q.bottom <= innerHeight) out.push({ text: t.data.trim().slice(0, 30), x: q.x, y: q.y, w: q.width, h: q.height, color: s.color, px: parseFloat(s.fontSize), o, cls: e.className || e.parentElement.className });
    }
    const st = document.createElement('style'); st.textContent = '*{color:transparent!important;text-shadow:none!important;-webkit-text-stroke:0!important}*,*::before{animation-play-state:paused!important;transition:none!important}'; document.head.append(st);
    return out;
  });
  const png = (await p.screenshot()).toString('base64');
  const rows = await p.evaluate(async ([png, texts]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
    const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0);
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return texts.map((t) => {
      const d = c.getImageData(t.x, t.y, Math.max(1, t.w), Math.max(1, t.h)).data, bg = [0, 0, 0], n = d.length / 4;
      for (let k = 0; k < d.length; k += 4) for (let j = 0; j < 3; j++) bg[j] += d[k + j] / n;
      const ink = t.color.match(/[\d.]+/g).map(Number).slice(0, 3).map((v, j) => v * t.o + bg[j] * (1 - t.o)), a = lum(ink), z = lum(bg);
      return { ...t, ratio: (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05) };
    });
  }, [png, texts]);
  console.log(code, rows.length, 'texts');
  for (const r of rows.sort((a, b) => a.ratio - b.ratio)) if (r.ratio < Number(least) || (process.env.SMALL && r.px < Number(process.env.SMALL))) console.log('  ', r.ratio.toFixed(1), `${r.px.toFixed(0)}px`, JSON.stringify(r.text), r.cls);
  await c.close();
}
await b.close();
