import { store } from './dom.ts';

/** Little wooden, brass and cloth noises, all made on the spot. */
let ctx: AudioContext | null = null, out: GainNode, hiss: AudioBuffer;
let muted = store.get<boolean>('mute') ?? false;
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  store.set('mute', m);
  if (ctx) out.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.02);
}
/** Quiet until somebody asks for sound, without remembering it for next time. Off again, it goes back to what was chosen. */
export function hush(on: boolean) {
  muted = on || (store.get<boolean>('mute') ?? false);
  if (ctx) out.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
}
function wake() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return; }
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.5;
    const soft = ctx.createDynamicsCompressor();
    out.connect(soft).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}
for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, wake, { passive: true });

function ring(f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', drop = 1) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (drop !== 1) o.frequency.exponentialRampToValueAtTime(f * drop, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0004, at + len);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + len + 0.02);
}
function brush(f: number, q: number, at: number, len: number, vol: number, slide = 1) {
  const s = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(), g = ctx!.createGain();
  s.buffer = hiss;
  b.type = 'bandpass';
  b.Q.value = q;
  b.frequency.setValueAtTime(f, at);
  b.frequency.exponentialRampToValueAtTime(f * slide, at + len);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + Math.min(0.012, len / 3));
  g.gain.exponentialRampToValueAtTime(0.0004, at + len);
  s.connect(b).connect(g).connect(out);
  s.start(at, Math.random() * 0.2);
  s.stop(at + len + 0.02);
}
/** Two bits of beech knocking together. */
const knock = (at: number, f: number, vol: number) => {
  ring(f, at, 0.09, vol, 'sine', 0.82);
  ring(f * 2.71, at, 0.045, vol * 0.45);
  brush(f * 3, 1.5, at, 0.025, vol * 0.8);
};
/** A music-box tooth. */
const pluck = (at: number, f: number, vol: number) => {
  ring(f, at, 0.9, vol);
  ring(f * 3.01, at, 0.35, vol * 0.25);
  ring(f * 5.4, at, 0.12, vol * 0.1);
};
const NOTE = (n: number) => 523.25 * 2 ** (n / 12);
const SOUNDS = {
  tap: (t: number) => knock(t, 640, 0.22),
  hop: (t: number, n = 0) => knock(t, 420 + (n % 6) * 34, 0.34),
  land: (t: number) => { knock(t, 300, 0.4); brush(500, 0.7, t, 0.12, 0.1); },
  dice: (t: number) => { let a = t; for (let i = 0; i < 9; i++) { knock(a, 500 + Math.random() * 380, 0.32 * (1 - i / 12)); a += 0.05 + i * 0.013 + Math.random() * 0.03; } },
  penny: (t: number, n = 1) => { for (let i = 0; i < Math.min(n, 6); i++) { const a = t + i * 0.075, f = 980 + Math.random() * 260; ring(f, a, 0.07, 0.2, 'triangle', 0.93); ring(f * 1.51, a, 0.05, 0.1); } },
  build: (t: number) => { brush(260, 0.8, t, 0.2, 0.3, 2.4); knock(t + 0.17, 250, 0.5); [0, 7, 12].forEach((n, i) => pluck(t + 0.24 + i * 0.07, NOTE(n), 0.12)); },
  turn: (t: number) => { pluck(t, NOTE(7), 0.16); pluck(t + 0.12, NOTE(12), 0.16); },
  bell: (t: number) => { for (const a of [0, 0.17, 0.34]) { ring(1320, t + a, 0.7, 0.14); ring(1320 * 2.4, t + a, 0.4, 0.06); ring(1320 * 3.9, t + a, 0.2, 0.03); } },
  bid: (t: number) => { knock(t, 520, 0.3); pluck(t + 0.02, NOTE(4), 0.12); },
  paper: (t: number) => { brush(3200, 0.8, t, 0.16, 0.14, 0.6); brush(4200, 1, t + 0.13, 0.12, 0.1, 1.3); },
  whoosh: (t: number) => brush(300, 0.9, t, 0.55, 0.34, 4),
  sad: (t: number) => { pluck(t, NOTE(3), 0.14); pluck(t + 0.17, NOTE(-1), 0.14); },
  no: (t: number) => { knock(t, 190, 0.35); knock(t + 0.09, 170, 0.3); },
  win: (t: number) => [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => pluck(t + i * 0.12, NOTE(n), 0.17)),
};
export type Sound = keyof typeof SOUNDS;
export function sound(s: Sound, n?: number, delay = 0) {
  if (!ctx || muted || ctx.state !== 'running') return;
  SOUNDS[s](ctx.currentTime + 0.005 + delay, n);
}
export function buzz(ms: number | number[]) {
  if (!muted) try { navigator.vibrate?.(ms); } catch { /* not allowed here */ }
}
