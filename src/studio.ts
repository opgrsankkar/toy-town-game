/** Development only: photographs the models for the phones. `tools/sprites.mjs` runs it and saves the pictures. */
import '@fontsource-variable/fredoka';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Kit, ball, block, cutout, shape, tube, turned, v3 } from './art/geo.ts';
import { landmark } from './art/landmarks.ts';
import { FONT, loadFonts } from './art/lettering.ts';
import { C } from './art/materials.ts';
import { makePiece } from './art/pieces.ts';
import { relief, type Relief } from './art/relief.ts';
import { makeShop } from './art/shops.ts';
import { makeDie, makePenny } from './art/tokens.ts';
import { DISTRICTS, PIECES, SHOPS, type SpaceKind } from './shared/town.ts';

await loadFonts();
const SS = 2;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 x ) { vec3 c = clamp((x*(2.35*x+0.05))/(x*(2.18*x+0.62)+0.13),0.,1.); return mix(vec3(dot(c,vec3(0.299,0.587,0.114))),c,1.12)*vec3(1.02,1.,0.965); }');
const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
R.toneMapping = THREE.CustomToneMapping;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.setClearColor(0, 0);
const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffe9c8', 2.9), hemi = new THREE.HemisphereLight('#dcebff', '#d9b088', 0.9);
scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;
sun.position.set(-4.2, 11, 4.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 7;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 30 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32, color: '#2a1512' }));
floor.receiveShadow = true;
scene.add(sun, hemi, floor);
const cam = new THREE.PerspectiveCamera(16, 1, 1, 60);

interface Shot { w: number; h: number; el?: number; yaw?: number; pad?: number; ground?: boolean }
function photo(o: THREE.Object3D, s: Shot) {
  const e = ((s.el ?? 24) * Math.PI) / 180;
  o.rotation.y += s.yaw ?? 0;
  scene.add(o);
  o.updateMatrixWorld(true);
  floor.visible = s.ground !== false;
  const box = new THREE.Box3().setFromObject(o, true), mid = box.getCenter(new THREE.Vector3());
  floor.position.y = box.min.y;
  cam.aspect = s.w / s.h;
  cam.updateProjectionMatrix();
  const pts: THREE.Vector3[] = [];
  o.traverse((m) => { if (m instanceof THREE.Mesh) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); } });
  let D = 12;
  for (let it = 0; it < 14; it++) {
    cam.position.set(mid.x, mid.y + Math.sin(e) * D, mid.z + Math.cos(e) * D);
    cam.lookAt(mid);
    cam.updateMatrixWorld();
    let l = 9, r = -9, t = -9, b = 9;
    const v = new THREE.Vector3();
    for (const p of pts) { v.copy(p).project(cam); l = Math.min(l, v.x); r = Math.max(r, v.x); t = Math.max(t, v.y); b = Math.min(b, v.y); }
    const pad = s.pad ?? 0.86, half = Math.tan((cam.fov * Math.PI) / 360) * D;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    mid.addScaledVector(right, ((l + r) / 2) * half * cam.aspect).addScaledVector(up, ((t + b) / 2 - (s.ground === false ? 0 : 0.03)) * half);
    D *= Math.max((r - l) / 2, (t - b) / 2) / pad;
  }
  R.setSize(s.w * SS, s.h * SS, false);
  R.render(scene, cam);
  scene.remove(o);
  const c = document.createElement('canvas');
  c.width = s.w;
  c.height = s.h;
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(R.domElement, 0, 0, s.w, s.h);
  // Long shadows fade out before the edge of the picture.
  x.globalCompositeOperation = 'destination-in';
  for (const [x1, y1] of [[s.w, 0], [0, s.h]]) {
    const g = x.createLinearGradient(0, 0, x1, y1);
    g.addColorStop(0, '#0000'); g.addColorStop(0.06, '#000'); g.addColorStop(0.94, '#000'); g.addColorStop(1, '#0000');
    x.fillStyle = g;
    x.fillRect(0, 0, s.w, s.h);
  }
  return c;
}
const group = (k: Kit | { kit: Kit; sails?: Kit }) => {
  const g = new THREE.Group();
  if (k instanceof Kit) g.add(k.build());
  else {
    g.add(k.kit.build());
    if (k.sails) { const s = k.sails.build(); s.position.set(0, 1.58, 0.56); s.rotation.z = 0.5; g.add(s); }
  }
  return g;
};
const ink = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true })!);
  return c;
};
const letter = (ch: string, size: number, o: Relief, turn = 0) => relief(ink(Math.round(size * 1.5), Math.round(size * 1.5), (c) => {
  c.translate(size * 0.75, size * 0.72);
  c.rotate(turn);
  c.font = `700 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * (ch === 'e' ? 0.005 : 0.05);
  c.strokeText(ch, 0, size * 0.05);
  c.fillText(ch, 0, size * 0.05);
}), o);

/** The name of the game: felt letters sewn onto a painted board. */
function logo() {
  const W = 1240, H = 610, dyes = ['#e2694a', '#f0b540', '#4f8f5c', '#3f8fa6', '#e07f92', '#7d4a78'];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!, row = (word: string, size: number, y: number, arc: number, off: number) => {
    x.font = `700 ${size}px ${FONT}`;
    const adv = [...word].map((ch) => x.measureText(ch).width * 1.045), all = adv.reduce((a, b) => a + b, 0);
    let left = (W - all) / 2;
    [...word].forEach((ch, i) => {
      const cx = left + adv[i] / 2, t = (cx - W / 2) / (W / 2), im = letter(ch, size, { cloth: 'felt', color: dyes[(i * 5 + off) % 6], thread: '#fff6e2', round: size * 0.05, inset: size * 0.062 }, t * arc + (i % 2 ? 0.035 : -0.03));
      left += adv[i];
      x.drawImage(im, cx - im.width / 2, y + t * t * arc * 210 - im.height / 2 + (i % 3) * 3);
    });
  };
  row('Tuppenny', 244, 160, 0.2, 0);
  row('Town', 262, 426, 0.1, 3);
  return c;
}
const icon = (draw: (c: CanvasRenderingContext2D) => void, color = '#fff6e2') => relief(ink(160, 160, (c) => { c.lineCap = c.lineJoin = 'round'; draw(c); }), { cloth: 'felt', color, round: 9, shadow: 0.7 });
const P = (c: CanvasRenderingContext2D, d: string, w = 0) => { const p = new Path2D(d); if (w) { c.lineWidth = w; c.stroke(p); } else { c.lineWidth = 10; c.fill(p); c.stroke(p); } };

const sheet: Record<string, () => HTMLCanvasElement> = { logo };
for (const p of PIECES) sheet['piece-' + p.id] = () => photo(makePiece(p.id), { w: 360, h: 400, el: 20, yaw: p.id === 'whale' ? 0.5 : p.id === 'van' ? 0.35 : -0.18 });
for (const { s } of SHOPS) for (const lv of [0, 1, 2, 3]) sheet['shop-' + s.id + (lv ? '-' + lv : '')] = () => photo(group(makeShop(s.id, lv)), { w: 460, h: 420, el: 27, yaw: -0.32 });
const front = (k: Kit, w: number, h: number, tilt = -0.05) => { const g = new THREE.Group(), i = group(k); i.rotation.set(-0.25, 0, tilt); g.add(i); return photo(g, { w, h, el: 8, ground: false }); };
sheet.ticket = () => {
  const k = new Kit(), half: [number, number][] = [[-0.95, 0.5], [0.95, 0.5], [0.95, 0.16], [0.83, 0.1], [0.83, -0.1], [0.95, -0.16], [0.95, -0.5], [-0.95, -0.5], [-0.95, -0.16], [-0.83, -0.1], [-0.83, 0.1], [-0.95, 0.16]];
  k.add('paper', '#e8674c', cutout(shape(half, 0.05), 0.05, 0.02));
  k.add('paper', '#fff6e2', cutout(shape([[-0.6, 0.34], [0.6, 0.34], [0.6, -0.34], [-0.6, -0.34]], 0.08), 0.02, 0.012), { at: [0, 0, 0.055] });
  k.stitch('#fff6e2', [v3(-0.72, 0.4, 0.06), v3(-0.72, -0.4, 0.06)], { up: v3(0, 0, 1), len: 0.07, gap: 0.06, thick: 0.016 });
  k.stitch('#fff6e2', [v3(0.72, 0.4, 0.06), v3(0.72, -0.4, 0.06)], { up: v3(0, 0, 1), len: 0.07, gap: 0.06, thick: 0.016 });
  // A little door, standing open.
  k.add('felt', '#3f8fa6', cutout(shape([[-0.17, -0.24], [0.17, -0.24], [0.17, 0.12], [0.1, 0.23], [-0.1, 0.23], [-0.17, 0.12]], 0.05), 0.025, 0.015), { at: [0, 0, 0.09] });
  k.add('brass', C.brass, ball(0.032, 10, 8), { at: [0.09, -0.02, 0.14] });
  return front(k, 300, 180, 0.09);
};
sheet.rosette = () => {
  const k = new Kit();
  for (const s of [-1, 1]) k.add('ribbon', '#c2324a', cutout(shape([[-0.15, 0], [0.15, 0], [0.15, -0.95], [0, -0.8], [-0.15, -0.95]], 0.02), 0.025, 0.012), { at: [s * 0.17, -0.15, -0.05], rot: [0, 0, s * 0.24] });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; k.add('ribbon', i % 2 ? '#e8674c' : '#d24a3c', cutout(shape([[-0.13, 0.2], [0.13, 0.2], [0.16, 0.62], [-0.16, 0.62]], 0.05), 0.04, 0.02), { at: [0, 0, (i % 2) * 0.03], rot: [0.12, 0, a] }); }
  k.add('felt', '#fff6e2', turned([[0, 0], [0.4, 0], [0.42, 0.05], [0.38, 0.1], [0, 0.12]], 30, 0.02), { at: [0, 0, 0.05], rot: [Math.PI / 2, 0, 0] });
  k.add('felt', '#f0b540', cutout(shape(Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i / 10) * 6.2832, r = i % 2 ? 0.12 : 0.28; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.02), 0.04, 0.02), { at: [0, 0, 0.17] });
  return front(k, 260, 340);
};
for (const k of ['gate', 'post', 'wind', 'well', 'toll', 'rest'] as SpaceKind[]) sheet['spot-' + k] = () => photo(group(landmark(k)), { w: 420, h: 420, el: 27, yaw: -0.3 });
for (let n = 1; n <= 6; n++) sheet['die-' + n] = () => { const g = new THREE.Group(); g.add(makeDie(n)); return photo(g, { w: 240, h: 240, el: 50, yaw: 0.42 }); };
sheet['penny-any'] = () => photo(makePenny(0), { w: 200, h: 200, el: 66 });
sheet['penny-blank'] = () => photo(makePenny(-1), { w: 200, h: 200, el: 66 });
for (const n of [1, 5, 10]) sheet['penny-' + n] = () => photo(makePenny(n), { w: 200, h: 200, el: 66 });
for (const [id, d] of Object.entries(DISTRICTS)) sheet['button-' + id] = () => {
  const k = new Kit();
  k.add('paint', '#' + new THREE.Color(d.color).lerp(new THREE.Color(d.dark), 0.4).getHexString(), turned([[0, 0], [0.5, 0], [0.56, 0.05], [0.56, 0.13], [0.46, 0.17], [0.4, 0.11], [0, 0.11]], 34, 0.03));
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add('enamel', d.dark, turned([[0, 0], [0.065, 0], [0.065, 0.012], [0, 0.012]], 14, 0.004), { at: [a * 0.13, 0.108, b * 0.13] });
  for (const s of [-1, 1]) k.add('yarn', '#fff6e2', tube([v3(-0.13, 0.12, s * 0.13), v3(0, 0.17, 0), v3(0.13, 0.12, -s * 0.13)], 0.035, 8, 6));
  return photo(group(k), { w: 120, h: 120, el: 72, pad: 0.84 });
};
sheet.letter = () => {
  const k = new Kit();
  k.add('paper', '#fff6e2', block(1.7, 1.12, 0.08, 0.04));
  k.add('paper', '#f0dfbd', cutout(shape([[-0.8, 0.5], [0.8, 0.5], [0.1, -0.12], [-0.1, -0.12]], 0.06), 0.02, 0.015), { at: [0, 0.02, 0.055] });
  k.stitch('#e8674c', [v3(-0.76, 0.47, 0.08), v3(-0.08, -0.14, 0.09), v3(0.08, -0.14, 0.09), v3(0.76, 0.47, 0.08)], { up: v3(0, 0, 1), len: 0.09, gap: 0.06, thick: 0.018 });
  k.add('enamel', '#c2324a', ball(0.15, 18, 12), { at: [0, -0.1, 0.09], scale: [1, 1, 0.35] });
  const g = new THREE.Group(), i = group(k);
  i.rotation.set(-0.5, 0, 0.08);
  g.add(i);
  return photo(g, { w: 420, h: 320, el: 12, ground: false });
};
sheet.bell = () => {
  const k = new Kit();
  k.add('brass', C.brass, turned([[0.0, 0.62], [0.2, 0.6], [0.3, 0.44], [0.36, 0.18], [0.5, 0.03], [0.5, -0.03], [0.44, -0.03], [0.3, 0.16], [0, 0.5]], 36, 0.03));
  k.add('paint', '#e2694a', turned([[0, 0.6], [0.09, 0.6], [0.07, 0.72], [0.14, 0.92], [0.13, 1.1], [0, 1.18]], 24, 0.03));
  k.add('wood', C.walnut, ball(0.1, 16, 12), { at: [0, -0.02, 0] });
  k.add('ribbon', '#3e8f9f', new THREE.TorusGeometry(0.1, 0.035, 8, 20), { at: [0, 0.66, 0], rot: [Math.PI / 2, 0, 0] });
  const g = new THREE.Group(), i = group(k);
  i.rotation.z = -0.42;
  g.add(i);
  return photo(g, { w: 320, h: 340, el: 8, ground: false });
};
for (const ch of 'ABCDEFGHJKMNPRSTUVWXYZ') sheet['abc-' + ch] = () => letter(ch, 170, { cloth: 'felt', color: ['#e2694a', '#3f8fa6', '#4f8f5c', '#7d4a78', '#d99a1e'][ch.charCodeAt(0) % 5], thread: '#fff6e2', round: 9, inset: 11 });
sheet['icon-sound'] = () => icon((c) => { P(c, 'M32 64h22l32-26v84L54 96H32z'); P(c, 'M104 60q14 20 0 40M120 44q26 36 0 72', 11); });
sheet['icon-mute'] = () => icon((c) => { P(c, 'M28 64h22l32-26v84L50 96H28z'); P(c, 'M104 62l32 36M136 62l-32 36', 12); });
sheet['icon-close'] = () => icon((c) => P(c, 'M50 50l60 60M110 50l-60 60', 22));
sheet['icon-home'] = () => icon((c) => P(c, 'M80 36L128 78H114V122H92V94H68V122H46V78H32Z'));
sheet['icon-tick'] = () => icon((c) => P(c, 'M42 84l26 28 52-60', 22));
sheet['icon-star'] = () => icon((c) => P(c, 'M80 32l15 32 35 4-26 24 7 35-31-18-31 18 7-35-26-24 35-4z'), '#f0b540');
sheet['icon-build'] = () => icon((c) => { P(c, 'M44 46h50q18 2 24 22-14-8-26-6v10H44z'); P(c, 'M69 78v48', 18); });
sheet['icon-swap'] = () => icon((c) => { P(c, 'M40 62h62M88 44l20 18-20 18', 14); P(c, 'M120 102H58M72 84l-20 18 20 18', 14); });
sheet['icon-deal'] = () => icon((c) => { P(c, 'M34 62h70M88 42l22 20-22 20', 17); P(c, 'M126 104H56M72 84l-22 20 22 20', 17); }, '#c2324a');
sheet['icon-screens'] = () => icon((c) => { P(c, 'M84 98H30V38h88v22', 13); P(c, 'M80 74h54v48H80z', 13); }, '#23707f');
sheet['icon-crown'] = () => icon((c) => P(c, 'M36 112V54l24 22 20-34 20 34 24-22v58z'), '#f0b540');
document.body.style.cssText = 'margin:0;background:#8fb3b0;display:flex;flex-wrap:wrap;gap:6px';
const shots: Record<string, string> = {}, only = new URLSearchParams(location.search).get('only');
for (const [n, f] of Object.entries(sheet)) {
  if (only && !n.startsWith(only)) continue;
  const c = f();
  shots[n] = c.toDataURL('image/webp', 0.9);
  c.style.height = '130px';
  document.body.append(c);
}
Object.assign(window, { shots });
document.body.dataset.ready = '1';
