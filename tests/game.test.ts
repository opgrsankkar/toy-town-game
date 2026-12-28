import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRESH_START, GATE_PAY, OFFERS, START_MONEY, TRADE_MS, act, addPlayer, current, newGame, owned, prizes, player, rentOf, sellable, tick, upgrade, worth, type Bundle, type Event, type Game, type World } from '../src/shared/game.ts';
import { DISTRICTS, PIECES, SHOPS, SPACES, districtOf, type DistrictId } from '../src/shared/town.ts';
import { LETTERS, spaceOf } from '../src/shared/letters.ts';
import { Rng } from '../src/shared/rng.ts';
import { playOut } from './bots.ts';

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
  assert.equal(SPACES.length, 30);
  assert.equal(new Set(SPACES.map((s) => s.id)).size, 30);
  assert.equal(SHOPS.length, 22);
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
  player(g, 0).at = SPACES.length - 2;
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
  const g = start(), inn = SPACES[at('inn')].rent[3];
  g.lots[at('inn')] = { owner: 1, level: 3 };
  g.lots[at('apples')].owner = 0;
  g.lots[at('toys')].owner = 0;
  player(g, 0).money = inn - 4;
  landOn(g, 'inn');
  assert.equal(g.phase.k, 'debt');
  assert.equal(act(g, 1, { t: 'sell', i: at('apples') }, world()), null);
  assert.equal(act(g, 0, { t: 'sell', i: at('inn') }, world()), null);
  act(g, 0, { t: 'sell', i: at('apples') }, world());
  assert.equal(player(g, 0).money, 5 - 4);
  assert.equal(player(g, 1).money, START_MONEY + inn);
  assert.equal(current(g).id, 1);
});
test('an improved place comes down a step at a time before it is sold', () => {
  const g = start(), i = at('jam');
  for (const j of districtOf('crumb')) g.lots[j].owner = 0;
  g.lots[i].level = 1;
  player(g, 0).money = 0;
  g.phase = { k: 'debt', who: 0, owes: 100, to: 1 };
  assert.equal(act(g, 0, { t: 'sell', i: at('buns') }, world()), null, 'not while next door is improved');
  act(g, 0, { t: 'sell', i }, world());
  assert.deepEqual(g.lots[i], { owner: 0, level: 0 });
  act(g, 0, { t: 'sell', i }, world());
  assert.equal(g.lots[i].owner, null);
});
test('whoever loses everything gets a fresh start, and nobody is knocked out', () => {
  const g = start();
  g.lots[at('inn')] = { owner: 1, level: 3 };
  player(g, 0).money = 5;
  const ev = landOn(g, 'inn');
  assert.ok(ev.some((e) => e.t === 'fresh'));
  assert.equal(player(g, 0).money, FRESH_START);
  assert.equal(player(g, 1).money, START_MONEY + 5);
  assert.deepEqual(g.phase, { k: 'roll' });
  assert.equal(current(g).id, 1);
});
test('a player can go home early, and the last one left wins', () => {
  const g = start(3), i = at('fish');
  g.lots[i].owner = 1;
  assert.ok(act(g, 1, { t: 'home' }, world()));
  assert.deepEqual(g.lots[i], { owner: null, level: 0 });
  assert.equal(current(g).id, 0, 'it is still the same turn');
  act(g, 0, { t: 'roll' }, world(2, 1));
  assert.equal(current(g).id, 2, 'the one who left is passed over');
  assert.equal(act(g, 1, { t: 'home' }, world()), null);
  act(g, 2, { t: 'home' }, world());
  assert.deepEqual(g.phase, { k: 'over', rank: [0, 1, 2] });
});
test('only a whole district can be improved, on your own turn, three times', () => {
  const g = start(), i = at('jam'), s = SPACES[i];
  g.lots[i].owner = 0;
  assert.equal(act(g, 0, { t: 'build', i }, world()), null);
  g.lots[at('buns')].owner = 0;
  assert.equal(act(g, 1, { t: 'build', i }, world()), null);
  for (const n of [1, 2, 3]) {
    assert.ok(act(g, 0, { t: 'build', i }, world()));
    assert.equal(g.lots[i].level, n);
    assert.equal(rentOf(g, i), s.rent[n]);
  }
  assert.equal(act(g, 0, { t: 'build', i }, world()), null);
  assert.equal(player(g, 0).money, START_MONEY - 3 * s.build);
  player(g, 0).money = s.build - 1;
  assert.equal(act(g, 0, { t: 'build', i: at('buns') }, world()), null, 'not without the money');
  assert.equal(current(g).id, 0, 'and there is still a roll to come');
});
test('improving always earns more than a plain place in a whole district', () => {
  for (const { s } of SHOPS) assert.ok(s.rent[1] > s.rent[0] * 2, s.id);
});

const B = (money = 0, ...ids: string[]): Bundle => ({ money, shops: ids.map(at) });
test('a swap changes hands only when the other player says yes', () => {
  const g = start(3);
  g.lots[at('hats')].owner = 0;
  g.lots[at('fish')].owner = 1;
  const m = { t: 'offer', to: 1, give: B(5, 'hats'), want: B(0, 'fish') } as const;
  assert.equal(act(g, 1, { ...m, to: 0 }, world()), null, 'only on your own turn');
  assert.ok(act(g, 0, m, world()));
  assert.equal(g.lots[at('fish')].owner, 1);
  assert.equal(act(g, 0, { t: 'yes' }, world()), null);
  assert.equal(act(g, 2, { t: 'yes' }, world()), null);
  assert.equal(act(g, 0, { t: 'roll' }, world(1, 1)), null, 'the dice wait for the answer');
  act(g, 1, { t: 'yes' }, world());
  assert.equal(g.lots[at('hats')].owner, 1);
  assert.equal(g.lots[at('fish')].owner, 0);
  assert.equal(player(g, 0).money, START_MONEY - 5);
  assert.equal(player(g, 1).money, START_MONEY + 5);
  assert.deepEqual(g.phase, { k: 'roll' });
  assert.equal(current(g).id, 0);
});
test('a swap can be refused, called back or left unanswered', () => {
  for (const how of ['refused', 'called back', 'unanswered']) {
    const g = start(3);
    g.lots[at('hats')].owner = 0;
    act(g, 0, { t: 'offer', to: 1, give: B(0, 'hats'), want: B(5) }, world());
    assert.equal(act(g, 2, { t: 'no' }, world()), null);
    if (how === 'unanswered') {
      assert.deepEqual(tick(g, { now: 2000, die: () => 1 }), []);
      assert.ok(tick(g, { now: 1000 + TRADE_MS, die: () => 1 }).length);
    } else assert.ok(act(g, how === 'refused' ? 1 : 0, { t: 'no' }, world()));
    assert.deepEqual(g.phase, { k: 'roll' }, how);
    assert.equal(g.lots[at('hats')].owner, 0);
  }
});
test('nobody can swap what they do not have', () => {
  const g = start(3), ask = (give: Bundle, want: Bundle, to = 1) => act(g, 0, { t: 'offer', to, give, want }, world());
  g.lots[at('hats')].owner = 0;
  g.lots[at('fish')].owner = 1;
  for (const j of districtOf('crumb')) g.lots[j].owner = 1;
  g.lots[at('jam')].level = 1;
  assert.equal(ask(B(START_MONEY + 1, 'hats'), B()), null);
  assert.equal(ask(B(-1, 'hats'), B()), null);
  assert.equal(ask(B(0.5, 'hats'), B()), null);
  assert.equal(ask(B(0, 'fish'), B()), null);
  assert.equal(ask(B(0, 'hats', 'hats'), B()), null);
  assert.equal(ask(B(0, 'hats'), B(0, 'inn')), null, 'nobody owns that yet');
  assert.equal(ask(B(0, 'hats'), B(0, 'buns')), null, 'its district has been improved');
  assert.equal(ask(B(0, 'hats'), B(START_MONEY + 1)), null);
  assert.equal(ask(B(3), B(4)), null, 'money for money is not a swap');
  assert.equal(ask(B(0, 'hats'), B(), 0), null);
  assert.equal(ask(B(0, 'hats'), B(), 7), null);
  assert.deepEqual(g.phase, { k: 'roll' });
  for (let i = 0; i < OFFERS; i++) { assert.ok(ask(B(0, 'hats'), B(1))); act(g, 1, { t: 'no' }, world()); }
  assert.equal(ask(B(0, 'hats'), B(1)), null, 'no pestering');
});

/** Sends player 0 a particular letter. */
const post = (g: Game, ok: (l: (typeof LETTERS)[number]) => unknown, ...dice: number[]) => {
  g.letters = [LETTERS.findIndex(ok)];
  return landOn(g, 'post1', ...dice);
};
test('every letter does exactly one thing, to a place that exists', () => {
  for (const l of LETTERS) {
    assert.equal([l.n, l.each, l.per, l.go, l.ticket, l.again].filter((x) => x !== undefined).length, 1, l.text);
    if (l.go) assert.ok(SPACES[spaceOf(l.go)] && SPACES[spaceOf(l.go)].kind !== 'post', l.go);
  }
});
test('a birthday takes a penny from everyone who has one', () => {
  const g = start(4);
  player(g, 2).money = 0;
  post(g, (l) => l.each === 1);
  assert.deepEqual(g.players.map((p) => p.money), [START_MONEY + 2, START_MONEY - 1, 0, START_MONEY - 1]);
});
test('a letter can send you somewhere, and you pay what it costs there', () => {
  const g = start();
  g.lots[at('hats')].owner = 1;
  post(g, (l) => l.go === 'hats');
  assert.equal(player(g, 0).at, at('hats'));
  assert.equal(player(g, 0).money, START_MONEY - 2);
  assert.equal(current(g).id, 1);
});
test('being sent back round passes the gate', () => {
  const g = start();
  g.letters = [LETTERS.findIndex((l) => l.go === 'hats')];
  landOn(g, 'post3');
  assert.equal(player(g, 0).at, at('hats'));
  assert.equal(player(g, 0).money, START_MONEY + GATE_PAY);
});
test('a free visit is used up once', () => {
  const g = start();
  g.lots[at('fish')].owner = 1;
  post(g, (l) => l.ticket);
  assert.equal(player(g, 0).tickets, 1);
  g.turn = 0;
  landOn(g, 'fish');
  assert.equal(player(g, 0).money, START_MONEY);
  assert.equal(player(g, 0).tickets, 0);
  g.turn = 0;
  landOn(g, 'fish');
  assert.equal(player(g, 0).money, START_MONEY - 3);
});
test('roll again means the same player rolls again', () => {
  const g = start();
  post(g, (l) => l.again);
  assert.deepEqual(g.phase, { k: 'roll' });
  assert.equal(current(g).id, 0);
  assert.equal(g.round, 1);
});
test('a letter that costs a penny a place counts the places', () => {
  const g = start();
  for (const i of districtOf('pond')) g.lots[i].owner = 0;
  post(g, (l) => l.per === -1);
  assert.equal(player(g, 0).money, START_MONEY - 3);
  assert.equal(g.well, 3);
});
test('the last time round is announced once', () => {
  const g = start();
  g.round = g.rounds - 1;
  g.turn = 1;
  const at2 = (i: number) => { current(g).at = at('rest') - 2; return act(g, i, { t: 'roll' }, world(1, 1))!; };
  assert.equal(at2(1).filter((e) => e.t === 'last').length, 1);
  assert.equal(at2(0).filter((e) => e.t === 'last').length, 0);
  assert.ok(at2(1).some((e) => e.t === 'over'));
});
test('everybody gets a different prize', () => {
  const g = start(8);
  g.players.forEach((p, i) => { p.did.steps = 40 + i; p.did.letters = i % 3; p.did.paid = 9 - i; });
  const z = prizes(g);
  assert.equal(z.size, 8);
  const names = [...z.values()].map((x) => x.name).filter((x) => x !== 'Good sport');
  assert.equal(new Set(names).size, names.length);
  assert.equal(z.get(7)!.name, 'Busiest feet');
});
test('a game from the smaller town starts again with everybody still in their seats', () => {
  const g = start(3);
  act(g, 0, { t: 'roll' }, world(1, 2));
  const names = g.players.map((p) => [p.id, p.name, p.piece]);
  delete g.lots[at('tuba')];
  const h = upgrade(g);
  assert.equal(h.phase.k, 'lobby');
  assert.deepEqual(h.players.map((p) => [p.id, p.name, p.piece]), names);
  assert.ok(h.players.every((p) => p.money === START_MONEY && p.at === 0));
  assert.ok(act(h, h.players[0].id, { t: 'start', len: 'normal' }, world()));
  assert.ok(SHOPS.every(({ i }) => h.lots[i]));
});
test('a game saved by the first version still opens', () => {
  const g = start() as Game & Record<string, unknown>;
  delete (g as Partial<Game>).offers;
  for (const p of g.players) { delete (p as Partial<typeof p>).did; delete (p as Partial<typeof p>).tickets; }
  g.letters = [3, 99];
  const up = upgrade(g);
  assert.equal(up.players[0].tickets, 0);
  assert.equal(up.players[0].did.steps, 0);
  assert.deepEqual(up.letters, [3]);
  assert.ok(act(up, 0, { t: 'roll' }, world(1, 2)));
});

test('a hundred games between sensible players finish, use every rule and always add up', () => {
  const seen = new Set<string>();
  for (let seed = 1; seed <= 100; seed++) {
    const r = new Rng(seed), n = 2 + (seed % 7), g = newGame();
    for (let i = 0; i < n; i++) addPlayer(g, 'P' + i);
    const w = { now: 0, die: () => r.int(1, 6) };
    act(g, 0, { t: 'start', len: 'normal' }, w);
    let town = 0;
    playOut(g, r, w, (ev) => {
      for (const e of ev) {
        seen.add(e.t);
        if (e.t === 'pay') { assert.ok(e.n > 0); if (e.from === 'town') town -= e.n; if (e.to === 'town') town += e.n; }
      }
      assert.equal(g.players.reduce((a, p) => a + p.money, 0) + g.well + town, n * START_MONEY);
      for (const p of g.players) assert.ok(p.money >= 0 && Number.isInteger(p.money));
      for (const { i } of SHOPS) assert.ok(g.lots[i].level === 0 || districtOf(SPACES[i].district!).every((j) => g.lots[j].owner === g.lots[i].owner), 'improved only in whole districts');
    });
    assert.equal(g.round, g.rounds + 1);
  }
  for (const t of ['built', 'swap', 'refuse', 'letter', 'ticket', 'fresh', 'last', 'debt', 'back', 'over'] as const) assert.ok(seen.has(t), t);
});

/** Plays whole games with careless robots and checks that no money appears from nowhere. */
test('three hundred careless games all finish and always add up', () => {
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
      else if (ph.k === 'debt') count(act(g, ph.who, { t: 'sell', i: r.pick(sellable(g, ph.who)) }, w)!);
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
