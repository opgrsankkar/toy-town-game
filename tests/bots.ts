import { act, canBuild, canSwap, current, finishes, owned, player, sellable, tick, type Bundle, type Event, type Game, type Intent, type World } from '../src/shared/game.ts';
import { Rng } from '../src/shared/rng.ts';
import { SHOPS, SPACES } from '../src/shared/town.ts';

/** A player who buys what they can, wants whole districts, swaps for them and improves them. Used to try out whole games. */
const value = (g: Game, id: number, i: number) => SPACES[i].price * (finishes(g, id, i) ? 2.2 : 1);
export function offer(g: Game, id: number, mean = 1): Extract<Intent, { t: 'offer' }> | null {
  const me = player(g, id);
  for (const { i } of SHOPS) {
    const o = g.lots[i].owner;
    if (o === null || o === id || !finishes(g, id, i) || !canSwap(g, i)) continue;
    // Something they could use, or else a good price.
    const mine = owned(g, id).filter((j) => canSwap(g, j) && SPACES[j].district !== SPACES[i].district).sort((a, b) => Number(finishes(g, o, b)) - Number(finishes(g, o, a)) || Math.abs(SPACES[a].price - SPACES[i].price) - Math.abs(SPACES[b].price - SPACES[i].price));
    const j = mine[0], cash = Math.max(0, Math.ceil(SPACES[i].price * 1.3 * mean - (j === undefined ? 0 : value(g, o, j))));
    if (cash <= me.money - 4) return { t: 'offer', to: o, give: { shops: j === undefined ? [] : [j], money: cash }, want: { shops: [i], money: 0 } };
  }
  return null;
}
const sum = (g: Game, id: number, b: Bundle) => b.money + b.shops.reduce((a, i) => a + value(g, id, i), 0);
/** What this player does next, or null to wait. */
export function think(g: Game, id: number, r: Rng): Intent | null {
  const ph = g.phase, me = player(g, id), mine = ph.k !== 'lobby' && ph.k !== 'over' && current(g).id === id;
  if (!me || me.out) return null;
  if (ph.k === 'roll' && mine) {
    const b = canBuild(g, id).filter((i) => me.money - SPACES[i].build >= 6).sort((a, c) => g.lots[a].level - g.lots[c].level)[0];
    if (b !== undefined) return { t: 'build', i: b };
    if (g.offers < 1 && r.next() < 0.5) { const o = offer(g, id, r.next() < 0.3 ? 0.5 : 1); if (o) return o; }
    return { t: 'roll' };
  }
  if (ph.k === 'buy' && mine) return { t: me.money - SPACES[ph.i].price >= 3 || finishes(g, id, ph.i) ? 'buy' : 'pass' };
  if (ph.k === 'trade' && ph.to === id) return { t: sum(g, id, ph.give) >= sum(g, id, ph.want) * 1.05 ? 'yes' : 'no' };
  if (ph.k === 'debt' && ph.who === id) return { t: 'sell', i: sellable(g, id).sort((a, b) => SPACES[a].price - SPACES[b].price)[0] };
  if (ph.k === 'auction' && !ph.folded.includes(id) && ph.by !== id) {
    const most = Math.min(me.money - 2, Math.round(value(g, id, ph.i) * (0.7 + ((id * 7 + ph.i * 3 + g.round) % 5) * 0.12)));
    return ph.bid + 1 <= most ? { t: 'bid', n: Math.min(most, ph.bid + r.int(1, 2)) } : { t: 'fold' };
  }
  return null;
}
/** Plays a started game to the end. `seen` gets every batch of events. */
export function playOut(g: Game, r: Rng, w: World & { now: number }, seen: (ev: Event[], before: Game['phase']['k'], who: number) => void) {
  for (let steps = 0; g.phase.k !== 'over'; steps++) {
    if (steps > 20000) throw new Error('game never ended');
    let did = false;
    for (const p of g.players) {
      const m = think(g, p.id, r);
      if (!m) continue;
      const k = g.phase.k, ev = act(g, p.id, m, w);
      if (!ev) throw new Error(`refused ${JSON.stringify(m)} in ${JSON.stringify(g.phase)}`);
      did = true;
      seen(ev, k, p.id);
      break;
    }
    w.now += 700;
    const ev = tick(g, w);
    if (ev.length) seen(ev, 'auction', -1);
    if (!did && !ev.length) w.now += 3000;
  }
}
