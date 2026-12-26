import { trackAction } from '../telemetry/sessionTracker';
import { createStore } from '../activities/store';
import { STORY_CARD, UPVOTE, VOTER, cardOf, legacyStory, mergeHype, withUpvote, type HypeBook } from './hypeBook';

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
  /** the students whose Support Story this device tapped (their roster ids): kept here only, all counted once in STORY_CARD */
  stories: string[];
}

export const hasHyped = (s: HypeState, card: string): boolean => s.book[card]?.includes(s.me) ?? false;
/** This device tapped Support Story on this student's card */
export const backedStory = (s: HypeState, npc: string): boolean => s.stories.includes(npc);
const KEY = 'mvit_world_hype_v1';
const MAX_STORIES = 40;
const newVoter = () => Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
/**
 * The saved copy. One from before the stories were one card has a card per student: mergeHype folds them into STORY_CARD (nobody's vote is
 * lost, and a device that backed three students counts once), and the students this device backed become `stories`, so their cards still
 * say Supported
 */
export function readHype(raw: unknown, fresh: () => string = newVoter): HypeState {
  const r = raw && typeof raw === 'object' ? (raw as { me?: unknown; book?: unknown; stories?: unknown }) : {};
  const me = typeof r.me === 'string' && VOTER.test(r.me) ? r.me : fresh();
  const old = r.book && typeof r.book === 'object' && !Array.isArray(r.book) ? (r.book as Record<string, unknown>) : {};
  const backed = Object.entries(old).filter(([card, ids]) => legacyStory(card) && Array.isArray(ids) && ids.includes(me)).map(([card]) => card);
  const kept = Array.isArray(r.stories) ? r.stories.filter((n): n is string => typeof n === 'string' && legacyStory(n)) : [];
  // a hype from before every hype was an upvote: its upvote goes in now (this device's own; the sync sends it on, only ever added)
  return { me, book: withUpvote(mergeHype({}, r.book).book, me), stories: [...new Set([...kept, ...backed])].slice(0, MAX_STORIES) };
}
function save(): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(hype.get()));
  } catch {
    // storage blocked or full: the vote lasts for this visit
  }
}
function load(): HypeState {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    const s = readHype(raw);
    // rewrite a copy from before at once, so the old per-student cards are gone from it
    if (raw && Object.keys((raw as { book?: object }).book ?? {}).some(legacyStory)) window.localStorage.setItem(KEY, JSON.stringify(s));
    return s;
  } catch {
    return { me: newVoter(), book: {}, stories: [] };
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
  save();
  return added;
}
/**
 * This device's vote, once per card. Every hype is an upvote for the game too (UPVOTE, once per device): it goes out with it. True if this
 * card's vote was new
 */
export function castHype(card: string): boolean {
  const { me } = hype.get();
  const added = learnHype(cardOf(card) === UPVOTE ? { [card]: [me] } : { [card]: [me], [UPVOTE]: [me] });
  if (added) {
    trackAction('vote');
    hypeLink.send(added);
    hypeLink.keep();
  }
  return added?.[cardOf(card)] !== undefined;
}

/**
 * Support Story on one student's card: remembered for that student, and counted in the one shared card, "NPC Stories & Quests". A second
 * student's support is remembered too but adds nothing to the count: a device counts once. True if this student was new
 */
export function supportStory(npc: string): boolean {
  const s = hype.get();
  if (!legacyStory(npc) || backedStory(s, npc) || s.stories.length >= MAX_STORIES) return false;
  hype.set({ ...s, stories: [...s.stories, npc] });
  if (!castHype(STORY_CARD)) save(); // castHype saves when the vote is new
  return true;
}
