import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';
import { serve } from '../src/server/index.ts';
import type { Game, Intent } from '../src/shared/game.ts';
import { Rng } from '../src/shared/rng.ts';
import type { FromServer } from '../src/shared/wire.ts';
import { think } from './bots.ts';

/** A whole game over real connections: seven phones and a tablet, phones that drop out, and a server that restarts halfway. */
test('seven phones play a whole game, through dropped connections and a restart', { timeout: 60e3 }, async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tt-whole-')), dist = mkdtempSync(join(tmpdir(), 'tt-dist-')), r = new Rng(7), seen = new Set<string>();
  writeFileSync(join(dist, 'index.html'), '');
  let port = 0, code = '', app = serve({ key: null, dataDir, dist, secure: false }), latest: Game | null = null, drops = 0, restarts = 0, refused = 0;
  const listen = async () => { await new Promise<void>((ok) => app.server.listen(port, '127.0.0.1', ok)); port = (app.server.address() as AddressInfo).port; };
  await listen();
  class Seat {
    ws!: WebSocket;
    token?: string;
    id: number | null = null;
    name: string;
    game: Game | null = null;
    busy = false;
    constructor(name: string) { this.name = name; }
    open(tablet = false) {
      this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { 'x-forwarded-for': '10.0.0.' + (this.name.charCodeAt(0) % 200) } });
      this.ws.on('error', () => {});
      this.ws.on('close', () => { if (!done) setTimeout(() => this.open(tablet), 15); });
      this.ws.on('open', () => this.say(tablet ? (code ? { t: 'board', room: code } : { t: 'open' }) : { t: 'join', room: code, token: this.token }));
      this.ws.on('message', (d) => this.hear(JSON.parse(d.toString()) as FromServer, tablet));
    }
    say(m: unknown) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
    hear(m: FromServer, tablet: boolean) {
      if (m.t === 'seat') this.token = m.token;
      if (m.t === 'no') refused++;
      assert.notEqual(m.t, 'gone', 'the town was lost');
      if (m.t !== 'state') return;
      code = m.code;
      this.game = latest = m.game;
      for (const e of m.events) seen.add(e.t);
      assert.deepEqual(m.game.letters, [], 'the post is a secret');
      if (tablet) return;
      if (m.you === null && !this.token) { this.token = '-'; return this.say({ t: 'seat', name: this.name }); }
      if (this.id !== null && m.you !== null) assert.equal(m.you, this.id, 'came back to another seat');
      this.id = m.you ?? this.id;
      this.move();
    }
    move() {
      if (this.busy || this.id === null || !this.game) return;
      this.busy = true;
      setTimeout(() => {
        this.busy = false;
        const m: Intent | null = this.game && this.game.phase.k !== 'over' ? think(this.game, this.id!, r) : null;
        if (!m) return;
        // Now and then a phone loses its connection just as it acts.
        this.say(m);
        if (r.next() < 0.02) { drops++; this.ws.terminate(); } else this.move();
      }, 85);
    }
  }
  let done = false;
  const until = async (ok: () => unknown, ms: number) => { const t = Date.now(); while (!ok()) { if (Date.now() - t > ms) throw new Error('waited too long: ' + JSON.stringify(latest?.phase)); await new Promise((x) => setTimeout(x, 10)); } };
  const tablet = new Seat('tablet'), phones = ['Asha', 'Bo', 'Cy', 'Di', 'Eve', 'Flo', 'Gus'].map((n) => new Seat(n));
  tablet.open(true);
  await until(() => code, 3000);
  for (const p of phones) p.open();
  await until(() => latest!.players.length === 7, 3000);
  tablet.say({ t: 'start', len: 'short' });
  const rounds = await until(() => latest!.phase.k !== 'lobby', 3000).then(() => latest!.rounds);
  await until(() => latest!.round >= Math.ceil(rounds / 2), 40e3);
  const before = latest!.players.map((p) => p.name + p.piece).join();
  restarts++;
  await app.stop();
  app = serve({ key: null, dataDir, dist, secure: false });
  await listen();
  await until(() => latest!.phase.k === 'over', 45e3);
  done = true;
  assert.equal(latest!.players.map((p) => p.name + p.piece).join(), before);
  assert.equal((latest!.phase as { rank: number[] }).rank.length, 7);
  assert.equal(latest!.round, rounds + 1);
  assert.equal(refused, 0);
  for (const t of ['roll', 'sold', 'letter', 'last', 'over']) assert.ok(seen.has(t), t);
  console.log(`${rounds} rounds, ${drops} dropped connections, ${restarts} restart; saw ${[...seen].join(' ')}`);
  await app.stop();
});
