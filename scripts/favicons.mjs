/**
 * The site's favicons, made from the boot screen's MVIT WALK AROUND emblem (the `.boot-logo` CSS in index.html, read from the file so the two
 * never drift apart), centred on a #120d24 square. `npm run favicons`. Headless Edge, no window opens; needs no build.
 *
 * One 1024 x 1024 master is rendered, then sharp scales it down:
 *   public/favicon-48x48.png, favicon-96x96.png, favicon-192x192.png, apple-touch-icon.png (180), favicon.ico (48 and 32, PNG inside)
 * The master is kept in tmp_shots/favicon-master.png.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const out = path.join(root, 'tmp_shots');
const SIDE = 264; // CSS px: the 220 x 196 emblem plus balanced padding
const SCALE = 1024 / SIDE;

const html = await readFile(path.join(root, 'index.html'), 'utf8');
const css = html.match(/<style>([\s\S]*?)<\/style>/)?.[1];
const logo = html.match(/<div class="boot-logo"[\s\S]*?<\/div>\s*<\/div>/)?.[0];
if (!css || !logo) throw new Error('could not find the boot logo in index.html');

const page = `<!doctype html><html><head><meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..800&family=Bricolage+Grotesque:opsz,wght@12..96,500..800&display=block" rel="stylesheet" />
<style>${css}
  * { margin: 0; box-sizing: content-box; }
  html, body { width: ${SIDE}px; height: ${SIDE}px; overflow: hidden; background: #120d24; }
  /* #boot gives the ribbon its text colour in the game; the visible emblem (triangle top to tip) sits 7 px above the box's centre */
  body { display: flex; align-items: center; justify-content: center; color: #eef1f0; }
  .boot-logo { transform: translateY(7px); }
  .boot-sun { animation: none !important; }
</style></head><body>${logo}</body></html>`;

const browser = await chromium.launch({ channel: process.env.SHOTS_CHANNEL || 'msedge', headless: true });
await mkdir(out, { recursive: true });
let master;
try {
  const tab = await browser.newPage({ viewport: { width: SIDE, height: SIDE }, deviceScaleFactor: SCALE });
  await tab.setContent(page, { waitUntil: 'networkidle' });
  await tab.evaluate(() => document.fonts.ready);
  const ok = await tab.evaluate(() => document.fonts.check('900 64px "Bricolage Grotesque"') && document.fonts.check('800 12px "DM Sans"'));
  if (!ok) console.warn('web fonts did not load (offline?): the system font was used');
  master = await tab.screenshot({ type: 'png', clip: { x: 0, y: 0, width: SIDE, height: SIDE } });
} finally {
  await browser.close();
}
await writeFile(path.join(out, 'favicon-master.png'), master);

const png = (size) => sharp(master).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
const files = { 'favicon-48x48.png': 48, 'favicon-96x96.png': 96, 'favicon-192x192.png': 192, 'apple-touch-icon.png': 180 };
for (const [name, size] of Object.entries(files)) await writeFile(path.join(pub, name), await png(size));

// favicon.ico: an ICONDIR header, one 16-byte entry per size, then each image as PNG (Vista and later, every browser)
const icoSizes = [48, 32];
const images = await Promise.all(icoSizes.map(png));
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);
let offset = head.length;
images.forEach((img, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(icoSizes[i], e);
  head.writeUInt8(icoSizes[i], e + 1);
  head.writeUInt16LE(1, e + 4); // colour planes
  head.writeUInt16LE(32, e + 6); // bits per pixel
  head.writeUInt32LE(img.length, e + 8);
  head.writeUInt32LE(offset, e + 12);
  offset += img.length;
});
await writeFile(path.join(pub, 'favicon.ico'), Buffer.concat([head, ...images]));
console.log('favicons written to public/:', [...Object.keys(files), 'favicon.ico'].join(', '));
