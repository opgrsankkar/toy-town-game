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
