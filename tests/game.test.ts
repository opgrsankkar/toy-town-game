import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GATE_PAY, START_MONEY, act, addPlayer, current, newGame, owned, player, rentOf, tick, worth, type Event, type Game, type World } from '../src/shared/game.ts';
import { DISTRICTS, PIECES, SHOPS, SPACES, districtOf, type DistrictId } from '../src/shared/town.ts';
import { Rng } from '../src/shared/rng.ts';

const world = (...dice: number[]): World => ({ now: 1000, die: () => dice.shift() ?? 1 });
const start = (n = 2) => {
  const g = newGame();
  for (let i = 0; i < n; i++) addPlayer(g, 'P' + i);
  act(g, 0, { t: 'start', len: 'normal' }, world());
  return g;
};
const at = (id: string) => SPACES.findIndex((s) => s.id === id);
/** Puts the player whose turn it is so that a 1 and a 1 lands them on a space. */
const landOn = (g: Game, id: string, ...more: number[]) => {
  current(g).at = (at(id) - 2 + SPACES.length) % SPACES.length;
  return act(g, current(g).id, { t: 'roll' }, world(1, 1, ...more))!;
};

test('the town is well formed', () => {
  assert.equal(SPACES.length, 24);
  assert.equal(new Set(SPACES.map((s) => s.id)).size, 24);
  assert.equal(SHOPS.length, 16);
  for (const d of Object.keys(DISTRICTS) as DistrictId[]) assert.ok(districtOf(d).length >= 2);
  for (const { s } of SHOPS) {
    assert.equal(s.rent.length, 4);
    for (let i = 1; i < 4; i++) assert.ok(s.rent[i] > s.rent[i - 1]);
  }
});
test('every player gets a different piece, even when two ask for the same one', () => {
  const g = newGame();
  for (let i = 0; i < 8; i++) assert.ok(addPlayer(g, 'P', 'owl'));
  assert.equal(new Set(g.players.map((p) => p.piece)).size, PIECES.length);
  assert.equal(addPlayer(g, 'ninth'), null);
});
test('a game needs two players, and nobody joins once it has started', () => {
  const g = newGame();
  addPlayer(g, 'A');
  assert.equal(act(g, 0, { t: 'start', len: 'normal' }, world()), null);
  addPlayer(g, 'B');
  assert.ok(act(g, 0, { t: 'start', len: 'normal' }, world()));
  assert.equal(addPlayer(g, 'C'), null);
});
test('only the player whose turn it is can roll, and only once', () => {
  const g = start();
  assert.equal(act(g, 1, { t: 'roll' }, world(1, 1)), null);
  assert.ok(act(g, 0, { t: 'roll' }, world(1, 1)));
  assert.equal(act(g, 0, { t: 'roll' }, world(1, 1)), null);
});
test('buying moves the money and the shop, then the turn', () => {
  const g = start(), s = SPACES[at('buns')];
  landOn(g, 'buns');
  assert.deepEqual(g.phase, { k: 'buy', i: at('buns') });
  assert.equal(act(g, 1, { t: 'buy' }, world()), null);
  act(g, 0, { t: 'buy' }, world());
  assert.equal(player(g, 0).money, START_MONEY + GATE_PAY - s.price);
  assert.deepEqual(owned(g, 0), [at('buns')]);
  assert.equal(current(g).id, 1);
});
test('passing the gate pays once', () => {
  const g = start();
  player(g, 0).at = 22;
  const ev = act(g, 0, { t: 'roll' }, world(2, 1))!;
  assert.equal(ev.filter((e) => e.t === 'pay' && e.why === 'gate').length, 1);
});
test('rent goes to the owner, and doubles for a whole district', () => {
  const g = start(), i = at('hats');
  g.lots[i].owner = 1;
  assert.equal(rentOf(g, i), 2);
  for (const j of districtOf('stitch')) g.lots[j].owner = 1;
  assert.equal(rentOf(g, i), 4);
  landOn(g, 'hats');
  assert.equal(player(g, 0).money, START_MONEY - 4);
  assert.equal(player(g, 1).money, START_MONEY + 4);
  assert.equal(current(g).id, 1);
});
test('landing on your own shop costs nothing', () => {
  const g = start();
  g.lots[at('hats')].owner = 0;
  landOn(g, 'hats');
  assert.equal(player(g, 0).money, START_MONEY);
});
test('declining opens an auction that anyone can win', () => {
  const g = start(3), i = at('fish');
  landOn(g, 'fish');
  act(g, 0, { t: 'pass' }, world());
  assert.equal(g.phase.k, 'auction');
  assert.ok(act(g, 2, { t: 'bid', n: 3 }, world()));
  assert.equal(act(g, 1, { t: 'bid', n: 3 }, world()), null, 'must beat the bid');
  assert.equal(act(g, 2, { t: 'bid', n: 4 }, world()), null, 'no bidding against yourself');
  assert.equal(act(g, 1, { t: 'bid', n: START_MONEY + 1 }, world()), null, 'no bidding more than you have');
  assert.equal(act(g, 1, { t: 'bid', n: 4.5 }, world()), null);
  assert.ok(act(g, 0, { t: 'bid', n: 5 }, world()), 'the one who declined may still bid');
  act(g, 1, { t: 'fold' }, world());
  act(g, 2, { t: 'fold' }, world());
  assert.equal(g.lots[i].owner, 0);
  assert.equal(player(g, 0).money, START_MONEY - 5);
  assert.equal(current(g).id, 1);
});
test('an auction ends by the clock, with or without a bid', () => {
  for (const bid of [true, false]) {
    const g = start();
    landOn(g, 'fish');
    act(g, 0, { t: 'pass' }, world());
    if (bid) act(g, 1, { t: 'bid', n: 1 }, world());
    assert.deepEqual(tick(g, { now: 1500, die: () => 1 }), []);
    const ev = tick(g, { now: 1e6, die: () => 1 });
    assert.ok(ev.some((e) => e.t === (bid ? 'sold' : 'unsold')));
    assert.equal(g.lots[at('fish')].owner, bid ? 1 : null);
    assert.equal(g.phase.k, 'roll');
  }
});
test('a shop you cannot afford goes straight to auction', () => {
  const g = start();
  player(g, 0).money = 3;
  landOn(g, 'inn');
  assert.equal(g.phase.k, 'auction');
});
test('tolls fill the well, and the well pays out', () => {
  const g = start();
  landOn(g, 'toll');
  assert.equal(g.well, 3);
  landOn(g, 'well');
  assert.equal(g.well, 0);
  assert.equal(player(g, 1).money, START_MONEY + 3);
});
test('the wind blows you on to somewhere else', () => {
  const g = start();
  const ev = landOn(g, 'wind', 3);
  assert.equal(ev.filter((e) => e.t === 'move').length, 2);
  assert.equal(player(g, 0).at, at('wind') + 3);
});
test('a debt is paid by selling, and the change is kept', () => {
  const g = start();
  g.lots[at('inn')] = { owner: 1, level: 3 };
  g.lots[at('stars')].owner = 0;
  g.lots[at('toys')].owner = 0;
  player(g, 0).money = 30;
  landOn(g, 'inn');
  assert.equal(g.phase.k, 'debt');
  assert.equal(act(g, 1, { t: 'sell', i: at('stars') }, world()), null);
  assert.equal(act(g, 0, { t: 'sell', i: at('inn') }, world()), null);
  act(g, 0, { t: 'sell', i: at('stars') }, world());
  assert.equal(player(g, 0).money, 30 + 8 - 36);
  assert.equal(player(g, 1).money, START_MONEY + 36);
  assert.equal(player(g, 0).out, false);
});
test('with nothing left to sell you are out, and the last one standing wins', () => {
  const g = start();
  g.lots[at('inn')] = { owner: 1, level: 3 };
  player(g, 0).money = 5;
  const ev = landOn(g, 'inn');
  assert.ok(ev.some((e) => e.t === 'out'));
  assert.equal(player(g, 0).money, 0);
  assert.deepEqual(g.phase, { k: 'over', rank: [1, 0] });
});

/** Plays whole games with careless robots and checks that no money appears from nowhere. */
test('three hundred random games all finish and always add up', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = new Rng(seed), n = 2 + (seed % 7), g = newGame();
    for (let i = 0; i < n; i++) addPlayer(g, 'P' + i);
    let now = 0;
    const w: World = { get now() { return now; }, die: () => r.int(1, 6) } as World;
    act(g, 0, { t: 'start', len: r.pick(['short', 'normal', 'long'] as const) }, w);
    let town = 0;
    const total = () => g.players.reduce((a, p) => a + p.money, 0) + g.well;
    const count = (ev: Event[]) => { for (const e of ev) if (e.t === 'pay') { if (e.from === 'town') town -= e.n; if (e.to === 'town') town += e.n; assert.ok(e.n > 0); } };
    for (let steps = 0; g.phase.k !== 'over'; steps++) {
      assert.ok(steps < 20000, 'game never ended');
      now += 400;
      const ph = g.phase, me = current(g).id;
      if (ph.k === 'roll') count(act(g, me, { t: 'roll' }, w)!);
      else if (ph.k === 'buy') count(act(g, me, { t: r.next() < 0.7 ? 'buy' : 'pass' }, w)!);
      else if (ph.k === 'debt') count(act(g, ph.who, { t: 'sell', i: r.pick(owned(g, ph.who)) }, w)!);
      else if (ph.k === 'auction') {
        const who = r.int(0, n - 1);
        count(act(g, who, r.next() < 0.5 ? { t: 'bid', n: ph.bid + r.int(1, 3) } : { t: 'fold' }, w) ?? []);
        count(tick(g, w));
      }
      assert.equal(total() + town, n * START_MONEY);
      for (const p of g.players) assert.ok(p.money >= 0 && Number.isInteger(p.money));
      for (const { i } of SHOPS) assert.ok(g.lots[i].owner === null || !player(g, g.lots[i].owner!).out);
    }
    const rank = g.phase.rank;
    assert.equal(rank.length, n);
    for (let i = 1; i < n; i++) if (!player(g, rank[i]).out) assert.ok(worth(g, rank[i - 1]) >= worth(g, rank[i]));
  }
});
