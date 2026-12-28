import { Rng } from '../shared/rng.ts';

/**
 * Every surface is made here. Each builder fills a tileable height field, which becomes
 * a normal map and a grey albedo that materials tint. No picture files are used.
 */
export type Cloth = 'felt' | 'wool' | 'ribbon' | 'wood' | 'linen' | 'paper' | 'yarn' | 'cotton';
export const N = 512;

export interface Field {
  h: Float32Array;
  a: Float32Array;
  /** Loose noise in 0..1. Paint chips along it. */
  n: Float32Array;
  normal: number;
  cavity: number;
}
const field = (normal: number, cavity: number): Field => ({ h: new Float32Array(N * N), a: new Float32Array(N * N).fill(1), n: new Float32Array(N * N), normal, cavity });
const fract = (x: number) => x - Math.floor(x);

function noise(rng: Rng, fx: number, fy: number) {
  const g = new Float32Array(fx * fy).map(() => rng.next());
  return (x: number, y: number) => {
    const u = (x / N) * fx, v = (y / N) * fy;
    const x0 = Math.floor(u), y0 = Math.floor(v);
    let tx = u - x0, ty = v - y0;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const at = (i: number, j: number) => g[(((j % fy) + fy) % fy) * fx + (((i % fx) + fx) % fx)];
    const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return a * (1 - ty) + b * ty;
  };
}

function fibres(f: Field, rng: Rng, count: number, len: number, height: number, tone: number) {
  for (let i = 0; i < count; i++) {
    let x = rng.next() * N, y = rng.next() * N, ang = rng.next() * Math.PI * 2;
    const curl = rng.range(-0.1, 0.1), l = len * rng.range(0.4, 1.4), up = height * rng.range(0.3, 1), t = tone * rng.range(-1, 1) * 0.6;
    for (let s = 0; s < l; s++) {
      const p = (((y | 0) + N) % N) * N + (((x | 0) + N) % N);
      f.h[p] = Math.min(1.25, f.h[p] + up * Math.sin((s / l) * Math.PI));
      f.a[p] *= 1 + t;
      x += Math.cos(ang);
      y += Math.sin(ang);
      ang += curl;
    }
  }
}
const each = (fn: (x: number, y: number, i: number) => void) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fn(x, y, y * N + x);
};

const builders: Record<Cloth, () => Field> = {
  /** Pressed wool: clumps, then a tangle of long hairs lying over them. */
  felt() {
    const f = field(2.9, 0.34), rng = new Rng(207);
    const a = noise(rng, 7, 7), b = noise(rng, 34, 34), c = noise(rng, 110, 110);
    each((x, y, i) => {
      f.h[i] = 0.36 + a(x, y) * 0.07 + b(x, y) * 0.12 + c(x, y) * 0.1;
      f.a[i] = 0.96 + a(y, x) * 0.04 + b(y, x) * 0.05;
    });
    fibres(f, rng, 13500, 30, 0.24, 0.13);
    fibres(f, rng, 700, 70, 0.3, 0.3);
    return f;
  },
  /** Stocking stitch. */
  wool() {
    const f = field(5.2, 0.6), rng = new Rng(19), n = 10, vary = noise(rng, n, n);
    each((x, y, i) => {
      const u = fract((x / N) * n) - 0.5, v = (y / N) * n;
      const lx = (Math.abs(u) - 0.25) / 0.25, t = fract(v + Math.abs(u) * 1.6) - 0.5;
      const across = Math.sqrt(Math.max(0, 1 - lx * lx * 0.96));
      f.h[i] = across * (1 - Math.pow(Math.abs(t * 2), 3) * 0.85) * 0.92 + Math.sin((t * 5 + lx * 1.4 * Math.sign(u)) * Math.PI * 2) * 0.07 * across;
      f.a[i] = 0.93 + vary(x, y) * 0.12;
    });
    fibres(f, rng, 2600, 16, 0.14, 0.12);
    return f;
  },
  /** Grosgrain: fine ribs across the ribbon. `y` runs along it. */
  ribbon() {
    const f = field(3.6, 0.42), rng = new Rng(61), w = noise(rng, 5, 40), n = 44;
    each((x, y, i) => {
      const t = fract((y / N) * n + (w(x, y) - 0.5) * 0.18);
      f.h[i] = Math.sin(t * Math.PI) * 0.8 + Math.sin(fract((x / N) * 90) * Math.PI) * 0.12;
      f.a[i] = 0.95 + w(x, y) * 0.08;
    });
    fibres(f, rng, 260, 14, 0.1, 0.1);
    return f;
  },
  /** Beech: long flecks and slow rings. The grain runs along `x`. */
  wood() {
    const f = field(1.9, 0.34), rng = new Rng(83);
    const g = noise(rng, 2, 6), fine = noise(rng, 4, 170), chip = noise(rng, 26, 30), chip2 = noise(rng, 90, 90), broad = noise(rng, 3, 3);
    each((x, y, i) => {
      const r = fract((y / N) * 6 + g(x, y) * 2.1);
      const ring = Math.pow(Math.abs(r - 0.5) * 2, 2.6);
      f.h[i] = 0.62 - ring * 0.2 + fine(x, y) * 0.3;
      f.a[i] = 1.05 - ring * 0.2 - fine(x, y) * 0.13 + broad(x, y) * 0.05;
      f.n[i] = chip(x, y) * 0.65 + chip2(x, y) * 0.35;
    });
    for (let k = 0; k < 900; k++) {
      const x = rng.int(0, N - 1), y = rng.int(0, N - 1), l = rng.int(6, 26);
      for (let s = 0; s < l; s++) {
        const p = y * N + ((x + s) % N);
        f.a[p] *= 0.86;
        f.h[p] -= 0.12;
      }
    }
    return f;
  },
  /** Plain weave with slubby threads. */
  linen() {
    const f = field(3.6, 0.5), rng = new Rng(5), n = 36, wob = noise(rng, 14, 14);
    const tx = new Float32Array(n).map(() => rng.range(0.87, 1.09)), ty = new Float32Array(n).map(() => rng.range(0.87, 1.09));
    each((x, y, i) => {
      const w = (wob(x, y) - 0.5) * 0.3, u = (x / N) * n + w, v = (y / N) * n + w;
      const cu = ((Math.floor(u) % n) + n) % n, cv = ((Math.floor(v) % n) + n) % n, fu = fract(u) - 0.5, fv = fract(v) - 0.5;
      const over = (cu + cv) % 2 === 0, c = over ? fv : fu, l = over ? fu : fv;
      f.h[i] = Math.sqrt(Math.max(0, 1 - Math.pow(c * 2.15, 2))) * (0.55 + 0.45 * Math.cos(l * Math.PI));
      f.a[i] = over ? ty[cv] : tx[cu];
    });
    fibres(f, rng, 700, 18, 0.14, 0.12);
    return f;
  },
  paper() {
    const f = field(0.9, 0.12), rng = new Rng(41), g = noise(rng, 5, 5), s = noise(rng, 170, 170);
    each((x, y, i) => {
      f.h[i] = 0.55 + s(x, y) * 0.25 + g(x, y) * 0.1;
      f.a[i] = 0.95 + g(x, y) * 0.07 + (s(y, x) > 0.95 ? -0.1 : 0);
    });
    fibres(f, rng, 900, 15, 0.07, 0.16);
    return f;
  },
  /** Twisted plies. `x` goes round the strand, `y` along it. */
  yarn() {
    const f = field(4.4, 0.6), rng = new Rng(29);
    each((x, y, i) => {
      const t = fract((x / N) * 3 + (y / N) * 6);
      f.h[i] = Math.pow(Math.sin(t * Math.PI), 0.7) * 0.9;
    });
    fibres(f, rng, 1500, 22, 0.16, 0.12);
    return f;
  },
  cotton() {
    const f = field(2.2, 0.2), rng = new Rng(97), a = noise(rng, 9, 9), b = noise(rng, 40, 40);
    each((x, y, i) => (f.h[i] = 0.4 + a(x, y) * 0.3 + b(x, y) * 0.22));
    fibres(f, rng, 7000, 34, 0.16, 0.05);
    return f;
  },
};

const fields = new Map<Cloth, Field>();
export function fieldOf(kind: Cloth): Field {
  let f = fields.get(kind);
  if (!f) fields.set(kind, (f = builders[kind]()));
  return f;
}

/** RGBA pixels: grey albedo (tops out near 0.62, so tints have headroom). */
export function albedoPixels(kind: Cloth) {
  const f = fieldOf(kind), out = new Uint8Array(N * N * 4);
  each((_x, _y, i) => {
    const c = Math.min(255, f.a[i] * (1 - f.cavity * (1 - Math.min(1, f.h[i]))) * 158);
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = c;
    out[i * 4 + 3] = 255;
  });
  return out;
}
/** RGBA pixels: tangent-space normal, with the chip noise in alpha. */
export function normalPixels(kind: Cloth) {
  const f = fieldOf(kind), out = new Uint8Array(N * N * 4);
  each((x, y, i) => {
    const l = f.h[y * N + ((x + N - 1) % N)], r = f.h[y * N + ((x + 1) % N)], d = f.h[((y + N - 1) % N) * N + x], u = f.h[((y + 1) % N) * N + x];
    const nx = (l - r) * f.normal, ny = (d - u) * f.normal, inv = 1 / Math.hypot(nx, ny, 1);
    out[i * 4] = (nx * inv * 0.5 + 0.5) * 255;
    out[i * 4 + 1] = (ny * inv * 0.5 + 0.5) * 255;
    out[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
    out[i * 4 + 3] = f.n[i] * 255;
  });
  return out;
}

/** Everything the board shader needs, in one RGBA image: normal x and y, tone (linear, over 1.5), chip noise. */
export function packed(kind: Cloth) {
  const f = fieldOf(kind), out = new Uint8Array(N * N * 4), H = f.h, tone = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) tone[i] = Math.min(1, (Math.pow(Math.min(1, f.a[i] * (1 - f.cavity * (1 - Math.min(1, H[i]))) * 0.62), 2.2) * 2.8) / 1.5);
  each((x, y, i) => {
    const nx = (H[y * N + ((x + N - 1) & (N - 1))] - H[y * N + ((x + 1) & (N - 1))]) * f.normal;
    const ny = (H[((y + N - 1) & (N - 1)) * N + x] - H[((y + 1) & (N - 1)) * N + x]) * f.normal;
    const inv = 127.5 / Math.hypot(nx, ny, 1);
    out[i * 4] = nx * inv + 127.5;
    out[i * 4 + 1] = ny * inv + 127.5;
    out[i * 4 + 2] = tone[i] * 255;
    out[i * 4 + 3] = f.n[i] * 255;
  });
  return out;
}
