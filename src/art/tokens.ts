import * as THREE from 'three';
import { Kit, block, turned } from './geo.ts';
import { FONT } from './lettering.ts';

/** Where the pips sit on each face, and which way that face points when the die is at rest. */
const SPOTS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const Q = Math.PI / 2;
const FACE: Record<number, [number, number, number]> = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [Q, 0, 0], 5: [-Q, 0, 0], 3: [0, 0, Q], 4: [0, 0, -Q] };
/** Turns the die so that face `n` is on top. */
export const faceUp = (n: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...FACE[n])).invert();
export function makeDie(up = 1, size = 0.72) {
  const k = new Kit(), h = size / 2;
  k.add('wood', '#f0d3a2', block(size, size, size, size * 0.17, 3));
  for (let n = 1; n <= 6; n++) {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...FACE[n]));
    for (const [a, b] of SPOTS[n]) {
      const p = new Kit();
      p.add('enamel', n === 1 ? '#c2324a' : '#4a2a20', turned([[0, 0], [size * (n === 1 ? 0.13 : 0.09), 0], [size * (n === 1 ? 0.11 : 0.075), 0.012], [0, 0.004]], 16, 0.004), { at: [a * size * 0.24, h - 0.004, b * size * 0.24], shadow: false });
      p.into(k, e);
    }
  }
  const g = k.build(), o = new THREE.Group();
  g.quaternion.copy(faceUp(up));
  o.add(g);
  return o;
}

const faces = new Map<number, THREE.Material>();
/** The number on a coin, burnt into the wood. */
export function burnt(n: number) {
  let m = faces.get(n);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.strokeStyle = x.fillStyle = '#5e3216';
  x.lineWidth = 5;
  x.beginPath();
  x.arc(64, 64, 54, 0, 7);
  x.stroke();
  if (n > 0) {
    x.font = `700 ${n > 9 ? 74 : 88}px ${FONT}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n), 63, 69);
  } else if (n === 0) {
    // The town's mark, for a penny that means money in general: a little house with a door.
    x.lineJoin = 'round';
    x.lineWidth = 9;
    x.stroke(new Path2D('M64 30L98 60H88V92H40V60H30Z'));
    x.fill(new Path2D('M56 92V72Q64 62 72 72V92Z'));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  faces.set(n, (m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  return m;
}
const RIM: Record<number, string> = { 1: '#e3b57a', 5: '#e2694a', 10: '#3f8fa6' };
/** A turned wooden coin. Fives and tens have a painted rim, so they can be told apart without reading. */
export function makePenny(n: number, r = 0.36, plain = false) {
  const g = new THREE.Group(), k = new Kit(), t = r * 0.33;
  k.add('wood', '#e3b57a', turned([[0, 0], [r * 0.94, 0], [r, t * 0.25], [r, t * 0.75], [r * 0.94, t], [0, t]], 34, 0.02));
  if (!plain && n > 1 && RIM[n]) k.add('paint', RIM[n], turned([[r * 0.86, -0.002], [r * 1.05, 0.0], [r * 1.07, t * 0.5], [r * 1.05, t], [r * 0.9, t + 0.012], [r * 0.86, t]], 34, 0.015));
  g.add(k.build());
  const f = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 30).rotateX(-Math.PI / 2), burnt(n));
  f.position.y = t + 0.004;
  f.receiveShadow = true;
  g.add(f);
  return g;
}
