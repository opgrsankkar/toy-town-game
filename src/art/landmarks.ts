import * as THREE from 'three';
import type { SpaceKind } from '../shared/town.ts';
import { Kit, ball, block, cutout, flatUv, oval, shape, tube, turned, v3 } from './geo.ts';
import { C } from './materials.ts';
import { tree } from './shops.ts';

const HALF = Math.PI / 2;
const lay = { rot: [-HALF, 0, 0] as [number, number, number] };
const wobble = (rx: number, rz: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, k = 1 + 0.05 * (Math.sin(a * 2 + 1) * 0.6 + Math.sin(a * 3 + 4) * 0.4); return [Math.cos(a) * rx * k, Math.sin(a) * rz * k]; });

/** What stands beside the special patches. The mill's sails come apart from it, so they can turn. */
export function landmark(kind: SpaceKind): { kit: Kit; sails?: Kit } {
  const t = new Kit();
  let sails: Kit | undefined;
  if (kind === 'gate') {
    // Two painted towers and a bunting arch: the way into town.
    for (const e of [-1, 1]) {
      t.add('paint', '#f3dcb4', turned([[0, 0], [0.34, 0], [0.3, 0.12], [0.28, 1.15], [0.34, 1.2], [0.34, 1.32], [0, 1.32]], 24, 0.03), { at: [e * 0.82, 0, 0], grime: 0.15 });
      t.add('felt', '#e2694a', turned([[0.4, 0], [0.37, 0.05], [0.18, 0.42], [0, 0.62]], 22, 0.03), { at: [e * 0.82, 1.3, 0] });
      t.add('brass', C.brass, ball(0.065, 10, 8), { at: [e * 0.82, 1.95, 0] });
      t.add('glow', '#ffd98a', cutout(shape([[-0.07, -0.1], [0.07, -0.1], [0.07, 0.06], [0, 0.13], [-0.07, 0.06]], 0.03), 0.02, 0.01), { at: [e * 0.82, 0.82, 0.29] });
    }
    t.add('wood', C.walnut, tube([v3(-0.82, 0.98, 0), v3(0, 1.36, 0), v3(0.82, 0.98, 0)], 0.075, 24, 9));
    for (let n = 0; n < 7; n++) t.add('felt', ['#f2b63c', '#fff6e2', '#63b3bd', '#e8674c'][n % 4], cutout(shape([[-0.075, 0], [0.075, 0], [0, -0.2]], 0.02), 0.015, 0.01), { at: [-0.45 + n * 0.15, 1.24 - Math.abs(n - 3) * 0.035, 0.1] });
  } else if (kind === 'post') {
    t.add('paint', '#3e7fae', turned([[0, 0], [0.36, 0], [0.36, 0.1], [0.3, 0.14], [0.3, 0.95], [0.38, 0.98], [0.38, 1.06], [0.22, 1.22], [0, 1.26]], 26, 0.03), { at: [0, 0, 0] });
    t.add('paint', C.cream, turned([[0.29, 0], [0.315, 0.01], [0.315, 0.08], [0.29, 0.09]], 26, 0.01), { at: [0, 0.6, 0] });
    t.add('enamel', '#2b2430', block(0.34, 0.055, 0.05, 0.02), { at: [0, 0.82, 0.285] });
    const env = new Kit();
    env.add('paper', '#fffaf0', block(0.36, 0.25, 0.035, 0.015));
    env.stitch('#e8674c', [v3(-0.16, 0.1, 0.022), v3(0, -0.02, 0.022), v3(0.16, 0.1, 0.022)], { up: v3(0, 0, 1), len: 0.05, gap: 0.03, thick: 0.01 });
    env.into(t, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.5, 0.1, 0.12)).setPosition(0.03, 0.9, 0.36));
    for (const [a, b, r] of [[-0.42, 0.16, 0.4], [-0.36, 0.1, -0.3]] as const) t.add('paper', '#f3e3c0', block(0.42, 0.24, 0.32, 0.04), { at: [a - (r > 0 ? 0 : 0.08), r > 0 ? 0.12 : 0.36, b], rot: [0, r, 0] });
    t.add('yarn', '#e8674c', block(0.43, 0.25, 0.035, 0.01), { at: [-0.42, 0.12, 0.16], rot: [0, 0.4, 0] });
  } else if (kind === 'well') {
    t.add('paint', '#d9cdbd', turned([[0.32, 0.5], [0.32, 0.08], [0, 0.08]], 24));
    for (let r = 0; r < 3; r++) for (let n = 0; n < 12; n++) {
      const a = ((n + (r % 2) / 2) / 12) * 6.2832;
      t.add('paint', ['#cbbfae', '#ddd2c2', '#b9ad9f'][(n * 5 + r) % 3], block(0.27, 0.17, 0.16, 0.05), { at: [Math.cos(a) * 0.5, 0.09 + r * 0.17, Math.sin(a) * 0.5], rot: [0, -a + HALF, 0] });
    }
    t.add('enamel', '#4d9fb3', new THREE.CircleGeometry(0.42, 24).rotateX(-HALF), { at: [0, 0.4, 0] });
    for (const e of [-1, 1]) t.add('wood', C.walnut, block(0.09, 1.2, 0.09, 0.03), { at: [e * 0.5, 0.6, 0], cross: true });
    t.add('wood', C.beech, tube([v3(-0.55, 0.98, 0), v3(0.62, 0.98, 0)], 0.04, 4, 8));
    t.add('felt', '#e2694a', block(1.35, 0.05, 0.6, 0.025), { at: [0, 1.32, 0.23], rot: [0.62, 0, 0] });
    t.add('felt', '#c4523a', block(1.35, 0.05, 0.6, 0.025), { at: [0, 1.32, -0.23], rot: [-0.62, 0, 0] });
    t.stitch('#fff3dc', [v3(-0.62, 1.19, 0.47), v3(0.62, 1.19, 0.47)], { up: v3(0, 0.8, 0.6), thick: 0.02 });
    t.add('yarn', '#e6c58e', tube([v3(0, 0.98, 0), v3(0, 0.72, 0)], 0.02, 2, 6));
    t.add('wood', C.beech, turned([[0, 0], [0.09, 0], [0.12, 0.17], [0.1, 0.17], [0, 0.12]], 14), { at: [0, 0.56, 0] });
  } else if (kind === 'toll') {
    t.add('felt', '#63b3bd', cutout(shape(wobble(1.05, 0.62, 24), 0.15), 0.02, 0.015), { ...lay, at: [0, 0.02, 0] });
    for (let r = 0; r < 3; r++) t.stitch('#dff1f0', Array.from({ length: 7 }, (_, n) => v3(-0.7 + n * 0.23, 0.05, -0.32 + r * 0.32 + (n % 2) * 0.05)), { len: 0.12, gap: 0.12, thick: 0.014 });
    for (let n = 0; n < 9; n++) {
      const a = (n / 8 - 0.5) * 2;
      t.add('wood', n % 2 ? C.beech : '#cf9f66', block(0.21, 0.07, 0.72, 0.025), { at: [a * 0.86, 0.42 - a * a * 0.34, 0], rot: [0, 0, -a * 0.72], cross: true });
    }
    for (const e of [-1, 1]) {
      t.add('paint', '#e2694a', tube([v3(-0.9, 0.36, e * 0.36), v3(-0.45, 0.66, e * 0.36), v3(0, 0.76, e * 0.36), v3(0.45, 0.66, e * 0.36), v3(0.9, 0.36, e * 0.36)], 0.045, 24, 8));
      for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) t.add('paint', C.cream, turned([[0, 0], [0.035, 0], [0.035, 0.38], [0, 0.38]], 10), { at: [a, 0.38 - a * a * 0.36, e * 0.36] });
    }
  } else if (kind === 'rest') {
    const n = 6, u = 0.24;
    for (let a = 0; a < n; a++) for (let b = 0; b < n - 1; b++) t.add('linen', a % 2 && b % 2 ? '#d8553f' : a % 2 || b % 2 ? '#eda590' : '#fff6e6', flatUv(new THREE.PlaneGeometry(u, u).rotateX(-HALF)), { at: [(a - 2.5) * u, 0.05 + ((a * b) % 3) * 0.004, (b - 2) * u], shadow: false });
    t.add('wood', '#c48c4f', block(0.46, 0.26, 0.32, 0.07), { at: [0.3, 0.2, -0.22], rot: [0, -0.35, 0] });
    t.add('wood', C.walnut, tube([v3(0.12, 0.3, -0.16), v3(0.2, 0.56, -0.2), v3(0.4, 0.56, -0.28), v3(0.48, 0.3, -0.3)], 0.026, 14, 7));
    t.add('paint', '#fff9ec', turned([[0, 0], [0.17, 0.01], [0.19, 0.035], [0, 0.03]], 20, 0.01), { at: [-0.3, 0.07, 0.12] });
    t.add('enamel', '#d23f36', ball(0.07, 12, 9), { at: [-0.32, 0.14, 0.1] });
    t.add('enamel', '#d23f36', ball(0.06, 12, 9), { at: [-0.23, 0.13, 0.16] });
    t.add('paint', '#63b3bd', turned([[0, 0], [0.07, 0], [0.085, 0.14], [0.07, 0.14], [0, 0.1]], 14, 0.01), { at: [0.12, 0.07, 0.3] });
    tree(t, -0.95, -0.5, 1.15, '#6f9d45', 'puff', 5);
  } else {
    t.add('wood', C.beech, turned([[0, 0], [0.78, 0], [0.78, 0.08], [0, 0.08]], 28, 0.03));
    t.add('paint', '#fbf0d8', turned([[0, 0.06], [0.56, 0.06], [0.36, 1.42], [0, 1.42]], 26, 0.03), { grime: 0.2 });
    t.add('paint', '#3e8f9f', turned([[0.37, 0], [0.46, 0.01], [0.45, 0.09], [0.36, 0.1]], 26, 0.02), { at: [0, 1.38, 0] });
    t.add('felt', '#e2694a', turned([[0.44, 0], [0.4, 0.16], [0.24, 0.38], [0, 0.48]], 24, 0.03), { at: [0, 1.46, 0] });
    t.add('paint', '#e2694a', cutout(shape([[-0.13, 0], [0.13, 0], [0.13, 0.28], [0.07, 0.4], [-0.07, 0.4], [-0.13, 0.28]], 0.04), 0.04, 0.012), { at: [0, 0.09, 0.545], rot: [-0.14, 0, 0] });
    t.add('glow', '#ffe2a6', cutout(shape(oval(0.09)), 0.03, 0.01), { at: [0, 0.82, 0.455], rot: [-0.14, 0, 0] });
    sails = new Kit();
    const s = sails;
    s.add('brass', C.brass, ball(0.085, 12, 9), { at: [0, 0, 0.06] });
    for (let i = 0; i < 4; i++) {
      const b = new Kit();
      b.add('wood', C.walnut, block(0.05, 1.14, 0.04, 0.015), { at: [0, 0.57, 0], cross: true });
      b.add('linen', i % 2 ? '#fff3da' : '#f2b63c', cutout(shape([[0.02, 0.24], [0.3, 0.3], [0.33, 1.06], [0.02, 1.1]], 0.04), 0.012, 0.008), { at: [0, 0, 0.012], rot: [0, 0.16, 0] });
      for (let r = 0; r < 4; r++) b.add('wood', C.beech, block(0.3, 0.024, 0.024, 0.008, 1), { at: [0.16, 0.36 + r * 0.22, 0.03], rot: [0, 0.16, 0] });
      b.into(s, new THREE.Matrix4().makeRotationZ(i * HALF));
    }
  }
  return { kit: t, sails };
}
