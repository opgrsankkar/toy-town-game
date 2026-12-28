/** Development only: the town without a game, for judging how it looks. */
import '@fontsource-variable/fredoka';
import * as THREE from 'three';
import { loadFonts } from './art/lettering.ts';
import { setGlow } from './art/materials.ts';
import { makePiece } from './art/pieces.ts';
import { MOODS, Stage } from './board/stage.ts';
import { Town } from './board/town.ts';
import { HALF_TOWN, SPOTS } from './board/track.ts';
import { PIECES, SHOPS, SPACES, pieceOf } from './shared/town.ts';

const q = new URLSearchParams(location.search);
await loadFonts();
const t0 = performance.now();
const lap = (n: string) => console.log(n, (performance.now() - t0) | 0);
const stage = new Stage(document.querySelector('canvas')!);
lap('stage');
(await import('./art/textures.ts')).packed('felt');
lap('one texture');
const town = new Town();
lap('town');
stage.scene.add(town.root);
const m = MOODS[q.get('mood') ?? 'morning'];
stage.setMood(m);
setGlow(m.glow);
const owned = Number(q.get('own') ?? 9), lv = q.get('lv');
SHOPS.forEach(({ i }, n) => { if (n % 16 < owned) town.build(i, lv ? (lv === 'mix' ? n % 4 : Number(lv)) : 0, PIECES[n % 5].color); });
PIECES.forEach((p, n) => {
  const g = makePiece(p.id), s = SPOTS[Number((q.get('at') ?? '0,2,5,9,12,17,19,22').split(',')[n] ?? n)];
  g.position.set(s.x - (SPACES[SPOTS.indexOf(s)].kind === 'post' ? 0.3 : 0), 0.22, s.z - 0.42);
  g.scale.setScalar(0.9);
  stage.scene.add(g);
  void pieceOf;
});
lap('shops and pieces');
const zoom = q.get('zoom');
if (zoom) {
  const [x, z, r] = zoom.split(',').map(Number);
  stage.reach = r - HALF_TOWN;
  stage.nudge.set(x, 0, z);
}
stage.autoQuality = false;
stage.setQuality((q.get('q') as 'high') ?? 'high');
for (let i = 0; i < 80; i++) town.update(12 + i / 30, 1 / 30);
let frames = 0, start = performance.now(), last = start;
const loop = (now: number) => {
  town.update(15 + now / 1000, Math.min(0.05, (now - last) / 1000));
  last = now;
  stage.render(now / 1000);
  frames++;
  if (frames === 4) {
    document.body.dataset.ready = '1';
    const r = stage.renderer.info;
    console.log(`built ${(performance.now() - t0) | 0} ms, tris ${r.render.triangles} calls ${r.render.calls}, ${stage.renderer.getContext().getParameter(0x1f01)}`);
    start = performance.now();
    frames = 5;
  }
  if (frames === 125) console.log(`fps ${(120000 / (performance.now() - start)).toFixed(0)}`);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
import('./art/geo.ts').then((g) => console.log(JSON.stringify(Object.entries(g.tally).sort((a, b) => b[1] - a[1]).slice(0, 14))));
Object.assign(window, { stage, town, THREE });
