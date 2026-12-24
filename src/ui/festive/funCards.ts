import type { Copy } from '../../core/copy/dictionary';
import { FLOOR_IDS } from '../../core/data/mainBlockRooms';
import { PARCEL_ICON, type ParcelId } from '../../seasons/christmas/fun';
import { DISPLAY, SHARE_SIZE, TEXT, fit, shareImage, write, type Ctx, type ShareOutcome } from '../shareImage';
import { CREAM, DARK_GOLD, GOLD, WINE, night, star } from './chitCard';

/**
 * The two cards of Christmas week, 9:16 for a WhatsApp status, in the chit's own style (chitCard.ts): "Look what I got", a Secret Santa parcel
 * with the gift on its label, and the Lift Carol's score. The top 220 and the bottom 250 pixels hold nothing important
 */
const M = 84;
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

/** A plain five-pointed star, for a score */
function scoreStar(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.44 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

function foot(ctx: Ctx, dare: string, inner: number): void {
  write(ctx, fit(ctx, dare, 800, DISPLAY, inner, 62, 52, 28, 1.1), M, 1542, GOLD);
  write(ctx, fit(ctx, 'mvit-world.pages.dev', 600, TEXT, inner, 50, 40, 24, 1.2), M, 1608, CREAM);
}

export interface ParcelCard {
  /** the player's own; empty: no line for it */
  name: string;
  id: ParcelId;
}
export function drawParcelCard(ctx: Ctx, card: ParcelCard, copy: Copy): void {
  const { width: W } = SHARE_SIZE;
  const inner = W - M * 2;
  const t = copy.parcel;
  const gift = t.gifts[card.id];
  night(ctx);
  write(ctx, fit(ctx, t.title, 800, DISPLAY, inner, 70, 54, 32, 1.1), M, 226, GOLD);
  write(ctx, fit(ctx, t.card.head, 800, DISPLAY, inner, 210, 112, 60, 1.0), M, 296, CREAM);

  // the open box: the lid tipped back, the gift coming out of it
  const cx = W / 2;
  star(ctx, cx, 690, 186, 10);
  ctx.font = `210px ${EMOJI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CREAM;
  ctx.fillText(PARCEL_ICON[card.id], cx, 700);
  ctx.fillStyle = '#b32743';
  ctx.fillRect(cx - 230, 850, 460, 170);
  ctx.fillStyle = '#8c1a33';
  ctx.fillRect(cx - 230, 850, 460, 34);
  ctx.fillStyle = GOLD;
  ctx.fillRect(cx - 34, 850, 68, 170);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // the label
  const top = 1000;
  const high = 490;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(M + 12, top + 18, inner, high);
  ctx.fillStyle = GOLD;
  ctx.fillRect(M, top, inner, high);
  ctx.fillStyle = CREAM;
  ctx.fillRect(M + 12, top + 12, inner - 24, high - 24);
  const left = M + 60;
  const room = inner - 120;
  const who = card.name ? `${t.from(gift.from)} → ${card.name}` : t.from(gift.from);
  let y = write(ctx, fit(ctx, who, 800, TEXT, room, 64, 44, 26, 1.2), left, top + 56, WINE) + 14;
  y = write(ctx, fit(ctx, gift.gift, 800, DISPLAY, room, 190, 104, 52, 1.0), left, y, '#2b160a') + 26;
  ctx.fillStyle = DARK_GOLD;
  ctx.fillRect(left, y, 150, 6);
  write(ctx, fit(ctx, gift.note, 600, TEXT, room, top + high - 40 - (y + 30), 46, 28, 1.25), left, y + 30, '#5a3d1e');
  foot(ctx, t.card.dare, inner);
}
export const shareParcel = (card: ParcelCard, link: string, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-secret-santa.png', copy.parcel.shareText, isTouchDevice, (ctx) => drawParcelCard(ctx, card, copy), link);

export interface CarolCard {
  name: string;
  /** 0 to 100 */
  score: number;
  stars: 1 | 2 | 3;
  seconds: number;
}
export function drawCarolCard(ctx: Ctx, card: CarolCard, copy: Copy): void {
  const { width: W } = SHARE_SIZE;
  const inner = W - M * 2;
  const t = copy.carol;
  night(ctx);
  write(ctx, fit(ctx, t.card.place, 800, DISPLAY, inner, 70, 54, 32, 1.1), M, 226, GOLD);
  write(ctx, fit(ctx, t.title, 800, DISPLAY, inner, 230, 124, 64, 1.0), M, 296, CREAM);

  // the lift's panel, its five floors lit
  const x = M;
  const r = 72;
  ctx.fillStyle = '#2a3035';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 6;
  ctx.fillRect(x, 590, inner, 260);
  ctx.strokeRect(x, 590, inner, 260);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  FLOOR_IDS.forEach((f, i) => {
    const cx = x + 20 + ((inner - 40) * (i + 0.5)) / FLOOR_IDS.length;
    ctx.fillStyle = 'rgba(255, 215, 90, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, 720, r + 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(cx, 720, r - 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b160a';
    ctx.font = `800 84px ${DISPLAY}`;
    ctx.fillText(f, cx, 726);
  });
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = i < card.stars ? 1 : 0.22;
    scoreStar(ctx, M + 80 + i * 190, 1010, 84);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let y = 1150;
  if (card.name) y = write(ctx, fit(ctx, card.name, 700, TEXT, inner, 64, 46, 28, 1.2), M, y, GOLD) + 4;
  y = write(ctx, fit(ctx, t.score(card.score, card.seconds), 800, DISPLAY, inner, 170, 150, 70, 1.05), M, y, CREAM) + 14;
  write(ctx, fit(ctx, t.verdict[card.stars - 1], 600, TEXT, inner, 120, 46, 30, 1.25), M, y, CREAM);
  foot(ctx, t.card.dare, inner);
}
export const shareCarol = (card: CarolCard, link: string, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-lift-carol.png', copy.carol.shareText, isTouchDevice, (ctx) => drawCarolCard(ctx, card, copy), link);
