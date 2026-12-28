import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, ball, block, cutout, flatUv, fluff, oval, shape, tube, turned, v3 } from '../art/geo.ts';
import { LabelAtlas } from '../art/lettering.ts';
import { C } from '../art/materials.ts';
import { crate, makeShop, tree } from '../art/shops.ts';
import { DISTRICTS, SPACES } from '../shared/town.ts';
import { Rng, damp } from '../shared/rng.ts';
import { HOOP, SPOTS, TILE_D, TILE_W, road } from './track.ts';

const HALF = Math.PI / 2;
const flat = (x: number, y: number, z: number, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
/** A cut-out laid on the ground: shape X is world X, shape Y is world -Z. */
const lay = { rot: [-HALF, 0, 0] as [number, number, number] };
const wobble = (rx: number, rz: number, n: number, amt: number, seed: number) => {
  const r = new Rng(seed), p = r.range(0, 6), q = r.range(0, 6);
  return Array.from({ length: n }, (_, i): [number, number] => {
    const a = (i / n) * Math.PI * 2, k = 1 + amt * (Math.sin(a * 2 + p) * 0.6 + Math.sin(a * 3 + q) * 0.4);
    return [Math.cos(a) * rx * k, Math.sin(a) * rz * k];
  });
};

/** Loose hairs standing off the cloth. This is what makes felt look like felt up close. */
class Hairs {
  private pos: number[] = [];
  private col: number[] = [];
  private r = new Rng(5);
  tuft(x: number, y: number, z: number, color: THREE.Color, len: number, out?: [number, number]) {
    const r = this.r;
    let a = out ? Math.atan2(out[1], out[0]) + r.range(-0.9, 0.9) : r.range(0, 6.283);
    const bend = r.range(-0.7, 0.7), l = (len * r.range(0.5, 1.2)) / 4, up = r.range(0.1, 0.7), k = r.range(0.85, 1.35);
    for (let i = 0; i < 4; i++) {
      const lift = up * (1 - i / 2.4) * l, nx = x + Math.cos(a) * l, nz = z + Math.sin(a) * l;
      this.pos.push(x, y, z, nx, y + lift, nz);
      for (let e = 0; e < 2; e++) this.col.push(color.r * k, color.g * k, color.b * k, 0.5 - (i + e) * 0.09);
      x = nx;
      z = nz;
      y += lift;
      a += bend * 0.6;
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  }
}

/** Everything that moves by itself. */
type Idle = (t: number, dt: number) => void;

export class Town {
  root = new THREE.Group();
  idle: Idle[] = [];
  /** One group per shop plot, filled when somebody buys it. */
  plots = new Map<number, { group: THREE.Group; paper: THREE.Group; level: number; pop: number }>();
  /** Where the dice land. */
  green = { x: 0.75, z: 2.65, r: 2.0 };
  hairs = new Hairs();

  constructor() {
    const k = new Kit();
    this.table(k);
    this.land(k);
    this.ribbonRoad(k);
    this.patches(k);
    this.middle(k);
    this.edges(k);
    this.root.add(k.build());
    this.root.add(this.hairs.build());
  }

  private table(k: Kit) {
    // A cloth of washed linen squares, sewn together, under the hoop.
    const cloth = ['#8fb3b0', '#9dbdb6', '#86a9aa', '#a8c4ba'];
    const S = 5.2, r = new Rng(3);
    for (let i = -8; i < 8; i++) for (let j = -7; j < 7; j++) {
      const g = new THREE.PlaneGeometry(S, S, 6, 6).rotateX(-HALF), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v) / (S / 2), z = p.getZ(v) / (S / 2);
        p.setY(v, 0.09 * (1 - Math.pow(Math.max(Math.abs(x), Math.abs(z)), 6)));
      }
      g.computeVertexNormals();
      k.add('linen', cloth[(i * 3 + j * 5 + 80) % 4], flatUv(g), { at: [(i + 0.5) * S + 0.6, -0.98, (j + 0.5) * S - 0.4], cross: r.next() > 0.5 });
    }
    for (let i = -5; i <= 5; i++) {
      k.stitch('#f3ead4', [v3(i * S + 0.72, -0.9, -22), v3(i * S + 0.72, -0.9, 22)], { len: 0.26, gap: 0.2, thick: 0.035 });
      k.stitch('#f3ead4', [v3(-30, -0.9, i * S - 0.28), v3(30, -0.9, i * S - 0.28)], { len: 0.26, gap: 0.2, thick: 0.035 });
    }
  }

  private land(k: Kit) {
    // The hoop: two turned rings, and the brass screw that pinches them together.
    k.add('wood', '#d9a869', turned([[HOOP - 0.02, -0.9], [HOOP + 0.3, -0.92], [HOOP + 0.3, 0.02], [HOOP - 0.02, 0.05]], 160, 0.07), { cross: true, fine: 2.4 });
    k.add('wood', '#e7bd84', turned([[HOOP + 0.31, -0.98], [HOOP + 0.78, -0.98], [HOOP + 0.8, 0.2], [HOOP + 0.33, 0.24]], 160, 0.11), { cross: true, fine: 2.4 });
    const cl = new Kit();
    for (const s of [-1, 1]) cl.add('wood', '#dcae74', block(0.42, 0.9, 0.95, 0.14), { at: [s * 0.36, 0, 0] });
    cl.add('brass', C.brass, turned([[0, -1.05], [0.1, -1.05], [0.1, 1.05], [0, 1.05]], 14), { rot: [0, 0, HALF], at: [0, 0.05, -0.05] });
    cl.add('brass', '#f0cd80', turned([[0, 0], [0.27, 0], [0.32, 0.06], [0.32, 0.26], [0.27, 0.32], [0, 0.32]], 14, 0.04), { rot: [0, 0, -HALF], at: [0.72, 0.05, -0.05] });
    cl.add('brass', C.brass, turned([[0, 0], [0.2, 0], [0.2, 0.14], [0, 0.14]], 6, 0.03), { rot: [0, 0, HALF], at: [-0.6, 0.05, -0.05] });
    const ca = 0.72;
    cl.into(k, flat(Math.sin(ca) * (HOOP + 0.95), -0.3, -Math.cos(ca) * (HOOP + 0.95), -ca));

    // Linen stretched over the hoop, then one big lawn of felt sewn on top.
    k.add('linen', C.cream, flatUv(new THREE.CircleGeometry(HOOP, 96).rotateX(-HALF)), { at: [0, -0.03, 0] });
    const R = HOOP - 0.26, g = new THREE.RingGeometry(0.01, R, 128, 40).rotateX(-HALF), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
      p.setY(i, 0.035 + Math.sin(x * 0.9 + 1) * Math.sin(z * 0.8) * 0.02 - 0.05 * Math.exp(-Math.pow((R - 0.3 - d) / 0.1, 2)));
    }
    g.computeVertexNormals();
    k.add('felt', '#82a852', flatUv(g));
    k.add('felt', '#7da447', new THREE.TorusGeometry(R, 0.05, 8, 160).rotateX(HALF), { at: [0, 0.0, 0] });
    k.stitch('#f7efd8', Array.from({ length: 160 }, (_, i) => v3(Math.cos((i / 160) * 6.28319) * (R - 0.27), 0.03, Math.sin((i / 160) * 6.28319) * (R - 0.27))), { closed: true, len: 0.24, gap: 0.16, thick: 0.034 });
    const lawn = new THREE.Color('#9cc463').convertSRGBToLinear(), r = new Rng(8);
    for (let i = 0; i < 5200; i++) {
      const a = r.range(0, 6.283), d = Math.sqrt(r.next()) * (R - 0.1);
      this.hairs.tuft(Math.cos(a) * d, 0.06, Math.sin(a) * d, lawn, 0.3);
    }
    for (let i = 0; i < 700; i++) {
      const a = (i / 700) * 6.283, c = Math.cos(a), s = Math.sin(a);
      this.hairs.tuft(c * R, 0.03, s * R, lawn, 0.26, [c, s]);
    }
    // Lighter and darker meadows, each a separate piece of felt.
    this.meadow(k, -2.6, -0.4, 2.2, 2.6, '#a0c365', 21);
    this.meadow(k, 3.1, -0.9, 1.75, 2.1, '#76a048', 22);
    this.meadow(k, this.green.x, this.green.z, this.green.r + 0.45, this.green.r + 0.12, '#a9cc6c', 23, 0.012);
  }

  private meadow(k: Kit, x: number, z: number, rx: number, rz: number, color: string, seed: number, y = 0.045) {
    const pts = wobble(rx, rz, 40, 0.07, seed);
    k.add('felt', color, cutout(shape(pts, 0.3), 0.045, 0.028, 4), { ...lay, at: [x, y + 0.03, z] });
    k.stitch('#fbf3dc', pts.map(([a, b]) => v3(x + a * 0.94, y + 0.078, z - b * 0.94)), { closed: true });
    const c = new THREE.Color(color).convertSRGBToLinear();
    pts.forEach(([a, b], i) => {
      const n = pts[(i + 1) % pts.length];
      for (let j = 0; j < 7; j++) this.hairs.tuft(x + a + ((n[0] - a) * j) / 7, y + 0.05, z - b - ((n[1] - b) * j) / 7, c, 0.17, [a, -b]);
    });
  }

  private ribbonRoad(k: Kit) {
    const S = 420, W = 0.86, strip = (w0: number, w1: number, y: number, color: string, kind: 'ribbon' | 'felt') => {
      const pos: number[] = [], uv: number[] = [];
      const at = (i: number, w: number) => {
        const u = (i % S) / S, p = road.getPointAt(u), t = road.getTangentAt(u);
        return [p.x + t.z * w, y + (1 - Math.pow(w / W, 4)) * 0.012, p.z - t.x * w];
      };
      const len = road.getLength();
      for (let i = 0; i < S; i++) for (const [a, b] of [[0, w0], [1, w0], [0, w1], [1, w0], [1, w1], [0, w1]]) {
        pos.push(...at(i + a, b));
        uv.push(b, ((i + a) / S) * len);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      k.add(kind, color, g, { shadow: false });
    };
    strip(-W - 0.09, W + 0.09, 0.052, '#6f953f', 'felt');
    strip(-W, W, 0.075, '#ecd9b2', 'ribbon');
    for (const s of [-1, 1]) strip(s * W - 0.07, s * W + 0.07, 0.083, '#d79a63', 'ribbon');
    for (const s of [-1, 1]) k.stitch('#fffaf0', Array.from({ length: 300 }, (_, i) => { const u = i / 300, p = road.getPointAt(u), t = road.getTangentAt(u); return v3(p.x + t.z * s * (W - 0.17), 0.092, p.z - t.x * s * (W - 0.17)); }), { closed: true, len: 0.17, gap: 0.12, thick: 0.024 });
  }

  /** The 24 patches, each with its word sewn on a linen label. */
  private patches(k: Kit) {
    const special = '#f1dfb9';
    const atlas = new LabelAtlas(SPACES.map((s) => ({ text: s.sign, small: s.who, color: '#2b1715' })));
    const quads: THREE.BufferGeometry[] = [];
    SPACES.forEach((s, i) => {
      const { x, z, yaw } = SPOTS[i], r = new Rng(i * 13 + 5), color = s.district ? DISTRICTS[s.district].color : special;
      const w = TILE_W / 2, d = TILE_D / 2, j = () => r.range(-0.035, 0.035);
      const pts: [number, number][] = [[-w + j(), -d + j()], [w + j(), -d + j()], [w + j(), d + j()], [-w + j(), d + j()]];
      const m = flat(x, 0, z, yaw), t = new Kit();
      t.add('felt', color, cutout(shape(pts, 0.3), 0.09, 0.045, 6), { ...lay, at: [0, 0.15, 0] });
      const inset = shape(pts.map(([a, b]): [number, number] => [a * 0.91, b * 0.905]), 0.26).getPoints(5).map((q) => v3(q.x, 0.225, -q.y));
      t.stitch(s.district ? '#fff6e2' : '#d8794f', inset, { closed: true, len: 0.13, gap: 0.09, thick: 0.024 });
      // The label: cream linen, frayed at both ends, tacked down along its edges.
      t.add('felt', '#fff4dd', cutout(shape([[-1.04, -0.55], [1.04, -0.55], [1.04, 0.55], [-1.04, 0.55]], 0.14), 0.03, 0.02, 4), { ...lay, at: [0, 0.23, 0.5] });
      t.into(k, m);
      quads.push(atlas.quad(i, 1.98, flat(0, 0.27, 0.5).premultiply(m)));
      const c = new THREE.Color(color).convertSRGBToLinear();
      shape(pts, 0.3).getPoints(4).forEach((q, n, all) => {
        const o = all[(n + 1) % all.length], L = Math.max(1, Math.round(q.distanceTo(o) / 0.045));
        for (let e = 0; e < L; e++) {
          const v = v3(q.x + ((o.x - q.x) * e) / L, 0.16, -(q.y + ((o.y - q.y) * e) / L)).applyMatrix4(m);
          this.hairs.tuft(v.x, v.y, v.z, c, 0.15, [v.x - x, v.z - z]);
        }
      });
      if (s.kind === 'shop') this.emptyPlot(i, s.price);
      else this.landmark(k, i);
    });
    const mesh = new THREE.Mesh(mergeGeometries(quads)!, atlas.material());
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  /** For sale: a paper pattern pinned to the grass, with the price on a wooden penny. */
  private emptyPlot(i: number, price: number) {
    const { x, z, yaw } = SPOTS[i].plot, group = new THREE.Group(), paper = new THREE.Group(), k = new Kit();
    k.add('paper', '#f6ead0', cutout(shape([[-0.82, -0.56], [0.82, -0.56], [0.82, 0.3], [0.5, 0.3], [0, 0.66], [-0.5, 0.3], [-0.82, 0.3]], 0.05), 0.012, 0.006), { ...lay, at: [0, 0.075, 0] });
    const dash = shape([[-0.72, -0.47], [0.72, -0.47], [0.72, 0.22], [0.46, 0.22], [0, 0.55], [-0.46, 0.22], [-0.72, 0.22]], 0.04).getPoints(3).map((q) => v3(q.x, 0.088, -q.y));
    k.stitch('#8aa0a8', dash, { closed: true, len: 0.09, gap: 0.07, thick: 0.013 });
    for (const [a, b, c] of [[-0.72, 0.46, '#e8674c'], [0.72, 0.46, '#63b3bd'], [0, -0.5, '#f2b63c']] as const) {
      k.add('brass', '#d8d2c4', tube([v3(a, 0.07, b), v3(a + 0.03, 0.24, b + 0.02)], 0.01, 2, 5));
      k.add('enamel', c, ball(0.055, 12, 9), { at: [a + 0.034, 0.27, b + 0.022] });
    }
    paper.add(k.build());
    paper.add(pricePenny(price));
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    group.add(paper);
    this.root.add(group);
    this.plots.set(i, { group, paper, level: -1, pop: 1 });
  }

  /** Puts up, or improves, a shop. */
  build(i: number, level: number, ownerColor: string) {
    const p = this.plots.get(i)!;
    if (p.level === level) return;
    p.level = level;
    p.group.clear();
    if (level < 0) return void p.group.add(p.paper);
    const k = makeShop(SPACES[i].id, level);
    // The owner's pennant.
    k.add('wood', C.beech, turned([[0, 0], [0.032, 0], [0.026, 1.5], [0, 1.52]], 10), { at: [-0.8, 0.05, 0.62] });
    k.add('paint', ownerColor, ball(0.075, 12, 9), { at: [-0.8, 1.6, 0.62] });
    k.add('felt', ownerColor, cutout(shape([[0, 0], [0.62, -0.18], [0, -0.4]], 0.04), 0.03, 0.02), { at: [-0.77, 1.52, 0.62], rot: [0, 0.12, 0] });
    p.group.add(k.build());
    p.pop = 0;
  }

  private landmark(k: Kit, i: number) {
    const s = SPACES[i], { x, z, yaw } = SPOTS[i].plot, t = new Kit(), m = flat(x, 0.04, z, yaw);
    if (s.kind === 'gate') {
      // Two painted towers and a bunting arch: the way into town.
      for (const e of [-1, 1]) {
        t.add('paint', '#f3dcb4', turned([[0, 0], [0.34, 0], [0.3, 0.12], [0.28, 1.15], [0.34, 1.2], [0.34, 1.32], [0, 1.32]], 24, 0.03), { at: [e * 0.82, 0, 0], grime: 0.15 });
        t.add('felt', '#e2694a', turned([[0.4, 0], [0.37, 0.05], [0.18, 0.42], [0, 0.62]], 22, 0.03), { at: [e * 0.82, 1.3, 0] });
        t.add('brass', C.brass, ball(0.065, 10, 8), { at: [e * 0.82, 1.95, 0] });
        t.add('glow', '#ffd98a', cutout(shape([[-0.07, -0.1], [0.07, -0.1], [0.07, 0.06], [0, 0.13], [-0.07, 0.06]], 0.03), 0.02, 0.01), { at: [e * 0.82, 0.82, 0.29] });
      }
      t.add('wood', C.walnut, tube([v3(-0.82, 0.98, 0), v3(0, 1.36, 0), v3(0.82, 0.98, 0)], 0.075, 24, 9));
      for (let n = 0; n < 7; n++) t.add('felt', ['#f2b63c', '#fff6e2', '#63b3bd', '#e8674c'][n % 4], cutout(shape([[-0.075, 0], [0.075, 0], [0, -0.2]], 0.02), 0.015, 0.01), { at: [-0.45 + n * 0.15, 1.24 - Math.abs(n - 3) * 0.035, 0.1] });
    } else if (s.kind === 'post') {
      t.add('paint', '#3e7fae', turned([[0, 0], [0.36, 0], [0.36, 0.1], [0.3, 0.14], [0.3, 0.95], [0.38, 0.98], [0.38, 1.06], [0.22, 1.22], [0, 1.26]], 26, 0.03), { at: [0, 0, 0] });
      t.add('paint', C.cream, turned([[0.29, 0], [0.315, 0.01], [0.315, 0.08], [0.29, 0.09]], 26, 0.01), { at: [0, 0.6, 0] });
      t.add('enamel', '#2b2430', block(0.34, 0.055, 0.05, 0.02), { at: [0, 0.82, 0.285] });
      const env = new Kit();
      env.add('paper', '#fffaf0', block(0.36, 0.25, 0.035, 0.015));
      env.stitch('#e8674c', [v3(-0.16, 0.1, 0.022), v3(0, -0.02, 0.022), v3(0.16, 0.1, 0.022)], { up: v3(0, 0, 1), len: 0.05, gap: 0.03, thick: 0.01 });
      env.into(t, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.5, 0.1, 0.12)).setPosition(0.03, 0.9, 0.36));
      for (const [a, b, r] of [[-0.42, 0.16, 0.4], [-0.36, 0.1, -0.3]] as const) t.add('paper', '#f3e3c0', block(0.42, 0.24, 0.32, 0.04), { at: [a - (r > 0 ? 0 : 0.08), r > 0 ? 0.12 : 0.36, b], rot: [0, r, 0] });
      t.add('yarn', '#e8674c', block(0.43, 0.25, 0.035, 0.01), { at: [-0.42, 0.12, 0.16], rot: [0, 0.4, 0] });
    } else if (s.kind === 'well') {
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
    } else if (s.kind === 'toll') {
      t.add('felt', '#63b3bd', cutout(shape(wobble(1.05, 0.62, 24, 0.05, 6), 0.15), 0.02, 0.015), { ...lay, at: [0, 0.02, 0] });
      for (let r = 0; r < 3; r++) t.stitch('#dff1f0', Array.from({ length: 7 }, (_, n) => v3(-0.7 + n * 0.23, 0.05, -0.32 + r * 0.32 + (n % 2) * 0.05)), { len: 0.12, gap: 0.12, thick: 0.014 });
      for (let n = 0; n < 9; n++) {
        const a = (n / 8 - 0.5) * 2;
        t.add('wood', n % 2 ? C.beech : '#cf9f66', block(0.21, 0.07, 0.72, 0.025), { at: [a * 0.86, 0.42 - a * a * 0.34, 0], rot: [0, 0, -a * 0.72], cross: true });
      }
      for (const e of [-1, 1]) {
        t.add('paint', '#e2694a', tube([v3(-0.9, 0.36, e * 0.36), v3(-0.45, 0.66, e * 0.36), v3(0, 0.76, e * 0.36), v3(0.45, 0.66, e * 0.36), v3(0.9, 0.36, e * 0.36)], 0.045, 24, 8));
        for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) t.add('paint', C.cream, turned([[0, 0], [0.035, 0], [0.035, 0.38], [0, 0.38]], 10), { at: [a, 0.38 - a * a * 0.36, e * 0.36] });
      }
    } else if (s.kind === 'picnic') {
      const n = 6, u = 0.24;
      for (let a = 0; a < n; a++) for (let b = 0; b < n - 1; b++) t.add('linen', a % 2 && b % 2 ? '#d8553f' : a % 2 || b % 2 ? '#eda590' : '#fff6e6', flatUv(new THREE.PlaneGeometry(u, u).rotateX(-HALF)), { at: [(a - 2.5) * u, 0.05 + ((a * b) % 3) * 0.004, (b - 2) * u], shadow: false });
      t.add('wood', '#c48c4f', block(0.46, 0.26, 0.32, 0.07), { at: [0.3, 0.2, -0.22], rot: [0, -0.35, 0] });
      t.add('wood', C.walnut, tube([v3(0.12, 0.3, -0.16), v3(0.2, 0.56, -0.2), v3(0.4, 0.56, -0.28), v3(0.48, 0.3, -0.3)], 0.026, 14, 7));
      t.add('paint', '#fff9ec', turned([[0, 0], [0.17, 0.01], [0.19, 0.035], [0, 0.03]], 20, 0.01), { at: [-0.3, 0.07, 0.12] });
      t.add('enamel', '#d23f36', ball(0.07, 12, 9), { at: [-0.32, 0.14, 0.1] });
      t.add('enamel', '#d23f36', ball(0.06, 12, 9), { at: [-0.23, 0.13, 0.16] });
      t.add('paint', '#63b3bd', turned([[0, 0], [0.07, 0], [0.085, 0.14], [0.07, 0.14], [0, 0.1]], 14, 0.01), { at: [0.12, 0.07, 0.3] });
      tree(t, -0.95, -0.5, 1.15, '#6f9d45', 'puff', 5);
    } else this.windmill(t, x, z, yaw);
    if (s.kind === 'post') m.multiply(new THREE.Matrix4().makeScale(0.86, 0.86, 0.86)).premultiply(new THREE.Matrix4().makeTranslation(0, 0.17, 0));
    t.into(k, m);
  }

  private windmill(t: Kit, x: number, z: number, yaw: number) {
    t.add('wood', C.beech, turned([[0, 0], [0.78, 0], [0.78, 0.08], [0, 0.08]], 28, 0.03));
    t.add('paint', '#fbf0d8', turned([[0, 0.06], [0.56, 0.06], [0.36, 1.42], [0, 1.42]], 26, 0.03), { grime: 0.2 });
    t.add('paint', '#3e8f9f', turned([[0.37, 0], [0.46, 0.01], [0.45, 0.09], [0.36, 0.1]], 26, 0.02), { at: [0, 1.38, 0] });
    t.add('felt', '#e2694a', turned([[0.44, 0], [0.4, 0.16], [0.24, 0.38], [0, 0.48]], 24, 0.03), { at: [0, 1.46, 0] });
    t.add('paint', '#e2694a', cutout(shape([[-0.13, 0], [0.13, 0], [0.13, 0.28], [0.07, 0.4], [-0.07, 0.4], [-0.13, 0.28]], 0.04), 0.04, 0.012), { at: [0, 0.09, 0.545], rot: [-0.14, 0, 0] });
    t.add('glow', '#ffe2a6', cutout(shape(oval(0.09)), 0.03, 0.01), { at: [0, 0.82, 0.455], rot: [-0.14, 0, 0] });
    const s = new Kit();
    s.add('brass', C.brass, ball(0.085, 12, 9), { at: [0, 0, 0.06] });
    for (let i = 0; i < 4; i++) {
      const b = new Kit();
      b.add('wood', C.walnut, block(0.05, 1.14, 0.04, 0.015), { at: [0, 0.57, 0], cross: true });
      b.add('linen', i % 2 ? '#fff3da' : '#f2b63c', cutout(shape([[0.02, 0.24], [0.3, 0.3], [0.33, 1.06], [0.02, 1.1]], 0.04), 0.012, 0.008), { at: [0, 0, 0.012], rot: [0, 0.16, 0] });
      for (let r = 0; r < 4; r++) b.add('wood', C.beech, block(0.3, 0.024, 0.024, 0.008, 1), { at: [0.16, 0.36 + r * 0.22, 0.03], rot: [0, 0.16, 0] });
      b.into(s, new THREE.Matrix4().makeRotationZ(i * HALF));
    }
    const sails = s.build(), hub = new THREE.Group();
    hub.add(sails);
    hub.position.set(x, 1.62, z);
    hub.rotation.y = yaw;
    sails.position.set(0, 0, 0.56);
    this.root.add(hub);
    this.idle.push((t2, dt) => (sails.rotation.z -= dt * (0.7 + 0.25 * Math.sin(t2 * 0.4))));
  }

  /** The middle of town: market square, duck pond, the little railway and the green. */
  private middle(k: Kit) {
    // Pond: blue felt under a satin ribbon shore, with stitched ripples.
    const px = -2.95, pz = 1.35, pond = wobble(1.4, 1.05, 36, 0.09, 31);
    k.add('felt', '#f0dfb6', cutout(shape(pond.map(([a, b]): [number, number] => [a * 1.13, b * 1.16]), 0.2), 0.03, 0.02, 4), { ...lay, at: [px, 0.1, pz] });
    k.add('felt', '#58aebb', cutout(shape(pond, 0.2), 0.02, 0.015, 4), { ...lay, at: [px, 0.128, pz] });
    for (const s of [0.42, 0.7]) k.stitch('#d9f0ee', pond.map(([a, b]) => v3(px + a * s, 0.157, pz - b * s)), { closed: true, len: 0.19, gap: 0.17, thick: 0.018 });
    for (const [a, b, r] of [[-0.95, -0.35, 0.2], [0.95, 0.42, 0.16], [-0.6, 0.62, 0.14]] as const) {
      k.add('felt', '#6b9f4e', cutout(shape([[0, 0], ...oval(r, r * 0.9, 14).slice(1, 14)], 0.03), 0.015, 0.01), { ...lay, at: [px + a, 0.165, pz + b] });
      k.add('felt', '#f6b9c8', fluff(a * 30 + 9, 1), { at: [px + a + 0.03, 0.21, pz + b], scale: 0.065 });
    }
    const dk = () => {
      const d = new Kit();
      d.add('felt', '#fffaf0', ball(0.17, 14, 10), { at: [0, 0.1, 0], scale: [1.3, 0.8, 0.95] });
      d.add('felt', '#fffaf0', new THREE.ConeGeometry(0.075, 0.18, 8), { at: [-0.22, 0.18, 0], rot: [0, 0, 0.95] });
      d.add('felt', '#fffaf0', ball(0.1, 12, 9), { at: [0.17, 0.28, 0] });
      d.add('felt', '#f0945a', ball(0.045, 8, 6), { at: [0.28, 0.265, 0], scale: [1.3, 0.55, 1] });
      for (const s of [-1, 1]) d.add('enamel', '#2a1d20', ball(0.016, 6, 5), { at: [0.215, 0.31, s * 0.072], shadow: false });
      return d.build();
    };
    for (let i = 0; i < 3; i++) {
      const d = dk(), o = i * 2.1;
      d.scale.setScalar(i ? 0.72 : 1.15);
      this.root.add(d);
      this.idle.push((t) => {
        const a = t * 0.17 + o * (i ? 0.17 : 1), rr = 0.62 + 0.1 * Math.sin(t * 0.3 + o);
        d.position.set(px + Math.cos(a) * rr * 1.35, 0.13 + Math.sin(t * 1.8 + o) * 0.012, pz + Math.sin(a) * rr * 0.9);
        d.rotation.set(0, -a - HALF, Math.sin(t * 1.8 + o) * 0.05);
      });
    }

    // The market square: a paving of cut wooden rounds, and a clock tower in the middle.
    const cx = -0.35, cz = -1.35, r = new Rng(12);
    k.add('felt', '#e7d2a4', cutout(shape(wobble(2.15, 1.5, 36, 0.04, 44), 0.2), 0.03, 0.02, 4), { ...lay, at: [cx, 0.1, cz] });
    for (let ring = 0; ring < 5; ring++) {
      const n = 7 + ring * 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ring * 0.3, q = (0.42 + ring * 0.39);
        if (q > 2) continue;
        k.add('wood', ['#d9b27e', '#e6c696', '#c99a63', '#dfbd8b'][r.int(0, 3)], turned([[0, 0], [0.16, 0], [0.155, 0.03], [0, 0.035]], 12, 0.012), { at: [cx + Math.cos(a) * q * 1.03, 0.115, cz + Math.sin(a) * q * 0.7], rot: [0, r.range(0, 6), 0], scale: [r.range(0.95, 1.15), 1, r.range(0.85, 1)], shadow: false });
      }
    }
    this.clockTower(k, cx, cz - 0.05);
    const stall = (x: number, z: number, a: string, b: string, fill: string, ry: number) => {
      const s = new Kit();
      s.add('wood', C.beech, block(0.8, 0.34, 0.4, 0.04), { at: [0, 0.18, 0] });
      for (let i = 0; i < 12; i++) s.add('felt', i % 5 ? fill : a, ball(0.065, 8, 6), { at: [-0.3 + (i % 6) * 0.12, 0.38, i < 6 ? -0.06 : 0.08] });
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.add('wood', C.walnut, block(0.035, 0.86, 0.035, 0.01, 1), { at: [e * 0.4, 0.43, f * 0.22], cross: true });
      for (let i = 0; i < 6; i++) for (const f of [1, -1]) s.add('felt', i % 2 ? b : a, cutout(shape([[-0.078, 0], [0.078, 0], [0.078, -0.32], [0, -0.38], [-0.078, -0.32]], 0.03), 0.02, 0.01), { at: [(i - 2.5) * 0.157, 0.98, f * 0.01], rot: [f * -0.98, 0, 0] });
      s.into(k, flat(x, 0.12, z, ry));
    };
    stall(cx - 1.5, cz + 0.55, '#e8674c', C.white, '#f2b63c', 0.35);
    stall(cx + 1.5, cz + 0.62, '#4f8f5c', C.white, '#e8674c', -0.35);
    crate(k, cx - 0.85, cz + 1.0, '#d23f36', 0.9, 0.3);
    crate(k, cx + 0.8, cz + 1.05, '#f2b63c', 0.9, -0.25);

    // Embroidered compass on the green, where the dice land.
    const g = this.green;
    k.stitch('#fbf3dc', oval(g.r * 0.7, g.r * 0.62, 60).map(([a, b]) => v3(g.x + a, 0.075, g.z + b)), { closed: true, len: 0.1, gap: 0.07, thick: 0.02 });

    this.railway(k);
    for (const [x, z, s, c, kind, seed] of [
      [3.15, -2.2, 1.3, '#4f8a55', 'cone', 1], [3.95, -1.35, 1.0, '#5f9a57', 'cone', 2], [2.3, -2.6, 0.9, '#6f9d45', 'pom', 3], [3.85, 0.1, 1.0, '#83ab4b', 'pom', 4],
      [-3.0, -2.2, 1.1, '#83ab4b', 'pom', 5], [-3.75, -1.3, 1.15, '#4f8a55', 'cone', 6], [-2.3, 3.6, 0.85, '#6f9d45', 'puff', 9], [3.3, 3.75, 0.9, '#83ab4b', 'pom', 10],
      [3.75, 1.5, 1.0, '#6f9d45', 'puff', 12], [-3.35, 3.3, 0.75, '#5f9a57', 'cone', 13],
    ] as const) tree(k, x, z, s, c, kind, seed);
    this.flowers(k);
    this.kiteSky();
  }

  private clockTower(k: Kit, x: number, z: number) {
    const t = new Kit();
    t.add('wood', C.beech, block(1.05, 0.12, 0.95, 0.05), { at: [0, 0.06, 0] });
    t.add('paint', '#fbeccb', block(0.78, 1.65, 0.7, 0.07), { at: [0, 0.9, 0], grime: 0.18 });
    for (const y of [0.18, 1.66]) t.add('paint', '#3e8f9f', block(0.88, 0.1, 0.8, 0.04), { at: [0, y, 0] });
    t.add('paint', '#bf4f3c', cutout(shape([[-0.16, 0], [0.16, 0], [0.16, 0.36], [0.08, 0.52], [-0.08, 0.52], [-0.16, 0.36]], 0.05), 0.05, 0.014), { at: [0, 0.2, 0.36] });
    t.add('paper', '#fff9ea', turned([[0, 0], [0.29, 0], [0.31, 0.03], [0, 0.04]], 30, 0.01), { at: [0, 1.2, 0.35], rot: [HALF, 0, 0] });
    t.add('brass', C.brass, new THREE.TorusGeometry(0.3, 0.035, 8, 30), { at: [0, 1.2, 0.38] });
    for (let i = 0; i < 12; i++) t.add('enamel', '#3a2c2e', ball(i % 3 ? 0.012 : 0.022, 6, 5), { at: [Math.cos((i / 12) * 6.283) * 0.23, 1.2 + Math.sin((i / 12) * 6.283) * 0.23, 0.4], shadow: false });
    t.add('felt', '#e2694a', new THREE.ConeGeometry(0.72, 0.86, 4, 6).rotateY(Math.PI / 4).toNonIndexed(), { at: [0, 2.13, 0] });
    for (let i = 0; i < 4; i++) t.add('yarn', C.cream, tube([v3(((i & 1) * 2 - 1) * 0.5, 1.72, ((i >> 1) * 2 - 1) * 0.5), v3(0, 2.55, 0)], 0.026, 3, 6));
    t.add('brass', C.brass, turned([[0, 0], [0.09, 0.05], [0.03, 0.13], [0.02, 0.36], [0, 0.38]], 12), { at: [0, 2.5, 0] });
    t.into(k, flat(x, 0.12, z));
    const hand = (l: number, w: number, dz: number) => {
      const h = new Kit();
      h.add('enamel', '#3a2c2e', block(w, l, 0.014, 0.006, 1), { at: [0, l / 2 - 0.02, 0], shadow: false });
      const g = h.build();
      g.position.set(x, 1.32, z + 0.41 + dz);
      this.root.add(g);
      return g;
    };
    const hr = hand(0.15, 0.036, 0), mn = hand(0.22, 0.026, 0.012);
    this.idle.push(() => {
      const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60;
      mn.rotation.z = -(m / 60) * 6.2832;
      hr.rotation.z = -(((d.getHours() % 12) + m / 60) / 12) * 6.2832;
    });
  }

  /** A wooden train on stitched rails, forever going round the middle. */
  private railway(k: Kit) {
    const c = new THREE.CatmullRomCurve3([v3(-4.85, 0, 0.6), v3(-4.5, 0, 2.9), v3(-2.9, 0, 4.75), v3(0.2, 0, 5.05), v3(2.7, 0, 4.85), v3(4.35, 0, 3.4), v3(4.85, 0, 0.9), v3(4.5, 0, -1.7), v3(2.4, 0, -3.35), v3(-0.2, 0, -3.5), v3(-2.7, 0, -3.1), v3(-4.35, 0, -1.6)], true, 'centripetal');
    c.arcLengthDivisions = 400;
    const L = c.getLength(), n = Math.round(L / 0.27);
    for (let i = 0; i < n; i++) {
      const p = c.getPointAt(i / n), t = c.getTangentAt(i / n);
      k.add('wood', '#a87850', block(0.44, 0.03, 0.1, 0.012, 1), { at: [p.x, 0.095, p.z], rot: [0, Math.atan2(t.x, t.z), 0], shadow: false });
    }
    for (const s of [-1, 1]) k.add('yarn', '#8a8f98', tube(new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => { const p = c.getPointAt(i / 90), t = c.getTangentAt(i / 90); return v3(p.x + t.z * s * 0.13, 0.13, p.z - t.x * s * 0.13); }), true), 0.022, 360, 5, true), { shadow: false });
    const wheels = (q: Kit, xs: number[]) => {
      for (const z of xs) for (const s of [-1, 1]) q.add('paint', C.honey, turned([[0, -0.03], [0.09, -0.03], [0.09, 0.03], [0, 0.03]], 14, 0.012), { at: [s * 0.17, 0.09, z], rot: [0, 0, HALF] });
    };
    const eng = new Kit();
    eng.add('wood', C.walnut, block(0.3, 0.07, 0.72, 0.025), { at: [0, 0.14, 0] });
    eng.add('paint', '#e2694a', turned([[0, -0.24], [0.13, -0.24], [0.13, 0.24], [0, 0.24]], 18, 0.03), { at: [0, 0.3, 0.12], rot: [HALF, 0, 0] });
    eng.add('paint', '#3e8f9f', block(0.3, 0.36, 0.24, 0.04), { at: [0, 0.34, -0.23] });
    eng.add('paint', C.cream, block(0.36, 0.05, 0.32, 0.02), { at: [0, 0.54, -0.23] });
    eng.add('wood', C.beech, turned([[0, 0], [0.045, 0], [0.04, 0.12], [0.07, 0.17], [0, 0.17]], 12), { at: [0, 0.41, 0.26] });
    eng.add('brass', C.brass, ball(0.05, 10, 8), { at: [0, 0.44, 0.06] });
    wheels(eng, [-0.24, 0, 0.24]);
    const car = (col: string, load: string) => {
      const q = new Kit();
      q.add('paint', col, block(0.32, 0.16, 0.46, 0.035), { at: [0, 0.22, 0] });
      for (let i = 0; i < 6; i++) q.add('felt', load, ball(0.07, 9, 7), { at: [(i % 2 ? 0.07 : -0.07), 0.33, -0.14 + Math.floor(i / 2) * 0.14] });
      wheels(q, [-0.14, 0.14]);
      return q;
    };
    const cars = [eng, car('#f2b63c', '#bf4f3c'), car('#4f8f5c', '#f8d775'), car('#7d4a78', '#f4b9b4')].map((q) => q.build());
    cars.forEach((g) => { g.scale.setScalar(1.12); this.root.add(g); });
    this.idle.push((t) => {
      const d = (t * 0.62) % L;
      cars.forEach((g, i) => {
        const u = (((d - i * 0.72) % L) + L) % L / L, p = c.getPointAt(u), q = c.getTangentAt(u);
        g.position.set(p.x, 0.12 + Math.abs(Math.sin(t * 7 + i)) * 0.006, p.z);
        g.rotation.y = Math.atan2(q.x, q.z);
      });
      this.steamAt.copy(cars[0].position).add(v3(Math.sin(cars[0].rotation.y) * 0.28, 0.66, Math.cos(cars[0].rotation.y) * 0.28));
    });
    this.steam();
  }
  private steamAt = new THREE.Vector3();
  /** Cotton-wool smoke. */
  private steam() {
    const k = new Kit();
    k.add('cotton', '#ffffff', fluff(3, 2));
    const src = k.build().children[0] as THREE.Mesh, n = 14, m = new THREE.InstancedMesh(src.geometry, src.material, n);
    m.castShadow = true;
    m.frustumCulled = false;
    this.root.add(m);
    const puffs = Array.from({ length: n }, (_, i) => ({ age: i / n, at: v3(0, -5, 0), spin: i }));
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.idle.push((_t, dt) => {
      puffs.forEach((p, i) => {
        p.age += dt / 3.2;
        if (p.age >= 1) {
          p.age -= 1;
          p.at.copy(this.steamAt);
        }
        const s = 0.05 + Math.sin(Math.min(1, p.age * 1.25) * Math.PI) * 0.13;
        mat.compose(v3(p.at.x + p.age * 0.35, p.at.y + p.age * 1.0, p.at.z - p.age * 0.1), q.setFromEuler(e.set(p.spin, p.age * 2, 0)), v3(s, s, s));
        m.setMatrixAt(i, mat);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }

  private flowers(k: Kit) {
    const r = new Rng(77), cols = ['#fff6e2', '#f2b63c', '#e78a94', '#e8674c', '#b596c9'];
    const free = (x: number, z: number) => SPOTS.every((s) => Math.hypot(s.x - x, s.z - z) > 1.55 && (Math.abs(s.plot.x - x) > 1.15 || Math.abs(s.plot.z - z) > 1.0)) && Math.hypot(x, z) < HOOP - 0.75 && Math.hypot(x - this.green.x, z - this.green.z) > this.green.r + 0.1;
    let n = 0;
    for (let i = 0; i < 900 && n < 58; i++) {
      const x = r.range(-10, 10), z = r.range(-10, 10);
      if (!free(x, z)) continue;
      n++;
      const h = r.range(0.14, 0.26), c = r.pick(cols), s = r.range(0.75, 1.1);
      k.add('felt', '#5f8f3e', tube([v3(x, 0.03, z), v3(x + 0.02, h, z + 0.01)], 0.013, 2, 5));
      for (let p = 0; p < 5; p++) k.add('felt', c, ball(0.052 * s, 7, 5), { at: [x + 0.02 + Math.cos(p * 1.2566) * 0.06 * s, h + 0.02, z + 0.02 + Math.sin(p * 1.2566) * 0.06 * s], scale: [1, 0.5, 1] });
      k.add('enamel', c === '#f2b63c' ? '#fff6e2' : '#f2b63c', ball(0.034 * s, 8, 6), { at: [x + 0.02, h + 0.045, z + 0.02], shadow: false });
    }
  }

  /** Two birds cut from felt, on wires, drifting over the town. */
  private kiteSky() {
    for (let i = 0; i < 2; i++) {
      const k = new Kit(), c = i ? '#f2b63c' : '#5d86b5';
      k.add('felt', c, ball(0.12, 12, 9), { scale: [0.8, 0.75, 1.8] });
      k.add('felt', c, ball(0.085, 10, 8), { at: [0, 0.05, 0.21] });
      k.add('felt', '#f0945a', new THREE.ConeGeometry(0.03, 0.09, 6), { at: [0, 0.045, 0.32], rot: [HALF, 0, 0] });
      k.add('felt', c, cutout(shape([[-0.05, 0], [0.05, 0], [0.09, 0.22], [-0.09, 0.22]], 0.02), 0.012, 0.01), { at: [0, 0.01, -0.16], rot: [-HALF, 0, 0] });
      const wing = (s: number) => {
        const w = new Kit();
        w.add('felt', c, cutout(shape([[0, 0.09], [s * 0.42, 0.02], [s * 0.36, -0.1], [0, -0.1]], 0.05), 0.012, 0.012), { rot: [-HALF, 0, 0] });
        return w.build();
      };
      const g = new THREE.Group(), a = wing(1), b = wing(-1);
      g.add(k.build(), a, b);
      this.root.add(g);
      this.idle.push((t) => {
        const o = t * 0.16 + i * 2.6, rr = 5.6 + i * 1.6 + Math.sin(t * 0.21 + i) * 0.8;
        g.position.set(Math.cos(o) * rr, 3.0 + i * 0.4 + Math.sin(t * 0.9 + i) * 0.18, Math.sin(o) * rr * 0.72 - 1);
        g.rotation.set(0, -o, -0.18);
        const f = Math.sin(t * 6.5 + i * 2) * 0.5 * (0.55 + 0.45 * Math.sin(t * 0.7 + i));
        a.rotation.z = f + 0.12;
        b.rotation.z = -f - 0.12;
      });
    }
  }

  private edges(k: Kit) {
    // Hedges and trees in the gaps by the hoop.
    const seeds: [number, number, number, string, 'pom' | 'cone' | 'puff', number][] = [
      [-6.4, -7.1, 1.0, '#6f9d45', 'puff', 26], [-7.5, -6.05, 1.0, '#4f8a55', 'cone', 27], [6.75, -7.05, 1.0, '#6f9d45', 'puff', 28], [7.75, -5.95, 1.05, '#4f8a55', 'cone', 29],
      [-1.75, -8.4, 1.0, '#83ab4b', 'pom', 30], [-2.3, -9.1, 0.8, '#4f8a55', 'cone', 31], [-9.5, -0.9, 0.55, '#83ab4b', 'pom', 32], [9.55, 0.0, 0.5, '#4f8a55', 'cone', 33], [0.35, -9.35, 0.7, '#6f9d45', 'puff', 34], [-9.35, 1.35, 0.5, '#4f8a55', 'cone', 35],
    ];
    for (const [x, z, s, c, kind, seed] of seeds) tree(k, x, z, s, c, kind, seed);
  }

  update(t: number, dt: number) {
    for (const f of this.idle) f(t, dt);
    for (const p of this.plots.values()) {
      if (p.pop >= 1) continue;
      p.pop = Math.min(1, p.pop + dt / 0.75);
      const a = p.pop, spring = 1 - Math.cos(a * Math.PI * 3.2) * Math.exp(-a * 5.2);
      p.group.scale.set(damp(1, 2 - spring, 1, 0.5), Math.max(0.01, spring), damp(1, 2 - spring, 1, 0.5));
      if (a >= 1) p.group.scale.set(1, 1, 1);
    }
  }
}

const coinFace = new Map<string, THREE.Material>();
/** A price tag: a turned wooden penny with the number burnt in, leaning on the plot. */
function pricePenny(n: number) {
  const g = new THREE.Group(), k = new Kit();
  k.add('wood', '#e3b57a', turned([[0, 0], [0.34, 0], [0.36, 0.03], [0.36, 0.09], [0.34, 0.12], [0, 0.12]], 30, 0.025));
  g.add(k.build());
  const key = 'p' + n;
  let m = coinFace.get(key);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.strokeStyle = x.fillStyle = '#6b3d1e';
    x.lineWidth = 5;
    x.beginPath();
    x.arc(64, 64, 55, 0, 7);
    x.stroke();
    x.font = `700 ${n > 9 ? 74 : 86}px "Fredoka Variable"`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n), 63, 69);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    coinFace.set(key, m);
  }
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.33, 30).rotateX(-HALF), m);
  f.position.y = 0.123;
  f.receiveShadow = true;
  g.add(f);
  g.position.set(0, 0.1, 0.02);
  g.rotation.x = 0.16;
  return g;
}
