import * as THREE from 'three';
import { SPACES } from '../shared/town.ts';

export const HOOP = 10.5;
export const TILE_W = 2.12, TILE_D = 2.14;
/**
 * The middle of each patch, clockwise from the gate, and where its plot lies from there. The road goes round the
 * town and folds down into the middle at the top, so there is room for thirty patches without making any smaller.
 * Set by hand, so nothing sits on a neighbour's name.
 */
const PLACES: [number, number, number, number][] = [
  [-1.08, 8.4, 0.15, -1.95], [-3.24, 8.35, 0, -1.95], [-5.4, 7.4, 0.1, -1.95], [-7.15, 5.3, 0.64, -0.52], [-8.4, 3.14, 2.04, -0.25], [-8.95, 0.98, 2.05, -0.12], [-8.95, -1.18, 2.05, -0.05], [-8.4, -3.34, 2.0, -0.1],
  [-6.75, -5.48, 0.45, -1.92], [-4.58, -6.5, 0.1, -1.92], [-2.42, -6.25, 0.05, -1.95], [-2.5, -4.05, -2.05, 0.1], [-2.4, -1.89, -2.05, 0.05], [-2.5, 0.27, -2.05, 0], [-1.08, 2.43, 0.64, -0.52],
  [1.08, 2.43, -1.08, -2.1], [2.5, 0.27, 2.05, 0], [2.4, -1.89, 2.05, 0.05], [2.5, -4.05, 2.05, 0.1], [2.42, -6.25, -0.05, -1.95], [4.58, -6.5, -0.1, -1.92], [6.75, -5.48, -0.45, -1.92],
  [8.4, -3.34, -1.95, 0.1], [8.95, -1.18, -2.05, -0.05], [8.95, 0.98, -2.05, -0.12], [8.4, 3.14, -2.04, -0.25], [7.15, 5.3, 0.64, -0.52], [5.4, 7.4, -0.1, -2.0], [3.24, 8.35, 0, -1.95], [1.08, 8.4, 0, -1.95],
];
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
  const yaw = a * (i > 9 && i < 20 ? 0.08 : 0.22);
  return { x, z, yaw, plot: { x: x + dx, z: z + dz, yaw: yaw * 0.6 } };
});
/** The well, wherever it is. */
export const WELL = SPACES.findIndex((s) => s.kind === 'well');
