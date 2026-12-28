import * as THREE from 'three';
import { SPACES } from '../shared/town.ts';

/** Half the width of the town. Its outline is a soft square, which fills a tablet better than a circle. */
export const HALF_TOWN = 10.8;
const SOFT = 6;
/** How far out a point is: 1 on the edge of town. The shader in stage.ts says the same. */
export const outness = (x: number, z: number) => Math.pow(Math.pow(Math.abs(x), SOFT) + Math.pow(Math.abs(z), SOFT), 1 / SOFT) / HALF_TOWN;
/** A point on the edge, `out` units beyond it, and which way is out. */
export function edge(a: number, out = 0) {
  const c = Math.cos(a), s = Math.sin(a), r = 1 / outness(c, s), x = c * r, z = s * r;
  const nx = Math.sign(x) * Math.pow(Math.abs(x), SOFT - 1), nz = Math.sign(z) * Math.pow(Math.abs(z), SOFT - 1), l = Math.hypot(nx, nz);
  return { x: x + (nx / l) * out, z: z + (nz / l) * out, nx: nx / l, nz: nz / l };
}
export const TILE_W = 2.12, TILE_D = 2.14;
/**
 * The middle of each patch on the left-hand side, clockwise from the gate, and where its plot lies from there. The road
 * goes round the town and folds into the middle from the top, so there is room for forty patches. The right-hand
 * side is its mirror image. Set by hand, so nothing sits on a neighbour's name.
 */
type Place = [x: number, z: number, plotDx: number, plotDz: number];
const LEFT: Place[] = [
  [-1.08, 9.2, 0, -1.95], [-3.24, 9.2, 0, -1.95], [-5.4, 9.15, 0.1, -1.95], [-7.54, 9.02, 0.64, -0.52], [-9.2, 6.92, 2.03, -0.1], [-9.25, 4.78, 2.05, -0.05], [-9.27, 2.63, 2.05, 0], [-9.27, 0.48, 2.05, 0], [-9.25, -1.67, 2.05, 0.08], [-9.22, -3.8, 2.03, 0.36],
  [-9.12, -5.9, 0.64, -0.52], [-7.5, -8.0, 0.6, -1.86], [-5.36, -8.0, 0.36, -1.86], [-3.22, -8.0, 0.14, -1.86], [-3.2, -5.84, -2.03, 0.76], [-3.2, -3.69, -2.05, 0.32], [-3.2, -1.54, -2.05, 0.1], [-3.2, 0.61, -2.05, 0.05], [-3.2, 2.76, -2.03, 0], [-1.08, 2.84, 0.64, -0.52],
];
/** A few plots are not mirrored; every other place on the right mirrors one on the left. */
const OWN: Record<number, [number, number]> = { 20: [0.05, -1.98], 29: [0.64, -0.52], 36: [0.64, -0.52], 39: [0.25, -1.95] };
const PLACES: Place[] = [...LEFT, ...[...LEFT].reverse().map(([x, z, dx, dz], k): Place => { const o = OWN[LEFT.length + k]; return [-x, z, o ? o[0] : -dx, o ? o[1] : dz]; })];
export const road = new THREE.CatmullRomCurve3(PLACES.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
road.arcLengthDivisions = 900;

export interface Spot {
  x: number;
  z: number;
  /** Slight turn of the patch. */
  yaw: number;
  /** Middle of the plot where the shop stands. */
  plot: { x: number; z: number; yaw: number };
}
if (PLACES.length !== SPACES.length) throw new Error('every place needs a spot');
export const SPOTS: Spot[] = PLACES.map(([x, z, dx, dz], i) => {
  const t = road.getTangent(i / PLACES.length);
  let a = Math.atan2(-t.z, t.x);
  while (a > Math.PI / 4) a -= Math.PI / 2;
  while (a < -Math.PI / 4) a += Math.PI / 2;
  // In the fold the patches stand close, so they hardly turn.
  const yaw = a * (i > 10 && i < 29 ? 0.08 : 0.22);
  return { x, z, yaw, plot: { x: x + dx, z: z + dz, yaw: yaw * 0.6 } };
});
/** The well, wherever it is. */
export const WELL = SPACES.findIndex((s) => s.kind === 'well');
