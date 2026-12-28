import { beat, type Event, type Game } from '../shared/game.ts';
import { SPACES } from '../shared/town.ts';

/**
 * Shows what happened one thing at a time. The server sends the finished result and the list
 * of steps; `view` is the game as far as it has been shown.
 */
export class Replay {
  view: Game | null = null;
  busy = false;
  private list: { e: Event | null; game: Game }[] = [];
  private on: (e: Event, ms: number, view: Game) => void;
  private settle: (g: Game) => void;
  constructor(on: (e: Event, ms: number, view: Game) => void, settle: (g: Game) => void) {
    this.on = on;
    this.settle = settle;
  }
  take(game: Game, events: Event[]) {
    // Nothing to animate from, or nobody was watching: go straight to how things stand.
    if (!this.view || document.visibilityState === 'hidden') return this.jump(game);
    for (const e of events) this.list.push({ e, game });
    this.list.push({ e: null, game });
    if (!this.busy) this.next();
  }
  jump(game: Game) {
    this.list = [];
    this.view = structuredClone(game);
    if (!this.busy) this.settle(game);
  }
  private next(): void {
    const n = this.list.shift();
    if (!n) {
      this.busy = false;
      if (this.view) this.settle(this.view);
      return;
    }
    if (!n.e) {
      this.view = structuredClone(n.game);
      return this.next();
    }
    this.busy = true;
    // One full turn is never hurried. Only a screen that has fallen well behind catches up.
    const late = this.list.reduce((a, x) => a + (x.e ? beat(x.e) : 0), 0), ms = beat(n.e) * (late > 40000 ? 0.5 : 1);
    this.on(n.e, ms, this.view!);
    apply(this.view!, n.e);
    if (ms) setTimeout(() => this.next(), ms);
    else this.next();
  }
}
function apply(v: Game, e: Event) {
  const who = (id: number) => v.players.find((p) => p.id === id);
  if (e.t === 'pay') {
    if (typeof e.from === 'number') { const p = who(e.from); if (p) p.money -= e.n; } else if (e.from === 'well') v.well -= e.n;
    if (typeof e.to === 'number') { const p = who(e.to); if (p) p.money += e.n; } else if (e.to === 'well') v.well += e.n;
  } else if (e.t === 'move') { const p = who(e.p); if (p) p.at = (e.from + e.steps) % SPACES.length; }
  else if (e.t === 'sold') v.lots[e.i] = { owner: e.p, level: 0 };
  else if (e.t === 'back') v.lots[e.i] = { owner: null, level: 0 };
  else if (e.t === 'built') v.lots[e.i].level = e.level;
  else if (e.t === 'swap') { for (const i of e.give) v.lots[i].owner = e.to; for (const i of e.want) v.lots[i].owner = e.p; }
  else if (e.t === 'ticket') { const p = who(e.p); if (p) p.tickets += e.n; }
  else if (e.t === 'turn') { v.turn = v.players.findIndex((p) => p.id === e.p); v.round = e.round; }
  else if (e.t === 'out') { const p = who(e.p); if (p) p.out = true; }
  else if (e.t === 'roll') v.dice = e.d;
  if (e.t !== 'bid') v.phase = { k: 'roll' };
}
