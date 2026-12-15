import { createStore } from '../activities/store';
import { VOTER, mergeHype, type HypeBook } from './hypeBook';

export * from './hypeBook';

/**
 * Votes for what ships next (campus board sneak peeks, students' stories). Each device keeps the set of voters it has heard
 * of; devices that meet on the campus channel (presence/campusNet.ts) merge their sets, and so does the site's small vote server when it is
 * there (voteSync.ts). A voter counts once however often the
 * sets meet. The numbers shown are the votes this device has heard of, its own included, so they grow as it meets others.
 */
export interface HypeState {
  /** this device's random voter id; it says nothing about the player */
  me: string;
  book: HypeBook;
}

export const hasHyped = (s: HypeState, card: string): boolean => s.book[card]?.includes(s.me) ?? false;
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

/** The campus channel (`send`) and the vote server (`keep`) listen here for votes cast on this device */
export const hypeLink: { send: (added: HypeBook) => void; keep: () => void } = { send: () => {}, keep: () => {} };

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
  if (added) {
    hypeLink.send(added);
    hypeLink.keep();
  }
  return added !== null;
}
