import { clamp, lerp } from '../shared/rng.ts';
import { SPOTS } from './track.ts';
import type { Stage } from './stage.ts';

type Point = { x: number; z: number };
type Shot = Point & { close: number; lift?: number };
const wide = { x: 0, z: 0, close: 0 };
const smooth = (n: number) => {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
};
function mix(a: Shot, b: Shot, t: number): Shot {
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), close: lerp(a.close, b.close, t), lift: lerp(a.lift ?? 0, b.lift ?? 0, t) };
}
function destination(i: number): Shot {
  const s = SPOTS[i];
  // Look over a roof or postbox immediately in front of the label. Blend
  // the extra elevation with the landing so passing the plot never tilts the shot.
  const blocked = SPOTS.some(({ plot }) => Math.abs(plot.x - s.x) < 1.7 && plot.z > s.z + 1 && plot.z < s.z + 3.15);
  const end = mix({ ...s, close: 1 }, { ...s.plot, close: 1 }, 0.42);
  end.lift = blocked ? 15 : 0;
  return end;
}

/** Shots run on the replay clock. Follow the road, never the vertical bounce. */
export class Camera {
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private shot = wide;
  private sample: ((ms: number) => Shot) | null = null;
  private start = 0;
  private skipped = false;
  private returning = false;
  private landing?: number;
  get label() {
    return this.landing !== undefined && this.shot.close > 0.9 ? SPOTS[this.landing] : undefined;
  }

  private play(sample: (ms: number) => Shot) {
    this.returning = false;
    this.start = performance.now();
    this.sample = sample;
  }
  roll(green: Point, player: Point, ms: number) {
    this.skipped = false;
    this.landing = undefined;
    const from = this.shot, dice = { ...green, close: 0.54 };
    this.play((t) => t < ms * 0.76
      ? mix(from, dice, smooth(t / (ms * 0.51)))
      : mix(dice, { ...player, close: 0.68 }, smooth((t / ms - 0.76) / 0.24)));
  }
  walk(from: number, breath: number, hops: number[], dash = false) {
    if (this.skipped) return;
    const initial = this.shot, n = hops.length;
    const index = (k: number) => (from + clamp(k, 0, n)) % SPOTS.length;
    this.landing = index(n);
    const end = destination(this.landing);
    const travel = hops.reduce((sum, hop) => sum + hop, 0);
    const point = (k: number) => SPOTS[index(k)];
    this.play((t) => {
      let elapsed = t - breath, k = 0;
      while (k < n && elapsed >= hops[k]) elapsed -= hops[k++];
      if (k === n) return end;
      // Round corners with a quadratic spline, leading by just under half a patch.
      const progress = k + Math.max(0, elapsed) / hops[k];
      const u = progress - k, a = point(k - 1), b = point(k), c = point(k + 1), d = point(k + 2);
      const axis = (key: keyof Point) => {
        const p = (x: Point, y: Point, z: Point) => y[key] + ((x[key] - y[key]) * (1 - u) ** 2 + (z[key] - y[key]) * u * u) / 2;
        return lerp(p(a, b, c), p(b, c, d), 0.92);
      };
      const road = { x: axis('x'), z: axis('z'), close: 0.68 + 0.32 * smooth(1 - (n - progress) / 3) };
      // A letter can send a piece round half the hoop at 150 ms per patch.
      // Show the route from above instead of racing the piece through every bend.
      if (dash && n > 4) {
        const open = smooth(t / (breath + travel * 0.22));
        const arrive = smooth(1 - (travel - elapsed) / (travel * 0.34));
        const route = mix(wide, road, 0.32);
        return mix(mix(initial, route, open), end, arrive);
      }
      return mix(mix(initial, road, smooth(t / (breath + hops[0] * 0.45))), end, smooth(1 - (n - progress) / 1.45));
    });
  }
  shop(i: number, ms: number) {
    this.skipped = false;
    this.landing = i;
    const from = this.shot, end = destination(i);
    this.play((t) => mix(from, end, smooth(t / (ms * 0.48))));
  }
  home(duration = 850) {
    if (!this.sample || this.returning) return;
    const from = this.shot;
    this.play((t) => {
      if (t < duration) return mix(from, wide, smooth(t / duration));
      this.sample = null;
      return wide;
    });
    this.returning = true;
  }
  skip() { this.skipped = true; this.home(440); }
  update(stage: Stage, now: number) {
    if (!this.sample) return;
    if (this.reduced.matches) { this.sample = null; this.skipped = true; this.shot = wide; }
    else this.shot = this.sample(Math.max(0, now - this.start));
    stage.focus(this.shot);
  }
}
