import type { Event, Game, Intent, Length } from './game.ts';
import { PIECES, SPACES, type PieceId } from './town.ts';
import type { Bundle } from './game.ts';

/** What a phone or tablet may say. Everything else is thrown away. */
export type Hello =
  | { t: 'board'; room?: string }
  /** `me` is the tablet's own secret number: it finds its towns again by it. */
  | { t: 'open'; me?: string }
  | { t: 'rooms'; me?: string }
  | { t: 'join'; room: string; token?: string }
  | { t: 'seat'; name: string; piece?: PieceId }
  | { t: 'piece'; id: PieceId }
  | { t: 'leave' }
  | { t: 'ping' };
export type FromClient = Hello | Intent;

export interface RoomInfo {
  code: string;
  names: string[];
  playing: boolean;
}
export type FromServer =
  | { t: 'state'; code: string; game: Game; online: number[]; events: Event[]; you: number | null; now: number }
  | { t: 'seat'; code: string; token: string }
  | { t: 'rooms'; rooms: RoomInfo[] }
  | { t: 'gone' }
  | { t: 'no'; why: string }
  | { t: 'hi'; v: string }
  | { t: 'pong' };

const LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ';
export const CODE = new RegExp(`^[${LETTERS}]{4}$`);
export const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;
export const makeCode = (pick: (n: number) => number) => Array.from({ length: 4 }, () => LETTERS[pick(LETTERS.length)]).join('');

/** Tidies a typed name: no control or direction-changing characters, no runs of spaces, 14 letters at most. */
export function cleanName(s: string) {
  const t = s.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}]/gu, '').replace(/\s+/g, ' ').trim();
  let out = '', n = 0;
  for (const { segment } of new Intl.Segmenter().segment(t)) {
    if (n++ >= 14 || out.length + segment.length > 40) break;
    out += segment;
  }
  return out.trim();
}

const piece = (v: unknown): v is PieceId => typeof v === 'string' && PIECES.some((p) => p.id === v);
const shop = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && SPACES[v]?.kind === 'shop';
/** One side of a swap, copied field by field so nothing else comes along with it. */
function bundle(v: unknown): Bundle | null {
  if (typeof v !== 'object' || v === null) return null;
  const { shops, money } = v as Record<string, unknown>;
  return Array.isArray(shops) && shops.length <= 16 && shops.every(shop) && typeof money === 'number' && Number.isInteger(money) && money >= 0 && money < 1e6 ? { shops: [...shops], money } : null;
}
/** Turns raw text from a socket into a message, or null. Never throws. */
export function parse(raw: string): FromClient | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  const room = typeof m.room === 'string' && CODE.test(m.room) ? m.room : undefined;
  switch (m.t) {
    case 'board': return m.room !== undefined && !room ? null : { t: 'board', room };
    case 'join': return room ? { t: 'join', room, token: typeof m.token === 'string' && TOKEN.test(m.token) ? m.token : undefined } : null;
    case 'seat': {
      const name = typeof m.name === 'string' && m.name.length <= 200 ? cleanName(m.name) : '';
      return name ? { t: 'seat', name, piece: piece(m.piece) ? m.piece : undefined } : null;
    }
    case 'build': return shop(m.i) ? { t: 'build', i: m.i } : null;
    case 'offer': {
      const give = bundle(m.give), want = bundle(m.want);
      return give && want && typeof m.to === 'number' && Number.isInteger(m.to) ? { t: 'offer', to: m.to, give, want } : null;
    }
    case 'piece': return piece(m.id) ? { t: 'piece', id: m.id } : null;
    case 'start': return m.len === 'short' || m.len === 'normal' || m.len === 'long' ? { t: 'start', len: m.len satisfies Length } : null;
    case 'bid': return typeof m.n === 'number' && Number.isInteger(m.n) && m.n > 0 && m.n < 1e6 ? { t: 'bid', n: m.n } : null;
    case 'sell': return shop(m.i) ? { t: 'sell', i: m.i } : null;
    case 'open': case 'rooms': return { t: m.t, me: typeof m.me === 'string' && TOKEN.test(m.me) ? m.me : undefined };
    case 'leave': case 'ping': case 'roll': case 'buy': case 'pass': case 'fold': case 'home': case 'yes': case 'no': case 'again':
      return { t: m.t };
    default: return null;
  }
}
