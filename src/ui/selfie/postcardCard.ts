import { CANARY, CRIMSON, DISPLAY, PAPER, TEXT, fit, write, type Ctx } from '../shareImage';
import { CARD_SIZE, type CardFormat } from '../../core/selfie/postcard';
import type { CardShot } from '../../core/selfie/selfie';
import { burstPoints } from './burst';
import { printStamp, stampBox, type PostStamp } from './xmasStamp';

/**
 * The campus postcard's print: the photo edge to edge, no border, and one column of type low on the left, where the lens left room for it
 * (postcard.ts keeps the avatar in the right third). The game's mark, the place in capitals, a hairline, the player's name if they want it and
 * the address. Drawn on the device: nothing is fetched or sent.
 */
export interface PostcardCaption {
  /** "MVIT World Beta" */
  brand: string;
  /** "Buddha Courtyard" */
  place: string;
  /** the player's own name; empty: no line for it */
  name: string;
  /** "mvit-world.pages.dev" */
  site: string;
  /** a standoff's shout, in a comic's burst over their heads; none on any other card */
  shout?: string;
  /** Christmas week's postage stamp, or the midnight one of Jan 1 (xmasStamp.ts); none at any other time */
  stamp?: PostStamp;
}

export interface CardLayout {
  /** the type stays inside this box (left, top, right, bottom): a Story keeps clear of Instagram's own bar above and reply box below */
  safe: readonly [number, number, number, number];
  /** the column of type: its left edge, its width, and the baseline of its last line */
  left: number;
  width: number;
  bottom: number;
  /** the place's largest and smallest letters, and the room it may take */
  title: { from: number; to: number; height: number };
  small: number;
}
export const CARD_LAYOUT: Record<CardFormat, CardLayout> = {
  story: { safe: [64, 250, 1016, 1580], left: 72, width: 548, bottom: 1556, title: { from: 104, to: 52, height: 300 }, small: 34 },
  wide: { safe: [64, 56, 1856, 1024], left: 84, width: 900, bottom: 1000, title: { from: 128, to: 64, height: 270 }, small: 34 },
};

/** A dark wash under the type: up from the bottom edge, heavier on the left, so the avatar keeps its colours */
function wash(ctx: Ctx, w: number, h: number, format: CardFormat): void {
  const up = ctx.createLinearGradient(0, h * (format === 'story' ? 0.5 : 0.42), 0, h);
  up.addColorStop(0, 'rgba(12, 16, 19, 0)');
  up.addColorStop(0.62, 'rgba(12, 16, 19, 0.24)');
  up.addColorStop(1, 'rgba(12, 16, 19, 0.5)');
  ctx.fillStyle = up;
  ctx.fillRect(0, 0, w, h);
  const cy = h * (format === 'story' ? 0.74 : 0.86);
  const r = format === 'story' ? w * 0.86 : w * 0.56;
  const side = ctx.createRadialGradient(0, cy, 0, 0, cy, r);
  side.addColorStop(0, 'rgba(12, 16, 19, 0.72)');
  side.addColorStop(0.55, 'rgba(12, 16, 19, 0.48)');
  side.addColorStop(1, 'rgba(12, 16, 19, 0)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, w, h);
}

const track = (ctx: Ctx, px: number): void => {
  // older Safari has no tracking on a canvas: the line is set a little tighter there
  if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`;
};

/** Where the shout goes: over the heads of a group the lens has put in the middle (postcard.ts CARD_GROUP), inside the safe box */
export const SHOUT_BOX: Record<CardFormat, { x: number; y: number; w: number; h: number }> = {
  story: { x: 540, y: 462, w: 860, h: 370 },
  wide: { x: 1094, y: 196, w: 700, h: 270 },
};
/** The shout in its burst: crimson behind, canary in front, the words heavy and tipped up, as a comic's cover */
export function printShout(ctx: Ctx, format: CardFormat, text: string): void {
  const { x, y, w, h } = SHOUT_BOX[format];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  const star = (grow: number, colour: string, dx = 0, dy = 0) => {
    ctx.beginPath();
    burstPoints(w * grow, h * grow).forEach(([px, py], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, px - (w * grow) / 2 + dx, py - (h * grow) / 2 + dy));
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  star(1, 'rgba(12, 16, 19, 0.45)', 8, 12);
  star(1, CRIMSON);
  star(0.92, CANARY);
  const lines = text.split('\n');
  let size = h * (lines.length > 1 ? 0.25 : 0.4);
  do ctx.font = `800 ${size}px ${DISPLAY}`;
  while (Math.max(...lines.map((l) => ctx.measureText(l).width)) > w * 0.66 && (size -= 2) > 30);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = PAPER;
  const at = (i: number) => size * 0.04 + (i - (lines.length - 1) / 2) * size * 1.06;
  lines.forEach((l, i) => ctx.strokeText(l, 0, at(i)));
  ctx.fillStyle = '#1b1012';
  lines.forEach((l, i) => ctx.fillText(l, 0, at(i)));
  ctx.restore();
}

/** The type, from its last line up; returns the top of the column */
export function printCard(ctx: Ctx, format: CardFormat, caption: PostcardCaption): number {
  const { width: w, height: h } = CARD_SIZE[format];
  const { left, width, bottom, title, small } = CARD_LAYOUT[format];
  wash(ctx, w, h, format);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let y = bottom;
  const line = (text: string, weight: number, colour: string) => {
    let size = small;
    do ctx.font = `${weight} ${size}px ${TEXT}`;
    while (ctx.measureText(text).width > width && (size -= 1) > 20);
    ctx.fillStyle = colour;
    ctx.fillText(text, left, y);
    y -= Math.round(small * 1.36);
  };
  line(caption.site, 700, CANARY);
  if (caption.name) line(caption.name, 600, PAPER);
  // the hairline
  y -= 4;
  ctx.fillStyle = 'rgba(236, 234, 227, 0.55)';
  ctx.fillRect(left, y, width, 2);
  y -= 26;
  // the place
  track(ctx, 0);
  const block = fit(ctx, caption.place.toUpperCase(), 800, DISPLAY, width, title.height, title.from, title.to, 0.94);
  y -= block.height;
  write(ctx, block, left - block.size * 0.03, y + block.size * 0.06, PAPER);
  // the game's mark and name
  y -= 26;
  const mark = 26;
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(left, y - mark + 2, mark, mark);
  ctx.fillStyle = CANARY;
  ctx.fillRect(left + 9, y - mark + 11, 8, 8);
  ctx.font = `700 28px ${TEXT}`;
  ctx.fillStyle = PAPER;
  track(ctx, 3.5);
  ctx.fillText(caption.brand.toUpperCase(), left + mark + 14, y);
  track(ctx, 0);
  return y - 28;
}

/** The finished card as a PNG, in one of its two shapes */
export async function composePostcard(shot: CardShot, format: CardFormat, caption: PostcardCaption): Promise<Blob | null> {
  // a canvas does not wait for web fonts by itself; offline, the system font is used
  await Promise.all([document.fonts.load(`800 100px ${DISPLAY}`), document.fonts.load(`700 34px ${TEXT}`), document.fonts.load(`600 34px ${TEXT}`)]).catch(() => undefined);
  const { width, height } = CARD_SIZE[format];
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(shot[format], 0, 0, width, height);
  if (caption.shout) printShout(ctx, format, caption.shout);
  printCard(ctx, format, caption);
  if (caption.stamp) printStamp(ctx, stampBox(format, !!caption.shout), caption.stamp); // over the wash, or it would dull
  const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/png'));
  // let iOS have the memory back now rather than at the next collection
  out.width = out.height = 0;
  return blob;
}

/** "mvit-world-buddha-courtyard-story.png" */
export const postcardFile = (place: string, format: CardFormat): string =>
  `mvit-world-${place.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campus'}-${format}.png`;
