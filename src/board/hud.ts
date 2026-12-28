import QRCode from 'qrcode';
import { TRADE_MS, finishes, owned, prizes, worth, type Bundle, type Game, type Length } from '../shared/game.ts';
import { DISTRICTS, SPACES, pieceOf } from '../shared/town.ts';
import { h, img } from '../ui/dom.ts';
import { sound } from '../ui/sound.ts';
import type { Letter } from '../shared/letters.ts';
import { thread, unpick } from '../ui/thread.ts';
import { RED, gist, list, readable } from '../ui/words.ts';

const root = document.getElementById('hud')!;

/* ---------- who has what ---------- */
interface Tag { el: HTMLElement; money: HTMLElement; shops: HTMLElement; passes: HTMLElement; n: number; note: HTMLElement }
export class Tags {
  private tags = new Map<number, Tag>();
  private a = h('div', { class: 'tags a' });
  private b = h('div', { class: 'tags b' });
  private key = '';
  constructor() { root.append(this.a, this.b); }
  show(g: Game | null, turn: number | null, online: number[]) {
    const key = g ? g.players.map((p) => p.id + p.piece + p.name).join('|') : '';
    if (key !== this.key) {
      this.key = key;
      this.tags.clear();
      this.a.replaceChildren();
      this.b.replaceChildren();
      const half = Math.ceil((g?.players.length ?? 0) / 2);
      document.body.dataset.crowd = String(Math.max(half, 1));
      g?.players.forEach((p, i) => {
        const c = pieceOf(p.piece), money = h('b', { class: 'n' }), shops = h('div', { class: 'shops' }), passes = h('div', { class: 'passes' }), note = h('span', { class: 'note' });
        const el = h('div', { class: 'tag', craft: `felt ${c.color} r=22 stitch=#fff6e2 depth=4` },
          h('div', { class: 'slip', craft: 'linen #fbf0d8 r=13' }, h('span', { class: 'name', style: p.name.length > 8 ? `font-size:${(1.22 * 8.4) / p.name.length}rem` : '' }, p.name), h('div', { class: 'cash' }, money, img('penny-any'))),
          img('piece-' + p.piece, 'who'), shops, passes, note);
        (i < half ? this.a : this.b).append(el);
        this.tags.set(p.id, { el, money, shops, passes, n: -1, note });
      });
    }
    g?.players.forEach((p) => {
      const t = this.tags.get(p.id)!;
      t.el.classList.toggle('on', p.id === turn);
      t.el.classList.toggle('out', p.out);
      t.el.classList.toggle('away', !p.out && !online.includes(p.id));
      t.note.textContent = p.out ? 'gone home' : !online.includes(p.id) ? 'phone asleep' : '';
      if (t.n !== p.money) {
        if (t.n >= 0) { t.money.classList.remove('up', 'down'); void t.money.offsetWidth; t.money.classList.add(p.money > t.n ? 'up' : 'down'); }
        t.n = p.money;
        t.money.textContent = String(p.money);
        t.money.classList.toggle('long', p.money > 99);
      }
      if (t.passes.childElementCount !== Math.min(2, p.tickets)) t.passes.replaceChildren(...Array.from({ length: Math.min(2, p.tickets) }, () => img('ticket', '', 'A free visit')));
      const mine = owned(g, p.id), k = mine.join();
      if (t.shops.dataset.k !== k) {
        t.shops.dataset.k = k;
        t.shops.replaceChildren(...mine.map((i) => img('button-' + SPACES[i].district, '', DISTRICTS[SPACES[i].district!].name)));
      }
    });
  }
  /** Middle of a player's tag, in screen pixels. */
  spot(id: number) {
    const r = this.tags.get(id)?.el.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight };
  }
  /** "+3" or "-3" floats off a tag. */
  float(id: number, n: number) {
    const t = this.tags.get(id);
    if (!t) return;
    const f = h('i', { class: 'float ' + (n > 0 ? 'plus' : 'minus') }, (n > 0 ? '+' : '−') + Math.abs(n));
    t.el.append(f);
    setTimeout(() => f.remove(), 2200);
  }
}

/* ---------- the ribbon under the hoop ---------- */
export class Banner {
  private words = h('span', { class: 'words' });
  private count = h('span', { class: 'round' });
  private el = h('div', { class: 'banner hide', craft: `ribbon ${RED} stitch=#fbe3b8` }, this.words, this.count);
  private last = '';
  constructor() { root.append(this.el); }
  say(text: string, color = RED, round = '') {
    this.el.classList.toggle('hide', !text);
    this.count.textContent = round;
    this.count.hidden = !round;
    this.el.dataset.craft = `ribbon ${color} stitch=#fbe3b8`;
    if (text === this.last) return;
    this.last = text;
    this.words.textContent = text;
    this.words.classList.remove('pop');
    void this.words.offsetWidth;
    this.words.classList.add('pop');
  }
}

/* ---------- the card in the middle of town ---------- */
export class Card {
  el = h('div', { id: 'card' });
  private key = '';
  private tick = 0;
  constructor() { root.append(this.el); }
  hide() {
    if (!this.key) return;
    this.key = '';
    cancelAnimationFrame(this.tick);
    const old = this.el.firstElementChild;
    old?.classList.add('bye');
    setTimeout(() => old?.remove(), 240);
  }
  private put(key: string, make: () => HTMLElement) {
    if (this.key === key) return false;
    this.key = key;
    cancelAnimationFrame(this.tick);
    this.el.replaceChildren(make());
    return true;
  }
  offer(name: string, i: number) {
    const s = SPACES[i], d = DISTRICTS[s.district!];
    this.put('offer' + i + name, () => h('div', { class: 'sheet offer', craft: `linen #fbf0d8 r=22 stitch=${d.color} depth=3` },
      img('shop-' + s.id, 'shop'),
      h('div', { class: 'about' }, h('span', { class: 'dist', style: `color:${readable(d.dark)}` }, d.name), h('h2', {}, s.name), h('p', {}, `${name} can buy it for`), h('div', { class: 'price' }, img('penny-any'), h('b', {}, s.price)))));
  }
  auction(g: Game, clock: () => number) {
    const ph = g.phase;
    if (ph.k !== 'auction') return;
    const s = SPACES[ph.i], d = DISTRICTS[s.district!];
    const fresh = this.put('auction' + ph.i + g.round + g.turn, () => h('div', { class: 'sheet auction', craft: 'linen #fbf0d8 r=22 depth=3' },
      thread(), img('shop-' + s.id, 'shop'),
      h('div', { class: 'about' }, h('span', { class: 'dist', style: `color:${readable(d.dark)}` }, 'Who wants it?'), h('h2', {}, s.name),
        h('div', { class: 'bid' }, h('div', { class: 'coin' }, img('penny-blank'), h('b', {}, '')), h('span', { class: 'by' }))),
      h('div', { class: 'faces' })));
    const el = this.el.firstElementChild as HTMLElement, by = ph.by === null ? null : g.players.find((p) => p.id === ph.by)!;
    const coin = el.querySelector('.coin')!, num = coin.querySelector('b')!;
    if (num.textContent !== String(ph.bid || '')) {
      num.textContent = ph.bid ? String(ph.bid) : '';
      coin.classList.remove('bump');
      void (coin as HTMLElement).offsetWidth;
      coin.classList.add('bump');
    }
    coin.classList.toggle('none', !ph.bid);
    el.querySelector('.by')!.textContent = by ? by.name : 'No bids yet';
    el.querySelector('.faces')!.replaceChildren(...g.players.filter((p) => !p.out).map((p) => h('span', { class: 'face' + (ph.folded.includes(p.id) && ph.by !== p.id ? ' folded' : '') + (ph.by === p.id ? ' lead' : '') }, img('piece-' + p.piece))));
    if (fresh) {
      let said = 9;
      const run = () => {
        const p = (this.now ?? g).phase;
        if (p.k === 'auction') {
          const left = Math.max(0, p.ends - clock());
          unpick(el, left / 9000);
          const s2 = Math.ceil(left / 1000);
          if (s2 < said && s2 <= 3 && s2 > 0) sound('tap');
          said = s2;
        }
        this.tick = requestAnimationFrame(run);
      };
      run();
    }
  }
  now: Game | null = null;
  letter(name: string, l: Letter, color: string) {
    const w = gist(l);
    this.put('letter' + l.text + name, () => h('div', { class: 'post' }, img('letter', 'env'),
      h('div', { class: 'sheet note', craft: 'paper #fffaf0 r=8 depth=1' }, h('p', { class: 'to', style: `color:${color}` }, `Dear ${name},`), h('p', { class: 'text' }, l.text), h('div', { class: 'price' + (w.sum ? '' : ' only') }, img(w.pic), w.sum && h('b', {}, w.sum)))));
  }
  ticket(name: string, got: boolean, color: string) {
    this.put('ticket' + name + got, () => h('div', { class: 'sheet pass low', craft: 'linen #fbf0d8 r=22 stitch=#c2324a depth=3' }, img('ticket'), h('h2', { style: `color:${color}` }, got ? 'A free visit!' : 'No charge!'), h('p', {}, got ? `${name}’s next visit costs nothing.` : `${name} hands over the ticket.`)));
  }
  last() {
    this.put('last', () => h('div', { class: 'sheet pass', craft: 'linen #fbf0d8 r=22 stitch=#d98a5c depth=3' }, img('bell'), h('h2', {}, 'Last time round!'), h('p', {}, 'One more turn each, then we count up.')));
  }
  trade(g: Game, clock: () => number) {
    const ph = g.phase;
    if (ph.k !== 'trade') return;
    const side = (id: number, b: Bundle, taker: number) => {
      const p = g.players.find((q) => q.id === id)!, small = b.shops.length > 2;
      return h('div', { class: 'side' }, h('div', { class: 'whose', craft: `linen #fffaf0 r=14 depth=3` }, img('piece-' + p.piece), h('b', {}, p.name)),
        h('div', { class: 'gives' + (small ? ' many' : '') }, ...b.shops.map((i) => h('div', { class: 'good' }, img('shop-' + SPACES[i].id), h('span', { style: `color:${readable(DISTRICTS[SPACES[i].district!].dark)}` }, SPACES[i].name), finishes(g, taker, i) && img('icon-star', 'star'))), b.money > 0 && h('div', { class: 'coin' }, img('penny-blank'), h('b', {}, b.money)), !b.shops.length && !b.money && h('p', {}, 'nothing')));
    };
    if (!this.put('trade' + ph.ends, () => h('div', { class: 'sheet trade', craft: 'linen #fbf0d8 r=22 depth=3' }, thread(), side(ph.from, ph.give, ph.to), img('icon-deal', 'arrows'), side(ph.to, ph.want, ph.from)))) return;
    const el = this.el.firstElementChild as HTMLElement, run = () => {
      const p = (this.now ?? g).phase;
      if (p.k === 'trade') unpick(el, Math.max(0, p.ends - clock()) / TRADE_MS);
      this.tick = requestAnimationFrame(run);
    };
    run();
  }
  debt(g: Game) {
    const ph = g.phase;
    if (ph.k !== 'debt') return;
    const p = g.players.find((q) => q.id === ph.who)!;
    this.put('debt' + ph.who + p.money, () => h('div', { class: 'sheet offer', craft: 'linen #fbf0d8 r=22 stitch=#c2324a depth=3' }, img('piece-' + p.piece, 'shop'),
      h('div', { class: 'about' }, h('span', { class: 'dist', style: 'color:#a5283c' }, 'Oh dear'), h('h2', {}, `${p.name} owes ${ph.owes}`), h('p', {}, `They have ${p.money}, so they’re choosing what to sell.`))));
  }
  private anchors = new Map<HTMLElement, () => { x: number; y: number }>();
  project() {
    for (const [el, locate] of this.anchors) {
      if (!el.isConnected) { this.anchors.delete(el); continue; }
      const at = locate();
      el.style.left = at.x + 'px';
      el.style.top = `max(1.2em, ${at.y}px)`;
    }
  }
  total(n: number, at: () => { x: number; y: number }) {
    const f = h('b', { class: 'total' }, n);
    this.anchors.set(f, at);
    root.append(f);
    this.project();
    setTimeout(() => f.remove(), 1150);
  }
  private counted: HTMLElement | null = null;
  /** Counting the hops of a walk, above the piece. */
  step(n: number, at: () => { x: number; y: number }, last: boolean) {
    this.counted?.remove();
    const f = (this.counted = h('b', { class: 'step' + (last ? ' last' : '') }, n));
    this.anchors.set(f, at);
    root.append(f);
    this.project();
    setTimeout(() => { f.remove(); if (this.counted === f) this.counted = null; }, last ? 1300 : 1100);
  }
  over(g: Game, again: () => void) {
    const ph = g.phase;
    if (ph.k !== 'over') return;
    const best = g.players.find((p) => p.id === ph.rank[0])!, won = prizes(g), n = ph.rank.length;
    // Read out from the last to the first, so the winner is the last to be known.
    this.put('over' + g.round + ph.rank.join(), () => h('div', { class: 'sheet over', style: `--n:${n}`, craft: 'linen #fbf0d8 r=26 stitch=#d98a5c depth=4' },
      h('div', { class: 'win' }, img('icon-crown', 'crown'), img('piece-' + best.piece, 'champ')),
      h('div', { class: 'heads' }, h('h2', { class: 'count' }, 'Counting up…'), h('h2', { class: 'winner' }, `${best.name} wins!`)),
      h('ol', {}, ...ph.rank.map((id, i) => { const p = g.players.find((q) => q.id === id)!, z = won.get(id)!; return h('li', { style: `--i:${n - 1 - i}` }, h('span', { class: 'pos' }, i + 1), img('piece-' + p.piece), h('span', { class: 'name' }, p.name, h('small', {}, z.name)), h('span', { class: 'worth' }, p.out ? 'gone home' : worth(g, id)), !p.out && img('penny-any')); })),
      h('button', { craft: 'paint #2c6e45 r=20 stitch=#fff6e2', class: 'big', onclick: again }, 'Play again')));
  }
}
/* ---------- before the game ---------- */
/** The code as a cross-stitch sampler. */
function sampler(text: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules, n = q.size, u = 10, c = h('canvas', { class: 'qr', width: (n + 4) * u, height: (n + 4) * u }), x = c.getContext('2d')!;
  x.fillStyle = '#fffaf0';
  x.fillRect(0, 0, c.width, c.height);
  const eye = (a: number, b: number) => (a < 7 && b < 7) || (a >= n - 7 && b < 7) || (a < 7 && b >= n - 7);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.get(b, a)) {
    x.fillStyle = eye(a, b) ? '#7c2f1f' : '#3a2420';
    x.beginPath();
    x.roundRect((a + 2) * u - (eye(a, b) ? 0.4 : -0.2), (b + 2) * u - (eye(a, b) ? 0.4 : -0.2), eye(a, b) ? u + 0.8 : u - 0.4, eye(a, b) ? u + 0.8 : u - 0.4, eye(a, b) ? 1 : 2.6);
    x.fill();
  }
  return c;
}
export class Lobby {
  el = h('div', { id: 'lobby' });
  private who = h('div', { class: 'joined' });
  private go: HTMLButtonElement;
  private hint = h('p', { class: 'hint' });
  private len: Length = 'normal';
  private key = '';
  private top = h('div', { class: 'crest' });
  private other: HTMLButtonElement;
  constructor(start: (l: Length) => void, other: () => void) {
    this.go = h('button', { class: 'big go', craft: 'paint #2c6e45 r=22 stitch=#fff6e2 depth=7', onclick: () => { sound('turn'); start(this.len); } }, 'Start the game');
    const pick = h('div', { class: 'lengths', role: 'radiogroup', 'aria-label': 'How long' });
    for (const [k, a, b] of [['short', 'Quick', '25 min'], ['normal', 'Usual', '45 min'], ['long', 'Long', '75 min']] as const) {
      const on = () => k === this.len;
      const e = h('button', { craft: `felt ${on() ? '#f0b540' : '#e9d9b4'} r=14 stitch=${on() ? '#7b4a14' : '#c4aa7a'} depth=3`, role: 'radio', 'aria-checked': String(on()), onclick: () => { this.len = k; sound('tap'); for (const x of pick.children) { const y = (x as HTMLElement).dataset.k === k; (x as HTMLElement).dataset.craft = `felt ${y ? '#f0b540' : '#e9d9b4'} r=14 stitch=${y ? '#7b4a14' : '#c4aa7a'} depth=3`; x.setAttribute('aria-checked', String(y)); } } }, h('b', {}, a), h('span', {}, b));
      e.dataset.k = k;
      pick.append(e);
    }
    this.other = h('button', { class: 'soft-btn', craft: 'felt #e9d9b4 r=16 stitch=#c4aa7a depth=3', onclick: () => { sound('tap'); other(); } }, img('icon-screens'), 'Show a game that’s already going');
    this.el.append(this.top, this.who, h('div', { class: 'foot' }, pick, this.go, this.hint, this.other));
    this.el.hidden = true;
    root.append(this.el);
  }
  show(g: Game | null, code: string, invite: string, away: (id: number) => boolean) {
    this.el.hidden = !g;
    if (!g) return;
    if (this.key !== code + invite) {
      this.key = code + invite;
      const url = `${location.origin}/play#r=${code}${invite ? '&k=' + invite : ''}`;
      this.top.replaceChildren(img('logo', 'logo', 'Tuppenny Town'),
        h('div', { class: 'join', craft: 'linen #fffaf0 r=20 stitch=#d98a5c depth=4' }, sampler(url),
          h('div', { class: 'how' }, h('p', {}, 'Scan with your phone to join'), h('p', { class: 'or' }, `or open ${location.host}/play and type`), h('div', { class: 'code', 'aria-label': code }, ...[...code].map((c) => img('abc-' + c))))));
    }
    const k = g.players.map((p) => p.id + p.piece + p.name + away(p.id)).join('|');
    if (this.who.dataset.k !== k) {
      this.who.dataset.k = k;
      this.who.replaceChildren(...g.players.map((p) => h('div', { class: 'mate' + (away(p.id) ? ' away' : '') }, img('piece-' + p.piece), h('span', { craft: `linen #fffaf0 r=11 depth=3` }, h('i', {}, p.name)))),
        ...Array.from({ length: Math.max(0, 8 - g.players.length) }, () => h('div', { class: 'mate empty' }, h('div', { class: 'gap' }))));
    }
    this.go.disabled = g.players.length < 2;
    this.other.hidden = this.hint.hidden = false;
    if (g.players.length) this.other.hidden = true; else this.hint.hidden = true;
    this.hint.textContent = g.players.length === 0 ? 'Two to eight can play.' : g.players.length === 1 ? `${g.players[0].name} is here. One more to start.` : `${g.players.length > 4 ? `${g.players.length} players` : list(g.players.map((p) => p.name))} are ready.${g.players.length < 8 ? ` Room for ${8 - g.players.length} more.` : ''}`;
  }
}

/** The first screen when there are games already open: pick one up again, or start afresh. Also where one board is shown on two screens. */
export class Door {
  el = h('div', { id: 'door' });
  private says = h('p', { class: 'says', role: 'alert' });
  constructor() { root.append(this.el); this.el.hidden = true; }
  private sheet(...kids: (Node | null)[]) {
    this.el.hidden = false;
    this.el.replaceChildren(h('div', { class: 'sheet', craft: 'linen #fbf0d8 r=26 stitch=#d98a5c depth=4' }, ...kids));
  }
  private plain(text: string, act: () => void, icon?: string) { return h('button', { class: 'soft-btn', craft: 'felt #e9d9b4 r=16 stitch=#c4aa7a depth=3', onclick: () => { sound('tap'); act(); } }, icon ? img(icon) : null, text); }
  /** `here` is the town already on this screen. */
  show(rooms: { code: string; names: string[]; playing: boolean }[], here: { code: string; invite: string } | null, open: (code: string) => void, fresh: () => void) {
    const again = () => this.show(rooms, here, open, fresh);
    this.sheet(img('logo', 'logo', 'Tuppenny Town'), h('h2', {}, here ? 'Around town' : 'Games in town'),
      h('div', { class: 'rooms' }, ...rooms.filter((r) => r.code !== here?.code).map((r) => h('button', { craft: 'wood #dcae74 r=16 depth=5', onclick: () => open(r.code) }, h('b', {}, r.names.length ? list(r.names) : 'An empty town'), h('span', {}, r.playing ? 'Carry on' : 'Waiting to start')))),
      here ? h('button', { class: 'big', craft: 'paint #2c6e45 r=20 stitch=#fff6e2 depth=6', onclick: () => { sound('tap'); this.hide(); } }, 'Back to the board') : null,
      here ? this.plain('Show this board on another screen too', () => this.share(here.code, here.invite, again), 'icon-screens') : null,
      this.plain('Show a board from another screen here', () => this.type(open, again), 'icon-screens'),
      here ? this.plain('Start a new game', fresh) : h('button', { class: 'big', craft: 'paint #b0401f r=20 stitch=#fff6e2 depth=6', onclick: fresh }, 'Start a new game'));
  }
  /** How to get this same board up on a second tablet, laptop or television. */
  share(code: string, invite: string, back: () => void) {
    const way = `#${code}`;
    this.sheet(h('h2', {}, 'The same board, twice'),
      h('div', { class: 'join', craft: 'linen #fffaf0 r=20 stitch=#d98a5c depth=4' }, sampler(`${location.origin}/${way}${invite ? '&k=' + invite : ''}`),
        h('div', { class: 'how' }, h('p', {}, 'Scan with another tablet'), h('p', { class: 'or' }, 'or on a laptop or TV, open'), h('p', { class: 'link' }, `${location.host}/`, h('b', {}, way)))),
      h('p', { class: 'aside' }, 'It keeps up with the game by itself, and starts with its sound off.'), this.plain('Back', back));
  }
  /** Four letters, read off the other screen. */
  type(open: (code: string) => void, back: () => void) {
    const cells = h('div', { class: 'cells' }), box = h('input', { maxlength: '4', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Town code' });
    const draw = () => cells.replaceChildren(...[0, 1, 2, 3].map((i) => h('i', { class: i === box.value.length ? 'next' : '', craft: 'linen #fffaf0 r=12 stitch=#d98a5c depth=2' }, box.value[i] ? img('abc-' + box.value[i]) : null)));
    box.addEventListener('input', () => {
      box.value = box.value.toUpperCase().replace(/[^ABCDEFGHJKMNPRSTUVWXYZ]/g, '');
      this.says.textContent = '';
      sound('tap');
      draw();
      if (box.value.length === 4) open(box.value);
    });
    this.says.textContent = '';
    this.wrong = (why) => { this.says.textContent = why; box.value = ''; draw(); box.focus(); };
    draw();
    this.sheet(h('h2', {}, 'Which town?'), h('p', { class: 'aside' }, 'Type its four letters. The other screen shows them when you press the house, then “Show this board on another screen too”.'), h('label', { class: 'typed' }, cells, box), this.says, this.plain('Back', back));
    box.focus();
  }
  /** Says why a typed code did not work, if one was being typed. */
  wrong: (why: string) => void = () => {};
  hide() { this.el.hidden = true; }
}
