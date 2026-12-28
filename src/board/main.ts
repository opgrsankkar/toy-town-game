import '@fontsource-variable/fredoka';
import { LETTERS } from '../shared/letters.ts';
import { current, walk, type Event, type Game } from '../shared/game.ts';
import { SPACES, pieceOf } from '../shared/town.ts';
import { lerp } from '../shared/rng.ts';
import { CODE, type FromServer } from '../shared/wire.ts';
import { loadFonts } from '../art/lettering.ts';
import { startCraft } from '../ui/craft.ts';
import { h, img, stayAwake, store } from '../ui/dom.ts';
import { Line } from '../ui/net.ts';
import { Replay } from '../ui/replay.ts';
import { hush, isMuted, setMuted, sound } from '../ui/sound.ts';
import { Camera } from './camera.ts';
import { Actors } from './actors.ts';
import { Banner, Card, Door, Lobby, Tags } from './hud.ts';
import { Stage } from './stage.ts';
import { Town } from './town.ts';
import { RED, STAGES, readable } from '../ui/words.ts';
import { SPOTS, WELL } from './track.ts';
import * as THREE from 'three';

await loadFonts();
startCraft();
stayAwake();
const stage = new Stage(document.getElementById('town') as HTMLCanvasElement);
const camera = new Camera();
stage.renderer.domElement.addEventListener('click', () => camera.skip());
const q = new URLSearchParams(location.search).get('q');
if (q === 'high' || q === 'medium' || q === 'low') { stage.autoQuality = false; stage.setQuality(q); }
const town = new Town(), actors = new Actors(stage, town);
stage.scene.add(town.root, actors.root);

// #ABCD is a town on another screen, to be shown here as well. Two boards in a room should not both make the noises.
const linked = /^#([a-z]{4})(?=[=&]|$)/i.exec(location.hash)?.[1].toUpperCase() ?? '';
if (linked) history.replaceState(null, '', location.pathname + location.search);
addEventListener('hashchange', () => location.reload());
const kept = linked || (store.get<string>('board') ?? '');
if (linked) store.set('twin', linked);
if (kept) hush(store.get<string>('twin') === kept);
/** This tablet's own secret number, so it can find its towns again. */
const me = store.get<string>('me') ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
store.set('me', me);
let code = CODE.test(kept) ? kept : '', game: Game | null = null, online: number[] = [], invite = '', skew = 0, first = true;
const tags = new Tags(), banner = new Banner(), card = new Card(), door = new Door();
const lobby = new Lobby((len) => line.say({ t: 'start', len }), () => door.type(twin, () => door.hide()));
/** The code just typed to bring over a board from another screen. */
let typed = '';
function twin(c: string) { if (c === code) return door.hide(); typed = c; line.say({ t: 'board', room: c }); }
const lost = h('div', { id: 'lost', craft: 'felt #7d4a78 r=16 stitch=#fff6e2 depth=3' }, 'Finding the way back to town…');
lost.hidden = true;
const speaker = h('button', { class: 'round-btn mute', craft: 'paint #3f7f8c r=26 depth=5', 'aria-label': 'Sound', onclick: () => { setMuted(!isMuted()); paintMute(); sound('tap'); } });
const home = h('button', { class: 'round-btn home', craft: 'paint #a8623a r=26 depth=5', 'aria-label': 'Other games', onclick: () => { sound('tap'); line.say({ t: 'rooms', me }); } }, img('icon-home'));
const paintMute = () => { speaker.querySelectorAll('img').forEach((i) => i.remove()); speaker.append(img(isMuted() ? 'icon-mute' : 'icon-sound')); };
paintMute();
document.getElementById('hud')!.append(speaker, home, lost);

/* ---------- where things go on the screen ---------- */
const frame = { x: 0, y: 0, w: innerWidth, h: innerHeight };
let still = true;
function layout() {
  const W = innerWidth, H = innerHeight, tall = H > W, inLobby = !game || game.phase.k === 'lobby', n = game?.players.length ?? 0;
  document.documentElement.style.fontSize = `${Math.max(12, Math.min(30, (Math.min(W, H) / 800) * 16, (Math.max(W, H) / 1180) * 16))}px`;
  const rem = parseFloat(document.documentElement.style.fontSize);
  document.body.classList.toggle('tall', tall);
  document.body.classList.toggle('lobby', inLobby);
  stage.elevation = tall ? 65 : 61;
  if (inLobby) Object.assign(frame, tall ? { x: rem * 0.4, y: rem * 14.2, w: W - rem * 0.8, h: H - rem * 31 } : { x: rem * 28.4, y: rem * 0.6, w: W - rem * 29, h: H - rem * 1.2 });
  else if (tall) Object.assign(frame, { x: rem * 0.3, y: rem * 13.8, w: W - rem * 0.6, h: H - rem * 32 });
  else {
    // Up to four tags fit in the corners the round hoop leaves free. More need a column each side.
    const side = n > 4 ? rem * 11.9 : rem * 6.5;
    Object.assign(frame, { x: side, y: rem * 0.3, w: W - side * 2, h: H - rem * 1.6 });
  }
}
function placeCard() {
  // Reading cards belong to the table. Keep their type size and centre stable during a shot.
  const f = stage.frame, rem = parseFloat(document.documentElement.style.fontSize);
  card.el.style.cssText = `left:${f.x + f.w / 2}px;top:${f.y + f.h / 2}px;--w:${Math.max(250, Math.min(f.w * 0.88, rem * 22))}px`;
  document.body.style.setProperty('--hoop-x', `${frame.x + frame.w / 2}px`);
  document.body.style.setProperty('--hoop-b', `${(1 - stage.hoop().y1) * innerHeight}px`);
}
addEventListener('resize', () => { layout(); still = true; stage.resize(); });

/* ---------- the story so far ---------- */
const name = (id: number, g: Game) => g.players.find((p) => p.id === id)?.name ?? '';
const colour = (id: number, g: Game) => { const p = g.players.find((x) => x.id === id); return p ? readable(pieceOf(p.piece).dark) : RED; };
const roundText = (g: Game) => (g.round ? `${Math.min(g.round, g.rounds)} of ${g.rounds}` : '');
const purse = (p: number | 'town' | 'well', e: Extract<Event, { t: 'pay' }>) => {
  if (typeof p === 'number') { const s = tags.spot(p); return stage.toWorld(s.x, s.y, 2.2); }
  if (p === 'well') return new THREE.Vector3(SPOTS[WELL].plot.x, 0.9, SPOTS[WELL].plot.z);
  if (e.why === 'gate') return new THREE.Vector3(SPOTS[0].plot.x, 0.8, SPOTS[0].plot.z);
  if (e.i !== undefined) return new THREE.Vector3(SPOTS[e.i].plot.x, 0.5, SPOTS[e.i].plot.z);
  return new THREE.Vector3(town.green.x, 1.2, town.green.z);
};
const replay = new Replay(
  (e, ms, v) => {
    const say = (t: string, id?: number) => banner.say(t, id === undefined ? undefined : colour(id, v), roundText(v));
    if (e.t !== 'bid') { if (!['pay', 'letter', 'ticket', 'last'].includes(e.t)) card.hide(); }
    if (['auction', 'trade', 'debt', 'over', 'start'].includes(e.t)) camera.home();
    switch (e.t) {
      case 'start': actors.clearConfetti(); layout(); break;
      case 'turn': camera.home(); say(`${name(e.p, v)}’s turn`, e.p); actors.turn(e.p); sound('turn'); break;
      case 'roll': {
        actors.turn(null);
        say(`${name(e.p, v)} rolls…`, e.p);
        camera.roll(town.green, actors.at(e.p), ms);
        actors.roll(e.d, ms * 0.6, tags.spot(e.p));
        setTimeout(() => { say(`${name(e.p, v)} rolled ${e.d[0] + e.d[1]}`, e.p); card.total(e.d[0] + e.d[1], () => stage.toScreen(new THREE.Vector3(town.green.x, 1.2, town.green.z - 1.0))); }, ms * 0.62);
        break;
      }
      case 'move': {
        const w = walk(e, ms);
        camera.walk(e.from, w.breath, w.hops);
        if (e.how === 'dash') say(`Off goes ${name(e.p, v)}!`, e.p);
        if (e.how === 'gust') say(`Whoosh! ${name(e.p, v)} blows along ${e.steps}`, e.p);
        // Counted out loud, one patch at a time. Errands go too fast to count.
        actors.hop(e.p, e.from, w.breath, w.hops, e.how, (i, k) => {
          const last = k === e.steps, s = SPOTS[i];
          if (e.how !== 'dash') card.step(k, () => stage.toScreen(new THREE.Vector3(s.x, 1.9, s.z - 0.4)), last);
          if (last) say(SPACES[i].name, e.p);
        });
        break;
      }
      case 'pay': {
        if (e.i !== undefined && (e.why === 'price' || e.why === 'build')) {
          card.hide();
          say(`${name(e.from as number, v)} pays ${e.n} for ${SPACES[e.i].name}`, e.from as number);
          camera.shop(e.i, ms);
        }
        actors.pay(() => purse(e.from, e), () => purse(e.to, e), e.n, ms * 0.6);
        if (typeof e.from === 'number') tags.float(e.from, -e.n);
        if (typeof e.to === 'number') { const to = e.to; setTimeout(() => tags.float(to, e.n), ms * 0.45); }
        if (e.why === 'rent') say(typeof e.to === 'number' ? `${name(e.from as number, v)} pays ${name(e.to, v)} ${e.n}` : `${name(e.from as number, v)} pays ${e.n}`, e.from as number);
        else if (e.why === 'toll') say(`${name(e.from as number, v)} pays ${e.n} to cross`, e.from as number);
        else if (e.why === 'well') say(`${name(e.to as number, v)} empties the well: ${e.n}!`, e.to as number);
        else if (e.why === 'fresh') say(`The town gives ${name(e.to as number, v)} ${e.n} to start again`, e.to as number);
        else if (e.why === 'gate') say(`${name(e.to as number, v)} collects ${e.n} at the gate`, e.to as number);
        break;
      }
      case 'sold': say(`${name(e.p, v)} owns ${SPACES[e.i].name}`, e.p); break;
      case 'unsold': say(`Nobody wants ${SPACES[e.i].name} today`); sound('no'); break;
      case 'auction': say(`Who wants ${SPACES[e.i].name}?`); sound('bell'); break;
      case 'bid': sound('bid'); break;
      case 'letter': { const l = LETTERS[e.id]; card.letter(name(e.p, v), l, colour(e.p, v)); sound('paper'); say('A letter!', e.p); break; }
      case 'rest': say(`${name(e.p, v)} has a nice sit down`, e.p); break;
      case 'debt': say(`${name(e.p, v)} can’t pay ${e.owes}`, e.p); sound('sad'); break;
      case 'built': say(e.down ? `${name(e.p, v)} takes ${SPACES[e.i].name} down a step` : `${SPACES[e.i].name}: ${STAGES[e.level].toLowerCase()}!`, e.p); break;
      case 'ticket': say(e.n > 0 ? `${name(e.p, v)} gets a free visit` : `${name(e.p, v)} visits for free`, e.p); card.ticket(name(e.p, v), e.n > 0, colour(e.p, v)); sound('turn'); break;
      case 'trade': sound('paper'); break;
      case 'swap': say(`It’s a deal! ${name(e.p, v)} and ${name(e.to, v)} swap`, e.p); sound('build'); actors.cheer(e.p); actors.cheer(e.to); break;
      case 'refuse': say(`${name(e.p, v)} would rather not swap`, e.p); sound('no'); break;
      case 'fresh': say(`${name(e.p, v)} has lost everything!`, e.p); sound('sad'); break;
      case 'last': say('Last time round!'); card.last(); sound('bell'); break;
      case 'out': say(`${name(e.p, v)} has gone home`, e.p); sound('sad'); break;
      case 'over': setTimeout(() => sound('win'), v.players.length * 1100 + 500); break;
    }
    // Shops go up and pieces change hands when the step has been seen, so draw just after it is applied.
    queueMicrotask(() => { if (replay.view) { const g = replay.view; for (const i of e.t === 'sold' || e.t === 'back' || e.t === 'built' ? [e.i] : e.t === 'swap' ? [...e.give, ...e.want] : []) actors.lot(i, g.lots[i].owner, g.lots[i].level, g); tags.show(replay.view, current(replay.view)?.id ?? null, online); } });
  },
  (g) => rest(g),
);
/** Nothing left to show: the board as it stands, and what it is waiting for. */
function rest(g: Game) {
  const inLobby = g.phase.k === 'lobby', me = inLobby || g.phase.k === 'over' ? null : current(g);
  camera.home();
  actors.sync(g, first);
  first = false;
  lobby.show(inLobby ? g : null, code, invite, (id) => !online.includes(id));
  tags.show(inLobby ? null : g, me?.id ?? null, online);
  layout();
  const ph = g.phase;
  actors.turn(ph.k === 'roll' ? me!.id : null);
  if (ph.k !== 'over') actors.clearConfetti();
  if (ph.k === 'roll') { card.hide(); banner.say(`${me!.name}’s turn`, colour(me!.id, g), roundText(g)); }
  else if (ph.k === 'buy') { card.offer(me!.name, ph.i); banner.say(`${me!.name} is choosing`, colour(me!.id, g), roundText(g)); }
  else if (ph.k === 'auction') { card.now = g; card.auction(g, () => Date.now() + skew); banner.say(ph.by === null ? 'Bid on your phones' : `${name(ph.by, g)} bids ${ph.bid}`, ph.by === null ? undefined : colour(ph.by, g), roundText(g)); }
  else if (ph.k === 'trade') { card.now = g; card.trade(g, () => Date.now() + skew); banner.say(`${name(ph.from, g)} asks ${name(ph.to, g)} to swap`, colour(ph.from, g), roundText(g)); }
  else if (ph.k === 'debt') { card.debt(g); banner.say(`${name(ph.who, g)} must sell something`, colour(ph.who, g), roundText(g)); }
  else if (ph.k === 'over') { card.over(g, () => line.say({ t: 'again' })); banner.say('What a day!', RED); if (!actors.party) { const wait = g.players.length * 1100 + 500; setTimeout(() => { if (replay.view?.phase.k === 'over') actors.confetti(); }, wait); } }
  else { card.hide(); banner.say(''); }
}

/* ---------- talking to the server ---------- */
function hear(m: FromServer) {
  if (m.t === 'state') {
    skew = m.now - Date.now();
    if (m.code !== code) { first = true; replay.view = null; if (typed === m.code) store.set('twin', typed); typed = ''; hush(store.get<string>('twin') === m.code); paintMute(); }
    code = m.code;
    game = m.game;
    online = m.online;
    store.set('board', code);
    if (first) door.hide();
    const old = replay.view;
    if (!old || (old.phase.k === 'lobby') !== (game.phase.k === 'lobby')) { lobby.show(game.phase.k === 'lobby' ? game : null, code, invite, (id) => !online.includes(id)); tags.show(game.phase.k === 'lobby' ? null : old ?? game, null, online); layout(); }
    if (m.events.length === 1 && m.events[0].t === 'bid' && !replay.busy) { sound('bid'); replay.jump(game); }
    else replay.take(game, m.events);
  } else if (m.t === 'gone') {
    if (typed) { typed = ''; return door.wrong('There’s no town with those letters.'); }
    code = '';
    store.set('board', null);
    if (linked && !game) return astray();
    line.say({ t: 'rooms', me });
  } else if (m.t === 'rooms') {
    const open = m.rooms.filter((r) => r.names.length);
    if (!open.length && !game) return line.say({ t: 'open', me });
    door.show(open, game && code ? { code, invite } : null, (c) => { sound('tap'); if (m.rooms.some((r) => r.code === c)) line.say({ t: 'board', room: c }); else twin(c); }, () => { sound('tap'); line.say({ t: 'open', me }); });
  } else if (m.t === 'no') { if (typed) { typed = ''; door.wrong(m.why); } else banner.say(m.why); }
}
/** A link to a town that is not there says so, rather than quietly starting another. */
function astray() {
  door.type(twin, () => { door.hide(); line.say({ t: 'rooms', me }); });
  door.wrong('There’s no town with those letters. It may have closed.');
}
const line = new Line(() => (code ? { t: 'board', room: code } : linked && !game ? (astray(), null) : { t: 'rooms', me }), hear, (up) => {
  lost.hidden = up;
  if (up && !invite) fetch('/invite').then((r) => (r.ok ? r.text() : '')).then((t) => { invite = t; if (game?.phase.k === 'lobby') lobby.show(game, code, invite, (id) => !online.includes(id)); }).catch(() => {});
});

/* ---------- the clockwork ---------- */
layout();
Object.assign(stage.frame, frame);
stage.resize();
let last = performance.now(), n = 0;
const loop = (now: number) => {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  // The town slides to its new place when the game starts.
  const f = stage.frame, k = still ? 1 : 1 - Math.exp(-dt * 5), far = Math.abs(f.x - frame.x) + Math.abs(f.y - frame.y) + Math.abs(f.w - frame.w) + Math.abs(f.h - frame.h);
  if (far > 0.05 || still) {
    for (const key of ['x', 'y', 'w', 'h'] as const) f[key] = far < 0.6 ? frame[key] : lerp(f[key], frame[key], k);
    stage.place();
    placeCard();
    still = false;
  }
  camera.update(stage, now);
  card.project();
  town.update(now / 1000, dt);
  // Pieces, dice and pennies keep real time even when the screen is slow, so they never fall behind the story.
  actors.update(raw);
  stage.render(now / 1000);
  stage.watch(raw);
  if (++n === 3) { document.body.dataset.ready = '1'; document.getElementById('wait')!.classList.add('bye'); }
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
Object.assign(window, { townInfo: () => ({ quality: stage.quality, triangles: stage.renderer.info.render.triangles, draws: stage.renderer.info.render.calls }) });
