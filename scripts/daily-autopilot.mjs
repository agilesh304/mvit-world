/**
 * The daily autopilot (docs/DAILY_AUTOPILOT.md): writes today's MVIT Daily and Concept of the Day into Supabase, and tomorrow's in advance so
 * the boards are never a step behind. Run by .github/workflows/daily-mvit-update.yml at about 05:47 IST, or by hand:
 *
 *   node scripts/daily-autopilot.mjs --dry-run              what it would write, touching nothing (no key needed)
 *   node scripts/daily-autopilot.mjs --dry-run --offline    the same without asking the news sites either
 *   ... --day=2026-12-31                                    as if it were that day
 *   ... --rows=rows.json                                    dry run against these rows instead of Supabase's: {"editions": [], "concepts": []}
 *
 * No dependencies: Node 20 or later. It reads the bank the site ships with (src/core/data/dailyBank.json), so the two always agree.
 *
 * - A row with `is_manual` true is never touched: it is left out here, and the update itself says `is_manual = false`, so one posted from a
 *   phone in the very same second is safe too.
 * - Headlines come from Hacker News and DEV (free public APIs, no key), cleaned and filtered; when a feed is down, the bank's tips fill in.
 * - The concept is the bank's for that date, or the next one not used in the last two months.
 * - The key is never printed. If Supabase cannot be written the script fails (exit 1), so GitHub sends a mail; the site shows its bank.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DAY_MS = 86_400_000;
const FIRST_EDITION = '2026-12-11';
export const BYTES = 3;
/** A concept is not used again within this many days */
export const REST_DAYS = 62;

// ---------------------------------------------------------------- dates (as src/core/data/daily.ts; verify holds the two together)
export const istDate = (ms = Date.now()) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const dayNumber = (day) => Math.round(Date.parse(day) / DAY_MS);
export const addDays = (day, n) => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
const wrap = (n, length) => ((n % length) + length) % length;

export function bankEdition(bank, day) {
  return bank.dated.find((d) => d.on === day.slice(5)) ?? bank.editions[wrap(dayNumber(day), bank.editions.length)];
}
export function bankBytes(bank, day) {
  const step = Math.floor(bank.bytes.length / BYTES);
  return Array.from({ length: BYTES }, (_, k) => bank.bytes[wrap(dayNumber(day) + k * step, bank.bytes.length)]);
}
/** The date's own concept if it has rested, else the next in the list that has; if every one is in use, the one used longest ago */
export function pickConcept(bank, day, used) {
  const n = bank.concepts.length;
  const start = wrap(dayNumber(day), n);
  const last = new Map();
  for (const u of used) if (u.concept_id && u.concept_date !== day && (!last.has(u.concept_id) || last.get(u.concept_id) < u.concept_date)) last.set(u.concept_id, u.concept_date);
  for (let i = 0; i < n; i++) {
    const c = bank.concepts[(start + i) % n];
    const when = last.get(c.id);
    if (!when || Math.abs(dayNumber(day) - dayNumber(when)) >= REST_DAYS) return c;
  }
  return [...bank.concepts].sort((a, b) => ((last.get(a.id) ?? '') < (last.get(b.id) ?? '') ? -1 : 1))[0];
}

// ---------------------------------------------------------------- headlines
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'", '#x2F': '/' };
/** A title as one clean line: entities decoded, no emoji, control or invisible characters, no trailing tags such as [pdf] */
export function cleanTitle(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? ' ')
    .replace(/<[^>]*>/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, ' ')
    .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}/gu, '')
    .replace(/\s*[[(](pdf|video|audio|updated?)[\])]\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.]+$/, '');
}
/** Not for a college news board: abuse, sex, violence, drugs, gambling, party politics and war */
const BLOCKED =
  /\b(f+u+c+k\w*|sh[i1]t\w*|bitch\w*|bastard\w*|asshole\w*|crap|damn|dick|cunt\w*|slut\w*|whore\w*|porn\w*|sex\w*|nsfw|nude\w*|naked|erotic\w*|onlyfans|rape\w*|molest\w*|suicid\w*|murder\w*|kill(?:s|ed|er|ing|ings)?|dead|deaths?|dies|died|massacre\w*|terror\w*|bomb\w*|gun|guns|shooting\w*|weapon\w*|nazi\w*|hitler|genocide|racis\w*|cocaine|heroin|meth|cannabis|weed|marijuana|lsd|drugs?|casino\w*|gambl\w*|betting|election\w*|trump|biden|harris|putin|netanyahu|modi|rahul gandhi|bjp|congress|republicans?|democrats?|senate|immigration|ice raids?|gaza|israel\w*|palestin\w*|hamas|ukrain\w*|russia\w*|iran\w*|war|wars|airstrike\w*|missiles?|abortion|epstein|lawsuit\w*|layoffs?)\b/i;
/** Computing, electronics, science and student work */
const WANTED =
  /\b(ai|a\.i\.|llms?|gpt|agents?|models?|machine learning|deep learning|neural|transformers?|python|rust|java|javascript|typescript|node(?:\.js)?|react|c\+\+|golang|go|zig|kotlin|swift|sql|sqlite|postgres\w*|mysql|redis|databases?|linux|kernel|unix|ubuntu|debian|git|github|gitlab|compilers?|debug\w*|bugs?|algorithms?|data structures?|programm\w+|software|developers?|engineers?|engineering|cod(?:e|ing|ers?)|api|apis|docker|kubernetes|cloud|servers?|open[- ]source|browsers?|firefox|chrom(?:e|ium)|css|html|web|wasm|webassembly|webgpu|http|tls|dns|tcp|quic|ssh|encrypt\w+|cryptograph\w+|security|vulnerabilit\w+|cve|passwords?|passkeys?|chips?|cpu|cpus|gpu|gpus|risc-v|arm|fpga|silicon|semiconductors?|transistors?|circuits?|arduino|raspberry pi|esp32|robots?|robotics|quantum|space|nasa|isro|satellites?|telescope|rocket|batter(?:y|ies)|solar|math\w*|physics|students?|interviews?|learn\w*|tutorial|android|ios|wi-?fi|bluetooth|usb|emulator|terminal|shell|bash|vim|emacs|vs ?code)\b/i;

/** Why a title is not used, or null when it is good */
export function titleFault(title, year = new Date().getUTCFullYear()) {
  const letters = Array.from(title).length;
  if (letters < 18) return 'short';
  if (letters > 110) return 'long';
  if (/^(ask|tell|show|launch) hn\b/i.test(title) || /\b(who is hiring|who wants to be hired)\b/i.test(title)) return 'thread';
  const old = title.match(/[[(](\d{4})[\])]/);
  if (old && Number(old[1]) < year) return 'old';
  if (/\?{2,}|!{2,}|[@#]\w|https?:/i.test(title)) return 'noisy';
  if (BLOCKED.test(title)) return 'blocked';
  // letters outside the scripts the boards print well
  if ((title.match(/[^\u0020-\u024f\u2010-\u203a\u20ac\u20b9\u2190-\u2193\u2212]/g) ?? []).length) return 'script';
  if (title === title.toUpperCase() && /[A-Z]{6}/.test(title)) return 'shouting';
  if (!WANTED.test(title)) return 'topic';
  return null;
}
const httpsUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 300 ? u.href : null;
  } catch {
    return null;
  }
};
const norm = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The good ones of a feed, best first; `seen`: lines already printed in the last days */
export function goodHeadlines(items, seen = new Set(), year) {
  const out = [];
  const have = new Set(seen);
  for (const it of items) {
    const text = cleanTitle(it.title);
    const url = httpsUrl(it.url);
    if (!url || titleFault(text, year) || have.has(norm(text))) continue;
    have.add(norm(text));
    out.push({ text, source: it.source, url });
  }
  return out;
}
/** Three lines: two from Hacker News and one from DEV when both have them, whichever has when one does not, the bank's tips for the rest */
export function pickBytes(hn, dev, tips) {
  const out = [...hn.slice(0, 2), ...dev.slice(0, 1)];
  for (const b of [...hn.slice(2), ...dev.slice(1)]) if (out.length < BYTES && !out.includes(b)) out.push(b);
  for (const b of tips) if (out.length < BYTES) out.push(b);
  return out.slice(0, BYTES);
}

async function getJson(url, fetcher, ms = 8000) {
  const res = await fetcher(url, { headers: { accept: 'application/json', 'user-agent': 'daily-headlines/1.0' }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
export async function hackerNews(fetcher = fetch) {
  const root = 'https://hacker-news.firebaseio.com/v0';
  const ids = (await getJson(`${root}/topstories.json`, fetcher)).filter(Number.isInteger).slice(0, 60);
  const items = [];
  for (let i = 0; i < ids.length; i += 12) items.push(...(await Promise.all(ids.slice(i, i + 12).map((id) => getJson(`${root}/item/${id}.json`, fetcher).catch(() => null)))));
  return items
    .filter((x) => x && x.type === 'story' && !x.dead && !x.deleted && x.url && x.score >= 60)
    .sort((a, b) => b.score - a.score)
    .map((x) => ({ title: x.title, url: x.url, source: 'Hacker News' }));
}
export async function devTo(fetcher = fetch) {
  const list = await getJson('https://dev.to/api/articles?top=2&per_page=30', fetcher);
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && x.url && (x.positive_reactions_count ?? 0) >= 10)
    .map((x) => ({ title: x.title, url: x.url, source: 'DEV' }));
}

// ---------------------------------------------------------------- the plan: what to write for a day, from what is there. Pure
/**
 * `rows`: { editions, concepts } as Supabase has them. Answers { edition, concept }: each a row to write, or null with why it is left alone.
 * Today's own robot row is written again with fresh headlines; its concept stays once chosen, so the wall does not change over breakfast
 */
export function planDay({ day, bank, rows, bytes }) {
  const mine = rows.editions.find((e) => e.edition_date === day);
  const there = rows.concepts.find((c) => c.concept_date === day);
  const e = bankEdition(bank, day);
  const c = there ? null : pickConcept(bank, day, rows.concepts);
  return {
    day,
    edition: mine?.is_manual
      ? null
      : {
          edition_date: day,
          edition_no: Math.max(1, dayNumber(day) - dayNumber(FIRST_EDITION) + 1),
          headline: e.headline,
          subhead: e.subhead,
          campus_note: e.note,
          mood_tag: e.mood,
          tech_bytes: bytes,
          is_manual: false,
        },
    concept: c && { concept_date: day, concept_id: c.id, title: c.title, subject: c.subject, summary: c.summary, exam_tip: c.tip, code_or_formula: c.code ?? '', is_manual: false },
    why: { edition: mine?.is_manual ? 'yours (is_manual): left alone' : mine ? 'refreshed' : 'new', concept: there ? (there.is_manual ? 'yours (is_manual): left alone' : 'already chosen: kept') : 'new' },
  };
}

// ---------------------------------------------------------------- Supabase, over plain REST
export function restClient(env, fetcher = fetch) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  let root;
  try {
    const u = new URL(env.SUPABASE_URL?.trim() ?? '');
    if (u.protocol === 'https:' && /(^|\.)supabase\.co$/.test(u.hostname)) root = `${u.origin}/rest/v1`;
  } catch {
    // told below, without the value
  }
  if (!root || !key) throw new Error('Set the GitHub secrets SUPABASE_URL (https://<project>.supabase.co) and SUPABASE_SERVICE_ROLE_KEY');
  // a new-style key (sb_secret_...) goes in `apikey` alone; a legacy service_role key is a JWT and goes in both
  const auth = { apikey: key, ...(key.startsWith('eyJ') && { authorization: `Bearer ${key}` }) };
  const call = async (method, path, body, prefer) => {
    const res = await fetcher(`${root}/${path}`, {
      method,
      headers: { ...auth, accept: 'application/json', ...(body && { 'content-type': 'application/json' }), ...(prefer && { prefer }) },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const said = await res.json().catch(() => ({}));
      throw new Error(`Supabase ${method} ${path.split('?')[0]}: HTTP ${res.status} ${String(said.message ?? '').slice(0, 200)}${res.status === 404 ? ' (has supabase/003_daily_autopilot.sql been run?)' : ''}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  return {
    read: async (today) => ({
      editions: await call('GET', `daily_editions?edition_date=gte.${addDays(today, -7)}&edition_date=lte.${addDays(today, 1)}&select=edition_date,is_manual,tech_bytes`),
      concepts: await call('GET', `daily_concepts?concept_date=gte.${addDays(today, -REST_DAYS - 30)}&concept_date=lte.${addDays(today, 1)}&select=concept_date,concept_id,is_manual`),
    }),
    /** Update the robot's own row, then add it if there is none: neither step can change a manual row */
    put: async (table, column, row) => {
      const body = { ...row, robot_at: new Date().toISOString() };
      const changed = await call('PATCH', `${table}?${column}=eq.${row[column]}&is_manual=is.false&select=${column}`, body, 'return=representation');
      if (changed?.length) return 'updated';
      const added = await call('POST', `${table}?on_conflict=${column}&select=${column}`, [body], 'resolution=ignore-duplicates,return=representation');
      return added?.length ? 'added' : 'left alone';
    },
  };
}

// ---------------------------------------------------------------- the run
export async function run({ argv = [], env = {}, bank, fetcher = fetch, now = Date.now(), log = console.log }) {
  const flag = (name) => argv.includes(`--${name}`);
  const value = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const dry = flag('dry-run');
  const today = value('day') ?? istDate(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || Number.isNaN(Date.parse(today))) throw new Error('--day wants YYYY-MM-DD');
  const days = [today, addDays(today, 1)];
  const db = dry ? null : restClient(env, fetcher);
  const given = value('rows');
  const rows = db ? await db.read(today) : { editions: [], concepts: [], ...(given ? JSON.parse(readFileSync(given, 'utf8')) : {}) };

  const feeds = { hn: [], dev: [] };
  if (!flag('offline')) {
    const [hn, dev] = await Promise.allSettled([hackerNews(fetcher), devTo(fetcher)]);
    if (hn.status === 'fulfilled') feeds.hn = hn.value;
    else log(`Hacker News did not answer (${hn.reason?.message ?? 'error'}): going on without it`);
    if (dev.status === 'fulfilled') feeds.dev = dev.value;
    else log(`DEV did not answer (${dev.reason?.message ?? 'error'}): going on without it`);
  }
  // nothing twice within the week (today's own row may keep its lines)
  const seen = new Set(rows.editions.filter((e) => e.edition_date < today).flatMap((e) => (e.tech_bytes ?? []).map((b) => norm(typeof b === 'string' ? b : (b?.text ?? '')))));
  const year = Number(today.slice(0, 4));
  const hn = goodHeadlines(feeds.hn, seen, year);
  const dev = goodHeadlines(feeds.dev, new Set([...seen, ...hn.map((b) => norm(b.text))]), year);

  const plans = [];
  for (const [i, day] of days.entries()) {
    // tomorrow's draft has the bank's tips until tomorrow's own run brings its headlines
    const bytes = i === 0 ? pickBytes(hn, dev, bankBytes(bank, day)) : bankBytes(bank, day);
    const plan = planDay({ day, bank, rows, bytes });
    if (plan.concept) rows.concepts.push({ concept_date: day, concept_id: plan.concept.concept_id, is_manual: false });
    plans.push(plan);
  }
  for (const p of plans) {
    log(`\n${p.day}${p.day === today ? ' (today)' : ' (tomorrow, in advance)'}`);
    log(`  edition: ${p.why.edition}`);
    if (p.edition) {
      log(`    No. ${p.edition.edition_no}  ${p.edition.headline}  [${p.edition.mood_tag}]`);
      for (const b of p.edition.tech_bytes) log(`    - ${b.text} (${b.source})`);
    }
    log(`  concept: ${p.why.concept}`);
    if (p.concept) log(`    ${p.concept.subject}: ${p.concept.title}`);
    if (!db) continue;
    if (p.edition) log(`    edition ${await db.put('daily_editions', 'edition_date', p.edition)}`);
    if (p.concept) log(`    concept ${await db.put('daily_concepts', 'concept_date', p.concept)}`);
  }
  log(dry ? '\nDry run: nothing was written.' : '\nDone. The site shows it within 15 minutes.');
  return plans;
}

const here = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (here) {
  const bank = JSON.parse(readFileSync(fileURLToPath(new URL('../src/core/data/dailyBank.json', import.meta.url)), 'utf8'));
  run({ argv: process.argv.slice(2), env: process.env, bank }).catch((e) => {
    console.error(`\nThe daily update failed: ${e.message}`);
    console.error('Nothing is broken on the site: it shows its own bank of editions and concepts until this works again.');
    process.exitCode = 1;
  });
}
