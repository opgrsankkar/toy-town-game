import { randomBytes, randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, addPlayer, beats, current, freePieces, newGame, sellable, tick, upgrade, type Event, type Game, type Intent, type World } from '../shared/game.ts';
import { CODE, makeCode, type FromServer, type Hello, type RoomInfo } from '../shared/wire.ts';

export interface Peer {
  send: (m: FromServer) => void;
  room: Room | null;
  /** A player's number, or null for a tablet (or a phone that hasn't sat down yet). */
  seat: number | null;
  token: string | null;
  /** The address it came from. */
  who: string;
}
interface Saved {
  v: 1;
  code: string;
  game: Game;
  tokens: Record<string, number>;
  touched: number;
  by?: string;
  tablet?: string;
}
export const MAX_ROOMS = 60;
/** Phones on mobile data can share an address with strangers, so an address is only ever used for limits.
    One address can't use up the whole server, or go through the codes until one opens. */
export const MAX_EACH = 8;
const WRONG_CODES = 20;
export const MAX_PEERS = 24;
const IDLE_MS = 6 * 3600e3;
/** How long a phone may be missing before its turn is taken for it. */
const AWAY_MS = 30e3;

export class Room {
  code: string;
  game: Game = newGame();
  tokens = new Map<string, number>();
  peers = new Set<Peer>();
  touched = Date.now();
  /** When the board will have finished showing the last thing that happened. */
  shown = 0;
  gone = new Map<number, number>();
  dirty = false;
  /** The address that opened it. */
  by: string;
  /** The tablet that opened it. */
  tablet: string;
  constructor(code: string, by = '', tablet = '') {
    this.code = code;
    this.by = by;
    this.tablet = tablet;
  }
  online() {
    return [...new Set([...this.peers].map((p) => p.seat).filter((s): s is number => s !== null))];
  }
  tell(p: Peer, events: Event[] = []) {
    p.send({ t: 'state', code: this.code, game: { ...this.game, letters: [] }, online: this.online(), events, you: p.seat, now: Date.now() });
  }
  all(events: Event[] = []) {
    for (const p of this.peers) this.tell(p, events);
  }
}

export class Town {
  rooms = new Map<string, Room>();
  private dir: string | null;
  private die: () => number;
  private wrong = new Map<string, number>();
  private minute = Date.now();
  constructor(dir: string | null, die: () => number = () => randomInt(1, 7)) {
    this.dir = dir;
    this.die = die;
    if (dir) this.load(dir);
  }
  private world(): World {
    return { now: Date.now(), die: this.die };
  }

  private load(dir: string) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) {
      if (!CODE.test(f.replace(/\.json$/, '')) || !f.endsWith('.json')) continue;
      try {
        const s = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Saved;
        if (s.v !== 1 || Date.now() - s.touched > IDLE_MS) {
          rmSync(join(dir, f));
          continue;
        }
        const r = new Room(s.code, s.by, s.tablet);
        r.game = upgrade(s.game);
        r.tokens = new Map(Object.entries(s.tokens));
        r.touched = s.touched;
        // An auction that was running when the server stopped gets its time back.
        if (r.game.phase.k === 'auction') r.game.phase.ends = Math.max(r.game.phase.ends, Date.now() + 15000);
        for (const p of r.game.players) r.gone.set(p.id, Date.now());
        this.rooms.set(r.code, r);
      } catch (e) {
        console.error(`could not read a saved game (${f}): ${(e as Error).name}`);
      }
    }
  }
  /** Writes changed rooms. Each file is swapped in whole, so a crash can't leave half a game. */
  save() {
    if (!this.dir) return;
    for (const r of this.rooms.values()) {
      if (!r.dirty) continue;
      const s: Saved = { v: 1, code: r.code, game: r.game, tokens: Object.fromEntries(r.tokens), touched: r.touched, by: r.by, tablet: r.tablet };
      const f = join(this.dir, `${r.code}.json`);
      try {
        writeFileSync(f + '.tmp', JSON.stringify(s), { mode: 0o600 });
        renameSync(f + '.tmp', f);
        r.dirty = false;
      } catch (e) {
        console.error(`could not save a game: ${(e as Error).message}`);
      }
    }
  }
  private drop(r: Room) {
    this.rooms.delete(r.code);
    for (const p of r.peers) {
      p.room = null;
      p.send({ t: 'gone' });
    }
    if (this.dir) rmSync(join(this.dir, `${r.code}.json`), { force: true });
  }

  /** Every second or so: ends auctions, moves on past missing players, clears old rooms, saves. */
  beat() {
    const now = Date.now();
    if (now - this.minute > 60e3) {
      this.minute = now;
      this.wrong.clear();
    }
    for (const r of this.rooms.values()) {
      if (now - r.touched > (r.game.phase.k === 'lobby' && !r.peers.size ? 600e3 : IDLE_MS)) {
        this.drop(r);
        continue;
      }
      let ev = tick(r.game, this.world());
      const ph = r.game.phase;
      if (!ev.length && r.peers.size && ph.k !== 'lobby' && ph.k !== 'over') {
        const id = ph.k === 'debt' ? ph.who : current(r.game).id, since = r.gone.get(id);
        if (since !== undefined && now - since > AWAY_MS && now > r.shown + 4000) {
          const m: Intent | null = ph.k === 'roll' ? { t: 'roll' } : ph.k === 'buy' ? { t: 'pass' } : ph.k === 'debt' ? { t: 'sell', i: sellable(r.game, id)[0] } : null;
          if (m) ev = act(r.game, id, m, this.world()) ?? [];
        }
      }
      if (ev.length) this.changed(r, ev);
    }
    this.save();
  }
  private changed(r: Room, ev: Event[]) {
    r.touched = Date.now();
    r.dirty = true;
    r.shown = Math.min(Math.max(r.shown, r.touched) + beats(ev), r.touched + 40e3);
    // The bidding clock starts when the board has finished showing how we got here.
    if (r.game.phase.k === 'auction' && ev.some((e) => e.t === 'auction')) r.game.phase.ends += beats(ev);
    r.all(ev);
  }

  /** Only the towns this tablet opened: codes and names are nobody else's business. */
  list(me: string | undefined): RoomInfo[] {
    if (!me) return [];
    return [...this.rooms.values()].filter((r) => r.tablet === me && (r.game.players.length || r.peers.size)).sort((a, b) => b.touched - a.touched).slice(0, 8).map((r) => ({ code: r.code, names: r.game.players.map((p) => p.name), playing: r.game.phase.k !== 'lobby' }));
  }
  /** Looks up a code. Null when this address has tried too many wrong ones, and has been told to wait. */
  private find(p: Peer, code: string) {
    const n = this.wrong.get(p.who) ?? 0;
    if (n >= WRONG_CODES) {
      p.send({ t: 'no', why: 'Too many wrong codes. Wait a minute.' });
      return null;
    }
    const r = this.rooms.get(code);
    if (!r) this.wrong.set(p.who, n + 1);
    return r;
  }
  private enter(p: Peer, r: Room) {
    if (p.room === r) return true;
    if (r.peers.size >= MAX_PEERS) {
      p.send({ t: 'no', why: 'That town is full.' });
      return false;
    }
    this.leave(p);
    p.room = r;
    r.peers.add(p);
    return true;
  }
  leave(p: Peer) {
    const r = p.room;
    if (!r) return;
    r.peers.delete(p);
    p.room = null;
    if (p.seat !== null && !r.online().includes(p.seat)) {
      r.gone.set(p.seat, Date.now());
      r.all();
    }
    p.seat = null;
  }

  hear(p: Peer, m: Hello | Intent) {
    switch (m.t) {
      case 'ping': return p.send({ t: 'pong' });
      case 'rooms': return p.send({ t: 'rooms', rooms: this.list(m.me) });
      case 'open': {
        const all = [...this.rooms.values()], mine = all.filter((r) => r.by === p.who), crowd = mine.length >= MAX_EACH ? mine : all.length >= MAX_ROOMS ? all : null;
        if (crowd) {
          // Make space by clearing a town nobody is looking at: an unstarted or finished one first, then this tablet's own. Never somebody else's paused game.
          const idle = crowd.filter((r) => !r.peers.size).sort((a, b) => a.touched - b.touched);
          const old = idle.find((r) => r.game.phase.k === 'lobby' || r.game.phase.k === 'over') ?? idle.find((r) => m.me && r.tablet === m.me);
          if (!old) return p.send({ t: 'no', why: 'There are too many games running. Finish one first.' });
          this.drop(old);
        }
        let code = '';
        do code = makeCode((n) => randomInt(n));
        while (this.rooms.has(code));
        const r = new Room(code, p.who, m.me);
        r.dirty = true;
        this.rooms.set(code, r);
        if (this.enter(p, r)) r.tell(p);
        return;
      }
      case 'board': {
        const r = m.room ? this.find(p, m.room) : undefined;
        if (r === null) return;
        if (!r) return p.send({ t: 'gone' });
        p.seat = null;
        if (this.enter(p, r)) r.tell(p);
        return;
      }
      case 'join': {
        const r = this.find(p, m.room);
        if (r === null) return;
        if (!r) return p.send({ t: 'gone' });
        if (!this.enter(p, r)) return;
        const seat = m.token ? r.tokens.get(m.token) : undefined;
        p.token = m.token ?? null;
        p.seat = null;
        if (seat !== undefined && r.game.players.some((q) => q.id === seat)) {
          p.seat = seat;
          r.gone.delete(seat);
          r.all();
        } else r.tell(p);
        return;
      }
    }
    const r = p.room;
    if (!r) return;
    switch (m.t) {
      case 'seat': {
        if (p.seat !== null) return;
        const q = addPlayer(r.game, m.name, m.piece);
        if (!q) return p.send({ t: 'no', why: r.game.phase.k === 'lobby' ? 'That town is full.' : 'This game has already started. You can join the next one.' });
        const token = randomBytes(24).toString('base64url');
        r.tokens.set(token, q.id);
        p.token = token;
        p.seat = q.id;
        p.send({ t: 'seat', code: r.code, token });
        return this.changed(r, []);
      }
      case 'piece': {
        const q = r.game.players.find((x) => x.id === p.seat);
        if (!q || r.game.phase.k !== 'lobby' || !freePieces(r.game).includes(m.id)) return;
        q.piece = m.id;
        return this.changed(r, []);
      }
      case 'leave': {
        if (p.seat === null || r.game.phase.k !== 'lobby') return;
        r.game.players = r.game.players.filter((x) => x.id !== p.seat);
        for (const [t, id] of r.tokens) if (id === p.seat) r.tokens.delete(t);
        p.seat = null;
        return this.changed(r, []);
      }
      case 'start': case 'again': {
        // The tablet may press these too.
        const ev = act(r.game, p.seat ?? r.game.players[0]?.id ?? -1, m, this.world());
        if (ev) this.changed(r, ev);
        return;
      }
      default: {
        if (p.seat === null) return;
        const ev = act(r.game, p.seat, m, this.world());
        if (ev) this.changed(r, ev);
      }
    }
  }
}
