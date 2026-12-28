import { Rng } from '../shared/rng.ts';
import { N, packed, type Cloth } from './textures.ts';

/** How far every pixel is inside the ink, in pixels (two-pass chamfer distance). */
function inside(a: Uint8ClampedArray, w: number, h: number) {
  const d = new Float32Array(w * h), D = Math.SQRT2;
  for (let i = 0; i < w * h; i++) d[i] = a[i * 4 + 3] > 127 ? 1e6 : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D);
  // Soften the ridges a little.
  const o = new Float32Array(d);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i]) o[i] = (d[i] * 4 + d[i - 1] + d[i + 1] + d[i - w] + d[i + w]) / 8; }
  return o;
}

/** Follows the line where the distance is `lv`, as closed loops of points. */
function contours(d: Float32Array, w: number, h: number, lv: number) {
  const next = new Map<number, [number, number, number]>(), key = (x: number, y: number, e: number) => (y * w + x) * 2 + e;
  const mid = (a: number, b: number) => (lv - a) / (b - a || 1);
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const v = [d[y * w + x], d[y * w + x + 1], d[(y + 1) * w + x + 1], d[(y + 1) * w + x]], c = v.reduce((n, q, i) => n | (q > lv ? 1 << i : 0), 0);
    if (!c || c === 15) continue;
    // Edge points: top, right, bottom, left.
    const P: [number, number, number][] = [[key(x, y, 0), x + mid(v[0], v[1]), y], [key(x + 1, y, 1), x + 1, y + mid(v[1], v[2])], [key(x, y + 1, 0), x + mid(v[3], v[2]), y + 1], [key(x, y, 1), x, y + mid(v[0], v[3])]];
    const T: Record<number, [number, number][]> = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 2], [1, 0]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 3], [2, 1]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] };
    for (const [a, b] of T[c]) next.set(P[a][0], [P[b][0], P[a][1], P[a][2]]);
  }
  const loops: [number, number][][] = [];
  while (next.size) {
    const first = next.keys().next().value as number, loop: [number, number][] = [];
    let k = first;
    for (;;) {
      const n = next.get(k);
      if (!n) break;
      next.delete(k);
      loop.push([n[1], n[2]]);
      k = n[0];
    }
    if (loop.length > 24) loops.push(loop);
  }
  return loops;
}

export interface Relief { cloth: Cloth; color: string; thread?: string; /** Width of the rounded edge. */ round?: number; /** Distance of the stitches from the edge; 0 for none. */ inset?: number; shadow?: number; paint?: boolean }
/** Turns a flat drawing into something cut out of cloth or painted wood and sewn down. */
export function relief(src: HTMLCanvasElement, o: Relief): HTMLCanvasElement {
  const w = src.width, h = src.height, data = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const d = inside(data, w, h), tex = packed(o.cloth), R = o.round ?? 9, k = 1.9, r = new Rng(w * 7 + h);
  const n = parseInt(o.color.slice(1), 16), col = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => Math.pow(c, 2.2));
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const c = out.getContext('2d')!, im = c.createImageData(w, h), L = [-0.38, -0.66, 0.65];
  const top = (i: number) => { const t = Math.min(1, d[i] / R); return Math.sqrt(1 - (1 - t) * (1 - t)); };
  const fringe = Array.from({ length: N }, () => r.next());
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, al = data[i * 4 + 3];
    if (!al) continue;
    const u = ((x * k) | 0) % N, v = ((y * k) | 0) % N, t = (v * N + u) * 4;
    let nx = (top(i - 1) - top(i + 1)) * R * 0.32, ny = (top(i - w) - top(i + w)) * R * 0.32;
    const tn = o.paint ? 0.3 : 0.9;
    nx += (tex[t] / 127.5 - 1) * tn;
    ny -= (tex[t + 1] / 127.5 - 1) * tn;
    const inv = 1 / Math.hypot(nx, ny, 1), dif = Math.max(0, (nx * L[0] + ny * L[1] + L[2]) * inv) / L[2];
    let tone = (tex[t + 2] / 255) * 1.5;
    if (o.paint) tone = 1 + (tone - 1) * 0.4;
    const spec = o.paint ? Math.pow(Math.max(0, (nx * -0.2 + ny * -0.36 + 0.91) * inv), 40) * 0.12 : 0;
    const e = o.cloth === 'felt' ? 1 - Math.min(1, d[i] / 3.5) : 0, li = 0.4 + 0.62 * dif;
    for (let q = 0; q < 3; q++) {
      const base = col[q] * tone, lin = base * li * [1.03, 1, 0.95][q] + spec + e * 0.05 * (0.4 + col[q]);
      im.data[i * 4 + q] = Math.pow(Math.min(1, lin), 1 / 2.2) * 255;
    }
    im.data[i * 4 + 3] = o.cloth === 'felt' && d[i] < 2 ? al * (0.45 + 0.55 * fringe[(x * 31 + y * 17) % N]) : al;
  }
  c.putImageData(im, 0, 0);
  if (o.thread && o.inset) for (const loop of contours(d, w, h, o.inset)) {
    const at = [0];
    for (let i = 1; i <= loop.length; i++) { const a = loop[i - 1], b = loop[i % loop.length]; at.push(at[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
    const all = at[loop.length], step = R * 1.75, m = Math.max(3, Math.round(all / step)), P = (s: number) => { let i = 0; const q = ((s % all) + all) % all; while (at[i + 1] < q) i++; return loop[i % loop.length]; };
    c.lineCap = 'round';
    for (let i = 0; i < m; i++) {
      const a = P((i / m) * all), b = P(((i + 0.56) / m) * all), W = R * 0.36;
      const line = (dx: number, dy: number, width: number, style: string) => { c.lineWidth = width; c.strokeStyle = style; c.beginPath(); c.moveTo(a[0] + dx, a[1] + dy); c.lineTo(b[0] + dx, b[1] + dy); c.stroke(); };
      line(0.8, 1.6, W * 1.5, 'rgb(40 15 15 / .38)');
      line(0, 0, W, o.thread);
      line(-W * 0.16, -W * 0.22, W * 0.34, 'rgb(255 255 255 / .5)');
    }
  }
  const S = o.shadow ?? 1;
  if (!S) return out;
  const both = document.createElement('canvas');
  both.width = w;
  both.height = h;
  const b = both.getContext('2d')!;
  b.filter = `drop-shadow(${R * 0.12}px ${R * 0.3 * S}px ${R * 0.14}px rgb(35 18 18 / .5)) drop-shadow(${R * 0.3}px ${R * 0.8 * S}px ${R * 0.8}px rgb(35 18 18 / .34))`;
  b.drawImage(out, 0, 0);
  return both;
}
