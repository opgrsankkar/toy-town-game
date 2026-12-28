import * as THREE from 'three';
import { SPACES } from '../shared/town.ts';

export const HOOP = 10.5;
export const TILE_W = 2.12, TILE_D = 2.14;
/** The ribbon road, clockwise from the front. It wanders; it isn't a ring. */
const PATH: [number, number][] = [
  [-0.3, 8.0], [-2.7, 8.5], [-5.2, 7.75], [-7.3, 6.0], [-8.25, 3.7], [-7.9, 1.4], [-8.7, -0.9], [-8.35, -3.3], [-6.6, -5.1], [-4.3, -6.3], [-2.0, -5.85],
  [0.4, -6.5], [2.7, -6.1], [5.0, -6.3], [7.25, -5.2], [8.6, -3.0], [8.05, -0.7], [8.65, 1.6], [8.0, 4.0], [7.0, 6.1], [4.9, 7.9], [2.3, 8.55],
];
export const road = new THREE.CatmullRomCurve3(PATH.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
road.arcLengthDivisions = 600;

export interface Spot {
  x: number;
  z: number;
  /** Slight turn of the patch. */
  yaw: number;
  /** Middle of the plot where the shop stands. */
  plot: { x: number; z: number; yaw: number };
}
const N = SPACES.length;
/** Where each plot lies from its patch. Set by hand, so nothing sits on a neighbour's name. */
const PLOT: [number, number][] = [
  [0, -1.95], [0, -1.95], [0.15, -1.95], [0.64, -0.52], [2.05, -0.3], [2.03, -0.1], [2.03, -0.12], [2.05, 0.15], [2.28, 0.85], [0, -1.92], [0, -1.9], [0.64, -0.52],
  [0, -1.9], [0, -1.92], [0, -1.9], [-2.35, 1.3], [-2.1, 0.86], [-2.06, 0.46], [-2.03, 0.3], [0.64, -0.52], [-1.2, -1.75], [-0.1, -2.05], [0.1, -1.95], [0, -1.95],
];
export const SPOTS: Spot[] = SPACES.map((_, i) => {
  const p = road.getPointAt((i / N + 0.003) % 1), t = road.getTangentAt((i / N + 0.003) % 1);
  let a = Math.atan2(-t.z, t.x);
  while (a > Math.PI / 4) a -= Math.PI / 2;
  while (a < -Math.PI / 4) a += Math.PI / 2;
  const yaw = a * 0.28, [dx, dz] = PLOT[i];
  return { x: p.x, z: p.z, yaw, plot: { x: p.x + dx, z: p.z + dz, yaw: yaw * 0.6 } };
});
