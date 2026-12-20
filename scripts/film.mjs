/**
 * The gameplay film, rendered hands-free: `npm run film` (builds first). No window opens, and one copy of the game runs at a time.
 *
 * 1. Capture: every shot in `src/teaser/film.ts` is the real game in one headless page (`?autospawn&solo=1&nosound=1&cine=1&ultra=1` plus
 *    the shot's staging), on `trailer/clock.js`'s stepped clock, so a slow GPU renders slower, never choppier. With every frame it keeps
 *    where the player and the camera were (`__cine.view()`), for the map in the corner. A `knock` shot plays on until Last Bench Dodge's
 *    knockout begins, keeps the second before it and goes on in slow motion. Shots whose spec has not changed are kept from the last run.
 * 2. Compose: `?teaser=film` (src/teaser/FilmCompositor.ts) lays the map, the names and the end card over the frames, one deterministic
 *    frame at a time, straight into ffmpeg; the music (`filmScore.ts`) is rendered offline in the same page, mastered and muxed.
 *
 *   npm run film                      tmp_launch/mvit-world-gta-16x9.mp4 (1920 x 1080, 30 fps)
 *   npm run film -- --only=bus,cycle  capture only these shots again, then compose
 *   npm run film -- --capture         capture only, and write tmp_launch/film/sheet.jpg (first, middle and last frame of every shot)
 *   npm run film -- --compose         compose only, from the frames already captured
 *   npm run film -- --tidy            after composing, delete the frames (the film, master.mp4, the music and the sheet stay)
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { FILM, FILM_FPS, FILM_LENGTH } from '../src/teaser/film.ts';
import { camPose } from '../src/teaser/edit.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const launch = path.join(root, 'tmp_launch');
const out = path.join(launch, 'film');
const FINAL = path.join(launch, 'mvit-world-gta-16x9.mp4');
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const only = args.has('only') ? new Set(args.get('only').split(',')) : null;
const doCapture = !args.has('compose');
const doCompose = !args.has('capture');
const BASE_Q = 'autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0';
const CLOCK = path.join(root, 'scripts', 'trailer', 'clock.js');
const W = 1920;
const H = 1080;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    if (url.startsWith('/__frames/')) {
      const file = path.join(out, url.slice('/__frames/'.length));
      if (!file.startsWith(out) || !existsSync(file)) return void res.writeHead(404).end();
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      return void res.end(await readFile(file));
    }
    let file = path.join(dist, url);
    if (!file.startsWith(dist) || !existsSync(file) || url.endsWith('/')) file = path.join(dist, 'index.html');
    try {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

if (!existsSync(path.join(dist, 'index.html'))) throw new Error('no dist/: run `npm run build` first (npm run film does)');
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
if (!hasFfmpeg && doCompose) throw new Error('ffmpeg is needed to compose');
await mkdir(out, { recursive: true });

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  channel: process.env.SHOTS_CHANNEL || 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
});
const secs = (ms) => `${(ms / 1000).toFixed(0)} s`;
const started = Date.now();
const frameCount = (shot) => Math.ceil(shot.len * FILM_FPS - 1e-6) + 2;
/** what a take depends on: its staging, not where it sits in the film (a take with enough frames serves a shot moved or trimmed) */
const specHash = (shot) =>
  createHash('sha1').update(JSON.stringify({ shot: { ...shot, at: undefined, len: undefined }, clock: readFileSync(CLOCK, 'utf8').length, v: 3 })).digest('hex').slice(0, 12);

/** One shot, one page: boot, stage in real time, hold the clock, warm up, then step and save every frame and where everyone was */
async function capture(shot) {
  const dir = path.join(out, shot.id);
  const hash = specHash(shot);
  const metaFile = path.join(dir, 'meta.json');
  if (!only?.has(shot.id) && existsSync(metaFile)) {
    const meta = JSON.parse(await readFile(metaFile, 'utf8'));
    if (meta.hash === hash && meta.frames >= frameCount(shot)) return console.log(`  ${shot.id}: kept`);
  }
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const t0 = Date.now();
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await context.addInitScript({ path: CLOCK });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 160)));
  try {
    const q = [BASE_Q, shot.q].filter(Boolean).join('&');
    await page.goto(`${base}?${q}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout((shot.live ?? 7) * 1000);
    // a staged spot (`at=x,z`) is reached by a timer a slow boot can push back: hold the clock only once the player stands there
    const spot = /(?:^|&)at=(-?[\d.]+),(-?[\d.]+)/.exec(q);
    if (spot) {
      const t1 = Date.now();
      const there = await page
        .waitForFunction(([x, z]) => { const p = window.__cine.player(); return Math.hypot(p[0] - x, p[2] - z) < 2.5; }, [Number(spot[1]), Number(spot[2])], { timeout: 60000, polling: 200 })
        .then(() => true, () => false);
      if (!there) bad.push('never reached its at=');
      else if (Date.now() - t1 > 300) await page.waitForTimeout(1500);
    }
    await page.evaluate(() => window.__vt.hold());

    const warm = shot.warm ?? 1.5;
    const total = frameCount(shot);
    const dt = 1000 / FILM_FPS;
    const sub = (shot.keys ?? []).some((k) => /^Key[WASD]$|^Shift/.test(k.code)) ? 2 : 1;
    const held = new Set();
    const cued = new Set();
    const cuesAt = async (t) => {
      for (const c of shot.cues ?? []) {
        if (t < c.at || cued.has(c.name)) continue;
        cued.add(c.name);
        if (!(await page.evaluate((n) => window.__cine.cue(n), c.name))) bad.push(`no cue "${c.name}"`);
      }
    };
    const keysAt = async (t) => {
      for (const k of shot.keys ?? []) {
        const id = `${k.code}@${k.from}`;
        const to = k.to ?? k.from + 0.12;
        if (t >= k.from && t < to && !held.has(id)) {
          held.add(id);
          await page.keyboard.down(k.code);
        } else if (t >= to && held.has(id)) {
          held.delete(id);
          await page.keyboard.up(k.code);
        }
      }
    };
    const step = async (t, ms, take) => {
      let pose = null;
      if (shot.cam) {
        const body = shot.cam.kind === 'track' ? await page.evaluate(() => window.__cine.player()) : [0, 0, 0];
        pose = camPose(shot.cam, Math.max(0, t), shot.len, body);
      }
      return page.evaluate(
        ([p, ms, take, k]) => {
          if (p) window.__cine.cam(p.from, p.at, p.fov, p.player);
          for (let i = 0; i < k; i++) window.__vt.step(ms / k);
          return { img: take ? document.querySelector('canvas').toDataURL('image/jpeg', 0.94) : '', view: window.__cine.view() };
        },
        [pose, ms, take, sub]
      );
    };
    const frames = [];
    const views = [];
    let knock = -1;
    if (shot.knock) {
      // play on until the knockout starts, keeping only the last `before` seconds; then slow motion to the end
      const keep = Math.round(shot.knock.before * FILM_FPS);
      for (let n = 0, t = 0; n < FILM_FPS * 60; n++, t += 1 / FILM_FPS) {
        await keysAt(t);
        await cuesAt(t);
        const r = await step(t, dt, true);
        frames.push(r.img);
        views.push(r.view);
        if (frames.length > keep + 1) (frames.shift(), views.shift());
        if (r.view[5]) {
          knock = frames.length - 1;
          break;
        }
      }
      if (knock < 0) bad.push('no knockout within a minute');
      while (frames.length < total) {
        const r = await step(0, dt * (knock >= 0 ? shot.knock.slow : 1), true);
        frames.push(r.img);
        views.push(r.view);
      }
    } else {
      for (let n = -Math.round(warm * FILM_FPS); n < total; n++) {
        const t = n / FILM_FPS;
        await keysAt(t);
        await cuesAt(t);
        const r = await step(t, dt, n >= 0);
        if (n >= 0) {
          frames.push(r.img);
          views.push(r.view);
        }
      }
    }
    for (let i = 0; i < total; i++) {
      const data = frames[i];
      await writeFile(path.join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    }
    await writeFile(metaFile, JSON.stringify({ hash, frames: total, views: views.slice(0, total), knock }));
    console.log(`  ${shot.id}: ${total} frames in ${secs(Date.now() - t0)}${knock >= 0 ? ` (knockout at frame ${knock})` : ''}${bad.length ? ` (${bad.length} page errors: ${bad[0]})` : ''}`);
  } finally {
    await context.close();
  }
}

function contactSheet() {
  const tiles = [];
  for (const s of FILM) {
    const dir = path.join(out, s.id);
    if (!existsSync(path.join(dir, 'meta.json'))) continue;
    const n = frameCount(s) - 3;
    for (const f of [0, Math.floor(n / 2), n]) tiles.push(path.join(dir, `${String(f).padStart(4, '0')}.jpg`));
  }
  if (!tiles.length) return;
  const tw = 480;
  const th = 270;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...tiles.flatMap((t) => ['-i', t]), '-filter_complex',
    `${tiles.map((_, i) => `[${i}:v]scale=${tw}:${th}[t${i}]`).join(';')};${tiles.map((_, i) => `[t${i}]`).join('')}xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % 3) * tw}_${Math.floor(i / 3) * th}`).join('|')}`,
    '-frames:v', '1', path.join(out, 'sheet.jpg')], { stdio: 'inherit' });
  if (r.status === 0) console.log(`  contact sheet: ${path.relative(root, path.join(out, 'sheet.jpg'))}`);
}

/** a little air on top (the groove is warm by design), one fixed gain to -14 LUFS (measured after it), then a limiter at -1.5 dBFS */
function master(raw, wav) {
  const air = 'treble=g=2.5:f=5000';
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', `${air},ebur128`, '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /Integrated loudness:\s*I:\s*(-?[\d.]+) LUFS/.exec(probe.stderr ?? '');
  const gain = m ? -14 - Number(m[1]) : 0;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `${air},volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=2:release=60:level=false`, '-ar', '48000', wav], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg could not master the music');
  console.log(`  music: ${m ? `${m[1]} LUFS raw, ${gain.toFixed(1)} dB to -14` : 'loudness not measured'}`);
}

async function compose() {
  const manifest = {};
  for (const s of FILM) {
    const meta = path.join(out, s.id, 'meta.json');
    manifest[s.id] = existsSync(meta) ? (({ frames, views, knock }) => ({ frames, views, knock }))(JSON.parse(await readFile(meta, 'utf8'))) : { frames: 0, views: [], knock: -1 };
  }
  const missing = FILM.filter((s) => !manifest[s.id].frames).map((s) => s.id);
  if (missing.length) console.log(`  no frames for ${missing.join(', ')} (black there)`);
  await writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest));

  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 160)));
  await page.goto(`${base}?teaser=film`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__film?.ready === true, null, { timeout: 60000 });

  // the music: the knockout where the recorder found it, the bell where the cycle shot presses H, the rain on its cue
  const at = (id) => FILM.find((s) => s.id === id);
  const ko = at('ko');
  const koTime = ko.at + Math.max(0, manifest.ko.knock) / FILM_FPS;
  const cycle = at('cycle');
  const bellAt = cycle.at + (cycle.keys?.find((k) => k.code === 'KeyH')?.from ?? -99);
  const sheru = at('sheru');
  const rainAt = sheru.at + (sheru.cues?.find((c) => c.name === 'rain')?.at ?? -99);
  const raw = path.join(out, 'music-raw.wav');
  const wav = path.join(out, 'music.wav');
  await writeFile(raw, Buffer.from(await page.evaluate(([a, b, c]) => window.__renderFilmScore(a, b, c), [koTime, bellAt, rainAt]), 'base64'));
  master(raw, wav);

  const masterFile = path.join(out, 'master.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FILM_FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '192k', '-t', FILM_LENGTH.toFixed(3), masterFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve) => ff.on('close', resolve));
  const frames = Math.round(FILM_LENGTH * FILM_FPS);
  const t0 = Date.now();
  for (let n = 0; n < frames; n++) {
    const data = await page.evaluate(async (i) => {
      await window.__film.frame(i);
      return document.querySelector('canvas').toDataURL('image/jpeg', 0.95);
    }, n);
    const jpg = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    if (n % 300 === 299) console.log(`  ${n + 1} / ${frames} frames (${secs(Date.now() - t0)})`);
  }
  ff.stdin.end();
  const code = await done;
  await context.close();
  if (bad.length) console.log(`  compositor errors: ${bad.slice(0, 3).join(' | ')}`);
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
  shareCut(masterFile, FINAL);
}

/** The copy to share: 1080p, two-pass to land under 25 MB (WhatsApp, Pages) */
function shareCut(master, file) {
  const audioKbps = 160;
  const log = path.join(out, 'x264pass');
  for (const target of [23, 21, 18]) {
    const videoKbps = Math.floor((target * 8 * 1024) / FILM_LENGTH - audioKbps);
    const v = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', `${videoKbps}k`, '-maxrate', `${Math.round(videoKbps * 1.8)}k`, '-bufsize', `${videoKbps * 3}k`,
      '-pix_fmt', 'yuv420p', '-passlogfile', log];
    const p1 = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, ...v, '-pass', '1', '-an', '-f', 'null', '-'], { stdio: 'inherit' });
    const p2 = p1.status === 0 && spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, ...v, '-pass', '2', '-c:a', 'aac', '-b:a', `${audioKbps}k`,
      '-movflags', '+faststart', file], { stdio: 'inherit' });
    if (!p2 || p2.status !== 0) throw new Error('ffmpeg could not write the film');
    const mb = statSync(file).size / (1024 * 1024);
    console.log(`  wrote ${path.relative(root, file)} (${mb.toFixed(1)} MB at ${videoKbps} kbit/s)`);
    if (mb < 25) break;
  }
  for (const f of readdirSync(out)) if (f.startsWith('x264pass')) rmSync(path.join(out, f), { force: true });
}

try {
  if (doCapture) {
    console.log(`Capturing (${W} x ${H}):`);
    for (const s of FILM) if (!only || only.has(s.id)) await capture(s);
    contactSheet();
  }
  if (doCompose) {
    console.log('Composing:');
    await compose();
    if (args.has('tidy')) {
      for (const s of FILM) rmSync(path.join(out, s.id), { recursive: true, force: true });
      for (const f of ['manifest.json', 'music-raw.wav']) rmSync(path.join(out, f), { force: true });
      console.log('  frames deleted (the film, the full-quality master.mp4, the music and the sheet stay)');
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`Done in ${secs(Date.now() - started)}.`);
