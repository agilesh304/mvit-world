import { VOTER, VOTE_CARDS, cardOf, mergeHype, type HypeBook } from '../../src/core/data/hypeBook';

/**
 * The vote server, a Cloudflare Pages Function at /api/votes: upvotes and hype reach devices that were never on campus together.
 *   GET   -> { book, kept }
 *   POST  { me, cards } -> the same, with those votes in it: every card this device voted for, again and again if it likes
 *
 * Bind a KV namespace as `VOTES` (Pages project, Settings, Bindings) and votes are kept: one key per voter (`voter:<id>`) with the cards in
 * its metadata, so two people voting at the same moment never overwrite each other. Those keys are the truth. Without the binding the votes
 * live in this server instance's memory until it is recycled, `kept` is false, and the devices' own copies are what lasts.
 *
 * **No KV lists (1,000 a day on the free plan).** The whole book also stands in one key, `summary:v1`, and that is what is read:
 * - **Reading**: the summary is kept at the edge (Cloudflare's Cache API, `caches.default`, one copy per data centre and host) and served from
 *   there for `VOTES_CACHE_S` (5 min); past that it is read again with one `get()`. `list()` runs only while `summary:v1` does not exist: that
 *   one listing seeds it from every voter key (and the seed is cached like any other answer). Later nothing lists. (To count everything again
 *   from the voter keys, delete `summary:v1` by hand: the next ask seeds it once more.)
 * - **Voting**: the voter key first, exactly as always; then the edge copy; then the summary, read again and added to, never replaced by less.
 *   A data centre writes the summary at once after a quiet minute and at most once per `SAVE_GAP_MS` (KV takes one write a second to a key,
 *   1,000 writes a day, and up to a minute to show a write elsewhere); votes in between are `owed` and go in with the next ask or vote. A
 *   vote before the seed never makes a summary of its own: a short one would hide everybody else's votes.
 * - **Nothing is lost**: KV has no atomic add, so two data centres can write over each other's last minute. Every refresh merges what this
 *   data centre has heard (the edge copy outlives its 5 minutes for that, `HOLD_S`, and this isolate's memory) and writes back what is
 *   missing; and a device that does not see its own vote sends it again (voteSync.ts), which adds all of that voter's cards.
 *
 * The `x-votes-cache` header says where an answer came from: HIT (the edge copy), KV (the summary key, read now), MISS (listed now, to seed
 * the summary), MEM (this isolate's memory). Without the edge cache an isolate asks KV at most every `ASK_MS`.
 *
 * Voter ids are random and say nothing about anybody. Like any vote without a login, this can be stuffed by someone who means to.
 */
interface VoteKV {
  list(o: { prefix: string; cursor?: string }): Promise<{ keys: Array<{ name: string; metadata?: unknown }>; list_complete: boolean; cursor?: string }>;
  get(key: string): Promise<string | null>;
  getWithMetadata(key: string): Promise<{ metadata: unknown }>;
  put(key: string, value: string, o?: { metadata: unknown }): Promise<void>;
}
/** Cloudflare's Cache API for this data centre (`caches.default`) */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}
interface Context {
  request: Request;
  env: { VOTES?: VoteKV };
}
type Source = 'HIT' | 'KV' | 'MISS' | 'MEM';

const PREFIX = 'voter:';
/** The whole book in one key. Not a `voter:` key, so a seeding list never meets it */
export const SUMMARY_KEY = 'summary:v1';
/** How long a summary is served from the edge cache, from the moment it was read from KV */
export const VOTES_CACHE_S = 300;
/** How long the edge copy is held past that, so the votes heard here can still go into the summary at the next refresh */
const HOLD_S = 86_400;
/** A data centre writes the summary key at most this often */
export const SAVE_GAP_MS = 60_000;
/** Without the edge cache, one isolate asks KV at most this often */
const ASK_MS = 120_000;
/** Votes this instance has heard of: all there is without KV, and with it the ones newer than the last answer from KV */
let memory: HypeBook = {};
let askedAt = 0;

/** For verify: a fresh isolate */
export const forgetVotes = (): void => {
  memory = {};
  askedAt = 0;
};

/** The known cards in a list. An old per-student card (`npc-divya`: a device not updated yet, or a voter's key from before) counts as `npc-stories` */
const cardsOf = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const named = new Set(raw.filter((c): c is string => typeof c === 'string').map(cardOf));
  return VOTE_CARDS.filter((c) => named.has(c));
};
const add = (voter: string, cards: readonly string[]) => {
  memory = mergeHype(memory, Object.fromEntries(cards.map((c) => [c, [voter]]))).book;
};
const reply = (body: unknown, status = 200, source?: Source) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(source ? { 'x-votes-cache': source } : {}) },
  });

/** This data centre's cache, where the runtime has one (never in verify unless it brings its own) */
const edgeCache = (): EdgeCache | null => {
  try {
    return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
};
/** The edge copy's key: one per host (Production and each Preview apart), an address no page ever asks for */
const edgeKey = (request: Request): Request => new Request(new URL('/api/votes?summary=1', request.url).toString(), { method: 'GET' });

/** This data centre's copy: the book, when it was read from KV, when its votes last went into the summary key, and whether some still have to */
interface Held {
  book: HypeBook;
  listedAt: number;
  savedAt: number;
  owed: boolean;
}
const fresh = (h: Held, now: number): boolean => now - h.listedAt < VOTES_CACHE_S * 1000;

async function heldBook(cache: EdgeCache, key: Request): Promise<Held | null> {
  try {
    const r = await cache.match(key);
    if (!r) return null;
    const body = (await r.json()) as { book?: unknown; listedAt?: unknown; savedAt?: unknown; owed?: unknown } | null;
    if (!body || typeof body.listedAt !== 'number') return null;
    // a copy from before the summary key says nothing about saving: look into it once
    return { book: mergeHype({}, body.book).book, listedAt: body.listedAt, savedAt: typeof body.savedAt === 'number' ? body.savedAt : 0, owed: body.owed !== false };
  } catch {
    return null;
  }
}
async function hold(cache: EdgeCache, key: Request, held: Held): Promise<void> {
  try {
    await cache.put(key, new Response(JSON.stringify(held), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${HOLD_S}` } }));
  } catch {
    /* no cache here: memory and ASK_MS still hold the asking down */
  }
}

/** The summary key's book, or null while it does not exist (or cannot be read as one). Throws when KV refuses: that is not "does not exist" */
async function readSummary(kv: VoteKV): Promise<HypeBook | null> {
  const text = await kv.get(SUMMARY_KEY);
  if (text === null) return null;
  try {
    const body = JSON.parse(text) as { book?: unknown } | null;
    if (!body?.book || typeof body.book !== 'object' || Array.isArray(body.book)) return null;
    return mergeHype({}, body.book).book;
  } catch {
    return null;
  }
}
const writeSummary = (kv: VoteKV, book: HypeBook): Promise<void> => kv.put(SUMMARY_KEY, JSON.stringify({ v: 1, book }));

/**
 * What this server has heard goes into the summary: read again, added to, written only when it lacked something. Before the seed it writes
 * nothing. True when nothing is owed any more
 */
async function saveOwed(kv: VoteKV): Promise<boolean> {
  try {
    const stored = await readSummary(kv);
    if (!stored) return false;
    const { book, added } = mergeHype(stored, memory);
    memory = mergeHype(memory, stored).book;
    if (added) await writeSummary(kv, book);
    return true;
  } catch {
    return false; // a write too many this second or today: the votes are safe in their voter keys, and stay owed
  }
}

async function list(kv: VoteKV): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: PREFIX, cursor });
    for (const k of page.keys) add(k.name.slice(PREFIX.length), cardsOf((k.metadata as { cards?: unknown } | undefined)?.cards));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

/** The whole book: the edge copy if fresh, else the summary key, else (it does not exist yet) one listing that seeds it; `kept` is false when KV is missing or refuses */
export async function votesGet(request: Request, kv: VoteKV | undefined, cache: EdgeCache | null = edgeCache(), now: () => number = Date.now): Promise<Response> {
  const key = edgeKey(request);
  const held = kv && cache ? await heldBook(cache, key) : null;
  if (held) memory = mergeHype(memory, held.book).book; // also a copy past its time: the votes heard here
  if (kv && cache && held && fresh(held, now())) {
    if (held.owed && now() - held.savedAt >= SAVE_GAP_MS) {
      const saved = await saveOwed(kv);
      await hold(cache, key, { book: memory, listedAt: held.listedAt, savedAt: now(), owed: !saved });
    }
    return reply({ book: memory, kept: true }, 200, 'HIT');
  }
  if (!kv || now() - askedAt < ASK_MS) return reply({ book: memory, kept: !!kv }, 200, 'MEM');
  askedAt = now();
  let source: Source;
  let owed = false;
  let savedAt = held?.savedAt ?? 0;
  try {
    const stored = await readSummary(kv);
    if (stored) {
      source = 'KV';
      const { book, added } = mergeHype(stored, memory);
      memory = book;
      if (added) {
        savedAt = now();
        await writeSummary(kv, book).catch(() => void (owed = true));
      }
    } else {
      source = 'MISS';
      await list(kv); // all of it or none: a listing that breaks off seeds nothing
      savedAt = now();
      await writeSummary(kv, memory).catch(() => void (owed = true));
    }
  } catch {
    // its daily limit or an outage: the counts may be short; not tried again here for ASK_MS
    return reply({ book: memory, kept: false }, 200, 'MEM');
  }
  if (cache) await hold(cache, key, { book: memory, listedAt: now(), savedAt, owed });
  return reply({ book: memory, kept: true }, 200, source);
}

/** A vote: written to its voter key as always (cards only ever added), then added to the edge copy and the summary key; never a listing */
export async function votesPost(request: Request, kv: VoteKV | undefined, cache: EdgeCache | null = edgeCache(), now: () => number = Date.now): Promise<Response> {
  let me: unknown;
  let cards: string[];
  try {
    const text = await request.text();
    if (text.length > 4000) return reply({ error: 'too long' }, 413);
    const body = JSON.parse(text) as { me?: unknown; cards?: unknown } | null;
    me = body?.me;
    cards = cardsOf(body?.cards);
  } catch {
    return reply({ error: 'not JSON' }, 400);
  }
  if (typeof me !== 'string' || !VOTER.test(me) || !cards.length) return reply({ error: 'no vote in it' }, 400);
  let kept = true;
  let mine = cards;
  if (kv)
    try {
      const old = cardsOf(((await kv.getWithMetadata(PREFIX + me)).metadata as { cards?: unknown } | null)?.cards);
      const all = [...new Set([...old, ...cards])]; // votes are only ever added
      // (a key from before keeps its old per-student names until this voter votes again; cardsOf reads them as npc-stories meanwhile)
      if (all.length > old.length) await kv.put(PREFIX + me, '', { metadata: { cards: all } });
      mine = all; // everything this voter ever voted for counts, also a vote the summary once missed
    } catch {
      kept = false; // not saved: left out of the book, so the device sees it missing and sends it again later
    }
  if (!kept) return reply({ book: memory, kept: false }, 200, 'MEM');
  const vote: HypeBook = Object.fromEntries(mine.map((c) => [c, [me as string]]));
  let source: Source = 'MEM';
  if (kv) {
    const key = edgeKey(request);
    const held = cache ? await heldBook(cache, key) : null;
    if (held) memory = mergeHype(memory, held.book).book;
    const news = !held || mergeHype(held.book, vote).added !== null; // the same vote again changes nothing anywhere
    add(me, mine);
    if (held && fresh(held, now())) source = 'HIT';
    if (news || held?.owed) {
      const due = !held || now() - held.savedAt >= SAVE_GAP_MS;
      const saved = due && (await saveOwed(kv));
      if (cache && held) await hold(cache, key, { book: memory, listedAt: held.listedAt, savedAt: due ? now() : held.savedAt, owed: !saved });
    }
  } else add(me, mine);
  return reply({ book: memory, kept: !!kv }, 200, source);
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => votesGet(request, env.VOTES);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => votesPost(request, env.VOTES);
