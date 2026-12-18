/**
 * The reel, rendered hands-free (no window opens): `npm run reel`. Records the game's shots of `src/reel/reel.ts` the way the teaser's recorder
 * does (`scripts/trailer.mjs`: one headless page per shot, the page's clock held and stepped by `trailer/clock.js`), at 24 frames a second
 * to match the real drone clip, with the lens's exposure and the hour set every frame; then cuts them with the real footage in ffmpeg.
 *
 *   npm run reel                         both formats: tmp_reel/reel-flare-16x9.mp4 and -9x16.mp4
 *   npm run reel -- --fmt=port           one format (land or port)
 *   npm run reel -- --capture            record only;   --compose: cut only, from the frames already recorded
 *   npm run reel -- --only=sundial       only these shots (by id)
 *   npm run reel -- --edit               the whole edit (EDIT in reel.ts) from the frames already recorded: tmp_reel/reel-edit-*.mp4, its cue
 *                                        track reel-cues-*.wav (swap it for music) and the cut times reel-beats-*.txt; with --share, smaller
 *   npm run reel -- --share              a smaller file for posting (CRF 22, at most 12 Mb/s) in place of the master (CRF 17)
 *   npm run reel -- --onion              the matching guide: the game's first 1.5 s (with the game's exposure, no burn) laid at 50% over
 *                                        the real clip as it carries on after the cut, as a video and a contact sheet (tmp_reel/onion-*)
 *   SHOTS_CHANNEL=chrome npm run reel    Chrome instead of Edge
 *
 * Needs ffmpeg on PATH, a build in dist/ (the npm script builds first) and the drone clip at `REAL.file` (not in git).
 */
import { createServer } from 'node:http';
import { readFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { camPose } from '../src/teaser/edit.ts';
import { REAL, REEL_FPS, SHOTS, reelExposure, reelHour, reelKeys, BASE_EXPOSURE, EDIT, BEAT, CARD } from '../src/reel/reel.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'tmp_reel');
const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const FORMATS = { land: { w: 1920, h: 1080, name: '16x9' }, port: { w: 1080, h: 1920, name: '9x16' } };
const fmts = (args.get('fmt') ?? 'land,port').split(',').filter((f) => f in FORMATS);
const onion = args.has('onion');
/** film grain: light (was 5, which also cost the encoder dearly) */
const GRAIN = 3;
/** `--share`: a smaller file for posting (CRF 22, capped at 12 Mb/s) in place of the near-lossless master (CRF 17) */
const ENCODE = args.has('share') ? ['-crf', '22', '-maxrate', '12M', '-bufsize', '24M'] : ['-crf', '17'];
const SUFFIX = args.has('share') ? '-share' : '';
const only = args.has('only') ? new Set(args.get('only').split(',')) : null;
const doCapture = !args.has('compose');
const doCompose = !args.has('capture') && !onion;
const BASE_Q = 'autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0';
const CLOCK = path.join(root, 'scripts', 'trailer', 'clock.js');
const FONT = 'C\\:/Windows/Fonts/bahnschrift.ttf';
const realFile = path.join(root, REAL.file);

for (const [ok, msg] of [
  [existsSync(path.join(dist, 'index.html')), 'No dist/ build: run `npm run reel` (it builds first).'],
  [spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0, 'ffmpeg is not on PATH.'],
  [existsSync(realFile), `The drone clip is not at ${REAL.file}.`],
]) if (!ok) { console.error(msg); process.exit(1); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm' };
function serve() {
  const server = createServer(async (req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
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

const ff = (argv, what) => {
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...argv], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg could not ${what}`);
};
const frames = (len) => Math.ceil(len * REEL_FPS);
const pad = (n) => String(n).padStart(4, '0');

/** One shot, one page: boot, reach the staged spot, hold the clock, then step 1/24 s and save each picture */
async function capture(browser, base, shot, fmtId, { clean = false, len = shot.len } = {}) {
  const fmt = FORMATS[fmtId];
  const id = clean ? `${shot.id}~clean` : shot.id;
  const dir = path.join(out, fmtId, id);
  const hash = createHash('sha1').update(JSON.stringify({ shot, fmtId, clean, len, clock: readFileSync(CLOCK, 'utf8').length, dist: readFileSync(path.join(dist, 'index.html'), 'utf8') })).digest('hex').slice(0, 12);
  const metaFile = path.join(dir, 'meta.json');
  if (existsSync(metaFile) && !args.has('fresh') && JSON.parse(await readFile(metaFile, 'utf8')).hash === hash) return console.log(`  ${fmtId} ${id}: kept`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const t0 = Date.now();
  const context = await browser.newContext({ viewport: { width: fmt.w, height: fmt.h }, deviceScaleFactor: 1 });
  await context.addInitScript({ path: CLOCK });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  try {
    const q = `${BASE_Q}&${shot.q}`;
    await page.goto(`${base}?${q}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(7000);
    const spot = /(?:^|&)at=(-?[\d.]+),(-?[\d.]+)/.exec(q);
    if (spot) {
      const there = await page
        .waitForFunction(([x, z]) => { const p = window.__cine.player(); return Math.hypot(p[0] - x, p[2] - z) < 2.5; }, [Number(spot[1]), Number(spot[2])], { timeout: 60000, polling: 200 })
        .then(() => true, () => false);
      if (!there) bad.push('never reached its at=');
      await page.waitForTimeout(1500);
    }
    await page.evaluate(() => window.__vt.hold());
    const dt = 1000 / REEL_FPS;
    const cam = reelKeys(shot, fmtId);
    // the player's controller takes at most about 1/45 s a step: a shot where the player moves steps twice a frame (as the teaser's)
    const sub = (shot.keys ?? []).some((k) => /^Key[WASD]$|^Shift/.test(k.code)) ? 2 : 1;
    const held = new Set();
    const keysAt = async (t) => {
      for (const k of shot.keys ?? []) {
        const key = `${k.code}@${k.from}`;
        const to = k.to ?? k.from + 0.12;
        if (t >= k.from && t < to && !held.has(key)) {
          held.add(key);
          await page.keyboard.down(k.code);
        } else if (t >= to && held.has(key)) {
          held.delete(key);
          await page.keyboard.up(k.code);
        }
      }
    };
    // warm-up on the first pose (default a second): shadows, the palette, the exposure settle; keys may start in it
    const n0 = -Math.round((shot.warm ?? 1.0) * REEL_FPS);
    for (let n = n0; n < frames(len); n++) {
      const tk = n / REEL_FPS;
      const t = Math.max(0, tk);
      await keysAt(tk);
      const body = cam.kind === 'track' ? await page.evaluate(() => window.__cine.player()) : [0, 0, 0];
      const pose = camPose(cam, t, shot.len, body);
      const data = await page.evaluate(
        ([p, ms, take, h, ex, k]) => {
          if (h !== null) window.__cine.hour(h);
          window.__cine.exposure(ex);
          window.__cine.cam(p.from, p.at, p.fov, p.player);
          for (let i = 0; i < k; i++) window.__vt.step(ms / k);
          return take ? document.querySelector('canvas').toDataURL('image/jpeg', 0.95) : '';
        },
        [pose, dt, n >= 0, reelHour(shot, t), clean ? BASE_EXPOSURE : reelExposure(shot, t), sub]
      );
      if (n >= 0) await writeFile(path.join(dir, `${pad(n)}.jpg`), Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    }
    await writeFile(metaFile, JSON.stringify({ hash, frames: frames(len) }));
    console.log(`  ${fmtId} ${id}: ${frames(len)} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s${bad.length ? ` (${bad.length} page errors: ${bad[0]})` : ''}`);
  } finally {
    await context.close();
  }
}

/**
 * The real clip as each format shows it: 16:9 whole, 9:16 a 608 px crop (the same lens, so the game's shots keep their field of view) that
 * drifts to centre the doorway before the cut. `len` is how long the clip runs in this cut (its own time starts at 0)
 */
function realView(fmtId, len) {
  if (fmtId === 'land') return 'scale=1920:1080';
  const { from, to, drift } = REAL.portCrop;
  const k = `clip((t-${(len - drift).toFixed(3)})/${drift.toFixed(3)}\,0\,1)`;
  return `crop=608:1080:x='${from}+${to - from}*(${k})*(${k})*(3-2*(${k}))':y=0,scale=1080:1920:flags=lanczos,unsharp=5:5:0.6`;
}

/**
 * The minimal clock: "11:30 IST" running to "17:40 IST" with the shot's hour. ffmpeg's expression is the same smoothstep as `reelHour`,
 * in minutes; it shows from `show` seconds into the 3D part (below 0: from the first frame)
 */
function clockFilter(fmtId, shot, offset, show, end = Infinity) {
  return clockAt(fmtId, shot.hours, offset, show < 0 ? -Infinity : offset + show, end);
}

/**
 * The clock in a timeline: `hours` as a shot's (or a fixed hour), its time `offset` (where the shot's own 0 falls), fading in from `showAt`
 * and out by `end` (absolute seconds)
 */
function clockAt(fmtId, hours, offset, showAt, end = Infinity) {
  const { at, from, to } = typeof hours === 'number' ? { at: [hours, hours], from: 0, to: 1 } : hours;
  const k = `clip((t-${(offset + from).toFixed(3)})/${(to - from).toFixed(3)}\\,0\\,1)`;
  const curve = hours.ease === 'out' ? `(${k})*(2-(${k}))` : `(0.5*(${k})+0.5*(${k})*(${k})*(3-2*(${k})))`;
  const m = `floor(${(at[0] * 60).toFixed(2)}+${((at[1] - at[0]) * 60).toFixed(2)}*${curve}+0.5)`;
  const size = fmtId === 'land' ? 38 : 50;
  const x = fmtId === 'land' ? 72 : 64;
  const y = fmtId === 'land' ? 'h-110' : 'h-260';
  const a = `clip((t-${showAt.toFixed(3)})/0.8\\,0\\,1)`;
  const b = `clip((${end.toFixed(3)}-t)/0.25\\,0\\,1)`;
  const alpha = [Number.isFinite(showAt) ? `(${a})*(${a})*(3-2*(${a}))` : '', Number.isFinite(end) ? `(${b})` : ''].filter(Boolean).join('*') || '1';
  return `drawtext=fontfile='${FONT}':text='%{eif\\:trunc(${m}/60)\\:d\\:2}\\:%{eif\\:mod(${m}\\,60)\\:d\\:2} IST':` +
    `fontsize=${size}:fontcolor=white:alpha='${alpha}':x=${x}:y=${y}:shadowcolor=black@0.35:shadowx=0:shadowy=2`;
}

/** The flare cut: the real pull-back burns to white at the canopy, the game's picks up burnt out and recovers */
function composeFlare(fmtId, { part = false } = {}) {
  const shot = SHOTS.find((s) => s.id === 'pullback');
  const fmt = FORMATS[fmtId];
  const dir = path.join(out, fmtId, shot.id);
  const realLen = REAL.cut - REAL.in[fmtId];
  const burn = REAL.cut - REAL.burn;
  // `part`: for the edit, clean (no grain, no clock: the edit lays them over the whole) and nearly lossless
  const file = part ? path.join(out, 'parts', `flare-${fmt.name}.mp4`) : path.join(out, `reel-flare-${fmt.name}${SUFFIX}.mp4`);
  const [veil, veilTau] = shot.burn.veil;
  const size = `${fmt.w}x${fmt.h}`;
  // the clip climbs into white (accelerating, as its own brightness does), the game falls out of it: a veil over the exposure's own recovery
  const graph = [
    `[0:v]${realView(fmtId, realLen)},setsar=1,fps=${REEL_FPS},format=yuv420p[r0]`,
    `color=c=white:s=${size}:r=${REEL_FPS}:d=${realLen.toFixed(3)},format=yuv420p[w0]`,
    `[r0][w0]blend=all_expr='A+(B-A)*pow(clip((T-${(realLen - burn).toFixed(3)})/${burn.toFixed(3)}\,0\,1)\,2)'[real]`,
    `[1:v]scale=${fmt.w}:${fmt.h},setsar=1,format=yuv420p[g0]`,
    `color=c=white:s=${size}:r=${REEL_FPS}:d=${shot.len.toFixed(3)},format=yuv420p[w1]`,
    `[g0][w1]blend=all_expr='A+(B-A)*${veil}*exp(-T/${veilTau})'[game]`,
    part ? `[real][game]concat=n=2:v=1:a=0[v]` : `[real][game]concat=n=2:v=1:a=0,noise=alls=${GRAIN}:allf=t,${clockFilter(fmtId, shot, realLen, 0.35)}[v]`,
  ].join(';');
  const enc = part ? ['-preset', 'veryfast', '-crf', '10'] : ['-preset', 'slow', ...ENCODE];
  ff(['-ss', String(REAL.in[fmtId]), '-t', realLen.toFixed(3), '-i', realFile, '-framerate', String(REEL_FPS), '-i', path.join(dir, '%04d.jpg'),
    '-filter_complex', graph, '-map', '[v]', '-c:v', 'libx264', ...enc, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], 'cut the flare');
  if (part) return { file, realLen };
  console.log(`  wrote ${path.relative(root, file)} (${(realLen + shot.len).toFixed(1)} s)`);
}

/** A shot of the game alone: its frames, the grain and the clock (there from the first frame). The first grab can come back empty: frame 1 stands in */
function composeShot(fmtId, shot) {
  const fmt = FORMATS[fmtId];
  const file = path.join(out, `reel-${shot.id}-${fmt.name}${SUFFIX}.mp4`);
  const clock = shot.hours ? `,${clockFilter(fmtId, shot, 0, -1)}` : '';
  ff(['-framerate', String(REEL_FPS), '-i', path.join(out, fmtId, shot.id, '%04d.jpg'), '-vf', `trim=start_frame=1,tpad=start=1:start_mode=clone,scale=${fmt.w}:${fmt.h},setsar=1,noise=alls=${GRAIN}:allf=t${clock}`,
    '-c:v', 'libx264', '-preset', 'slow', ...ENCODE, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], `cut ${shot.id}`);
  console.log(`  wrote ${path.relative(root, file)} (${shot.len.toFixed(1)} s)`);
}

/**
 * The cue track: a rising whoosh into the flare's white, a soft boom on the flash, a low thump on each cut after it, an airy swell under
 * the dissolve into night, a few bells for APJ Space and a chime under the card. Quiet, so music can go under or replace it. Mono 48 kHz
 */
function cueTrack(len, { flash, cuts, swells, bells, chime }) {
  const SR = 48000;
  const n = Math.ceil(len * SR);
  const buf = new Float32Array(n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const add = (t0, dur, f) => {
    const i0 = Math.max(0, Math.round(t0 * SR));
    const i1 = Math.min(n, Math.round((t0 + dur) * SR));
    for (let i = i0; i < i1; i++) buf[i] += f((i - Math.round(t0 * SR)) / SR);
  };
  // whoosh: noise through a one-pole low-pass whose cutoff rises, swelling (squared) into the flash, then gone
  {
    const dur = 2.2;
    const t0 = Math.max(0, flash - dur);
    let lp = 0;
    add(t0, flash - t0, (t) => {
      const k = t / (flash - t0);
      const a = 0.02 + 0.5 * k * k;
      lp += a * (rnd() - lp);
      return lp * 0.55 * k * k;
    });
  }
  // the flash: a low boom with a falling pitch, and a breath of noise
  {
    let ph = 0;
    let lp = 0;
    add(flash, 1.6, (t) => {
      ph += (2 * Math.PI * (38 + 40 * Math.exp(-t * 6))) / SR;
      lp += 0.08 * (rnd() - lp);
      return Math.sin(ph) * 0.5 * Math.exp(-t * 2.6) + lp * 0.5 * Math.exp(-t * 3.5);
    });
  }
  // cuts: a soft, short thump
  for (const c of cuts) {
    let ph = 0;
    add(c, 0.35, (t) => {
      ph += (2 * Math.PI * (46 + 34 * Math.exp(-t * 30))) / SR;
      return Math.sin(ph) * 0.22 * Math.exp(-t * 11) * Math.min(1, t * 400);
    });
  }
  // swells: airy noise in and out over the dissolve
  for (const [t0, dur] of swells) {
    let lp = 0;
    add(t0 - dur * 0.6, dur * 1.8, (t) => {
      lp += 0.05 * (rnd() - lp);
      return lp * 0.6 * Math.sin((Math.PI * t) / (dur * 1.8)) ** 2;
    });
  }
  // bells: a few small high bells, scattered
  for (const t0 of bells) {
    [0, 0.13, 0.31, 0.46].forEach((dt, j) => {
      const f = [1568, 2093, 1760, 2349][j];
      add(t0 + dt, 1.4, (t) => (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * t)) * 0.05 * Math.exp(-t * 4) * Math.min(1, t * 300));
    });
  }
  // the card: a soft chord, rolled
  [523.25, 659.25, 783.99, 1046.5].forEach((f, j) => {
    add(chime + j * 0.06, 3.2, (t) => (Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(2 * Math.PI * f * 2 * t)) * 0.07 * Math.exp(-t * 1.3) * Math.min(1, t * 200));
  });
  // a fade at the very end, and a gentle limit
  const tail = Math.round(0.4 * SR);
  for (let i = 0; i < n; i++) {
    const g = i > n - tail ? (n - i) / tail : 1;
    buf[i] = Math.tanh(buf[i] * 1.2) * 0.8 * g;
  }
  const data = Buffer.alloc(44 + n * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), 44 + i * 2);
  return data;
}

/**
 * The whole edit (`EDIT` in reel.ts): the flare cut, the shots trimmed and joined by cuts and dissolves, the end card; then the grain and
 * the clocks over the whole, and the cue track. Writes reel-edit-<fmt>.mp4, its cue track (reel-cues-<fmt>.wav, to swap for music) and the
 * cut times (reel-beats-<fmt>.txt)
 */
async function composeEdit(fmtId) {
  const fmt = FORMATS[fmtId];
  const edit = EDIT[fmtId];
  await mkdir(path.join(out, 'parts'), { recursive: true });
  const { file: flareFile, realLen } = composeFlare(fmtId, { part: true });
  // the timeline in whole frames, every join on the beat grid: a piece ends at the frame nearest its exact time on the grid, so rounding
  // never adds up (a beat is 14.4 frames)
  const F = (t) => Math.round(t * REEL_FPS);
  const nominal = [...edit.pieces.map((p) => (p.shot === 'pullback' ? realLen + p.out : p.out - p.in)), edit.card];
  const intos = [0, ...edit.pieces.slice(1).map((p) => p.into ?? 0), edit.cardInto];
  const plan = [];
  let at = 0;
  let atF = 0;
  nominal.forEach((len, i) => {
    if (i > 0) {
      at -= intos[i];
      atF = F(at);
    }
    const endF = F(at + len);
    plan.push({ startF: atF, count: endF - atF });
    at += len;
    atF = endF;
  });
  const inputs = [];
  const chains = [];
  const lens = plan.map((q) => q.count / REEL_FPS);
  edit.pieces.forEach((p, i) => {
    const prep = `scale=${fmt.w}:${fmt.h},setsar=1,fps=${REEL_FPS},settb=1/${REEL_FPS},format=yuv420p`;
    const count = plan[i].count;
    if (p.shot === 'pullback') {
      inputs.push('-i', flareFile);
      chains.push(`[${i}:v]${prep},trim=end_frame=${count},setpts=PTS-STARTPTS[p${i}]`);
    } else {
      // a shot's first grab can come back empty: start at frame 1 at the earliest
      const start = Math.max(1, Math.round(p.in * REEL_FPS));
      inputs.push('-framerate', String(REEL_FPS), '-start_number', String(start), '-i', path.join(out, fmtId, p.shot, '%04d.jpg'));
      chains.push(`[${i}:v]trim=end_frame=${count},setpts=PTS-STARTPTS,${prep}[p${i}]`);
    }
  });
  // the card: the last piece's last frame, blurred and dimmed, the title and the address fading up
  const last = edit.pieces[edit.pieces.length - 1];
  const still = path.join(out, fmtId, last.shot, `${pad(Math.round(last.out * REEL_FPS) - 1)}.jpg`);
  const ci = edit.pieces.length;
  inputs.push('-loop', '1', '-framerate', String(REEL_FPS), '-t', (plan[edit.pieces.length].count / REEL_FPS + 0.5).toFixed(3), '-i', still);
  const big = fmtId === 'land' ? 104 : 118;
  const small = fmtId === 'land' ? 44 : 54;
  const up = (d) => `clip((t-${(edit.cardInto + d).toFixed(2)})/0.7\\,0\\,1)`;
  chains.push(
    `[${ci}:v]trim=end_frame=${plan[edit.pieces.length].count},setpts=PTS-STARTPTS,scale=${fmt.w}:${fmt.h},setsar=1,fps=${REEL_FPS},boxblur=24:2,eq=brightness=-0.16:saturation=0.75,settb=1/${REEL_FPS},format=yuv420p,` +
      `drawtext=fontfile='${FONT}':text='${CARD.title}':fontsize=${big}:fontcolor=white:alpha='${up(0.1)}':x=(w-text_w)/2:y=(h-text_h)/2-${Math.round(big * 0.45)}:shadowcolor=black@0.4:shadowy=3,` +
      `drawtext=fontfile='${FONT}':text='${CARD.url}':fontsize=${small}:fontcolor=0xffd9a0:alpha='${up(0.45)}':x=(w-text_w)/2:y=(h-text_h)/2+${Math.round(big * 0.55)}:shadowcolor=black@0.4:shadowy=2[p${ci}]`
  );
  // join: cuts by concat, dissolves by xfade; note where each piece starts in the edit
  const starts = [0];
  let cur = 'p0';
  let curLen = lens[0];
  const joins = [];
  const cutsAt = [];
  const swells = [];
  for (let i = 1; i <= ci; i++) {
    const into = (plan[i - 1].startF + plan[i - 1].count - plan[i].startF) / REEL_FPS; // whole frames
    const label = `j${i}`;
    if (into > 0) {
      joins.push(`[${cur}][p${i}]xfade=transition=fade:duration=${into.toFixed(3)}:offset=${(curLen - into).toFixed(3)},settb=1/${REEL_FPS}[${label}]`);
      starts.push(curLen - into);
      swells.push([curLen - into, into]);
      curLen += lens[i] - into;
    } else {
      joins.push(`[${cur}][p${i}]concat=n=2:v=1:a=0,settb=1/${REEL_FPS}[${label}]`);
      starts.push(curLen);
      cutsAt.push(curLen);
      curLen += lens[i];
    }
    cur = label;
  }
  // the clocks
  const clocks = [];
  edit.pieces.forEach((p, i) => {
    if (!p.clock) return;
    const end = starts[i] + lens[i] - (i + 1 < edit.pieces.length && !(edit.pieces[i + 1].into > 0) ? 0.02 : 0.3);
    if (p.shot === 'pullback') {
      const shot = SHOTS.find((s) => s.id === 'pullback');
      clocks.push(clockAt(fmtId, shot.hours, realLen, realLen + 0.35, end));
    } else {
      const shot = SHOTS.find((s) => s.id === p.shot);
      const hours = p.clock === true ? shot.hours : p.clock;
      const showAt = starts[i] + (p.into ?? 0) + 0.15;
      clocks.push(clockAt(fmtId, hours, starts[i] - p.in, showAt, end));
    }
  });
  const graph = [...chains, ...joins, `[${cur}]noise=alls=${GRAIN}:allf=t,${clocks.join(',')},format=yuv420p[v]`].join(';');
  // the sound
  const cardAt = starts[ci];
  const xmas = edit.pieces.findIndex((p) => p.shot === 'christmas');
  const wav = path.join(out, `reel-cues-${fmt.name}.wav`);
  await writeFile(wav, cueTrack(curLen, { flash: realLen, cuts: cutsAt, swells, bells: xmas >= 0 ? [starts[xmas] + 0.5] : [], chime: cardAt + 0.2 }));
  const beats = [`flash ${realLen.toFixed(2)}`, ...starts.map((t, i) => `${i < ci ? edit.pieces[i].shot : 'card'} ${t.toFixed(2)}`), `end ${curLen.toFixed(2)}`, `beat ${BEAT} s (${Math.round(60 / BEAT)} bpm) from the flash`];
  await writeFile(path.join(out, `reel-beats-${fmt.name}.txt`), beats.join('\n') + '\n');
  const file = path.join(out, `reel-edit-${fmt.name}${SUFFIX}.mp4`);
  ff([...inputs, '-i', wav, '-filter_complex', graph, '-map', '[v]', '-map', `${ci + 1}:a`, '-c:v', 'libx264', '-preset', 'slow', ...ENCODE, '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', file], 'cut the edit');
  console.log(`  wrote ${path.relative(root, file)} (${curLen.toFixed(1)} s), ${path.relative(root, wav)}, reel-beats-${fmt.name}.txt`);
}

/** The matching guide: the game's clean first 1.5 s at 50% over the real clip carrying on from the cut */
function composeOnion(fmtId) {
  const shot = SHOTS.find((s) => s.id === 'pullback');
  const dir = path.join(out, fmtId, `${shot.id}~clean`);
  const fmt = FORMATS[fmtId];
  const video = path.join(out, `onion-${fmt.name}.mp4`);
  ff(['-ss', String(REAL.cut), '-t', '1.5', '-i', realFile, '-framerate', String(REEL_FPS), '-i', path.join(dir, '%04d.jpg'), '-filter_complex',
    `[0:v]${realView(fmtId, 0)},setsar=1,fps=${REEL_FPS}[r];[1:v]scale=${fmt.w}:${fmt.h},setsar=1[g];[r][g]blend=all_mode=normal:all_opacity=0.5,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-crf', '18', video], 'lay the onion skin');
  // the sheet: before the cut (real), then the overlay at 0, 0.25, 0.5 and 1 s
  const tw = fmtId === 'land' ? 640 : 360;
  const th = Math.round((tw * fmt.h) / fmt.w);
  const sheet = path.join(out, `onion-${fmt.name}.jpg`);
  ff(['-ss', String(REAL.burn - 0.3), '-i', realFile, '-i', video, '-filter_complex',
    `[0:v]${realView(fmtId, 0.3)},scale=${tw}:${th},trim=end_frame=1[a];` +
    `[1:v]select='eq(n\\,0)+eq(n\\,6)+eq(n\\,12)+eq(n\\,24)',scale=${tw}:${th},tile=4x1[b];` +
    `[a][b]hstack=inputs=2`, '-frames:v', '1', sheet], 'draw the onion sheet');
  console.log(`  wrote ${path.relative(root, video)} and ${path.relative(root, sheet)}`);
}

await mkdir(out, { recursive: true });
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  channel: process.env.SHOTS_CHANNEL || 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
const t0 = Date.now();
if (args.has('edit')) {
  // the edit alone, from the frames already recorded (no browser)
  await browser.close();
  server.close();
  for (const f of fmts) await composeEdit(f);
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
  process.exit(0);
}
try {
  for (const f of fmts) {
    if (doCapture) {
      console.log(`Recording ${f} (${FORMATS[f].w} x ${FORMATS[f].h}):`);
      for (const s of SHOTS) {
        if (only && !only.has(s.id)) continue;
        if (onion) { if (s.burn) await capture(browser, base, s, f, { clean: true, len: 1.5 }); }
        else await capture(browser, base, s, f);
      }
    }
    if (onion) composeOnion(f);
    if (doCompose) for (const s of SHOTS) {
      if (only && !only.has(s.id)) continue;
      if (s.burn) composeFlare(f);
      else composeShot(f, s);
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
