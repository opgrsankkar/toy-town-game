import * as THREE from 'three';
import { Kit, cutout, fluff, shape, starShape, turned } from '../art/geo.ts';
import { makePiece } from '../art/pieces.ts';
import { makeDie, makePenny, faceUp } from '../art/tokens.ts';
import type { Game, Player } from '../shared/game.ts';
import { clamp, lerp } from '../shared/rng.ts';
import { inAir } from '../shared/game.ts';
import { SPACES, pieceOf } from '../shared/town.ts';
import { change } from '../ui/dom.ts';
import { sound } from '../ui/sound.ts';
import type { Stage } from './stage.ts';
import { SPOTS, TILE_D, TILE_W } from './track.ts';
import type { Town } from './town.ts';

interface Standing { x: number; y: number; z: number; s: number }
interface Piece { id: number; g: THREE.Group; body: THREE.Object3D; kind: string; now: Standing; to: Standing; squash: number; sv: number; busy: boolean; nudge: number }
type Job = (dt: number) => boolean;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (t: number) => t * t * (3 - 2 * t);
const DIE = 0.98;

/** Everything that gets picked up and moved: the pieces, the dice, the pennies. */
export class Actors {
  root = new THREE.Group();
  pieces = new Map<number, Piece>();
  private stage: Stage;
  private town: Town;
  private jobs: Job[] = [];
  private dice: { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; end: THREE.Quaternion; axis: THREE.Vector3; t: number; ms: number; knocks: number }[] = [];
  private ring: THREE.Object3D;
  private ringAt: number | null = null;
  private badges = new Map<number, { owner: number; level: number; o: THREE.Object3D; pop: number }>();
  private puffs: THREE.InstancedMesh;
  private puff: { at: THREE.Vector3; to: THREE.Vector3; age: number; r: number }[] = [];
  private bits: THREE.InstancedMesh;
  private bit: { p: THREE.Vector3; q: THREE.Euler; w: number; f: number }[] = [];
  private purse: Record<number, THREE.Object3D[]> = { 1: [], 5: [], 10: [] };
  private time = 0;

  constructor(stage: Stage, town: Town) {
    this.stage = stage;
    this.town = town;
    for (let i = 0; i < 2; i++) {
      const o = makeDie(1, DIE);
      o.visible = false;
      this.root.add(o);
      this.dice.push({ o, from: v(0, 0, 0), to: v(0, 0, 0), end: new THREE.Quaternion(), axis: v(1, 0, 0), t: 1, ms: 1, knocks: 0 });
    }
    // A ring of plaited yarn lies round whoever's turn it is.
    const k = new Kit();
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.2832;
      k.add('yarn', i % 2 ? '#fff6e2' : '#f2b63c', new THREE.CapsuleGeometry(0.06, 0.13, 3, 8), { at: [Math.cos(a) * 0.64, 0, Math.sin(a) * 0.64], rot: [0, -a - 0.35, Math.PI / 2] });
    }
    this.ring = k.build();
    this.ring.visible = false;
    this.root.add(this.ring);
    const c = new Kit();
    c.add('cotton', '#ffffff', fluff(8, 2));
    const cm = c.build().children[0] as THREE.Mesh;
    this.puffs = new THREE.InstancedMesh(cm.geometry, cm.material, 40);
    const f = new Kit();
    f.add('felt', '#ffffff', cutout(shape([[-0.13, -0.09], [0.13, -0.09], [0.13, 0.09], [-0.13, 0.09]], 0.03), 0.02, 0.01));
    const fm = f.build().children[0] as THREE.Mesh;
    this.bits = new THREE.InstancedMesh(fm.geometry, fm.material, 150);
    const cols = ['#e8674c', '#f2b63c', '#63b3bd', '#fff6e2', '#e78a94', '#5da04a'].map((x) => new THREE.Color(x));
    for (let i = 0; i < 150; i++) this.bits.setColorAt(i, cols[i % 6]);
    for (const m of [this.puffs, this.bits]) { m.castShadow = true; m.frustumCulled = false; m.visible = false; this.root.add(m); }
  }

  /** Where each piece should stand. Pieces sharing a patch make room for each other. */
  private seats(g: Game) {
    const out = new Map<number, Standing>(), here = new Map<number, Player[]>();
    if (g.phase.k === 'lobby') {
      const G = this.town.green, n = g.players.length, back = Math.min(4, Math.ceil(n / 2)), front = n - back;
      g.players.forEach((p, i) => {
        const row = i < back ? 0 : 1, m = row ? front : back, c = (row ? i - back : i) - (m - 1) / 2;
        out.set(p.id, { x: G.x + c * 0.86, y: 0.1, z: G.z + (row ? 0.85 : front ? -0.5 : 0.2), s: 0.74 });
      });
      return out;
    }
    for (const p of g.players) if (!p.out) here.set(p.at, [...(here.get(p.at) ?? []), p]);
    for (const [at, list] of here) {
      const s = SPOTS[at], n = list.length, post = SPACES[at].kind === 'post';
      list.forEach((p, i) => {
        let x = 0, z = -0.36, k = 0.86;
        if (n === 2) { x = i ? 0.5 : -0.5; k = 0.74; }
        else if (n > 2 && n <= 4) { x = i % 2 ? 0.46 : -0.46; z = i < 2 ? -0.82 : -0.12; k = 0.62; }
        else if (n > 4) { x = ((i % 4) - 1.5) * 0.52; z = i < 4 ? -0.84 : -0.2; k = 0.5; }
        if (post) { x = x * 0.7 - 0.3; }
        const c = Math.cos(s.yaw), q = Math.sin(s.yaw);
        out.set(p.id, { x: s.x + x * c + z * q, y: 0.2, z: s.z - x * q + z * c, s: k });
      });
    }
    return out;
  }

  /** Makes the board match the game: pieces walk to their places, shops and badges appear. */
  sync(g: Game, still = false) {
    const seats = this.seats(g);
    for (const [id, p] of this.pieces) if (!seats.has(id) || g.players.find((q) => q.id === id)?.piece !== p.kind) {
      this.root.remove(p.g);
      this.pieces.delete(id);
      this.burst(p.g.position, 7);
    }
    for (const q of g.players) {
      const s = seats.get(q.id);
      if (!s) continue;
      let p = this.pieces.get(q.id);
      if (!p) {
        const body = makePiece(q.piece), o = new THREE.Group();
        if (q.piece === 'whale') body.rotation.y = 0.55;
        if (q.piece === 'van') body.rotation.y = 0.25;
        o.add(body);
        p = { id: q.id, g: o, body, kind: q.piece, now: { ...s, y: still ? s.y : 4 }, to: s, squash: 0, sv: 0, busy: false, nudge: 0 };
        this.pieces.set(q.id, p);
        this.root.add(o);
        if (!still) { this.drop(p); continue; }
      }
      if (still) p.now = { ...s };
      p.to = s;
    }
    for (const [i, l] of Object.entries(g.lots)) this.lot(Number(i), l.owner, l.level, g, still);
  }
  private drop(p: Piece) {
    p.busy = true;
    let vy = 0;
    this.jobs.push((dt) => {
      vy -= 22 * dt;
      p.now.y += vy * dt;
      if (p.now.y > p.to.y) return false;
      p.now.y = p.to.y;
      p.sv = 9;
      p.busy = false;
      sound('land');
      this.burst(v(p.now.x, 0.2, p.now.z), 5, 0.6);
      return true;
    });
  }

  lot(i: number, owner: number | null, level: number, g: Game, still = false) {
    const q = owner === null ? null : g.players.find((x) => x.id === owner) ?? null, was = this.badges.get(i);
    if ((was?.owner ?? null) !== (q ? q.id : null) || (was && was.level !== level)) {
      if (was) this.root.remove(was.o);
      this.badges.delete(i);
      if (q) {
        // The owner's button, on a scrap of cream felt so it shows on a street of any colour.
        const k = new Kit(), s = SPOTS[i], c = pieceOf(q.piece);
        k.add('felt', '#fff3d6', turned([[0, 0], [0.33, 0], [0.33, 0.035], [0, 0.035]], 28, 0.012));
        k.add('paint', c.color, turned([[0, 0], [0.22, 0], [0.255, 0.03], [0.255, 0.07], [0.205, 0.095], [0.18, 0.06], [0, 0.06]], 24, 0.015), { at: [0, 0.035, 0] });
        for (const a of [-1, 1]) for (const b of [-1, 1]) k.add('enamel', c.dark, turned([[0, 0], [0.034, 0], [0.034, 0.006], [0, 0.006]], 10, 0.002), { at: [a * 0.062, 0.095, b * 0.062], shadow: false });
        // A gold star for every improvement, big enough to count from the other side of the table, edged so it shows on yellow too.
        for (let n = 0; n < level; n++) {
          const at = -0.52 - (level - 1 - n) * 0.38, rot: [number, number, number] = [-Math.PI / 2, 0, 0.2 - n * 0.2];
          k.add('felt', '#6b3f16', cutout(starShape(0.26, 0.52, 5, 0.03), 0.03, 0.01), { at: [at, 0.012, 0.02], rot });
          k.add('felt', '#ffd25e', cutout(starShape(0.2, 0.52, 5, 0.03), 0.05, 0.02), { at: [at, 0.045, 0.02], rot });
        }
        const o = k.build();
        o.rotation.y = s.yaw;
        o.position.copy(v(0.7, 0.235, -0.72).applyAxisAngle(v(0, 1, 0), s.yaw).add(v(s.x, 0, s.z)));
        this.root.add(o);
        this.badges.set(i, { owner: q.id, level, o, pop: still ? 1 : 0 });
      }
    }
    const lv = q ? level : -1, plot = this.town.plots.get(i)!;
    if (!this.town.build(i, lv, q ? pieceOf(q.piece).color : '#fff')) return;
    if (still) return void (plot.pop = 1);
    if (lv >= 0) sound('build');
    this.burst(plot.group.position, 14, 1.3);
  }

  /** Walks a piece along the road, a hop at a time: up, over, down with a tap, and a moment's rest. `land` is told the patch and the count. */
  hop(id: number, from: number, breath: number, hops: number[], how: 'gust' | 'dash' | undefined, land: (space: number, count: number) => void) {
    const p = this.pieces.get(id);
    if (!p) return;
    p.busy = true;
    const steps = hops.length, gust = how === 'gust', N = SPACES.length;
    const spot = (n: number): Standing => { const i = (from + n) % N, s = SPOTS[i]; return { x: s.x + (SPACES[i].kind === 'post' ? -0.3 : 0), y: 0.2, z: s.z - 0.36, s: 0.86 }; };
    const float = p.kind === 'balloon', wheel = p.kind === 'van', dive = p.kind === 'whale';
    let k = 0, down = false, takeoff = performance.now() + breath, start = { ...p.now }, to = spot(1);
    if (how) sound('whoosh');
    // It crouches first, so everybody looks.
    else p.sv = 4;
    this.jobs.push(() => {
      const now = performance.now();
      if (now < takeoff) return false;
      // Skip only hops fully missed during a stall. Never queue their sounds.
      while (k + 1 < steps && now >= takeoff + hops[k] + hops[k + 1]) {
        takeoff += hops[k];
        start = to;
        to = spot(++k + 1);
        down = false;
      }
      const t = (now - takeoff) / hops[k];
      // The first part of each hop is in the air; the rest is standing still, longer towards the end.
      const last = k === steps - 1, air = how ? 1 : Math.min(0.72, inAir(steps - 1 - k) / hops[k]), u = clamp(t / air, 0, 1), e = u * u * (3 - 2 * u);
      const arc = Math.sin(u * Math.PI), rise = float ? 1 - (1 - arc) ** 2 : arc;
      const height = wheel ? 0.47 : float ? 1.16 : 0.95;
      p.now = { x: lerp(start.x, to.x, e), z: lerp(start.z, to.z, e), y: lerp(start.y, to.y, e) + rise * (gust ? 1.5 : how ? 0.4 : height * (last ? 1.4 : 1)), s: lerp(start.s, to.s, e) };
      p.body.rotation.z = (to.x < start.x ? 1 : -1) * arc * (dive ? 0.55 * (1 - 2 * u) : wheel ? 0.08 : float ? -0.18 : p.kind === 'teapot' ? 0.24 : 0.13);
      if (gust) p.g.rotation.y = (k + u) * 3.1416 * 2;
      if (u >= 1 && !down) {
        down = true;
        p.sv = (last ? 9 : 6) * (float ? 0.38 : wheel ? 0.6 : 1);
        if (last && !how) sound('land'); else sound('hop', k + 1);
        if (last) this.burst(v(to.x, 0.2, to.z), 7, 0.75);
        this.glow((from + k + 1) % N, last);
        land((from + k + 1) % N, k + 1);
      }
      if (t < 1) return false;
      takeoff += hops[k];
      down = false;
      start = { ...to };
      if (++k < steps) { to = spot(k + 1); return false; }
      p.now = { ...start };
      p.to = { ...start };
      p.body.rotation.z = 0;
      p.g.rotation.y = 0;
      p.busy = false;
      return true;
    });
  }
  private lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  /** A patch lights up warmly as it is stepped on, and fades. */
  private glow(i: number, last: boolean) {
    const s = SPOTS[i], m = this.lamps.pop() ?? new THREE.Mesh(new THREE.ShapeGeometry(shape([[-TILE_W / 2, -TILE_D / 2], [TILE_W / 2, -TILE_D / 2], [TILE_W / 2, TILE_D / 2], [-TILE_W / 2, TILE_D / 2]], 0.3)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(s.x, 0.29, s.z);
    m.rotation.y = s.yaw;
    // Under the ink of the name, which has to stay readable just when somebody lands.
    m.renderOrder = -1;
    this.root.add(m);
    let t = 0;
    this.jobs.push((dt) => {
      t += dt / (last ? 1.5 : 0.75);
      m.material.opacity = Math.max(0, 1 - t) * (last ? 0.62 : 0.42) * Math.min(1, t * 12);
      m.scale.setScalar(last ? 1.03 + Math.sin(Math.min(1, t * 2) * Math.PI) * 0.06 : 1);
      if (t < 1) return false;
      this.root.remove(m);
      this.lamps.push(m);
      return true;
    });
  }

  roll(d: [number, number], ms: number, from: { x: number; y: number }) {
    const a = this.stage.toWorld(from.x, from.y, 2.5), G = this.town.green;
    sound('dice', 0, 0.18);
    this.dice.forEach((q, i) => {
      q.from.copy(a).add(v(i * 0.9 - 0.4, 0, i * 0.7));
      q.to.set(G.x + (i ? 0.72 : -0.72) + Math.random() * 0.24 - 0.12, 0.09 + DIE / 2, G.z + (i ? 0.26 : -0.2) + Math.random() * 0.3 - 0.15);
      q.end.setFromAxisAngle(v(0, 1, 0), (i ? 0.45 : -0.4) + Math.random() * 0.4 - 0.2).multiply(faceUp(d[i]));
      q.axis.set(q.to.z - q.from.z, 0.6, q.from.x - q.to.x).normalize();
      q.t = 0;
      q.ms = ms * (i ? 1 : 0.92);
      q.o.visible = true;
    });
  }
  hideDice() { for (const q of this.dice) q.o.visible = false; }

  /** Wooden pennies fly from one place to another. */
  pay(from: () => THREE.Vector3, to: () => THREE.Vector3, n: number, ms: number) {
    const coins = change(n).slice(0, 9), gap = Math.min(70, (ms * 0.35) / coins.length), fly = ms - gap * coins.length - 40;
    sound('penny', coins.length, (fly * 0.9) / 1000);
    // All coins in the stream share one pair of projections per frame.
    let frame = -1, a: THREE.Vector3, b: THREE.Vector3;
    coins.forEach((c, i) => {
      const o = this.purse[c].pop() ?? makePenny(c, 0.42);
      o.visible = false;
      this.root.add(o);
      const drift = Math.random() - 0.5, spin = 5 + Math.random() * 4;
      let t = (-i * gap) / fly;
      this.jobs.push((dt) => {
        t += (dt * 1000) / fly;
        if (t < 0) return false;
        o.visible = true;
        const e = ease(Math.min(1, t));
        if (frame !== this.time) { frame = this.time; a = from(); b = to(); }
        o.position.lerpVectors(a, b, e);
        o.position.x += drift * Math.sin(e * Math.PI);
        o.position.y += Math.sin(Math.min(1, t) * Math.PI) * 2.1;
        o.rotation.set((1 - e) * spin, t * 3, (1 - e) * spin * 0.6);
        if (t < 1) return false;
        this.root.remove(o);
        this.purse[c].push(o);
        return true;
      });
    });
  }
  burst(at: THREE.Vector3, n: number, wide = 0.9) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random();
      this.puff.push({ at: at.clone(), to: v(Math.cos(a) * wide * (0.6 + Math.random() * 0.5), 0.25 + Math.random() * 0.5, Math.sin(a) * wide * (0.6 + Math.random() * 0.5)), age: 0, r: 0.16 + Math.random() * 0.13 });
    }
    this.puff = this.puff.slice(-40);
  }
  confetti() {
    this.bit = Array.from({ length: 150 }, () => ({ p: v(Math.random() * 18 - 9, 6 + Math.random() * 9, Math.random() * 16 - 8), q: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6), w: 1.5 + Math.random() * 2.5, f: 1.4 + Math.random() * 1.2 }));
  }
  /** Marks the piece whose turn it is, or nobody. */
  turn(id: number | null) { this.ringAt = id; }
  nudge(id: number) { const p = this.pieces.get(id); if (p) p.nudge = 1; }
  /** Where a player's piece is, on the board. */
  at(id: number) { return this.pieces.get(id)?.g.position.clone() ?? v(0, 1, 0); }

  update(dt: number, label?: { x: number; z: number }) {
    this.time += dt;
    // A job may start another, which must not be lost.
    const now = this.jobs;
    this.jobs = [];
    this.jobs = [...now.filter((j) => !j(dt)), ...this.jobs];
    for (const p of this.pieces.values()) {
      if (!p.busy) {
        const k = 1 - Math.exp(-dt * 9), d = Math.hypot(p.to.x - p.now.x, p.to.z - p.now.z);
        p.now.x = lerp(p.now.x, p.to.x, k);
        p.now.z = lerp(p.now.z, p.to.z, k);
        // A tall neighbour one patch nearer the viewer can hide the landed name.
        // Make the same room as on a shared patch, then ease back on the way out.
        const inFront = label && Math.abs(p.to.x - label.x) < 1.35 && p.to.z - label.z > 1 && p.to.z - label.z < 2.6;
        p.now.s = lerp(p.now.s, inFront ? Math.min(0.46, p.to.s) : p.to.s, k);
        p.now.y = lerp(p.now.y, p.to.y + Math.min(0.5, d * 0.5), k);
        // While it waits for the dice, the piece can't quite keep still.
        const beat = (this.time * 0.75 + p.id * 0.13) % 1;
        if (p.id === this.ringAt && beat < 0.24) { p.g.position.y = 0; p.now.y = p.to.y + Math.sin((beat / 0.24) * Math.PI) * 0.3; }
      }
      p.sv += (-p.squash * 260 - p.sv * 15) * Math.min(dt, 0.03);
      p.squash += p.sv * Math.min(dt, 0.03);
      const q = clamp(p.squash, -0.3, 0.42);
      p.g.position.set(p.now.x, p.now.y, p.now.z);
      p.g.scale.set(p.now.s * (1 + q * 0.45), p.now.s * (1 - q), p.now.s * (1 + q * 0.45));
    }
    const on = this.ringAt === null ? undefined : this.pieces.get(this.ringAt);
    this.ring.visible = !!on;
    if (on) {
      this.ring.position.set(on.now.x, 0.27, on.now.z);
      this.ring.rotation.y = this.time * 0.8;
      this.ring.scale.setScalar(on.now.s * (1.02 + Math.sin(this.time * 4) * 0.035));
    }
    for (const b of this.badges.values()) if (b.pop < 1) {
      b.pop = Math.min(1, b.pop + dt * 2.2);
      b.o.scale.setScalar(Math.max(0.01, 1 - Math.cos(b.pop * 9) * Math.exp(-b.pop * 5)));
    } else b.o.scale.setScalar(1);
    for (const q of this.dice) {
      if (q.t >= 1) continue;
      q.t = Math.min(1, q.t + (dt * 1000) / q.ms);
      const t = q.t, e = 1 - Math.pow(1 - t, 2.2);
      q.o.position.lerpVectors(q.from, q.to, e);
      const lift = Math.pow(1 - t, 1.25) * Math.abs(Math.cos(t * t * 2.2 * Math.PI + t * 1.2 * Math.PI)) * 2.7;
      q.o.position.y = lerp(q.from.y, q.to.y, Math.min(1, t * 3)) + (t > 0.98 ? 0 : lift);
      q.o.quaternion.setFromAxisAngle(q.axis, -Math.pow(1 - t, 1.7) * 15).multiply(q.end);
    }
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
    this.puff = this.puff.filter((p) => (p.age += dt / 0.62) < 1);
    this.puffs.visible = this.puff.length > 0;
    this.puffs.count = this.puff.length;
    this.puff.forEach((p, i) => {
      const e = 1 - Math.pow(1 - p.age, 3), s = p.r * Math.sin(Math.min(1, p.age * 1.15 + 0.12) * Math.PI);
      this.puffs.setMatrixAt(i, m.compose(p.at.clone().addScaledVector(p.to, e), qt.setFromEuler(eu.set(i, p.age * 2, i * 2)), v(s, s, s)));
    });
    this.puffs.instanceMatrix.needsUpdate = true;
    this.bits.visible = this.bit.length > 0;
    if (this.bit.length) {
      this.bit.forEach((b, i) => {
        b.p.y -= b.f * dt;
        b.p.x += Math.sin(this.time * b.w + i) * dt * 0.7;
        b.q.x += b.w * dt;
        b.q.z += b.w * 0.6 * dt;
        if (b.p.y < -0.6) b.p.y = 9 + Math.random() * 3;
        this.bits.setMatrixAt(i, m.compose(b.p, qt.setFromEuler(b.q), v(1, 1, 1)));
      });
      this.bits.instanceMatrix.needsUpdate = true;
    }
  }
  get party() { return this.bit.length > 0; }
  /** A happy jump. */
  cheer(id: number) { const p = this.pieces.get(id); if (p) p.sv = 11; }
  clearConfetti() { this.bit = []; }
}
