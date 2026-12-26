/**
 * The Beta launch polish, played by `npm run verify` (scripts/verify-world.checks.tsx calls this): the vote server's summary key with a KV
 * store that lives in this file (nothing here reaches Cloudflare), the campus postcard's framing, print and way out, what can be played now
 * (rings, map dots, the first visit's nudge) and PT Sir's cue on the screen with its sounds.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SAVE_GAP_MS, SUMMARY_KEY, VOTES_CACHE_S, forgetVotes, votesGet, votesPost, type EdgeCache } from '../functions/api/votes';
import { FRESH_MS as VOTE_FRESH_MS, EVERY_MS as VOTE_EVERY_MS } from '../src/core/data/voteSync';
import { UPVOTE, VOTE_CARDS, type HypeBook } from '../src/core/data/hypeBook';
import { COPY } from '../src/core/copy/dictionary';
import { placeLabel } from '../src/core/copy/VibeContext';
import { CARD, CARD_FORMATS, CARD_SIZE, cardAspect, cardBearing, cardPlace, guideFov, guideFrame, inCardWay, landmarkInView, landmarks, type CardFormat, type LandmarkId } from '../src/core/selfie/postcard';
import { cardLens, type CardShot } from '../src/core/selfie/selfie';
import { CARD_LAYOUT, composePostcard, postcardFile, printCard, type PostcardCaption } from '../src/ui/selfie/postcardCard';
import { shareFile } from '../src/ui/shareImage';
import { DISTRICTS, PLAYER_SPAWN, detectDistrict } from '../src/core/world/layout';
import { NUDGE, nearestPlayable, pickNudge, playablesNow, travelTo, type NudgeTarget, type PlayableId } from '../src/core/world/playables';
import { MARK_HEIGHT, createPlayableMesh } from '../src/core/world/playableMesh';
import { spotNear, type SpotAction } from '../src/core/world/spots';
import { PT_SIGHT, PtSight, inPtCone, type PtSightEvent, type PtSightState } from '../src/core/world/ptSight';
import { MapPanel, MiniMap } from '../src/ui/CampusMap';
import { muted, sfx } from '../src/core/audio/sfx';

type Check = (name: string, ok: boolean, detail?: string) => void;
type Terms = Array<[string, boolean]>;
const failing = (terms: Terms): string => terms.filter(([, ok]) => !ok).map(([n]) => n).join(', ');

const LIVE = 'mvit-world.pages.dev';
const PV = 'feat-launch.mvit-world.pages.dev';

/** A KV namespace on a clock of its own: listings counted, writes logged, daily limits on request, and a summary that reads stale on request */
function fakeKV(voters: Record<string, string[]>, clock: () => number = Date.now) {
  const keys = new Map<string, unknown>(Object.entries(voters).map(([id, cards]) => [`voter:${id}`, { cards }]));
  const texts = new Map<string, string>();
  const n = { lists: 0, gets: 0, puts: [] as Array<[string, string, unknown]>, pages: 2 };
  // `perSecond`: KV's own limit, one write a second to the same key (429 for the next one)
  const refuse = { list: false, put: '' as '' | 'voter' | 'summary', get: false, midList: false, perSecond: false };
  const wroteAt = new Map<string, number>();
  let refused = 0;
  let stale: string | null | undefined;
  const kv = {
    list: async ({ prefix, cursor }: { prefix: string; cursor?: string }) => {
      n.lists++;
      if (refuse.list) throw new Error('KV list() limit exceeded for the day.');
      const all = [...keys.keys(), ...texts.keys()].filter((k) => k.startsWith(prefix));
      const half = Math.ceil(all.length / 2);
      if (cursor && refuse.midList) throw new Error('KV: gone in the middle of a listing');
      const page = cursor ? all.slice(half) : all.slice(0, half);
      return { keys: page.map((name) => ({ name, metadata: keys.get(name) })), list_complete: !!cursor || all.length <= half, cursor: cursor ? undefined : 'more' };
    },
    get: async (k: string) => {
      n.gets++;
      if (refuse.get) throw new Error('KV: daily read limit');
      return stale !== undefined ? stale : (texts.get(k) ?? null);
    },
    getWithMetadata: async (k: string) => ({ metadata: keys.get(k) ?? null }),
    put: async (k: string, v: string, o?: { metadata: unknown }) => {
      const voter = k.startsWith('voter:');
      if (refuse.put === (voter ? 'voter' : 'summary')) throw new Error('KV: daily write limit');
      if (refuse.perSecond && clock() - (wroteAt.get(k) ?? -Infinity) < 1000) {
        refused++;
        throw new Error('KV PUT failed: 429 Too Many Requests');
      }
      wroteAt.set(k, clock());
      n.puts.push([k, v, structuredClone(o)]);
      if (voter) keys.set(k, o?.metadata);
      else texts.set(k, v);
    },
  };
  const summary = (): HypeBook | null => (texts.has(SUMMARY_KEY) ? (JSON.parse(texts.get(SUMMARY_KEY)!) as { book: HypeBook }).book : null);
  return { kv, keys, texts, n, refuse, summary, tooMany: () => refused, readStale: (t: string | null | undefined) => void (stale = t) };
}

/** caches.default as Cloudflare runs it: a response kept for its max-age, on this test's clock */
function fakeEdge(now: () => number): EdgeCache & { clear(): void } {
  const shelf = new Map<string, { body: string; until: number }>();
  return {
    match: async (r) => {
      const e = shelf.get(r.url);
      return e && e.until > now() ? new Response(e.body) : undefined;
    },
    put: async (r, res) => {
      const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0);
      shelf.set(r.url, { body: await res.text(), until: now() + age * 1000 });
    },
    clear: () => shelf.clear(),
  };
}

const count = (b: HypeBook | null, card: string = UPVOTE): number => b?.[card]?.length ?? 0;
const has = (b: HypeBook | null, id: string, card: string = UPVOTE): boolean => !!b?.[card]?.includes(id);

/** Run after the older vote check, not beside it: the server's memory is one module's */
export async function voteChecks(check: Check): Promise<void> {
  let now = Date.UTC(2026, 11, 23, 10, 0, 0);
  const clock = () => now;
  const pass = (s: number) => void (now += s * 1000);
  type Answer = { src: string | null; book: HypeBook; kept: boolean };
  const read = async (r: Response): Promise<Answer> => ({ src: r.headers.get('x-votes-cache'), ...((await r.json()) as { book: HypeBook; kept: boolean }) });
  const world = (voters: Record<string, string[]>) => {
    const s = fakeKV(voters, clock);
    const edge = fakeEdge(clock);
    const get = async (c: EdgeCache | null = edge, host = LIVE) => (forgetVotes(), read(await votesGet(new Request(`https://${host}/api/votes`), s.kv, c, clock)));
    const vote = async (me: string, cards: string[] = [UPVOTE], c: EdgeCache | null = edge) =>
      (forgetVotes(), read(await votesPost(new Request(`https://${LIVE}/api/votes`, { method: 'POST', body: JSON.stringify({ me, cards }) }), s.kv, c, clock)));
    return { ...s, edge, get, vote };
  };
  // 31 voters over several cards, one of them with an old per-student key, as KV holds them today
  const today: Record<string, string[]> = { storiesold: ['npc-divya', 'npc-rohit'] };
  for (let i = 0; i < 30; i++) today[`voter${String(i).padStart(5, '0')}`] = VOTE_CARDS.slice(0, 1 + (i % 5));
  const totals = (b: HypeBook | null) => VOTE_CARDS.map((c) => count(b, c)).join();

  // ---- 1. The seed: one listing while the summary does not exist, every voter in it, and never a listing again
  {
    const w = world(today);
    const first = await w.get();
    const wanted = VOTE_CARDS.map((c) => (c === 'npc-stories' ? 1 : 0) + Object.entries(today).filter(([id, cards]) => id !== 'storiesold' && cards.includes(c)).length).join();
    const seeds = w.n.puts.length;
    const seen = [first.src];
    for (let i = 0; i < 6; i++) seen.push((await w.get()).src);
    // a day of refreshes, on this data centre and on new ones, with a vote now and then
    for (let h = 0; h < 48; h++) {
      pass(1800);
      if (h % 7 === 3) w.edge.clear();
      if (h % 5 === 0) await w.vote(`newer${String(h).padStart(5, '0')}`);
      seen.push((await w.get()).src);
    }
    const after = (await w.get()).book;
    const terms: Terms = [
      ['seeded once', w.n.lists === 2 && first.src === 'MISS' && seen.filter((x) => x === 'MISS').length === 1], // two pages of one listing
      ['every voter in the seed', totals(first.book) === wanted && first.kept && seeds === 1 && w.n.puts[0][0] === SUMMARY_KEY],
      ['then the edge copy', seen.slice(1, 7).every((x) => x === 'HIT')],
      ['then one get()', seen.slice(7).every((x) => x === 'KV')],
      ['a day of votes counted', count(after) === count(first.book) + 10],
      ['voter keys as they were', Object.entries(today).every(([id, cards]) => JSON.stringify(w.keys.get(`voter:${id}`)) === JSON.stringify({ cards }))],
    ];
    check('votes: list() runs once, to seed `summary:v1` from every voter key (counts and old keys as they stood); after that a day of asks and votes, in warm and cold data centres, reads the edge copy or one get() and never lists',
      terms.every(([, ok]) => ok), failing(terms) || `${w.n.lists} pages listed for the seed, 0 after; ${w.n.gets} gets and ${w.n.puts.length} writes in a day`);
  }

  // ---- 2. A vote: its own key first, exactly as before; the same vote again is one vote and no write; a refused one is left out
  {
    const w = world(today);
    const base = count((await w.get()).book);
    pass(SAVE_GAP_MS / 1000);
    const cast = await w.vote('newvoter01');
    const written = JSON.stringify(w.n.puts[1]) === JSON.stringify(['voter:newvoter01', '', { metadata: { cards: [UPVOTE] } }]);
    const puts = w.n.puts.length;
    const again = [await w.vote('newvoter01'), await w.vote('newvoter01'), await w.vote('voter00000')];
    pass(VOTES_CACHE_S + 1);
    again.push(await w.vote('newvoter01'), await w.get());
    const dupes = again.every((a) => count(a.book) === base + 1) && count(w.summary()) === base + 1 && w.n.puts.length === puts;
    w.refuse.put = 'voter';
    const refused = await w.vote('refusedone');
    w.refuse.put = '';
    const left = await w.get();
    const more = await w.vote('newvoter01', ['gate-sprint']); // a second card joins the first, nothing dropped
    const both = JSON.stringify((w.keys.get('voter:newvoter01') as { cards: string[] }).cards.slice().sort()) === JSON.stringify([UPVOTE, 'gate-sprint'].sort());
    const terms: Terms = [
      ['written to the voter key as before', written],
      ['in the answer and the summary at once', has(cast.book, 'newvoter01') && cast.kept && has(w.summary(), 'newvoter01')],
      ['a duplicate counted or written', dupes],
      ['a refused vote left out', !refused.kept && !has(refused.book, 'refusedone') && !has(left.book, 'refusedone') && !w.keys.has('voter:refusedone')],
      ['votes only added', both && has(more.book, 'newvoter01') && has(more.book, 'newvoter01', 'gate-sprint')],
      ['no listing', w.n.lists === 2],
    ];
    check('votes: a vote goes to its voter key exactly as before, then into the summary; the same vote again stays one vote and writes nothing; a vote KV refuses is left out, so the device sends it again',
      terms.every(([, ok]) => ok), failing(terms) || `${base} upvotes, ${base + 1} after four tries of one voter`);
  }

  // ---- 3. A rush: the summary written at most once a minute in a data centre, and nobody left out of it
  {
    const w = world(today);
    const base = count((await w.get()).book);
    const writes = () => w.n.puts.filter(([k]) => k === SUMMARY_KEY).length;
    const before = writes();
    for (let i = 0; i < 120; i++) {
      pass(2);
      await w.vote(`rush${String(i).padStart(6, '0')}`);
    }
    const during = writes() - before;
    const live = count((await w.get()).book);
    pass(SAVE_GAP_MS / 1000 + 1);
    await w.get();
    const terms: Terms = [
      ['too many writes', during >= 3 && during <= 5],
      ['somebody missing on screen', live === base + 120],
      ['somebody missing in the summary', count(w.summary()) === base + 120],
      ['a voter key missing', [...w.keys.keys()].filter((k) => k.startsWith('voter:rush')).length === 120],
      ['a listing', w.n.lists === 2],
    ];
    check('votes: 120 votes in 4 minutes write the summary at most once a minute, every one of them shows at once and is in the summary a minute later',
      terms.every(([, ok]) => ok), failing(terms) || `${during} summary writes for 120 votes`);
  }

  // ---- 4. What can go wrong: a vote before the seed, a listing that breaks off or is refused, two data centres writing over each other, writes refused
  {
    const faults: string[] = [];
    // before the seed, a vote must not leave a summary of one behind
    const w = world(today);
    const early = await w.vote('earlybird1');
    if (w.summary() !== null || !early.kept || !w.keys.has('voter:earlybird1')) faults.push('a vote before the seed made a summary');
    // the day's lists are used up: nothing is seeded from half a book, no list storm, and the next answer seeds it whole
    w.refuse.list = true;
    const capped = await w.get();
    if (capped.kept || w.summary() !== null) faults.push('a refused listing seeded a summary');
    w.refuse.list = false;
    w.refuse.midList = true;
    await w.get();
    if (w.summary() !== null) faults.push('half a listing seeded a summary');
    w.refuse.midList = false;
    const whole = await w.get();
    if (whole.src !== 'MISS' || !has(w.summary(), 'earlybird1') || count(w.summary()) !== 31) faults.push(`the seed after it: ${whole.src} ${count(w.summary())}`);
    // KV out of reads is not "no summary": it must not list
    const lists = w.n.lists;
    w.refuse.get = true;
    w.edge.clear();
    const dark = await w.get();
    if (w.n.lists !== lists || dark.kept) faults.push('a refused read was taken for a missing summary');
    w.refuse.get = false;

    // two data centres, the second reading the summary as it was a minute ago: it writes over the first one's vote; the first puts it back
    const chennai = w.edge;
    const mumbai = fakeEdge(clock);
    pass(VOTES_CACHE_S + 1);
    await w.get(chennai);
    await w.get(mumbai);
    pass(SAVE_GAP_MS / 1000 + 1);
    const old = w.texts.get(SUMMARY_KEY)!;
    await w.vote('chennai001', [UPVOTE], chennai);
    w.readStale(old);
    await w.vote('mumbai0001', [UPVOTE], mumbai);
    w.readStale(undefined);
    const lost = !has(w.summary(), 'chennai001');
    pass(VOTES_CACHE_S + 1);
    await w.get(chennai);
    if (!lost) faults.push('the test lost nothing');
    if (!has(w.summary(), 'chennai001') || !has(w.summary(), 'mumbai0001')) faults.push('a vote written over stayed lost');
    // and when the edge copy went too, the voter's own device brings it back (voteSync.ts sends what the book lacks)
    w.readStale(old);
    chennai.clear();
    mumbai.clear();
    await w.vote('mumbai0002', [UPVOTE], mumbai);
    w.readStale(undefined);
    if (has(w.summary(), 'chennai001')) faults.push('the second test lost nothing');
    pass(SAVE_GAP_MS / 1000 + 1);
    const asked = await w.get(mumbai);
    for (const id of ['chennai001', 'mumbai0001']) if (!has(asked.book, id)) await w.vote(id, [UPVOTE], mumbai);
    pass(SAVE_GAP_MS / 1000 + 1);
    await w.get(mumbai);
    if (!has(w.summary(), 'chennai001') || !has(w.summary(), 'mumbai0001')) faults.push('a device sending its vote again did not bring it back');
    // the day's writes used up after the voter key went in: the vote counts, stays owed, and goes in when KV takes writes again
    pass(VOTES_CACHE_S + 1);
    await w.get(chennai);
    pass(SAVE_GAP_MS / 1000 + 1);
    w.refuse.put = 'summary';
    const owing = await w.vote('owedvote01', [UPVOTE], chennai);
    w.refuse.put = '';
    if (!owing.kept || !has(owing.book, 'owedvote01') || has(w.summary(), 'owedvote01')) faults.push('a vote the summary refused');
    pass(SAVE_GAP_MS / 1000 + 1);
    const hit = await w.get(chennai);
    if (hit.src !== 'HIT' || !has(w.summary(), 'owedvote01')) faults.push('an owed vote never went in');
    if (w.n.lists !== lists) faults.push('a listing after the seed');
    if ([...w.keys.keys()].some((k) => !w.summary()![UPVOTE].includes(k.slice(6)) && (w.keys.get(k) as { cards: string[] }).cards.includes(UPVOTE))) faults.push('a voter key the summary does not count');
    check('votes: no summary is made before the seed or from half a listing; a read KV refuses never turns into a listing; votes two data centres write over each other, and ones KV refuses, are put back without a listing',
      faults.length === 0, faults.join('; '));
  }

  // ---- 4b. Many at once, and the summary key refusing (one write a second to a key; then no write at all): a vote never fails for it, the
  // voter keys hold everything, a duplicate stays one vote, and the summary catches up by itself
  {
    const w = world(today);
    w.refuse.perSecond = true;
    const base = count((await w.get()).book);
    const lists = w.n.lists;
    const centres = [w.edge, fakeEdge(clock), fakeEdge(clock), fakeEdge(clock)];
    for (const c of centres) {
      pass(2);
      await w.get(c);
    }
    pass(SAVE_GAP_MS / 1000 + 1);
    // 16 voters in the same second at four data centres: each centre wants to write the one summary key, KV takes one of them
    const crowd = Array.from({ length: 16 }, (_, i) => `rushvote${String(i).padStart(2, '0')}`);
    // (each centre's four votes really overlap; the centres take turns on a clock that stands still, as each has a memory of its own)
    const atOnce = async (ids: string[]) => {
      const got: Answer[] = [];
      for (let c = 0; c < 4; c++) got.push(...(await Promise.all(ids.slice((c * ids.length) / 4, ((c + 1) * ids.length) / 4).map((id) => w.vote(id, [UPVOTE], centres[c])))));
      return got;
    };
    const answers = await atOnce(crowd);
    const limited = w.tooMany();
    const own = (id: string) => JSON.stringify(w.keys.get(`voter:${id}`)) === JSON.stringify({ cards: [UPVOTE] });
    const safeAtOnce = crowd.every(own);
    const lateInSummary = crowd.filter((id) => !has(w.summary(), id)).length;
    // now the summary takes no write at all, while more vote and some of the first vote again, twice at once too
    w.refuse.put = 'summary';
    pass(SAVE_GAP_MS / 1000 + 1);
    const more = ['downvote01', 'downvote02', 'downvote03', 'downvote04'];
    const down = await atOnce(more);
    pass(2);
    const voterWrites = () => w.n.puts.filter(([k]) => k.startsWith('voter:')).length;
    const written = voterWrites();
    const again = await atOnce([...crowd, ...crowd, ...more, ...more].sort());
    const noExtraWrite = voterWrites() === written;
    // KV takes writes again: each centre's next asks put in what it still owes, a second or more apart
    w.refuse.put = '';
    for (let round = 0; round < 2; round++) {
      pass(SAVE_GAP_MS / 1000 + 1);
      for (const c of centres) {
        pass(2);
        await w.get(c);
      }
    }
    const everyone = [...crowd, ...more];
    const book = w.summary()!;
    pass(VOTES_CACHE_S + 1);
    const seen: Answer[] = [];
    for (const c of centres) seen.push(await w.get(c));
    const terms: Terms = [
      ['the limit was never met: the test proves nothing', limited > 0 && lateInSummary > 0],
      ['a vote failed because of the summary', [...answers, ...down, ...again].every((a) => a.kept)],
      ['a voter does not see their own vote', crowd.every((id, i) => has(answers[i].book, id)) && more.every((id, i) => has(down[i].book, id))],
      ['a voter key missing or wrong', safeAtOnce && everyone.every(own) && Object.entries(today).every(([id, cards]) => JSON.stringify(w.keys.get(`voter:${id}`)) === JSON.stringify({ cards }))],
      ['a duplicate written again', noExtraWrite],
      ['the summary did not catch up, or counts someone twice', count(book) === base + everyone.length && new Set(book[UPVOTE]).size === book[UPVOTE].length],
      ['a data centre still short', seen.every((a) => count(a.book) === base + everyone.length)],
      ['a listing after the seed', w.n.lists === lists],
    ];
    check('votes: 20 voters at once at four data centres while KV answers 429 for the summary key, then refuses it altogether: every vote is kept in its voter key, votes sent again stay one vote and write nothing, and the summary catches up without a listing',
      terms.every(([, ok]) => ok), failing(terms) || `${limited} summary writes refused in that second, ${lateInSummary} votes late in the summary, all ${everyone.length} in it after`);
  }

  // ---- 5. Hosts apart, no edge cache, and the client's pace
  {
    const w = world(today);
    const prod = await w.get();
    const preview = await w.get(w.edge, PV);
    const bare = [(await w.get(null)).src];
    // (the same isolate this time)
    bare.push((await read(await votesGet(new Request(`https://${LIVE}/api/votes`), w.kv, null, clock))).src);
    const none = await read(await votesGet(new Request(`https://${PV}/api/votes`), undefined, w.edge, clock));
    const src = readFileSync('functions/api/votes.ts', 'utf8');
    const terms: Terms = [
      ['a Preview copy of its own', prod.src === 'MISS' && preview.src === 'KV'],
      ['no edge cache', bare.join() === 'KV,MEM'],
      ['no binding', !none.kept && none.src === 'MEM'],
      ['one place that lists, only without a summary', src.split('kv.list(').length === 2 && src.split('await list(kv)').length === 2 && !/\.delete\(/.test(src)],
      ['client pace', VOTE_EVERY_MS === 300_000 && VOTE_FRESH_MS >= 120_000 && VOTE_FRESH_MS <= 180_000 && /hypeLink\.keep = \(\) => void round\(true\)/.test(readFileSync('src/core/data/voteSync.ts', 'utf8'))],
    ];
    check('votes: Production and Preview keep their own edge copies, without the edge cache an isolate asks KV once per 2 minutes, without a binding (every Preview) nothing is asked; the server never deletes a key; the client asks every 5 min',
      terms.every(([, ok]) => ok), failing(terms));
  }
  forgetVotes();
}

// ---- The page, for a moment: canvases that remember what was drawn, a share sheet and downloads that write down what they were given
interface Drawn {
  kind: 'text' | 'rect' | 'image' | 'line';
  text: string;
  x: number;
  y: number;
  w: number;
  size: number;
  image?: unknown;
}
/** About as wide as the fonts really set it, on the wide side */
const wide = (text: string, font: string): number => [...text].reduce((w, c) => w + (c === ' ' ? 0.28 : /[A-Z0-9@%&]/.test(c) ? 0.7 : /[ijl.,:'-]/.test(c) ? 0.34 : 0.58), 0) * fontSize(font);
const fontSize = (font: string): number => Number(/([\d.]+)px/.exec(font)?.[1] ?? 0);
function fakeCtx(drawn: Drawn[]): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { font: '10px x' };
  const line = () => void drawn.push({ kind: 'line', text: '', x: 0, y: 0, w: 0, size: 0 });
  const does: Record<string, unknown> = {
    measureText: (t: string) => ({ width: wide(t, state.font as string) }),
    fillText: (text: string, x: number, y: number) => drawn.push({ kind: 'text', text, x, y, w: wide(text, state.font as string), size: fontSize(state.font as string) }),
    fillRect: (x: number, y: number, w: number, h: number) => drawn.push({ kind: 'rect', text: '', x, y, w, size: h }),
    drawImage: (image: unknown, x: number, y: number, w: number, h: number) => drawn.push({ kind: 'image', text: '', x, y, w, size: h, image }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    strokeRect: line,
    stroke: line,
  };
  return new Proxy(state, { get: (t, k) => does[k as string] ?? t[k as string], set: (t, k, v) => ((t[k as string] = v), true), has: () => true }) as unknown as CanvasRenderingContext2D;
}
async function withPage<T>(play: (page: { canvases: Array<{ width: number; height: number; drawn: Drawn[]; blob: [number, number, string] | null }>; saved: string[]; sheet: unknown[]; phone: { takes: boolean; answers: 'yes' | 'cancel' | 'refuse' } }) => Promise<T>): Promise<T> {
  const g = globalThis as unknown as Record<string, unknown>;
  const was = ['document', 'navigator', 'window'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
  const page = { canvases: [] as never[], saved: [] as string[], sheet: [] as unknown[], phone: { takes: true, answers: 'yes' as const } };
  const put = (k: string, value: unknown) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  put('document', {
    fonts: { load: async () => [] },
    body: { append() {} },
    createElement: (tag: string) => {
      if (tag === 'a') return { href: '', download: '', click() { page.saved.push(this.download); }, remove() {} };
      const drawn: Drawn[] = [];
      const canvas = { width: 0, height: 0, drawn, blob: null as unknown, getContext: () => fakeCtx(drawn), toBlob(done: (b: Blob) => void, type: string) { this.blob = [this.width, this.height, type]; done(new Blob(['png'], { type })); } };
      (page.canvases as unknown[]).push(canvas);
      return canvas;
    },
  });
  put('window', { ...(g.window as object), setTimeout: () => 0 });
  put('navigator', {
    canShare: (d: unknown) => page.phone.takes && !!d,
    share: async (d: unknown) => {
      page.sheet.push(d);
      if ((page.phone.answers as string) !== 'yes') throw Object.assign(new Error('no'), { name: (page.phone.answers as string) === 'cancel' ? 'AbortError' : 'NotAllowedError' });
    },
  });
  try {
    return await play(page as never);
  } finally {
    for (const [k, d] of was) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete g[k];
    }
  }
}

/** Every element of a component's tree; `inside`: components named here are opened too */
function elements(node: unknown, inside: readonly string[] = []): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap((n) => elements(n, inside));
  const el = node as { type: unknown; props: Record<string, unknown> };
  const open = typeof el.type === 'function' && inside.includes(el.type.name) ? elements((el.type as (p: unknown) => unknown)(el.props), inside) : [];
  return [el, ...open, ...elements(el.props?.children, inside)];
}

export async function launchChecks(check: Check): Promise<void> {
  const voices = Object.entries(COPY);

  // ---- 1. The postcard: the lens
  {
    const head = new THREE.Vector3(0, 1.6, 0);
    const pos = new THREE.Vector3();
    const look = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const lens = (f: CardFormat, at: THREE.Vector3, yaw: number, pitch: number, reach: number) => {
      cardLens(pos, look, at, yaw, pitch, reach, f, quat);
      const cam = new THREE.PerspectiveCamera(CARD.fov[f], cardAspect(f), 0.05, 400);
      cam.position.copy(pos);
      cam.quaternion.copy(quat);
      cam.updateMatrixWorld();
      return (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(cam);
    };
    const faults: string[] = [];
    for (const f of CARD_FORMATS) {
      const { width, height } = CARD_SIZE[f];
      const [px, py] = CARD.place[f];
      const column = CARD_LAYOUT[f].left + CARD_LAYOUT[f].width;
      for (const yaw of [0, 1.3, -2.4]) {
        for (const pitch of [CARD.pitch.min, CARD.pitch.start, 0.16]) {
          const see = lens(f, head, yaw, pitch, CARD.reach.start);
          const face = see(0, 1.6, 0);
          if (Math.hypot(face.x - px, face.y - py) > 0.01) faults.push(`${f}: the face is not on its place`);
          // the crown of the head to the shoes, and the shoulders, in the picture
          const across = { x: Math.cos(yaw), z: -Math.sin(yaw) };
          for (const [y, side] of [[1.86, 0], [0, 0.16], [0, -0.16], [1.3, 0.3], [1.3, -0.3]] as const) {
            if (y === 0 && pitch !== CARD.pitch.start) continue; // tilted by hand the shoes may go: the picture opens with them in it
            const p = see(across.x * side, y, across.z * side);
            if (Math.abs(p.x) > 0.97 || Math.abs(p.y) > 0.97 || p.z > 1) faults.push(`${f}: the body leaves the picture at ${y} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
          }
          // and to the right of the type, chest and shoes
          for (const y of [1.2, 0.1]) if (((see(across.x * -0.2, y, across.z * -0.2).x + 1) / 2) * width < column) faults.push(`${f}: the avatar stands in the type`);
        }
      }
      if (height !== width / cardAspect(f)) faults.push(`${f}: shape`);
    }
    // what the guide shows on the screen is what the shutter takes
    for (const [w, h] of [[844, 390], [390, 844], [360, 780], [1280, 800], [820, 1180]]) {
      for (const f of CARD_FORMATS) {
        const g = guideFrame(w, h, f);
        const seen = 2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(guideFov(w, h, f)) / 2) * g.height) / h);
        if (g.width > w + 0.01 || g.height > h + 0.01 || Math.abs(g.width / g.height - cardAspect(f)) > 1e-6 || Math.abs(THREE.MathUtils.radToDeg(seen) - CARD.fov[f]) > 0.01) faults.push(`guide ${f} at ${w}x${h}`);
      }
    }
    // the four places of the brief: the landmark they look at is the one behind them, to their left and in the picture, with its name printed
    const stand: Array<[LandmarkId, number, number, string]> = [
      ['buddha', 0, 7.8, 'Buddha Courtyard'],
      ['tower', 3.4, -7.6, 'Red Tower'],
      ['tree', 24.6, -4.6, 'Christmas Tree'],
      ['gate', PLAYER_SPAWN.position[0], PLAYER_SPAWN.position[2], 'Main Gate'],
    ];
    const t = COPY.general;
    for (const [id, x, z, name] of stand) {
      const all = landmarks(true);
      const mark = all.find((l) => l.id === id)!;
      const d = Math.hypot(mark.x - x, mark.z - z);
      // the follow camera's bearing when the player looks at it
      const got = d >= mark.min ? landmarkInView(x, z, Math.atan2(x - mark.x, z - mark.z), all) : mark;
      const at = cardPlace(x, z, true);
      const printed = at === 'tower' || at === 'tree' ? t.postcard.places[at] : placeLabel(t, DISTRICTS.find((q) => q.id === at)!);
      if (printed !== name) faults.push(`${id}: printed ${printed}`);
      if (id !== 'tower' && got?.id !== id && got?.id !== 'tower') faults.push(`${id}: the picture is of ${got?.id}`);
      for (const f of CARD_FORMATS) {
        const yaw = cardBearing(x, z, mark, CARD.reach.start);
        const see = lens(f, new THREE.Vector3(x, 1.6, z), yaw, CARD.pitch.start, CARD.reach.start);
        const p = see(mark.x, 1.6, mark.z);
        if (p.z > 1 || p.x < -0.8 || p.x > CARD.place[f][0] - 0.1) faults.push(`${id} ${f}: the landmark is at ${p.x.toFixed(2)}`);
      }
    }
    // somebody between the lens and the player, or at the lens, is asked out of the picture; beside or behind the player they are part of it
    const way: Array<[number, number, boolean]> = [[0, 1.7, true], [0.4, 2.6, true], [1, 3.9, true], [1.2, 1.4, false], [0, -1.5, false], [-3, -6, false], [0, 0, false]];
    for (const [x, z, out] of way) if (inCardWay({ x: 0, z: 3.5 }, { x: 0, z: 0 }, x, z) !== out) faults.push(`a student at ${x}, ${z}`);
    if (landmarks(false).some((l) => l.id === 'tree') || cardPlace(24.6, -4.6, false) === 'tree') faults.push('the tree is named out of season');
    check('postcard: the whole avatar stands in the right third of both shapes, clear of the type; the guide on five screens shows what the shutter takes; at the Buddha, the tower, the tree and the gate the landmark is beside them and its name is printed',
      faults.length === 0, [...new Set(faults)].slice(0, 6).join('; '));
  }

  // ---- 2. The postcard: the print, the PNG and the way out
  await withPage(async (page) => {
    const faults: string[] = [];
    const places = voices.flatMap(([, t]) => [...DISTRICTS.map((d) => placeLabel(t, d)), ...Object.values(t.postcard.places), t.sleigh.skySelfie]);
    const base = { brand: 'MVIT World Beta', site: 'mvit-world.pages.dev' };
    for (const f of CARD_FORMATS) {
      const { safe, small, title } = CARD_LAYOUT[f];
      const { width, height } = CARD_SIZE[f];
      for (const place of places) {
        for (const name of ['', 'Divya', 'Venkataramanan Subramaniam']) {
          const drawn: Drawn[] = [];
          const top = printCard(fakeCtx(drawn), f, { ...base, place, name });
          const text = drawn.filter((d) => d.kind === 'text');
          const all = text.map((d) => d.text).join(' ');
          for (const d of text) if (d.x < safe[0] - 1 || d.x + d.w > safe[2] || d.y - d.size * 0.8 < safe[1] || d.y + d.size * 0.24 > safe[3]) faults.push(`${f}: "${d.text}" leaves the safe zone`);
          for (const d of text) if (d.size < 20 || (d.size < small * 0.6 && d.text !== name)) faults.push(`${f}: "${d.text}" at ${d.size}px`);
          for (let i = 1; i < text.length; i++) for (let j = 0; j < i; j++) {
            const [a, b] = [text[i], text[j]];
            const [upper, lower] = a.y < b.y ? [a, b] : [b, a];
            if (upper.y + (upper.size < 60 ? upper.size * 0.2 : 0) > lower.y - lower.size * 0.74) faults.push(`${f}: "${a.text}" runs into "${b.text}"`);
          }
          if (!all.includes('MVIT WORLD BETA') || !all.replace(/\s+/g, ' ').includes(place.toUpperCase()) || !all.includes(base.site)) faults.push(`${f}: "${place}" lacks a line`);
          if (name ? !all.includes(name) : text.length !== 2 + text.filter((d) => place.toUpperCase().includes(d.text)).length) faults.push(`${f}: the name line for "${name}"`);
          if (top < safe[1] || top < height * (f === 'story' ? 0.5 : 0.4)) faults.push(`${f}: the type climbs to ${top.toFixed(0)}`);
          // no border: nothing stroked, and no bar along an edge of the picture
          if (drawn.some((d) => d.kind === 'line') || drawn.some((d) => d.kind === 'rect' && !(d.w === width && d.size === height) && (d.w > width * 0.7 || d.size > height * 0.5))) faults.push(`${f}: a border`);
          if (text.find((d) => place.toUpperCase().includes(d.text))!.size < title.to) faults.push(`${f}: the place in small type`);
        }
      }
    }
    // a Story keeps clear of Instagram's bar above and its reply box below
    if (CARD_LAYOUT.story.safe[1] < 250 || CARD_LAYOUT.story.safe[3] > 1920 - 340) faults.push('the Story\'s safe zone');
    const shot = { story: { is: 'story' }, wide: { is: 'wide' } } as unknown as CardShot;
    const caption: PostcardCaption = { ...base, place: 'Buddha Courtyard', name: '' };
    for (const f of CARD_FORMATS) {
      const blob = await composePostcard(shot, f, caption);
      const c = page.canvases[page.canvases.length - 1];
      const photo = c.drawn[0];
      if (blob?.type !== 'image/png' || c.blob?.join() !== `${CARD_SIZE[f].width},${CARD_SIZE[f].height},image/png`) faults.push(`${f}: exported ${c.blob?.join()}`);
      if (photo.kind !== 'image' || photo.image !== shot[f] || photo.x || photo.y || photo.w !== CARD_SIZE[f].width || photo.size !== CARD_SIZE[f].height) faults.push(`${f}: the photo is not edge to edge`);
      if (c.width || c.height) faults.push(`${f}: the canvas keeps its memory`);
    }
    if (postcardFile('Buddha Courtyard', 'story') !== 'mvit-world-buddha-courtyard-story.png' || !/^mvit-world-[a-z0-9-]+-wide\.png$/.test(postcardFile('??', 'wide'))) faults.push('file name');
    check('postcard: a 1080x1920 Story and a 1920x1080 landscape PNG, the photo edge to edge, no border; the brand, the place, the name if wanted and the address stay in the safe zone for every place in both voices',
      faults.length === 0, [...new Set(faults)].slice(0, 6).join('; '));

    const png = new Blob(['x'], { type: 'image/png' });
    const send = async (touch: boolean) => {
      page.sheet.length = page.saved.length = 0;
      const how = await shareFile(png, 'card.png', '', touch);
      return `${how} sheet:${page.sheet.map((d) => Object.keys(d as object).join('+')).join()} saved:${page.saved.join()}`;
    };
    const got: string[] = [await send(true)];
    (page.phone as { answers: string }).answers = 'cancel';
    got.push(await send(true));
    (page.phone as { answers: string }).answers = 'refuse';
    got.push(await send(true));
    page.phone.takes = false;
    got.push(await send(true), await send(false));
    const preview = readFileSync('src/ui/selfie/PostcardPreview.tsx', 'utf8') + readFileSync('src/ui/selfie/postcardCard.ts', 'utf8') + readFileSync('src/core/selfie/capture.ts', 'utf8');
    check('postcard: a phone\'s share sheet gets the picture alone (so Instagram and WhatsApp are on it); cancelled, nothing is saved; refused or missing, the PNG downloads; no request leaves the device',
      got.join(' | ') === 'shared sheet:files saved: | cancelled sheet:files saved: | saved sheet:files saved:card.png | saved sheet: saved:card.png | saved sheet: saved:card.png' && !/fetch\(|https?:\/\//.test(preview),
      got.join(' | '));
  });

  // ---- 3. What can be played now: one list behind the rings, the dots, the map's list and the nudge
  {
    const faults: string[] = [];
    const now = playablesNow(true);
    const answers: Record<PlayableId, SpotAction | null> = { pens: 'pens', league: 'league', dodge: 'classroom', postcard: 'postcard', rush: 'rush', tree: null };
    if (now.map((p) => p.id).sort().join() !== 'dodge,league,pens,postcard,rush,tree' || playablesNow(false).some((p) => p.id === 'tree') || playablesNow(false).length !== 5) faults.push('the list');
    if (new Set(now.map((p) => p.colour)).size !== now.length) faults.push('two of one colour');
    for (const p of now) {
      if (answers[p.id] && spotNear(p.x, p.z) !== answers[p.id]) faults.push(`${p.id} answers with ${spotNear(p.x, p.z)}`);
      const go = travelTo(p);
      const d = Math.hypot(go.teleportPos[0] - p.x, go.teleportPos[2] - p.z);
      // set down beside it, looking at it (the League sets down where a match ends, facing the ground)
      const off = Math.atan2(Math.sin(go.teleportYaw! - Math.atan2(go.teleportPos[0] - p.x, go.teleportPos[2] - p.z)), Math.cos(go.teleportYaw! - Math.atan2(go.teleportPos[0] - p.x, go.teleportPos[2] - p.z)));
      if (d < 0.8 || d > 10 || (p.id !== 'league' && Math.abs(off) > 0.01)) faults.push(`${p.id} sets down ${d.toFixed(1)} away`);
      if (go.id !== detectDistrict(p.x, p.z).id) faults.push(`${p.id}: district`);
      for (const [v, t] of voices) if (!t.play.names[p.id]) faults.push(`${p.id} has no name in ${v}`);
    }
    const rings = createPlayableMesh(now.length);
    now.forEach((p, i) => rings.place(i, p, 0.06));
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    now.forEach((p, i) => {
      rings.mesh.getMatrixAt(i, m);
      rings.mesh.getColorAt(i, c);
      if (Math.hypot(m.elements[12] - p.x, m.elements[14] - p.z) > 1e-3 || m.elements[13] < 0.06 || `#${c.getHexString()}` !== p.colour) faults.push(`${p.id}: its ring is elsewhere`);
    });
    const tris = (rings.mesh.geometry.index!.count / 3) * now.length;
    const mat = rings.mesh.material as THREE.ShaderMaterial;
    if (rings.mesh.count !== now.length || Array.isArray(rings.mesh.material) || !mat.forceSinglePass || mat.depthWrite || rings.mesh.castShadow || tris > 1700) faults.push(`mesh: ${tris} triangles`);
    rings.dispose();
    // the maps: a dot each, in the ring's own colour and place; none on the minimap while a game has the player
    const ref = { current: { x: 0, y: 1, z: 20 } };
    const dots = (el: unknown) => {
      const tree = elements(el, ['PlayDots', 'Dot']);
      const g = tree.find((e) => e.props && 'data-plays' in e.props);
      const circles = g ? elements(g, ['Dot']).filter((e) => e.type === 'g' && e.props.transform && !('visibility' in e.props)).map((e) => `${String(e.props.transform)} ${String(elements(e, ['Dot']).find((q) => q.type === 'circle')?.props.fill)}`) : [];
      return { circles, buttons: tree.filter((e) => e.type === 'button' && e.props.className === 'map-play').length };
    };
    const wanted = now.map((p) => `translate(${p.x.toFixed(2)} ${p.z.toFixed(2)}) ${p.colour}`).join();
    const nothing = () => undefined;
    const mini = dots(MiniMap({ playerPosRef: ref, headingDeg: 0, session: null, plays: now, isTouchDevice: true, onOpen: nothing }));
    const busy = dots(MiniMap({ playerPosRef: ref, headingDeg: 0, session: {} as never, plays: now, isTouchDevice: true, onOpen: nothing }));
    const panel = dots(MapPanel({ playerPosRef: ref, headingDeg: 0, currentId: 'entrance', session: null, plays: now, onTravel: nothing, onClose: nothing }));
    if (mini.circles.join() !== wanted) faults.push(`minimap: ${mini.circles.length} dots`);
    if (busy.circles.length) faults.push('minimap dots during a game');
    if (panel.circles.join() !== wanted || panel.buttons !== now.length) faults.push(`map: ${panel.circles.length} dots, ${panel.buttons} rows`);
    check(`beacons: Pen Fight, 1v1 League, Bench Dodge, the Campus Ride, the postcard spot and (at Christmas) the tree each have a ring, a minimap dot, a map dot and a Play now row in one colour, at the very spot that answers; all rings are one draw call (${tris} triangles)`,
      faults.length === 0, faults.slice(0, 6).join('; '));
  }

  // ---- 4. The first visit's nudge
  {
    const now = playablesNow(true);
    const gate = pickNudge(0, 24, now, [], null);
    const near = nearestPlayable(0, 24, now)!;
    const friend = { id: 'f', name: 'Divya', x: 6, z: 30 };
    const withFriend = pickNudge(0, 24, now, [friend], null);
    const farFriend = pickNudge(0, 24, now, [{ ...friend, x: 80 }], null);
    // walking the line between two of them, the arrow turns once
    const [a, b] = [now.find((p) => p.id === 'dodge')!, now.find((p) => p.id === 'postcard')!];
    let was: NudgeTarget | null = null;
    let turns = 0;
    for (let i = 0; i <= 200; i++) {
      const k = i / 200;
      const wobble = i % 2 ? 0.4 : -0.4;
      const next: NudgeTarget | null = pickNudge(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k + wobble, [a, b], [], was);
      if (was && next && next.kind === 'play' && was.kind === 'play' && next.id !== was.id) turns++;
      was = next;
    }
    const app = readFileSync('src/App.tsx', 'utf8');
    const terms: Terms = [
      ['the nearest from the gate', gate?.kind === 'play' && gate.id === near.play.id && near.d < 30],
      ['a live player near', withFriend?.kind === 'person' && withFriend.name === 'Divya'],
      ['one far away', farFriend?.kind === 'play'],
      ['nothing to point at', pickNudge(0, 0, [], [], null) === null],
      ['no flicker', turns === 1],
      ['goes by itself', NUDGE.lasts <= 120 && NUDGE.after >= 1],
      ['once a device', /nudgeSeen\(\)/.test(app) && /markNudge\(\)/.test(app)],
    ];
    check('first visit: the nudge points to the nearest thing to play, or to a live player close by; it turns once between two, goes by itself and shows once a device', terms.every(([, ok]) => ok), failing(terms));
  }

  // ---- 5. PT Sir's cue: what he sees, the callouts, and the mute button
  {
    const brain = new PtSight();
    const states: PtSightState[] = [];
    const events: PtSightEvent[] = [];
    let walls = false;
    const run = (seconds: number, x: number, z: number, yaw = 0, chasing = true) => {
      for (let i = 0; i < Math.round(seconds * 10); i++) {
        events.push(...brain.tick({ dt: 0.1, chasing, px: 0, pz: 0, yaw, x, z, clear: () => !walls }));
        if (states[states.length - 1] !== brain.state) states.push(brain.state);
      }
    };
    run(0.5, 0, 10, 0, false);
    run(3, 0, 10);
    walls = true;
    run(0.2, 0, 10); // a pillar for a blink is not an escape
    walls = false;
    run(1, 0, 10);
    const blink = events.join();
    walls = true;
    run(6, 0, 10);
    walls = false;
    run(1, 0, 10);
    run(0.5, 0, 2.5);
    run(5, 0, 9); // his hand closed on air
    run(0.1, 0, 9, 0, false);
    const told = events.join();
    // round and round a pillar: the callouts keep their distance
    const busy = new PtSight();
    let calls = 0;
    for (let i = 0; i < 200; i++) calls += busy.tick({ dt: 0.1, chasing: true, px: 0, pz: 0, yaw: 0, x: 0, z: 10, clear: () => Math.floor(i / 6) % 2 === 0 }).filter((e) => e === 'lost-sight' || e === 'close-call').length;
    const cone: Terms = [
      ['ahead', inPtCone(0, 0, 0, 0, 20)],
      ['behind', !inPtCone(0, 0, 0, 0, -8)],
      ['beside', !inPtCone(0, 0, 0, 10, 0)],
      ['too far', !inPtCone(0, 0, 0, 0, PT_SIGHT.range + 1)],
      ['turned', inPtCone(5, 5, Math.PI / 2, 15, 5)],
      ['the short way round', inPtCone(0, 0, Math.PI, 0.2, -10)],
    ];
    const cue = readFileSync('src/ui/conduct/PtCue.tsx', 'utf8');
    const css = readFileSync('src/index.css', 'utf8');
    const look = (['spotted', 'seen', 'hidden'] as const).filter((s) => s === 'seen' || css.includes(`.pt-cue.is-${s}`) || cue.includes(`state === '${s}'`));
    const terms: Terms = [
      ['states', states.join() === 'off,spotted,seen,hidden,seen,off'],
      ['a blink says nothing', blink === 'spotted'],
      ['the callouts', told === 'spotted,lost-sight,seen-again,close-call'],
      ['a gap between callouts', calls >= 2 && calls <= Math.ceil(20 / PT_SIGHT.calloutGap)],
      ...cone,
      ['a look for each state', look.length === 3 && /is-\$\{state\}/.test(cue) && /if \(!on\) return null/.test(cue)],
      ['a new chase starts without the last one\'s line', /if \(e === 'spotted'\) \{\s*ptCallout\.set\(null\)/.test(readFileSync('src/App.tsx', 'utf8'))],
      ['the screen stays tappable', /\.pt-cue \{[^}]*pointer-events: none/.test(css.replace(/\r/g, ''))],
      ['words in both voices', voices.every(([, t]) => (['lost-sight', 'close-call'] as const).every((k) => t.pt.cue[k].title.length > 3 && t.pt.cue[k].title.length <= 26 && t.pt.cue[k].body.length > 3) && t.pt.warning.hidden.length > 3)],
    ];
    check('PT Sir: spotted, seen, hidden round a corner, seen again; "out of sight" and "that was close" once each and never more often than every 4.5 s; a blink behind a pillar is not an escape; his cone looks ahead only',
      terms.every(([, ok]) => ok), `${failing(terms)}${terms.every(([, ok]) => ok) ? '' : ` | ${states.join()} | ${told} | ${calls} calls`}`);

    // the new sounds on a fake sound card: heard with sound on, nothing at all with the mute button pressed
    let nodes = 0;
    const param = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    const node = () => {
      nodes++;
      const n: Record<string, unknown> = { gain: param, frequency: param, Q: param, start() {}, stop() {} };
      n.connect = () => n;
      return n;
    };
    const fake = { state: 'running', sampleRate: 100, currentTime: 0, destination: {}, createOscillator: node, createGain: node, createBiquadFilter: node, createBufferSource: node };
    const inner = sfx as unknown as { ctx: unknown; out: unknown; noise: unknown };
    const was = { ctx: inner.ctx, out: inner.out, noise: inner.noise, muted: muted.get() };
    Object.assign(inner, { ctx: fake, out: node(), noise: {} });
    const heard = (off: boolean, play: () => void) => {
      muted.set(off);
      nodes = 0;
      play();
      return nodes;
    };
    const sounds = [() => sfx.spotted(), () => sfx.slipAway()];
    const on = sounds.map((s) => heard(false, s));
    const off = sounds.map((s) => heard(true, s));
    Object.assign(inner, { ctx: was.ctx, out: was.out, noise: was.noise });
    muted.set(was.muted);
    check('PT Sir: the spotted sting and the slip-away are heard with sound on, and make no sound at all while the mute button is on', on.every((n) => n > 2) && off.every((n) => n === 0), `on ${on.join()}, muted ${off.join()}`);
  }

  // ---- 6. The landing screen and the first buttons, in both voices
  {
    const faults: string[] = [];
    for (const [v, t] of voices) {
      const first = [t.title.menu.enter, t.title.menu.league, t.title.menu.customize, t.title.menu.settings, t.title.menu.credits, t.postcard.camera, t.postcard.button, t.postcard.share, t.postcard.save, t.play.now, ...Object.values(t.play.names)];
      for (const s of first) if (s.length < 2 || s.length > 24 || /[[\]|]|\b(TODO|undefined)\b|—/.test(s)) faults.push(`${v}: "${s}"`);
    }
    if (COPY.local.play.now === COPY.general.play.now || COPY.local.postcard.share === COPY.general.postcard.share) faults.push('Local says it in the General voice');
    check('first buttons: the title menu, the camera and Play now are short, without brackets or bars, in both voices', faults.length === 0, faults.join('; '));
  }
}
