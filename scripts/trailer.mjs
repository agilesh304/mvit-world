/**
 * The launch trailer, rendered hands-free: `npm run trailer` (builds first). No window opens, and only one copy of the game runs at a time.
 *
 * 1. Capture: every shot in `src/teaser/edit.ts` is the real game in one headless page (`?autospawn&solo=1&nosound=1&cine=1&ultra=1` plus the
 *    shot's staging params). `trailer/clock.js` owns the page's time: the game boots and stages in real time, then the clock is held and moved
 *    on one 1/30 s step at a time; each step's picture is read from the canvas in the same task and saved as a JPEG. A slow GPU makes the
 *    render slower, never choppier. Shots whose spec has not changed are kept from the last run.
 * 2. Compose: `?teaser=1&fmt=...` (src/teaser/Compositor.ts, no WebGL) lays the type, curtain, grade and grain over those frames, one
 *    deterministic frame at a time, piped straight into ffmpeg; the score (`score.ts`) is rendered offline to a WAV in the same page and muxed.
 *
 *   npm run trailer                          both formats: tmp_trailer/mvit-world-trailer-16x9.mp4 and -9x16.mp4
 *   npm run trailer -- --fmt=land            16:9 only (or --fmt=port)
 *   npm run trailer -- --only=star,bell      recapture these shots (the others are kept), then compose
 *   npm run trailer -- --capture             capture only, and write a contact sheet per format (tmp_trailer/<fmt>/sheet.jpg)
 *   npm run trailer -- --compose             compose only, from the frames already captured
 *   npm run trailer -- --fresh               recapture everything
 *   SHOTS_CHANNEL=chrome npm run trailer     Chrome instead of Edge
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SHOTS, FPS, LENGTH, camPose } from '../src/teaser/edit.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'tmp_trailer');
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const FORMATS = {
  land: { w: 1920, h: 1080, name: '16x9' },
  port: { w: 1080, h: 1920, name: '9x16' },
};
const fmts = (args.get('fmt') ?? 'land,port').split(',').filter((f) => f in FORMATS);
const only = args.has('only') ? new Set(args.get('only').split(',')) : null;
const doCapture = !args.has('compose');
const doCompose = !args.has('capture');
const BASE_Q = 'autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0';
const CLOCK = path.join(root, 'scripts', 'trailer', 'clock.js');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
    // the captured frames, for the compositor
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

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('No dist/ build. Run `npm run trailer` (it builds first) or `npx vite build`.');
  process.exit(1);
}
const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
if (doCompose && !hasFfmpeg) {
  console.error('ffmpeg is not on PATH: it is needed to write the video (winget install Gyan.FFmpeg). `--capture` works without it.');
  process.exit(1);
}
if (args.has('fresh')) await rm(out, { recursive: true, force: true });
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

const frameCount = (shot) => Math.ceil(shot.len * FPS) + 2;
const specHash = (shot, fmt) => createHash('sha1').update(JSON.stringify({ shot, fmt, clock: readFileSync(CLOCK, 'utf8').length })).digest('hex').slice(0, 12);

/** One shot, one page: boot, stage in real time, hold the clock, warm up, then step and save every frame */
async function capture(shot, fmtId) {
  const fmt = FORMATS[fmtId];
  const dir = path.join(out, fmtId, shot.id);
  const hash = specHash(shot, fmtId);
  const metaFile = path.join(dir, 'meta.json');
  if (!only?.has(shot.id) && existsSync(metaFile)) {
    const meta = JSON.parse(await readFile(metaFile, 'utf8'));
    if (meta.hash === hash && meta.frames === frameCount(shot)) return console.log(`  ${fmtId} ${shot.id}: kept`);
  }
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const t0 = Date.now();
  const context = await browser.newContext({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  await context.addInitScript({ path: CLOCK });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 160)));
  try {
    const q = [BASE_Q, shot.q, fmtId === 'port' ? shot.portraitQ : ''].filter(Boolean).join('&');
    await page.goto(`${base}?${q}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout((shot.live ?? 7) * 1000);
    await page.evaluate(() => window.__vt.hold());
    if (shot.aim) await page.evaluate(([y, p]) => window.__leagueAim?.(y, p), shot.aim);

    const warm = shot.warm ?? 1.5;
    const total = frameCount(shot);
    const dt = 1000 / FPS;
    const fovScale = fmtId === 'port' ? (shot.portraitFov ?? 1.5) : 1;
    const held = new Set();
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
    const n0 = -Math.round(warm * FPS);
    for (let n = n0; n < total; n++) {
      const t = n / FPS;
      await keysAt(t);
      let pose = null;
      if (shot.cam) {
        const body = shot.cam.kind === 'track' ? await page.evaluate(() => window.__cine.player()) : [0, 0, 0];
        pose = camPose(shot.cam, t, shot.len, body);
        pose.fov = Math.min(80, pose.fov * fovScale);
      }
      const grab = n >= 0;
      const data = await page.evaluate(
        ([p, ms, take]) => {
          if (p) window.__cine.cam(p.from, p.at, p.fov, p.player);
          window.__vt.step(ms);
          return take ? document.querySelector('canvas').toDataURL('image/jpeg', 0.94) : '';
        },
        [pose, dt, grab]
      );
      if (grab) await writeFile(path.join(dir, `${String(n).padStart(4, '0')}.jpg`), Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    }
    await writeFile(metaFile, JSON.stringify({ hash, frames: total, w: fmt.w, h: fmt.h }));
    console.log(`  ${fmtId} ${shot.id}: ${total} frames in ${secs(Date.now() - t0)}${bad.length ? ` (${bad.length} page errors: ${bad[0]})` : ''}`);
  } finally {
    await context.close();
  }
}

/** first, middle and last frame of every shot side by side, to check the staging at a glance */
function contactSheet(fmtId) {
  const fmt = FORMATS[fmtId];
  const tiles = [];
  for (const s of SHOTS) {
    const dir = path.join(out, fmtId, s.id);
    if (!existsSync(dir)) continue;
    const n = frameCount(s) - 3;
    for (const f of [0, Math.floor(n / 2), n]) tiles.push(path.join(dir, `${String(f).padStart(4, '0')}.jpg`));
  }
  if (!tiles.length) return;
  const tw = fmtId === 'land' ? 480 : 270;
  const th = Math.round((tw * fmt.h) / fmt.w);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...tiles.flatMap((t) => ['-i', t]), '-filter_complex',
    `${tiles.map((_, i) => `[${i}:v]scale=${tw}:${th}[t${i}]`).join(';')};${tiles.map((_, i) => `[t${i}]`).join('')}xstack=inputs=${tiles.length}:layout=${tiles.map((_, i) => `${(i % 3) * tw}_${Math.floor(i / 3) * th}`).join('|')}`,
    '-frames:v', '1', path.join(out, fmtId, 'sheet.jpg')], { stdio: 'inherit' });
  if (r.status === 0) console.log(`  contact sheet: ${path.relative(root, path.join(out, fmtId, 'sheet.jpg'))}`);
}

/** The score's master: a limiter on the hits, then loudness to the streaming norm (-14 LUFS, peaks under -1.5 dBTP) */
function master(raw, wav) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', 'alimiter=limit=0.7:attack=2:release=60,loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', wav], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg could not master the score');
}

/** The compositor page, one screenshot per frame, straight into ffmpeg; then the score under it */
async function compose(fmtId) {
  const fmt = FORMATS[fmtId];
  const manifest = {};
  for (const s of SHOTS) {
    const meta = path.join(out, fmtId, s.id, 'meta.json');
    manifest[s.id] = existsSync(meta) ? JSON.parse(await readFile(meta, 'utf8')).frames : 0;
  }
  const missing = Object.entries(manifest).filter(([, n]) => !n).map(([id]) => id);
  if (missing.length) console.log(`  ${fmtId}: no frames for ${missing.join(', ')} (black there)`);
  await writeFile(path.join(out, fmtId, 'manifest.json'), JSON.stringify(manifest));

  const context = await browser.newContext({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto(`${base}?teaser=1&fmt=${fmtId}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__trailer?.ready === true, null, { timeout: 60000 });
  const raw = path.join(out, `score-raw.wav`);
  const wav = path.join(out, `score.wav`);
  if (!existsSync(wav) || fmtId === fmts[0]) {
    await writeFile(raw, Buffer.from(await page.evaluate(() => window.__renderTeaserScore()), 'base64'));
    master(raw, wav);
  }

  const file = path.join(out, `mvit-world-trailer-${fmt.name}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '192k', '-t', LENGTH.toFixed(3), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve) => ff.on('close', resolve));
  const frames = Math.round(LENGTH * FPS);
  const t0 = Date.now();
  for (let n = 0; n < frames; n++) {
    await page.evaluate((i) => window.__trailer.frame(i), n);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    if (n % 300 === 299) console.log(`  ${fmtId}: ${n + 1} / ${frames} frames (${secs(Date.now() - t0)})`);
  }
  ff.stdin.end();
  const code = await done;
  await context.close();
  if (bad.length) console.log(`  compositor errors: ${bad.slice(0, 3).join(' | ')}`);
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`);
  console.log(`  wrote ${path.relative(root, file)}`);
  // a light copy to send on WhatsApp or post as a Reel: 720 wide, about 3 Mbit/s (about 25 MB for the minute)
  const share = path.join(out, `mvit-world-trailer-${fmt.name}-share.mp4`);
  const size = fmtId === 'land' ? '1280:720' : '720:1280';
  const s = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-vf', `scale=${size}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'slow', '-b:v', '2800k',
    '-maxrate', '3500k', '-bufsize', '7000k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '128k', share], { stdio: 'inherit' });
  if (s.status === 0) console.log(`  wrote ${path.relative(root, share)}`);
}

try {
  if (doCapture) {
    for (const f of fmts) {
      console.log(`Capturing ${f} (${FORMATS[f].w} x ${FORMATS[f].h}):`);
      for (const s of SHOTS) await capture(s, f);
      if (hasFfmpeg) contactSheet(f);
    }
  }
  if (doCompose) for (const f of fmts) {
    console.log(`Composing ${f}:`);
    await compose(f);
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`Done in ${secs(Date.now() - started)}.`);
