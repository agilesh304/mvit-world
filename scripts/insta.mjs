/**
 * The Instagram reels, rendered hands-free: `npm run insta` (builds first; `node scripts/insta.mjs` films the `dist/` there is). 1080 x 1920, 30 fps, into tmp_infra/reels/ (not in Git).
 * No window opens and one copy of the game runs at a time.
 *
 * 1. Capture: every take in `insta/takes.mjs` is the real game in one headless page (`?cine=1&ultra=1`, solo, no sound), staged by its test
 *    link, then its clock is held (`trailer/clock.js`) and moved on picture by picture: a slow GPU makes the render slower, never choppier.
 *    A take may slow its own time (`rate`), lay sub-frames over each other (`blur`) and wait for a moment (`until`).
 *    A take with `ui` films the whole phone screen instead (the stick, the buttons, the chat sheet, all of it real), `touches` are a thumb
 *    on it, and `chat` is what this computer's own server says is written in the room: made up, with the game's own students' names.
 * 2. Compose: `insta/reels/<id>.mjs` draws the film on a plain 2D canvas over those pictures (cuts, words, grade), piped into ffmpeg.
 * 3. Sound: `insta/sound.mjs` synthesises each reel's music and effects (nothing recorded, nothing licensed), mastered to -14 LUFS.
 *
 *   npm run insta                              everything that is not done yet
 *   npm run insta -- --reel=newyear            one reel (newyear, stone, vibes, dodge, cinematic, gathering, monsoon)
 *   npm run insta -- --takes=ny-gang --fresh   capture these takes again
 *   npm run insta -- --draft --takes=a,b       small and few pictures: a contact sheet of each take in tmp_infra/reels/work/draft/
 *   npm run insta -- --capture | --compose | --sound    one step only
 *   npm run insta -- --compose --at=3.2,7      stills of the composed film at these seconds
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'tmp_infra', 'reels');
const work = path.join(out, 'work');
const here = path.join(root, 'scripts', 'insta');
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const FPS = 30;
const [W, H] = [1080, 1920];
const REELS = ['newyear', 'stone', 'vibes', 'dodge', 'cinematic', 'gathering', 'monsoon'];
const FILES = { newyear: '1-new-year', stone: '2-kick-the-stone', vibes: '3-sitting-vibes', dodge: '4-back-bench-dodge', cinematic: '5-cinematic-campus', gathering: '6-new-year-together', monsoon: '7-cinematic-after-the-rain' };
const draft = args.has('draft');
const step = ['capture', 'compose', 'sound'].find((s) => args.has(s)) ?? 'all';
const reels = (args.get('reel') ?? (args.has('takes') ? '' : REELS.join(','))).split(',').filter((r) => REELS.includes(r));
const only = args.has('takes') ? new Set(args.get('takes').split(',')) : null;
const BASE_Q = 'autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0&id=1';

/** the room's chat of the take being filmed: its lines `[second, name, department, words]` and the take's own time */
let room = null;
const roomId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const inside = (dir, rest) => {
      const file = path.join(dir, rest);
      return file.startsWith(dir) && existsSync(file) ? file : null;
    };
    if (url === '/api/config' && room) return void res.writeHead(200, { 'content-type': 'application/json' }).end('{"chat":{"enabled":true}}');
    if (url === '/api/chat/room' && room) {
      res.writeHead(200, { 'content-type': 'application/json' });
      if (req.method === 'POST') return void res.end(JSON.stringify({ ok: true, line: { id: roomId(900 + room.sent++), who: 'me', name: 'Explorer', dept: 'CSE' } }));
      const lines = room.lines.filter((l) => l[0] <= room.t).map(([at, name, dept, body], i) => ({ id: roomId(i), who: name.toLowerCase(), name, dept, body, ago: Math.max(0, Math.round(room.t - at)) }));
      return void res.end(JSON.stringify({ ok: true, lines }));
    }
    let file = null;
    if (url.startsWith('/__takes/')) file = inside(path.join(work, 'takes'), url.slice(9));
    else if (url.startsWith('/__insta/')) file = inside(here, url.slice(9));
    else {
      file = url.endsWith('/') ? null : inside(dist, url);
      if (!file && !path.extname(url)) file = path.join(dist, 'index.html');
    }
    if (!file) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}
const run = (cmd, a, opt = {}) => {
  const r = spawnSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr ?? '').slice(-600)}`);
  return r;
};
const secs = (ms) => `${(ms / 1000).toFixed(0)} s`;
const text = (v) => (typeof v === 'function' ? v.toString() : v);

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('No dist/ build: npm run build first.');
  process.exit(1);
}
const { TAKES } = await import(pathToFileURL(path.join(here, 'takes.mjs')).href);
const films = {};
for (const r of REELS) {
  const f = path.join(here, 'reels', `${r}.mjs`);
  if (existsSync(f)) films[r] = await import(pathToFileURL(f).href);
}

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const launch = () =>
  chromium.launch({
    channel: process.env.SHOTS_CHANNEL || 'msedge',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-renderer-backgrounding', '--force-color-profile=srgb'],
  });
let browser = null;
// (what was still waiting on a page that went down)
process.on('unhandledRejection', (e) => /crash|closed/i.test(String(e)) || (console.error(e), process.exit(1)));

// ---------------------------------------------------------------- 1. the takes

const pictures = (take) => Math.ceil(take.len * FPS);
const hashOf = (take) => createHash('sha1').update(JSON.stringify(Object.fromEntries(Object.entries(take).map(([k, v]) => [k, text(v)]))) + W).digest('hex').slice(0, 12);

async function capture(id) {
  const take = TAKES[id];
  if (!take) throw new Error(`no take "${id}"`);
  const dir = path.join(work, draft ? 'draft' : 'takes', id);
  const metaFile = path.join(dir, 'meta.json');
  const hash = hashOf(take);
  if (!draft && !args.has('fresh') && existsSync(metaFile) && JSON.parse(readFileSync(metaFile, 'utf8')).hash === hash) return console.log(`  ${id}: kept`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const t0 = Date.now();
  const [w, h] = draft ? [432, 768] : [W, H];
  // a phone's own page size, and as many pixels to each of its points as fill the film
  const context = await browser.newContext(take.ui ? { viewport: { width: 405, height: 720 }, deviceScaleFactor: draft ? 1.5 : 8 / 3, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  room = take.chat ? { lines: take.chat, t: -1, sent: 0 } : null;
  // the wall clock the page reads (the chat's "11:32 pm"), for a take that names one
  if (take.clock) await context.addInitScript((ms) => { const [real, from] = [Date.now.bind(Date), Date.now()]; Date.now = () => ms + real() - from; }, Date.parse(take.clock));
  await context.addInitScript({ path: path.join(root, 'scripts', 'trailer', 'clock.js') });
  // the same chance on every take: a seeded Math.random, and this take's own storage
  await context.addInitScript(([seed, store]) => {
    let a = seed >>> 0;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    try {
      for (const [k, v] of Object.entries(store)) localStorage.setItem(k, v);
    } catch {}
  }, [take.seed ?? 7, take.store ?? {}]);
  const page = await context.newPage();
  const finger = take.ui ? await context.newCDPSession(page) : null;
  // nothing leaves this computer: only what the local server has
  await page.route('**/*', (r) => (r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()));
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  try {
    await page.goto(`${base}?${BASE_Q}&${take.ui ? 'touch=1&' : ''}${take.q}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
    // `ready`: a run of the bench, or a ride, under way; else `live` seconds of ordinary time
    if (take.ready) {
      const on = await page.waitForFunction((what) => (what === 'ride' ? window.__cine.ride()[4] === 1 : (window.__cine.dodge()?.time ?? 0) > 0.05), take.ready, { timeout: 60000, polling: 50 }).then(() => true, () => false);
      if (!on) bad.push(`no ${take.ready} came`);
    } else await page.waitForTimeout((take.live ?? 6) * 1000);
    const spot = /(?:^|&)at=(-?[\d.]+),(-?[\d.]+)/.exec(take.q);
    if (spot) {
      const there = await page
        .waitForFunction(([x, z]) => { const p = window.__cine.player(); return Math.hypot(p[0] - x, p[2] - z) < 2.5; }, [Number(spot[1]), Number(spot[2])], { timeout: 60000, polling: 200 })
        .then(() => true, () => false);
      if (!there) bad.push('never reached its at=');
    }
    await page.evaluate(() => window.__vt.hold());
    await page.addScriptTag({ path: path.join(here, 'stage.js') });
    if (take.hide) await page.addStyleTag({ content: `${take.hide}{display:none!important}` });
    await page.evaluate((s) => window.__insta.load(s), Object.fromEntries(Object.entries(take).map(([k, v]) => [k, text(v)])));

    // on to the moment: `skip` seconds in long steps, then picture by picture until it comes
    const long = take.skipStep ?? 50;
    for (let left = Math.round(((take.skip ?? 0) * 1000) / long); left > 0; left -= 20) await page.evaluate(([n, ms]) => { for (let i = 0; i < n; i++) window.__vt.step(ms); }, [Math.min(20, left), long]);
    if (take.until) {
      let n = 0;
      while (n++ < 900 && !(await page.evaluate(() => { if (window.__insta.until()) return true; window.__insta.frame(0, false, true); return window.__insta.until(); })));
      if (n >= 900) bad.push('its moment never came');
    }
    const held = new Set();
    const down = new Set();
    const cued = new Set();
    const total = pictures(take);
    const every = draft ? Math.max(1, Math.floor(total / (take.tiles ?? 8))) : 1;
    const shown = [];
    for (let n = -Math.round((take.warm ?? 1) * FPS); n < total; n++) {
      const t = n / FPS;
      for (const c of take.cues ?? [])
        if (t >= c.at && !cued.has(c.name)) {
          cued.add(c.name);
          if (!(await page.evaluate((k) => window.__cine.cue(k), c.name))) bad.push(`no cue "${c.name}"`);
        }
      for (const [i, k] of (take.keys ?? []).entries()) {
        const to = k.to ?? k.from + 0.12;
        if (t >= k.from && t < to && !held.has(i)) {
          held.add(i);
          await page.keyboard.down(k.code);
        } else if (t >= to && held.has(i)) {
          held.delete(i);
          await page.keyboard.up(k.code);
        }
      }
      if (room) room.t = t;
      for (const [i, k] of (take.touches ?? []).entries()) {
        const [x, y] = [0, 1].map((j) => k.path[0][j] + (k.path.at(-1)[j] - k.path[0][j]) * Math.min(1, Math.max(0, (t - k.from) / (k.glide ?? 0.35))));
        const at = [{ x, y, id: i + 1 }];
        if (t >= k.from && t < k.to) {
          await finger.send('Input.dispatchTouchEvent', { type: down.has(i) ? 'touchMove' : 'touchStart', touchPoints: at });
          down.add(i);
        } else if (t >= k.to && down.delete(i)) await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      for (const [i, p] of (take.does ?? []).entries())
        if (t >= p.at && !cued.has(`do${i}`)) {
          cued.add(`do${i}`);
          const el = page.locator(p.on).first();
          if (p.type) await el.pressSequentially(p.type, { timeout: 5000 });
          else await el.dispatchEvent('click', undefined, { timeout: 5000 });
        }
      const grab = n >= 0 && (!draft || n % every === Math.floor(every / 2));
      const data = await page.evaluate(([i, take]) => window.__insta.frame(i, take), [n, grab && !take.ui]);
      if (!grab) continue;
      const file = path.join(dir, `${String(n).padStart(4, '0')}.jpg`);
      shown.push(file);
      if (take.ui) {
        await page.screenshot({ path: file, type: 'jpeg', quality: 93 });
        continue;
      }
      await writeFile(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    }
    const found = await page.evaluate(() => window.__insta.found());
    await writeFile(metaFile, JSON.stringify({ hash, frames: total, found }));
    if (draft) console.log(`    ${JSON.stringify(found).slice(0, 240)}`);
    if (draft) {
      const tiles = shown.slice(0, take.tiles ?? 8);
      const cols = Math.min(8, tiles.length);
      run('ffmpeg', ['-y', '-loglevel', 'error', ...tiles.flatMap((f) => ['-i', f]), '-filter_complex',
        `${tiles.map((_, i) => `[${i}:v]scale=240:-1[t${i}]`).join(';')};${tiles.map((_, i) => `[t${i}]`).join('')}xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % cols) * 240}_${Math.floor(i / cols) * 427}`).join('|')}:fill=black`,
        '-frames:v', '1', path.join(work, 'draft', `${id}.jpg`)]);
    }
    console.log(`  ${id}: ${total} pictures in ${secs(Date.now() - t0)}${bad.length ? `  !! ${[...new Set(bad)].slice(0, 3).join(' | ')}` : ''}`);
  } finally {
    await context.close().catch(() => {});
  }
}

// ---------------------------------------------------------------- 2. the film

async function compose(id) {
  const film = films[id];
  const stills = args.has('at') ? args.get('at').split(',').map(Number) : null;
  const missing = film.takes.filter((t) => !existsSync(path.join(work, 'takes', t, 'meta.json')));
  if (missing.length && !stills) throw new Error(`${id}: no pictures of ${missing.join(', ')}`);
  const t0 = Date.now();
  const context = await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 200)));
  try {
    await page.goto(`${base}__insta/compose.html?reel=${id}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__film?.ready || window.__film?.error, null, { timeout: 60000 });
    const err = await page.evaluate(() => window.__film.error);
    if (err) throw new Error(err);
    const picture = async (t, q) => {
      const data = await page.evaluate(([a, b]) => window.__film.picture(a, b), [t, q]);
      return Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    };
    if (stills) {
      const dir = path.join(work, 'stills');
      await mkdir(dir, { recursive: true });
      const files = [];
      for (const t of stills) {
        const f = path.join(dir, `${id}-${t.toFixed(2)}.jpg`);
        await writeFile(f, await picture(t, 0.9));
        files.push(f);
      }
      const cols = Math.min(6, files.length);
      run('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((f) => ['-i', f]), '-filter_complex',
        `${files.map((_, i) => `[${i}:v]scale=300:-1[t${i}]`).join(';')};${files.map((_, i) => `[t${i}]`).join('')}${files.length > 1 ? `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % cols) * 300}_${Math.floor(i / cols) * 533}`).join('|')}:fill=black` : 'null'}`,
        '-frames:v', '1', path.join(work, `${id}-stills.jpg`)]);
      console.log(`  ${id}: stills in ${secs(Date.now() - t0)} (${path.relative(root, path.join(work, `${id}-stills.jpg`))})${bad.length ? `  !! ${bad[0]}` : ''}`);
      return;
    }
    const silent = path.join(work, `${id}-picture.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-',
      '-vf', 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '13', '-profile:v', 'high', '-r', String(FPS), silent], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise((ok, no) => ff.on('close', (c) => (c === 0 ? ok() : no(new Error('ffmpeg could not write the picture')))));
    const total = Math.round(film.LENGTH * FPS);
    for (let n = 0; n < total; n++) if (!ff.stdin.write(await picture(n / FPS, 0.94))) await new Promise((r) => ff.stdin.once('drain', r));
    ff.stdin.end();
    await done;
    console.log(`  ${id}: ${total} pictures composed in ${secs(Date.now() - t0)}${bad.length ? `  !! ${bad[0]}` : ''}`);
  } finally {
    await context.close();
  }
}

// ---------------------------------------------------------------- 3. the sound, and the file to post

async function sound(id) {
  const t0 = Date.now();
  const { render } = await import(pathToFileURL(path.join(here, 'sound.mjs')).href);
  const raw = path.join(work, `${id}-raw.wav`);
  await writeFile(raw, render(id, films[id]));
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /Integrated loudness:\s*I:\s*(-?[\d.]+) LUFS/.exec(probe.stderr ?? '');
  const gain = m ? -14 - Number(m[1]) : 0;
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.7:attack=2:release=60:level=false`, '-ar', '48000', path.join(work, `${id}.wav`)]);
  console.log(`  ${id}: sound in ${secs(Date.now() - t0)} (${m ? `${m[1]} LUFS, ${gain.toFixed(1)} dB to -14` : 'loudness not measured'})`);
}
function join(id) {
  const file = path.join(out, `mvit-reel-${FILES[id]}.mp4`);
  const len = films[id].LENGTH.toFixed(3);
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(work, `${id}-picture.mp4`), '-i', path.join(work, `${id}.wav`), '-map', '0:v:0', '-map', '1:a:0',
    // Instagram encodes it again: a clean 16 Mbit/s at most, and small enough to send to a phone
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-maxrate', '16M', '-bufsize', '24M', '-profile:v', 'high', '-g', String(FPS * 2), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '256k', '-t', len, '-movflags', '+faststart', file]);
  const info = run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate:format=duration,size', '-of', 'csv=p=0', file]).stdout.trim().replace(/\s+/g, ' ');
  console.log(`  ${path.relative(root, file)}  ${info}`);
}

try {
  await mkdir(work, { recursive: true });
  const wanted = [...new Set([...(only ?? []), ...(only ? [] : reels.flatMap((r) => films[r]?.takes ?? []))])];
  if (step !== 'sound') browser = await launch();
  if (step === 'all' || step === 'capture')
    for (const id of wanted) {
      try {
        // a page can run out of memory on a small computer: once more, in a fresh browser
        await capture(id).catch(async (e) => {
          if (!/crash|closed/i.test(String(e.message))) throw e;
          console.log(`  ${id}: the page went down, once more`);
          await browser.close().catch(() => {});
          browser = await launch();
          await capture(id);
        });
      } catch (e) {
        console.log(`  ${id}: FAILED ${String(e.message).slice(0, 300)}`);
        if (step === 'all') throw e;
      }
    }
  if (!draft && !only && step !== 'capture')
    for (const id of reels) {
      if (step !== 'sound') await compose(id);
      if (args.has('at')) continue;
      if (step !== 'compose') await sound(id);
      if (existsSync(path.join(work, `${id}-picture.mp4`)) && existsSync(path.join(work, `${id}.wav`))) join(id);
    }
} finally {
  await browser?.close();
  server.close();
}
