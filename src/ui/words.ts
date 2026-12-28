import type { Game } from '../shared/game.ts';
import type { Letter } from '../shared/letters.ts';
import { SPACES } from '../shared/town.ts';
import { spaceOf } from '../shared/letters.ts';

/** Words and pictures that the tablet and the phones share. */
export const STAGES = ['Plain', 'Flowers and a chimney', 'An upstairs', 'Bunting'];
export const shopPic = (i: number, level = 0) => `shop-${SPACES[i].id}${level ? '-' + level : ''}`;
export const picOf = (g: Game, i: number) => shopPic(i, g.lots[i].level);
/** What a letter does, in a picture and a few letters. */
export function gist(l: Letter): { pic: string; sum: string } {
  const plus = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
  if (l.n) return { pic: 'penny-any', sum: plus(l.n) };
  if (l.each) return { pic: 'penny-any', sum: `${plus(l.each)} each` };
  if (l.per) return { pic: 'penny-any', sum: `${plus(l.per)} a place` };
  if (l.ticket) return { pic: 'ticket', sum: '' };
  if (l.again) return { pic: 'die-5', sum: '' };
  const s = SPACES[spaceOf(l.go!)];
  return { pic: s.kind === 'shop' ? 'shop-' + s.id : 'spot-' + s.kind, sum: '' };
}
export const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** The ribbon's own red, when it is nobody's colour. */
export const RED = '#a63a1c';
/** The same colour, dark enough to read cream on it, or it on cream. */
export function readable(hex: string, want = 7): string {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), n = parseInt(hex.slice(1), 16);
  let c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const cream = 0.929;
  while ((cream + 0.05) / (0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]) + 0.05) < want) c = c.map((v) => v * 0.96);
  return '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
