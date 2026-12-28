import { PIECES, SHOPS, SPACES, districtOf, type PieceId } from './town.ts';

/**
 * The rules. `act` takes a game and what a player wants to do, checks it, changes the game
 * and returns what happened. Nothing here knows about sockets, screens or clocks: the time
 * and the dice are passed in, so tests can replay anything.
 */
export const START_MONEY = 40;
export const GATE_PAY = 6;
export const TOLL = 3;
export const MAX_PLAYERS = 8;
export const AUCTION_MS = 9000;
export const LENGTHS = { short: 0.55, normal: 1, long: 1.65 } as const;
export type Length = keyof typeof LENGTHS;

export interface Player {
  id: number;
  name: string;
  piece: PieceId;
  money: number;
  at: number;
  out: boolean;
}
export type Phase =
  | { k: 'lobby' }
  | { k: 'roll' }
  | { k: 'buy'; i: number }
  | { k: 'auction'; i: number; bid: number; by: number | null; folded: number[]; ends: number }
  | { k: 'debt'; who: number; owes: number; to: Purse }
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
}
/** A player's number, the town's money box, or the coins in the wishing well. */
export type Purse = number | 'town' | 'well';
export type Event =
  | { t: 'start' }
  | { t: 'turn'; p: number; round: number }
  | { t: 'roll'; p: number; d: [number, number] }
  | { t: 'move'; p: number; from: number; steps: number; gust?: boolean }
  | { t: 'pay'; from: Purse; to: Purse; n: number; why: 'gate' | 'rent' | 'price' | 'toll' | 'well' | 'letter' | 'sell' | 'out'; i?: number }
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
  | { t: 'over'; rank: number[] };

export type Intent =
  | { t: 'start'; len: Length }
  | { t: 'roll' }
  | { t: 'buy' }
  | { t: 'pass' }
  | { t: 'bid'; n: number }
  | { t: 'fold' }
  | { t: 'sell'; i: number }
  | { t: 'again' };

/** Post for the first version. `n` is pennies to the player; negative goes in the well. */
export const LETTERS: { text: string; n: number }[] = [
  { text: 'Your pumpkin won a ribbon at the fair.', n: 4 },
  { text: 'You mended the baker’s wheelbarrow.', n: 2 },
  { text: 'A goat ate your best scarf.', n: -2 },
  { text: 'You found a penny behind the sofa. Then another.', n: 2 },
  { text: 'The brass band needs a new trombone.', n: -3 },
  { text: 'Great-aunt Hem sends her love, and a little extra.', n: 5 },
  { text: 'Your umbrella blew over the hill.', n: -2 },
  { text: 'You guessed how many beans were in the jar.', n: 3 },
  { text: 'The ducks have sent you a bill.', n: -1 },
  { text: 'Somebody bought your painting of a turnip.', n: 3 },
];

export const newGame = (): Game => ({
  players: [], turn: 0, round: 0, rounds: 0, well: 0,
  lots: Object.fromEntries(SHOPS.map(({ i }) => [i, { owner: null, level: 0 }])),
  letters: [], phase: { k: 'lobby' }, dice: [1, 1],
});

export const freePieces = (g: Game) => PIECES.filter((p) => !g.players.some((q) => q.piece === p.id)).map((p) => p.id);
export function addPlayer(g: Game, name: string, piece?: PieceId): Player | null {
  const free = freePieces(g);
  if (g.phase.k !== 'lobby' || g.players.length >= MAX_PLAYERS || !free.length) return null;
  const p: Player = { id: g.players.length ? Math.max(...g.players.map((q) => q.id)) + 1 : 0, name, piece: piece && free.includes(piece) ? piece : free[0], money: START_MONEY, at: 0, out: false };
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
export const sellPrice = (g: Game, i: number) => Math.ceil((SPACES[i].price + g.lots[i].level * SPACES[i].build) / 2);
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
  p.out = true;
  out.push({ t: 'out', p: who });
}

function finish(g: Game, out: Event[]) {
  const rank = [...g.players].sort((a, b) => Number(a.out) - Number(b.out) || worth(g, b.id) - worth(g, a.id) || a.id - b.id).map((p) => p.id);
  g.phase = { k: 'over', rank };
  out.push({ t: 'over', rank });
}

function nextTurn(g: Game, out: Event[]) {
  if (g.players.filter((p) => !p.out).length <= 1) return finish(g, out);
  do {
    g.turn++;
    if (g.turn >= g.players.length) {
      g.turn = 0;
      g.round++;
      if (g.round > g.rounds) return finish(g, out);
    }
  } while (current(g).out);
  g.phase = { k: 'roll' };
  out.push({ t: 'turn', p: current(g).id, round: g.round });
}

function step(g: Game, out: Event[], w: World, steps: number, gust = false): void {
  const p = current(g), from = p.at;
  p.at = (from + steps) % SPACES.length;
  out.push({ t: 'move', p: p.id, from, steps, ...(gust ? { gust } : {}) });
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
    if (lot.owner !== p.id) settled = charge(g, out, p.id, lot.owner, rentOf(g, p.at), 'rent', p.at);
  } else if (s.kind === 'toll') settled = charge(g, out, p.id, 'well', TOLL, 'toll');
  else if (s.kind === 'well') pay(g, out, 'well', p.id, g.well, 'well');
  else if (s.kind === 'wind') return step(g, out, w, w.die(), true);
  else if (s.kind === 'post') {
    if (!g.letters.length) {
      g.letters = LETTERS.map((_, i) => i);
      for (let i = g.letters.length - 1; i > 0; i--) {
        const j = ((w.die() - 1) * 6 + w.die() - 1) % (i + 1);
        [g.letters[i], g.letters[j]] = [g.letters[j], g.letters[i]];
      }
    }
    const id = g.letters.pop()!, n = LETTERS[id].n;
    out.push({ t: 'letter', p: p.id, id });
    if (n > 0) pay(g, out, 'town', p.id, n, 'letter');
    else settled = charge(g, out, p.id, 'well', -n, 'letter');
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
    out.push({ t: 'sold', p: a.by, i: a.i, n: a.bid });
  } else out.push({ t: 'unsold', i: a.i });
  nextTurn(g, out);
}

/** Called now and then by the server. Ends an auction whose time is up. */
export function tick(g: Game, w: World): Event[] {
  const out: Event[] = [];
  if (g.phase.k === 'auction' && w.now >= g.phase.ends) closeAuction(g, out);
  return out;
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
      g.rounds = Math.max(5, Math.round(Math.min(45, Math.max(12, 135 / g.players.length)) * LENGTHS[m.len]));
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
      if (ph.k !== 'debt' || ph.who !== who || g.lots[m.i]?.owner !== who) return null;
      pay(g, out, 'town', who, sellPrice(g, m.i), 'sell', m.i);
      g.lots[m.i] = { owner: null, level: 0 };
      out.push({ t: 'back', p: who, i: m.i });
      if (me.money >= ph.owes) {
        pay(g, out, who, ph.to, ph.owes, 'rent');
        nextTurn(g, out);
      } else if (!owned(g, who).length) {
        goBroke(g, out, who, ph.to);
        nextTurn(g, out);
      }
      return out;
    }
    case 'again':
      if (ph.k !== 'over') return null;
      Object.assign(g, { ...newGame(), players: g.players.map((p) => ({ ...p, money: START_MONEY, at: 0, out: false })) });
      return [{ t: 'start' }].slice(1) as Event[];
  }
}

/** How long each happening takes on the board, in ms. Phones wait this long before they ask for anything. */
export function beat(e: Event): number {
  switch (e.t) {
    case 'roll': return 1900;
    case 'move': return 380 + e.steps * 210;
    case 'pay': return e.why === 'gate' ? 650 : 900;
    case 'sold': return 1100;
    case 'letter': return 2600;
    case 'turn': return 350;
    case 'out': return 1600;
    case 'auction': return 700;
    case 'debt': return 600;
    case 'rest': return 700;
    case 'unsold': return 700;
    case 'back': return 500;
    default: return 0;
  }
}
export const beats = (list: Event[]) => list.reduce((a, e) => a + beat(e), 0);
