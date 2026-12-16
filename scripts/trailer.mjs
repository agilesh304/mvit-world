/**
 * The teaser, rendered hands-free: `npm run trailer` (builds first). No window opens, and only one copy of the game runs at a time.
 *
 * 1. Capture: every shot in `src/teaser/edit.ts` is the real game in one headless page (`?autospawn&solo=1&nosound=1&cine=1&ultra=1` plus the
 *    shot's staging params). `trailer/clock.js` owns the page's time: the game boots and stages in real time, then the clock is held and moved
 *    on one 1/30 s step at a time; each step's picture is read from the canvas in the same task and saved as a JPEG. A slow GPU makes the
 *    render slower, never choppier. Shots whose spec has not changed are kept from the last run.
 * 2. Compose: `?teaser=1&fmt=...` (src/teaser/Compositor.ts, no WebGL) lays the type, curtain, grade and grain over those frames, one
 *    deterministic frame at a time, piped straight into ffmpeg; the score (`score.ts`) is rendered offline to a WAV in the same page and muxed.
 *
 *   npm run trailer                          both formats: tmp_trailer/mvit-world-teaser-16x9.mp4 and -9x16.mp4 (1080p, under 25 MB,
 *                                            to share as they are), plus -master.mp4 copies at full quality
 *   npm run trailer -- --fmt=land            16:9 only (or --fmt=port)
 *   npm run trailer -- --only=star,bell      capture only these shots (the others stay as they are), then compose
 *   npm run trailer -- --capture             capture only, and write a contact sheet per format (tmp_trailer/<fmt>/sheet.jpg)
 *   npm run trailer -- --compose             compose only, from the frames already captured
 *   npm run trailer -- --audio               the score only: render, master and remux it under the composed films
 *   npm run trailer -- --fresh               recapture everything
 *   SHOTS_CHANNEL=chrome npm run trailer     Chrome instead of Edge
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { SHOTS, FPS, LENGTH, camPose, lapseHour } from '../src/teaser/edit.ts';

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
const audioOnly = args.has('audio');
const doCapture = !args.has('compose') && !audioOnly;
const doCompose = !args.has('capture') && !audioOnly;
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
    // a staged spot (`at=x,z`) is reached by a timer that a slow boot can push back: hold the clock only once the player stands there
    const spot = /(?:^|&)at=(-?[\d.]+),(-?[\d.]+)/.exec(q);
    if (spot) {
      const t1 = Date.now();
      const there = await page
        .waitForFunction(([x, z]) => { const p = window.__cine.player(); return Math.hypot(p[0] - x, p[2] - z) < 2.5; }, [Number(spot[1]), Number(spot[2])], { timeout: 60000, polling: 200 })
        .then(() => true, () => false);
      if (!there) bad.push('never reached its at=');
      else if (Date.now() - t1 > 300) await page.waitForTimeout(1500); // late arrival: let the camera and the dog settle
    }
    await page.evaluate(() => window.__vt.hold());
    if (shot.aim) await page.evaluate(([y, p]) => window.__leagueAim?.(y, p), shot.aim);

    const warm = shot.warm ?? 1.5;
    const total = frameCount(shot);
    const dt = 1000 / FPS;
    // the player's controller takes at most about 1/45 s a step: at 1/30 s it covers two thirds of the ground while everybody else runs at
    // full speed (PT Sir caught every sprint). A shot where the player moves steps twice a frame and keeps the second picture
    const sub = (shot.keys ?? []).some((k) => /^Key[WASD]$|^Shift/.test(k.code)) ? 2 : 1;
    const fovScale = fmtId === 'port' ? (shot.portraitFov ?? 1.5) : 1;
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
    const n0 = -Math.round(warm * FPS);
    for (let n = n0; n < total; n++) {
      const t = n / FPS;
      await keysAt(t);
      await cuesAt(t);
      const hour = lapseHour(shot, t);
      let pose = null;
      if (shot.cam) {
        const body = shot.cam.kind === 'track' ? await page.evaluate(() => window.__cine.player()) : [0, 0, 0];
        pose = camPose(shot.cam, t, shot.len, body);
        pose.fov = Math.min(80, pose.fov * fovScale);
      }
      const grab = n >= 0;
      const data = await page.evaluate(
        ([p, ms, take, h, k]) => {
          if (h !== null) window.__cine.hour(h);
          if (p) window.__cine.cam(p.from, p.at, p.fov, p.player);
          for (let i = 0; i < k; i++) window.__vt.step(ms / k);
          return take ? document.querySelector('canvas').toDataURL('image/jpeg', 0.94) : '';
        },
        [pose, dt, grab, hour, sub]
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

/**
 * The score's master: one fixed gain to the streaming norm (-14 LUFS integrated, measured first), then a brick-wall limiter at -3 dBFS (headroom for the AAC encoder's overshoot).
 * Static on purpose: a one-pass loudnorm levels as it goes, and lifted the ticking open above the drop.
 */
function master(raw, wav) {
  const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /Integrated loudness:\s*I:\s*(-?[\d.]+) LUFS/.exec(probe.stderr ?? '');
  const gain = m ? -14 - Number(m[1]) : 0;
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.708:attack=1:release=50:level=false`, '-ar', '48000', wav], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg could not master the score');
  console.log(`  score: ${m ? `${m[1]} LUFS raw, ${gain.toFixed(1)} dB to -14` : 'loudness not measured'}, limited at -3 dBFS`);
}

/** `--audio`: render and master the score again and lay it under the pictures already composed (no recompose), then the share cuts */
async function reAudio() {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const page = await context.newPage();
  await page.goto(`${base}?teaser=1&fmt=land`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__renderTeaserScore === 'function', null, { timeout: 60000 });
  const raw = path.join(out, 'score-raw.wav');
  const wav = path.join(out, 'score.wav');
  await writeFile(raw, Buffer.from(await page.evaluate(() => window.__renderTeaserScore()), 'base64'));
  await context.close();
  master(raw, wav);
  for (const f of fmts) {
    const name = FORMATS[f].name;
    const masterFile = path.join(out, `mvit-world-teaser-${name}-master.mp4`);
    if (!existsSync(masterFile)) continue;
    const tmp = path.join(out, `remux-${name}.mp4`);
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', masterFile, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
      '-t', LENGTH.toFixed(3), '-movflags', '+faststart', tmp], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg could not remux the score');
    await rm(masterFile);
    await writeFile(masterFile, await readFile(tmp));
    await rm(tmp);
    console.log(`  new score under ${path.relative(root, masterFile)}`);
    shareCut(masterFile, path.join(out, `mvit-world-teaser-${name}.mp4`));
  }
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

  const masterFile = path.join(out, `mvit-world-teaser-${fmt.name}-master.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '192k', '-t', LENGTH.toFixed(3), masterFile], { stdio: ['pipe', 'inherit', 'inherit'] });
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
  console.log(`  wrote ${path.relative(root, masterFile)}`);
  shareCut(masterFile, path.join(out, `mvit-world-teaser-${fmt.name}.mp4`));
}

/** The copy to post or send: full 1080p, two-pass to a bitrate that lands near 22 MB, checked under the 25 MB cap (WhatsApp, Pages) */
const CAP_MB = 25;
function shareCut(master, file) {
  const audioKbps = 128;
  const log = path.join(out, 'x264pass');
  for (const target of [22, 20, 17]) {
    const videoKbps = Math.floor((target * 8 * 1024) / LENGTH - audioKbps);
    const v = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', `${videoKbps}k`, '-maxrate', `${Math.round(videoKbps * 1.8)}k`, '-bufsize', `${videoKbps * 3}k`,
      '-pix_fmt', 'yuv420p', '-passlogfile', log];
    const p1 = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, ...v, '-pass', '1', '-an', '-f', 'null', '-'], { stdio: 'inherit' });
    const p2 = p1.status === 0 && spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', master, ...v, '-pass', '2', '-c:a', 'aac', '-b:a', `${audioKbps}k`,
      '-movflags', '+faststart', file], { stdio: 'inherit' });
    if (!p2 || p2.status !== 0) throw new Error('ffmpeg could not write the share cut');
    const mb = statSync(file).size / (1024 * 1024);
    console.log(`  wrote ${path.relative(root, file)} (${mb.toFixed(1)} MB at ${videoKbps} kbit/s)`);
    if (mb < CAP_MB) break;
  }
  for (const f of readdirSync(out)) if (f.startsWith('x264pass')) rmSync(path.join(out, f), { force: true });
}

try {
  if (doCapture) {
    for (const f of fmts) {
      console.log(`Capturing ${f} (${FORMATS[f].w} x ${FORMATS[f].h}):`);
      for (const s of SHOTS) if (!only || only.has(s.id)) await capture(s, f);
      if (hasFfmpeg) contactSheet(f);
    }
  }
  if (audioOnly) await reAudio();
  if (doCompose) for (const f of fmts) {
    console.log(`Composing ${f}:`);
    await compose(f);
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`Done in ${secs(Date.now() - started)}.`);
