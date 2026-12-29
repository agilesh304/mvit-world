/**
 * The pictures of the campus at four hours for the about page (`public/about-images/sky-*.webp`, 1600 x 900), from the real game, headless.
 * One camera for all four, so the page can fade from one to the next; and ride.webp, the motorbike from the saddle. Build first; the clock and hooks are og-cover.mjs's.
 *
 *   node scripts/about-shots.mjs [--only=dusk] [--cam=x,y,z:x,y,z:fov]
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'public', 'about-images');
const CLOCK = path.join(root, 'scripts', 'trailer', 'clock.js');
const W = 1600;
const H = 900;

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? '1']));
const HOURS = { dawn: '06:15', day: '11:30', dusk: '18:15', night: '20:15', ride: '16:40' };
const [from, at, [fov]] = (args.get('cam') ?? '3,15.5,25:-7.5,13.5,-14:56').split(':').map((s) => s.split(',').map(Number));

if (!existsSync(path.join(dist, 'index.html'))) {
  console.error('No dist/ build. Run `npm run build` first.');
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
  for (const [name, time] of Object.entries(HOURS)) {
    if (args.has('only') && args.get('only') !== name) continue;
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await context.addInitScript({ path: CLOCK });
    const page = await context.newPage();
    const bad = [];
    page.on('pageerror', (e) => bad.push(e.message));
    page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 160)));
    // the player stands just inside the gate (the spawn), wearing the ID; no live players, no sound, the trailer's AO and bloom
    await page.goto(`${base}?autospawn&solo=1&nosound=1&cine=1&ultra=1&lowspec=0&id=1&season=default${name === 'ride' ? '&ride=6&seen=first' : ''}&time=${time}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('canvas') && !!window.__cine, null, { timeout: 180000, polling: 250 });
    await page.waitForTimeout(8000); // boot, shader compile, the shadow map, people walking to their places
    await page.evaluate(() => window.__vt.hold());
    // one step a call, as the trailer does: many steps inside one task leave the drawing buffer blank. The cut lands, the shadow map settles
    let png = '';
    for (let i = 0; i < 45; i++)
      png = await page.evaluate(([f, a, v, last]) => {
        if (f) window.__cine.cam(f, a, v, true); // held every frame, as the trailer holds it; the ride keeps the rider's own view
        window.__vt.step(1000 / 30);
        // JPEG: the canvas's alpha is not meant to be read, and a PNG of it comes out transparent
        return last ? document.querySelector('canvas').toDataURL('image/jpeg', 0.97) : '';
      }, [name === 'ride' ? null : from, at, fov, i === 44]);
    await context.close();
    if (bad.length) console.warn(`page errors: ${bad.slice(0, 3).join(' | ')}`);
    // to webp in a plain page: the browser is the encoder, so no new package
    const sheet = await browser.newPage();
    const webp = await sheet.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', 0.8);
    }, png);
    await sheet.close();
    const file = Buffer.from(webp.slice(webp.indexOf(',') + 1), 'base64');
    await writeFile(path.join(out, `${name === 'ride' ? '' : 'sky-'}${name}.webp`), file);
    console.log(`${name}.webp ${time} ${Math.round(file.length / 1024)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}
