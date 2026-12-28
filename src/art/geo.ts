import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../shared/rng.ts';
import { LOOK, TILE, material, type Kind } from './materials.ts';

type V2 = [number, number];
export interface Place {
  at?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
  /** Turns the texture a quarter, so the grain runs the other way. */
  cross?: boolean;
  /** Paint worn off: a constant, or left out to use the shape's own edges. */
  wear?: number;
  /** Darkens towards the bottom of the part, like handling grime. */
  grime?: number;
  shadow?: boolean;
  /** Shrinks the weave or grain. */
  fine?: number;
}

const setWear = (g: THREE.BufferGeometry, fn: (i: number) => number) => {
  const p = g.attributes.position, w = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) w[i] = fn(i);
  g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
  return g;
};

/** Projects UVs from positions in world units, so the weave is the same size everywhere. */
export function worldUv(g: THREE.BufferGeometry) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  const n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.copy(b).sub(a).cross(c.sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let k = i; k < i + 3; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
      if (ay >= ax && ay >= az) uv.set([x, -z], k * 2);
      else if (ax >= az) uv.set([z, y], k * 2);
      else uv.set([x, y], k * 2);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** World-sized UVs for something lying flat. */
export function flatUv(g: THREE.BufferGeometry) {
  const p = g.attributes.position, uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
  return g;
}

/** A block with sanded corners. Paint wears off where the normal leaves the axes. */
export function block(w: number, h: number, d: number, r = 0.07, seg = 2) {
  const src = new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) < 0.6 ? 1 : seg, Math.min(r, w / 2.02, h / 2.02, d / 2.02));
  const g = src.index ? src.toNonIndexed() : src;
  const n = g.attributes.normal;
  setWear(g, (i) => Math.min(1, (1 - Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i)))) * 3));
  return worldUv(g);
}

/** Wood turned on a lathe. Corners of the profile are eased, and lose their paint first. */
export function turned(profile: V2[], seg = 26, ease = 0.04) {
  const pts: V2[] = [], wear: number[] = [];
  profile.forEach((p, i) => {
    const a = profile[i - 1], b = profile[i + 1];
    if (!a || !b) return void (pts.push(p), wear.push(0));
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const dot = ((p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])) / (la * lb || 1);
    if (dot > 0.86) return void (pts.push(p), wear.push(0.1));
    const e = Math.min(ease, la * 0.45, lb * 0.45);
    const s: V2 = [p[0] + ((a[0] - p[0]) / la) * e, p[1] + ((a[1] - p[1]) / la) * e], t: V2 = [p[0] + ((b[0] - p[0]) / lb) * e, p[1] + ((b[1] - p[1]) / lb) * e];
    for (const k of e < 0.025 ? [0, 1] : [0, 0.5, 1]) {
      const q = 1 - k;
      pts.push([q * q * s[0] + 2 * q * k * p[0] + k * k * t[0], q * q * s[1] + 2 * q * k * p[1] + k * k * t[1]]);
      wear.push(k === 0 || k === 1 ? 0.5 : 1);
    }
  });
  // Small things don't need many sides.
  seg = Math.min(seg, Math.round(9 + Math.max(...profile.map((p) => p[0])) * 40));
  const src = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), seg);
  setWear(src, (i) => wear[i % pts.length]);
  let len = 0;
  const along = pts.map((p, i) => (len += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0));
  const rMax = Math.max(...pts.map((p) => p[0]));
  const uv = src.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rMax * 6, along[i % pts.length]);
  return src;
}

export function ball(r = 1, w = 18, h = 13) {
  if (r < 0.06) [w, h] = [Math.min(w, 7), Math.min(h, 5)];
  const g = new THREE.SphereGeometry(r, w, h), uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 6, uv.getY(i) * r * 3);
  return g;
}
export function tube(pts: THREE.Vector3[] | THREE.Curve<THREE.Vector3>, r = 0.05, seg = 24, sides = 7, closed = false) {
  const c = Array.isArray(pts) ? new THREE.CatmullRomCurve3(pts, closed) : pts;
  const g = new THREE.TubeGeometry(c, seg, r, sides, closed), uv = g.attributes.uv as THREE.BufferAttribute, l = c.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.5, uv.getX(i) * l);
  return g;
}
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A pillowy cut-out of cloth or thin wood, lying in XY and `depth` thick. */
export function cutout(shape: THREE.Shape, depth = 0.1, bevel = 0.03, curve = 6) {
  const src = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: depth < 0.085 ? 1 : 2, curveSegments: curve, bevelOffset: -bevel });
  src.translate(0, 0, -depth / 2);
  const g = src.index ? src.toNonIndexed() : src, n = g.attributes.normal;
  setWear(g, (i) => (Math.abs(n.getZ(i)) > 0.2 && Math.abs(n.getZ(i)) < 0.95 ? 0.95 : 0.1));
  return worldUv(g);
}
export function shape(pts: V2[], round = 0) {
  const s = new THREE.Shape();
  const n = pts.length;
  if (!round) pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  else
    pts.forEach((p, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), e = Math.min(round, la / 2.05, lb / 2.05);
      const s0: V2 = [p[0] + ((a[0] - p[0]) / la) * e, p[1] + ((a[1] - p[1]) / la) * e], s1: V2 = [p[0] + ((b[0] - p[0]) / lb) * e, p[1] + ((b[1] - p[1]) / lb) * e];
      if (i) s.lineTo(...s0);
      else s.moveTo(...s0);
      s.quadraticCurveTo(p[0], p[1], ...s1);
    });
  s.closePath();
  return s;
}
export function starShape(r = 1, inner = 0.5, points = 5, round = 0.08) {
  return shape(Array.from({ length: points * 2 }, (_, i): V2 => {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? inner * r : r;
    return [Math.cos(a) * k, Math.sin(a) * k];
  }), round * r);
}
export function oval(rx: number, ry = rx, n = 20): V2[] {
  return Array.from({ length: n }, (_, i): V2 => [Math.cos((i / n) * Math.PI * 2) * rx, Math.sin((i / n) * Math.PI * 2) * ry]);
}

/** Cotton wool: a lumpy ball. Radius about 1. */
export function fluff(seed: number, detail = 3, lump = 1) {
  const rng = new Rng(seed), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  const ph = Array.from({ length: 6 }, () => rng.range(0, 6.28)), nor = new Float32Array(p.count * 3);
  const f = (d: THREE.Vector3) => 1 + lump * (Math.sin(d.x * 4.1 + ph[0]) * Math.sin(d.y * 3.7 + ph[1]) * Math.sin(d.z * 4.3 + ph[2]) * 0.17 + Math.sin(d.x * 9.3 + ph[3]) * Math.sin(d.y * 8.9 + ph[4]) * Math.sin(d.z * 9.7 + ph[5]) * 0.07);
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    t1.set(-v.y, v.x, 0.01).normalize();
    t2.crossVectors(v, t1);
    a.copy(v).addScaledVector(t1, 0.02).normalize();
    b.copy(v).addScaledVector(t2, 0.02).normalize();
    a.multiplyScalar(f(a));
    b.multiplyScalar(f(b));
    v.multiplyScalar(f(v));
    p.setXYZ(i, v.x, v.y, v.z);
    a.sub(v);
    b.sub(v);
    a.cross(b).normalize();
    nor.set([a.x, a.y, a.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 3);
  return g;
}

/** Pom-pom: a core with hundreds of snipped yarn ends. Radius about 1. */
export function pom(strands = 240, seed = 3) {
  const rng = new Rng(seed), parts: THREE.BufferGeometry[] = [strip(new THREE.IcosahedronGeometry(0.8, 2))];
  const strand = strip(new THREE.ConeGeometry(0.1, 0.46, 4, 1, true).translate(0, 0.13, 0).toNonIndexed());
  const q = new THREE.Quaternion(), up = v3(0, 1, 0);
  for (let i = 0; i < strands; i++) {
    const y = 1 - (2 * (i + 0.5)) / strands, a = i * 2.39996, r = Math.sqrt(1 - y * y);
    const dir = v3(Math.cos(a) * r + rng.range(-0.16, 0.16), y + rng.range(-0.16, 0.16), Math.sin(a) * r + rng.range(-0.16, 0.16)).normalize();
    parts.push(strand.clone().applyMatrix4(new THREE.Matrix4().compose(dir.clone().multiplyScalar(0.76), q.setFromUnitVectors(up, dir), v3(1, rng.range(0.75, 1.2), 1))));
  }
  return mergeGeometries(parts)!;
}
const strip = (g: THREE.BufferGeometry) => {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
};

/** One long stitch, along +X on the ground: a plump lozenge with five sides. */
const STITCH = (() => {
  const v: number[] = [], n: number[] = [], ix: number[] = [], rings = [[-1, 0.1], [-0.72, 0.95], [0.72, 0.95], [1, 0.1]], S = 4;
  rings.forEach(([x, r], a) => {
    for (let i = 0; i < S; i++) {
      const t = (i / (S - 1)) * Math.PI;
      v.push(x, Math.sin(t) * r, Math.cos(t) * r);
      n.push(x * 0.5, Math.sin(t), Math.cos(t));
      if (a && i) ix.push((a - 1) * S + i - 1, a * S + i - 1, a * S + i, (a - 1) * S + i - 1, a * S + i, (a - 1) * S + i);
    }
  });
  return { v, n, ix };
})();

const u8 = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
const toSrgbless = new THREE.Color();
const dyes = new Map<string, [number, number, number]>();
/** Vertex colours are kept in linear light, 16 bits each, so dark dyes stay clean. */
const dye = (c: string) => {
  let d = dyes.get(c);
  if (!d) dyes.set(c, (d = toSrgbless.set(c).toArray() as [number, number, number]));
  return d;
};

/** Growing vertex buffers for one material. */
class Bin {
  p = new Float32Array(3072);
  n = new Float32Array(3072);
  uv = new Float32Array(2048);
  c = new Float32Array(3072);
  k = new Uint8Array(4096);
  ix = new Uint32Array(4096);
  verts = 0;
  count = 0;
  room(v: number, i: number) {
    while ((this.verts + v) * 3 > this.p.length) {
      for (const key of ['p', 'n', 'uv', 'c', 'k'] as const) {
        const old = this[key], big = new (old.constructor as Float32ArrayConstructor)(old.length * 2);
        big.set(old as Float32Array);
        (this[key] as unknown) = big;
      }
    }
    while (this.count + i > this.ix.length) {
      const big = new Uint32Array(this.ix.length * 2);
      big.set(this.ix);
      this.ix = big;
    }
  }
}

/** Development only: triangles made for each kind. */
export const tally: Record<string, number> = {};
let seedling = 1;
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), M4 = new THREE.Matrix4(), N3 = new THREE.Matrix3();
/** Collects parts, then bakes them into one mesh of cloth and one of everything hard. */
export class Kit {
  private bins = new Map<string, Bin>();
  rng = new Rng((seedling += 77));
  private bin(kind: Kind, shadow: boolean) {
    const key = `${LOOK[kind].cloth ? 'cloth' : 'hard'}|${shadow ? 1 : 0}`;
    let b = this.bins.get(key);
    if (!b) this.bins.set(key, (b = new Bin()));
    return b;
  }

  add(kind: Kind, color: string, g: THREE.BufferGeometry, o: Place = {}) {
    const b = this.bin(kind, o.shadow !== false), pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, wear = g.attributes.wear, idx = g.index;
    const n = pos.count, m = idx ? idx.count : n, sc = o.scale ?? 1, look = LOOK[kind], d = dye(color);
    b.room(n, m);
    M4.compose(P3.set(...(o.at ?? [0, 0, 0])), Q.setFromEuler(E.set(...(o.rot ?? [0, 0, 0]))), typeof sc === 'number' ? S3.set(sc, sc, sc) : S3.set(...sc));
    N3.getNormalMatrix(M4);
    const e = M4.elements, q = N3.elements, t = ((typeof sc === 'number' ? sc : 1) * (o.fine ?? 1)) / TILE[kind], du = this.rng.next(), dv = this.rng.next();
    let lo = 0, hi = 1;
    if (o.grime) {
      lo = Infinity;
      hi = -Infinity;
      for (let i = 0; i < n; i++) {
        lo = Math.min(lo, pos.getY(i));
        hi = Math.max(hi, pos.getY(i));
      }
    }
    const v0 = b.verts;
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i), v = v0 + i;
      b.p[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      b.p[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      b.p[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const ax = q[0] * nx + q[3] * ny + q[6] * nz, ay = q[1] * nx + q[4] * ny + q[7] * nz, az = q[2] * nx + q[5] * ny + q[8] * nz, l = Math.hypot(ax, ay, az);
      // Collapsed triangles have no normal, and one bad pixel becomes a black square when blurred.
      if (l > 1e-6) {
        b.n[v * 3] = ax / l;
        b.n[v * 3 + 1] = ay / l;
        b.n[v * 3 + 2] = az / l;
      } else b.n[v * 3 + 1] = 1;
      const a = uv.getX(i) * t, c = uv.getY(i) * t;
      b.uv[v * 2] = (o.cross ? c : a) + du;
      b.uv[v * 2 + 1] = (o.cross ? a : c) + dv;
      const f = o.grime ? 1 - o.grime * (1 - (y - lo) / (hi - lo || 1)) : 1;
      b.c[v * 3] = d[0] * f;
      b.c[v * 3 + 1] = d[1] * f;
      b.c[v * 3 + 2] = d[2] * f;
      b.k[v * 4] = look.layer;
      b.k[v * 4 + 1] = u8(look.rough);
      b.k[v * 4 + 2] = look.flag;
      b.k[v * 4 + 3] = u8(o.wear ?? (wear ? wear.getX(i) : 0));
    }
    const flip = M4.determinant() < 0;
    for (let i = 0; i < m; i += 3) {
      const A = idx ? idx.getX(i) : i, B = idx ? idx.getX(i + 1) : i + 1, D = idx ? idx.getX(i + 2) : i + 2;
      b.ix[b.count + i] = v0 + A;
      b.ix[b.count + i + 1] = v0 + (flip ? D : B);
      b.ix[b.count + i + 2] = v0 + (flip ? B : D);
    }
    tally[kind + ' ' + g.type] = (tally[kind + ' ' + g.type] ?? 0) + m / 3;
    b.verts += n;
    b.count += m;
    return this;
  }

  /** Running stitch along a line of points. `up` is the way the cloth faces. */
  stitch(color: string, pts: THREE.Vector3[], o: { up?: THREE.Vector3; len?: number; gap?: number; thick?: number; closed?: boolean } = {}) {
    const { up = v3(0, 1, 0), len = 0.15, gap = 0.1, thick = 0.026 } = o, list = o.closed ? [...pts, pts[0]] : pts;
    const at = [0];
    for (let i = 1; i < list.length; i++) at.push(at[i - 1] + list[i].distanceTo(list[i - 1]));
    const total = at[at.length - 1], count = Math.max(1, Math.round(total / (len + gap))), step = total / count, frac = len / (len + gap);
    let seg = 1;
    const point = (s: number, out: THREE.Vector3) => {
      while (seg < list.length - 1 && at[seg] < s) seg++;
      while (seg > 1 && at[seg - 1] > s) seg--;
      return out.lerpVectors(list[seg - 1], list[seg], (s - at[seg - 1]) / (at[seg] - at[seg - 1] || 1));
    };
    const b = this.bin('yarn', false), d = dye(color), a = v3(0, 0, 0), c = v3(0, 0, 0), x = v3(0, 0, 0), y = v3(0, 0, 0), z = v3(0, 0, 0), S = STITCH, V = S.v.length / 3;
    for (let i = 0; i < count; i++) {
      point(i * step, a);
      point((i + frac) * step, c);
      x.subVectors(c, a);
      const l = x.length();
      if (l < 1e-4) continue;
      x.divideScalar(l);
      z.crossVectors(x, up);
      if (z.lengthSq() < 1e-6) continue;
      z.normalize();
      y.crossVectors(z, x);
      a.add(c).multiplyScalar(0.5);
      b.room(V, S.ix.length);
      const w = thick * this.rng.range(0.92, 1.14), h = thick * 0.95, L = l / 2, v0 = b.verts, ru = this.rng.next();
      for (let k = 0; k < V; k++) {
        const px = S.v[k * 3], py = S.v[k * 3 + 1], pz = S.v[k * 3 + 2], nx = S.n[k * 3], ny = S.n[k * 3 + 1], nz = S.n[k * 3 + 2], v = v0 + k;
        for (const [e, X, Y, Z] of [[0, x.x, y.x, z.x], [1, x.y, y.y, z.y], [2, x.z, y.z, z.z]] as const) {
          b.p[v * 3 + e] = a.getComponent(e) + X * px * L + Y * py * h + Z * pz * w;
          b.n[v * 3 + e] = X * nx + Y * ny + Z * nz;
          b.c[v * 3 + e] = d[e];
        }
        b.uv[v * 2] = pz * 0.12 + ru;
        b.uv[v * 2 + 1] = px * L * 2;
        b.k.set([LOOK.yarn.layer, u8(0.9), 0, 0], v * 4);
      }
      for (let k = 0; k < S.ix.length; k++) b.ix[b.count + k] = v0 + S.ix[k];
      tally.stitch = (tally.stitch ?? 0) + S.ix.length / 3;
      b.verts += V;
      b.count += S.ix.length;
    }
    return this;
  }

  /** Copies everything collected so far into another kit, moved by a matrix. */
  into(other: Kit, m: THREE.Matrix4) {
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = v3(0, 0, 0), flip = m.determinant() < 0;
    for (const [key, a] of this.bins) {
      let b = other.bins.get(key);
      if (!b) other.bins.set(key, (b = new Bin()));
      b.room(a.verts, a.count);
      for (let i = 0; i < a.verts; i++) {
        v.fromArray(a.p, i * 3).applyMatrix4(m).toArray(b.p, (b.verts + i) * 3);
        v.fromArray(a.n, i * 3).applyMatrix3(nm).normalize().toArray(b.n, (b.verts + i) * 3);
      }
      b.uv.set(a.uv.subarray(0, a.verts * 2), b.verts * 2);
      b.c.set(a.c.subarray(0, a.verts * 3), b.verts * 3);
      b.k.set(a.k.subarray(0, a.verts * 4), b.verts * 4);
      for (let i = 0; i < a.count; i += 3) {
        b.ix[b.count + i] = a.ix[i] + b.verts;
        b.ix[b.count + i + 1] = a.ix[i + (flip ? 2 : 1)] + b.verts;
        b.ix[b.count + i + 2] = a.ix[i + (flip ? 1 : 2)] + b.verts;
      }
      b.verts += a.verts;
      b.count += a.count;
    }
  }

  build(): THREE.Group {
    const out = new THREE.Group();
    for (const [key, b] of this.bins) {
      const [set, shadow] = key.split('|') as ['cloth' | 'hard', string], g = new THREE.BufferGeometry(), V = b.verts;
      // Normals and dyes are packed small: a tablet has to move all of this every frame.
      const nn = new Int8Array(V * 4), cc = new Uint16Array(V * 3);
      for (let i = 0; i < V; i++) for (let e = 0; e < 3; e++) {
        nn[i * 4 + e] = Math.round(b.n[i * 3 + e] * 127);
        cc[i * 3 + e] = Math.min(65535, b.c[i * 3 + e] * 65535);
      }
      g.setAttribute('position', new THREE.BufferAttribute(b.p.slice(0, V * 3), 3));
      const ib = new THREE.InterleavedBuffer(nn, 4);
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 0, true));
      g.setAttribute('uv', new THREE.BufferAttribute(b.uv.slice(0, V * 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(cc, 3, true));
      g.setAttribute('kit', new THREE.BufferAttribute(b.k.slice(0, V * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(V < 65536 ? new Uint16Array(b.ix.subarray(0, b.count)) : b.ix.slice(0, b.count), 1));
      const m = new THREE.Mesh(g, material(set));
      m.castShadow = shadow === '1';
      m.receiveShadow = true;
      out.add(m);
    }
    this.bins.clear();
    return out;
  }
}
