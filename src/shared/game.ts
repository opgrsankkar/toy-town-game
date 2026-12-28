import { LETTERS, spaceOf } from './letters.ts';
import { PIECES, SHOPS, SPACES, districtOf, type PieceId } from './town.ts';

/**
 * The rules. `act` takes a game and what a player wants to do, checks it, changes the game
 * and returns what happened. Nothing here knows about sockets, screens or clocks: the time
 * and the dice are passed in, so tests can replay anything.
 */
export const START_MONEY = 40;
export const GATE_PAY = 10;
export const TOLL = 3;
export const MAX_PLAYERS = 8;
export const AUCTION_MS = 9000;
/** How long somebody has to answer an offer to swap, and how many offers a player may make in a turn. */
export const TRADE_MS = 45000;
export const OFFERS = 2;
export const TOP_LEVEL = 3;
/** What the town gives a player who has lost everything. Nobody is ever knocked out. */
export const FRESH_START = 20;
export const LENGTHS = { short: 0.55, normal: 1, long: 1.65 } as const;
export type Length = keyof typeof LENGTHS;

export interface Player {
  id: number;
  name: string;
  piece: PieceId;
  money: number;
  at: number;
  out: boolean;
  /** Free visits still to come. */
  tickets: number;
  did: Did;
}
/** What a player got up to, for the prizes at the end. */
export interface Did { steps: number; took: number; paid: number; built: number; letters: number; swaps: number; won: number; wished: number }
/** One side of a swap. */
export interface Bundle { shops: number[]; money: number }
export type Phase =
  | { k: 'lobby' }
  | { k: 'roll' }
  | { k: 'buy'; i: number }
  | { k: 'auction'; i: number; bid: number; by: number | null; folded: number[]; ends: number }
  | { k: 'debt'; who: number; owes: number; to: Purse }
  | { k: 'trade'; from: number; to: number; give: Bundle; want: Bundle; ends: number }
  | { k: 'over'; rank: number[] };
export interface Lot {
  owner: number | null;
  level: number;
}
export interface Game {
  players: Player[];
  turn: number;
  round: number;
  rounds: number;
  well: number;
  lots: Record<number, Lot>;
  letters: number[];
  phase: Phase;
  dice: [number, number];
  /** Swaps offered this turn. */
  offers: number;
}
/** A player's number, the town's money box, or the coins in the wishing well. */
export type Purse = number | 'town' | 'well';
/** On foot, blown along by the wind, or in a hurry because a letter said so. */
export type How = 'gust' | 'dash';
export type Event =
  | { t: 'start' }
  | { t: 'turn'; p: number; round: number }
  | { t: 'roll'; p: number; d: [number, number] }
  | { t: 'move'; p: number; from: number; steps: number; how?: How }
  | { t: 'pay'; from: Purse; to: Purse; n: number; why: 'gate' | 'rent' | 'price' | 'toll' | 'well' | 'letter' | 'sell' | 'out' | 'build' | 'swap' | 'fresh'; i?: number }
  | { t: 'offer'; p: number; i: number }
  | { t: 'auction'; i: number }
  | { t: 'bid'; p: number; n: number }
  | { t: 'sold'; p: number; i: number; n: number }
  | { t: 'unsold'; i: number }
  | { t: 'back'; p: number; i: number }
  | { t: 'letter'; p: number; id: number }
  | { t: 'rest'; p: number }
  | { t: 'debt'; p: number; owes: number }
  | { t: 'out'; p: number }
  | { t: 'built'; p: number; i: number; level: number; down?: boolean }
  | { t: 'ticket'; p: number; n: 1 | -1; i?: number }
  | { t: 'trade'; p: number; to: number }
  | { t: 'swap'; p: number; to: number; give: number[]; want: number[] }
  | { t: 'refuse'; p: number; to: number }
  | { t: 'fresh'; p: number }
  | { t: 'last' }
  | { t: 'over'; rank: number[] };

export type Intent =
  | { t: 'start'; len: Length }
  | { t: 'roll' }
  | { t: 'buy' }
  | { t: 'pass' }
  | { t: 'bid'; n: number }
  | { t: 'fold' }
  | { t: 'sell'; i: number }
  | { t: 'build'; i: number }
  | { t: 'offer'; to: number; give: Bundle; want: Bundle }
  | { t: 'home' }
  | { t: 'yes' }
  | { t: 'no' }
  | { t: 'again' };

const nothing = (): Did => ({ steps: 0, took: 0, paid: 0, built: 0, letters: 0, swaps: 0, won: 0, wished: 0 });
const beginner = () => ({ money: START_MONEY, at: 0, out: false, tickets: 0, did: nothing() });

export const newGame = (): Game => ({
  players: [], turn: 0, round: 0, rounds: 0, well: 0,
  lots: Object.fromEntries(SHOPS.map(({ i }) => [i, { owner: null, level: 0 }])),
  letters: [], phase: { k: 'lobby' }, dice: [1, 1], offers: 0,
});

/** Brings a game saved by an older version up to date. */
export function upgrade(g: Game): Game {
  // A game from before the town grew cannot carry on in the new one. Its players can start again.
  if (g.phase.k !== 'lobby' && SHOPS.some(({ i }) => !g.lots[i])) return { ...newGame(), players: g.players.map((p) => ({ ...p, ...beginner() })) };
  g.offers ??= 0;
  g.players = g.players.map((p) => ({ ...p, tickets: p.tickets ?? 0, did: { ...nothing(), ...p.did } }));
  g.letters = g.letters.filter((i) => LETTERS[i]);
  return g;
}

export const freePieces = (g: Game) => PIECES.filter((p) => !g.players.some((q) => q.piece === p.id)).map((p) => p.id);
export function addPlayer(g: Game, name: string, piece?: PieceId): Player | null {
  const free = freePieces(g);
  if (g.phase.k !== 'lobby' || g.players.length >= MAX_PLAYERS || !free.length) return null;
  const p: Player = { id: g.players.length ? Math.max(...g.players.map((q) => q.id)) + 1 : 0, name, piece: piece && free.includes(piece) ? piece : free[0], ...beginner() };
  g.players.push(p);
  return p;
}
export const player = (g: Game, id: number) => g.players.find((p) => p.id === id)!;
export const current = (g: Game) => g.players[g.turn];
export const owned = (g: Game, id: number) => SHOPS.map((x) => x.i).filter((i) => g.lots[i].owner === id);
export const ownsDistrict = (g: Game, id: number, i: number) => districtOf(SPACES[i].district!).every((j) => g.lots[j].owner === id);
/** A whole district in one hand doubles the rent of its plain shops. */
export function rentOf(g: Game, i: number) {
  const l = g.lots[i];
  if (l.owner === null) return 0;
  return SPACES[i].rent[l.level] * (l.level === 0 && ownsDistrict(g, l.owner, i) ? 2 : 1);
}
/** Half of what it cost. An improved place comes down one step at a time, and is only sold when it is plain again. */
export const sellPrice = (g: Game, i: number) => Math.ceil((g.lots[i].level ? SPACES[i].build : SPACES[i].price) / 2);
/** Places this player could improve, if they had the money. */
export const improvable = (g: Game, id: number) => owned(g, id).filter((i) => g.lots[i].level < TOP_LEVEL && ownsDistrict(g, id, i));
export const canBuild = (g: Game, id: number) => improvable(g, id).filter((i) => player(g, id).money >= SPACES[i].build);
/** A place can change hands while nothing in its district has been improved. */
export const canSwap = (g: Game, i: number) => g.lots[i]?.owner !== null && districtOf(SPACES[i].district!).every((j) => g.lots[j].level === 0);
/** What a player may sell to pay a debt. Improvements in a district come down before any of it is sold. */
export const sellable = (g: Game, id: number) => owned(g, id).filter((i) => g.lots[i].level > 0 || canSwap(g, i));
/** Whether taking these places on would finish one of this player's districts. */
export const finishes = (g: Game, id: number, i: number) => g.lots[i].owner !== id && districtOf(SPACES[i].district!).every((j) => j === i || g.lots[j].owner === id);
export const worth = (g: Game, id: number) => player(g, id).money + owned(g, id).reduce((a, i) => a + SPACES[i].price + g.lots[i].level * SPACES[i].build, 0);

export interface World {
  now: number;
  /** A die: 1 to 6. */
  die: () => number;
}

function pay(g: Game, out: Event[], from: Purse, to: Purse, n: number, why: Extract<Event, { t: 'pay' }>['why'], i?: number) {
  if (n <= 0) return;
  if (typeof from === 'number') player(g, from).money -= n;
  if (from === 'well') g.well -= n;
  if (typeof to === 'number') player(g, to).money += n;
  if (to === 'well') g.well += n;
  if (why === 'rent') {
    if (typeof from === 'number') player(g, from).did.paid += n;
    if (typeof to === 'number') player(g, to).did.took += n;
  } else if (why === 'well' && typeof to === 'number') player(g, to).did.wished += n;
  out.push({ t: 'pay', from, to, n, why, ...(i === undefined ? {} : { i }) });
}

/** Charges a player. Returns false when they can't pay and must sell something first. */
function charge(g: Game, out: Event[], who: number, to: Purse, n: number, why: 'rent' | 'toll' | 'letter', i?: number) {
  if (player(g, who).money >= n) {
    pay(g, out, who, to, n, why, i);
    return true;
  }
  if (!owned(g, who).length) {
    goBroke(g, out, who, to);
    return true;
  }
  g.phase = { k: 'debt', who, owes: n, to };
  out.push({ t: 'debt', p: who, owes: n });
  return false;
}

function goBroke(g: Game, out: Event[], who: number, to: Purse) {
  const p = player(g, who);
  pay(g, out, who, to, p.money, 'out');
  for (const i of owned(g, who)) {
    g.lots[i] = { owner: null, level: 0 };
    out.push({ t: 'back', p: who, i });
  }
  out.push({ t: 'fresh', p: who });
  pay(g, out, 'town', who, FRESH_START, 'fresh');
}

function finish(g: Game, out: Event[]) {
  const rank = [...g.players].sort((a, b) => Number(a.out) - Number(b.out) || worth(g, b.id) - worth(g, a.id) || a.id - b.id).map((p) => p.id);
  g.phase = { k: 'over', rank };
  out.push({ t: 'over', rank });
}

function nextTurn(g: Game, out: Event[]) {
  if (g.players.filter((p) => !p.out).length <= 1) return finish(g, out);
  const before = g.round;
  do {
    g.turn++;
    if (g.turn >= g.players.length) {
      g.turn = 0;
      g.round++;
      if (g.round > g.rounds) return finish(g, out);
    }
  } while (current(g).out);
  g.phase = { k: 'roll' };
  g.offers = 0;
  if (g.round === g.rounds && before < g.round) out.push({ t: 'last' });
  out.push({ t: 'turn', p: current(g).id, round: g.round });
}

function step(g: Game, out: Event[], w: World, steps: number, how?: How): void {
  const p = current(g), from = p.at;
  p.did.steps += steps;
  p.at = (from + steps) % SPACES.length;
  out.push({ t: 'move', p: p.id, from, steps, ...(how ? { how } : {}) });
  if (from + steps >= SPACES.length) pay(g, out, 'town', p.id, GATE_PAY, 'gate');
  const s = SPACES[p.at], lot = g.lots[p.at];
  let settled = true;
  if (s.kind === 'shop') {
    if (lot.owner === null) {
      if (p.money >= s.price) {
        g.phase = { k: 'buy', i: p.at };
        out.push({ t: 'offer', p: p.id, i: p.at });
      } else openAuction(g, out, w, p.at);
      return;
    }
    if (lot.owner !== p.id && p.tickets) {
      p.tickets--;
      out.push({ t: 'ticket', p: p.id, n: -1, i: p.at });
    } else if (lot.owner !== p.id) settled = charge(g, out, p.id, lot.owner, rentOf(g, p.at), 'rent', p.at);
  } else if (s.kind === 'toll') settled = charge(g, out, p.id, 'well', TOLL, 'toll');
  else if (s.kind === 'well') pay(g, out, 'well', p.id, g.well, 'well');
  else if (s.kind === 'wind') return step(g, out, w, w.die(), 'gust');
  else if (s.kind === 'post') {
    if (!g.letters.length) {
      g.letters = LETTERS.map((_, i) => i);
      for (let i = g.letters.length - 1; i > 0; i--) {
        const j = ((w.die() - 1) * 6 + w.die() - 1) % (i + 1);
        [g.letters[i], g.letters[j]] = [g.letters[j], g.letters[i]];
      }
    }
    const id = g.letters.pop()!, l = LETTERS[id], n = l.n ?? (l.per ?? 0) * owned(g, p.id).length;
    out.push({ t: 'letter', p: p.id, id });
    p.did.letters++;
    if (l.go) return step(g, out, w, (spaceOf(l.go) - p.at + SPACES.length) % SPACES.length, 'dash');
    if (l.each) for (const q of g.players) {
      // Nobody has to sell anything for a birthday present.
      if (q.id === p.id || q.out) continue;
      const [a, b] = l.each > 0 ? [q, p] : [p, q];
      pay(g, out, a.id, b.id, Math.min(a.money, Math.abs(l.each)), 'letter');
    }
    if (l.ticket) {
      p.tickets++;
      out.push({ t: 'ticket', p: p.id, n: 1 });
    }
    if (n > 0) pay(g, out, 'town', p.id, n, 'letter');
    else if (n < 0) settled = charge(g, out, p.id, 'well', -n, 'letter');
    if (l.again) {
      g.phase = { k: 'roll' };
      return void out.push({ t: 'turn', p: p.id, round: g.round });
    }
  } else out.push({ t: 'rest', p: p.id });
  if (settled) nextTurn(g, out);
}

function openAuction(g: Game, out: Event[], w: World, i: number) {
  g.phase = { k: 'auction', i, bid: 0, by: null, folded: g.players.filter((p) => p.out || p.money < 1).map((p) => p.id), ends: w.now + AUCTION_MS };
  out.push({ t: 'auction', i });
  // Nobody has a penny: nothing to wait for.
  if (g.phase.folded.length === g.players.length) closeAuction(g, out);
}
function closeAuction(g: Game, out: Event[]) {
  const a = g.phase as Extract<Phase, { k: 'auction' }>;
  if (a.by !== null) {
    pay(g, out, a.by, 'town', a.bid, 'price', a.i);
    g.lots[a.i] = { owner: a.by, level: 0 };
    player(g, a.by).did.won++;
    out.push({ t: 'sold', p: a.by, i: a.i, n: a.bid });
  } else out.push({ t: 'unsold', i: a.i });
  nextTurn(g, out);
}

/** Called now and then by the server. Ends an auction, or an unanswered offer, whose time is up. */
export function tick(g: Game, w: World): Event[] {
  const out: Event[] = [];
  if (g.phase.k === 'auction' && w.now >= g.phase.ends) closeAuction(g, out);
  if (g.phase.k === 'trade' && w.now >= g.phase.ends) refuse(g, out);
  return out;
}

function refuse(g: Game, out: Event[]) {
  const t = g.phase as Extract<Phase, { k: 'trade' }>;
  g.phase = { k: 'roll' };
  out.push({ t: 'refuse', p: t.to, to: t.from });
}
/** Whether a player really has what is on their side of a swap. */
function has(g: Game, id: number, b: Bundle) {
  return Number.isInteger(b.money) && b.money >= 0 && b.money <= player(g, id).money && new Set(b.shops).size === b.shops.length && b.shops.every((i) => g.lots[i]?.owner === id && canSwap(g, i));
}

/** Does what player `who` asks, or returns null if it isn't allowed now. */
export function act(g: Game, who: number, m: Intent, w: World): Event[] | null {
  const out: Event[] = [], ph = g.phase, me = g.players.find((p) => p.id === who);
  if (!me) return null;
  const mine = ph.k !== 'lobby' && ph.k !== 'over' && current(g).id === who;
  switch (m.t) {
    case 'start':
      if (ph.k !== 'lobby' || g.players.length < 2) return null;
      g.round = 1;
      g.rounds = Math.max(5, Math.round(Math.min(60, Math.max(12, 125 / g.players.length)) * LENGTHS[m.len]));
      g.turn = 0;
      g.phase = { k: 'roll' };
      out.push({ t: 'start' }, { t: 'turn', p: current(g).id, round: 1 });
      return out;
    case 'roll': {
      if (!mine || ph.k !== 'roll') return null;
      const d: [number, number] = [w.die(), w.die()];
      g.dice = d;
      out.push({ t: 'roll', p: who, d });
      step(g, out, w, d[0] + d[1]);
      return out;
    }
    case 'buy': {
      if (!mine || ph.k !== 'buy' || me.money < SPACES[ph.i].price) return null;
      pay(g, out, who, 'town', SPACES[ph.i].price, 'price', ph.i);
      g.lots[ph.i] = { owner: who, level: 0 };
      out.push({ t: 'sold', p: who, i: ph.i, n: SPACES[ph.i].price });
      nextTurn(g, out);
      return out;
    }
    case 'pass':
      if (!mine || ph.k !== 'buy') return null;
      openAuction(g, out, w, ph.i);
      return out;
    case 'bid':
      if (ph.k !== 'auction' || ph.folded.includes(who) || ph.by === who || w.now >= ph.ends) return null;
      if (!Number.isInteger(m.n) || m.n <= ph.bid || m.n > me.money) return null;
      ph.bid = m.n;
      ph.by = who;
      ph.ends = Math.max(ph.ends, w.now + 6000);
      out.push({ t: 'bid', p: who, n: m.n });
      // Whoever can't go higher is out of the running.
      for (const p of g.players) if (p.id !== who && p.money <= m.n && !ph.folded.includes(p.id)) ph.folded.push(p.id);
      if (ph.folded.length >= g.players.length - 1) closeAuction(g, out);
      return out;
    case 'fold':
      if (ph.k !== 'auction' || ph.folded.includes(who) || ph.by === who) return null;
      ph.folded.push(who);
      if (ph.folded.length >= g.players.length - (ph.by === null ? 0 : 1)) closeAuction(g, out);
      return out;
    case 'sell': {
      if (ph.k !== 'debt' || ph.who !== who || !sellable(g, who).includes(m.i)) return null;
      const lot = g.lots[m.i];
      pay(g, out, 'town', who, sellPrice(g, m.i), 'sell', m.i);
      if (lot.level) out.push({ t: 'built', p: who, i: m.i, level: --lot.level, down: true });
      else {
        g.lots[m.i] = { owner: null, level: 0 };
        out.push({ t: 'back', p: who, i: m.i });
      }
      if (me.money >= ph.owes) {
        pay(g, out, who, ph.to, ph.owes, 'rent');
        nextTurn(g, out);
      } else if (!owned(g, who).length) {
        goBroke(g, out, who, ph.to);
        nextTurn(g, out);
      }
      return out;
    }
    case 'build': {
      if (!mine || ph.k !== 'roll' || !canBuild(g, who).includes(m.i)) return null;
      pay(g, out, who, 'town', SPACES[m.i].build, 'build', m.i);
      out.push({ t: 'built', p: who, i: m.i, level: ++g.lots[m.i].level });
      me.did.built++;
      return out;
    }
    case 'offer': {
      const to = g.players.find((p) => p.id === m.to);
      if (!mine || ph.k !== 'roll' || !to || to.out || to.id === who || g.offers >= OFFERS) return null;
      if (!m.give.shops.length && !m.want.shops.length) return null;
      if (!has(g, who, m.give) || !has(g, to.id, m.want)) return null;
      g.offers++;
      g.phase = { k: 'trade', from: who, to: to.id, give: m.give, want: m.want, ends: w.now + TRADE_MS };
      out.push({ t: 'trade', p: who, to: to.id });
      return out;
    }
    case 'yes': {
      if (ph.k !== 'trade' || ph.to !== who || !has(g, ph.from, ph.give) || !has(g, ph.to, ph.want)) return null;
      g.phase = { k: 'roll' };
      out.push({ t: 'swap', p: ph.from, to: ph.to, give: ph.give.shops, want: ph.want.shops });
      for (const i of ph.give.shops) g.lots[i].owner = ph.to;
      for (const i of ph.want.shops) g.lots[i].owner = ph.from;
      pay(g, out, ph.from, ph.to, ph.give.money, 'swap');
      pay(g, out, ph.to, ph.from, ph.want.money, 'swap');
      me.did.swaps++;
      player(g, ph.from).did.swaps++;
      return out;
    }
    case 'no':
      // Whoever was asked may say no, and whoever asked may think again.
      if (ph.k !== 'trade' || (ph.to !== who && ph.from !== who)) return null;
      refuse(g, out);
      return out;
    case 'home':
      // Bedtime: what they had goes back to the town, and the others carry on.
      if (me.out || (ph.k !== 'roll' && !(ph.k === 'debt' && ph.who === who))) return null;
      pay(g, out, who, 'town', me.money, 'out');
      for (const i of owned(g, who)) {
        g.lots[i] = { owner: null, level: 0 };
        out.push({ t: 'back', p: who, i });
      }
      me.out = true;
      out.push({ t: 'out', p: who });
      if (mine || g.players.filter((p) => !p.out).length <= 1) nextTurn(g, out);
      return out;
    case 'again':
      if (ph.k !== 'over') return null;
      Object.assign(g, { ...newGame(), players: g.players.map((p) => ({ ...p, ...beginner() })) });
      return [{ t: 'start' }].slice(1) as Event[];
  }
}

const BREATH = 350, LOOK = 1500;
/** How long each hop of a walk takes, in ms. Everybody counts along, and the last few come slower and slower. Errands and gusts of wind are quicker. */
export const paces = (steps: number, how?: How) => Array.from({ length: steps }, (_, k) => { const left = steps - 1 - k; return how === 'dash' ? 150 : how === 'gust' ? 480 : left === 0 ? 1050 : left === 1 ? 850 : left === 2 ? 700 : 580; });
/** The parts of a move shown in `ms`: a breath before it starts, each hop, and what is left for looking at where you have landed. */
/** How much of a counted hop is spent in the air, in ms. The rest is standing still, wondering. */
export const inAir = (left: number) => (left ? 430 : 640);
export function walk(e: { steps: number; how?: How }, ms: number) {
  const p = paces(e.steps, e.how), k = ms / (BREATH + p.reduce((a, b) => a + b, 0) + LOOK), hops = p.map((x) => x * k);
  return { breath: BREATH * k, hops, done: BREATH * k + hops.reduce((a, b) => a + b, 0) };
}
/** How long each happening takes on the board, in ms: time to see it, then time for a child to read it. Phones wait this long before they ask for anything. */
export function beat(e: Event): number {
  switch (e.t) {
    case 'roll': return 3000;
    case 'move': return BREATH + paces(e.steps, e.how).reduce((a, b) => a + b, 0) + LOOK;
    case 'pay': return e.why === 'gate' ? 1700 : 2400;
    case 'sold': return 2400;
    case 'letter': return 5200;
    case 'turn': return 900;
    case 'out': return 2600;
    case 'auction': return 1600;
    case 'debt': return 1800;
    case 'rest': return 1900;
    case 'unsold': return 1900;
    case 'back': return 1000;
    case 'built': return e.down ? 1500 : 2400;
    case 'ticket': return 2800;
    case 'trade': return 900;
    case 'swap': return 3200;
    case 'refuse': return 2200;
    case 'fresh': return 3000;
    case 'last': return 3400;
    default: return 0;
  }
}
export const beats = (list: Event[]) => list.reduce((a, e) => a + beat(e), 0);

/** Everybody goes home with a prize, whoever won. */
const PRIZES: { id: keyof Did; name: string; why: string }[] = [
  { id: 'took', name: 'Best host', why: 'Everybody came to visit.' },
  { id: 'built', name: 'Best builder', why: 'Still has sawdust in their hair.' },
  { id: 'swaps', name: 'Super swapper', why: 'Could swap a sock for a castle.' },
  { id: 'wished', name: 'Luckiest wisher', why: 'Plink!' },
  { id: 'won', name: 'Boldest bidder', why: 'Never could resist a bell.' },
  { id: 'letters', name: 'Best pen friend', why: 'The postman knows their name.' },
  { id: 'paid', name: 'Kindest visitor', why: 'Paid their way all over town.' },
  { id: 'steps', name: 'Busiest feet', why: 'Has worn out both shoes.' },
];
export function prizes(g: Game) {
  const out = new Map<number, { name: string; why: string }>(), left = new Set(PRIZES);
  const top = Object.fromEntries(PRIZES.map((z) => [z.id, Math.max(1, ...g.players.map((p) => p.did[z.id]))]));
  // The clearest claims are settled first, so most prizes go to whoever really earned them.
  const claims = g.players.flatMap((p) => PRIZES.map((z, i) => ({ p: p.id, z, i, s: p.did[z.id] / top[z.id] }))).filter((c) => c.s > 0).sort((a, b) => b.s - a.s || a.i - b.i || a.p - b.p);
  for (const c of claims) if (!out.has(c.p) && left.delete(c.z)) out.set(c.p, { name: c.z.name, why: c.z.why });
  for (const p of g.players) if (!out.has(p.id)) out.set(p.id, { name: 'Good sport', why: 'The town is better with them in it.' });
  return out;
}
