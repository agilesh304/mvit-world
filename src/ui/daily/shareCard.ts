import { voice, type Copy, type Vibe } from '../../core/copy/dictionary';
import { formatPressDay } from '../../core/data/pressDay';
import type { NewsStory, PressDay } from '../../core/data/types';
import { CATEGORY_INK } from './categories';
import { CANARY, CRIMSON, DISPLAY, INK, PAPER, SHARE_SIZE, TEXT, fit, shareImage, write, type Ctx, type ShareOutcome } from '../shareImage';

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

/** Share sheet on phones, PNG download everywhere else */
export const shareStory = (story: NewsStory, day: PressDay, vibe: Vibe, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage(`mvit-daily-${story.id}.png`, copy.daily.shareText(voice(story.headline, vibe)), isTouchDevice, (ctx) => drawStoryCard(ctx, story, day, vibe, copy));
