import { createStore } from '../activities/store';

/**
 * Votes for what ships next (campus board sneak peeks, students' stories). There is no server: each device keeps the set of voters it has
 * heard of, and devices that meet on the campus channel (presence/campusNet.ts) merge their sets. A voter counts once however often the
 * sets meet. The numbers shown are the votes this device has heard of, its own included, so they grow as players meet.
 */
export type HypeBook = Record<string, string[]>;
export interface HypeState {
  /** this device's random voter id; it says nothing about the player */
  me: string;
  book: HypeBook;
}

const MAX_VOTERS = 3000;
const MAX_CARDS = 80;
const VOTER = /^[a-z0-9]{10}$/;
const CARD = /^[a-z0-9-]{3,40}$/;
/** Ids per message: a WebRTC JSON message has to stay under 16 KB */
const CHUNK = 800;

export const hypeCount = (book: HypeBook, card: string): number => book[card]?.length ?? 0;
export const hasHyped = (s: HypeState, card: string): boolean => s.book[card]?.includes(s.me) ?? false;
/** Every vote for these cards together, and the cards that have any, most hyped first (ties keep the order given) */
export function rankHype(book: HypeBook, cards: readonly string[]): { total: number; top: Array<{ card: string; votes: number }> } {
  const top = cards.map((card) => ({ card, votes: hypeCount(book, card) })).filter((x) => x.votes > 0).sort((a, b) => b.votes - a.votes);
  return { total: top.reduce((n, x) => n + x.votes, 0), top };
}

/** Adds what is new in `raw` (a stranger's message, or the saved copy) and says what that was */
export function mergeHype(book: HypeBook, raw: unknown): { book: HypeBook; added: HypeBook | null } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { book, added: null };
  const next = { ...book };
  const added: HypeBook = {};
  for (const [card, ids] of Object.entries(raw as Record<string, unknown>)) {
    if (!CARD.test(card) || card === 'constructor' || !Array.isArray(ids)) continue;
    if (!next[card] && Object.keys(next).length >= MAX_CARDS) continue;
    const known = new Set(next[card] ?? []);
    const fresh: string[] = [];
    for (const id of ids) {
      if (known.size >= MAX_VOTERS) break;
      if (typeof id !== 'string' || !VOTER.test(id) || known.has(id)) continue;
      known.add(id);
      fresh.push(id);
    }
    if (!fresh.length) continue;
    next[card] = [...(next[card] ?? []), ...fresh];
    added[card] = fresh;
  }
  return Object.keys(added).length ? { book: next, added } : { book, added: null };
}

/** The whole book in messages small enough to send */
export function hypeChunks(book: HypeBook): HypeBook[] {
  const out: HypeBook[] = [];
  let room = 0;
  for (const [card, ids] of Object.entries(book))
    for (let i = 0; i < ids.length; ) {
      if (room <= 0) {
        out.push({});
        room = CHUNK;
      }
      const part = ids.slice(i, i + room);
      out[out.length - 1][card] = part;
      room -= part.length + 4;
      i += part.length;
    }
  return out;
}

/** Votes for the game itself (the ⚙ drawer) travel and count like the others, but stay out of the Campus Board's totals */
export const UPVOTE = 'game-upvote';
export const REACTIONS = [
  { id: 'campus', card: 'game-like-campus', icon: '🏫' },
  { id: 'league', card: 'game-like-league', icon: '🏟️' },
  { id: 'controls', card: 'game-like-controls', icon: '🎮' },
] as const;

const KEY = 'mvit_world_hype_v1';
const newVoter = () => Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
function load(): HypeState {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<HypeState> | null;
    return { me: typeof raw?.me === 'string' && VOTER.test(raw.me) ? raw.me : newVoter(), book: mergeHype({}, raw?.book).book };
  } catch {
    return { me: newVoter(), book: {} };
  }
}
export const hype = createStore<HypeState>(load());

/** The campus channel listens here for votes cast on this device */
export const hypeLink: { send: (added: HypeBook) => void } = { send: () => {} };

/** Takes in votes and keeps them. Returns what was new */
export function learnHype(raw: unknown): HypeBook | null {
  const s = hype.get();
  const { book, added } = mergeHype(s.book, raw);
  if (!added) return null;
  hype.set({ ...s, book });
  try {
    window.localStorage.setItem(KEY, JSON.stringify(hype.get()));
  } catch {
    // storage blocked or full: the vote lasts for this visit
  }
  return added;
}
/** This device's vote, once per card */
export function castHype(card: string): boolean {
  const added = learnHype({ [card]: [hype.get().me] });
  if (added) hypeLink.send(added);
  return added !== null;
}
