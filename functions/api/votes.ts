import { VOTER, VOTE_CARDS, cardOf, mergeHype, type HypeBook } from '../../src/core/data/hypeBook';

/**
 * The vote server, a Cloudflare Pages Function at /api/votes: upvotes and hype reach devices that were never on campus together.
 *   GET   -> { book, kept }
 *   POST  { me, cards } -> the same, with those votes in it: every card this device voted for, again and again if it likes
 *
 * Bind a KV namespace as `VOTES` (Pages project, Settings, Bindings) and votes are kept: one key per voter with the cards in its metadata, so
 * two people voting at the same moment never overwrite each other, and one listing gives all the counts. Without the binding the votes live in
 * this server instance's memory until it is recycled, `kept` is false, and the devices' own copies are what lasts.
 *
 * **KV lists (1,000 a day on the free plan).** The summary a listing gives is kept at the edge (Cloudflare's Cache API, `caches.default`, one
 * copy per data centre and host) for `VOTES_CACHE_S` (5 min) from when it was listed, so a data centre lists at most once in that time
 * however many isolates it runs; a vote is written to its voter key exactly as before and then added to that cached copy, never by listing
 * again (its expiry is kept, so votes from other data centres arrive at the next listing). Where the cache is missing, an isolate still
 * lists at most every `LIST_MS`. The `x-votes-cache` header says where an answer came from: HIT (the edge copy), MISS (listed now), MEM
 * (this isolate's memory, no listing).
 *
 * Voter ids are random and say nothing about anybody. Like any vote without a login, this can be stuffed by someone who means to.
 */
interface VoteKV {
  list(o: { prefix: string; cursor?: string }): Promise<{ keys: Array<{ name: string; metadata?: unknown }>; list_complete: boolean; cursor?: string }>;
  getWithMetadata(key: string): Promise<{ metadata: unknown }>;
  put(key: string, value: string, o: { metadata: unknown }): Promise<void>;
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
type Source = 'HIT' | 'MISS' | 'MEM';

const PREFIX = 'voter:';
/** How long one listing's summary is served from the edge cache, from the moment it was listed */
export const VOTES_CACHE_S = 300;
/** Without the edge cache, one isolate lists at most this often */
const LIST_MS = 120_000;
/** Votes this instance has heard of: all there is without KV, and with it the ones newer than the last listing */
let memory: HypeBook = {};
let listedAt = 0;

/** For verify: a fresh isolate */
export const forgetVotes = (): void => {
  memory = {};
  listedAt = 0;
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
/** The cached summary's key: one per host (Production and each Preview apart), an address no page ever asks for */
const summaryKey = (request: Request): Request => new Request(new URL('/api/votes?summary=1', request.url).toString(), { method: 'GET' });

/** The cached summary, if this data centre has a fresh one: its book and when it was listed */
async function cachedBook(cache: EdgeCache, key: Request): Promise<{ book: HypeBook; listedAt: number } | null> {
  try {
    const r = await cache.match(key);
    if (!r) return null;
    const body = (await r.json()) as { book?: unknown; listedAt?: unknown } | null;
    if (!body || typeof body.listedAt !== 'number') return null;
    return { book: mergeHype({}, body.book).book, listedAt: body.listedAt };
  } catch {
    return null;
  }
}
/** Keeps a summary at the edge until `VOTES_CACHE_S` after it was listed (never longer: the next listing is what brings other votes in) */
async function keepBook(cache: EdgeCache, key: Request, book: HypeBook, at: number, now: number): Promise<void> {
  const left = VOTES_CACHE_S - Math.floor((now - at) / 1000);
  if (left < 5) return;
  try {
    await cache.put(
      key,
      new Response(JSON.stringify({ book, listedAt: at }), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${left}` } }),
    );
  } catch {
    /* no cache here: memory and LIST_MS still hold the listings down */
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

/** The whole book: the edge copy if fresh, else one listing (at most every LIST_MS here); `kept` is false when KV is missing or refuses */
export async function votesGet(request: Request, kv: VoteKV | undefined, cache: EdgeCache | null = edgeCache(), now: () => number = Date.now): Promise<Response> {
  const key = summaryKey(request);
  if (kv && cache) {
    const hit = await cachedBook(cache, key);
    if (hit) {
      memory = mergeHype(memory, hit.book).book;
      return reply({ book: memory, kept: true }, 200, 'HIT');
    }
  }
  let kept = !!kv;
  let source: Source = 'MEM';
  if (kv && now() - listedAt >= LIST_MS) {
    listedAt = now();
    try {
      await list(kv);
      source = 'MISS';
    } catch {
      kept = false; // its daily limit or an outage: the counts may be short; not tried again here for LIST_MS
    }
  }
  if (kv && cache && kept && listedAt > 0) await keepBook(cache, key, memory, listedAt, now());
  return reply({ book: memory, kept }, 200, source);
}

/** A vote: written to its voter key as always (cards only ever added), then added to the book and the edge copy; never a listing */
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
  if (kv)
    try {
      const old = cardsOf(((await kv.getWithMetadata(PREFIX + me)).metadata as { cards?: unknown } | null)?.cards);
      const all = [...new Set([...old, ...cards])]; // votes are only ever added
      // (a key from before keeps its old per-student names until this voter votes again; cardsOf reads them as npc-stories meanwhile)
      if (all.length > old.length) await kv.put(PREFIX + me, '', { metadata: { cards: all } });
    } catch {
      kept = false; // not saved: left out of the book, so the device sees it missing and sends it again later
    }
  let source: Source = 'MEM';
  if (kept) {
    add(me, cards);
    const key = summaryKey(request);
    const hit = kv && cache ? await cachedBook(cache, key) : null;
    if (hit && cache) {
      memory = mergeHype(memory, hit.book).book;
      await keepBook(cache, key, memory, hit.listedAt, now());
      source = 'HIT';
    }
  }
  return reply({ book: memory, kept: kept && !!kv }, 200, source);
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => votesGet(request, env.VOTES);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => votesPost(request, env.VOTES);
