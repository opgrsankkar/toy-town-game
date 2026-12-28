import '@fontsource-variable/fredoka';
import { LETTERS } from '../shared/letters.ts';
import { inAir, walk, OFFERS, TRADE_MS, canBuild, canSwap, current, finishes, freePieces, improvable, owned, ownsDistrict, player, prizes, rentOf, sellPrice, sellable, worth, type Bundle, type Event, type Game } from '../shared/game.ts';
import { DISTRICTS, PIECES, SPACES, districtOf, pieceOf, type PieceId } from '../shared/town.ts';
import { CODE, type FromClient, type FromServer } from '../shared/wire.ts';
import { startCraft, tablecloth } from '../ui/craft.ts';
import { change, h, img, pic, stayAwake, store } from '../ui/dom.ts';
import { Line } from '../ui/net.ts';
import { Replay } from '../ui/replay.ts';
import { buzz, isMuted, setMuted, sound, type Sound } from '../ui/sound.ts';
import { thread, unpick } from '../ui/thread.ts';
import { STAGES, gist, picOf, shopPic } from '../ui/words.ts';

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
    plate.replaceChildren(h('div', { class: 'board', craft: 'wood #dcae74 r=20 depth=6' }, h('button', { class: 'self', 'aria-label': 'About me', onclick: () => { sound('paper'); aboutMe(); } }),
      h('div', { class: 'swatch', craft: `felt ${c.color} r=16 stitch=#fff6e2 depth=2` }, img('piece-' + p.piece, 'me')),
      h('div', { class: 'who' }, h('span', { class: 'name' }, p.name), h('span', { class: 'round' })),
      h('div', { class: 'cash' }, img('penny-any'), h('b', { class: 'n' })), speaker));
    wallet.replaceChildren(h('div', { class: 'coins' }), h('div', { class: 'tickets' }), h('div', { class: 'pouch', craft: `felt ${c.dark} r=24 stitch=${c.color} depth=3` }, h('div', { class: 'deeds' })));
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
  const tk = wallet.querySelector<HTMLElement>('.tickets')!;
  if (tk.dataset.n !== String(p.tickets)) { tk.dataset.n = String(p.tickets); tk.replaceChildren(...Array.from({ length: Math.min(3, p.tickets) }, () => img('ticket', '', 'A free visit'))); }
  const mine = owned(g, p.id), dk = mine.map((i) => i + ':' + rentOf(g, i) + g.lots[i].level).join();
  if (dk !== deedKey) {
    deedKey = dk;
    wallet.querySelector('.deeds')!.replaceChildren(...(mine.length ? mine.map((i) => h('button', { class: 'mini', craft: 'paper #fff8e8 r=9 depth=1', 'aria-label': SPACES[i].name, onclick: () => { sound('paper'); look(i); } },
      h('span', { class: 'band', craft: `felt ${DISTRICTS[SPACES[i].district!].color} r=7 flat` }), img(picOf(g, i)), h('span', { class: 'mname' }, SPACES[i].name))) : [h('p', { class: 'none' }, 'Places you buy will live here.')]));
  }
}

/** A deed: linen and paper, with the shop itself standing on it. */
function deed(g: Game, i: number, foot?: Node) {
  const s = SPACES[i], d = DISTRICTS[s.district!], l = g.lots[i], all = districtOf(s.district!), whole = l.owner !== null && ownsDistrict(g, l.owner, i);
  return h('article', { class: 'deed', craft: 'paper #fff8e8 r=18 depth=2' },
    h('div', { class: 'head', craft: `felt ${d.color} r=14 stitch=#fff6e2 flat` }, h('span', {}, d.name), h('span', { class: 'set' }, ...all.map((j) => { const b = img('button-' + s.district); if (g.lots[j].owner !== me && j !== i) b.className = 'off'; return b; }))),
    img(picOf(g, i), 'shop'), h('h2', {}, s.name), h('p', { class: 'story' }, l.level ? `${STAGES[l.level]}. Very smart!` : s.story),
    h('div', { class: 'facts' }, h('span', {}, 'Visitors pay you'), coin(l.owner === null ? s.rent[0] : rentOf(g, i), 'small')),
    h('p', { class: 'tip' }, l.level === 3 ? 'It can’t get any better than this.' : l.level ? `Improve it again and it pays ${s.rent[l.level + 1]}.` : whole ? `You have all of ${d.name}, so it pays double. Now you can improve it!` : `Own all ${all.length} in ${d.name} and it pays ${s.rent[0] * 2}.`), foot);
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
      if (!mine) setTimeout(() => news(`${nm(v, e.p)} is at ${to.name}`), walk(e, ms).done - 300);
      else {
        const w = walk(e, ms), hero = img('piece-' + player(v, me!).piece, 'hero' + (e.how === 'dash' ? ' hop' : '')), count = h('h2', { class: 'sum' }, '');
        screen('walk:' + performance.now(), () => [h('div', { class: 'walk' }, hero, sash(e.how === 'gust' ? `Whoosh! ${e.steps} more` : e.how === 'dash' ? 'Off you go!' : `${e.steps} hops`, pieceOf(player(v, me!).piece).dark), count)]);
        // Counting along with the board. Where it ends is a secret until you are there.
        let at = w.breath;
        if (e.how !== 'dash') w.hops.forEach((hop, k) => {
          const air = Math.min(hop * 0.72, inAir(e.steps - 1 - k));
          setTimeout(() => { hero.style.animation = 'none'; void hero.offsetWidth; hero.style.animation = `hopping ${air}ms`; }, at);
          setTimeout(() => { count.textContent = String(k + 1); count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); buzz(k === e.steps - 1 ? 35 : 8); }, at + air);
          at += hop;
        });
        setTimeout(() => screen('there:' + to.id, () => [h('div', { class: 'walk' }, img((to.kind === 'shop' ? 'shop-' : 'spot-') + (to.kind === 'shop' ? to.id : to.kind), 'hero land'), sash(to.name, to.district ? DISTRICTS[to.district].dark : '#a8623a'), h('p', { class: 'story' }, to.story))]), w.done + 50);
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
        else if (e.why === 'fresh') slip('good', 'A fresh start!', 'You ran out of everything, so the town is helping you.', e.n);
        else if (e.why === 'letter' && typeof e.from === 'number') slip('good', `${nm(v, e.from)} gives you`, 'What a nice surprise.', e.n);
      } else if (e.from === me) {
        toss(e.n, false);
        if (e.why === 'rent') slip('bad', typeof e.to === 'number' ? `You pay ${nm(v, e.to)}` : 'You pay up', place ? `for visiting ${place}` : 'All settled.', e.n);
        else if (e.why === 'toll') slip('bad', 'Pay up!', 'The bridge isn’t free. It goes in the well.', e.n);
      } else if (e.why === 'rent' && typeof e.from === 'number') news(`${nm(v, e.from)} pays ${typeof e.to === 'number' ? nm(v, e.to) : ''} ${e.n}`);
    } else if (e.t === 'letter') {
      if (mine) { const l = LETTERS[e.id], w = gist(l); sound('paper'); screen('letter:' + performance.now(), () => [h('div', { class: 'letter' }, img('letter', 'env'), h('div', { class: 'slip', craft: 'paper #fffaf0 r=8 depth=1' }, h('p', { class: 'dear' }, `Dear ${nm(v, me!)},`), h('p', { class: 'text' }, l.text), w.pic === 'penny-any' ? h('div', { class: 'gist' }, img(w.pic), h('b', {}, w.sum)) : img(w.pic, 'gistpic')))]); }
      else news(`${nm(v, e.p)} has a letter`);
    } else if (e.t === 'sold') {
      if (mine) { sound('build'); buzz([15, 50, 40]); screen('sold:' + e.i, () => [h('div', { class: 'walk' }, img('shop-' + SPACES[e.i].id, 'hero land'), sash(`${SPACES[e.i].name} is yours!`, '#3f8a5a'))]); }
      else news(`${nm(v, e.p)} owns ${SPACES[e.i].name}`);
    } else if (e.t === 'rest') { if (mine) slip('good', 'Put your feet up', 'Nothing to pay, nowhere to be.'); }
    else if (e.t === 'auction') sound('bell');
    else if (e.t === 'unsold') news('Nobody wanted it');
    else if (e.t === 'out' && mine) { sound('sad'); }
    else if (e.t === 'built') {
      if (!mine) news(e.down ? `${nm(v, e.p)} takes a step down` : `${nm(v, e.p)} improves ${SPACES[e.i].name}`);
      else if (!e.down) { sound('build'); buzz([15, 40, 15, 40, 40]); screen('built:' + performance.now(), () => [h('div', { class: 'walk' }, img(shopPic(e.i, e.level), 'hero land'), sash(`${STAGES[e.level]}!`, '#3f8a5a'), h('p', { class: 'story' }, `${SPACES[e.i].name} now earns ${SPACES[e.i].rent[e.level]} a visit.`))]); }
    } else if (e.t === 'ticket') {
      if (mine) { sound('turn'); screen('ticket:' + performance.now(), () => [h('div', { class: 'walk' }, img('ticket', 'hero land'), sash(e.n > 0 ? 'A free visit!' : 'You visit for free!', '#a5283c'), h('p', { class: 'story' }, e.n > 0 ? 'Your next visit to somebody’s place costs nothing.' : 'You hand over your ticket and stroll right in.'))]); }
      else news(e.n > 0 ? `${nm(v, e.p)} has a free visit` : `${nm(v, e.p)} visits for free`);
    } else if (e.t === 'swap') {
      const other = mine ? e.to : e.p;
      if (mine || e.to === me) { sound('build'); buzz([15, 50, 40]); screen('deal:' + performance.now(), () => [h('div', { class: 'walk' }, h('div', { class: 'pals' }, img('piece-' + player(v, me!).piece, 'hop'), img('piece-' + player(v, other).piece, 'hop')), sash('It’s a deal!', '#3f8a5a'), h('p', { class: 'story' }, `You and ${nm(v, other)} have swapped.`))]); }
      else news(`${nm(v, e.p)} and ${nm(v, e.to)} have swapped`);
    } else if (e.t === 'refuse') {
      if (e.to === me) { sound('no'); slip('bad', 'No swap', `${nm(v, e.p)} would rather not. Never mind!`); }
      else if (mine) slip('', 'No swap', 'You’re keeping what you have.');
      else news('They didn’t swap');
    } else if (e.t === 'last') { sound('bell'); slip('', 'Last time round!', 'One more turn each, then we count up.'); }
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
  if (p.out) return void screen('gone', () => [h('div', { class: 'watch' }, img('piece-' + p.piece, 'hero sleepy'), sash('You’ve gone home', pieceOf(p.piece).dark), h('p', { class: 'news' }, 'Thanks for playing! See you next time.'))]);
  const now = current(g);
  if (ph.k === 'roll') {
    if (now.id !== me) { rang = ''; return watch(g, now.id); }
    callMe('roll' + g.round + ':' + p.did.steps);
    if (doing === 'build' && improvable(g, me).length) return buildScreen(g);
    if (doing === 'swap' && canAsk(g)) return swapScreen(g);
    doing = '';
    const better = improvable(g, me).length > 0, ask = canAsk(g);
    screen('roll:' + g.round + p.did.steps + better + ask + canBuild(g, me).length, () => [sash('Your turn!', pieceOf(p.piece).dark, 'yours'), press('roll' + (better || ask ? ' less' : ''), 'paint #c9502f r=40 stitch=#fff6e2 depth=12', () => { act.querySelector<HTMLButtonElement>('.roll')!.disabled = true; say({ t: 'roll' }); setTimeout(() => { const b = act.querySelector<HTMLButtonElement>('.roll'); if (b) b.disabled = false; }, 2500); }, 'tap', h('span', { class: 'pair' }, img('die-5'), img('die-3')), h('b', {}, 'Roll')),
      (better || ask) && h('div', { class: 'also' },
        better && press('aside', 'felt #4f8f5c r=18 stitch=#fff6e2 depth=5', () => { doing = 'build'; settled(game!); }, 'paper', img('icon-build'), h('b', {}, 'Improve')),
        ask && press('aside', 'felt #3f7f8c r=18 stitch=#fff6e2 depth=5', () => { doing = 'swap'; plan = null; settled(game!); }, 'paper', img('icon-swap'), h('b', {}, 'Swap')))]);
  } else if (ph.k === 'buy') {
    if (now.id !== me) { watch(g, now.id); return news(`${now.name} might buy ${SPACES[ph.i].name}`); }
    callMe('buy' + g.round);
    const s = SPACES[ph.i];
    screen('buy:' + ph.i, () => [deed(g, ph.i), h('div', { class: 'two' }, press('main', GO, () => say({ t: 'buy' }), 'tap', h('b', {}, 'Buy for'), coin(s.price, 'small')), press('other', SOFT, () => say({ t: 'pass' }), 'tap', h('b', {}, 'Let everyone bid')))]);
  } else if (ph.k === 'auction') auction(g);
  else if (ph.k === 'trade') trading(g);
  else if (ph.k === 'debt') {
    if (ph.who !== me) { watch(g, ph.who); return news(`${nm(g, ph.who)} has to sell something`); }
    callMe('debt' + p.money);
    screen('debt:' + p.money + owned(g, me).map((i) => i + '.' + g.lots[i].level).join(), () => [h('div', { class: 'owe' }, sash(`You owe ${ph.owes}`, '#a5283c'), h('p', {}, `You have ${p.money}. What will you sell?`)),
      h('div', { class: 'sells' }, ...sellable(g, me!).map((i) => press('sell', 'paper #fff8e8 r=14 depth=3', () => say({ t: 'sell', i }), 'paper', img(picOf(g, i)), h('b', {}, SPACES[i].name, g.lots[i].level > 0 && h('small', {}, 'Take one step down')), coin('+' + sellPrice(g, i), 'small'))))]);
  }
}
/* ---------- improving and swapping ---------- */
let doing: '' | 'build' | 'swap' = '';
const back = (t = 'Back to the dice') => press('wide quiet', SOFT, () => { doing = ''; plan = null; settled(game!); }, 'paper', h('b', {}, t));
function buildScreen(g: Game) {
  const list = improvable(g, me!), money = player(g, me!).money;
  screen('build:' + money + list.map((i) => i + '.' + g.lots[i].level).join(), () => [sash('Make it better', '#2c5c3b'),
    h('div', { class: 'sells' }, ...list.map((i) => {
      const s = SPACES[i], lv = g.lots[i].level, b = press('sell better', 'paper #fff8e8 r=14 depth=3', () => say({ t: 'build', i }), 'tap', img(shopPic(i, lv + 1)), h('b', {}, s.name, h('small', {}, STAGES[lv + 1]), h('small', { class: 'gain' }, `Earns ${rentOf(g, i)}, then ${s.rent[lv + 1]}`)), coin(s.build, 'mid'));
      b.disabled = money < s.build;
      return b;
    })), back()]);
}
/** Is there anybody to swap with, and anything to swap? */
const askable = (g: Game) => { const has = (id: number) => owned(g, id).some((i) => canSwap(g, i)); return g.players.filter((q) => !q.out && q.id !== me && (has(q.id) || has(me!))); };
const canAsk = (g: Game) => g.offers < OFFERS && askable(g).length > 0;
interface Plan { to: number; give: Bundle; want: Bundle }
let plan: Plan | null = null;
function swapScreen(g: Game) {
  const others = askable(g);
  if (others.length === 1) plan ??= { to: others[0].id, give: { shops: [], money: 0 }, want: { shops: [], money: 0 } };
  if (!plan) return void screen('who', () => [sash('Swap with…', '#23707f'), h('div', { class: 'pieces few' }, ...others.map((q) => press('pick on', `felt ${pieceOf(q.piece).color} r=18 stitch=#fff6e2 depth=4`, () => { plan = { to: q.id, give: { shops: [], money: 0 }, want: { shops: [], money: 0 } }; swapScreen(game!); }, 'hop', img('piece-' + q.piece), h('span', {}, q.name)))), back()]);
  const pl = plan, to = player(g, pl.to), m = player(g, me!), go = press('main', GO, () => { say({ t: 'offer', ...pl }); doing = ''; plan = null; }, 'tap', h('b', {}, `Ask ${to.name}`));
  const ready = () => { go.disabled = !pl.give.shops.length && !pl.want.shops.length; };
  // A felt tray for each side: tap a place to put it in the swap, and count out pennies.
  const tray = (title: string, from: typeof m, taker: number, b: Bundle) => {
    const c = pieceOf(from.piece), mine = owned(g, from.id).filter((i) => canSwap(g, i)), n = h('b', {}, b.money);
    const add = (d: number) => press('step', 'wood #dcae74 r=14 depth=4', () => { b.money = Math.max(0, Math.min(from.money, b.money + d)); n.textContent = String(b.money); }, 'penny', h('b', {}, d > 0 ? '+' : '−'));
    return h('section', { class: 'tray', craft: `felt ${c.dark} r=20 stitch=${c.color} depth=3` },
      h('div', { class: 'who2' }, img('piece-' + from.piece), h('h3', {}, title), h('div', { class: 'count' }, add(-1), h('span', { class: 'coin mid' }, img('penny-blank'), n), add(1))),
      h('div', { class: 'tiles' }, ...mine.map((i) => {
        const on = b.shops.includes(i), t = press('tile' + (on ? ' on' : ''), 'paper #fff8e8 r=10 depth=2', () => { b.shops = b.shops.includes(i) ? b.shops.filter((x) => x !== i) : [...b.shops, i]; const is = b.shops.includes(i); t.classList.toggle('on', is); t.setAttribute('aria-pressed', String(is)); ready(); }, 'paper',
          h('span', { class: 'band', craft: `felt ${DISTRICTS[SPACES[i].district!].color} r=7 flat` }), img('shop-' + SPACES[i].id), h('span', { class: 'mname' }, SPACES[i].name), finishes(g, taker, i) && img('icon-star', 'star', 'Finishes a set'), img('icon-tick', 'tick'));
        t.setAttribute('aria-pressed', String(on));
        return t;
      }), !mine.length && h('p', { class: 'none' }, 'No places to swap, only pennies.')));
  };
  screen('swap:' + pl.to + m.money + to.money + g.offers, () => [h('div', { class: 'trays' }, tray('You get', to, me!, pl.want), tray('You give', m, pl.to, pl.give)), h('div', { class: 'two' }, go, others.length > 1 ? press('other', SOFT, () => { plan = null; swapScreen(game!); }, 'paper', h('b', {}, 'Somebody else')) : back())]);
  ready();
}
/** A swap somebody has asked for: what goes each way. */
const goods = (g: Game, b: Bundle, taker: number) => h('div', { class: 'goods' }, ...b.shops.map((i) => h('div', { class: 'tile', craft: 'paper #fff8e8 r=10 depth=2' }, h('span', { class: 'band', craft: `felt ${DISTRICTS[SPACES[i].district!].color} r=7 flat` }), img('shop-' + SPACES[i].id), h('span', { class: 'mname' }, SPACES[i].name), finishes(g, taker, i) && img('icon-star', 'star', 'Finishes a set'))), b.money > 0 && coin(b.money, 'big'), !b.shops.length && !b.money && h('p', { class: 'none' }, 'Nothing at all'));
function trading(g: Game) {
  const ph = g.phase;
  if (ph.k !== 'trade') return;
  doing = '';
  const a = player(g, ph.from), b = player(g, ph.to);
  const clock = () => {
    const now = game?.phase, el = act.querySelector<HTMLElement>('.deal');
    if (now?.k === 'trade' && el) unpick(el, Math.max(0, now.ends - Date.now() - skew) / TRADE_MS);
    if (el) alarm = requestAnimationFrame(clock);
  };
  if (ph.to === me) {
    callMe('trade' + g.round + g.offers + ph.from);
    if (screen('trade:' + ph.ends, () => [h('div', { class: 'deal', craft: 'linen #fffaf0 r=20 depth=3' }, thread(), h('div', { class: 'asks' }, img('piece-' + a.piece), h('h2', {}, `${a.name} wants to swap`)),
      h('h3', {}, 'You get'), goods(g, ph.give, me!), h('h3', {}, 'You give'), goods(g, ph.want, ph.from)),
    h('div', { class: 'pairb' }, press('main', GO, () => say({ t: 'yes' }), 'tap', h('b', {}, 'Yes!')), press('other', SOFT, () => say({ t: 'no' }), 'tap', h('b', {}, 'No thanks')))])) clock();
  } else if (ph.from === me) {
    if (screen('asked:' + ph.ends, () => [h('div', { class: 'deal ask', craft: 'linen #fffaf0 r=20 depth=3' }, thread(), img('piece-' + b.piece, 'hero'), h('h2', {}, `Asking ${b.name}…`), h('p', {}, 'They’re thinking about it.')), press('wide quiet', SOFT, () => say({ t: 'no' }), 'paper', h('b', {}, 'Never mind'))])) clock();
  } else { watch(g, ph.from); news(`${a.name} wants to swap with ${b.name}`); }
}
/** The card behind the name plate. */
function aboutMe() {
  const g = game;
  if (!g || me === null) return;
  const p = player(g, me), places = worth(g, me) - p.money, shut = () => { over.classList.add('bye'); setTimeout(() => over.remove(), 200); };
  let sure = false;
  const leave = press('wide quiet', SOFT, () => {
    if (!sure) { sure = true; leave.querySelector('b')!.textContent = 'Tap again to leave for good'; return; }
    say({ t: 'home' });
    shut();
  }, 'paper', h('b', {}, 'I have to go home'));
  const over = h('div', { class: 'cover', onclick: (e: MouseEvent) => { if (e.target === over) shut(); } }, h('div', { class: 'held' }, h('article', { class: 'slip', craft: 'linen #fffaf0 r=20 stitch=#d98a5c depth=3' }, img('piece-' + p.piece, 'hero'), h('h2', {}, p.name),
    h('dl', {}, h('dt', {}, 'Pennies'), h('dd', {}, p.money), h('dt', {}, 'Places'), h('dd', {}, places), h('dt', { class: 'all' }, 'All together'), h('dd', { class: 'all' }, worth(g, me))), h('p', {}, 'Whoever has the most at the end wins.')),
    press('wide', GO, shut, 'paper', h('b', {}, 'Back to the game')), !p.out && g.phase.k !== 'over' && leave));
  document.body.append(over);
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
  const prize = prizes(g).get(me!)!, pos = ph.rank.indexOf(me!), word = ['You win!', 'Second place!', 'Third place!'][pos] ?? `Number ${pos + 1}!`;
  screen('over', () => [h('div', { class: 'end', craft: 'linen #fffaf0 r=22 stitch=#d98a5c depth=3' }, !pos && img('icon-crown', 'crown'), img('piece-' + player(g, me!).piece, 'hero'), h('h2', {}, word), h('div', { class: 'prize' }, img('rosette'), h('div', {}, h('b', {}, prize.name), h('p', {}, prize.why))),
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
const album = [...PIECES.map((p) => 'piece-' + p.id), 'logo', ...[1, 2, 3, 4, 5, 6].map((n) => 'die-' + n), 'penny-1', 'penny-5', 'penny-10', 'penny-any', 'penny-blank', 'letter', 'ticket', 'rosette', 'icon-build', 'icon-swap', 'icon-star', 'icon-tick', ...SPACES.map((s) => (s.kind === 'shop' ? 'shop-' + s.id : 'spot-' + s.kind)), ...Object.keys(DISTRICTS).map((d) => 'button-' + d), 'icon-crown'];
const kept = [...new Set(album)].map((n) => { const i = new Image(); i.src = pic(n); void i.decode().catch(() => {}); return i; });
Object.assign(window, { kept });
document.fonts.load('600 20px "Fredoka Variable"').finally(() => (document.body.dataset.ready = '1'));
