/**
 * The site's icons, from the vector mark public/favicon.svg (the boot emblem's triangle, sunset and a bold M, drawn for small sizes).
 * `npm run favicons`. Only sharp: no browser, no build, no web fonts (the M is a path).
 *
 * The SVG is rendered once at 1024 x 1024 on a transparent ground (tmp_shots/favicon-master.png), then scaled down with lanczos3:
 *   public/favicon-48x48.png, favicon-96x96.png, favicon-192x192.png   transparent, edge to edge (browser tabs, Google Search's 48 px+)
 *   public/favicon.ico                                                  48, 32 and 16, PNG inside, transparent
 *   public/apple-touch-icon.png                                         180, the mark on #120d24 (iOS fills transparency with black)
 *   public/icon-192x192.png, icon-512x512.png                           the web app manifest's `any` icons: transparent, edge to edge
 *   public/icon-maskable-192x192.png, icon-maskable-512x512.png         its `maskable` icons: #120d24, the whole mark inside the centre 80%
 *                                                                       circle, so Android's circle and squircle masks never clip the triangle
 * Browsers that read SVG icons take public/favicon.svg itself (index.html), razor sharp at any size.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const out = path.join(root, 'tmp_shots');
const MASTER = 1024;
/** the iOS icon's ground, as the boot screen's night */
const IOS_GROUND = '#120d24';
/** share of the iOS icon the mark fills (iOS rounds the corners off) */
const IOS_FILL = 0.8;

const svg = await readFile(path.join(pub, 'favicon.svg'));
const viewBox = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg.toString())?.slice(1).map(Number);
if (!viewBox || viewBox[0] !== viewBox[1]) throw new Error('public/favicon.svg needs a square viewBox "0 0 N N"');
// density is dots per inch against the SVG's 72: this many make the viewBox MASTER pixels wide
const master = await sharp(svg, { density: (72 * MASTER) / viewBox[0] })
  .resize(MASTER, MASTER, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'favicon-master.png'), master);

const png = (size) => sharp(master).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
const files = { 'favicon-48x48.png': 48, 'favicon-96x96.png': 96, 'favicon-192x192.png': 192 };
for (const [name, size] of Object.entries(files)) await writeFile(path.join(pub, name), await png(size));

// apple-touch-icon.png: the mark centred on the night ground
const touch = 180;
const inner = Math.round(touch * IOS_FILL);
await writeFile(
  path.join(pub, 'apple-touch-icon.png'),
  await sharp({ create: { width: touch, height: touch, channels: 4, background: IOS_GROUND } })
    .composite([{ input: await png(inner), left: Math.round((touch - inner) / 2), top: Math.round((touch - inner) / 2) }])
    .flatten({ background: IOS_GROUND })
    .png({ compressionLevel: 9 })
    .toBuffer()
);

// The web app manifest's icons (manifest.webmanifest): `any` as they are, `maskable` on the night ground inside the safe circle
for (const size of [192, 512]) await writeFile(path.join(pub, `icon-${size}x${size}.png`), await png(size));
// how far from the centre the mark paints, as a share of the master's half side: scale it so that point lands on the safe circle
const { data: alpha, info } = await sharp(master).extractChannel(3).raw().toBuffer({ resolveWithObject: true });
let reach = 0;
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++)
    if (alpha[y * info.width + x] > 24) reach = Math.max(reach, Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2));
const SAFE = 0.8; // the maskable spec's safe zone: a circle 80% of the icon's width
const markShare = Math.min(1, (SAFE * (info.width / 2)) / reach) * 0.97; // a hair inside, for the resampling's soft edge
for (const size of [192, 512]) {
  const inner = Math.round(size * markShare);
  await writeFile(
    path.join(pub, `icon-maskable-${size}x${size}.png`),
    await sharp({ create: { width: size, height: size, channels: 4, background: IOS_GROUND } })
      .composite([{ input: await png(inner), left: Math.round((size - inner) / 2), top: Math.round((size - inner) / 2) }])
      .flatten({ background: IOS_GROUND })
      .png({ compressionLevel: 9 })
      .toBuffer()
  );
}
console.log(`maskable: the mark at ${(markShare * 100).toFixed(1)}% of the icon (it reaches ${((reach / (info.width / 2)) * 100).toFixed(1)}% of the half side)`);

// favicon.ico: an ICONDIR header, one 16-byte entry per size, then each image as PNG (Vista and later, every browser)
const icoSizes = [48, 32, 16];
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
console.log('icons written to public/:', [...Object.keys(files), 'apple-touch-icon.png', 'icon-192x192.png', 'icon-512x512.png', 'icon-maskable-192x192.png', 'icon-maskable-512x512.png', 'favicon.ico'].join(', '));
