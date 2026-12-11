import { voice, type Copy, type Vibe } from '../../core/copy/dictionary';
import { formatPressDay } from '../../core/data/pressDay';
import type { NewsStory, PressDay } from '../../core/data/types';
import { CATEGORY_INK } from './categories';

export const SHARE_SIZE = { width: 1080, height: 1920 };
const PAPER = '#eceae3';
const INK = '#1b1d1f';
const CANARY = '#f0c51c';
const CRIMSON = '#a3173a';
const DISPLAY = '"Bricolage Grotesque", "Segoe UI", Roboto, sans-serif';
const TEXT = '"DM Sans", "Segoe UI", Roboto, sans-serif';

type Ctx = CanvasRenderingContext2D;

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(longer).width > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  return lines;
}

interface Block {
  lines: string[];
  size: number;
  leading: number;
  height: number;
  font: string;
}

/** Largest size at which the text fits the box */
function fit(ctx: Ctx, text: string, weight: number, family: string, width: number, maxHeight: number, from: number, to: number, spacing: number): Block {
  for (let size = from; ; size -= 2) {
    const font = `${weight} ${size}px ${family}`;
    ctx.font = font;
    const lines = wrap(ctx, text, width);
    const leading = size * spacing;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if ((lines.length * leading <= maxHeight && widest <= width) || size <= to) return { lines, size, leading, height: lines.length * leading, font };
  }
}

function write(ctx: Ctx, block: Block, x: number, y: number, colour: string): number {
  ctx.font = block.font;
  ctx.fillStyle = colour;
  block.lines.forEach((l, i) => ctx.fillText(l, x, y + block.size * 0.86 + i * block.leading));
  return y + block.height;
}

/**
 * Vertical 9:16 story image. Nothing important sits in the top 220 or bottom 250 pixels, where Instagram and WhatsApp put their own
 * buttons.
 */
export function drawStoryCard(ctx: Ctx, story: NewsStory, day: PressDay, vibe: Vibe, copy: Copy): void {
  const { width: W, height: H } = SHARE_SIZE;
  const M = 84;
  const inner = W - M * 2;
  const ink = CATEGORY_INK[story.category];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Masthead
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(0, 0, W, 430);
  write(ctx, fit(ctx, 'THE MVIT DAILY', 800, DISPLAY, inner, 160, 136, 60, 1.05), M, 226, '#ffffff');
  write(ctx, fit(ctx, `Tech Digest, ${formatPressDay(day)}`, 600, TEXT, inner, 60, 38, 24, 1.2), M, 362, '#f6dfe4');
  ctx.fillStyle = CANARY;
  ctx.fillRect(0, 430, W, 16);

  // Footer
  const foot = H - 250;
  ctx.fillStyle = INK;
  ctx.fillRect(0, foot - 112, W, H - foot + 112);
  write(ctx, fit(ctx, copy.daily.cardFooter, 600, TEXT, inner, 56, 36, 22, 1.2), M, foot - 76, '#ffffff');

  // Story
  let y = 506;
  const label = copy.daily.categories[story.category];
  ctx.font = `700 34px ${TEXT}`;
  ctx.fillStyle = ink;
  ctx.fillRect(M, y, ctx.measureText(label).width + 44, 60);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, M + 22, y + 42);
  y += 96;
  const local = vibe === 'local'; // one more block to fit in, so the headline gets less room
  y = write(ctx, fit(ctx, voice(story.headline, vibe), 800, DISPLAY, inner, local ? 230 : 420, local ? 88 : 104, 52, 1.04), M, y, INK) + 40;

  if (local) {
    const pad = 36;
    const take = fit(ctx, story.localTake, 700, TEXT, inner - pad * 2, 220, 40, 28, 1.3);
    ctx.fillStyle = CANARY;
    ctx.fillRect(M, y, inner, take.height + pad * 2);
    write(ctx, take, M + pad, y + pad, '#231d05');
    y += take.height + pad * 2 + 40;
  }
  const bottom = foot - 112 - 50;
  const source = fit(ctx, story.source.name, 700, TEXT, inner, 50, 34, 24, 1.2);
  y = write(ctx, fit(ctx, story.summary, 500, TEXT, inner, bottom - y - 80, 46, 24, 1.36), M, y, '#33373a') + 28;
  write(ctx, source, M, y, ink);
}

export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

/** Share sheet on phones, PNG download everywhere else */
export async function shareStory(story: NewsStory, day: PressDay, vibe: Vibe, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> {
  // A canvas does not wait for web fonts by itself. If they cannot load (offline), the system font is used
  await Promise.all([document.fonts.load('800 100px "Bricolage Grotesque"'), document.fonts.load('600 40px "DM Sans"')]).catch(() => undefined);
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_SIZE.width;
  canvas.height = SHARE_SIZE.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  drawStoryCard(ctx, story, day, vibe, copy);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('The image is empty');
  const file = new File([blob], `mvit-daily-${story.id}.png`, { type: 'image/png' });

  if (isTouchDevice && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: copy.daily.shareText(voice(story.headline, vibe)) });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
      // the sheet was refused: fall through to a download
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
