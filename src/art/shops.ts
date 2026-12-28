import * as THREE from 'three';
import { DISTRICTS, SPACES } from '../shared/town.ts';
import { Kit, ball, block, cutout, fluff, oval, pom, shape, starShape, tube, turned, v3 } from './geo.ts';
import { Rng } from '../shared/rng.ts';
import { C } from './materials.ts';

type Topper = (k: Kit, y: number, z: number) => void;
interface Look {
  wall: string;
  trim: string;
  door: string;
  body?: 'box' | 'round';
  roof: 'gable' | 'hip' | 'dome' | 'thatch' | 'hull' | 'cone';
  roofColor?: string;
  awning?: [string, string];
  topper: Topper;
  /** Things standing outside. */
  yard?: (k: Kit) => void;
}
const HALF = Math.PI / 2;

/** Overlapping rows of felt shingles on a slope that faces +z. */
function shingles(k: Kit, w: number, len: number, color: string, alt: string, m: THREE.Matrix4) {
  const rows = Math.max(3, Math.round(len / 0.19)), n = Math.max(4, Math.round(w / 0.24)), sub = new Kit();
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0.5 : 0, count = n + (r % 2 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const sw = w / n, x = -w / 2 + (i + 0.5 - off) * sw, lo = Math.max(-w / 2, x - sw / 2), hi = Math.min(w / 2, x + sw / 2), c = (lo + hi) / 2, h = (hi - lo) / 2 - 0.008;
      if (h < 0.03) continue;
      const tone = (r * 3 + i * 7) % 5 === 0 ? alt : color;
      sub.add('felt', tone, cutout(shape([[-h, 0.16], [h, 0.16], [h, -0.06], [h * 0.55, -0.13], [-h * 0.55, -0.13], [-h, -0.06]], 0.05), 0.022, 0.012, 2), { at: [c, len / 2 - (r + 0.42) * (len / rows), 0.03 + (r % 2) * 0.004], rot: [0.09, 0, sub.rng.range(-0.03, 0.03)] });
    }
  }
  sub.into(k, m);
}

function gable(k: Kit, w: number, d: number, y: number, rise: number, color: string, alt: string, wall: string) {
  const over = 0.13, half = d / 2 + over, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half), W = w + over * 1.6;
  // The gable ends.
  k.add('paint', wall, cutout(shape([[-d / 2, 0], [d / 2, 0], [0, rise * (d / 2 / half) + 0.02]]), w - 0.04, 0.02), { at: [0, y, 0], rot: [0, HALF, 0] });
  for (const s of [1, -1]) {
    const m = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, y + rise / 2, half / 2)).multiply(new THREE.Matrix4().makeRotationX(-(HALF - ang)));
    const slab = new Kit();
    slab.add('felt', alt, block(W, slope, 0.05, 0.02));
    slab.into(k, m);
    if (s > 0) shingles(k, W, slope, color, alt, m);
    else {
      const back = new Kit();
      back.add('felt', color, block(W - 0.02, slope, 0.05, 0.02), { at: [0, 0, 0.03] });
      back.into(k, m);
    }
  }
  k.add('yarn', C.cream, tube([v3(-W / 2, y + rise + 0.045, 0), v3(W / 2, y + rise + 0.045, 0)], 0.042, 6, 8));
}

function windowAt(k: Kit, x: number, y: number, z: number, w = 0.26, h = 0.3, trim: string = C.white, ry = 0) {
  const s = new Kit();
  s.add('glow', '#ffe2a6', block(w, h, 0.03, 0.03, 1), { shadow: false });
  s.add('paint', trim, block(w + 0.07, 0.045, 0.06, 0.018, 1), { at: [0, -h / 2 - 0.01, 0.02] });
  s.add('paint', trim, block(w + 0.05, 0.04, 0.05, 0.016, 1), { at: [0, h / 2, 0.012] });
  for (const e of [-1, 1]) s.add('paint', trim, block(0.036, h, 0.045, 0.014, 1), { at: [(e * w) / 2, 0, 0.012] });
  s.add('paint', trim, block(0.024, h, 0.04, 0.01, 1), { at: [0, 0, 0.012] });
  s.add('paint', trim, block(w, 0.024, 0.04, 0.01, 1), { at: [0, 0.02, 0.012] });
  s.into(k, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
}
function doorAt(k: Kit, x: number, z: number, color: string, h = 0.5) {
  k.add('paint', C.white, cutout(shape([[-0.17, 0], [0.17, 0], [0.17, h * 0.72], [0.09, h + 0.04], [-0.09, h + 0.04], [-0.17, h * 0.72]], 0.06), 0.04, 0.012), { at: [x, 0.04, z] });
  k.add('paint', color, cutout(shape([[-0.13, 0], [0.13, 0], [0.13, h * 0.7], [0.07, h - 0.01], [-0.07, h - 0.01], [-0.13, h * 0.7]], 0.05), 0.05, 0.014), { at: [x, 0.04, z + 0.025] });
  k.add('brass', C.brass, ball(0.024, 8, 6), { at: [x + 0.08, 0.27, z + 0.07], shadow: false });
  k.add('wood', C.oat, block(0.4, 0.05, 0.16, 0.02), { at: [x, 0.03, z + 0.07] });
}
function awningAt(k: Kit, x: number, y: number, z: number, w: number, a: string, b: string) {
  const n = Math.max(5, Math.round(w / 0.14) | 1), sw = w / n;
  for (let i = 0; i < n; i++) k.add('felt', i % 2 ? b : a, cutout(shape([[-sw / 2, 0], [sw / 2, 0], [sw / 2, -0.3], [0, -0.365], [-sw / 2, -0.3]], 0.03), 0.02, 0.008, 3), { at: [x + (i - (n - 1) / 2) * sw, y, z], rot: [-0.95, 0, 0] });
  for (const s of [-1, 1]) k.add('wood', C.beech, tube([v3(x + (s * w) / 2 * 0.94, y - 0.16, z + 0.02), v3(x + (s * w) / 2 * 0.94, y - 0.2, z + 0.26)], 0.013, 2, 5));
}
export function crate(k: Kit, x: number, z: number, fill: string, s = 1, ry = 0) {
  const c = new Kit();
  for (const e of [-1, 1]) {
    c.add('wood', C.beech, block(0.32, 0.14, 0.022, 0.008, 1), { at: [0, 0.09, e * 0.1] });
    c.add('wood', C.beech, block(0.022, 0.14, 0.2, 0.008, 1), { at: [e * 0.15, 0.09, 0] });
  }
  for (let i = 0; i < 8; i++) c.add('felt', fill, ball(0.058, 9, 7), { at: [-0.1 + (i % 4) * 0.067, 0.16 + (i % 3) * 0.008, i < 4 ? -0.045 : 0.045] });
  c.into(k, new THREE.Matrix4().makeRotationY(ry).scale(v3(s, s, s)).setPosition(x, 0, z));
}
function barrel(k: Kit, x: number, z: number, color: string, plant?: string) {
  k.add('paint', color, turned([[0, 0], [0.1, 0], [0.125, 0.12], [0.11, 0.22], [0.08, 0.22], [0.08, 0.18], [0, 0.18]], 16, 0.02), { at: [x, 0, z] });
  if (plant) for (let i = 0; i < 3; i++) k.add('felt', plant, fluff(i + x * 9, 1), { at: [x + (i - 1) * 0.06, 0.27 + (i % 2) * 0.05, z], scale: 0.08 });
}

const LOOKS: Record<string, Look> = {
  buns: {
    wall: '#fbeccb', trim: C.white, door: '#c9743b', roof: 'gable', awning: ['#e8674c', C.white],
    topper(k, y, z) {
      // A great glazed bun on the roof.
      k.add('wool', '#c9803c', turned([[0, 0], [0.42, 0], [0.5, 0.1], [0.46, 0.26], [0.28, 0.4], [0, 0.44]], 26), { at: [0, y - 0.08, z] });
      k.add('enamel', '#d98f45', turned([[0.475, 0.0], [0.45, 0.1], [0.3, 0.235], [0, 0.29]], 26), { at: [0, y + 0.075, z] });
      for (const r of [-0.6, 0.97]) k.add('cotton', '#fff7e8', tube([v3(-0.4, 0.17, 0), v3(-0.22, 0.345, 0), v3(0, 0.4, 0), v3(0.22, 0.345, 0), v3(0.4, 0.17, 0)], 0.045, 16, 7), { at: [0, y - 0.03, z], rot: [0, r, 0] });
    },
    yard: (k) => crate(k, 0.62, 0.78, '#d9a35c', 0.95, -0.2),
  },
  jam: {
    wall: '#f6d9c0', trim: C.white, door: '#7d4a78', roof: 'gable', awning: ['#7d4a78', '#fff2e0'],
    topper(k, y, z) {
      k.add('enamel', '#c2324a', turned([[0, 0], [0.27, 0], [0.31, 0.06], [0.31, 0.36], [0.24, 0.45], [0, 0.45]], 24), { at: [0, y - 0.06, z] });
      k.add('paper', '#fff6e2', cutout(shape(oval(0.17, 0.13)), 0.02, 0.012), { at: [0, y + 0.13, z + 0.31] });
      k.add('felt', '#c2324a', ball(0.065, 10, 8), { at: [0, y + 0.13, z + 0.33], scale: [1, 1, 0.4], shadow: false });
      k.add('linen', '#f3e3c3', turned([[0.36, -0.1], [0.3, 0.02], [0.27, 0.1], [0, 0.14]], 22), { at: [0, y + 0.4, z] });
      k.stitch('#c2324a', oval(0.325, 0.325, 24).map(([a, b]) => v3(a, y + 0.38, z + b)), { closed: true, up: v3(0, 1, 0.3), len: 0.06, gap: 0.05, thick: 0.014 });
      k.add('yarn', '#c2324a', new THREE.TorusGeometry(0.262, 0.024, 6, 22), { at: [0, y + 0.42, z], rot: [HALF, 0, 0] });
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#7d4a78', '#6b9142'),
  },
  hats: {
    wall: '#f7e3dd', trim: C.white, door: '#38507d', roof: 'hip', awning: ['#f4b9b4', C.white],
    topper(k, y, z) {
      // A wide felt sun hat with a ribbon and a flower; nothing like a gentleman's topper.
      k.add('felt', '#d8b06a', turned([[0, 0], [0.58, -0.05], [0.6, -0.01], [0.32, 0.05], [0.29, 0.24], [0.2, 0.33], [0, 0.35]], 28), { at: [0, y + 0.02, z], rot: [0.2, 0, 0.1] });
      k.add('ribbon', '#c2324a', turned([[0.305, 0], [0.33, 0.02], [0.318, 0.1], [0.29, 0.11]], 26), { at: [-0.007, y + 0.06, z + 0.01], rot: [0.2, 0, 0.1] });
      for (let i = 0; i < 5; i++) k.add('felt', C.white, ball(0.075, 9, 7), { at: [0.17 + Math.cos(i * 1.257) * 0.08, y + 0.12 + Math.sin(i * 1.257) * 0.075, z + 0.34], scale: [1, 1, 0.45] });
      k.add('felt', C.honey, ball(0.05, 9, 7), { at: [0.17, y + 0.12, z + 0.37] });
    },
    yard: (k) => barrel(k, 0.66, 0.74, '#e78a94', '#e8674c'),
  },
  socks: {
    wall: '#e5ecdf', trim: C.white, door: '#e8674c', roof: 'gable', awning: ['#63b3bd', C.white],
    topper(k, y, z) {
      // Two socks that don't match, pegged on a line.
      for (const s of [-1, 1]) k.add('wood', C.beech, turned([[0, 0], [0.032, 0], [0.032, 0.66], [0, 0.7]], 10), { at: [s * 0.62, y - 0.1, z] });
      k.add('yarn', C.cream, tube([v3(-0.62, y + 0.55, z), v3(0, y + 0.47, z), v3(0.62, y + 0.55, z)], 0.014, 12, 5));
      const sock = (x: number, a: string, b: string, r: number) => {
        k.add('wool', a, cutout(shape([[-0.12, 0.42], [0.12, 0.42], [0.12, 0.06], [0.34, -0.03], [0.34, -0.16], [0.24, -0.2], [-0.05, -0.16], [-0.13, -0.05]], 0.07), 0.09, 0.05), { at: [x, y + 0.06, z + 0.02], rot: [0, 0, r] });
        k.add('wool', b, block(0.27, 0.11, 0.17, 0.04), { at: [x - Math.sin(r) * 0.42, y + 0.06 + 0.4, z + 0.02], rot: [0, 0, r] });
        k.add('wool', b, ball(0.095, 12, 8), { at: [x + 0.29 * Math.cos(r), y + 0.06 - 0.1 + 0.29 * Math.sin(r), z + 0.02], scale: [0.8, 0.85, 1] });
      };
      sock(-0.32, '#e8674c', C.cream, 0.05);
      sock(0.24, '#f2b63c', '#7d4a78', -0.06);
    },
    yard: (k) => crate(k, 0.62, 0.78, '#b596c9', 0.95, 0.2),
  },
  yarn: {
    wall: '#e9b9a4', trim: C.white, door: '#5d7788', roof: 'hip',
    topper(k, y, z) {
      k.add('yarn', '#e8674c', ball(0.36, 20, 14), { at: [0, y + 0.26, z] });
      for (let i = 0; i < 24; i++) {
        const c = Math.floor(i / 6);
        k.add('yarn', i % 6 === 5 ? '#f08a70' : '#e8674c', new THREE.TorusGeometry(0.37 - (i % 6) * 0.004, 0.034, 6, 26), { at: [0, y + 0.26, z], rot: [c * 1.1 + (i % 6) * 0.14, c * 1.9 + (i % 6) * 0.05, 0] });
      }
      for (const s of [-1, 1]) {
        k.add('wood', '#e6c79a', turned([[0, -0.5], [0.022, -0.46], [0.022, 0.42], [0, 0.42]], 9), { at: [s * 0.08, y + 0.34, z], rot: [0, 0, s * 0.8] });
        k.add('paint', '#63b3bd', ball(0.055, 10, 8), { at: [s * 0.08 - Math.sin(s * 0.8) * 0.45, y + 0.34 + Math.cos(0.8) * 0.45, z] });
      }
    },
    yard: (k) => crate(k, 0.62, 0.78, '#63b3bd', 0.95, -0.15),
  },
  boats: {
    wall: '#dfeaea', trim: '#38507d', door: '#38507d', roof: 'hull', topper() {},
    yard(k) {
      for (const [x, r] of [[0.68, 0.15], [0.78, 0.05]] as const) k.add('wood', C.beech, tube([v3(x, 0, 0.78), v3(x - r, 0.8, 0.6)], 0.022, 2, 6));
      k.add('paint', C.white, new THREE.TorusGeometry(0.13, 0.045, 8, 22), { at: [-0.62, 0.42, 0.68] });
      for (let i = 0; i < 4; i++) k.add('ribbon', '#e8674c', turned([[0.05, -0.045], [0.052, 0], [0.05, 0.045]], 10), { at: [-0.62 + Math.cos(i * HALF + 0.78) * 0.13, 0.42 + Math.sin(i * HALF + 0.78) * 0.13, 0.68], rot: [0, 0, i * HALF + 0.78] });
    },
  },
  ducks: {
    wall: '#f8df9b', trim: C.white, door: '#3e8f9f', roof: 'gable',
    topper(k, y, z) {
      const c = '#fdf6e6';
      k.add('felt', c, ball(0.33, 18, 13), { at: [-0.06, y + 0.16, z], scale: [1.25, 0.86, 0.9] });
      k.add('felt', c, new THREE.ConeGeometry(0.15, 0.36, 10), { at: [-0.45, y + 0.32, z], rot: [0, 0, 0.95] });
      k.add('felt', c, ball(0.21, 16, 12), { at: [0.27, y + 0.5, z] });
      k.add('felt', '#efe2c4', cutout(shape([[-0.24, 0.08], [0.16, 0.13], [0.14, -0.06], [-0.05, -0.13], [-0.26, -0.02]], 0.07), 0.05, 0.03), { at: [-0.1, y + 0.19, z + 0.28], rot: [-0.12, 0, 0.08] });
      k.add('felt', C.apricot, cutout(shape(oval(0.11, 0.05)), 0.09, 0.03), { at: [0.5, y + 0.47, z], rot: [HALF, 0, 0] });
      k.add('enamel', '#2a1d20', ball(0.032, 9, 7), { at: [0.35, y + 0.56, z + 0.165] });
      k.add('ribbon', '#3e8f9f', new THREE.TorusGeometry(0.15, 0.04, 7, 18), { at: [0.2, y + 0.33, z], rot: [HALF, 0.4, 0] });
    },
    yard: (k) => k.add('felt', '#7cc2cb', cutout(shape(oval(0.24, 0.15)), 0.02, 0.012), { at: [0.6, 0.02, 0.84], rot: [-HALF, 0, 0] }),
  },
  fish: {
    wall: '#cfe4e6', trim: C.white, door: '#e8674c', roof: 'gable', awning: ['#3e8f9f', C.white],
    topper(k, y, z) {
      const body = shape([[-0.5, 0], [-0.3, 0.19], [0, 0.25], [0.24, 0.13], [0.38, 0.03], [0.58, 0.2], [0.55, 0], [0.58, -0.18], [0.38, -0.03], [0.24, -0.13], [0, -0.23], [-0.3, -0.17]], 0.06);
      k.add('paint', '#e8885c', cutout(body, 0.13, 0.05), { at: [0, y + 0.24, z], rot: [0, 0.12, 0.05] });
      for (let i = 0; i < 9; i++) k.add('felt', ['#f6c78e', C.white, '#f2b63c'][i % 3], cutout(shape([[-0.055, 0.05], [0.055, 0.05], [0.055, -0.01], [0, -0.065], [-0.055, -0.01]], 0.03), 0.02, 0.01), { at: [-0.12 + (i % 3) * 0.125, y + 0.36 - Math.floor(i / 3) * 0.105, z + 0.125 - (i % 3) * 0.014], rot: [0, 0.12, HALF], shadow: false });
      k.add('enamel', '#ffffff', ball(0.05, 10, 8), { at: [-0.31, y + 0.27, z + 0.14], scale: [1, 1, 0.5] });
      k.add('enamel', '#2a1d20', ball(0.03, 8, 6), { at: [-0.31, y + 0.27, z + 0.17] });
      k.add('wood', C.beech, turned([[0, 0], [0.035, 0], [0.035, 0.3], [0, 0.3]], 10), { at: [0, y - 0.15, z] });
    },
    yard: (k) => barrel(k, 0.68, 0.76, '#e8674c'),
  },
  apples: {
    wall: '#f3e2bd', trim: C.white, door: '#bf4f3c', roof: 'gable', awning: ['#6b9142', '#fff6e0'],
    topper(k, y, z) {
      k.add('paint', '#d23f36', turned([[0.03, 0.03], [0.14, 0], [0.32, 0.14], [0.38, 0.34], [0.3, 0.52], [0.14, 0.55], [0.02, 0.47]], 26), { at: [0, y - 0.03, z] });
      k.add('wood', C.bark, tube([v3(0, y + 0.42, z), v3(0.02, y + 0.6, z), v3(0.08, y + 0.7, z)], 0.026, 6, 6));
      k.add('felt', '#7fae4a', cutout(shape([[0, 0], [0.12, 0.09], [0.3, 0.08], [0.2, -0.06]], 0.05), 0.02, 0.015), { at: [0.05, y + 0.6, z + 0.02], rot: [-0.5, 0, 0.25] });
    },
    yard(k) { crate(k, 0.62, 0.8, '#d23f36', 1, -0.15); crate(k, -0.68, 0.74, '#8fb552', 0.85, 0.2); },
  },
  honey: {
    wall: '#fae3a4', trim: C.white, door: '#7b5238', roof: 'thatch', roofColor: '#eab54a', body: 'round',
    topper(k, y, z) {
      for (const [dx, dy, dz, r] of [[0.44, 0.02, 0.26, 0.4], [-0.52, 0.2, 0.16, -0.5]] as const) {
        const b = new Kit();
        b.add('felt', '#f2b63c', ball(0.115, 12, 9), { scale: [1.35, 1, 1] });
        for (const s of [-0.05, 0.055]) b.add('felt', '#4a3328', new THREE.TorusGeometry(0.1, 0.027, 6, 16), { at: [s, 0, 0], rot: [0, HALF, 0] });
        for (const s of [-1, 1]) b.add('linen', '#ffffff', cutout(shape(oval(0.1, 0.06)), 0.01, 0.006), { at: [-0.02, 0.13, s * 0.05], rot: [-0.9 * s, 0, 0.3] });
        b.add('enamel', '#2a1d20', ball(0.022, 7, 5), { at: [0.145, 0.03, 0.05] });
        b.into(k, new THREE.Matrix4().makeRotationY(r).setPosition(dx, y + dy, z + dz));
      }
    },
    yard: (k) => barrel(k, 0.7, 0.72, '#7b5238', '#e78a94'),
  },
  seeds: {
    wall: '#d9e6c4', trim: C.white, door: '#4f8f5c', roof: 'gable',
    topper(k, y, z) {
      // A sunflower as big as the shed.
      k.add('felt', '#6b9142', tube([v3(0, y - 0.1, z), v3(0.03, y + 0.2, z), v3(0, y + 0.36, z)], 0.04, 8, 7));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        k.add('felt', i % 2 ? '#f2b63c' : '#f6cb5c', cutout(shape([[0, -0.07], [0.2, -0.075], [0.31, 0], [0.2, 0.075], [0, 0.07]], 0.05), 0.02, 0.014), { at: [Math.cos(a) * 0.17, y + 0.46 + Math.sin(a) * 0.17, z + 0.06 + (i % 2) * 0.02], rot: [0, 0, a] });
      }
      k.add('wool', '#7b4a2c', ball(0.19, 16, 10), { at: [0, y + 0.46, z + 0.08], scale: [1, 1, 0.5] });
      for (const s of [-1, 1]) k.add('felt', '#6b9142', cutout(shape([[0, 0], [0.14, 0.09], [0.3, 0.03], [0.14, -0.06]], 0.05), 0.02, 0.012), { at: [0.02, y + 0.1, z + 0.02], rot: [0, s > 0 ? 0 : Math.PI, 0.2] });
    },
    yard(k) { barrel(k, 0.62, 0.78, '#cf7a50', '#8fb552'); barrel(k, 0.82, 0.6, '#cf7a50', '#f2b63c'); },
  },
  clocks: {
    wall: '#f0d9b8', trim: '#fff6e2', door: '#7b5238', roof: 'hip',
    topper(K, Y, Z) {
      // An alarm clock, dozing on the front slope of the roof.
      const k = new Kit(), y = 0, z = 0;
      k.add('wood', C.walnut, turned([[0, -0.12], [0.4, -0.12], [0.4, 0.1], [0, 0.1]], 30, 0.04), { at: [0, y + 0.3, z], rot: [HALF, 0, 0] });
      k.add('paper', '#fff9ea', cutout(shape(oval(0.33, 0.33, 28)), 0.02, 0.01), { at: [0, y + 0.3, z + 0.125] });
      for (let i = 0; i < 12; i++) k.add('enamel', '#3a2c2e', ball(i % 3 ? 0.014 : 0.026, 7, 5), { at: [Math.cos((i / 12) * 6.283) * 0.27, y + 0.3 + Math.sin((i / 12) * 6.283) * 0.27, z + 0.145], shadow: false });
      for (const s of [-1, 1]) k.add('brass', C.brass, ball(0.09, 12, 9), { at: [s * 0.25, y + 0.68, z] });
      k.add('brass', C.brass, block(0.06, 0.14, 0.06, 0.02), { at: [0, y + 0.76, z] });
      k.add('enamel', '#3a2c2e', block(0.03, 0.2, 0.012, 0.005, 1), { at: [0.0, y + 0.38, z + 0.15] });
      k.add('enamel', '#c2324a', block(0.028, 0.16, 0.012, 0.005, 1), { at: [0.06, y + 0.33, z + 0.155], rot: [0, 0, -1.1] });
      k.into(K, new THREE.Matrix4().makeRotationX(-0.95).setPosition(0, Y - 0.32, Z + 0.42));
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#bf4f3c', '#6b9142'),
  },
  kites: {
    wall: '#cfe0ea', trim: C.white, door: '#f2b63c', roof: 'gable',
    topper(k, y, z) {
      const c = ['#e8674c', '#f2b63c', '#63b3bd', '#fff6e2'], P: [number, number][] = [[0, 0.46], [0.32, 0.12], [0, -0.42], [-0.32, 0.12]];
      const t = new Kit();
      P.forEach((p, i) => t.add('felt', c[i], cutout(shape([[0, 0.12], P[i], P[(i + 1) % 4]]), 0.02, 0.008), {}));
      t.add('wood', C.beech, block(0.024, 0.88, 0.024, 0.01, 1), { at: [0, 0.02, 0.025] });
      t.add('wood', C.beech, block(0.62, 0.024, 0.024, 0.01, 1), { at: [0, 0.12, 0.035] });
      t.into(k, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.25, 0, -0.42)).setPosition(0.1, y + 0.5, z));
      k.add('yarn', C.cream, tube([v3(-0.07, y + 0.13, z + 0.1), v3(-0.3, y + 0.02, z + 0.25), v3(-0.42, y - 0.12, z + 0.42), v3(-0.66, y - 0.12, z + 0.45)], 0.014, 16, 5));
      for (const [x, dy, dz, col] of [[-0.24, 0.045, 0.2, 0], [-0.4, -0.09, 0.4, 1], [-0.6, -0.13, 0.45, 2]] as const) for (const s of [-1, 1]) k.add('ribbon', c[col], cutout(shape([[0, 0], [0.1, 0.06], [0.1, -0.06]]), 0.015, 0.008), { at: [x, y + dy, z + dz], rot: [0, s > 0 ? 0 : Math.PI, 0.3] });
    },
    yard: (k) => crate(k, 0.62, 0.78, '#f4b9b4', 0.95, 0.15),
  },
  toys: {
    wall: '#fbe6c4', trim: C.white, door: '#63b3bd', roof: 'hip', awning: ['#f2b63c', C.white],
    topper(k, y, z) {
      // A spinning top, caught mid-lean.
      const t = new Kit();
      t.add('paint', '#e8674c', turned([[0, -0.32], [0.03, -0.3], [0.2, -0.13], [0.4, -0.02]], 26));
      t.add('paint', '#f8d775', turned([[0.4, -0.02], [0.44, 0.03], [0.4, 0.08]], 26));
      t.add('paint', '#3e8f9f', turned([[0.4, 0.08], [0.24, 0.17], [0.07, 0.22]], 26));
      t.add('wood', C.beech, turned([[0.055, 0.2], [0.05, 0.42], [0.08, 0.45], [0.07, 0.52], [0, 0.54]], 14));
      t.into(k, new THREE.Matrix4().makeRotationZ(-0.24).setPosition(0, y + 0.27, z));
    },
    yard(k) {
      for (const [x, yy, z, c, r] of [[0.58, 0.09, 0.8, '#63b3bd', 0.2], [0.78, 0.09, 0.72, '#e8674c', -0.3], [0.67, 0.26, 0.76, '#f2b63c', 0.5]] as const) k.add('paint', c, block(0.17, 0.17, 0.17, 0.03), { at: [x, yy, z], rot: [0, r, 0] });
    },
  },
  slipper: {
    wall: '#f4e2c6', trim: C.white, door: '#3e8f9f', roof: 'gable', awning: ['#c2324a', C.white],
    topper(k, y, z) {
      // One enormous slipper: a stuffed toe, a woolly cuff and a pom-pom.
      const t = new Kit();
      t.add('felt', '#7b4a2c', cutout(shape(oval(0.62, 0.27, 24), 0.1), 0.07, 0.03), { at: [0, 0.03, 0], rot: [-HALF, 0, 0] });
      t.add('felt', '#c2324a', ball(0.3, 22, 14), { at: [0.27, 0.13, 0], scale: [1.18, 0.82, 0.9] });
      t.add('felt', '#c2324a', turned([[0.21, 0], [0.27, 0.02], [0.25, 0.3], [0.2, 0.32]], 22), { at: [-0.3, 0.05, 0], scale: [1.15, 1, 1] });
      t.add('cotton', '#fff7e8', new THREE.TorusGeometry(0.235, 0.075, 9, 22), { at: [-0.28, 0.36, 0], rot: [HALF, 0.12, 0], scale: [1.18, 1, 1] });
      t.stitch('#f8d775', [v3(0.12, 0.36, 0.14), v3(0.32, 0.36, 0.17), v3(0.5, 0.26, 0.16)], { up: v3(0, 0.8, 0.5), len: 0.08, gap: 0.05, thick: 0.022 });
      t.add('yarn', '#f8d775', pom(90, 4), { at: [0.24, 0.42, 0.02], scale: 0.13 });
      t.into(k, new THREE.Matrix4().makeRotationY(0.35).setPosition(0, y + 0.02, z + 0.02));
    },
    yard: (k) => crate(k, 0.66, 0.78, '#e8674c', 0.9, 0.2),
  },
  elbow: {
    wall: '#e8e4d2', trim: C.white, door: '#a84c60', roof: 'hip', awning: ['#4f8f5c', C.white],
    topper(k, y, z) {
      // A tin chimney that changes its mind twice, with a hat on the end.
      k.add('paint', '#8f9aa3', tube([v3(-0.28, y - 0.12, z), v3(-0.28, y + 0.34, z), v3(-0.2, y + 0.46, z), v3(0.14, y + 0.5, z), v3(0.26, y + 0.6, z), v3(0.26, y + 0.86, z)], 0.115, 30, 14), { wear: 0.2 });
      for (const [x, yy, rot] of [[-0.28, 0.24, 0], [0.0, 0.49, HALF], [0.26, 0.74, 0]] as const) k.add('brass', C.brass, new THREE.TorusGeometry(0.122, 0.026, 7, 18), { at: [x, y + yy, z], rot: rot ? [0, HALF, 0] : [HALF, 0, 0] });
      k.add('felt', '#e2694a', new THREE.ConeGeometry(0.25, 0.2, 18), { at: [0.26, y + 1.06, z] });
      for (const a of [0.5, 2.6, 4.7]) k.add('brass', C.brass, tube([v3(0.26 + Math.cos(a) * 0.09, y + 0.84, z + Math.sin(a) * 0.09), v3(0.26 + Math.cos(a) * 0.11, y + 0.98, z + Math.sin(a) * 0.11)], 0.012, 2, 5));
      k.add('cotton', C.white, fluff(6, 2), { at: [0.48, y + 1.02, z + 0.06], scale: 0.1 });
      k.add('cotton', C.white, fluff(8, 2), { at: [0.66, y + 1.14, z + 0.04], scale: 0.075 });
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#6b4226', '#6b9142'),
  },
  brolly: {
    wall: '#fbeccb', trim: C.white, door: '#4c5f96', roof: 'gable',
    topper(k, y, z) {
      // An open umbrella, big enough for the whole roof.
      const t = new Kit(), cols = ['#e8674c', '#fff6e2', '#f2b63c', '#fff6e2', '#63b3bd', '#fff6e2', '#e78a94', '#fff6e2'];
      cols.forEach((c, i) => t.add('felt', c, new THREE.SphereGeometry(0.72, 6, 10, (i / 8) * 6.2832, 6.2832 / 8, 0, 1.18), { at: [0, -0.24, 0], scale: [1, 0.8, 1] }));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; t.add('yarn', '#a5714a', tube(Array.from({ length: 6 }, (_, j) => { const e = (j / 5) * 1.18; return v3(-Math.cos(a) * Math.sin(e) * 0.727, -0.24 + Math.cos(e) * 0.727 * 0.8, Math.sin(a) * Math.sin(e) * 0.727); }), 0.013, 10, 5)); }
      t.add('wood', C.walnut, turned([[0, -0.62], [0.03, -0.62], [0.03, 0.42], [0.045, 0.45], [0, 0.52]], 10));
      t.into(k, new THREE.Matrix4().makeRotationZ(-0.16).setPosition(0.02, y + 0.52, z));
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#4c5f96', '#e8674c'),
  },
  sunny: {
    wall: '#fdeec6', trim: C.white, door: '#3e8f9f', roof: 'gable', awning: ['#f2b63c', C.white],
    topper(k, y, z) {
      // Half a sun, looking over the top of a cloud to see whether it may come out.
      const t = new Kit();
      for (let i = 0; i < 9; i++) {
        const a = 0.12 + (i / 8) * (Math.PI - 0.24), r = i % 2 ? 0.6 : 0.7;
        t.add('felt', i % 2 ? '#f0945a' : '#f2b63c', cutout(shape([[-0.075, 0.36], [0.075, 0.36], [0, r]], 0.03), 0.035, 0.02), { at: [0, 0.16, -0.06], rot: [0, 0, a - HALF] });
      }
      t.add('felt', '#f8cf52', ball(0.4, 24, 16), { at: [0, 0.16, -0.04], scale: [1, 1, 0.42] });
      for (const e of [-1, 1]) t.add('enamel', '#4a2f1c', ball(0.034, 9, 7), { at: [e * 0.13, 0.33, 0.115], scale: [1, 1.25, 0.6], shadow: false });
      for (const e of [-1, 1]) t.add('felt', '#f0945a', ball(0.055, 9, 7), { at: [e * 0.23, 0.27, 0.1], scale: [1, 0.75, 0.35], shadow: false });
      for (const [x, yy, r] of [[-0.42, 0.02, 0.2], [-0.17, 0.05, 0.24], [0.13, 0.03, 0.25], [0.4, 0.0, 0.2]] as const) t.add('cotton', '#ffffff', ball(r, 18, 12), { at: [x, yy, 0.16], scale: [1.08, 0.86, 0.72] });
      t.into(k, new THREE.Matrix4().makeTranslation(0, y + 0.08, z));
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#46586b', '#f2b63c'),
  },
  cloud: {
    wall: '#dfe9f0', trim: C.white, door: '#4a68b8', roof: 'hip',
    topper(k, y, z) {
      // A cloud on a rope, so it can't wander off. It leaks a little.
      const t = new Kit();
      for (const [x, yy, d, r] of [[-0.4, 0, 0, 0.23], [-0.14, 0.14, 0, 0.3], [0.2, 0.1, 0, 0.29], [0.46, -0.02, 0, 0.21], [0, -0.05, 0.12, 0.28], [-0.24, -0.05, 0.1, 0.22], [0.26, -0.06, 0.1, 0.22]] as const) t.add('cotton', '#ffffff', ball(r, 18, 12), { at: [x, yy, d], scale: [1.05, 0.9, 0.85] });
      for (const [x, l, c] of [[-0.34, 0.2, '#4a68b8'], [-0.12, 0.3, '#5fb4c4'], [0.12, 0.2, '#4a68b8'], [0.35, 0.28, '#5fb4c4']] as const) {
        t.add('yarn', C.cream, tube([v3(x, -0.16, 0.2), v3(x, -0.16 - l, 0.24)], 0.009, 2, 4));
        t.add('enamel', c, turned([[0, 0], [0.055, 0.05], [0.05, 0.09], [0, 0.19]], 12), { at: [x, -0.24 - l, 0.24] });
      }
      t.into(k, new THREE.Matrix4().makeTranslation(0, y + 0.52, z));
      k.add('yarn', '#e6c58e', tube([v3(0.42, y + 0.44, z), v3(0.62, y + 0.1, z + 0.2), v3(0.74, y - 0.3, z + 0.5)], 0.022, 14, 6));
    },
    yard(k) {
      // The parking post, with a face like a clock.
      k.add('paint', '#e2694a', turned([[0, 0], [0.09, 0], [0.045, 0.06], [0.045, 0.66], [0, 0.66]], 14), { at: [0.72, 0, 0.72] });
      k.add('paint', '#f2b63c', turned([[0, -0.05], [0.15, -0.05], [0.15, 0.05], [0, 0.05]], 22, 0.02), { at: [0.72, 0.76, 0.72], rot: [HALF - 0.3, 0, 0] });
      k.add('paper', '#fff9ea', turned([[0, 0], [0.11, 0], [0.11, 0.012], [0, 0.012]], 20), { at: [0.72, 0.775, 0.768], rot: [HALF - 0.3, 0, 0], shadow: false });
      k.add('enamel', '#c2324a', block(0.02, 0.1, 0.012, 0.004, 1), { at: [0.735, 0.79, 0.79], rot: [-0.3, 0, -0.6], shadow: false });
    },
  },
  rooster: {
    wall: '#f3e2bd', trim: C.white, door: '#c2324a', roof: 'gable',
    topper(k, y, z) {
      // A weathercock with a good deal of tail.
      k.add('brass', C.brass, turned([[0, 0], [0.1, 0], [0.035, 0.08], [0.028, 0.3], [0, 0.3]], 12), { at: [0, y - 0.04, z] });
      k.add('brass', C.brass, tube([v3(-0.52, y + 0.2, z), v3(0.5, y + 0.2, z)], 0.026, 2, 8));
      k.add('paint', '#e2694a', cutout(shape([[0, 0.12], [0.2, 0], [0, -0.12]], 0.02), 0.03, 0.015), { at: [0.47, y + 0.2, z] });
      k.add('paint', '#e2694a', cutout(shape([[0.08, 0], [0.16, 0.11], [-0.06, 0.11], [-0.14, 0], [-0.06, -0.11], [0.16, -0.11]], 0.02), 0.03, 0.015), { at: [-0.5, y + 0.2, z] });
      const t = new Kit(), tail = ['#3f7a58', '#4a68b8', '#c2324a', '#f2b63c'];
      tail.forEach((c, i) => t.add('felt', c, cutout(shape([[0, -0.06], [-0.22, 0.06], [-0.36, 0.3], [-0.3, 0.42], [-0.2, 0.36], [-0.12, 0.2], [0.04, 0.08]], 0.05), 0.05, 0.022), { at: [-0.13, 0.12, (i - 1.5) * 0.035], rot: [0, 0, 0.42 - i * 0.36] }));
      t.add('felt', '#fff6e2', ball(0.25, 20, 14), { at: [0.02, 0.12, 0], scale: [1.22, 0.92, 0.62] });
      t.add('felt', '#fff6e2', cutout(shape([[-0.02, 0], [0.24, 0], [0.33, 0.36], [0.27, 0.47], [0.14, 0.45], [0.07, 0.28]], 0.07), 0.11, 0.05), { at: [0, 0.12, 0] });
      t.add('felt', '#d0a060', cutout(shape([[-0.2, 0.07], [0.1, 0.09], [0.08, -0.06], [-0.05, -0.1], [-0.2, -0.02]], 0.06), 0.03, 0.02), { at: [0.0, 0.12, 0.155] });
      for (const [a, b, r] of [[0.13, 0.6, 0.06], [0.2, 0.63, 0.07], [0.27, 0.59, 0.055]] as const) t.add('felt', '#d23f36', ball(r, 10, 8), { at: [a, b, 0], scale: [0.85, 1.1, 0.6] });
      t.add('felt', '#d23f36', ball(0.055, 9, 7), { at: [0.33, 0.4, 0.03], scale: [0.7, 1.3, 0.6] });
      t.add('felt', C.apricot, new THREE.ConeGeometry(0.055, 0.16, 8), { at: [0.42, 0.5, 0], rot: [0, 0, -HALF] });
      t.add('enamel', '#2a1d20', ball(0.028, 9, 7), { at: [0.24, 0.52, 0.11], shadow: false });
      t.into(k, new THREE.Matrix4().makeTranslation(-0.02, y + 0.36, z));
    },
    yard: (k) => crate(k, 0.64, 0.78, '#f2b63c', 0.95, 0.2),
  },
  book: {
    wall: '#f4e2c6', trim: C.white, door: '#2c4180', roof: 'gable',
    topper(k, y, z) {
      // A book as wide as the house, left open at the good bit.
      const t = new Kit();
      t.add('felt', '#2f6f7f', block(1.36, 0.05, 0.86, 0.02), { at: [0, -0.02, 0] });
      for (const s of [-1, 1]) {
        const n = 7, g = new THREE.PlaneGeometry(0.63, 0.78, 10, 1).rotateX(-HALF), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / 0.63 + 0.5) * (s > 0 ? 1 : -1) + (s > 0 ? 0 : 1); p.setY(i, 0.05 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 0.1); }
        g.computeVertexNormals();
        t.add('paper', '#fffaf0', block(0.63, 0.07, 0.78, 0.015), { at: [s * 0.325, 0.03, 0] });
        t.add('paper', '#fffdf6', g, { at: [s * 0.325, 0.02, 0] });
        for (let i = 0; i < n; i++) if (s < 0 || i > 2) t.stitch(i ? '#7b6a5c' : '#c2324a', [0, 1, 2, 3].map((j) => { const u = 0.17 + j * (i === n - 1 ? 0.13 : 0.23); return v3(s * 0.325 + (u - 0.5) * 0.63, 0.082 + Math.sin(Math.min(1, (s > 0 ? u : 1 - u) * 1.12) * Math.PI) * 0.1, -0.28 + i * 0.095); }), { len: 0.075, gap: 0.03, thick: 0.013 });
      }
      // The picture on the right-hand page: a hill, a moon and a very small house.
      t.add('felt', '#6b9142', cutout(shape([[-0.22, 0], [0.22, 0], [0.12, 0.13], [-0.06, 0.1]], 0.04), 0.012, 0.008), { at: [0.33, 0.135, -0.1], rot: [-HALF, 0, 0], shadow: false });
      t.add('felt', '#f2b63c', ball(0.055, 12, 8), { at: [0.45, 0.14, -0.29], scale: [1, 0.3, 1], shadow: false });
      t.add('felt', '#e2694a', cutout(shape([[-0.06, 0], [0.06, 0], [0.06, 0.07], [0, 0.14], [-0.06, 0.07]], 0.01), 0.012, 0.008), { at: [0.24, 0.15, -0.19], rot: [-HALF, 0, 0], shadow: false });
      t.add('ribbon', '#d23f36', block(0.09, 0.012, 0.95, 0.004, 1), { at: [0.02, 0.09, 0.14] });
      t.add('ribbon', '#d23f36', cutout(shape([[-0.045, 0], [0.045, 0], [0.045, -0.24], [0, -0.18], [-0.045, -0.24]]), 0.01, 0.006), { at: [0.02, 0.09, 0.6], rot: [-0.35, 0, 0] });
      t.into(k, new THREE.Matrix4().makeRotationX(0.62).setPosition(0, y + 0.2, z + 0.02));
    },
    yard: (k) => barrel(k, 0.68, 0.76, '#7a1d34', '#fff6e2'),
  },
  dragon: {
    wall: '#e9e2cf', trim: C.white, door: '#a82f4b', roof: 'gable',
    topper(k, y, z) {
      // He doesn't fit. Head out of one side, tail out of the other, trying not to snore.
      const t = new Kit(), g = '#5f9d54', belly = '#f2d680';
      t.add('felt', g, tube([v3(-0.02, -0.2, 0), v3(0.1, 0.12, 0.02), v3(0.24, 0.34, 0.06), v3(0.36, 0.46, 0.1)], 0.15, 22, 14));
      t.add('felt', g, ball(0.2, 18, 13), { at: [0.38, 0.52, 0.12], scale: [1.05, 0.95, 0.95] });
      t.add('felt', g, ball(0.16, 18, 12), { at: [0.56, 0.45, 0.17], scale: [1.2, 0.72, 0.95] });
      t.add('felt', belly, ball(0.14, 14, 10), { at: [0.56, 0.39, 0.18], scale: [1.15, 0.5, 0.9] });
      for (const e of [0.06, 0.24]) t.add('enamel', '#2f5a30', ball(0.02, 7, 5), { at: [0.72, 0.49, e], shadow: false });
      for (const e of [-0.02, 0.26]) t.add('felt', '#f8d775', new THREE.ConeGeometry(0.045, 0.17, 9), { at: [0.3, 0.74, e], rot: [0, 0, 0.35] });
      // One eye, happily shut.
      t.stitch('#23401f', [v3(0.39, 0.57, 0.305), v3(0.435, 0.535, 0.31), v3(0.48, 0.565, 0.305)], { up: v3(0, 0, 1), len: 0.05, gap: 0.004, thick: 0.018 });
      t.add('felt', C.apricot, ball(0.04, 8, 6), { at: [0.52, 0.47, 0.31], scale: [1, 0.7, 0.4], shadow: false });
      for (let i = 0; i < 4; i++) t.add('felt', '#e2694a', cutout(shape([[-0.075, 0], [0.075, 0], [0, 0.15]], 0.02), 0.035, 0.015), { at: [-0.1 + i * 0.105, 0.08 + i * 0.165, 0.01 + i * 0.012], rot: [0, 0, 0.9 - i * 0.1] });
      t.add('felt', g, tube([v3(-0.36, -0.22, 0.02), v3(-0.5, 0.1, 0.05), v3(-0.66, 0.3, 0.08), v3(-0.58, 0.52, 0.09)], 0.085, 22, 11));
      t.add('felt', '#e2694a', cutout(shape([[0, 0.2], [0.13, 0.02], [0, -0.09], [-0.13, 0.02]], 0.02), 0.05, 0.022), { at: [-0.56, 0.59, 0.09], rot: [0, 0, -0.5] });
      t.add('felt', g, ball(0.084, 12, 9), { at: [-0.58, 0.52, 0.09] });
      for (const [a, b, r] of [[0.86, 0.6, 0.06], [0.94, 0.75, 0.08]] as const) t.add('cotton', C.white, fluff(a * 50, 2), { at: [a, b, 0.17], scale: r });
      t.into(k, new THREE.Matrix4().makeTranslation(-0.04, y + 0.02, z));
    },
    yard: (k) => crate(k, 0.64, 0.78, '#f2b63c', 0.95, -0.2),
  },
  wizard: {
    wall: '#e6dcee', trim: C.white, door: '#f0b540', roof: 'cone', body: 'round',
    topper(k, y, z) {
      // The hat is on the roof, so the wizard must be out.
      const t = new Kit(), c = '#3d4a8f';
      t.add('felt', c, turned([[0, 0.03], [0.44, 0.04], [0.78, -0.06], [0.82, -0.02], [0.76, 0.05], [0.46, 0.14], [0.34, 0.48], [0.2, 0.84], [0, 0.88]], 34));
      t.add('felt', c, tube([v3(0, 0.76, 0), v3(0.03, 0.98, 0.02), v3(0.16, 1.14, 0.05), v3(0.34, 1.1, 0.08)], 0.125, 18, 12));
      t.add('felt', c, new THREE.ConeGeometry(0.122, 0.26, 14), { at: [0.45, 1.065, 0.095], rot: [0.1, 0, -1.86] });
      t.add('felt', c, ball(0.124, 14, 10), { at: [0.34, 1.1, 0.08] });
      t.add('ribbon', '#f2b63c', turned([[0.462, 0.12], [0.485, 0.14], [0.45, 0.27], [0.425, 0.27]], 30));
      t.add('brass', '#f0cd80', cutout(shape([[-0.1, -0.09], [0.1, -0.09], [0.1, 0.09], [-0.1, 0.09]], 0.02), 0.025, 0.012), { at: [0, 0.2, 0.475], rot: [-0.25, 0, 0] });
      for (const [a, h, r, sz] of [[-0.42, 0.42, 0.385, 0.09], [0.36, 0.5, 0.355, 0.075], [0.02, 0.62, 0.31, 0.1], [-0.3, 0.78, 0.245, 0.06], [0.85, 0.36, 0.4, 0.07], [-0.95, 0.36, 0.4, 0.07]] as const) t.add('felt', '#f8d775', cutout(starShape(sz, 0.5), 0.02, 0.012), { at: [Math.sin(a) * r, h, Math.cos(a) * r], rot: [-0.32, a, 0.2], shadow: false });
      t.into(k, new THREE.Matrix4().makeRotationZ(-0.05).setPosition(0, y, z));
    },
    yard: (k) => barrel(k, 0.72, 0.7, '#7a1d34', '#b596c9'),
  },
  tuba: {
    wall: '#eef0ee', trim: C.white, door: '#f0b540', roof: 'gable', awning: ['#f2b63c', C.white],
    topper(k, y, z) {
      // A great brass horn, pointing at the neighbours.
      const t = new Kit();
      t.add('brass', C.brass, tube([v3(-0.34, 0.5, 0), v3(-0.36, 0.14, 0), v3(-0.16, -0.02, 0), v3(0.1, 0.06, 0), v3(0.16, 0.32, 0)], 0.062, 34, 12));
      t.add('brass', '#f0cd80', turned([[0.07, 0], [0.1, 0.16], [0.17, 0.32], [0.33, 0.45], [0.36, 0.47], [0.34, 0.49], [0.14, 0.36], [0, 0.3]], 30), { at: [0.16, 0.28, 0], rot: [0.34, 0, -0.18] });
      t.add('enamel', '#7a4a16', turned([[0, 0], [0.16, 0.1]], 24), { at: [0.225, 0.58, 0.115], rot: [0.34, 0, -0.18], shadow: false });
      for (const x of [-0.2, -0.08, 0.04]) { t.add('brass', '#f0cd80', turned([[0, 0], [0.045, 0], [0.045, 0.28], [0, 0.3]], 12), { at: [x, 0.08, 0.05] }); t.add('enamel', '#c2324a', ball(0.045, 9, 7), { at: [x, 0.4, 0.05] }); }
      t.add('brass', '#f0cd80', turned([[0.02, 0], [0.09, 0.07], [0.08, 0.09], [0, 0.05]], 14), { at: [-0.34, 0.49, 0] });
      t.into(k, new THREE.Matrix4().makeRotationY(0.15).setPosition(0.02, y + 0.02, z + 0.02));
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#2c4180', '#f2b63c'),
  },
  drum: {
    wall: '#fbeccb', trim: C.white, door: '#c2324a', roof: 'hip', awning: ['#c2324a', C.white],
    topper(k, y, z) {
      // A marching drum, laced with yarn, and two sticks in mid-air.
      const t = new Kit(), R = 0.42;
      t.add('paint', '#c2324a', turned([[0, 0], [R, 0], [R, 0.42], [0, 0.42]], 32, 0.02));
      for (const h of [0.03, 0.39]) t.add('paint', '#f0b540', turned([[R - 0.02, -0.045], [R + 0.045, -0.04], [R + 0.045, 0.04], [R - 0.02, 0.045]], 32, 0.015), { at: [0, h, 0] });
      t.add('linen', '#fffaf0', turned([[0, 0], [R - 0.01, 0], [R - 0.03, 0.03], [0, 0.04]], 30), { at: [0, 0.415, 0] });
      t.add('yarn', C.cream, tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.2832; return v3(Math.cos(a) * (R + 0.02), i % 2 ? 0.34 : 0.08, Math.sin(a) * (R + 0.02)); }), 0.016, 120, 5));
      for (const [x, ry, rz] of [[-0.2, 0.3, 0.75], [0.24, -0.4, -0.7]] as const) {
        const st = new Kit();
        st.add('wood', C.beech, turned([[0, 0], [0.028, 0], [0.02, 0.5], [0, 0.5]], 9));
        st.add('wood', C.oat, ball(0.055, 10, 8), { at: [0, 0, 0] });
        st.into(t, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.35, ry, rz)).setPosition(x * 0.45, 0.6, 0.06));
      }
      t.into(k, new THREE.Matrix4().makeRotationX(0.1).setPosition(0, y - 0.02, z));
    },
    yard: (k) => crate(k, 0.66, 0.78, '#f2b63c', 0.9, -0.2),
  },
  bell: {
    wall: '#f7e3dd', trim: C.white, door: '#4f8f5c', roof: 'gable',
    topper(k, y, z) {
      // A town bell in a wooden frame, tipped as if it has just rung.
      for (const s of [-1, 1]) k.add('wood', C.walnut, block(0.09, 0.94, 0.13, 0.03), { at: [s * 0.44, y + 0.3, z], cross: true });
      k.add('wood', C.walnut, block(1.08, 0.1, 0.17, 0.035), { at: [0, y + 0.78, z] });
      k.add('felt', '#e2694a', cutout(shape([[-0.6, 0], [0.6, 0], [0, 0.26]], 0.04), 0.2, 0.03), { at: [0, y + 0.82, z] });
      const t = new Kit();
      t.add('brass', C.brass, turned([[0, 0], [0.09, -0.01], [0.17, -0.09], [0.21, -0.3], [0.32, -0.46], [0.33, -0.5], [0.28, -0.5], [0, -0.42]], 30));
      t.add('brass', '#f0cd80', new THREE.TorusGeometry(0.225, 0.02, 7, 26), { at: [0, -0.31, 0], rot: [HALF, 0, 0] });
      t.add('brass', '#c79a4a', ball(0.08, 12, 9), { at: [-0.05, -0.54, 0] });
      t.into(k, new THREE.Matrix4().makeRotationZ(0.3).setPosition(0, y + 0.74, z + 0.02));
    },
    yard: (k) => barrel(k, 0.68, 0.74, '#4c5f96', '#e78a94'),
  },
  stars: {
    wall: '#e3d6ea', trim: C.white, door: '#38507d', roof: 'dome', roofColor: '#4c5f96', body: 'round',
    topper(k, y, z) {
      k.add('brass', C.brass, tube([v3(0, y - 0.1, z + 0.1), v3(0.2, y + 0.24, z + 0.3)], 0.1, 6, 14));
      k.add('brass', '#f0cd80', tube([v3(0.2, y + 0.24, z + 0.3), v3(0.3, y + 0.41, z + 0.4)], 0.13, 4, 14));
      k.add('enamel', '#bfe3ea', ball(0.115, 12, 8), { at: [0.3, y + 0.41, z + 0.4], scale: [1, 1, 0.7] });
      for (const [x, dy, r] of [[-0.42, 0.44, 0.17], [-0.12, 0.72, 0.11]] as const) {
        k.add('brass', '#c79a4a', tube([v3(x * 0.5, y - 0.1, z), v3(x, y + dy, z)], 0.012, 4, 5));
        k.add('felt', '#f8d775', cutout(starShape(r, 0.52), 0.04, 0.025), { at: [x, y + dy, z] });
      }
    },
    yard: (k) => barrel(k, 0.72, 0.7, '#4c5f96', '#b596c9'),
  },
  inn: {
    wall: '#fbeed6', trim: '#7b5238', door: '#7d4a78', roof: 'gable',
    topper(k, y, z) {
      // A sleepy moon.
      const outer = Array.from({ length: 15 }, (_, i): [number, number] => { const a = 0.75 + (i / 14) * (Math.PI * 2 - 1.5); return [Math.cos(a) * 0.42, Math.sin(a) * 0.42]; });
      const inner = Array.from({ length: 11 }, (_, i): [number, number] => { const a = 1.12 + (i / 10) * (Math.PI * 2 - 2.24); return [0.17 + Math.cos(a) * 0.3, Math.sin(a) * 0.3]; });
      k.add('felt', '#f8d775', cutout(shape([...outer, ...inner.reverse()], 0.02), 0.12, 0.05), { at: [0.06, y + 0.4, z], rot: [0, 0, 0.35] });
      k.stitch('#8a5a2b', [v3(-0.24, y + 0.41, z + 0.115), v3(-0.2, y + 0.385, z + 0.115), v3(-0.155, y + 0.4, z + 0.115)], { up: v3(0, 0, 1), len: 0.05, gap: 0.01, thick: 0.014 });
      k.add('felt', C.apricot, ball(0.045, 8, 6), { at: [-0.16, y + 0.32, z + 0.11], scale: [1, 0.8, 0.4], shadow: false });
      k.add('felt', '#7d4a78', new THREE.ConeGeometry(0.15, 0.36, 12), { at: [-0.13, y + 0.86, z], rot: [0, 0, 0.45] });
      k.add('cotton', C.white, fluff(4, 2), { at: [-0.24, y + 1.03, z + 0.02], scale: 0.075 });
    },
    yard(k) {
      k.add('wood', C.bark, turned([[0, 0], [0.05, 0], [0.025, 0.06], [0.025, 0.62], [0, 0.62]], 10), { at: [0.76, 0, 0.72] });
      k.add('glow', '#ffd98a', block(0.13, 0.17, 0.13, 0.04), { at: [0.76, 0.7, 0.72] });
      k.add('paint', '#38507d', turned([[0.11, 0], [0.02, 0.09], [0, 0.1]], 10), { at: [0.76, 0.79, 0.72] });
    },
  },
};

const LEAN: Record<string, number> = { fish: 0.6, seeds: 0.6, kites: 0.35, inn: 0.55, socks: 0.3, stars: 0.3, bell: 0.3, elbow: 0.25, tuba: 0.3, slipper: 0.15, sunny: 0.45, rooster: 0.35, cloud: 0.15, dragon: 0.25 };
/** Builds a shop. `level` 0 is newly bought; 1 to 3 are the improvements. */
export function makeShop(id: string, level = 0): Kit {
  const L = LOOKS[id], s = SPACES.find((x) => x.id === id)!, D = DISTRICTS[s.district!];
  const k = new Kit(), w = 1.42, d = 1.0, floors = level >= 2 ? 2 : 1, h = 0.74 * floors + (floors > 1 ? 0.02 : 0);
  const roof = L.roofColor ?? D.color, alt = '#' + new THREE.Color(roof).multiplyScalar(0.72).getHexString();
  // Everything stands on a wooden block, as if it could be picked up.
  k.add('wood', C.beech, block(1.86, 0.1, 1.5, 0.05), { at: [0, -0.02, 0.12] });
  k.add('felt', '#a3c069', cutout(shape([[-0.86, -0.66], [0.86, -0.66], [0.86, 0.68], [-0.86, 0.68]], 0.16), 0.02, 0.015), { at: [0, 0.04, 0.12], rot: [-HALF, 0, 0], shadow: false });
  const base = new Kit();
  let top = h, tz = 0;
  if (L.body === 'round') {
    const r = 0.62;
    base.add('paint', L.wall, turned([[0, 0], [r, 0], [r, h], [0, h]], 32, 0.04), { grime: 0.18 });
    base.add('paint', D.color, turned([[r - 0.02, 0], [r + 0.03, 0.02], [r + 0.03, 0.1], [r - 0.02, 0.12]], 32, 0.02));
    for (const a of [-0.75, 0.75]) windowAt(base, Math.sin(a) * r, 0.4, Math.cos(a) * r, 0.22, 0.28, L.trim, a);
    if (floors > 1) for (const a of [-0.55, 0.55]) windowAt(base, Math.sin(a) * r, 1.14, Math.cos(a) * r, 0.24, 0.28, L.trim, a);
    doorAt(base, 0, r - 0.01, L.door);
    if (L.roof === 'cone') {
      // Only the eaves: the hat does the rest.
      base.add('paint', L.trim, turned([[0, 0], [r + 0.06, 0], [r + 0.06, 0.07], [0, 0.07]], 32, 0.025), { at: [0, h - 0.02, 0] });
      base.add('felt', roof, turned([[r + 0.14, 0], [r + 0.16, 0.03], [r - 0.05, 0.14], [0, 0.2]], 32, 0.03), { at: [0, h + 0.03, 0] });
      top = h + 0.14;
      tz = 0;
    } else if (L.roof === 'dome') {
      base.add('paint', L.trim, turned([[0, 0], [r + 0.06, 0], [r + 0.06, 0.07], [0, 0.07]], 32, 0.025), { at: [0, h - 0.02, 0] });
      base.add('felt', roof, new THREE.SphereGeometry(r, 28, 12, 0, 6.2832, 0, HALF), { at: [0, h + 0.04, 0], scale: [1, 0.86, 1] });
      for (let i = 0; i < 8; i++) base.stitch('#d9d4ec', Array.from({ length: 7 }, (_, j) => { const e = (j / 6) * 1.35, a = (i / 8) * 6.2832; return v3(Math.cos(a) * Math.cos(e) * r * 1.012, h + 0.04 + Math.sin(e) * r * 0.872, Math.sin(a) * Math.cos(e) * r * 1.012); }), { up: v3(Math.cos((i / 8) * 6.2832), 0.6, Math.sin((i / 8) * 6.2832)), len: 0.08, gap: 0.06, thick: 0.014 });
      top = h + 0.5;
      tz = 0.1;
    } else {
      // A straw skep: coils of yarn.
      const n = 8;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1), rr = 0.75 * Math.cos(t * 1.32);
        base.add('yarn', i % 2 ? roof : '#d99c35', new THREE.TorusGeometry(Math.max(0.05, rr), 0.082, 8, 30), { at: [0, h + 0.02 + Math.sin(t * 1.4) * 0.74, 0], rot: [HALF, 0, 0] });
      }
      base.add('yarn', '#d99c35', ball(0.6, 20, 12), { at: [0, h - 0.02, 0], scale: [1.1, 1.2, 1.1] });
      top = h + 0.42;
      tz = 0;
    }
  } else {
    base.add('paint', L.wall, block(w, h, d, 0.06), { at: [0, h / 2, 0], grime: 0.18 });
    base.add('paint', D.color, block(w + 0.05, 0.12, d + 0.05, 0.03), { at: [0, 0.07, 0] });
    for (const x of [-0.42, 0.42]) windowAt(base, x, 0.4, d / 2, 0.28, 0.3, L.trim);
    doorAt(base, 0, d / 2, L.door);
    if (floors > 1) {
      base.add('paint', L.trim, block(w + 0.06, 0.06, d + 0.06, 0.025), { at: [0, 0.76, 0] });
      for (const x of [-0.42, 0, 0.42]) windowAt(base, x, 1.14, d / 2, 0.24, 0.3, L.trim);
    }
    if (L.awning) awningAt(base, 0, 0.72, d / 2 + 0.02, w * 0.94, ...L.awning);
    if (L.roof === 'gable') {
      gable(base, w, d, h - 0.02, 0.5, roof, alt, L.wall);
      top = h + 0.36;
      tz = 0.12;
    } else if (L.roof === 'hip') {
      // Four felt slopes over a wooden pyramid.
      const H = 0.44, W = w / 2 + 0.13, Dp = d / 2 + 0.13, tw = 0.36, td = 0.12;
      const slope = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, e: THREE.Vector3) => {
        const g = new THREE.BufferGeometry(), pos: number[] = [], S = 6;
        const at = (u: number, v: number) => { const p = a.clone().lerp(b, u).lerp(e.clone().lerp(c, u), v); p.y += Math.sin(v * Math.PI) * -0.035; return p.toArray(); };
        for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) pos.push(...at((i + x) / S, (j + y) / S));
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1), 2));
        g.computeVertexNormals();
        return g;
      };
      const P = [v3(-W, h, Dp), v3(W, h, Dp), v3(W, h, -Dp), v3(-W, h, -Dp)], T = [v3(-tw, h + H, td), v3(tw, h + H, td), v3(tw, h + H, -td), v3(-tw, h + H, -td)];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        base.add('felt', i % 2 ? alt : roof, slope(P[i], P[j], T[j], T[i]));
        base.add('yarn', C.cream, tube([P[i], T[i]], 0.026, 4, 6));
        base.stitch('#fff3dc', [P[i].clone().lerp(P[j], 0.07).add(v3(0, 0.05, 0)), P[j].clone().lerp(P[i], 0.07).add(v3(0, 0.05, 0))].map((p) => p.lerp(v3(0, h + H, 0), 0.08).add(v3(0, 0.02, 0))), { up: v3(0, 0.7, i === 0 ? 0.7 : 0), len: 0.09, gap: 0.06, thick: 0.017 });
      }
      base.add('felt', roof, block(W * 2, 0.05, Dp * 2, 0.025), { at: [0, h - 0.01, 0] });
      base.add('paint', L.trim, block(tw * 2 + 0.1, 0.07, td * 2 + 0.16, 0.03), { at: [0, h + H, 0] });
      top = h + H + 0.06;
      tz = 0;
    } else if (L.roof === 'hull') {
      // An old boat, turned over and used as a roof.
      const g = new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, HALF);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.abs(x);
        p.setXYZ(i, x * 1.02, y * 0.62 + t * t * 0.08, z * 0.68 * (1 - t * t * 0.35));
      }
      g.computeVertexNormals();
      base.add('paint', '#5fa7ba', g, { at: [0, h - 0.03, 0], wear: 0.18 });
      base.add('paint', C.white, block(1.7, 0.07, 0.07, 0.03), { at: [0, h + 0.6, 0] });
      for (const z of [0.26, 0.46]) base.add('paint', C.white, tube(Array.from({ length: 9 }, (_, i) => { const x = -0.92 + i * 0.23, t = x / 1.02, zz = z * (1 - t * t * 0.55); return v3(x, h - 0.03 + 0.62 * Math.sqrt(Math.max(0, 1 - t * t - Math.pow(zz / (0.68 * (1 - t * t * 0.35)), 2))) + t * t * 0.08, zz); }), 0.02, 24, 6));
      base.add('wood', C.beech, turned([[0, 0], [0.03, 0], [0.022, 0.6], [0, 0.62]], 10), { at: [0.1, h + 0.5, 0.1] });
      base.add('linen', '#fff6e2', cutout(shape([[0.04, 0.12], [0.5, 0.14], [0.06, 0.58]], 0.03), 0.02, 0.01), { at: [0.1, h + 0.5, 0.1] });
      base.add('linen', '#e8674c', cutout(shape([[-0.04, 0.16], [-0.36, 0.16], [-0.05, 0.5]], 0.03), 0.02, 0.01), { at: [0.1, h + 0.5, 0.1] });
      top = h + 0.6;
    }
  }
  // Flat signs lean back a little, so they face whoever is sitting at the table.
  const sign = new Kit(), lean = LEAN[id] ?? 0;
  L.topper(sign, 0, 0);
  sign.into(base, new THREE.Matrix4().makeRotationX(-lean).setPosition(0, top, tz));
  L.yard?.(base);
  if (level >= 1) {
    // Window boxes and a chimney.
    for (const x of L.body === 'round' ? [] : [-0.42, 0.42]) {
      base.add('wood', C.walnut, block(0.34, 0.08, 0.1, 0.02), { at: [x, 0.2, d / 2 + 0.07] });
      for (let i = 0; i < 4; i++) base.add('felt', ['#e8674c', '#fff6e2', '#f2b63c', '#e78a94'][i], ball(0.045, 8, 6), { at: [x - 0.12 + i * 0.08, 0.27, d / 2 + 0.09] });
    }
    base.add('paint', '#c98a6a', block(0.2, 0.5, 0.2, 0.03), { at: [-0.5, top + 0.02, -0.2] });
    base.add('paint', L.trim, block(0.25, 0.06, 0.25, 0.025), { at: [-0.5, top + 0.28, -0.2] });
  }
  if (level >= 3) {
    for (const s of [-1, 1]) base.add('wood', C.beech, turned([[0, 0], [0.028, 0], [0.028, 1.5], [0.05, 1.54], [0, 1.6]], 10), { at: [s * 0.84, 0, 0.72] });
    const line = [v3(-0.84, 1.5, 0.72), v3(0, 1.18, 0.78), v3(0.84, 1.5, 0.72)], c = new THREE.CatmullRomCurve3(line);
    base.add('yarn', C.cream, tube(c, 0.012, 20, 5));
    for (let i = 0; i < 9; i++) {
      const p = c.getPoint((i + 0.5) / 9);
      base.add('felt', ['#e8674c', '#f2b63c', '#63b3bd', '#fff6e2'][i % 4], cutout(shape([[-0.08, 0], [0.08, 0], [0, -0.19]], 0.02), 0.012, 0.008), { at: [p.x, p.y, p.z] });
    }
  }
  base.into(k, new THREE.Matrix4().makeTranslation(0, 0.05, -0.06));
  return k;
}

/** A pom-pom or stuffed-felt tree on a turned trunk. */
export function tree(k: Kit, x: number, z: number, s: number, color: string, kind: 'pom' | 'cone' | 'puff', seed = 1) {
  const t = new Kit();
  t.add('wood', C.bark, turned([[0, 0], [0.13, 0], [0.09, 0.08], [0.07, 0.42], [0, 0.42]], 12), { cross: true });
  if (kind === 'pom') t.add('yarn', color, pom(190, seed), { at: [0, 0.78, 0], scale: 0.5 });
  else if (kind === 'cone') {
    const tones = [color, '#' + new THREE.Color(color).offsetHSL(0, 0, 0.05).getHexString(), color];
    for (let i = 0; i < 3; i++) t.add('felt', tones[i], turned([[0.5 - i * 0.12, 0], [0.52 - i * 0.12, 0.04], [0.2 - i * 0.06, 0.36], [0.02, 0.52]], 18, 0.03), { at: [0, 0.28 + i * 0.32, 0] });
  } else {
    // Three stuffed felt balls sewn together, with knots of thread for blossom.
    const light = '#' + new THREE.Color(color).offsetHSL(0, 0, 0.06).getHexString(), r = new Rng(seed);
    for (const [bx, by, bz, br, c] of [[0, 0.8, 0, 0.44, color], [0.3, 0.6, 0.16, 0.3, light], [-0.3, 0.62, 0.12, 0.32, light]] as const) {
      t.add('felt', c, ball(br, 20, 14), { at: [bx, by, bz], scale: [1, 0.92, 1] });
      for (let i = 0; i < 7; i++) {
        const a = r.range(-0.6, 3.7), e = r.range(0.1, 1.3);
        t.add('yarn', i % 3 ? '#fff3dc' : '#f4b9b4', ball(0.035, 6, 5), { at: [bx + Math.cos(a) * Math.cos(e) * br, by + Math.sin(e) * br * 0.92, bz + Math.sin(a) * Math.cos(e) * br], shadow: false });
      }
    }
  }
  t.into(k, new THREE.Matrix4().compose(v3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), seed), v3(s, s, s)));
}
