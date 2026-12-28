import * as THREE from 'three';
import type { PieceId } from '../shared/town.ts';
import { pieceOf } from '../shared/town.ts';
import { Kit, ball, block, cutout, fluff, oval, shape, tube, turned, v3 } from './geo.ts';
import { C } from './materials.ts';

type Maker = (k: Kit, color: string, dark: string) => void;
const eyes = (k: Kit, x: number, y: number, z: number, r = 0.055) => {
  for (const s of [-1, 1]) {
    k.add('enamel', '#2a1d20', ball(r, 12, 9), { at: [s * x, y, z] });
    k.add('enamel', '#ffffff', ball(r * 0.34, 6, 5), { at: [s * x - r * 0.3, y + r * 0.4, z + r * 0.8], shadow: false });
  }
};
const cheeks = (k: Kit, x: number, y: number, z: number, color = '#f0847a') => {
  for (const s of [-1, 1]) k.add('felt', color, ball(0.07, 10, 6), { at: [s * x, y, z], scale: [1, 0.75, 0.35], shadow: false });
};
const wheel = (k: Kit, x: number, y: number, z: number, r: number, color: string) => {
  k.add('paint', color, turned([[0, -0.05], [r, -0.05], [r, 0.05], [0, 0.05]], 20, 0.025), { at: [x, y, z], rot: [Math.PI / 2, 0, 0] });
  k.add('wood', C.beech, turned([[0, 0], [r * 0.4, 0], [r * 0.4, 0.04], [0, 0.05]], 12, 0.015), { at: [x, y, z + 0.045], rot: [Math.PI / 2, 0, 0] });
};

const makers: Record<PieceId, Maker> = {
  fox(k, c) {
    k.add('paint', c, turned([[0, 0], [0.36, 0], [0.39, 0.1], [0.36, 0.35], [0.24, 0.62], [0.16, 0.7], [0, 0.7]]), { at: [0, 0.16, 0], grime: 0.12 });
    k.add('felt', C.cream, ball(0.26, 16, 12), { at: [0, 0.47, 0.17], scale: [0.86, 1.05, 0.62] });
    // Head: a wide egg with a long snout.
    k.add('paint', c, ball(0.34, 20, 14), { at: [0, 1.02, 0], scale: [1.12, 0.92, 0.95], wear: 0.1 });
    k.add('felt', C.white, ball(0.2, 14, 10), { at: [0, 0.94, 0.24], scale: [1.25, 0.7, 0.95] });
    k.add('enamel', '#33211f', ball(0.062, 12, 8), { at: [0, 0.985, 0.43], scale: [1.25, 0.9, 0.9] });
    eyes(k, 0.155, 1.09, 0.285, 0.05);
    for (const s of [-1, 1]) {
      const ear = shape([[-0.16, 0], [0.16, 0], [0.02 * s, 0.38]], 0.06);
      k.add('felt', c, cutout(ear, 0.06, 0.025), { at: [s * 0.22, 1.22, -0.02], rot: [-0.12, 0, -s * 0.2] });
      k.add('felt', '#4a2c26', cutout(shape([[-0.09, 0], [0.09, 0], [0.01 * s, 0.24]], 0.04), 0.02, 0.01), { at: [s * 0.22, 1.25, 0.035], rot: [-0.12, 0, -s * 0.2] });
    }
    // Tail curls round the side.
    const tail = (a: number, r: number) => v3(0.34 + Math.sin(a) * 0.3, 0.28 + a * 0.27, -0.12 - Math.cos(a) * r);
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * 2.1, p = tail(a, 0.16), r = 0.1 + Math.sin((i / 6) * Math.PI * 0.8 + 0.35) * 0.13;
      k.add('felt', i > 4 ? C.white : c, ball(r, 12, 9), { at: [p.x, p.y, p.z] });
    }
    k.add('wool', C.deep, new THREE.TorusGeometry(0.2, 0.075, 8, 20), { at: [0, 0.76, 0.02], rot: [Math.PI / 2, 0, 0] });
    k.add('wool', C.deep, cutout(shape([[-0.07, 0], [0.07, 0], [0.08, -0.34], [-0.08, -0.34]], 0.03), 0.04, 0.02), { at: [-0.17, 0.74, 0.27], rot: [0.12, -0.3, 0.12] });
  },
  whale(k, c) {
    k.add('paint', c, ball(0.5, 24, 16), { at: [0.05, 0.72, 0], scale: [1.18, 0.86, 0.86], wear: 0.12 });
    k.add('felt', C.white, ball(0.47, 20, 14), { at: [0.03, 0.62, 0.01], scale: [1.13, 0.78, 0.86] });
    // The tail sticks up behind, split like two leaves.
    k.add('paint', c, tube([v3(-0.38, 0.78, 0), v3(-0.66, 0.86, 0), v3(-0.78, 1.12, 0)], 0.13, 14, 10));
    for (const s of [-1, 1]) k.add('felt', c, cutout(shape([[0, -0.06], [0.2, 0.02], [0.4, 0.26], [0.12, 0.24], [0, 0.1]], 0.05), 0.07, 0.03), { at: [-0.79, 1.12, 0], rot: [0, s > 0 ? 0.55 : Math.PI - 0.55, 0] });
    k.add('felt', c, cutout(shape(oval(0.2, 0.11)), 0.05, 0.025), { at: [0.02, 0.56, 0.43], rot: [0.5, 0, -0.5] });
    for (const s of [1]) {
      k.add('enamel', '#2a1d20', ball(0.06, 12, 9), { at: [0.36, 0.8, s * 0.335] });
      k.add('enamel', '#fff', ball(0.022, 6, 5), { at: [0.34, 0.825, s * 0.385], shadow: false });
    }
    k.add('felt', '#f0847a', ball(0.07, 10, 6), { at: [0.43, 0.67, 0.31], scale: [0.9, 0.7, 0.4], shadow: false });
    k.stitch('#28406b', [v3(0.62, 0.62, 0.12), v3(0.58, 0.585, 0.24), v3(0.5, 0.57, 0.335), v3(0.4, 0.585, 0.385)], { up: v3(0.6, 0.1, 0.8), len: 0.06, gap: 0.035, thick: 0.016 });
    for (const [x, y, r] of [[0.1, 1.24, 0.1], [0.02, 1.38, 0.13], [0.2, 1.4, 0.12], [0.1, 1.5, 0.12]] as const) k.add('cotton', '#ffffff', fluff(x * 90 + 3, 2), { at: [x, y, 0], scale: r });
    k.add('wood', C.walnut, block(0.86, 0.08, 0.3, 0.03), { at: [0.02, 0.29, 0] });
    for (const x of [-0.28, 0.34]) for (const z of [-0.2, 0.2]) wheel(k, x, 0.27, z + Math.sign(z) * 0.1, 0.16, C.honey);
  },
  toadstool(k, c) {
    k.add('wood', '#f3dfbd', turned([[0, 0], [0.33, 0], [0.34, 0.14], [0.24, 0.42], [0.23, 0.72], [0, 0.74]]), { at: [0, 0.16, 0], cross: true });
    k.add('felt', '#f7ead2', turned([[0, 0], [0.5, 0.05], [0.56, 0.1], [0, 0.16]], 28), { at: [0, 0.74, 0] });
    k.add('paint', c, turned([[0.57, 0], [0.615, 0.1], [0.56, 0.3], [0.4, 0.5], [0.2, 0.61], [0, 0.64]], 30), { at: [0, 0.8, 0] });
    const dot = (a: number, e: number, r: number) => {
      const n = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n));
      k.add('felt', C.white, cutout(shape(oval(r)), 0.02, 0.018), { at: [n.x * 0.585, 0.87 + n.y * 0.555, n.z * 0.585], rot: [q.x, q.y, q.z], shadow: false });
    };
    for (const [a, e, r] of [[1.75, 0.55, 0.13], [0.75, 0.42, 0.1], [2.75, 0.38, 0.1], [1.2, 1.12, 0.1], [2.5, 1.05, 0.08], [4, 0.5, 0.11], [5.5, 0.6, 0.12]] as const) dot(a, e, r);
    // A front door and a round window: somebody lives here.
    k.add('paint', '#5b7fa6', cutout(shape([[-0.1, 0], [0.1, 0], [0.1, 0.2], [0.06, 0.3], [-0.06, 0.3], [-0.1, 0.2]], 0.03), 0.04, 0.012), { at: [0.03, 0.2, 0.285], rot: [-0.15, 0.08, 0] });
    k.add('brass', C.brass, ball(0.022, 8, 6), { at: [0.085, 0.33, 0.33], shadow: false });
    k.add('glow', '#ffd98a', cutout(shape(oval(0.06)), 0.02, 0.01), { at: [-0.03, 0.62, 0.235], shadow: false });
  },
  cactus(k, c) {
    k.add('paint', '#cf7a50', turned([[0, 0], [0.27, 0], [0.35, 0.34], [0.4, 0.34], [0.41, 0.46], [0.34, 0.46], [0.3, 0.4], [0, 0.4]]), { at: [0, 0.15, 0], grime: 0.15 });
    k.stitch(C.cream, oval(0.355, 0.355, 24).map(([x, z]) => v3(x, 0.4, z)), { closed: true, up: v3(0, 0.3, 1), len: 0.09, gap: 0.07, thick: 0.018 });
    const limb = (h: number, r: number): [number, number][] => [[0, 0], [r * 0.92, 0], [r, h * 0.4], [r * 0.94, h * 0.72], [r * 0.66, h * 0.93], [0, h]];
    k.add('wool', c, turned(limb(0.86, 0.26), 20), { at: [0, 0.5, 0] });
    k.add('wool', c, tube([v3(0.2, 0.83, 0), v3(0.42, 0.84, 0), v3(0.46, 1.02, 0)], 0.105, 12, 10));
    k.add('wool', c, ball(0.112, 12, 8), { at: [0.462, 1.06, 0], scale: [1, 1.3, 1] });
    k.add('wool', c, tube([v3(-0.2, 0.95, 0), v3(-0.38, 0.96, 0), v3(-0.42, 1.12, 0)], 0.095, 12, 10));
    k.add('wool', c, ball(0.1, 12, 8), { at: [-0.422, 1.15, 0], scale: [1, 1.3, 1] });
    for (let i = 0; i < 24; i++) {
      const a = i * 2.399, y = 0.62 + ((i * 0.37) % 1) * 0.6, r = 0.262 * (y > 1.08 ? 0.86 : 1);
      if (Math.sin(a) > 0.72 && y > 0.78 && y < 1.08) continue;
      for (const t of [-0.5, 0.5]) k.add('yarn', C.cream, block(0.012, 0.085, 0.012, 0.005, 1), { at: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [0, -a, t], shadow: false });
    }
    eyes(k, 0.1, 0.96, 0.235, 0.045);
    cheeks(k, 0.17, 0.88, 0.2);
    k.stitch('#24401c', [v3(-0.045, 0.885, 0.262), v3(0, 0.865, 0.268), v3(0.045, 0.885, 0.262)], { up: v3(0, 0, 1), len: 0.05, gap: 0.01, thick: 0.013 });
    for (let i = 0; i < 6; i++) k.add('felt', '#f2789a', cutout(shape(oval(0.095, 0.055)), 0.02, 0.012), { at: [Math.cos((i / 6) * 6.283) * 0.09, 1.39, Math.sin((i / 6) * 6.283) * 0.09], rot: [-Math.PI / 2 + 0.4 * Math.sin((i / 6) * 6.283), 0.4 * Math.cos((i / 6) * 6.283), (-i / 6) * 6.283] });
    k.add('felt', C.butter, ball(0.055, 10, 8), { at: [0, 1.42, 0] });
  },
  balloon(k, c) {
    // Eight gores of cloth, sewn edge to edge.
    const prof: [number, number][] = [[0.1, 0], [0.26, 0.17], [0.44, 0.42], [0.5, 0.65], [0.43, 0.88], [0.24, 1.04], [0, 1.09]];
    const curve = new THREE.CatmullRomCurve3(prof.map(([x, y]) => v3(x, y, 0)));
    const pr = curve.getPoints(16);
    for (let g = 0; g < 8; g++) {
      const pos: number[] = [], uv: number[] = [], S = 5;
      const at = (i: number, j: number) => {
        const u = j / S, a = ((g + u) / 8) * Math.PI * 2 + 0.2, puff = 1 + Math.sin(u * Math.PI) * 0.09;
        return [Math.cos(a) * pr[i].x * puff, pr[i].y, Math.sin(a) * pr[i].x * puff];
      };
      for (let i = 0; i < 16; i++) for (let j = 0; j < S; j++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) {
        pos.push(...at(i + x, j + y));
        uv.push((j + y) / S * 0.4, pr[i + x].y);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      k.add('felt', [c, C.white, '#e8674c', C.white][g % 4], geo, { at: [0, 0.68, 0] });
      const a = (g / 8) * Math.PI * 2 + 0.2;
      k.stitch('#fff7e4', pr.slice(1).map((p) => v3(Math.cos(a) * p.x * 1.02, p.y + 0.68, Math.sin(a) * p.x * 1.02)), { up: v3(Math.cos(a), 0.1, Math.sin(a)), len: 0.07, gap: 0.05, thick: 0.013 });
    }
    k.add('wood', '#b98350', turned([[0, 0], [0.17, 0], [0.21, 0.22], [0.15, 0.22], [0.14, 0.04], [0, 0.04]], 18), { at: [0, 0.3, 0] });
    k.add('yarn', '#e6c58e', new THREE.TorusGeometry(0.195, 0.03, 6, 20), { at: [0, 0.52, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.785;
      k.add('yarn', '#c99b62', tube([v3(Math.cos(a) * 0.19, 0.5, Math.sin(a) * 0.19), v3(Math.cos(a) * 0.24, 0.86, Math.sin(a) * 0.24)], 0.011, 2, 5));
      k.add('cotton', '#e8d3a8', fluff(i + 40, 1), { at: [Math.cos(a) * 0.23, 0.4, Math.sin(a) * 0.23], scale: 0.055 });
    }
    k.add('wood', C.walnut, turned([[0, 0], [0.05, 0], [0.035, 0.18], [0, 0.18]], 10), { at: [0, 0.14, 0] });
  },
  owl(k, c, dark) {
    k.add('paint', c, turned([[0, 0], [0.34, 0], [0.43, 0.2], [0.43, 0.46], [0.36, 0.78], [0.3, 0.96], [0.16, 1.08], [0, 1.1]]), { at: [0, 0.16, 0], grime: 0.12 });
    for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) {
      if (r === 2 && i !== 0) continue;
      k.add('felt', r % 2 ? C.cream : '#e4cbe0', cutout(shape([[-0.1, 0.06], [0.1, 0.06], [0.1, -0.02], [0, -0.13], [-0.1, -0.02]], 0.05), 0.02, 0.014), { at: [i * 0.165 + (r % 2 ? 0 : 0), 0.58 - r * 0.13, 0.41 - Math.abs(i) * 0.055 - r * 0.004], rot: [-0.04, i * 0.38, 0] });
    }
    for (const s of [-1, 1]) {
      k.add('felt', C.white, cutout(shape(oval(0.18)), 0.03, 0.02), { at: [s * 0.155, 0.93, 0.33], rot: [-0.18, s * 0.28, 0] });
      k.add('felt', C.honey, cutout(shape(oval(0.115)), 0.02, 0.015), { at: [s * 0.155, 0.93, 0.355], rot: [-0.18, s * 0.28, 0] });
      k.add('enamel', '#2a1d20', ball(0.07, 12, 9), { at: [s * 0.155, 0.935, 0.375], scale: [1, 1, 0.55] });
      k.add('enamel', '#ffffff', ball(0.024, 6, 5), { at: [s * 0.155 - 0.022, 0.965, 0.415], shadow: false });
      k.add('felt', dark, cutout(shape([[-0.1, 0], [0.12, -0.02], [0.1 * s, 0.24]], 0.04), 0.05, 0.02), { at: [s * 0.24, 1.12, 0.06], rot: [-0.1, 0, -s * 0.35] });
      k.add('felt', dark, cutout(shape([[-0.14, 0.24], [0.1, 0.27], [0.15, -0.02], [0.02, -0.3], [-0.12, -0.12]], 0.09), 0.05, 0.03), { at: [s * 0.43, 0.58, 0.03], rot: [0, s * 1.25, -s * 0.12], scale: [s, 1, 1] });
    }
    k.add('paint', C.apricot, new THREE.ConeGeometry(0.062, 0.15, 8), { at: [0, 0.83, 0.4], rot: [Math.PI * 0.86, 0, 0] });
    for (const s of [-1, 1]) for (const t of [-1, 0, 1]) k.add('paint', C.apricot, ball(0.045, 8, 6), { at: [s * 0.13 + t * 0.055, 0.17, 0.33], scale: [0.8, 0.7, 1.4] });
  },
  teapot(k, c) {
    k.add('paint', c, turned([[0, 0], [0.27, 0], [0.3, 0.05], [0.46, 0.24], [0.48, 0.42], [0.38, 0.62], [0.26, 0.68], [0, 0.68]], 30), { at: [0.02, 0.18, 0] });
    k.add('paint', C.cream, turned([[0.27, 0], [0.29, 0.04], [0.2, 0.13], [0, 0.17]], 26), { at: [0.02, 0.855, 0] });
    k.add('paint', '#e8674c', ball(0.075, 14, 10), { at: [0.02, 1.08, 0] });
    k.add('paint', c, tube([v3(0.4, 0.44, 0), v3(0.6, 0.52, 0), v3(0.66, 0.74, 0), v3(0.8, 0.86, 0)], 0.078, 18, 10));
    k.add('paint', C.cream, turned([[0.05, 0], [0.105, 0], [0.105, 0.04], [0.05, 0.04]], 14), { at: [0.81, 0.86, 0], rot: [0, 0, -0.8] });
    k.add('wood', C.beech, tube([v3(-0.36, 0.72, 0), v3(-0.62, 0.8, 0), v3(-0.72, 0.58, 0), v3(-0.58, 0.38, 0), v3(-0.4, 0.4, 0)], 0.055, 24, 9));
    // A knitted cosy round its middle.
    k.add('wool', C.cream, turned([[0.455, 0], [0.505, 0.02], [0.52, 0.1], [0.505, 0.19], [0.46, 0.21]], 30), { at: [0.02, 0.4, 0] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add('felt', i % 2 ? '#e8674c' : C.honey, ball(0.045, 8, 6), { at: [0.02 + Math.cos(a) * 0.52, 0.505, Math.sin(a) * 0.52], scale: 1, shadow: false });
    }
    for (const [x, y, r] of [[0.92, 1.03, 0.07], [0.98, 1.17, 0.09], [0.93, 1.33, 0.065]] as const) k.add('cotton', '#ffffff', fluff(x * 50, 2), { at: [x, y, 0], scale: r });
  },
  van(k, c) {
    k.add('paint', c, block(1.12, 0.5, 0.62, 0.12, 4), { at: [0, 0.55, 0] });
    k.add('paint', C.cream, block(0.74, 0.4, 0.58, 0.1, 4), { at: [-0.14, 0.94, 0] });
    k.add('paint', C.cream, block(1.15, 0.09, 0.65, 0.04), { at: [0, 0.5, 0] });
    k.add('paint', c, block(0.86, 0.07, 0.68, 0.035), { at: [-0.14, 1.15, 0] });
    k.add('enamel', '#bfe3ea', block(0.05, 0.22, 0.42, 0.02), { at: [0.225, 0.96, 0], rot: [0, 0, 0.12] });
    k.add('felt', '#7a5a50', block(0.46, 0.24, 0.03, 0.02), { at: [-0.18, 0.95, 0.285] });
    // Striped awning over the hatch.
    for (let i = 0; i < 5; i++) k.add('felt', i % 2 ? C.white : '#e8674c', cutout(shape([[-0.055, 0], [0.055, 0], [0.055, -0.2], [0, -0.245], [-0.055, -0.2]], 0.02), 0.02, 0.008), { at: [-0.18 + (i - 2) * 0.112, 1.11, 0.31], rot: [-0.85, 0, 0] });
    k.add('enamel', '#fff3c4', ball(0.06, 10, 8), { at: [0.56, 0.6, 0.18], scale: [0.5, 1, 1] });
    k.add('enamel', '#fff3c4', ball(0.06, 10, 8), { at: [0.56, 0.6, -0.18], scale: [0.5, 1, 1] });
    for (const x of [-0.32, 0.34]) for (const z of [-0.28, 0.28]) wheel(k, x, 0.3, z + Math.sign(z) * 0.04, 0.17, '#6d8fb5');
    // The cone on the roof.
    k.add('wood', '#dfa457', new THREE.ConeGeometry(0.135, 0.34, 14), { at: [-0.14, 1.33, 0], rot: [Math.PI, 0, 0] });
    k.add('cotton', '#fff6ea', fluff(5, 3, 0.5), { at: [-0.14, 1.55, 0], scale: [0.17, 0.15, 0.17] });
    k.add('cotton', '#f7b7c6', fluff(8, 3, 0.5), { at: [-0.14, 1.7, 0], scale: [0.13, 0.12, 0.13] });
    k.add('enamel', '#d8413a', ball(0.05, 10, 8), { at: [-0.14, 1.84, 0] });
  },
};

/** A playing piece on a turned stand in its owner's colour. About 1.5 tall. */
export function makePiece(id: PieceId): THREE.Group {
  const k = new Kit(), p = pieceOf(id);
  k.add('paint', p.color, turned([[0, 0], [0.56, 0], [0.58, 0.05], [0.54, 0.12], [0.46, 0.15], [0, 0.15]], 32, 0.03));
  k.add('wood', C.beech, turned([[0.44, 0], [0.47, 0.012], [0.44, 0.024], [0, 0.024]], 28, 0.01), { at: [0, 0.145, 0] });
  makers[id](k, p.color, p.dark);
  const g = k.build();
  g.name = id;
  return g;
}
