import type { CardFormat } from '../../core/selfie/postcard';
import { DISPLAY, type Ctx } from '../shareImage';

/**
 * Christmas week's stamp on a campus postcard (postcardCard.ts): a perforated postage stamp with a Santa hat over the bulbs, "Merry Christmas"
 * and the year, and the ring of a postmark across its corner. Drawn on the device. New Year's selfie stamp is another thing (selfieCard.ts)
 */
export interface PostStamp {
  /** "Merry Christmas" */
  top: string;
  /** "MVIT 2026" */
  bottom: string;
}
export interface StampBox {
  /** its middle, and its size */
  x: number;
  y: number;
  w: number;
  h: number;
  /** the postmark runs off to its right (1) or its left (-1): into the picture, not over its edge */
  mark: 1 | -1;
}
/**
 * Top left, where the sky is, below Instagram's own bar in a Story. A Story of a standoff has the shout and three people there: the stamp goes to
 * the foot of it, right of the type, on the ground before their feet
 */
export const STAMP_BOX: Record<'story' | 'storyShout' | 'wide', StampBox> = {
  story: { x: 190, y: 402, w: 212, h: 258, mark: 1 },
  storyShout: { x: 890, y: 1446, w: 184, h: 224, mark: -1 },
  wide: { x: 218, y: 220, w: 236, h: 288, mark: 1 },
};
export const stampBox = (format: CardFormat, shout: boolean): StampBox => STAMP_BOX[format === 'story' && shout ? 'storyShout' : format];

const WINE = '#8f1232';
const CREAM = '#fff8e6';
const GOLD = '#f2c14e';

export function printStamp(ctx: Ctx, box: StampBox, stamp: PostStamp): void {
  const { x, y, w, h, mark } = box;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.07 * mark);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // the paper with its bitten edge
  const bite = w / 24;
  const paper = (dx: number, dy: number, colour: string) => {
    const along = (n: number, from: [number, number], to: [number, number]) => {
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        const [px, py] = [from[0] + (to[0] - from[0]) * k + dx, from[1] + (to[1] - from[1]) * k + dy];
        const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
        ctx.lineTo(px - Math.cos(a) * bite, py - Math.sin(a) * bite);
        ctx.arc(px, py, bite, a + Math.PI, a, true);
      }
      ctx.lineTo(to[0] + dx, to[1] + dy);
    };
    const [l, t, r, b] = [-w / 2, -h / 2, w / 2, h / 2];
    ctx.beginPath();
    ctx.moveTo(l + dx, t + dy);
    along(8, [l, t], [r, t]);
    along(10, [r, t], [r, b]);
    along(8, [r, b], [l, b]);
    along(10, [l, b], [l, t]);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  };
  paper(5, 8, 'rgba(12, 16, 19, 0.4)');
  paper(0, 0, CREAM);
  const m = w * 0.09;
  const [iw, ih] = [w - m * 2, h - m * 2];
  const sky = ctx.createLinearGradient(0, -ih / 2, 0, ih / 2);
  sky.addColorStop(0, '#5d0c22');
  sky.addColorStop(1, WINE);
  ctx.fillStyle = sky;
  ctx.fillRect(-iw / 2, -ih / 2, iw, ih);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = w * 0.012;
  ctx.strokeRect(-iw / 2 + w * 0.025, -ih / 2 + w * 0.025, iw - w * 0.05, ih - w * 0.05);
  // the hat
  const s = w * 0.31;
  const hy = -h * 0.13;
  ctx.fillStyle = '#e02a4b';
  ctx.beginPath();
  ctx.moveTo(-s * 0.78, hy + s * 0.5);
  ctx.quadraticCurveTo(-s * 0.5, hy - s * 0.85, s * 0.35, hy - s * 0.72);
  ctx.quadraticCurveTo(s * 0.95, hy - s * 0.62, s * 1.02, hy + s * 0.05);
  ctx.quadraticCurveTo(s * 0.7, hy - s * 0.3, s * 0.52, hy - s * 0.12);
  ctx.lineTo(s * 0.78, hy + s * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(s * 1.0, hy + s * 0.16, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.36;
  ctx.strokeStyle = CREAM;
  ctx.beginPath();
  ctx.moveTo(-s * 0.82, hy + s * 0.58);
  ctx.lineTo(s * 0.82, hy + s * 0.58);
  ctx.stroke();
  // a string of bulbs under it
  for (let i = 0; i < 7; i++) {
    const k = i / 6 - 0.5;
    ctx.fillStyle = [GOLD, '#7fd08a', '#ff8b7a'][i % 3];
    ctx.beginPath();
    ctx.arc(k * iw * 0.78, h * 0.135 + (0.25 - k * k) * h * 0.09, w * 0.021, 0, Math.PI * 2);
    ctx.fill();
  }
  const line = (text: string, at: number, colour: string, from: number) => {
    let size = from;
    do ctx.font = `800 ${size}px ${DISPLAY}`;
    while (ctx.measureText(text).width > iw * 0.86 && (size -= 1) > 14);
    ctx.fillStyle = colour;
    ctx.fillText(text, 0, at);
  };
  line(stamp.top, h * 0.235, CREAM, w * 0.13);
  line(stamp.bottom, h * 0.33, GOLD, w * 0.12);
  // the postmark: rings and waves, the ink lets the stamp through
  ctx.strokeStyle = 'rgba(255, 248, 230, 0.62)';
  ctx.lineWidth = w * 0.014;
  ctx.beginPath();
  ctx.arc(mark * w * 0.47, h * 0.42, w * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mark * w * 0.47, h * 0.42, w * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let j = 0; j <= 24; j++) ctx.lineTo(mark * (w * 0.73 + (j / 24) * w * 0.42), h * 0.42 + (i - 1) * w * 0.1 + Math.sin((j / 24) * Math.PI * 4) * w * 0.022);
    ctx.stroke();
  }
  ctx.restore();
}
