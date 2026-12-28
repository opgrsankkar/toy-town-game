import type { FromClient, FromServer } from '../shared/wire.ts';

/** A line to the server that mends itself. `hello` is said every time it opens. */
export class Line {
  up = false;
  private ws: WebSocket | null = null;
  private tries = 0;
  private timer = 0;
  private heard = 0;
  private made = '';
  private hello: () => FromClient | null;
  private hear: (m: FromServer) => void;
  private status: (up: boolean) => void;
  constructor(hello: () => FromClient | null, hear: (m: FromServer) => void, status: (up: boolean) => void) {
    this.hello = hello;
    this.hear = hear;
    this.status = status;
    const now = () => { if (!this.up) { this.tries = 0; this.open(); } else this.say({ t: 'ping' }); };
    addEventListener('online', now);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') now(); });
    // A line can go dead without saying so, as when a phone wakes up on another network.
    setInterval(() => {
      if (!this.up) return;
      if (performance.now() - this.heard > 14000) this.ws?.close();
      else this.say({ t: 'ping' });
      if (performance.now() - this.heard > 20000) this.lost();
    }, 5000);
    this.open();
  }
  private open() {
    clearTimeout(this.timer);
    if (this.ws && this.ws.readyState < 2) return;
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.up = true;
      this.tries = 0;
      this.heard = performance.now();
      const m = this.hello();
      if (m) this.say(m);
      this.status(true);
    };
    ws.onmessage = (e) => {
      this.heard = performance.now();
      const m = JSON.parse(e.data as string) as FromServer;
      // A page left open while the game was updated fetches the new one.
      if (m.t === 'hi') { if (this.made && this.made !== m.v) location.reload(); this.made = m.v; }
      else if (m.t !== 'pong') this.hear(m);
    };
    ws.onclose = () => { if (this.ws === ws) this.lost(); };
  }
  private lost() {
    this.ws = null;
    if (this.up) { this.up = false; this.status(false); }
    this.tries++;
    // If the passphrase has changed, the front door will ask for the new one.
    if (this.tries === 3) fetch('/invite').then((r) => { if (r.status === 401) location.reload(); }).catch(() => {});
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.open(), Math.min(5000, 250 * 1.7 ** this.tries));
  }
  say(m: FromClient) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
  }
}
