import type { Copy } from '../../core/copy/dictionary';
import { DISPLAY, SHARE_SIZE, TEXT, fit, shareImage, write, type Ctx, type ShareOutcome } from '../shareImage';

export interface ChitCard {
  name: string;
  dept: string;
  /** the fortune as the slip reads it, in the player's own voice */
  fortune: string;
}

export const GOLD = '#f2c14e';
export const DARK_GOLD = '#b07a1e';
export const CREAM = '#fff6dc';
export const WINE = '#8f1232';

/** A Pondy paper star: long and short points by turns, every facet half light, half shade */
export function star(ctx: Ctx, x: number, y: number, r: number, points = 8): void {
  const at = (i: number, k: number): [number, number] => {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k];
  };
  for (let i = 0; i < points * 2; i++) {
    const tip = i % 2 === 0;
    ctx.fillStyle = tip ? GOLD : '#d99a2b';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...at(i, tip ? (i % 4 === 0 ? 1 : 0.72) : 0.36));
    ctx.lineTo(...at(i + 1, tip ? 0.36 : (i + 1) % 4 === 0 ? 1 : 0.72));
    ctx.fill();
  }
}

/** Christmas night behind a card: wine red, sparks by a fixed rule (the same on every card), a double gold frame */
export function night(ctx: Ctx): void {
  const { width: W, height: H } = SHARE_SIZE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2a0712');
  sky.addColorStop(0.45, '#6d0f2a');
  sky.addColorStop(1, '#31060f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const r = 1.5 + ((i * 37) % 5) * 0.9;
    ctx.fillStyle = i % 3 ? 'rgba(242, 193, 78, 0.55)' : 'rgba(255, 246, 220, 0.6)';
    ctx.beginPath();
    ctx.arc((i * 619) % W, (i * 397) % H, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = DARK_GOLD;
  ctx.lineWidth = 10;
  ctx.strokeRect(34, 34, W - 68, H - 68);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(54, 54, W - 108, H - 108);
}

/**
 * A Christmas postcard, 9:16 like the other share cards, so it fills a WhatsApp status: the crescent of APJ Space with its star, the fortune on
 * a paper slip, and where it came from. The top 220 and the bottom 250 pixels hold nothing important
 */
export function drawChitCard(ctx: Ctx, card: ChitCard, copy: Copy): void {
  const { width: W } = SHARE_SIZE;
  const M = 84;
  const inner = W - M * 2;
  const t = copy.festive.card;
  night(ctx);

  write(ctx, fit(ctx, t.place, 800, DISPLAY, inner, 70, 58, 34, 1.1), M, 226, GOLD);
  write(ctx, fit(ctx, t.season, 800, DISPLAY, inner, 130, 112, 60, 1.05), M, 300, CREAM);

  // the crescent of APJ Space, open to the top, with a string of bulbs and the big star over it
  const cx = W / 2;
  const cy = 560;
  ctx.lineWidth = 26;
  ctx.strokeStyle = DARK_GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 190, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.strokeStyle = GOLD;
  ctx.beginPath();
  ctx.arc(cx, cy, 216, Math.PI * 0.08, Math.PI * 0.92);
  ctx.stroke();
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (0.1 + (0.8 * i) / 12);
    ctx.fillStyle = [GOLD, '#ff6b5e', CREAM][i % 3];
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 190, cy + Math.sin(a) * 190, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  star(ctx, cx, cy, 140);

  // the slip: gold edge, cream paper, the fortune as large as it fits
  const top = 830;
  const high = 660;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(M + 12, top + 18, inner, high);
  ctx.fillStyle = GOLD;
  ctx.fillRect(M, top, inner, high);
  ctx.fillStyle = CREAM;
  ctx.fillRect(M + 12, top + 12, inner - 24, high - 24);
  ctx.strokeStyle = DARK_GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(M + 28, top + 28, inner - 56, high - 56);
  const left = M + 66;
  const room = inner - 132;
  const below = write(ctx, fit(ctx, `${card.name} · ${card.dept}`, 800, DISPLAY, room, 80, 64, 32, 1.1), left, top + 68, WINE);
  ctx.fillStyle = DARK_GOLD;
  ctx.fillRect(left, below + 18, 150, 6);
  const space = top + high - 60 - (below + 54);
  const words = fit(ctx, `“${card.fortune}”`, 700, TEXT, room, space, 64, 34, 1.28);
  write(ctx, words, left, below + 54 + (space - words.height) / 2, '#3a2410');

  write(ctx, fit(ctx, t.dare, 800, DISPLAY, inner, 62, 52, 28, 1.1), M, 1542, GOLD);
  write(ctx, fit(ctx, 'mvit-world.pages.dev', 600, TEXT, inner, 50, 40, 24, 1.2), M, 1608, CREAM);
}

/** The postcard with the wish link: the share sheet on phones; elsewhere the picture is saved and the text with its link copied */
export const shareChit = (card: ChitCard, link: string, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-christmas-chit.png', copy.festive.shareText(card.fortune, '').trim(), isTouchDevice, (ctx) => drawChitCard(ctx, card, copy), link);
