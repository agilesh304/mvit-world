/**
 * The daily autopilot (docs/DAILY_AUTOPILOT.md), played by `npm run verify` (scripts/verify-world.checks.tsx calls this): the day in India, the
 * bank that fills every board on any day, `/api/daily` and its edge copy, the season switches, the morning robot with a Supabase and news
 * feeds that live in this file (nothing here reaches the network), Instagram's browser and the postcard, and the places it is all shown.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import bankFile from '../src/core/data/dailyBank.json';
import {
  CONCEPT_SUBJECTS, DAILY_MAX, FIRST_EDITION, bankConcept, bankEdition, bankPack, conceptStamp, dailyText, editionNumber, editionStamp, istDate, packOf, readPack, safeUrl,
  type DailyBank, type DailyPack,
} from '../src/core/data/daily';
import { conceptIsNew, daily, editionIsNew, forgetDaily, markConceptSeen, markEditionSeen, refreshDaily, seenConcept, seenEdition } from '../src/core/data/dailyLive';
import { DAILY_KEEP_S, DAILY_RETRY_S, dailyKey, dailyReply } from '../functions/api/daily';
import { configReply, forgetConfig, readConfig } from '../functions/api/config';
import type { EdgeCache } from '../functions/api/votes';
import { requestedSeason, seasonModes, seasonOn, takeSeasonModes } from '../src/seasons/calendar';
import { AUTO_MODES, readSeasonModes, type SeasonModes } from '../src/seasons/modes';
import { seasonPlugin } from '../src/seasons/registry';
import { NyClock, readNyFlags } from '../src/seasons/newYear/schedule';
import { isPreviewHost, PRODUCTION_HOST } from '../src/core/net/host';
import { takeSiteConfig, topNotice } from '../src/core/net/siteConfig';
import { isInAppBrowser } from '../src/core/fullscreen';
import { postcardWays } from '../src/ui/selfie/PostcardPreview';
import { goldDashes, paperCards } from '../src/ui/daily/Newspaper';
import { TOAST_GAP, TOAST_MIN, toastSpot, type Box } from '../src/ui/toastSpot';
import { BRIEFING_GOAL } from '../src/core/data/progressRules';
import { CHIT_COUNT, chitOfDay, chitOrder } from '../src/core/presence/chit';
import { NEWS_SHEET } from '../src/core/world/textures';
import { COPY } from '../src/core/copy/dictionary';
import * as robot from './daily-autopilot.mjs';

type Check = (name: string, ok: boolean, detail?: string) => void;
const bank = bankFile as unknown as DailyBank;
const DAY = 86_400_000;
const ist = (iso: string) => Date.parse(`${iso}+05:30`);
const dayAfter = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const LIVE = `https://${PRODUCTION_HOST}`;
const ask = (host = LIVE, headers: Record<string, string> = { origin: host }) => new Request(`${host}/api/daily`, { headers });
const SB = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_TEST' };

/** Cloudflare's edge cache for one place, with a clock: an entry is gone after its max-age */
function fakeEdge(clock: () => number) {
  const kept = new Map<string, { body: string; until: number; age: number }>();
  const cache: EdgeCache = {
    match: async (r: Request) => {
      const e = kept.get(r.url);
      return e && clock() < e.until ? new Response(e.body) : undefined;
    },
    put: async (r: Request, res: Response) => {
      const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0);
      kept.set(r.url, { body: await res.text(), until: clock() + age * 1000, age });
    },
  } as unknown as EdgeCache;
  return { cache, kept };
}

export async function dailyChecks(check: Check): Promise<void> {
  // ================================================================ the day, and the bank behind every board
  {
    const edges = istDate(ist('2026-12-24T23:59:59')) === '2026-12-24' && istDate(ist('2026-12-25T00:00:00')) === '2026-12-25' && istDate(Date.UTC(2026, 11, 31, 18, 29, 59)) === '2026-12-31' && istDate(Date.UTC(2026, 11, 31, 18, 30)) === '2027-01-01';
    check('the daily pages turn at midnight in India (00:00 IST, 18:30 UTC), not on the phone\'s or the server\'s own date', edges && editionNumber(FIRST_EDITION) === 1 && editionNumber('2026-12-22') === 12);

    const faults: string[] = [];
    const ids = new Set<string>();
    const wide = (s: string) => Array.from(s).length;
    for (const c of bank.concepts) {
      if (ids.has(c.id)) faults.push(`${c.id} twice`);
      ids.add(c.id);
      if (!CONCEPT_SUBJECTS.includes(c.subject)) faults.push(`${c.id}: ${c.subject}`);
      if (!c.title || wide(c.title) > 40) faults.push(`${c.id}: title`);
      if (!c.summary || wide(c.summary) > 120) faults.push(`${c.id}: summary ${wide(c.summary)}`);
      if (!c.tip || wide(c.tip) > 110) faults.push(`${c.id}: tip ${wide(c.tip)}`);
      if (c.code && wide(c.code) > 60) faults.push(`${c.id}: code`);
    }
    for (const e of [...bank.editions, ...bank.dated]) {
      if (ids.has(e.id)) faults.push(`${e.id} twice`);
      ids.add(e.id);
      if (!e.headline || wide(e.headline) > 60 || !e.subhead || wide(e.subhead) > DAILY_MAX.subhead || !e.note || wide(e.note) > DAILY_MAX.note || !e.mood || wide(e.mood) > DAILY_MAX.mood) faults.push(`${e.id}: a part missing or too long`);
    }
    for (const b of bank.bytes) if (!b.text || wide(b.text) > DAILY_MAX.byte || !b.source || wide(b.source) > DAILY_MAX.source || b.url) faults.push(`byte: ${b.text.slice(0, 30)}`);
    if (new Set(bank.bytes.map((b) => b.text)).size !== bank.bytes.length) faults.push('a byte twice');
    if (CONCEPT_SUBJECTS.some((s) => bank.concepts.filter((c) => c.subject === s).length < 7)) faults.push('a subject has too few');
    check('the bank: 60 or more B.Tech concepts over the eight subjects, 30 or more campus editions, dated ones and tech tips, each whole and short enough for the wall and the poster',
      faults.length === 0 && bank.concepts.length >= 60 && bank.editions.length >= 30 && bank.bytes.length >= 45, faults.slice(0, 4).join('; ') || `${bank.concepts.length} concepts, ${bank.editions.length} editions and ${bank.dated.length} dated, ${bank.bytes.length} tips`);

    // two years, day by day: something whole every day, the same twice, no concept again before all the others, neighbours differ
    const off: string[] = [];
    const last = new Map<string, number>();
    let closest = Infinity;
    for (let i = 0; i < 760; i++) {
      const day = dayAfter('2026-12-20', i);
      const p = bankPack(bank, day);
      if (JSON.stringify(readPack(JSON.parse(JSON.stringify(p)))) !== JSON.stringify(p)) off.push(`${day}: not whole`);
      if (JSON.stringify(bankPack(bank, day)) !== JSON.stringify(p)) off.push(`${day}: not the same twice`);
      if (last.has(p.concept.title)) closest = Math.min(closest, i - last.get(p.concept.title)!);
      last.set(p.concept.title, i);
      if (bankEdition(bank, dayAfter(day, 1)).headline === p.edition.headline) off.push(`${day}: the same headline tomorrow`);
      if (new Set(p.edition.bytes.map((b) => b.source)).size !== 3) off.push(`${day}: three tips of a kind`);
    }
    const xmas = bankEdition(bank, '2026-12-25');
    const ny = bankEdition(bank, '2027-01-01');
    check('without Supabase every day of two years has a whole edition and concept, picked by the date alone (the same on every phone), no concept twice within two months, and Christmas and New Year have their own front pages',
      off.length === 0 && closest >= 62 && bank.dated.some((d) => d.on === '12-25' && d.headline === xmas.headline) && bank.dated.some((d) => d.on === '01-01' && d.headline === ny.headline),
      off.slice(0, 3).join('; ') || `a concept comes back after ${closest} days; Dec 25: "${xmas.headline}"`);
  }

  // ================================================================ /api/daily
  {
    const faults: string[] = [];
    let t = ist('2026-12-24T23:50:00');
    const clock = () => t;
    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    let answer: unknown = null;
    let status = 200;
    const sb = (async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: String(init.body) });
      return new Response(JSON.stringify(answer), { status });
    }) as unknown as typeof fetch;
    const read = async (r: Response) => ({ from: r.headers.get('x-daily-cache'), status: r.status, pack: (await r.json()) as DailyPack });

    // not set up: the bank's page for the day, kept a minute only
    const e1 = fakeEdge(clock);
    const none = await read(await dailyReply(ask(), {}, sb, e1.cache, clock));
    if (none.status !== 200 || none.from !== 'MISS' || JSON.stringify(none.pack) !== JSON.stringify(bankPack(bank, '2026-12-24'))) faults.push('without Supabase');
    if (calls.length !== 0 || [...e1.kept.values()][0].age !== DAILY_RETRY_S) faults.push('without Supabase it is kept too long');
    // down, not migrated, nonsense, no row for today: never blank
    for (const [name, code, body] of [['down', 503, {}], ['not migrated', 404, { message: 'no function' }], ['nonsense', 200, 'hello'], ['no row', 200, { edition: null, concept: null, notices: [] }], ['half a row', 200, { edition: { edition_date: '2026-12-24', headline: '  ' }, concept: { concept_date: '2026-12-24', title: 'x', summary: '' }, notices: 7 }], ['yesterday\'s row', 200, { edition: { edition_date: '2026-12-23', headline: 'Old' } }]] as const) {
      answer = body;
      status = code;
      const r = await read(await dailyReply(ask(), SB, sb, fakeEdge(clock).cache, clock));
      if (r.status !== 200 || r.pack.edition.headline !== bankEdition(bank, '2026-12-24').headline || r.pack.concept.title !== bankConcept(bank, '2026-12-24').title || r.pack.edition.bytes.length !== 3) faults.push(name);
    }
    // live rows: MISS, then HIT for 15 minutes with one question to Supabase, then asked again; the date turns at midnight whatever is kept
    status = 200;
    answer = {
      edition: { edition_date: '2026-12-24', edition_no: 14, headline: 'Bus 7 leaves at 4:15 today', subhead: 'From the main gate', campus_note: 'Tell your friends', tech_bytes: ['typed on a phone', { text: 'A headline', source: 'DEV', url: 'https://dev.to/x' }, { text: 'Bad link', source: 'DEV', url: 'javascript:alert(1)' }], mood_tag: 'Breaking', is_manual: true, robot_at: 'secret-ish' },
      concept: { concept_date: '2026-12-24', title: 'My concept', subject: 'OS', summary: 'Two lines', exam_tip: 'Tip', code_or_formula: 'x = 1' },
      notices: [{ id: 3, message: 'Hall tickets are out', place: 'both' }, { id: 2, message: 'Top line only', place: 'top' }, { id: 1, message: 'Lost: one blue umbrella', place: 'board' }],
    };
    calls.length = 0;
    const e2 = fakeEdge(clock);
    const first = await read(await dailyReply(ask(), SB, sb, e2.cache, clock));
    t += 5 * 60_000;
    const second = await read(await dailyReply(ask(), SB, sb, e2.cache, clock));
    const asked = calls.length;
    const p = first.pack;
    if (first.from !== 'MISS' || second.from !== 'HIT' || asked !== 1 || JSON.stringify(second.pack) !== JSON.stringify(p)) faults.push('HIT and MISS');
    if (p.edition.headline !== 'Bus 7 leaves at 4:15 today' || p.edition.number !== 14 || p.from.edition !== 'live' || p.concept.title !== 'My concept' || p.concept.subject !== 'OS') faults.push('the live row');
    if (p.edition.bytes[0].text !== 'typed on a phone' || p.edition.bytes[1].url !== 'https://dev.to/x' || p.edition.bytes[2].url !== undefined) faults.push('tech bytes');
    if (p.notices.map((n) => n.id).join() !== '3,1') faults.push('notices by place');
    if (/robot_at|is_manual|secret/.test(JSON.stringify(p))) faults.push('a column that is not for players');
    if (!calls[0].url.endsWith('/rest/v1/rpc/daily_read') || calls[0].body !== '{"p_day":"2026-12-24"}' || calls[0].headers.apikey !== 'sb_secret_TEST' || 'authorization' in calls[0].headers) faults.push('the question to Supabase');
    t = ist('2026-12-25T00:00:01');
    const turned = await read(await dailyReply(ask(), SB, sb, e2.cache, clock));
    if (turned.from !== 'MISS' || turned.pack.day !== '2026-12-25' || turned.pack.edition.headline !== bankEdition(bank, '2026-12-25').headline) faults.push('midnight');
    t += DAILY_KEEP_S * 1000 + 1;
    calls.length = 0;
    if ((await read(await dailyReply(ask(), SB, sb, e2.cache, clock))).from !== 'MISS' || calls.length !== 1) faults.push('after 15 minutes');
    // another site, a preview's own copy, a broken cache
    if ((await dailyReply(ask(LIVE, { origin: 'https://evil.example' }), SB, sb, e2.cache, clock)).status !== 403 || (await dailyReply(ask(LIVE, {}), SB, sb, e2.cache, clock)).status !== 403) faults.push('a foreign page');
    if (dailyKey(ask(), '2026-12-25').url === dailyKey(ask('https://feat-autopilot.mvit-world.pages.dev'), '2026-12-25').url) faults.push('a preview shares Production\'s copy');
    const broken = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); } } as unknown as EdgeCache;
    if ((await dailyReply(ask(), SB, sb, broken, clock)).status !== 200) faults.push('a broken cache');
    check('/api/daily answers for today in India: Supabase\'s rows when they are there (MISS, then HIT for 15 minutes with one question asked), and the bank\'s page for whatever is missing, down, half filled or not yet migrated; never blank, nothing private in it',
      faults.length === 0 && DAILY_KEEP_S === 900, faults.join('; ') || `kept ${DAILY_KEEP_S / 60} min, ${DAILY_RETRY_S} s without Supabase`);

    const text = dailyText('  Hall\u200b tickets\n are \u202eout ', 90) === 'Hall tickets are out' && Array.from(dailyText('word '.repeat(60), 90)).length <= 90 && dailyText(5, 10) === '' && safeUrl('http://x.com') === undefined && safeUrl('https://a:b@x.com') === undefined;
    const typo = packOf({ edition: { edition_date: '2026-12-24', headline: 'H', tech_bytes: 'oops' } }, bank, '2026-12-24');
    check('what is typed on a phone comes out clean: one line, cut at a word, hidden characters gone, only https links; an empty or odd cell is filled from the bank', text && typo.edition.headline === 'H' && typo.edition.bytes.length === 3);
  }

  // ================================================================ the page: bank first, then the live pack; the NEW dots
  {
    const real = globalThis.fetch;
    const faults: string[] = [];
    const now = ist('2026-12-22T09:00:00');
    let reply: () => Response = () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } });
    const urls: string[] = [];
    globalThis.fetch = (async (u: string) => { urls.push(String(u)); return reply(); }) as unknown as typeof fetch;
    try {
      forgetDaily();
      await refreshDaily(null, now);
      if (JSON.stringify(daily.get()) !== JSON.stringify(bankPack(bank, '2026-12-22'))) faults.push('an HTML answer blanks the boards');
      const live: DailyPack = { ...bankPack(bank, '2026-12-22'), from: { edition: 'live', concept: 'live' } };
      live.edition = { ...live.edition, headline: 'Live headline' };
      reply = () => Response.json(live);
      await refreshDaily(null, now + 5_000);
      if (urls.length !== 1) faults.push('it asks again at once');
      await refreshDaily(null, now + 61_000);
      if (daily.get()?.edition.headline !== 'Live headline') faults.push('the live pack is not shown');
      await refreshDaily(null, now + 5 * 60_000);
      if (urls.length !== 2) faults.push('it asks more often than every ten minutes');
      // the dots: up until read, up again when either changes
      seenEdition.set('');
      seenConcept.set('');
      const p = daily.get()!;
      const before = editionIsNew(p, seenEdition.get()) && conceptIsNew(p, seenConcept.get());
      markEditionSeen();
      const paperOnly = !editionIsNew(p, seenEdition.get()) && conceptIsNew(p, seenConcept.get());
      markConceptSeen();
      const none = !conceptIsNew(p, seenConcept.get()) && seenConcept.get() === conceptStamp(p.concept) && seenEdition.get() === editionStamp(p.edition);
      const edited = editionIsNew({ ...p, edition: { ...p.edition, headline: 'Changed at noon' } }, seenEdition.get());
      const tomorrow = editionIsNew(bankPack(bank, '2026-12-23'), seenEdition.get()) && conceptIsNew(bankPack(bank, '2026-12-23'), seenConcept.get());
      if (!(before && paperOnly && none && edited && tomorrow)) faults.push('the NEW dots');
      reply = () => { throw new Error('offline'); };
      await refreshDaily(null, ist('2026-12-23T00:00:30'));
      if (daily.get()?.day !== '2026-12-23') faults.push('offline at midnight');
      if (urls.some((u) => u !== '/api/daily')) faults.push(`asked ${urls.join(', ')}`);
    } finally {
      globalThis.fetch = real;
      forgetDaily();
      seenEdition.set('');
      seenConcept.set('');
    }
    check('on the phone the bank is up at once, /api/daily\'s page replaces it, an odd or failed answer changes nothing, the page turns at midnight even offline; the NEW dot stays until that day\'s page is opened on this device', faults.length === 0, faults.join('; '));

    // the paper: four pages, all of the day; its dashes
    const pages = (d: string) => paperCards(bankPack(bank, d));
    const ids = (d: string) => pages(d).map((c) => c.id).join();
    const four = pages('2026-12-22');
    const reads = four.slice(0, BRIEFING_GOAL).map((c) => c.id);
    const dashes = goldDashes(four, reads.slice(0, 2), false).join() === 'true,true,false,false' && goldDashes(four, reads, true).every(Boolean) && goldDashes(four, ['2026-12-11-ergo'], false).every((g) => !g);
    const paperSrc = ['src/ui/daily/Newspaper.tsx', 'src/ui/daily/BackPage.tsx', 'src/core/data/newsFeed.ts', 'src/core/data/backPage.json'].map((f) => readFileSync(f, 'utf8')).join('\n');
    check('the paper is four pages, every one of the day\'s own: the campus lead, three tech bytes, the concept, the back page; no old article is left; the first three make the briefing, and once it is done no dash stays grey',
      ['2026-12-22', '2027-03-01'].every((d) => ids(d) === `${d}-front,${d}-bytes,${d}-concept,${d}-back`) && paperCards(null).length === 0 && BRIEFING_GOAL === 3 && dashes && !/2026-12-11|stories|StoryCard|long read/i.test(paperSrc) && !existsSync('src/core/data/editions.json'), ids('2026-12-22'));

    // a toast never lies on what is open: on every phone and laptop, beside a drawer on either side, a sheet, a small card; it waits under a full window
    {
      const wrong: string[] = [];
      const touch = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const box = (left: number, top: number, w: number, h: number): Box => ({ left, top, right: left + w, bottom: top + h });
      for (const [W, H, side] of [[844, 390, 48], [800, 360, 8], [667, 375, 8], [932, 430, 59], [390, 844, 12], [360, 640, 12], [1280, 800, 12], [1920, 1080, 12]] as const) {
        const upright = H > W;
        const w = Math.min(W * 0.88, 340);
        const top = upright ? 198 : 60;
        const usual = box((W - w) / 2, top, w, 76);
        const room = { left: side, right: W - side, top: 60, bottom: H - 12 };
        // the paper's width as index.css has it (.tac-daily): 44vw held to 340-400 on a phone on its side, 500 on a laptop
        const drawer = upright ? W : H < 520 ? Math.min(400, Math.max(340, W * 0.44)) : 500;
        const cases: Array<[string, Box[], 'free' | 'moves' | 'waits' | 'any']> = [
          ['nothing open', [], 'free'],
          ['the paper', [upright ? box(0, Math.max(0, H - 552), W, Math.min(552, H)) : box(W - side - drawer, 8, drawer, H - 16)], upright ? 'any' : W >= 1900 ? 'free' : 'moves'],
          ['a card on the left', [box(side, 8, upright ? 200 : drawer, H - 16)], 'any'],
          ['a card on both sides', [box(side, 8, W * 0.3, H - 16), box(W * 0.7 - side, 8, W * 0.3, H - 16)], 'any'],
          ['a bar under the strip', [box((W - w) / 2, 60, w, top + 10)], 'any'],
          ['a full window', [box(4, 4, W - 8, H - 8)], 'waits'],
        ];
        for (const [name, open, want] of cases) {
          const spot = toastSpot(usual, room, open);
          const got = spot === null ? 'waits' : spot === usual ? 'free' : 'moves';
          if (want !== 'any' && got !== want) wrong.push(`${W}x${H} ${name}: ${got}, not ${want}`);
          if (!spot) continue;
          if (open.some((o) => touch(spot, o))) wrong.push(`${W}x${H} ${name}: on it`);
          if (spot !== usual && (spot.left < room.left || spot.right > room.right || spot.top < room.top || spot.bottom > room.bottom || spot.right - spot.left < TOAST_MIN)) wrong.push(`${W}x${H} ${name}: off the screen or too narrow`);
        }
      }
      const css = readFileSync('src/index.css', 'utf8');
      const toasts = readFileSync('src/ui/Toasts.tsx', 'utf8');
      const whole = !/truncate|line-clamp/.test(toasts) && !/\.toast-compact \.toast-body/.test(css) && /\.toast-compact \{[^}]*overflow-wrap: break-word;/.test(css);
      const held = /!wait && toasts\[0\] &&/.test(toasts) && /useLayoutEffect\(\(\) => \{\s*if \(saying/.test(toasts);
      check('a toast never lies on an open window, drawer or card and never loses its end: beside it where the screen is free, over or under it where that is, and under a window that has the whole screen it waits until that is closed',
        wrong.length === 0 && whole && held && TOAST_GAP >= 8, wrong.slice(0, 4).join('; '));

      // More below: a strip of its own, gone at the end and when all of it fits
      const area = readFileSync('src/ui/ScrollArea.tsx', 'utf8');
      const strip = Number(/\.scroll-more \{\s*--cue: (\d+)px;/.exec(css)?.[1]);
      const cue = Number(/\.scroll-cue \{[^}]*height: (\d+)px;/.exec(css)?.[1]);
      check('More below never covers a line: the text has faded out before the strip that is the button\'s own, and both are gone at the end or when all of it fits',
        strip >= 36 && strip === cue && /mask-image: linear-gradient\(to top, transparent var\(--cue\)/.test(css) && /\{more && \(/.test(area) && /scrollHeight - el\.clientHeight - el\.scrollTop > END_PX/.test(area), `${strip} px strip, ${cue} px cue`);
    }

    const days = Array.from({ length: CHIT_COUNT }, (_, i) => dayAfter('2026-12-01', i));
    check('the tree\'s fortunes turn by the date in India too: one fortune of the day for the whole campus, another tomorrow, every one of them once before any comes back',
      new Set(days.map(chitOfDay)).size === CHIT_COUNT && days.every((d) => chitOrder(d)[0] === chitOfDay(d) && new Set(chitOrder(d)).size === CHIT_COUNT) && chitOrder(days[0]).join() === chitOrder(days[0]).join() && chitOrder(days[0]).join() !== chitOrder(days[1]).join());
  }

  // ================================================================ the seasons: by the calendar, by the switch
  {
    const at = (iso: string) => new Date(ist(iso));
    const byDate: Array<[string, string]> = [
      ['2026-12-23T00:00:00', 'christmas'], ['2026-12-25T12:00:00', 'christmas'], ['2026-12-29T23:59:59', 'christmas'], ['2026-12-30T00:00:00', 'newyear'], ['2026-12-31T23:59:59', 'newyear'],
      ['2027-01-01T00:00:00', 'newyear'], ['2027-01-02T23:59:59', 'newyear'], ['2027-01-03T00:00:00', 'default'], ['2027-01-14T09:00:00', 'pongal'], ['2027-01-19T00:00:00', 'default'], ['2027-12-30T00:00:00', 'newyear'],
    ];
    const wrong = byDate.filter(([t, want]) => seasonOn(at(t)) !== want).map(([t, want]) => `${t}: ${seasonOn(at(t))}, not ${want}`);
    const m = (o: Partial<SeasonModes>): SeasonModes => ({ ...AUTO_MODES, ...o });
    const held = seasonOn(at('2027-02-10T12:00:00'), m({ newyear: 'on' })) === 'newyear' && seasonOn(at('2026-12-25T12:00:00'), m({ christmas: 'off' })) === 'default' && seasonOn(at('2026-12-31T12:00:00'), m({ newyear: 'off' })) === 'default' &&
      seasonOn(at('2026-12-31T12:00:00'), m({ christmas: 'on' })) === 'christmas' && seasonOn(at('2027-01-10T12:00:00'), m({ christmas: 'on' })) === 'christmas';
    const clock = (mode: 'auto' | 'on' | 'off', t: string, q = '', preview = false) => new NyClock(readNyFlags(q, preview), ist(t)).at(ist(t), mode).live;
    const party = !clock('auto', '2026-12-29T23:00:00') && clock('auto', '2026-12-30T00:00:01') && !clock('auto', '2027-01-03T00:00:00') && clock('on', '2027-02-10T20:00:00') && !clock('off', '2026-12-31T20:00:00');
    check('the campus changes by itself in India\'s time: Christmas on Dec 25 and to the end of Dec 29, New Year asleep Dec 23 to 29, on from Dec 30 00:00 to Jan 2 23:59, off on Jan 3; Supabase\'s switch holds any of them on or off',
      wrong.length === 0 && held && party && seasonPlugin('newyear').id === 'newyear' && !!seasonPlugin('newyear').PropsLayer && seasonPlugin('pongal').id === 'pongal' && !!seasonPlugin('pongal').PropsLayer, wrong.join('; ') || (held ? '' : 'the switches'));

    // ?newyear=1 is for Preview and local hosts
    const july = at('2026-07-09T12:00:00');
    const flags = requestedSeason('?newyear=1', july, AUTO_MODES, true) === 'newyear' && requestedSeason('?newyear=1', july, AUTO_MODES, false) === 'default' && requestedSeason('?season=newyear', july, AUTO_MODES, false) === 'default' &&
      requestedSeason('?nycountdown=1', at('2026-12-25T12:00:00'), AUTO_MODES, false) === 'christmas' && requestedSeason('?newyear=1', at('2026-12-31T12:00:00'), AUTO_MODES, false) === 'newyear' && !clock('auto', '2026-12-25T20:00:00', '?newyear=1') && clock('auto', '2026-12-25T20:00:00', '?newyear=1', true);
    const hosts = !isPreviewHost(PRODUCTION_HOST) && ['localhost', 'feat-autopilot.mvit-world.pages.dev', 'preview.mvit-world.pages.dev'].every((h) => isPreviewHost(h));
    check('?newyear=1 shows the party early on Preview and local pages only; on the live site the address changes nothing', flags && hosts);

    // /api/config carries the switches and the top line; the page keeps them, and an outage changes nothing
    const faults: string[] = [];
    let flagsAnswer: unknown = { seasons: { christmas: 'off', newyear: 'on', pongal: 'maybe', evil: 'on' }, notice: { id: 9, message: 'College closed on Friday' } };
    const sb = (async (url: string) => new Response(JSON.stringify(String(url).endsWith('campus_flags_read') ? flagsAnswer : { chat: { enabled: false } }), { status: flagsAnswer === undefined ? 404 : 200 })) as unknown as typeof fetch;
    const cfg = async () => {
      forgetConfig();
      return (await configReply(new Request(`${LIVE}/api/config`, { headers: { origin: LIVE } }), SB, sb)).json();
    };
    const on = await cfg();
    if (JSON.stringify(on) !== '{"chat":{"enabled":false},"seasons":{"christmas":"off","newyear":"on","pongal":"auto"},"notice":{"id":"9","text":"College closed on Friday"}}') faults.push(`config ${JSON.stringify(on)}`);
    if (JSON.stringify(readConfig({ chat: { enabled: true } }, 'x')) !== '{"chat":{"enabled":true},"seasons":null,"notice":null}') faults.push('odd flags');
    takeSiteConfig(on);
    if (seasonModes.get().newyear !== 'on' || topNotice.get()?.text !== 'College closed on Friday') faults.push('the page did not take them');
    flagsAnswer = null;
    takeSiteConfig(await cfg());
    takeSiteConfig(null);
    if (seasonModes.get().newyear !== 'on' || topNotice.get() === null) faults.push('an outage ends an event');
    takeSiteConfig({ seasons: { christmas: 'auto', newyear: 'auto', pongal: 'auto' }, notice: null });
    if (seasonModes.get().newyear !== 'auto' || topNotice.get() !== null) faults.push('it cannot be switched back');
    takeSeasonModes(AUTO_MODES);
    forgetConfig();
    if (JSON.stringify(readSeasonModes(null)) !== JSON.stringify(AUTO_MODES)) faults.push('modes');
    check('/api/config also says which seasons are held on or off and the newest announcement; the page follows within a minute, a typo counts as auto, and an outage never ends an event', faults.length === 0, faults.join('; '));
  }

  // ================================================================ the morning robot
  {
    const faults: string[] = [];
    for (let i = 0; i < 420; i++) {
      const day = dayAfter('2026-12-20', i);
      const p = bankPack(bank, day);
      if (robot.bankEdition(bank, day).headline !== p.edition.headline || robot.pickConcept(bank, day, []).title !== p.concept.title || JSON.stringify(robot.bankBytes(bank, day)) !== JSON.stringify(p.edition.bytes)) faults.push(`${day}: the robot and the site disagree`);
    }
    if (robot.istDate(ist('2026-12-25T00:00:00')) !== '2026-12-25') faults.push('the robot\'s date');
    // two and a half years of mornings, some with a concept typed by hand: none comes back within two months
    const used: Array<{ concept_date: string; concept_id: string | null }> = [];
    let least = Infinity;
    for (let i = 0; i < 900; i++) {
      const day = dayAfter('2026-12-22', i);
      if (i % 11 === 5) { used.push({ concept_date: day, concept_id: null }); continue; }
      const c = robot.pickConcept(bank, day, used.slice(-100));
      const before = [...used].reverse().find((u) => u.concept_id === c.id);
      if (before) least = Math.min(least, (Date.parse(day) - Date.parse(before.concept_date)) / DAY);
      used.push({ concept_date: day, concept_id: c.id });
    }
    if (least < 60) faults.push(`a concept after ${least} days`);
    check('the robot reads the same bank as the site and picks the same page for the same day, and no concept comes back within two months', faults.length === 0, faults.slice(0, 3).join('; ') || `900 mornings, the soonest after ${least} days`);

    const bad = ['Ask HN: What are you working on?', 'Show HN: I made a compiler in Rust', 'The f***ing state of JavaScript @home', 'Trump signs executive order on AI chips', 'Man killed by a self-driving robot', 'A bank holiday in Slovenia', 'WHY RUST IS THE BEST LANGUAGE', 'Rust', 'A history of the Linux kernel (2009)', '人工智能 and the new AI models of today', 'Who wants to be hired? (python)', 'Fuck this python compiler', `Python ${'very '.repeat(30)}long`, 'Sex and the open source developer', 'Python tips!!! Read this now'];
    const good = ['SQLite is all you need for most web apps', 'How the Linux kernel schedules your threads', 'A tiny GPU written in 200 lines of Python', 'ISRO tests a new rocket engine for reuse', 'What every developer should learn about DNS'];
    const passed = bad.filter((t) => robot.titleFault(robot.cleanTitle(t), 2026) === null);
    const stopped = good.filter((t) => robot.titleFault(robot.cleanTitle(t), 2026) !== null);
    const clean = robot.cleanTitle('  C &amp; C++: a <b>tale</b> \u{1F680}\u200b [pdf]') === 'C & C++: a tale';
    const dup = robot.goodHeadlines([{ title: good[0], url: 'https://a.dev/1', source: 'X' }, { title: `${good[0]}!`, url: 'https://a.dev/2', source: 'X' }, { title: good[1], url: 'http://plain.example', source: 'X' }, { title: good[2], url: 'javascript:alert(1)', source: 'X' }], new Set(), 2026);
    check('headlines are cleaned and sifted: tech and science only, nothing abusive, violent, political or adult, no Ask/Show threads, old, shouting or over-long titles, no repeats, https links only', passed.length === 0 && stopped.length === 0 && clean && dup.length === 1, [...passed, ...stopped].join('; ') || `${bad.length} refused, ${good.length} let through`);
  }
  {
    // a Supabase in memory that answers PostgREST's way, and feeds that work or fail
    type Row = Record<string, unknown>;
    const world = (editions: Row[], concepts: Row[], feeds: 'up' | 'down') => {
      const tables: Record<string, Row[]> = { daily_editions: editions, daily_concepts: concepts };
      const log: Array<{ method: string; url: string; headers: Record<string, string> }> = [];
      const fetcher = (async (url: string, init: RequestInit = {}) => {
        const u = new URL(url);
        const method = init.method ?? 'GET';
        log.push({ method, url, headers: init.headers as Record<string, string> });
        if (u.hostname !== 'proj.supabase.co') {
          if (feeds === 'down') throw new Error('getaddrinfo ENOTFOUND');
          if (u.pathname.endsWith('/topstories.json')) return Response.json([1, 2, 3, 4]);
          const item = /item\/(\d)\.json/.exec(u.pathname);
          if (item) return Response.json([{}, { type: 'story', title: 'SQLite is all you need for most web apps', url: 'https://a.dev/1', score: 300 }, { type: 'story', title: 'Man killed by a self-driving robot', url: 'https://a.dev/2', score: 900 }, { type: 'story', title: 'How the Linux kernel schedules your threads', url: 'https://a.dev/3', score: 200 }, { type: 'job', title: 'x' }][Number(item[1])]);
          return Response.json([{ title: 'What every developer should learn about DNS', url: 'https://dev.to/a/dns', positive_reactions_count: 40 }]);
        }
        const table = u.pathname.split('/').pop()!;
        const column = table === 'daily_editions' ? 'edition_date' : 'concept_date';
        const rows = tables[table];
        if (method === 'GET') {
          const [from, to] = u.searchParams.getAll(column).map((v) => v.slice(4));
          return Response.json(rows.filter((r) => String(r[column]) >= from && String(r[column]) <= to));
        }
        const body = JSON.parse(String(init.body)) as Row | Row[];
        if (method === 'PATCH') {
          const hit = rows.filter((r) => r[column] === u.searchParams.get(column)!.slice(3) && (u.searchParams.get('is_manual') !== 'is.false' || r.is_manual === false));
          for (const r of hit) Object.assign(r, body);
          return Response.json(hit);
        }
        const added = (body as Row[]).filter((r) => !rows.some((o) => o[column] === r[column]));
        rows.push(...added);
        return Response.json(added, { status: 201 });
      }) as unknown as typeof fetch;
      return { tables, log, fetcher };
    };
    const env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_DO_NOT_PRINT' };
    const now = ist('2026-12-24T06:00:00');
    const faults: string[] = [];
    const said: string[] = [];
    const go = (w: ReturnType<typeof world>, argv: string[] = [], at = now) => robot.run({ argv, env, bank, fetcher: w.fetcher, now: at, log: (s: string) => said.push(s) });

    const fresh = world([], [], 'up');
    await go(fresh);
    const [e0, e1] = fresh.tables.daily_editions as Array<{ edition_date: string; is_manual: boolean; edition_no: number; tech_bytes: Array<{ text: string; source: string }> }>;
    if (e0?.edition_date !== '2026-12-24' || e1?.edition_date !== '2026-12-25' || e0.is_manual || e0.edition_no !== 14 || e0.tech_bytes.map((b) => b.source).join() !== 'Hacker News,Hacker News,DEV' || e0.tech_bytes.some((b) => /killed/.test(b.text)) || fresh.tables.daily_concepts.length !== 2) faults.push('an empty table');
    const asSite = packOf({ edition: e0, concept: fresh.tables.daily_concepts[0], notices: [] }, bank, '2026-12-24');
    if (asSite.from.edition !== 'live' || asSite.from.concept !== 'live' || asSite.edition.bytes.some((b) => !b.url)) faults.push('the site cannot read the robot\'s rows');
    // the button again at noon: today's lines are refreshed, the concept stays
    const conceptWas = JSON.stringify(fresh.tables.daily_concepts.map((c) => c.concept_id));
    await go(fresh, [], now + 6 * 3600e3);
    if (fresh.tables.daily_editions.length !== 2 || JSON.stringify(fresh.tables.daily_concepts.map((c) => c.concept_id)) !== conceptWas) faults.push('a second run');
    await go(fresh, [], now + DAY);
    if (fresh.tables.daily_editions.length !== 3 || fresh.tables.daily_concepts.length !== 3 || new Set(fresh.tables.daily_concepts.map((c) => c.concept_id)).size !== 3) faults.push('the next morning');
    check('the robot writes today\'s edition (two Hacker News lines and one from DEV, sifted) and concept, and tomorrow\'s in advance; run again it refreshes, never doubles, and the concept stays', faults.length === 0, faults.join('; '));

    // manual posts: nothing of them changes, even one posted while the robot is at work
    const mine = () => ({ edition_date: '2026-12-24', headline: 'Bus 7 leaves at 4:15 today', is_manual: true, tech_bytes: [] });
    const myConcept = () => ({ concept_date: '2026-12-25', title: 'Mine', is_manual: true, concept_id: null });
    const hand = world([mine()], [myConcept()], 'down');
    await go(hand);
    const race = world([], [], 'down');
    const slow = robot.restClient(env, race.fetcher);
    race.tables.daily_editions.push(mine());
    const put = await slow.put('daily_editions', 'edition_date', { edition_date: '2026-12-24', headline: 'robot', is_manual: false });
    const manualOk = JSON.stringify(hand.tables.daily_editions.find((r) => r.edition_date === '2026-12-24')) === JSON.stringify(mine()) && JSON.stringify(hand.tables.daily_concepts.find((r) => r.concept_date === '2026-12-25')) === JSON.stringify(myConcept()) &&
      hand.tables.daily_editions.length === 2 && hand.tables.daily_concepts.length === 2 && put === 'left alone' && JSON.stringify(race.tables.daily_editions) === JSON.stringify([mine()]);
    const tips = (hand.tables.daily_editions.find((r) => r.edition_date === '2026-12-25') as { tech_bytes: unknown[] }).tech_bytes.length === 3;
    check('a row marked is_manual is never touched, today\'s or tomorrow\'s, not even one posted while the robot is writing; with both news feeds down it goes on with the bank\'s tips', manualOk && tips);

    // the key: only in the header, never in a line it prints or an error; missing or refused: it fails so that GitHub writes a mail
    const keyOnly = hand.log.filter((l) => l.url.includes('supabase')).every((l) => l.headers.apikey === env.SUPABASE_SERVICE_ROLE_KEY && !('authorization' in l.headers) && !l.url.includes('sb_secret')) && hand.log.filter((l) => !l.url.includes('supabase')).every((l) => !JSON.stringify(l).includes('sb_secret') && !/mvit/i.test(JSON.stringify(l)));
    const jwt = world([], [], 'down');
    await robot.restClient({ ...env, SUPABASE_SERVICE_ROLE_KEY: 'eyJ.a.b' }, jwt.fetcher).read('2026-12-24');
    const old = jwt.log.every((l) => l.headers.authorization === 'Bearer eyJ.a.b');
    const errors: string[] = [];
    for (const e of [{}, { SUPABASE_URL: 'https://evil.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_DO_NOT_PRINT' }]) await robot.run({ argv: [], env: e, bank, fetcher: hand.fetcher, now, log: () => {} }).then(() => errors.push('no error'), (x: Error) => errors.push(x.message));
    const refused = (async () => Response.json({ message: 'permission denied' }, { status: 401 })) as unknown as typeof fetch;
    await robot.run({ argv: ['--offline'], env, bank, fetcher: refused, now, log: () => {} }).then(() => errors.push('no error'), (x: Error) => errors.push(x.message));
    check('the service key goes to Supabase\'s own address in its header alone, never to a news site, into a printed line or an error; without it, or refused, the run fails and says why', keyOnly && old && ![...said, ...errors].some((s) => s.includes('DO_NOT_PRINT') || s === 'no error') && errors.length === 3, errors.join(' | ').slice(0, 160));

    // the script itself, as `node scripts/daily-autopilot.mjs --dry-run`: no key, no network, manual rows in a file
    const dir = mkdtempSync(path.join(tmpdir(), 'mvit-daily-'));
    try {
      const file = path.join(dir, 'rows.json');
      writeFileSync(file, JSON.stringify({ editions: [mine()], concepts: [myConcept()] }));
      const out = await new Promise<{ code: number | null; text: string }>((done) => {
        const p = spawn(process.execPath, ['scripts/daily-autopilot.mjs', '--dry-run', '--offline', '--day=2026-12-24', `--rows=${file}`], { env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } as NodeJS.ProcessEnv });
        let text = '';
        p.stdout.on('data', (d) => (text += d));
        p.stderr.on('data', (d) => (text += d));
        p.on('close', (code) => done({ code, text }));
      });
      const [today, tomorrow] = out.text.split('(tomorrow, in advance)');
      check('node scripts/daily-autopilot.mjs --dry-run shows both days with no key and writes nothing, and says which posts are yours',
        out.code === 0 && /2026-12-24 \(today\)\s+edition: yours \(is_manual\): left alone\s+concept: new\s+\S.*: \S/.test(today) && /edition: new\s+No\. 15/.test(tomorrow ?? '') && /concept: yours \(is_manual\): left alone/.test(tomorrow ?? '') && /Dry run: nothing was written/.test(out.text), out.code === 0 ? '' : out.text.slice(0, 200));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    const yml = readFileSync('.github/workflows/daily-mvit-update.yml', 'utf8');
    const sql = readFileSync('supabase/003_daily_autopilot.sql', 'utf8');
    const tables = ['daily_editions', 'daily_concepts', 'campus_notices', 'campus_seasons'];
    check('the workflow runs every morning (05:47 IST, off the round minutes) and by the button, on the two secrets, and never installs, builds or deploys; the SQL is re-runnable, public read-only by row level security, and never drops a table or a row',
      /cron: '17 0 \* \* \*'/.test(yml) && /workflow_dispatch:/.test(yml) && /secrets\.SUPABASE_URL/.test(yml) && /secrets\.SUPABASE_SERVICE_ROLE_KEY/.test(yml) && !/npm (ci|install|run)|wrangler|echo \$/.test(yml) &&
      tables.every((t) => sql.includes(`create table if not exists public.${t}`) && sql.includes(`alter table public.${t} enable row level security`)) && !/drop table|truncate|delete from/i.test(sql) && !/for (insert|update|delete|all) to (anon|authenticated)/i.test(sql) && (sql.match(/create policy/g) ?? []).length === (sql.match(/drop policy if exists/g) ?? []).length);
  }

  // ================================================================ Instagram's browser, the postcard, and where it is all shown
  {
    const inside = [
      'Mozilla/5.0 (Linux; Android 14; SM-A146B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android (34/14; 450dpi)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 361.0.0.35.82 (iPhone14,5; iOS 18_1; en_IN)',
      'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.50.82;]',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/21F79 [FBAN/FBIOS;FBAV/470.0.0.37.99;]',
    ];
    const outside = ['Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0', ''];
    const seen = inside.every((ua) => isInAppBrowser(ua)) && outside.every((ua) => !isInAppBrowser(ua));
    const w = (touch: boolean, inApp: boolean, canShare: boolean) => Object.entries(postcardWays({ touch, inApp, canShare })).filter(([, on]) => on).map(([k]) => k).join('+');
    const ways = w(true, true, false) === 'hold' && w(true, true, true) === 'share+hold' && w(true, false, true) === 'share+save' && w(true, false, false) === 'save+hold' && w(false, false, false) === 'save';
    const card = readFileSync('src/ui/selfie/PostcardPreview.tsx', 'utf8');
    const title = readFileSync('src/ui/title/TitleScreen.tsx', 'utf8');
    const lines = /Long-press to save for Story/.test(COPY.general.postcard.longPress) && /Open in Chrome\/Safari for smooth play/.test(COPY.general.title.inApp) && COPY.local.title.inApp !== COPY.general.title.inApp && COPY.local.postcard.longPress !== COPY.general.postcard.longPress;
    check('Instagram\'s and Facebook\'s own browsers are told apart from Chrome, Safari and Edge; there the title screen says how to open the game outside (✕ puts it away), and the postcard is a real picture that says "Long-press to save for Story" wherever a file cannot be shared',
      seen && ways && lines && /<img\b/.test(card) && /readAsDataURL/.test(card) && /ways\.hold && <p className="postcard-hold-tip">/.test(card) && /<InAppHint \/>/.test(title), `seen ${seen}, ways ${ways}, lines ${lines}`);

    // the boards: no picture of their own, the same sheets painted again; the sheet's parts do not overlap
    const boxes = Object.values(NEWS_SHEET);
    const apart = boxes.every((a, i) => boxes.every((b, k) => i === k || a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]));
    const app = readFileSync('src/App.tsx', 'utf8');
    const src = ['src/core/data/daily.ts', 'src/core/data/dailyLive.ts', 'src/core/net/siteConfig.ts', 'src/ui/daily/TodayCards.tsx', 'src/ui/title/InAppHint.tsx', 'src/App.tsx'].map((f) => readFileSync(f, 'utf8')).join('\n');
    const css = readFileSync('src/index.css', 'utf8');
    const wired = /setNewsFront\(/.test(app) && /setBoardSlip\(/.test(app) && /watchDaily\(/.test(app) && /openWindow === 'paper'\) return \(\) => markEditionSeen\(\)/.test(app) && /reading\) return \(\) => markConceptSeen\(\)/.test(readFileSync('src/ui/classroom/ClassroomOverlay.tsx', 'utf8')) && /<NoticeList/.test(readFileSync('src/ui/CampusBoard.tsx', 'utf8')) && /<NoticeList/.test(readFileSync('src/ui/daily/BackPage.tsx', 'utf8'));
    check('today\'s headline is on the stands, the concept on the classroom wall and the announcements on the campus board, all painted on the sheets already there; the browser asks only our own /api, never a news site or Supabase',
      apart && wired && !/hacker-news|dev\.to|supabase\.co/.test(src) && !/backdrop-filter\s*:/.test(css));
    // the built page, when there is one
    const built = existsSync('dist/index.html') ? readFileSync('dist/index.html', 'utf8') : '';
    check('the page itself loads nothing from another site', !/<(script|link|img)[^>]+(src|href)="https?:\/\/(?!mvit-world\.pages\.dev)/.test(built));
  }
}
