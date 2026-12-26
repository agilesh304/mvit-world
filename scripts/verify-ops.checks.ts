import { readFileSync, readdirSync, statSync } from 'node:fs';
import { DEFAULT_PASSCODE, forgetOps, opsReply, WRONG } from '../functions/api/ops-stats';
import { BEATS_IN_10S, forgetTelemetry, MISS_REST_S, telemetryReply } from '../functions/api/telemetry';
import { devFlagsOf } from '../src/core/devFlags';
import { isPreviewHost } from '../src/core/net/host';
import { ActiveClock, readKept, TRACK, trackingHere } from '../src/core/telemetry/sessionTracker';
import { ACTIONS, BEAT, ENTRIES, entryOf, readBeat, ZONES } from '../src/core/telemetry/shape';
import { demoSummary, readSummary } from '../src/core/telemetry/summary';
import { ACTION_NAMES, count, ENTRY_NAMES, hourSpan, kpis, peakOf, roundUp, spell, ZONE_NAMES } from '../src/ops/words';
import { keyHeaders } from '../src/server/supabase';
import type { FunBudget } from './verify-xmasfun.checks';

/** The owner's visit figures (src/core/telemetry, src/ops, functions/api/telemetry.ts and ops-stats.ts), the four locked test links and the draw calls of every season */
type Check = (name: string, ok: boolean, detail?: string) => void;
const read = (f: string): string => readFileSync(f, 'utf8').replace(/\r/g, '');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? files(`${dir}/${f}`) : [`${dir}/${f}`]));
const SID = '3f0c1d9e-5b7a-4c21-9d3e-0a1b2c3d4e5f';
const VID = '8a6b2c4d-1e2f-4a3b-8c9d-9f8e7d6c5b4a';
const BEAT_OK = { sid: SID, vid: VID, secs: 61, zones: ['lobby', 'pond'], actions: ['dodge'], device: 'mobile', quality: 'fast', voice: 'local', entry: 'whatsapp', is_preview: false };
/** The user's ceilings for every season, outside and in the lobby */
const CEILING = { Fast: 50, Full: 55 } as const;
type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

export async function opsChecks(check: Check, budget: FunBudget): Promise<void> {
  const app = read('src/App.tsx');

  // ---- what a visit may say
  {
    const odd = readBeat({ ...BEAT_OK, secs: 1e12, zones: ['lobby', 'lobby', 'my house', 7, null, '<b>'], actions: 'dodge', device: 'toaster', quality: null, voice: ['local'], entry: 'https://x.example/?name=Agi', is_preview: 'yes', name: 'Agi', email: 'a@b.c', ip: '1.2.3.4' });
    const low = [-5, NaN, Infinity, '90', null].map((secs) => readBeat({ ...BEAT_OK, secs })?.secs);
    const clean = !!odd && odd.secs === BEAT.maxSeconds && odd.zones.join() === 'lobby' && odd.actions.length === 0 && odd.device === 'desktop' && odd.quality === 'full' && odd.voice === 'general' && odd.entry === 'other' && odd.is_preview === false;
    const keys = Object.keys(odd ?? {}).sort().join() === Object.keys(BEAT_OK).sort().join();
    check('a visit\'s report is clamped and cleaned: seconds 0 to six hours, places and activities only off the lists and once each, every other word a known one, nothing extra (a name, an email, an address) kept', clean && keys && low.every((s) => s === 0) && JSON.stringify(readBeat(BEAT_OK)) === JSON.stringify(BEAT_OK), JSON.stringify(odd));
    const bad = [null, 'x', [], {}, { ...BEAT_OK, sid: 'Agilesh' }, { ...BEAT_OK, vid: `${VID}x` }, { ...BEAT_OK, sid: SID.toUpperCase() }, { ...BEAT_OK, vid: undefined }].filter((b) => readBeat(b) !== null);
    const most = JSON.stringify({ ...BEAT_OK, zones: ZONES, actions: ACTIONS, secs: BEAT.maxSeconds }).length;
    check('without two random ids it is no report, and the longest honest one fits the 1 KB the server reads', bad.length === 0 && most < BEAT.maxBytes, `${most} bytes`);
    const from = (search: string, ref = '', ua = '') => entryOf(search, ref, ua, 'mvit-world.pages.dev');
    const doors = [from('?parcel=laps') === 'parcel', from('?xmas=1&from=Agi&dept=CSE') === 'wish', from('?room=ABCD') === 'invite', from('?bus=7') === 'bus', from('', 'android-app://com.whatsapp/') === 'whatsapp', from('', '', 'Mozilla Instagram 320.0') === 'instagram',
      from('', 'https://l.facebook.com/') === 'facebook', from('', 'https://www.google.com/') === 'search', from('', 'https://example.org/a') === 'other', from('', 'https://mvit-world.pages.dev/') === 'direct', from('', 'not a url') === 'direct', from('') === 'direct'];
    check('where a visit came from is one of ten words, never the link or the friend\'s name in it', doors.every(Boolean) && ENTRIES.length === 10, doors.map(Number).join(''));
  }

  // ---- when it counts
  {
    const live = 'mvit-world.pages.dev', prev = 'feat-ops.mvit-world.pages.dev';
    const on = trackingHere(live, '', false) && trackingHere(prev, '', false) && trackingHere(prev, '?telemetry=1&autospawn', true);
    const off = [trackingHere('localhost', '', false), trackingHere('127.0.0.1', '?telemetry=1', false), trackingHere(live, '', true), trackingHere(live, '?telemetry=1', true), trackingHere(prev, '', true), trackingHere(prev, '?autospawn', false), trackingHere(live, '?cine=1', false), trackingHere('evil-mvit-world.pages.dev', '', false), trackingHere('a.b.example', '', false)];
    check('visits are counted on our Pages hosts only: never on this computer, in an automated browser (verify, the shots) or on a staged page', on && !off.some(Boolean), off.map(Number).join(''));
    const c = new ActiveClock(0);
    c.tick(30_000, true); // half a minute, no touch since arriving
    c.touch(40_000);
    c.tick(60_000, true);
    const playing = c.secs;
    c.tick(400_000, true); // the phone lies on the bed with the tab in front: up to a minute past the last touch counts
    const idle = c.secs;
    c.tick(500_000, false);
    c.touch(500_000);
    c.tick(510_000, true);
    check('the seconds are those somebody was there: none with the tab hidden, none past a minute without a touch', playing === 60 && idle === 100 && c.secs === 110, `${playing}, ${idle}, ${c.secs}`);
    const now = 1e12;
    const kept = JSON.stringify({ sid: SID, at: now - 60_000, secs: 40, zones: ['pond'], actions: [], entry: 'bus' });
    const same = readKept(kept, now)?.sid === SID && readKept(kept, now + TRACK.keepMs) === null && readKept('{', now) === null && readKept(null, now) === null && readKept('{"sid":"me","at":1,"secs":1}', 2) === null;
    check('a refresh within half an hour goes on with the same visit; later, or with a broken note, it is a new one', same);
    const t = read('src/core/telemetry/sessionTracker.ts');
    check('one report on arriving, one a minute with the tab in front, one by sendBeacon on hiding or leaving; nothing new is not sent, nothing is awaited, every failure is swallowed, and the only thing kept in the browser is a random id',
      TRACK.beatMs === 60_000 && t.includes('visible() && report(false), TRACK.beatMs') && t.includes("addEventListener('visibilitychange', turned)") && t.includes("addEventListener('pagehide', leaving)") && t.includes("navigator.sendBeacon?.('/api/telemetry'") && t.includes('if (body === sent) return;') && t.includes('.catch(() => undefined)') && !/await |console\./.test(t) && !/playerName|cookie/i.test(t)
      && [...t.matchAll(/setItem\('([^']+)'/g)].map((m) => m[1]).sort().join() === 'mvit-visit,mvit-visitor');
    const done = ACTIONS.filter((a) => !files('src').filter((f) => /\.tsx?$/.test(f) && !/telemetry\/(shape|summary)|ops\/words/.test(f)).some((f) => new RegExp(`trackAction\\('${a}'\\)|: '${a}'`).test(read(f))));
    check('every activity on the list is told by the place in the game that plays it', done.length === 0, done.join(', '));
  }

  // ---- the endpoint that writes
  {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };
    const calls: Call[] = [];
    const answers = (status: number, body: unknown = true): typeof fetch => (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
    const post = (body: unknown, origin = 'https://mvit-world.pages.dev', host = origin) => new Request(`${host}/api/telemetry`, { method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    forgetTelemetry();
    const good = await telemetryReply(post(BEAT_OK), env, answers(200), () => 0);
    const sent = calls[0];
    const row = !!sent && sent.url.endsWith('/rpc/campus_beat') && sent.body.p_id === SID && sent.body.p_preview === false && !JSON.stringify(sent).includes('203.0.113.9') && sent.headers.apikey === 'sb_secret_test' && !sent.headers.authorization;
    check('/api/telemetry writes one row through campus_beat and answers 204 with nothing in it; the caller\'s address goes nowhere', good.status === 204 && (await good.text()) === '' && row && calls.length === 1);
    const jwt = keyHeaders('eyJabc.def.ghi');
    check('a new Supabase key (sb_secret_) goes in apikey alone, an older one (eyJ) in Authorization too', jwt.apikey === 'eyJabc.def.ghi' && jwt.authorization === 'Bearer eyJabc.def.ghi' && !('authorization' in keyHeaders('sb_secret_x')));
    await telemetryReply(post({ ...BEAT_OK, sid: VID }, 'https://feat-ops.mvit-world.pages.dev'), env, answers(200), () => 0);
    check('a Preview\'s visits are marked as a preview by the server, whatever the page says', calls[1]?.body.p_preview === true);
    const before = calls.length;
    const statuses: number[] = [];
    for (const b of ['{', 'x'.repeat(5000), {}, []]) statuses.push((await telemetryReply(post(b), env, answers(200), () => 0)).status);
    const foreign = (await telemetryReply(post(BEAT_OK, 'https://evil.example', 'https://mvit-world.pages.dev'), env, answers(200), () => 0)).status;
    const bare = (await telemetryReply(new Request('https://mvit-world.pages.dev/api/telemetry', { method: 'POST', body: JSON.stringify(BEAT_OK) }), env, answers(200), () => 0)).status;
    check('rubbish is a silent 204 that writes nothing; other sites and bare requests get 403', statuses.every((s) => s === 204) && foreign === 403 && bare === 403 && calls.length === before, `${statuses}, ${foreign}, ${bare}`);
    forgetTelemetry();
    calls.length = 0;
    for (let i = 0; i < 9; i++) await telemetryReply(post(BEAT_OK), env, answers(200), () => i * 100);
    const flood = calls.length;
    forgetTelemetry();
    calls.length = 0;
    const missing = [await telemetryReply(post(BEAT_OK), env, answers(404, {}), () => 0), await telemetryReply(post({ ...BEAT_OK, sid: VID }), env, answers(200), () => 1000), await telemetryReply(post(BEAT_OK), {}, answers(200), () => 2000)];
    const rested = calls.length;
    await telemetryReply(post(BEAT_OK), env, answers(200), () => MISS_REST_S * 1000 + 1);
    const thrown = await telemetryReply(post({ ...BEAT_OK, sid: VID }), env, (async () => { throw new Error('offline'); }) as unknown as typeof fetch, () => MISS_REST_S * 1000 + 2);
    forgetTelemetry();
    check('before the table exists, with no database or with it down, the game still gets its 204, and the database is left alone for a minute; a flood from one visit is let through three times in ten seconds',
      flood === BEATS_IN_10S && missing.every((r) => r.status === 204) && rested === 1 && calls.length === 2 && thrown.status === 204, `${flood}, ${rested}, ${calls.length}`);
    const server = ['functions/api/telemetry.ts', 'functions/api/ops-stats.ts'].map((f) => read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).join('\n');
    check('the visit counter never touches KV: its thousand daily writes stay the votes\'', !/VOTES|KVNamespace|\.put\(|kv/i.test(server));
  }

  // ---- the passcode
  {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' };
    let asked: Array<Record<string, unknown>> = [];
    const db = (status: number, body: unknown): typeof fetch => (async (_: string, init: RequestInit) => (asked.push(JSON.parse(String(init.body))), new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;
    const get = (key: string | null, q = '', ip = '198.51.100.1') => new Request(`https://mvit-world.pages.dev/api/ops-stats${q}`, { headers: { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': ip, ...(key === null ? {} : { 'x-ops-key': key }) } });
    const raw = { sessions: 4, visitors: 3, repeat: 1, median_secs: 75, deep: 1, hours: Array(24).fill(0).map((_, h) => (h === 21 ? 4 : 0)), times: [2, 1, 0, 0], zones: { lobby: 3, attic: 9 }, actions: {}, entries: {}, devices: {}, qualities: {}, voices: {}, recent: [{ who: 'ab12cd', at: '2026-12-26T10:00:00Z', secs: 5, zones: ['lobby'], actions: [] }, { who: 'Agi', at: 'x' }] };
    forgetOps();
    const st = async (r: Promise<Response>) => (await r).status;
    const shut = [await st(opsReply(get(null), env, db(200, raw))), await st(opsReply(get(''), env, db(200, raw))), await st(opsReply(get('mvit'), env, db(200, raw))), await st(opsReply(get(`${DEFAULT_PASSCODE} x`), env, db(200, raw))), await st(opsReply(get(null, `?key=${DEFAULT_PASSCODE}`), env, db(200, raw)))];
    const untouched = asked.length === 0;
    const open = await opsReply(get(DEFAULT_PASSCODE, '?days=30&scope=preview'), env, db(200, raw));
    const body = (await open.json()) as { why: string; summary: { sessions: number; zones: unknown[]; recent: unknown[] } };
    check('/api/ops-stats opens to the passcode in its header only: missing, wrong or in the address is 401, and the database is never asked', shut.every((s) => s === 401) && untouched && open.status === 200 && open.headers.get('cache-control') === 'no-store' && body.why === 'ok' && body.summary.sessions === 4 && body.summary.zones.length === 1 && body.summary.recent.length === 1 && asked[0].p_days === 30 && asked[0].p_preview === true, shut.join());
    asked = [];
    const own = { ...env, ADMIN_STATS_KEY: 'my own words' };
    const swapped = [await st(opsReply(get(DEFAULT_PASSCODE), own, db(200, raw))), await st(opsReply(get('my own words', '?days=9999&scope=x'), own, db(200, raw)))];
    check('ADMIN_STATS_KEY, once set, is the only passcode, and odd filters fall back to seven days of the live site', swapped.join() === '401,200' && asked.length === 1 && asked[0].p_days === 7 && asked[0].p_preview === false, swapped.join());
    forgetOps();
    const tries: number[] = [];
    for (let i = 0; i < WRONG.most + 2; i++) tries.push(await st(opsReply(get('guess'), env, db(200, raw), () => 1000)));
    const locked = await st(opsReply(get(DEFAULT_PASSCODE), env, db(200, raw), () => 2000));
    const other = await st(opsReply(get(DEFAULT_PASSCODE, '', '198.51.100.2'), env, db(200, raw), () => 2000));
    const later = await st(opsReply(get(DEFAULT_PASSCODE), env, db(200, raw), () => 1001 + WRONG.forMs));
    forgetOps();
    const foreign = await st(opsReply(new Request('https://mvit-world.pages.dev/api/ops-stats', { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site', 'x-ops-key': DEFAULT_PASSCODE } }), env, db(200, raw)));
    check('ten wrong tries from one address shut it out for five minutes, others are not, and other sites\' pages get 403', tries.filter((s) => s === 401).length === WRONG.most && tries.at(-1) === 429 && locked === 429 && other === 200 && later === 200 && foreign === 403, `${tries.at(-1)}, ${locked}, ${other}, ${later}, ${foreign}`);
    const why = async (e: object, f: typeof fetch) => ((await (await opsReply(get(DEFAULT_PASSCODE), e, f)).json()) as { why: string }).why;
    const whys = [await why({}, db(200, raw)), await why(env, db(404, {})), await why(env, db(500, {})), await why(env, db(200, 'odd'))];
    check('it says which it is: not set up yet (no database, or 004 not run), or down', whys.join() === 'setup,setup,down,down', whys.join());
    const shipped = files('dist').filter((f) => /\.(js|html|css)$/.test(f)).filter((f) => read(f).includes(DEFAULT_PASSCODE) || read(f).includes('ADMIN_STATS_KEY'));
    const client = files('src').filter((f) => /\.tsx?$/.test(f) && (/functions\/api/.test(read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')) || read(f).includes(DEFAULT_PASSCODE)));
    check('the passcode is in no file a browser is sent', shipped.length === 0 && client.length === 0, [...shipped, ...client].join(', '));
  }

  // ---- the page
  {
    const page = read('ops.html');
    const css = read('src/ops/ops.css');
    const main = read('src/ops/main.ts');
    const linked = [...files('src').filter((f) => /\.tsx?$/.test(f) && !f.startsWith('src/ops')), 'index.html', 'public/sitemap.xml', 'public/robots.txt', 'public/manifest.webmanifest'].filter((f) => /["'(/]ops(\.html)?["')?#<]/.test(read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')));
    check('/ops asks search engines to stay out, is linked from nowhere, and is built as a page of its own', page.includes('<meta name="robots" content="noindex, nofollow" />') && linked.length === 0 && read('dist/ops.html').includes('noindex, nofollow') && !/vendor-3d|assets\/index-/.test(read('dist/ops.html')), linked.join(', '));
    check('/ops has no library, no outside request, no backdrop-filter and never writes HTML from data', !/backdrop-filter|https?:/.test(css) && !/innerHTML|insertAdjacentHTML|document\.write|https?:\/\//.test(main) && [...main.matchAll(/from '([^']+)'/g)].every((m) => m[1].startsWith('.')));
    const s = demoSummary(1.8e12);
    const sums = s.hours.reduce((a, b) => a + b, 0) === s.sessions && s.times.reduce((a, b) => a + b, 0) === s.visitors && s.times[1] + s.times[2] + s.times[3] === s.repeat && s.devices.reduce((a, b) => a + b.n, 0) === s.sessions && s.voices.reduce((a, b) => a + b.n, 0) === s.sessions && s.qualities.reduce((a, b) => a + b.n, 0) === s.sessions && s.entries.reduce((a, b) => a + b.n, 0) === s.sessions && s.recent.length === 20;
    check('the demo figures add up, are the same every time, and the page calls them made up', sums && JSON.stringify(demoSummary(1.8e12)) === JSON.stringify(s) && main.includes('Demo data. These numbers are made up.'));
    const empty = readSummary({ sessions: 0 });
    check('an odd answer from the database is no summary, a short one is filled with noughts', readSummary(null) === null && readSummary([]) === null && readSummary({ hours: [] }) === null && empty?.hours.length === 24 && peakOf(empty.hours) === null && kpis(empty).every((k) => !/NaN|undefined/.test(k.value + k.note)));
    const words = [spell(45), spell(214), spell(180), spell(3900), hourSpan(21), hourSpan(23), hourSpan(11), count(123456), String(peakOf([1, 5, 5])), String([1, 3, 7, 96, 101, 1000].map(roundUp))].join(' | ');
    check('its numbers read as people say them', words === '45 s | 3 m 34 s | 3 m | 1 h 5 m | 9 PM to 10 PM | 11 PM to 12 AM | 11 AM to 12 PM | 1,23,456 | 1 | 2,4,8,100,200,1000', words);
    check('every place, activity and door on the lists has its name there', ZONES.every((z) => ZONE_NAMES[z]) && ACTIONS.every((a) => ACTION_NAMES[a]) && ENTRIES.every((e) => ENTRY_NAMES[e]));
    const sql = read('supabase/004_ops_analytics.sql');
    check('the migration can be run twice, locks the table to the server, and holds no column for a name, an address or a message', /create table if not exists public\.campus_sessions/.test(sql) && /enable row level security/.test(sql) && /revoke all/.test(sql) && !/^\s+(name|email|ip|ip_hash|user_agent|message)\s/m.test(sql) && (sql.match(/create or replace function/g) ?? []).length === 2);
  }

  // ---- the four test links that used to answer on the live site
  {
    const live = isPreviewHost('mvit-world.pages.dev');
    const uses = (k: string) => (app.match(new RegExp(`searchParams\\.(get|has)\\('${k}'\\)`, 'g')) ?? []).length;
    const gates: string[] = [];
    if (uses('day') !== 1 || !app.includes("const dayParam = isPreviewHost() ? searchParams.get('day') : null;")) gates.push('day');
    if (uses('pt') !== 1 || !app.includes("const ptStage = isPreviewHost() ? searchParams.get('pt') : null;")) gates.push('pt');
    if (uses('hold') !== 1 || !app.includes("snackById((isPreviewHost() && searchParams.get('hold')) || '')")) gates.push('hold');
    if (devFlagsOf('?cricket=1', live).cricket || !devFlagsOf('?cricket=1', true).cricket || !read('src/core/devFlags.ts').includes('location.search, isPreviewHost())')) gates.push('cricket');
    const elsewhere = files('src').filter((f) => /\.tsx?$/.test(f) && f !== 'src/App.tsx' && f !== 'src/core/devFlags.ts' && /\.(get|has)\('(day|pt|hold|cricket)'\)/.test(read(f)));
    check('on the live site ?day=, ?pt=, ?hold= and ?cricket=1 do nothing; on Preview and this computer they work', !live && isPreviewHost('feat-ops.mvit-world.pages.dev') && isPreviewHost('localhost') && gates.length === 0 && elsewhere.length === 0, [...gates, ...elsewhere].join(', '));
    // the last five: read from TEST_PARAMS alone, which is empty on the live site
    const old = ['view', 'debug', 'ride', 'id', 'dog'];
    const loose = old.filter((k) => uses(k) !== 0 || !new RegExp(`TEST_PARAMS\\.(get|has)\\('${k}'\\)`).test(app));
    const empty = app.includes("const TEST_PARAMS = new URLSearchParams(typeof window !== 'undefined' && isPreviewHost() ? window.location.search : '');");
    check('nor do ?view=, ?debug, ?ride=, ?id= and ?dog=', !live && empty && loose.length === 0, loose.join(', '));
  }

  // ---- what the overnight look at the phone screens put right
  {
    const css = read('src/index.css');
    const toasts = read('src/ui/Toasts.tsx');
    const waits = toasts.indexOf("querySelectorAll('.standoff-shout, .cheers-shout, .ny-ten, .ny-world-place')");
    check('on a phone a reward waits for "Who\'s the real Santa?" (and Cheers, and midnight\'s last ten seconds) instead of covering it, the place\'s line is shown whole or not at all, and the arrears hint and the sleigh\'s sign take a second row',
      waits > 0 && waits < toasts.indexOf('toastSpot(usual, room, open)') && read('src/ui/CampusHUD.tsx').includes('hud-loc-sub is-place') && /\.hud-loc-sub\.is-place \{[^}]*flex-wrap: wrap;[^}]*height: 1\.35em;/.test(css) && read('src/ui/ActivityCard.tsx').includes('line-clamp-3') && /\.sleigh-sign \{[^}]*white-space: normal;/.test(css));
  }

  // ---- what every season draws
  {
    const over: string[] = [];
    const seen: string[] = [];
    for (const tier of ['Fast', 'Full'] as const) {
      const all = { ...budget.outdoors[tier], lobby: budget.lobby[tier] };
      for (const [where, n] of Object.entries(all)) if (!(n > 0 && n <= CEILING[tier])) over.push(`${tier} ${where}: ${n}`);
      if (Object.keys(all).length !== 5) over.push(`${tier}: a season is missing`);
      seen.push(`${tier} ${Object.entries(all).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    }
    check('every season stays within 50 draw calls on Fast and 55 on Full at its worst, outside (an ordinary day, Christmas, New Year, Pongal) and in the lobby', over.length === 0, over.join('; ') || seen.join('; '));
  }
}
