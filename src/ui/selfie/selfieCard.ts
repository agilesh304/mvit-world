import { CANARY, CRIMSON, DISPLAY, INK, PAPER, TEXT, type Ctx } from '../shareImage';
import type { SelfieShot } from '../../core/selfie/selfie';

/**
 * Selfie Mode's picture, made from the frame the shutter caught. Phone players hold the phone sideways, so the frame is wide; Square crops it
 * for a feed and Story (9:16, WhatsApp Status and Instagram Stories) lays a 4:5 crop on a card rather than stretching a thin slice of it.
 * The look: Clean, a small MVIT World stamp in the corner, or a Polaroid's paper border with the place written under it.
 */
export type SelfieFrame = 'wide' | 'square' | 'story';
export type SelfieLook = 'clean' | 'stamp' | 'polaroid';
export const SELFIE_FRAMES: readonly SelfieFrame[] = ['wide', 'square', 'story'];
export const SELFIE_LOOKS: readonly SelfieLook[] = ['clean', 'stamp', 'polaroid'];

export interface SelfieCaption {
  /** where and when: "Gazebo Garden", "6:42 PM" */
  place: string;
  time: string;
  /** "MVIT World", and the address for the story's foot */
  brand: string;
  site: string;
  /** the story's line under the address ("Walk the campus") */
  invite: string;
}

const STORY = { width: 1080, height: 1920 };
const SQUARE = 1080;
const POLAROID_PAPER = '#f7f4ec';
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The largest crop of `aspect` (width / height) in the picture, between the face and the middle, inside the edges */
function cropOf(shot: SelfieShot, aspect: number): { sx: number; sy: number; sw: number; sh: number } {
  const { width: W, height: H } = shot.canvas;
  let sw = W;
  let sh = W / aspect;
  if (sh > H) {
    sh = H;
    sw = H * aspect;
  }
  const cx = clamp(shot.face.x * W + (W / 2 - shot.face.x * W) * 0.4, sw / 2, W - sw / 2);
  const cy = clamp(shot.face.y * H + (H / 2 - shot.face.y * H) * 0.55, sh / 2, H - sh / 2);
  return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh };
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The MVIT World stamp: a dark pill in the bottom right corner, a crimson square, the name and the place */
function stamp(ctx: Ctx, w: number, h: number, caption: SelfieCaption): void {
  const size = Math.max(13, Math.round(Math.min(w, h) * 0.034));
  const pad = Math.round(size * 0.7);
  const margin = Math.round(Math.min(w, h) * 0.035);
  ctx.font = `800 ${size}px ${DISPLAY}`;
  const brand = caption.brand.toUpperCase();
  const brandW = ctx.measureText(brand).width;
  ctx.font = `600 ${Math.round(size * 0.78)}px ${TEXT}`;
  const line = `${caption.place} · ${caption.time}`;
  const lineW = ctx.measureText(line).width;
  const boxW = pad * 2 + size * 0.9 + pad * 0.6 + Math.max(brandW, lineW);
  const boxH = pad * 2 + size * 1.9;
  const x = w - margin - boxW;
  const y = h - margin - boxH;
  ctx.fillStyle = 'rgba(20, 25, 29, 0.62)';
  roundRect(ctx, x, y, boxW, boxH, size * 0.45);
  ctx.fill();
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(x + pad, y + pad + size * 0.1, size * 0.9, size * 0.9);
  ctx.fillStyle = CANARY;
  ctx.fillRect(x + pad + size * 0.3, y + pad + size * 0.4, size * 0.3, size * 0.3);
  const tx = x + pad + size * 0.9 + pad * 0.6;
  ctx.fillStyle = PAPER;
  ctx.font = `800 ${size}px ${DISPLAY}`;
  ctx.textBaseline = 'top';
  ctx.fillText(brand, tx, y + pad);
  ctx.globalAlpha = 0.85;
  ctx.font = `600 ${Math.round(size * 0.78)}px ${TEXT}`;
  ctx.fillText(line, tx, y + pad + size * 1.12);
  ctx.globalAlpha = 1;
}

/** Wide or square: the photo, stamped or on Polaroid paper */
function framed(shot: SelfieShot, frame: 'wide' | 'square', look: SelfieLook, caption: SelfieCaption): HTMLCanvasElement {
  const src = shot.canvas;
  const crop = frame === 'square' ? cropOf(shot, 1) : { sx: 0, sy: 0, sw: src.width, sh: src.height };
  const scale = frame === 'square' ? SQUARE / crop.sh : 1;
  const pw = Math.round(crop.sw * scale);
  const ph = Math.round(crop.sh * scale);
  const short = Math.min(pw, ph);
  const border = look === 'polaroid' ? Math.round(short * 0.045) : 0;
  const foot = look === 'polaroid' ? Math.round(short * 0.19) : 0;
  const out = document.createElement('canvas');
  out.width = pw + border * 2;
  out.height = ph + border + Math.max(border, foot);
  const ctx = out.getContext('2d')!;
  if (look === 'polaroid') {
    ctx.fillStyle = POLAROID_PAPER;
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, crop.sx, crop.sy, crop.sw, crop.sh, border, border, pw, ph);
  if (look === 'stamp') stamp(ctx, pw, ph, caption);
  if (look === 'polaroid') {
    const size = Math.round(foot * 0.3);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.font = `800 ${size}px ${DISPLAY}`;
    ctx.fillText(caption.place, border * 1.4, ph + border + foot * 0.4);
    ctx.fillStyle = '#5a5f63';
    ctx.font = `600 ${Math.round(size * 0.62)}px ${TEXT}`;
    ctx.fillText(`${caption.brand} · ${caption.time}`, border * 1.4, ph + border + foot * 0.72);
    ctx.fillStyle = CRIMSON;
    const mark = Math.round(size * 0.8);
    ctx.fillRect(out.width - border * 1.4 - mark, ph + border + foot * 0.4 - mark / 2, mark, mark);
  }
  return out;
}

/** Story, 1080 x 1920: a 4:5 crop on a card over a dark, blurred copy of the photo, the brand above and the address below */
function story(shot: SelfieShot, look: SelfieLook, caption: SelfieCaption): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = STORY.width;
  out.height = STORY.height;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // the background: the photo again, covering the card, blurred where the browser can and darkened everywhere
  const bg = cropOf(shot, STORY.width / STORY.height);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, out.width, out.height);
  if ('filter' in ctx) ctx.filter = 'blur(36px) saturate(1.2)';
  ctx.drawImage(shot.canvas, bg.sx, bg.sy, bg.sw, bg.sh, -60, -60, out.width + 120, out.height + 120);
  if ('filter' in ctx) ctx.filter = 'none';
  ctx.fillStyle = 'rgba(16, 19, 22, 0.62)';
  ctx.fillRect(0, 0, out.width, out.height);

  // the brand
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(72, 128, 46, 46);
  ctx.fillStyle = CANARY;
  ctx.fillRect(88, 144, 15, 15);
  ctx.fillStyle = PAPER;
  ctx.font = `800 60px ${DISPLAY}`;
  ctx.fillText(caption.brand.toUpperCase(), 140, 153);

  // the card: paper round a 4:5 photo (Polaroid), or the photo alone with rounded corners
  const photo = { x: 84, y: 262, w: 912, h: 1140 };
  const crop = cropOf(shot, photo.w / photo.h);
  const paper = look === 'polaroid';
  if (paper) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = POLAROID_PAPER;
    ctx.fillRect(60, 238, 960, 1380);
    ctx.restore();
    ctx.drawImage(shot.canvas, crop.sx, crop.sy, crop.sw, crop.sh, photo.x, photo.y, photo.w, photo.h);
  } else {
    ctx.save();
    roundRect(ctx, photo.x, photo.y, photo.w, photo.h, 28);
    ctx.clip();
    ctx.drawImage(shot.canvas, crop.sx, crop.sy, crop.sw, crop.sh, photo.x, photo.y, photo.w, photo.h);
    ctx.restore();
    if (look === 'stamp') {
      ctx.save();
      ctx.translate(photo.x, photo.y);
      stamp(ctx, photo.w, photo.h, caption);
      ctx.restore();
    }
  }
  // the place and the hour, on the paper or under the photo
  ctx.textBaseline = 'middle';
  ctx.fillStyle = paper ? INK : PAPER;
  ctx.font = `800 66px ${DISPLAY}`;
  ctx.fillText(caption.place, 96, 1484);
  ctx.fillStyle = paper ? '#5a5f63' : 'rgba(236, 234, 227, 0.8)';
  ctx.font = `600 36px ${TEXT}`;
  ctx.fillText(caption.time, 96, 1556);

  // the address
  ctx.fillStyle = 'rgba(236, 234, 227, 0.85)';
  ctx.font = `600 34px ${TEXT}`;
  ctx.textAlign = 'center';
  ctx.fillText(caption.invite, STORY.width / 2, 1726);
  ctx.fillStyle = CANARY;
  ctx.font = `800 40px ${DISPLAY}`;
  ctx.fillText(caption.site, STORY.width / 2, 1786);
  ctx.textAlign = 'left';
  ctx.fillStyle = CRIMSON;
  ctx.fillRect(0, STORY.height - 22, STORY.width, 22);
  return out;
}

/** The finished picture as a JPEG (smaller than a PNG for WhatsApp, and the photo has no flat colour to keep) */
export async function composeSelfie(shot: SelfieShot, frame: SelfieFrame, look: SelfieLook, caption: SelfieCaption): Promise<Blob | null> {
  // a canvas does not wait for web fonts by itself; offline, the system font is used
  await Promise.all([document.fonts.load(`800 60px ${DISPLAY}`), document.fonts.load(`600 36px ${TEXT}`)]).catch(() => undefined);
  const canvas = frame === 'story' ? story(shot, look, caption) : framed(shot, frame, look, caption);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
  // let iOS have the memory back now rather than at the next collection
  canvas.width = canvas.height = 0;
  return blob;
}
