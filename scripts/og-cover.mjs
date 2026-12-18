/**
 * The link preview picture (`public/og-cover.png`, 1200 x 630) that WhatsApp, X, Discord and LinkedIn show for https://mvit-world.pages.dev.
 * `npm run og` (builds first). Headless, no window opens; the same Edge, clock and `?cine=1` hooks as the trailer (scripts/trailer.mjs).
 *
 * 1. Render: one page of the real game at blue hour (19:20) from high over the gate: the Red Glass Tower lit on the crimson rotunda, right
 *    of the title, the wings' windows awake either side and the Buddha courtyard below (the reel's Nightfall frame). Only the canvas is read, so no HUD,
 *    title or toast can get in. The raw picture goes to tmp_shots/og-render.jpg.
 * 2. Compose: the picture under a soft scrim with the title and the line, set in the game's own fonts, screenshotted at exactly 1200 x 630.
 *
 *   npm run og
 *   node scripts/og-cover.mjs --time=19:20 --cam=3,17.5,25:-8,7.2,-14:52     (from x,y,z : look x,y,z : vertical fov)
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'tmp_shots');
const target = path.join(root, 'public', 'og-cover.png');
const CLOCK = path.join(root, 'scripts', 'trailer', 'clock.js');
const W = 1200;
const H = 630;

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
// blue hour from the drone's frame (the reel's Nightfall): the lit tower right of the title, the wings' windows awake, the Buddha below.
// Was the gate at 16:50: --time=16:50 --cam=3,3.2,31:-14,5.2,-12:48
const time = args.get('time') ?? '19:20';
const [from, at, [fov]] = (args.get('cam') ?? '3,17.5,25:-8,7.2,-14:52').split(':').map((s) => s.split(',').map(Number));

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('No dist/ build. Run `npm run og` (it builds first) or `npx vite build`.');
  process.exit(1);
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = await new Promise((resolve) => {
  const s = createServer(async (req, res) => {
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
  s.listen(0, '127.0.0.1', () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  channel: process.env.SHOTS_CHANNEL || 'msedge',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
});
await mkdir(out, { recursive: true });

try {
  // ---- 1. the campus, canvas only
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await context.addInitScript({ path: CLOCK });
  const page = await context.newPage();
  const bad = [];
  page.on('pageerror', (e) => bad.push(e.message));
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 160)));
  // the player stands just inside the gate (the spawn), wearing the ID; no live players, no sound, the trailer's AO and bloom
  await page.goto(`${base}?autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0&id=1&time=${time}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
  await page.waitForTimeout(8000); // boot, shader compile, the shadow map, people walking to their places
  await page.evaluate(() => window.__vt.hold());
  // one step a call, as the trailer does: many steps inside one task leave the drawing buffer blank. The cut lands, the shadow map settles
  let png = '';
  for (let i = 0; i < 45; i++)
    png = await page.evaluate(([f, a, v, last]) => {
      window.__cine.cam(f, a, v, true); // held every frame, as the trailer holds it
      window.__vt.step(1000 / 30);
      // JPEG: the canvas's alpha is not meant to be read, and a PNG of it comes out transparent
      return last ? document.querySelector('canvas').toDataURL('image/jpeg', 0.97) : '';
    }, [from, at, fov, i === 44]);
  await context.close();
  if (bad.length) console.warn(`page errors: ${bad.slice(0, 3).join(' | ')}`);
  const render = Buffer.from(png.slice(png.indexOf(',') + 1), 'base64');
  await writeFile(path.join(out, 'og-render.jpg'), render);

  // ---- 2. the type over it
  const sheet = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await sheet.setContent(`<!doctype html><html><head>
<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,500..700&family=Bricolage+Grotesque:opsz,wght@12..96,700..800&display=block" rel="stylesheet" />
<style>
  * { margin: 0; box-sizing: border-box; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; position: relative; background: #1b1740; font-family: 'DM Sans', system-ui, sans-serif; }
  .shot { position: absolute; inset: 0; background: url(data:image/jpeg;base64,${render.toString('base64')}) center / cover no-repeat; }
  /* a scrim only where the words sit: the left third and the floor, so the gate and the tower keep their colour */
  .scrim { position: absolute; inset: 0;
    background: linear-gradient(90deg, rgba(14,12,34,0.86) 0%, rgba(14,12,34,0.62) 30%, rgba(14,12,34,0.0) 58%),
                linear-gradient(0deg, rgba(14,12,34,0.78) 0%, rgba(14,12,34,0.0) 42%); }
  .block { position: absolute; left: 64px; bottom: 60px; width: 600px; color: #fcf9f3; }
  .kicker { display: inline-flex; align-items: center; gap: 10px; padding: 7px 14px 7px 10px; border-radius: 999px; background: #a3173a;
    font-weight: 700; font-size: 19px; letter-spacing: 0.14em; text-transform: uppercase; box-shadow: 0 6px 22px rgba(0,0,0,0.35); }
  .kicker i { width: 14px; height: 14px; border-radius: 50%; background: #fcf9f3; box-shadow: inset 0 0 0 4px #ebb933; }
  h1 { margin-top: 18px; font-family: 'Bricolage Grotesque', 'DM Sans', sans-serif; font-weight: 800; font-size: 132px; line-height: 0.9;
    letter-spacing: -0.02em; text-shadow: 0 4px 28px rgba(0,0,0,0.45); }
  h1 span { color: #ebb933; }
  p { margin-top: 20px; font-weight: 600; font-size: 29px; line-height: 1.28; color: #f3ede2; text-shadow: 0 2px 14px rgba(0,0,0,0.55); }
  p b { color: #ebb933; font-weight: 700; }
  .url { position: absolute; right: 40px; bottom: 34px; padding: 8px 16px; border-radius: 10px; background: rgba(14,12,34,0.62); color: #fcf9f3;
    font-weight: 700; font-size: 21px; letter-spacing: 0.02em; }
</style></head><body>
  <div class="shot"></div><div class="scrim"></div>
  <div class="block">
    <div class="kicker"><i></i>3D Campus · Ground League</div>
    <h1>MVIT <span>WORLD</span></h1>
    <p>Walk around Manakula Vinayagar Institute of Technology <b>·</b> Puducherry</p>
  </div>
  <div class="url">mvit-world.pages.dev</div>
</body></html>`);
  await sheet.evaluate(() => document.fonts.ready);
  const fonts = await sheet.evaluate(() => ['800 100px "Bricolage Grotesque"', '600 20px "DM Sans"'].map((f) => document.fonts.check(f)));
  if (!fonts.every(Boolean)) console.warn('web fonts did not load (offline?): the system font was used');
  await sheet.screenshot({ path: target, type: 'png', clip: { x: 0, y: 0, width: W, height: H } });
  // the tags in index.html point at the JPEG (a tenth of the size, which the crawlers fetch faster)
  await sheet.screenshot({ path: target.replace(/\.png$/, '.jpg'), type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: W, height: H } });
  console.log(`og-cover: ${path.relative(root, target)} (render: tmp_shots/og-render.jpg, time ${time}, cam ${from} -> ${at}, fov ${fov})`);
} finally {
  await browser.close();
  server.close();
}
