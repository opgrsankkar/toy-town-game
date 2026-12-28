import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, ball, block, cutout, flatUv, fluff, oval, shape, tube, turned, v3 } from '../art/geo.ts';
import { LabelAtlas } from '../art/lettering.ts';
import { C } from '../art/materials.ts';
import { landmark } from '../art/landmarks.ts';
import { crate, makeShop, tree } from '../art/shops.ts';
import { makePenny } from '../art/tokens.ts';
import { DISTRICTS, SPACES } from '../shared/town.ts';
import { Rng, damp } from '../shared/rng.ts';
import { HALF_TOWN, SPOTS, TILE_D, TILE_W, edge, outness, road } from './track.ts';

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

/** Bends something turned on a lathe, `HALF_TOWN` across, to follow the edge of town. */
function round(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), q = edge(a, Math.hypot(x, z) - HALF_TOWN), out = n.getX(i) * Math.cos(a) + n.getZ(i) * Math.sin(a);
    p.setX(i, q.x);
    p.setZ(i, q.z);
    n.setXYZ(i, q.nx * out, n.getY(i), q.nz * out);
  }
  return g;
}
/** Stretches a flat disc of radius 1 into the shape of the town, `size` across. */
function squared(g: THREE.BufferGeometry, size: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
    if (d < 1e-6) continue;
    const k = (size / HALF_TOWN) / outness(x / d, z / d);
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  return g;
}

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
  plots = new Map<number, { group: THREE.Group; paper: THREE.Group; level: number; pop: number; color: string }>();
  /** Where the dice land. */
  green = { x: 0, z: -0.95, r: 1.05 };
  /** The town hall clock: money from the town comes out here. */
  hall = { x: 0, z: -5.35 };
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
    // A cloth of washed linen squares, sewn together, under the frame.
    const cloth = ['#8fb3b0', '#9dbdb6', '#86a9aa', '#a8c4ba'];
    const S = 5.2, r = new Rng(3);
    for (let i = -8; i < 8; i++) for (let j = -9; j < 7; j++) {
      const g = new THREE.PlaneGeometry(S, S, 4, 4).rotateX(-HALF), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v) / (S / 2), z = p.getZ(v) / (S / 2);
        p.setY(v, 0.09 * (1 - Math.pow(Math.max(Math.abs(x), Math.abs(z)), 6)));
      }
      g.computeVertexNormals();
      k.add('linen', cloth[(i * 3 + j * 5 + 80) % 4], flatUv(g), { at: [(i + 0.5) * S + 0.6, -0.98, (j + 0.5) * S - 0.4], cross: r.next() > 0.5 });
    }
    for (let i = -8; i <= 5; i++) {
      if (i >= -5) k.stitch('#f3ead4', [v3(i * S + 0.72, -0.9, -40), v3(i * S + 0.72, -0.9, 22)], { len: 0.26, gap: 0.2, thick: 0.035 });
      k.stitch('#f3ead4', [v3(-30, -0.9, i * S - 0.28), v3(30, -0.9, i * S - 0.28)], { len: 0.26, gap: 0.2, thick: 0.035 });
    }
  }

  private land(k: Kit) {
    // A wooden frame, like the ones quilts are made on: a flat inner rail, a round outer one, and brass screws.
    const rail = (color: string, profile: [number, number][], ease: number) => k.add('wood', color, round(turned(profile.map(([o, y]): [number, number] => [HALF_TOWN + o, y]), 260, ease)), { fine: 0.8 });
    rail('#d9a869', [[-0.02, -0.9], [0.26, -0.92], [0.26, 0.02], [-0.02, 0.05]], 0.07);
    rail('#e7bd84', [[0.27, -0.98], [0.76, -0.98], [0.78, 0.2], [0.29, 0.24]], 0.11);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.25 + i / 2), p = edge(a, 0.53);
      k.add('brass', '#f0cd80', turned([[0, 0], [0.23, 0], [0.23, 0.03], [0.2, 0.08], [0, 0.1]], 22, 0.03), { at: [p.x, 0.21, p.z] });
      k.add('enamel', '#7a4a16', block(0.27, 0.02, 0.045, 0.008, 1), { at: [p.x, 0.305, p.z], rot: [0, a * 2.7, 0], shadow: false });
    }

    // Linen stretched over the frame, then one big lawn of felt sewn on top.
    k.add('linen', C.cream, flatUv(squared(new THREE.CircleGeometry(1, 128).rotateX(-HALF), HALF_TOWN)), { at: [0, -0.03, 0] });
    const R = HALF_TOWN - 0.24, g = squared(new THREE.RingGeometry(0.001, 1, 160, 40).rotateX(-HALF), R), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = outness(x, z) * HALF_TOWN;
      p.setY(i, 0.035 + Math.sin(x * 0.9 + 1) * Math.sin(z * 0.8) * 0.02 - 0.05 * Math.exp(-Math.pow((R - 0.3 - d) / 0.1, 2)));
    }
    g.computeVertexNormals();
    k.add('felt', '#82a852', flatUv(g));
    k.add('felt', '#7da447', round(new THREE.TorusGeometry(HALF_TOWN - 0.24, 0.05, 8, 260).rotateX(HALF)));
    k.stitch('#f7efd8', Array.from({ length: 220 }, (_, i) => { const q = edge((i / 220) * 6.28319, -0.5); return v3(q.x, 0.03, q.z); }), { closed: true, len: 0.24, gap: 0.16, thick: 0.034 });
    const lawn = new THREE.Color('#9cc463').convertSRGBToLinear(), r = new Rng(8);
    for (let i = 0; i < 6900; i++) {
      const x = r.range(-R, R), z = r.range(-R, R);
      if (outness(x, z) * HALF_TOWN < R - 0.1) this.hairs.tuft(x, 0.06, z, lawn, 0.3);
    }
    for (let i = 0; i < 900; i++) {
      const q = edge((i / 900) * 6.28319, -0.24);
      this.hairs.tuft(q.x, 0.03, q.z, lawn, 0.26, [q.nx, q.nz]);
    }
    // Lighter and darker meadows, each a separate piece of felt.
    this.meadow(k, 3.35, 4.9, 2.35, 0.72, '#a0c365', 24);
    this.meadow(k, this.green.x, this.green.z, 1.72, 1.32, '#a9cc6c', 23, 0.012);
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

  /** The patches, each with its word sewn on a linen label. */
  private patches(k: Kit) {
    const special = '#f1dfb9';
    const atlas = new LabelAtlas(SPACES.map((s) => ({ lines: s.lines, big: s.big, color: '#2b1715' })));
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
    this.plots.set(i, { group, paper, level: -1, pop: 1, color: '' });
  }

  /** Puts up, or improves, a shop. False when it stands there already. */
  build(i: number, level: number, ownerColor: string) {
    const p = this.plots.get(i)!;
    if (p.level === level && (level < 0 || p.color === ownerColor)) return false;
    p.level = level;
    p.color = ownerColor;
    p.group.clear();
    if (level < 0) {
      p.group.add(p.paper);
      return true;
    }
    const k = makeShop(SPACES[i].id, level);
    // The owner's pennant.
    k.add('wood', C.beech, turned([[0, 0], [0.032, 0], [0.026, 1.5], [0, 1.52]], 10), { at: [-0.8, 0.05, 0.62] });
    k.add('paint', ownerColor, ball(0.075, 12, 9), { at: [-0.8, 1.6, 0.62] });
    // Cream round the edge, because the roof behind may be the same colour.
    k.add('felt', '#fff3d6', cutout(shape([[-0.02, 0.09], [0.8, -0.18], [-0.02, -0.49]], 0.04), 0.03, 0.01), { at: [-0.77, 1.52, 0.6], rot: [0, 0.12, 0] });
    k.add('felt', ownerColor, cutout(shape([[0, 0], [0.62, -0.18], [0, -0.4]], 0.04), 0.03, 0.02), { at: [-0.77, 1.52, 0.635], rot: [0, 0.12, 0] });
    p.group.add(k.build());
    p.pop = 0;
    return true;
  }

  private landmark(k: Kit, i: number) {
    const s = SPACES[i], { x, z, yaw } = SPOTS[i].plot, m = flat(x, 0.04, z, yaw), { kit, sails } = landmark(s.kind);
    if (s.kind === 'post') m.multiply(new THREE.Matrix4().makeScale(0.78, 0.78, 0.78)).premultiply(new THREE.Matrix4().makeTranslation(0, 0.17, 0));
    kit.into(k, m);
    if (!sails) return;
    const hub = new THREE.Group(), turn = sails.build();
    turn.position.z = 0.56;
    hub.add(turn);
    hub.position.set(x, 1.62, z);
    hub.rotation.y = yaw;
    this.root.add(hub);
    this.idle.push((t, dt) => (turn.rotation.z -= dt * (0.7 + 0.25 * Math.sin(t * 0.4))));
  }

  /** The middle of town: market square, duck pond, the little railway and the green. */
  private middle(k: Kit) {
    // Pond: blue felt under a satin ribbon shore, with stitched ripples.
    const px = -3.35, pz = 4.9, pond = wobble(2.05, 0.62, 36, 0.09, 31);
    k.add('felt', '#f0dfb6', cutout(shape(pond.map(([a, b]): [number, number] => [a * 1.13, b * 1.16]), 0.2), 0.03, 0.02, 4), { ...lay, at: [px, 0.1, pz] });
    k.add('felt', '#58aebb', cutout(shape(pond, 0.2), 0.02, 0.015, 4), { ...lay, at: [px, 0.128, pz] });
    for (const s of [0.42, 0.7]) k.stitch('#d9f0ee', pond.map(([a, b]) => v3(px + a * s, 0.157, pz - b * s)), { closed: true, len: 0.19, gap: 0.17, thick: 0.018 });
    for (const [a, b, r] of [[-1.35, -0.12, 0.17], [1.3, 0.16, 0.14], [-0.6, 0.33, 0.12]] as const) {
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
        d.position.set(px + Math.cos(a) * rr * 2.1, 0.13 + Math.sin(t * 1.8 + o) * 0.012, pz + Math.sin(a) * rr * 0.5);
        d.rotation.set(0, -a - HALF, Math.sin(t * 1.8 + o) * 0.05);
      });
    }

    // The market square: a paving of cut wooden rounds, and a clock tower in the middle.
    const { x: cx, z: cz } = this.hall, r = new Rng(12);
    k.add('felt', '#e7d2a4', cutout(shape(wobble(1.42, 1.95, 36, 0.03, 44), 0.2), 0.03, 0.02, 4), { ...lay, at: [cx, 0.1, cz] });
    for (let ring = 0; ring < 5; ring++) {
      const n = 7 + ring * 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832 + ring * 0.3, q = (0.42 + ring * 0.39);
        if (q > 1.4) continue;
        k.add('wood', ['#d9b27e', '#e6c696', '#c99a63', '#dfbd8b'][r.int(0, 3)], turned([[0, 0], [0.16, 0], [0.155, 0.03], [0, 0.035]], 12, 0.012), { at: [cx + Math.cos(a) * q * 0.82, 0.115, cz + Math.sin(a) * q * 1.22], rot: [0, r.range(0, 6), 0], scale: [r.range(0.95, 1.15), 1, r.range(0.85, 1)], shadow: false });
      }
    }
    this.clockTower(k, cx, cz - 0.45);
    const stall = (x: number, z: number, a: string, b: string, fill: string, ry: number) => {
      const s = new Kit();
      s.add('wood', C.beech, block(0.8, 0.34, 0.4, 0.04), { at: [0, 0.18, 0] });
      for (let i = 0; i < 12; i++) s.add('felt', i % 5 ? fill : a, ball(0.065, 8, 6), { at: [-0.3 + (i % 6) * 0.12, 0.38, i < 6 ? -0.06 : 0.08] });
      for (const e of [-1, 1]) for (const f of [-1, 1]) s.add('wood', C.walnut, block(0.035, 0.86, 0.035, 0.01, 1), { at: [e * 0.4, 0.43, f * 0.22], cross: true });
      for (let i = 0; i < 6; i++) for (const f of [1, -1]) s.add('felt', i % 2 ? b : a, cutout(shape([[-0.078, 0], [0.078, 0], [0.078, -0.32], [0, -0.38], [-0.078, -0.32]], 0.03), 0.02, 0.01), { at: [(i - 2.5) * 0.157, 0.98, f * 0.01], rot: [f * -0.98, 0, 0] });
      s.into(k, flat(x, 0.12, z, ry));
    };
    stall(cx - 0.62, cz + 0.95, '#e8674c', C.white, '#f2b63c', 0.2);
    stall(cx + 0.62, cz + 1.2, '#4f8f5c', C.white, '#e8674c', -0.2);
    crate(k, cx - 0.92, cz - 0.05, '#d23f36', 0.9, 0.3);
    crate(k, cx + 0.95, cz + 0.2, '#f2b63c', 0.9, -0.25);

    // Embroidered compass on the green, where the dice land.
    const g = this.green;
    k.stitch('#fbf3dc', oval(1.36, 1.0, 60).map(([a, b]) => v3(g.x + a, 0.075, g.z + b)), { closed: true, len: 0.1, gap: 0.07, thick: 0.02 });

    this.railway(k);
    for (const [x, z, s, c, kind, seed] of [
      [-1.25, 0.75, 0.7, '#83ab4b', 'pom', 12], [-0.72, 1.3, 0.42, '#5f9a57', 'cone', 13], [0, -8.05, 0.55, '#6f9d45', 'puff', 9], [-0.75, -7.75, 0.42, '#4f8a55', 'cone', 6],
      [0, 5.05, 0.8, '#6f9d45', 'puff', 17], [2.1, 4.75, 0.72, '#83ab4b', 'pom', 16], [3.0, 5.2, 0.55, '#4f8a55', 'cone', 15], [3.9, 4.7, 0.78, '#6f9d45', 'puff', 5], [4.9, 5.1, 0.62, '#83ab4b', 'pom', 3],
    ] as const) if (s) tree(k, x, z, s, c, kind, seed);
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
    // Round the market square, for ever.
    const half: [number, number][] = [[0, -9.05], [1.1, -8.9], [1.72, -8.1], [1.74, -6.8], [1.72, -5.4], [1.72, -4.1], [1.62, -3.2], [1.0, -2.6]];
    const c = new THREE.CatmullRomCurve3([...half, [0, -2.5] as [number, number], ...half.slice(1).reverse().map(([x, z]): [number, number] => [-x, z])].map(([x, z]) => v3(x, 0, z)), true, 'centripetal');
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
        mat.compose(v3(p.at.x + p.age * 0.06, p.at.y + p.age * 1.0, p.at.z - p.age * 0.1), q.setFromEuler(e.set(p.spin, p.age * 2, 0)), v3(s, s, s));
        m.setMatrixAt(i, mat);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }

  private flowers(k: Kit) {
    const r = new Rng(77), cols = ['#fff6e2', '#f2b63c', '#e78a94', '#e8674c', '#b596c9'];
    const free = (x: number, z: number) => SPOTS.every((s) => (Math.abs(s.x - x) > 1.25 || Math.abs(s.z - z) > 1.25) && (Math.abs(s.plot.x - x) > 1.15 || Math.abs(s.plot.z - z) > 1.0)) && outness(x, z) * HALF_TOWN < HALF_TOWN - 0.75 && !(Math.abs(x) < 2.1 && z < 0.4) && !(x < -1 && x > -5.8 && z > 4 && z < 5.8);
    let n = 0;
    for (let i = 0; i < 900 && n < 72; i++) {
      const x = r.range(-HALF_TOWN, HALF_TOWN), z = r.range(-HALF_TOWN, HALF_TOWN);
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
        const o = t * 0.16 + i * 2.6, rr = 3.4 + i * 1.5 + Math.sin(t * 0.21 + i) * 0.5;
        g.position.set(Math.cos(o) * rr, 3.0 + i * 0.4 + Math.sin(t * 0.9 + i) * 0.18, Math.sin(o) * rr * 0.72 - 1);
        g.rotation.set(0, -o, -0.18);
        const f = Math.sin(t * 6.5 + i * 2) * 0.5 * (0.55 + 0.45 * Math.sin(t * 0.7 + i));
        a.rotation.z = f + 0.12;
        b.rotation.z = -f - 0.12;
      });
    }
  }

  private edges(k: Kit) {
    // Hedges and trees in the gaps by the frame.
    const seeds: [number, number, number, string, 'pom' | 'cone' | 'puff', number][] = [
      [-9.35, -8.0, 0.75, '#4f8a55', 'cone', 27], [-8.75, -8.85, 0.5, '#83ab4b', 'pom', 29], [9.35, -8.0, 0.75, '#6f9d45', 'puff', 28], [8.75, -8.85, 0.5, '#4f8a55', 'cone', 26],
      [0, -9.95, 0.85, '#83ab4b', 'pom', 30], [-0.95, -9.95, 0.65, '#4f8a55', 'cone', 31], [0.95, -9.95, 0.65, '#6f9d45', 'puff', 34], [9.3, 8.75, 0.72, '#4f8a55', 'cone', 33], [-9.3, 8.75, 0.72, '#6f9d45', 'puff', 35],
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

/** A price tag: a turned wooden penny leaning on the plot. */
function pricePenny(n: number) {
  const g = makePenny(n, 0.42, true);
  g.position.set(0, 0.1, 0.02);
  g.rotation.x = 0.16;
  return g;
}
