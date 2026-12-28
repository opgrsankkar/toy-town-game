import * as THREE from 'three';
import { SPACES } from '../shared/town.ts';

export const HOOP = 12.1;
export const TILE_W = 2.12, TILE_D = 2.14;
/**
 * The middle of each patch on the left-hand side, clockwise from the gate, and where its plot lies from there. The road
 * goes round the town and folds deep into the middle from the top, so there is room for forty patches. The right-hand
 * side is its mirror image. Set by hand, so nothing sits on a neighbour's name.
 */
type Place = [x: number, z: number, plotDx: number, plotDz: number];
const LEFT: Place[] = [
  [-1.08, 9.95, 0, -1.95], [-3.24, 9.9, 0, -1.95], [-5.4, 9.15, 0.1, -1.95], [-7.5, 7.5, 0.64, -0.52], [-9.1, 5.4, 1.98, -0.2], [-10.1, 3.26, 2.05, -0.12], [-10.65, 1.1, 2.05, -0.05], [-10.7, -1.06, 2.05, 0], [-10.2, -3.22, 2.02, 0.32], [-9.15, -5.38, 1.98, 0.36],
  [-7.5, -7.55, 0.64, -0.52], [-5.4, -8.15, 0.65, -1.92], [-3.28, -8.15, 0.42, -1.92], [-3.28, -6.0, -2.02, 0.48], [-3.22, -3.85, -2.05, 0.15], [-3.2, -1.7, -2.05, 0.1], [-3.2, 0.45, -2.05, 0.05], [-3.24, 2.6, -2.05, 0], [-3.2, 4.76, -2.0, 0], [-1.08, 4.86, 0.64, -0.52],
];
/** A few plots are not mirrored; every other place on the right mirrors one on the left. */
const OWN: Record<number, [number, number]> = { 20: [0.05, -2.0], 29: [0.64, -0.52], 36: [0.64, -0.52], 39: [0.25, -1.95] };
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
