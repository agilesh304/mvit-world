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
 * Voter ids are random and say nothing about anybody. Like any vote without a login, this can be stuffed by someone who means to.
 */
interface VoteKV {
  list(o: { prefix: string; cursor?: string }): Promise<{ keys: Array<{ name: string; metadata?: unknown }>; list_complete: boolean; cursor?: string }>;
  getWithMetadata(key: string): Promise<{ metadata: unknown }>;
  put(key: string, value: string, o: { metadata: unknown }): Promise<void>;
}
interface Context {
  request: Request;
  env: { VOTES?: VoteKV };
}

const PREFIX = 'voter:';
/** KV's free plan lists 1000 times a day, so a listing is used again for this long */
const LIST_MS = 120_000;
/** Votes this instance has heard of: all there is without KV, and with it the ones newer than the last listing */
let memory: HypeBook = {};
let listedAt = 0;

/** The known cards in a list. An old per-student card (`npc-divya`: a device not updated yet, or a voter's key from before) counts as `npc-stories` */
const cardsOf = (raw: unknown): string[] => {
  if (!Array.isArray(raw)) return [];
  const named = new Set(raw.filter((c): c is string => typeof c === 'string').map(cardOf));
  return VOTE_CARDS.filter((c) => named.has(c));
};
const add = (voter: string, cards: readonly string[]) => {
  memory = mergeHype(memory, Object.fromEntries(cards.map((c) => [c, [voter]]))).book;
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

async function refresh(kv: VoteKV): Promise<void> {
  if (Date.now() - listedAt < LIST_MS) return;
  listedAt = Date.now();
  let cursor: string | undefined;
  do {
    const page = await kv.list({ prefix: PREFIX, cursor });
    for (const k of page.keys) add(k.name.slice(PREFIX.length), cardsOf((k.metadata as { cards?: unknown } | undefined)?.cards));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

/** The whole book; `kept` is false when KV is missing or refuses (its daily limit, an outage): the counts may then be short */
async function book(kv: VoteKV | undefined, kept = true): Promise<Response> {
  if (kv)
    try {
      await refresh(kv);
    } catch {
      kept = false;
    }
  return reply({ book: memory, kept: kept && !!kv });
}

export const onRequestGet = ({ env }: Context): Promise<Response> => book(env.VOTES);

export async function onRequestPost({ request, env }: Context): Promise<Response> {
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
  if (env.VOTES)
    try {
      const old = cardsOf(((await env.VOTES.getWithMetadata(PREFIX + me)).metadata as { cards?: unknown } | null)?.cards);
      const all = [...new Set([...old, ...cards])]; // votes are only ever added
      // (a key from before keeps its old per-student names until this voter votes again; cardsOf reads them as npc-stories meanwhile)
      if (all.length > old.length) await env.VOTES.put(PREFIX + me, '', { metadata: { cards: all } });
    } catch {
      kept = false; // the device asks again later
    }
  add(me, cards);
  return book(env.VOTES, kept);
}
