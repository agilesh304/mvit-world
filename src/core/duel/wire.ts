import { PENS, type PenId } from '../data/pens';

/**
 * A duel invite on the campus channel (presence/campusNet.ts): structured, addressed to one player, relayed by the hub to them alone. Never any
 * text: who sent it is the hub's word (the sender's card on the roster), the game is one of three, the ids are random letters and digits.
 *
 * - `invite`: play `g` with me in room `room` (the room's code is the duel's shared secret: both build the same match from it), with my pen
 * - `accept`: yes, with the pen I play with (Pen Fight: each side draws the other's pen)
 * - `decline`: no thanks; `busy`: I am in a match, a window or another invite (said for me, without a tap)
 * - `cancel`: never mind (the one who invited)
 */
export type DuelGame = 'pen' | 'league' | 'dodge';
export type DuelKind = 'invite' | 'accept' | 'decline' | 'busy' | 'cancel';
export interface DuelWire {
  k: DuelKind;
  /** this invite's id */
  id: string;
  g: DuelGame;
  /** the private room both meet in */
  room: string;
  /** invite and accept: the pen the sender plays with (Pen Fight) */
  pen?: PenId;
}

export const DUEL_KINDS: readonly DuelKind[] = ['invite', 'accept', 'decline', 'busy', 'cancel'];
/** `dodge` (Last Bench Dodge, Throw vs Dodge) came later: offered only to cards with `dodge: 1`, so an older app is never sent one */
export const DUEL_GAMES: readonly DuelGame[] = ['pen', 'league', 'dodge'];
/** An invite id or a room code: ten lower-case letters and digits */
export const DUEL_TOKEN = /^[a-z0-9]{10}$/;

/** A duel message as it came off the wire, or null: nothing but these five fields ever gets through */
export function readDuel(raw: unknown): DuelWire | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!DUEL_KINDS.includes(r.k as DuelKind) || !DUEL_GAMES.includes(r.g as DuelGame)) return null;
  if (typeof r.id !== 'string' || !DUEL_TOKEN.test(r.id) || typeof r.room !== 'string' || !DUEL_TOKEN.test(r.room)) return null;
  const pen = typeof r.pen === 'string' && PENS.some((p) => p.id === r.pen) ? (r.pen as PenId) : undefined;
  return { k: r.k as DuelKind, id: r.id, g: r.g as DuelGame, room: r.room, ...((r.k === 'accept' || r.k === 'invite') && pen ? { pen } : {}) };
}

/** Ten random letters and digits (crypto where there is one) */
export function duelToken(rand: () => number = Math.random): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function' && rand === Math.random ? crypto.getRandomValues(new Uint8Array(10)) : Uint8Array.from({ length: 10 }, () => Math.floor(rand() * 256));
  return [...bytes].map((b) => abc[b % abc.length]).join('');
}

/** The match's seed, from the room code: both ends deal the same bench without saying a word more */
export function duelSeed(room: string): number {
  let h = 2166136261;
  for (const c of room) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
