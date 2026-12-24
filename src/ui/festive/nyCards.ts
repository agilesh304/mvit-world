import type { Copy } from '../../core/copy/dictionary';
import { RESOLUTION_ICON, type ResolutionId } from '../../seasons/newYear/reception';
import type { SlipId } from '../../core/activities/arrears';
import { CANARY, CRIMSON, DISPLAY, INK, PAPER, SHARE_SIZE, TEXT, fit, shareImage, write, type Ctx, type ShareOutcome } from '../shareImage';

/**
 * New Year's two cards, 9:16 for a Story or a status, drawn on the device: the front page of Tomorrow's MVIT Daily with the player's own
 * resolution as its headline, and the "No Dues" certificate of Arrear Clearance. The top 220 and the bottom 250 pixels, under Instagram's own
 * bars, hold nothing important
 */
const M = 76;
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const SITE = 'mvit-world.pages.dev';
const FAINT = '#5c5a52';
const SERIF = 'Georgia, "Times New Roman", serif';

/** "1:23" */
export const clockText = (seconds: number): string => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;

const rule = (ctx: Ctx, y: number, thick: number, x = M, w = SHARE_SIZE.width - M * 2, colour = INK) => {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, thick);
};

export interface FrontPage {
  /** the player's own; empty: a student */
  name: string;
  id: ResolutionId;
  /** the date over it (reception.ts `paperDate`) */
  date: Date;
}
export function drawFrontPage(ctx: Ctx, page: FrontPage, copy: Copy): void {
  const { width: W, height: H } = SHARE_SIZE;
  const inner = W - M * 2;
  const t = copy.tomorrow;
  const pick = t.picks[page.id];
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  // a fold across the middle, and the sheet's worn edge
  const fold = ctx.createLinearGradient(0, 930, 0, 990);
  fold.addColorStop(0, 'rgba(27, 29, 31, 0)');
  fold.addColorStop(0.5, 'rgba(27, 29, 31, 0.07)');
  fold.addColorStop(1, 'rgba(27, 29, 31, 0)');
  ctx.fillStyle = fold;
  ctx.fillRect(0, 930, W, 60);

  // the masthead
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  write(ctx, fit(ctx, t.page.edition, 700, TEXT, inner, 44, 34, 22, 1.2), M, 196, CRIMSON);
  rule(ctx, 250, 8);
  const mast = fit(ctx, t.page.masthead, 700, SERIF, inner, 170, 160, 90, 1);
  ctx.textAlign = 'center';
  write(ctx, mast, W / 2, 266, INK);
  ctx.textAlign = 'left';
  rule(ctx, 430, 3);
  const date = page.date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  write(ctx, fit(ctx, date, 700, TEXT, 640, 40, 31, 20, 1.2), M, 446, INK);
  const price = fit(ctx, t.page.price, 700, TEXT, 280, 40, 31, 20, 1.2);
  ctx.textAlign = 'right';
  write(ctx, price, W - M, 446, INK);
  ctx.textAlign = 'left';
  rule(ctx, 498, 3);

  // the tag and the headline
  ctx.font = `800 32px ${TEXT}`;
  const tag = ctx.measureText(t.page.exclusive).width + 36;
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(M, 526, tag, 50);
  ctx.fillStyle = PAPER;
  ctx.fillText(t.page.exclusive, M + 18, 562);
  let y = write(ctx, fit(ctx, pick.head(page.name || t.someone), 800, DISPLAY, inner, 390, 126, 62, 1.02), M, 594, INK) + 34;

  // the press photo: a halftone sheet with the day's subject, and the story beside it
  const top = Math.max(y, 890);
  const pw = 500;
  const ph = 1360 - top - 74;
  ctx.fillStyle = CANARY;
  ctx.fillRect(M, top, pw, ph);
  ctx.save();
  ctx.beginPath();
  ctx.rect(M, top, pw, ph);
  ctx.clip();
  ctx.fillStyle = 'rgba(27, 29, 31, 0.2)';
  for (let r = 0; r * 20 < ph + 20; r++)
    for (let c = 0; c * 20 < pw + 20; c++) {
      ctx.beginPath();
      ctx.arc(M + c * 20 + (r % 2) * 10, top + r * 20, 2 + 6.4 * (r * 20 / ph), 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.strokeRect(M, top, pw, ph);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.font = `${Math.min(270, Math.round(ph * 0.66))}px ${EMOJI}`;
  ctx.fillText(RESOLUTION_ICON[page.id], M + pw / 2, top + ph / 2 + 8);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  write(ctx, fit(ctx, pick.caption, 600, TEXT, pw, 62, 26, 19, 1.2), M, top + ph + 10, FAINT);
  const tx = M + pw + 34;
  write(ctx, fit(ctx, pick.body, 600, TEXT, W - M - tx, 1360 - top, 37, 24, 1.28), tx, top - 4, INK);

  // three briefs, then the dare
  rule(ctx, 1384, 3);
  const gap = 28;
  const bw = (inner - gap * 2) / 3;
  t.page.briefs.forEach((b, i) => {
    const x = M + i * (bw + gap);
    if (i) rule(ctx, 1404, 150, x - gap / 2 - 1, 2, 'rgba(27, 29, 31, 0.35)');
    y = write(ctx, fit(ctx, b.head, 800, DISPLAY, bw, 42, 34, 24, 1.1), x, 1400, CRIMSON) + 4;
    write(ctx, fit(ctx, b.body, 600, TEXT, bw, 112, 28, 19, 1.24), x, y, INK);
  });
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(0, 1572, W, 118);
  write(ctx, fit(ctx, t.page.dare, 800, DISPLAY, 520, 60, 46, 28, 1.1), M, 1604, PAPER);
  ctx.textAlign = 'right';
  write(ctx, fit(ctx, SITE, 700, TEXT, 420, 50, 36, 24, 1.2), W - M, 1609, CANARY);
  ctx.textAlign = 'left';
}
export const shareFrontPage = (page: FrontPage, link: string, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-daily-2027.png', copy.tomorrow.shareText, isTouchDevice, (ctx) => drawFrontPage(ctx, page, copy), link);

export interface NoDues {
  name: string;
  dept: string;
  seconds: number;
  /** the slips shredded, for the list on it */
  slips: readonly SlipId[];
  caught: number;
  /** the year that is over */
  year: number;
}
const NAVY = '#141d3a';
const GOLD = '#e8b84a';
const SHEET = '#fbf4df';
export function drawNoDues(ctx: Ctx, c: NoDues, copy: Copy): void {
  const { width: W, height: H } = SHARE_SIZE;
  const t = copy.arrears;
  const n = t.certificate;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0d1530');
  sky.addColorStop(1, '#3a1c4e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // two bursts behind the sheet
  for (const [bx, by, r, colour] of [[190, 170, 150, '#ffcf5c'], [900, 230, 190, '#ff7d8a'], [960, 1770, 170, '#7fc4ff'], [130, 1740, 130, '#8fe0a0']] as const) {
    ctx.strokeStyle = colour;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(a) * r * 0.45, by + Math.sin(a) * r * 0.45);
      ctx.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r);
      ctx.stroke();
    }
  }
  const [x0, y0, w, h] = [56, 236, W - 112, 1290];
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(x0 + 12, y0 + 18, w, h);
  ctx.fillStyle = SHEET;
  ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 12;
  ctx.strokeRect(x0 + 20, y0 + 20, w - 40, h - 40);
  ctx.lineWidth = 3;
  ctx.strokeRect(x0 + 36, y0 + 36, w - 72, h - 72);

  const inner = w - 150;
  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  write(ctx, fit(ctx, n.office, 700, TEXT, inner, 40, 31, 20, 1.2), cx, y0 + 66, FAINT);
  write(ctx, fit(ctx, n.title(c.year), 800, DISPLAY, inner, 150, 142, 80, 1), cx, y0 + 116, CRIMSON);
  write(ctx, fit(ctx, n.certify, 400, SERIF, inner, 46, 36, 24, 1.2), cx, y0 + 282, FAINT);
  let y = write(ctx, fit(ctx, c.name || n.student, 800, DISPLAY, inner, 104, 92, 44, 1.05), cx, y0 + 334, NAVY);
  if (c.name && c.dept) y = write(ctx, fit(ctx, c.dept, 700, TEXT, inner, 42, 34, 22, 1.2), cx, y + 2, FAINT);
  rule(ctx, y + 14, 3, cx - 260, 520, GOLD);
  y = write(ctx, fit(ctx, n.body, 400, SERIF, inner, 180, 38, 26, 1.28), cx, y + 36, INK) + 34;

  // the slips, each struck off
  ctx.textAlign = 'left';
  const left = x0 + 110;
  const step = Math.min(56, (y0 + 1010 - y) / c.slips.length);
  c.slips.forEach((id, i) => {
    const block = fit(ctx, t.slips[id].name, 600, TEXT, 560, 44, 33, 22, 1.2);
    const at = y + i * step;
    ctx.font = block.font;
    const long = ctx.measureText(block.lines[0]).width;
    write(ctx, block, left + 50, at, INK);
    ctx.fillStyle = '#1a7a45';
    ctx.font = `800 38px ${TEXT}`;
    ctx.fillText('✓', left, at + 32);
    rule(ctx, at + 19, 4, left + 44, long + 12, 'rgba(163, 23, 58, 0.75)');
  });

  // the time, and the stamp over the corner of the list
  ctx.textAlign = 'center';
  write(ctx, fit(ctx, n.time(clockText(c.seconds)), 800, DISPLAY, inner, 92, 80, 44, 1.05), cx, y0 + 1040, NAVY);
  write(ctx, fit(ctx, n.caught(c.caught), 700, TEXT, inner, 42, 32, 22, 1.2), cx, y0 + 1138, CRIMSON);
  write(ctx, fit(ctx, n.small, 600, TEXT, inner, 36, 25, 17, 1.2), cx, y0 + 1196, FAINT);
  ctx.save();
  ctx.translate(x0 + w - 218, y0 + 860);
  ctx.rotate(-0.2);
  ctx.globalAlpha = 0.86;
  ctx.strokeStyle = CRIMSON;
  ctx.lineWidth = 9;
  ctx.strokeRect(-146, -52, 292, 104);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CRIMSON;
  let size = 60;
  do ctx.font = `800 ${size}px ${DISPLAY}`;
  while (ctx.measureText(n.cleared).width > 256 && (size -= 2) > 20);
  ctx.fillText(n.cleared, 0, 5);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  write(ctx, fit(ctx, n.dare, 800, DISPLAY, W - 160, 60, 46, 28, 1.1), cx, 1562, GOLD);
  write(ctx, fit(ctx, SITE, 700, TEXT, W - 160, 48, 38, 24, 1.2), cx, 1620, '#fff6dc');
  ctx.textAlign = 'left';
}
export const shareNoDues = (c: NoDues, link: string, copy: Copy, isTouchDevice: boolean): Promise<ShareOutcome> =>
  shareImage('mvit-no-dues.png', copy.arrears.shareText, isTouchDevice, (ctx) => drawNoDues(ctx, c, copy), link);
