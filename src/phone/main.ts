import '@fontsource-variable/fredoka';
import { LETTERS } from '../shared/letters.ts';
import { current, freePieces, owned, ownsDistrict, player, rentOf, sellPrice, worth, type Event, type Game } from '../shared/game.ts';
import { DISTRICTS, PIECES, SPACES, districtOf, pieceOf, type PieceId } from '../shared/town.ts';
import { CODE, type FromClient, type FromServer } from '../shared/wire.ts';
import { startCraft, tablecloth } from '../ui/craft.ts';
import { change, h, img, pic, stayAwake, store } from '../ui/dom.ts';
import { Line } from '../ui/net.ts';
import { Replay } from '../ui/replay.ts';
import { buzz, isMuted, setMuted, sound, type Sound } from '../ui/sound.ts';
import { thread, unpick } from '../ui/thread.ts';

const app = document.getElementById('app')!;
document.body.style.background = `radial-gradient(120% 80% at 40% 10%, rgb(255 250 232 / 0.3), transparent 60%, rgb(40 75 80 / 0.22)), ${tablecloth()}`;
startCraft();
stayAwake();

/* ---------- which game, and which seat ---------- */
interface Seat { code: string; token: string }
let seat = store.get<Seat>('seat');
const hash = new URLSearchParams(location.hash.slice(1)), asked = (hash.get('r') ?? '').toUpperCase();
let code = CODE.test(asked) ? asked : (seat?.code ?? '');
// The invitation has done its work by now, so it goes out of the address bar.
history.replaceState(null, '', location.pathname + (code ? '#r=' + code : ''));
addEventListener('hashchange', () => location.reload());

let me: number | null = null, game: Game | null = null, online: number[] = [], skew = 0, wish: PieceId | null = null, typed = store.get<string>('name') ?? '', alarm = 0;
const say = (m: FromClient) => line.say(m);

/* ---------- the parts that are always there ---------- */
const plate = h('header', { class: 'plate' }), act = h('main', { class: 'act' }), wallet = h('section', { class: 'wallet', 'aria-label': 'Your wallet' });
const lost = h('div', { class: 'lost', craft: 'felt #7d4a78 r=14 stitch=#fff6e2 depth=3', role: 'status' }, 'Finding the way back to town…');
lost.hidden = true;
app.append(plate, act, wallet, lost);
const speaker = h('button', { class: 'mute', craft: 'paint #3f7f8c r=18 depth=4', 'aria-label': 'Sound', onclick: () => { setMuted(!isMuted()); face(); sound('tap'); } });
const face = () => { speaker.querySelectorAll('img').forEach((i) => i.remove()); speaker.append(img(isMuted() ? 'icon-mute' : 'icon-sound')); };
face();

let shown = '';
/** Swaps the middle of the screen, but only when it is really something new. */
function screen(key: string, make: () => (Node | false | null)[]) {
  if (key === shown) return false;
  shown = key;
  cancelAnimationFrame(alarm);
  act.dataset.k = key.split(':')[0];
  act.replaceChildren(...make().filter((x): x is Node => !!x));
  act.scrollTop = 0;
  return true;
}
const press = (cls: string, craft: string, does: () => void, noise: Sound, ...kids: (Node | string | false)[]) => h('button', { class: cls, craft, onclick: () => { sound(noise); buzz(12); does(); } }, ...kids);
const GO = 'paint #3f8a5a r=22 stitch=#fff6e2 depth=8', SOFT = 'felt #f1dfb9 r=18 stitch=#b98a55 depth=4';
const coin = (n: number | string, cls = '') => h('span', { class: 'coin ' + cls }, img('penny-blank'), h('b', {}, n));

const sash = (t: string, color: string, cls = '') => h('h2', { class: 'sash ' + cls, craft: `ribbon ${color} stitch=#fbe3b8` }, h('span', {}, t));

/* ---------- name plate and wallet ---------- */
let plateKey = '', cash = -1, coinKey = '', deedKey = '';
function shell(g: Game | null) {
  const p = g && me !== null ? g.players.find((x) => x.id === me) : null, on = !!p && g!.phase.k !== 'lobby';
  plate.hidden = wallet.hidden = !on;
  document.body.classList.toggle('playing', on);
  if (!on || !p || !g) { plateKey = ''; return; }
  const c = pieceOf(p.piece);
  if (plateKey !== p.piece + p.name) {
    plateKey = p.piece + p.name;
    cash = -1;
    coinKey = deedKey = '-';
    plate.replaceChildren(h('div', { class: 'board', craft: 'wood #dcae74 r=20 depth=6' },
      h('div', { class: 'swatch', craft: `felt ${c.color} r=16 stitch=#fff6e2 depth=2` }, img('piece-' + p.piece, 'me')),
      h('div', { class: 'who' }, h('span', { class: 'name' }, p.name), h('span', { class: 'round' })),
      h('div', { class: 'cash' }, img('penny-any'), h('b', { class: 'n' })), speaker));
    wallet.replaceChildren(h('div', { class: 'coins' }), h('div', { class: 'pouch', craft: `felt ${c.dark} r=24 stitch=${c.color} depth=3` }, h('div', { class: 'deeds' })));
  }
  plate.querySelector('.round')!.textContent = g.round ? `Round ${Math.min(g.round, g.rounds)} of ${g.rounds}` : '';
  if (cash !== p.money) {
    const n = plate.querySelector<HTMLElement>('.n')!;
    n.classList.remove('up', 'down');
    void n.offsetWidth;
    if (cash >= 0) n.classList.add(p.money > cash ? 'up' : 'down');
    cash = p.money;
    n.textContent = String(p.money);
  }
  const list = change(p.money), ck = list.join();
  if (ck !== coinKey) {
    coinKey = ck;
    // Stacks of up to five, tens first.
    const box = wallet.querySelector('.coins')!, stacks: HTMLElement[] = [];
    let last = 0, n = 9;
    for (const v of list) {
      if (v !== last || n >= 5) { stacks.push(h('span', { class: 'stack' })); n = 0; last = v; }
      const s = img('penny-' + v);
      s.style.bottom = `${n * 6}px`;
      s.style.marginLeft = `${((n * 7) % 3) - 1}px`;
      stacks[stacks.length - 1].append(s);
      n++;
    }
    box.replaceChildren(...stacks.slice(0, 9));
  }
  const mine = owned(g, p.id), dk = mine.map((i) => i + ':' + rentOf(g, i)).join();
  if (dk !== deedKey) {
    deedKey = dk;
    wallet.querySelector('.deeds')!.replaceChildren(...(mine.length ? mine.map((i) => h('button', { class: 'mini', craft: 'paper #fff8e8 r=9 depth=1', 'aria-label': SPACES[i].name, onclick: () => { sound('paper'); look(i); } },
      h('span', { class: 'band', craft: `felt ${DISTRICTS[SPACES[i].district!].color} r=7 flat` }), img('shop-' + SPACES[i].id), h('span', { class: 'mname' }, SPACES[i].name))) : [h('p', { class: 'none' }, 'Places you buy will live here.')]));
  }
}

/** A deed: linen and paper, with the shop itself standing on it. */
function deed(g: Game, i: number, foot?: Node) {
  const s = SPACES[i], d = DISTRICTS[s.district!], l = g.lots[i], all = districtOf(s.district!), whole = l.owner !== null && ownsDistrict(g, l.owner, i);
  return h('article', { class: 'deed', craft: 'paper #fff8e8 r=18 depth=2' },
    h('div', { class: 'head', craft: `felt ${d.color} r=14 stitch=#fff6e2 flat` }, h('span', {}, d.name), h('span', { class: 'set' }, ...all.map((j) => { const b = img('button-' + s.district); if (g.lots[j].owner !== me && j !== i) b.className = 'off'; return b; }))),
    img('shop-' + s.id, 'shop'), h('h2', {}, s.name), h('p', { class: 'story' }, s.story),
    h('div', { class: 'facts' }, h('span', {}, 'Visitors pay you'), coin(l.owner === null ? s.rent[0] : rentOf(g, i), 'small')),
    h('p', { class: 'tip' }, whole ? `You have all of ${d.name}, so it pays double.` : `Own all ${all.length} in ${d.name} and it pays ${s.rent[0] * 2}.`), foot);
}
function look(i: number) {
  if (!game) return;
  const shut = () => { over.classList.add('bye'); setTimeout(() => over.remove(), 200); };
  const over = h('div', { class: 'cover', onclick: (e: MouseEvent) => { if (e.target === over) shut(); } }, h('div', { class: 'held' }, deed(game, i), press('wide', SOFT, shut, 'paper', 'Put it back')));
  document.body.append(over);
}

/* ---------- things that happen to me ---------- */
function slip(kind: string, big: string, small: string, n?: number) {
  screen('slip:' + kind + big + performance.now(), () => [h('div', { class: 'slip ' + kind, craft: 'linen #fffaf0 r=20 stitch=#d98a5c depth=3' }, h('h2', {}, big), h('p', {}, small), n !== undefined && coin(n, 'huge'))]);
}
/** Pennies hop out of the wallet, or drop into it. */
function toss(n: number, into: boolean) {
  const box = h('div', { class: 'toss ' + (into ? 'in' : 'outw') }, ...change(n).slice(0, 7).map((c, i) => { const e = img('penny-' + c); e.style.cssText = `--i:${i};--x:${(i - 2) * 26 + ((i * 37) % 19)}px`; return e; }));
  app.append(box);
  sound('penny', change(n).length, into ? 0.45 : 0.05);
  setTimeout(() => box.remove(), 1500);
}
function news(t: string) {
  const n = act.querySelector('.news');
  if (n) { n.textContent = t; n.classList.remove('pop'); void (n as HTMLElement).offsetWidth; n.classList.add('pop'); }
}
const nm = (g: Game, id: number) => g.players.find((p) => p.id === id)?.name ?? '';
function watch(g: Game, id: number) {
  const p = player(g, id);
  screen('watch:' + id, () => [h('div', { class: 'watch' }, img('piece-' + p.piece, 'hero'), sash(`${p.name}’s turn`, pieceOf(p.piece).dark), h('p', { class: 'news', role: 'status' }, 'Watch the board!'))]);
}
const replay = new Replay(
  (e: Event, ms, v) => {
    const mine = 'p' in e && e.p === me;
    if (e.t === 'turn') { if (!mine) watch(v, e.p); }
    else if (e.t === 'roll') {
      if (!mine) { watch(v, e.p); setTimeout(() => news(`${nm(v, e.p)} rolled ${e.d[0] + e.d[1]}`), ms * 0.7); }
      else {
        sound('dice');
        buzz([20, 60, 20, 80, 30]);
        screen('dice:' + performance.now(), () => [h('div', { class: 'dice' }, ...e.d.map((n, i) => { const x = img('die-' + (1 + ((n + i + 2) % 6)), 'die d' + i); let k = 0; const t = setInterval(() => { x.src = img('die-' + (1 + ((k++ * 5 + i * 2) % 6))).src; }, 95); setTimeout(() => { clearInterval(t); x.src = img('die-' + n).src; x.classList.add('still'); }, ms * 0.6); return x; })), h('h2', { class: 'sum' }, '')]);
        setTimeout(() => { const s = act.querySelector('.sum'); if (s) { s.textContent = String(e.d[0] + e.d[1]); s.classList.add('pop'); } }, ms * 0.68);
      }
    } else if (e.t === 'move') {
      const to = SPACES[(e.from + e.steps) % SPACES.length];
      if (!mine) setTimeout(() => news(`${nm(v, e.p)} is at ${to.name}`), ms - 150);
      else {
        screen('walk:' + performance.now(), () => [h('div', { class: 'walk' }, img('piece-' + player(v, me!).piece, 'hero hop'), sash(e.how === 'gust' ? `Whoosh! ${e.steps} more` : `${e.steps} hops`, pieceOf(player(v, me!).piece).dark))]);
        setTimeout(() => screen('there:' + to.id, () => [h('div', { class: 'walk' }, img((to.kind === 'shop' ? 'shop-' : 'spot-') + (to.kind === 'shop' ? to.id : to.kind), 'hero land'), sash(to.name, to.district ? DISTRICTS[to.district].dark : '#a8623a'), h('p', { class: 'story' }, to.story))]), ms - 260);
      }
    } else if (e.t === 'pay') {
      const place = e.i === undefined ? '' : SPACES[e.i].name;
      if (e.to === me) {
        toss(e.n, true);
        buzz(25);
        if (e.why === 'rent') slip('good', `${nm(v, e.from as number)} pays you`, `for visiting ${place}`, e.n);
        else if (e.why === 'gate') slip('good', 'Pay day!', 'You came through Tuppenny Gate.', e.n);
        else if (e.why === 'well') slip('good', 'Splash!', 'You empty the wishing well.', e.n);
        else if (e.why === 'out') slip('good', `${nm(v, e.from as number)} gives you`, 'everything they had left.', e.n);
      } else if (e.from === me) {
        toss(e.n, false);
        if (e.why === 'rent') slip('bad', typeof e.to === 'number' ? `You pay ${nm(v, e.to)}` : 'You pay up', place ? `for visiting ${place}` : 'All settled.', e.n);
        else if (e.why === 'toll') slip('bad', 'Pay up!', 'The bridge isn’t free. It goes in the well.', e.n);
      } else if (e.why === 'rent' && typeof e.from === 'number') news(`${nm(v, e.from)} pays ${typeof e.to === 'number' ? nm(v, e.to) : ''} ${e.n}`);
    } else if (e.t === 'letter') {
      if (mine) { const l = LETTERS[e.id]; sound('paper'); screen('letter:' + performance.now(), () => [h('div', { class: 'letter' }, img('letter', 'env'), h('div', { class: 'slip', craft: 'paper #fffaf0 r=8 depth=1' }, h('p', { class: 'dear' }, `Dear ${nm(v, me!)},`), h('p', { class: 'text' }, l.text), coin((l.n > 0 ? '+' : '−') + Math.abs(l.n), 'mid')))]); }
      else news(`${nm(v, e.p)} has a letter`);
    } else if (e.t === 'sold') {
      if (mine) { sound('build'); buzz([15, 50, 40]); screen('sold:' + e.i, () => [h('div', { class: 'walk' }, img('shop-' + SPACES[e.i].id, 'hero land'), sash(`${SPACES[e.i].name} is yours!`, '#3f8a5a'))]); }
      else news(`${nm(v, e.p)} owns ${SPACES[e.i].name}`);
    } else if (e.t === 'rest') { if (mine) slip('good', 'Put your feet up', 'Nothing to pay, nowhere to be.'); }
    else if (e.t === 'auction') sound('bell');
    else if (e.t === 'unsold') news('Nobody wanted it');
    else if (e.t === 'out' && mine) { sound('sad'); }
    else if (e.t === 'over') sound('win');
    queueMicrotask(() => { if (replay.view) shell(replay.view); });
  },
  (g) => settled(g),
);

/* ---------- what I can do now ---------- */
let rang = '';
const callMe = (key: string) => { if (rang === key) return; rang = key; sound('turn'); buzz([30, 70, 30]); };
function settled(g: Game) {
  shell(g);
  if (me === null) return g.phase.k === 'lobby' ? join(g) : late();
  const p = player(g, me), ph = g.phase;
  if (!p) return join(g);
  if (ph.k === 'lobby') return ready(g);
  if (ph.k === 'over') return end(g);
  if (p.out) return void screen('gone', () => [h('div', { class: 'watch' }, img('piece-' + p.piece, 'hero sleepy'), sash('You’ve gone home', pieceOf(p.piece).dark), h('p', { class: 'news' }, 'No pennies left. Cheer for somebody else!'))]);
  const now = current(g);
  if (ph.k === 'roll') {
    if (now.id !== me) { rang = ''; return watch(g, now.id); }
    callMe('roll' + g.round);
    screen('roll:' + g.round, () => [sash('Your turn!', pieceOf(p.piece).dark, 'yours'), press('roll', 'paint #c9502f r=40 stitch=#fff6e2 depth=12', () => { act.querySelector<HTMLButtonElement>('.roll')!.disabled = true; say({ t: 'roll' }); setTimeout(() => { const b = act.querySelector<HTMLButtonElement>('.roll'); if (b) b.disabled = false; }, 2500); }, 'tap', h('span', { class: 'pair' }, img('die-5'), img('die-3')), h('b', {}, 'Roll'))]);
  } else if (ph.k === 'buy') {
    if (now.id !== me) { watch(g, now.id); return news(`${now.name} might buy ${SPACES[ph.i].name}`); }
    callMe('buy' + g.round);
    const s = SPACES[ph.i];
    screen('buy:' + ph.i, () => [deed(g, ph.i), h('div', { class: 'two' }, press('main', GO, () => say({ t: 'buy' }), 'tap', h('b', {}, 'Buy for'), coin(s.price, 'small')), press('other', SOFT, () => say({ t: 'pass' }), 'tap', h('b', {}, 'Let everyone bid')))]);
  } else if (ph.k === 'auction') auction(g);
  else if (ph.k === 'debt') {
    if (ph.who !== me) { watch(g, ph.who); return news(`${nm(g, ph.who)} has to sell something`); }
    callMe('debt' + p.money);
    screen('debt:' + p.money + owned(g, me).join(), () => [h('div', { class: 'owe' }, sash(`You owe ${ph.owes}`, '#a5283c'), h('p', {}, `You have ${p.money}. Which place will you sell?`)),
      h('div', { class: 'sells' }, ...owned(g, me!).map((i) => press('sell', 'paper #fff8e8 r=14 depth=3', () => say({ t: 'sell', i }), 'paper', img('shop-' + SPACES[i].id), h('b', {}, SPACES[i].name), coin('+' + sellPrice(g, i), 'small'))))]);
  }
}
function auction(g: Game) {
  const ph = g.phase;
  if (ph.k !== 'auction') return;
  const s = SPACES[ph.i], money = player(g, me!).money, top = ph.by === me, done = ph.folded.includes(me!) && !top;
  if (screen('auction:' + ph.i + g.round, () => [
    h('div', { class: 'lot', craft: 'linen #fffaf0 r=20 depth=3' }, thread(), img('shop-' + s.id, 'shop'), h('div', { class: 'about' }, h('span', { class: 'dist', style: `color:${DISTRICTS[s.district!].dark}` }, DISTRICTS[s.district!].name), h('h2', {}, s.name), h('p', {}, `Usually ${s.price}`)),
      h('div', { class: 'now' }, h('span', { class: 'coin big' }, img('penny-blank'), h('b', {})), h('span', { class: 'by', role: 'status' }))),
    h('div', { class: 'raise' }, ...[1, 2, 5].map((k) => press('up' + k, GO, () => { const a = game?.phase; if (a?.k === 'auction') say({ t: 'bid', n: a.bid + k }); }, 'tap', h('b', {})))),
    press('fold', SOFT, () => say({ t: 'fold' }), 'tap', h('b', {}, 'I’m out')),
  ])) {
    callMe('auction' + ph.i + g.round);
    const run = () => {
      const a = game?.phase, el = act.querySelector<HTMLElement>('.lot');
      if (a?.k === 'auction' && el) unpick(el, Math.max(0, a.ends - Date.now() - skew) / 9000);
      if (el) alarm = requestAnimationFrame(run);
    };
    run();
  }
  const c = act.querySelector<HTMLElement>('.now .coin')!, n = c.querySelector('b')!;
  if (n.textContent !== String(ph.bid || '')) { n.textContent = String(ph.bid || ''); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  act.querySelector('.by')!.textContent = top ? 'You’re winning!' : ph.by === null ? 'No bids yet' : `${nm(g, ph.by)} is winning`;
  act.querySelector('.lot')!.classList.toggle('top', top);
  [1, 2, 5].forEach((k) => { const b = act.querySelector<HTMLButtonElement>('.up' + k)!; b.disabled = top || done || ph.bid + k > money; b.querySelector('b')!.textContent = `Bid ${ph.bid + k}`; });
  const f = act.querySelector<HTMLButtonElement>('.fold')!;
  f.disabled = top || done;
  f.querySelector('b')!.textContent = done ? (money <= ph.bid ? 'That’s more than you have' : 'You’re out of this one') : 'I’m out';
}
function end(g: Game) {
  const ph = g.phase;
  if (ph.k !== 'over') return;
  const pos = ph.rank.indexOf(me!), word = ['You win!', 'Second place!', 'Third place!'][pos] ?? `Number ${pos + 1}!`;
  screen('over', () => [h('div', { class: 'end', craft: 'linen #fffaf0 r=22 stitch=#d98a5c depth=3' }, !pos && img('icon-crown', 'crown'), img('piece-' + player(g, me!).piece, 'hero'), h('h2', {}, word),
    h('ol', {}, ...ph.rank.map((id) => { const p = player(g, id); return h('li', { class: id === me ? 'mine' : '' }, img('piece-' + p.piece), h('span', { class: 'name' }, p.name), h('b', {}, p.out ? 'home' : worth(g, id))); })), h('p', { class: 'story' }, 'Press Play again on the tablet for another go.'))]);
}

/* ---------- coming in ---------- */
function codeScreen(why = '') {
  shell(null);
  const cells = h('div', { class: 'cells' }), box = h('input', { class: 'codebox', maxlength: '4', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', inputmode: 'text', 'aria-label': 'Town code' });
  const draw = () => cells.replaceChildren(...[0, 1, 2, 3].map((i) => h('span', { class: 'cell' + (i === box.value.length ? ' next' : ''), craft: 'tray #cfa270 r=14' }, box.value[i] ? img('abc-' + box.value[i]) : false)));
  box.addEventListener('input', () => {
    box.value = box.value.toUpperCase().replace(/[^A-HJKMNPR-Z]/g, '').slice(0, 4);
    draw();
    sound('tap');
    if (CODE.test(box.value)) { code = box.value; say({ t: 'join', room: code, token: seat?.code === code ? seat.token : undefined }); }
  });
  shown = '';
  screen('code', () => [img('logo', 'logo', 'Tuppenny Town'), h('h2', { class: 'ask' }, 'What’s the town code?'), h('label', { class: 'code' }, cells, box), h('p', { class: 'help', role: 'status' }, why || 'It’s on the tablet, in big felt letters.')]);
  draw();
}
function late() {
  screen('late', () => [img('logo', 'logo', 'Tuppenny Town'), h('div', { class: 'slip', craft: 'linen #fffaf0 r=20 stitch=#d98a5c depth=3' }, h('h2', {}, 'They’ve already started'), h('p', {}, 'You can join the next game. Watch the tablet for now!')), press('wide', SOFT, () => { code = ''; codeScreen(); }, 'tap', h('b', {}, 'Try another code'))]);
}
const grid = (g: Game, mine: PieceId | null, pick: (id: PieceId) => void) => h('div', { class: 'pieces', role: 'radiogroup', 'aria-label': 'Your piece' }, ...PIECES.map((p) => {
  const who = g.players.find((q) => q.piece === p.id && q.id !== me), on = mine === p.id;
  const b = h('button', { class: 'pick' + (on ? ' on' : ''), craft: on ? `felt ${p.color} r=18 stitch=#fff6e2 depth=4` : who ? 'tray #b8a184 r=18' : 'wood #e2bd8b r=18 depth=5', role: 'radio', 'aria-checked': String(on), 'aria-label': p.name + (who ? `, taken by ${who.name}` : ''), onclick: () => { sound('hop', PIECES.indexOf(p)); buzz(12); pick(p.id); } }, img('piece-' + p.id), who ? h('span', { class: 'taken' }, who.name) : h('span', { class: 'pname' }, p.name.replace('Ice-cream v', 'V')));
  b.disabled = !!who;
  return b;
}));
function join(g: Game) {
  const free = freePieces(g);
  if (!free.length) return late();
  if (!wish || !free.includes(wish)) wish = free[Math.floor(Math.random() * free.length)];
  const key = 'join:' + free.join() + wish, was = document.activeElement?.classList.contains('namebox');
  screen(key, () => {
    const box = h('input', { class: 'namebox', maxlength: '14', placeholder: 'Your name', autocomplete: 'given-name', enterkeyhint: 'go', 'aria-label': 'Your name' });
    box.value = typed;
    const go = press('wide', GO, () => { if (!typed.trim()) { box.focus(); return; } store.set('name', typed.trim()); say({ t: 'seat', name: typed, piece: wish! }); }, 'tap', h('b', {}, 'Come to town'));
    box.addEventListener('input', () => { typed = box.value; });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { box.blur(); go.click(); } });
    if (was) requestAnimationFrame(() => box.focus());
    return [img('logo', 'logo', 'Tuppenny Town'), h('label', { class: 'nametag', craft: 'linen #fffaf0 r=16 stitch=#d98a5c depth=3' }, box), h('h2', { class: 'ask' }, 'Pick your piece'), grid(g, wish, (id) => { wish = id; join(game!); }), go];
  });
}
function ready(g: Game) {
  const p = player(g, me!);
  screen('ready:' + p.piece + g.players.map((q) => q.name + q.piece).join('|'), () => [
    h('div', { class: 'hello' }, img('piece-' + p.piece, 'hero'), h('div', {}, sash(`You’re in, ${p.name}!`, pieceOf(p.piece).dark), h('p', { class: 'story' }, g.players.length < 2 ? 'Waiting for one more player.' : `${g.players.length} players here. Start the game on the tablet.`))),
    h('h2', { class: 'ask' }, 'Fancy a different piece?'), grid(g, p.piece, (id) => say({ t: 'piece', id })),
    press('wide quiet', SOFT, () => { say({ t: 'leave' }); store.set('seat', null); seat = null; }, 'tap', h('b', {}, 'Leave this game'))]);
}

/* ---------- talking to the server ---------- */
function hear(m: FromServer) {
  if (m.t === 'seat') { seat = { code: m.code, token: m.token }; store.set('seat', seat); }
  else if (m.t === 'state') {
    skew = m.now - Date.now();
    if (me !== m.you || code !== m.code) { replay.view = null; me = m.you; }
    code = m.code;
    history.replaceState(null, '', location.pathname + '#r=' + code);
    game = m.game;
    online = m.online;
    if (m.events.length === 1 && m.events[0].t === 'bid' && !replay.busy) { sound('bid'); replay.jump(game); }
    else if (!m.events.length && replay.busy) return;
    else replay.take(game, m.events);
  } else if (m.t === 'gone') {
    const had = code;
    code = '';
    me = null;
    game = null;
    if (seat?.code === had) { seat = null; store.set('seat', null); }
    codeScreen(had ? 'There’s no town with that code any more.' : '');
  } else if (m.t === 'no') {
    const t = h('div', { class: 'lost', craft: 'felt #a5283c r=14 stitch=#fff6e2 depth=3', role: 'alert' }, m.why);
    app.append(t);
    sound('no');
    setTimeout(() => t.remove(), 3500);
  }
  void online;
}
if (!code) codeScreen();
const line = new Line(() => (code ? { t: 'join', room: code, token: seat?.code === code ? seat.token : undefined } : null), hear, (up) => { lost.hidden = up; });
// Fetch the pictures before they are wanted, the ones needed first at the front.
const album = [...PIECES.map((p) => 'piece-' + p.id), 'logo', ...[1, 2, 3, 4, 5, 6].map((n) => 'die-' + n), 'penny-1', 'penny-5', 'penny-10', 'penny-any', 'penny-blank', 'letter', ...SPACES.map((s) => (s.kind === 'shop' ? 'shop-' + s.id : 'spot-' + s.kind)), ...Object.keys(DISTRICTS).map((d) => 'button-' + d), 'icon-crown'];
const kept = [...new Set(album)].map((n) => { const i = new Image(); i.src = pic(n); void i.decode().catch(() => {}); return i; });
Object.assign(window, { kept });
document.fonts.load('600 20px "Fredoka Variable"').finally(() => (document.body.dataset.ready = '1'));
