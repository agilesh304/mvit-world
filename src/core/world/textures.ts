import * as THREE from 'three';
import { detectTouchDevice, isHandheld } from '../perf/quality';
import { SNACKS } from '../canteen/snacks';
import { SOUTH_ART, SOUTH_SHEET } from './south/signArt';
import { LOBBY_SHEET } from './build/mainBlock/lobbyAtlas';
import { paintLobby } from './build/mainBlock/lobbyPaint';
import { BACK_ROW, BENCH, FALLEN_SOFT, OWN_FALLEN, OWN_FLOOR, PODIUM, ROOM } from '../classroom/classroomLayout';

type DrawFn = (ctx: CanvasRenderingContext2D) => void;

interface ProceduralTextureEntry {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  redraw: (canvas: HTMLCanvasElement) => void;
}

const textureRegistry = new Map<string, ProceduralTextureEntry>();
const dataTextures = new Set<THREE.Texture>();

/** Textures whose pixels live in a typed array (surfaces.ts). They only need a new upload after a GPU purge */
export function registerDataTexture(texture: THREE.Texture): void {
  dataTextures.add(texture);
}
/** Canvases painted elsewhere and thrown away again (a figure's own, core/avatar/skin.ts): each repaints itself when the tab comes back */
const repainters = new Set<() => void>();
export function registerRepaint(repaint: () => void): () => void {
  repainters.add(repaint);
  return () => void repainters.delete(repaint);
}

/**
 * Create (once) and register a canvas texture. Every procedural texture must go through here so that
 * refreshAllProceduralTextures() can restore it after Android Chrome purges a background tab.
 */
export function proceduralTexture(
  key: string,
  width: number,
  height: number,
  draw: DrawFn,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const cached = textureRegistry.get(key);
  if (cached) return cached.texture;

  const redraw = (target: HTMLCanvasElement) => {
    // Assigning the size clears the pixels and resets all 2D state, so a redraw matches the first draw
    target.width = width;
    target.height = height;
    // willReadFrequently keeps the canvas in CPU memory, where a GPU purge cannot blank it
    const ctx = target.getContext('2d', { willReadFrequently: true });
    if (ctx) draw(ctx);
  };

  const canvas = document.createElement('canvas');
  redraw(canvas);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  textureRegistry.set(key, { texture, canvas, redraw });
  return texture;
}

/** Redraw every canvas and queue a GPU re-upload of every procedural texture (tab resume / WebGL context restore) */
export function refreshAllProceduralTextures(): void {
  for (const { texture, canvas, redraw } of textureRegistry.values()) {
    redraw(canvas);
    texture.needsUpdate = true;
  }
  for (const texture of dataTextures) texture.needsUpdate = true;
  for (const repaint of repainters) repaint();
}

/** Paint a texture again, if it has been made, with what its `draw` says now */
function repaint(key: string): void {
  const made = textureRegistry.get(key);
  if (!made) return;
  made.redraw(made.canvas);
  made.texture.needsUpdate = true;
}
/** `text` in lines no wider than `width` at the context's font, at most `most` of them; the last one ends in an ellipsis if words are left */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, width: number, most: number): string[] {
  const measure = (t: string) => {
    const m = ctx.measureText(t) as TextMetrics | undefined;
    return m && typeof m.width === 'number' ? m.width : t.length * 8;
  };
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length <= most) return lines;
  const shown = lines.slice(0, most);
  shown[most - 1] = `${shown[most - 1].replace(/[\s.,;:]+$/, '')}…`;
  return shown;
}

/** Stacked-stone gate sign: brushed-steel lettering on a transparent plate, laid over the 3D slate wall */
export function getSignLetteringTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // System fonts only: a web font may still be loading when this first draws
    const lines: Array<[string, string, number]> = [
      ['600 84px "Segoe UI", Roboto, sans-serif', 'MANAKULA VINAYAGAR', 82],
      ['600 72px "Segoe UI", Roboto, sans-serif', 'INSTITUTE OF TECHNOLOGY', 180],
    ];
    for (const [font, text, y] of lines) {
      ctx.font = font;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillText(text, 516, y + 5, 984);
      const grad = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#cfd6de');
      grad.addColorStop(1, '#98a2ad');
      ctx.fillStyle = grad;
      ctx.fillText(text, 512, y, 984);
    }
  };
  return proceduralTexture('gate-sign-lettering', 1024, 256, draw);
}

/** What the news stands show of today's paper (core/data/daily.ts): the headline board over every rack */
export interface NewsFront {
  headline: string;
  /** "TUE 22 DEC" and "No. 12" */
  date: string;
  number: string;
  /** the word on the dot while it has not been read on this device; empty: no dot */
  fresh: string;
}
let newsFront: NewsFront | null = null;
/** Today's headline on the stands: the same picture, painted again */
export function setNewsFront(front: NewsFront | null): void {
  if (front && newsFront && front.headline === newsFront.headline && front.date === newsFront.date && front.number === newsFront.number && front.fresh === newsFront.fresh) return;
  newsFront = front;
  repaint('news-stands');
}
/** Where each part lies on the news sheet, as UV boxes [u0, v0, u1, v1] */
export const NEWS_SHEET = { mast: [0, 320 / 448, 1, 1], poster: [0, 0, 1, 320 / 448] } as const satisfies Record<string, readonly [number, number, number, number]>;

/** The headline board over a rack: a canary sheet with the date on a crimson band and today's headline as large as it goes */
function paintNewsPoster(ctx: CanvasRenderingContext2D): void {
  const [x, y, w, h, band] = [0, 128, 512, 320, 56];
  const face = '"Segoe UI", Roboto, sans-serif';
  const widthOf = (s: string) => (ctx.measureText(s) as TextMetrics | undefined)?.width ?? 0;
  ctx.fillStyle = '#f0c51c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#a3173a';
  ctx.fillRect(x, y, w, band);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 36px ${face}`;
  ctx.fillText(newsFront ? newsFront.date : 'TODAY', x + 20, y + 30, 226);
  const fresh = newsFront?.fresh ?? '';
  if (fresh) {
    // the NEW dot, until the paper has been read on this device
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(x + w - 126, y + 9, 108, 38);
    ctx.fillStyle = '#c22349';
    ctx.beginPath();
    ctx.arc(x + w - 107, y + 28, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b1d1f';
    ctx.font = `800 30px ${face}`;
    ctx.fillText(fresh, x + w - 92, y + 30, 68);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe08a';
  ctx.font = `800 30px ${face}`;
  ctx.fillText(newsFront ? newsFront.number : 'MVIT', x + w - (fresh ? 142 : 20), y + 30, 110);
  // the headline: the largest size at which it fits the sheet
  const text = (newsFront?.headline ?? 'The MVIT Daily is here').toUpperCase();
  const room = { w: w - 36, h: h - band - 20 };
  let size = 96;
  let lines: string[] = [];
  for (; size >= 40; size -= 4) {
    ctx.font = `800 ${size}px ${face}`;
    lines = wrapLines(ctx, text, room.w, 9);
    if (lines.length * size * 1.02 <= room.h && Math.max(...text.split(/\s+/).map(widthOf)) <= room.w) break;
  }
  size = Math.max(40, size);
  lines = lines.slice(0, Math.max(1, Math.floor(room.h / (size * 1.02))));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1b1d1f';
  const top = y + band + 8 + (room.h - lines.length * size * 1.02) / 2 + size * 0.53;
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, top + i * size * 1.02, room.w));
}

/** News stands: the masthead board and the headline board (`NEWS_SHEET`) */
export function getNewsTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a3173a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f7f5ee';
    ctx.font = '800 62px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('THE MVIT DAILY', 256, 56, 480);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(22, 96, 468, 10);
    paintNewsPoster(ctx);
  };
  return proceduralTexture('news-stands', 512, 448, draw);
}

/** The slip on the campus board beside the canteen that changes: the notice of the day, or today's line from the paper */
export interface BoardSlip {
  title: string;
  text: string;
}
let boardSlip: BoardSlip | null = null;
export function setBoardSlip(slip: BoardSlip | null): void {
  if (slip && boardSlip && slip.title === boardSlip.title && slip.text === boardSlip.text) return;
  boardSlip = slip;
  repaint('small-canteen');
}

/**
 * Small Canteen: signboard (top quarter), menu board (lower left) and campus board (lower right). Names and prices come from the same
 * list as the order window.
 */
export function getCanteenTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const face = '"Segoe UI", Roboto, sans-serif';
    const text = (value: string, x: number, y: number, font: string, colour: string, width: number, align: CanvasTextAlign = 'center') => {
      ctx.textAlign = align;
      ctx.font = `${font} ${face}`;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#a3173a';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(0, 8, 1024, 8);
    ctx.fillRect(0, 112, 1024, 8);
    text('SMALL CANTEEN', 512, 66, '800 84px', '#fbf7ea', 900);

    ctx.fillStyle = '#1d2a2b';
    ctx.fillRect(0, 128, 512, 384);
    text("TODAY'S MENU", 256, 160, '800 38px', '#f0c51c', 460);
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(36, 186, 440, 4);
    // eight lines fit at 37 px; a seasonal ninth closes them up
    const top = SNACKS.length > 8 ? 212 : 218;
    const step = Math.min(37, (480 - top) / Math.max(1, SNACKS.length - 1));
    SNACKS.forEach((s, i) => {
      const y = top + i * step;
      const size = Math.round(Math.min(32, step * 0.87));
      text(s.name, 40, y, `700 ${size}px`, s.season ? '#ffd25a' : '#fbf7ea', 330, 'left');
      text(String(s.price), 472, y, `800 ${size + 1}px`, '#f0c51c', 90, 'right');
    });

    ctx.fillStyle = '#234a3a';
    ctx.fillRect(512, 128, 512, 384);
    text('CAMPUS BOARD', 768, 172, '800 50px', '#fbf7ea', 460);
    const notes: Array<[string, string, string, number, number]> = [
      ['#f0c51c', 'PEN FIGHT', 'APJ Space bench', 540, 212],
      ['#f4f1e6', 'TEA RUN', 'Help wanted', 782, 220],
      ['#cfe0d2', 'GROUND LEAGUE', 'Sports Ground', 546, 358],
    ];
    for (const [paper, title, line, x, y] of notes) {
      ctx.fillStyle = paper;
      ctx.fillRect(x, y, 212, 124);
      ctx.fillStyle = '#a3173a';
      ctx.fillRect(x + 100, y + 6, 12, 12);
      text(title, x + 106, y + 52, '800 30px', '#1b1d1f', 190);
      text(line, x + 106, y + 90, '600 26px', '#4a4f52', 190);
    }
    // today's slip: up to three lines
    ctx.fillStyle = '#e7b9c3';
    ctx.fillRect(776, 364, 212, 130);
    ctx.fillStyle = '#a3173a';
    ctx.fillRect(876, 370, 12, 12);
    text(boardSlip?.title ?? 'TODAY', 882, 400, '800 25px', '#a3173a', 190);
    ctx.font = `700 21px ${face}`;
    wrapLines(ctx, boardSlip?.text ?? 'See the campus board', 192, 3).forEach((l, i) => text(l, 882, 427 + i * 24, '700 21px', '#1b1d1f', 196));
  };
  return proceduralTexture('small-canteen', 1024, 512, draw);
}

/** Dining hall door sign (top quarter) and the food-waste banner above it, from the July 2026 clip */
export function getDiningSignTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#17713f';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#f4f7f2';
    ctx.font = '700 34px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('MVIT BOYS HOSTEL DINING HALL', 256, 34, 490);
    ctx.fillStyle = '#6c6a60';
    ctx.fillRect(0, 64, 512, 192);
    ctx.fillStyle = '#8b887b';
    ctx.fillRect(14, 78, 130, 164);
    ctx.fillRect(352, 78, 146, 164);
    ctx.fillStyle = '#c3283b';
    ctx.fillRect(166, 92, 168, 70);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 54px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NO', 250, 130);
    ctx.font = '700 32px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('FOOD WASTE', 250, 202, 200);
  };
  return proceduralTexture('dining-signs', 512, 256, draw);
}

/**
 * Entry-road signs: SPEED LIMIT 10 KMPH with a double speed-breaker icon (left half) and BAN PLASTIC with a crossed-out carrier bag (right
 * half), white on orange-red. One texel in the corner is the plain grey of the boards' backs
 */
export function getRoadSignTexture(): THREE.CanvasTexture {
  const k = isHandheld() ? 0.5 : 1; // two boards a metre wide: a phone's screen has no more pixels for them than half the sheet
  const draw: DrawFn = (ctx) => {
    ctx.scale(k, k);
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const board = '#e04a28';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const x0 of [0, 512]) {
      ctx.fillStyle = board;
      ctx.fillRect(x0, 0, 512, 768);
    }
    ctx.fillStyle = '#fff';
    ctx.font = `700 74px ${face}`;
    ctx.fillText('SPEED', 256, 96, 400);
    ctx.fillText('LIMIT', 256, 178, 400);
    ctx.font = `700 280px ${face}`;
    ctx.fillText('10', 256, 360, 440);
    ctx.font = `700 70px ${face}`;
    ctx.fillText('KMPH', 256, 536, 400);
    // two humps side by side, as on the sign
    ctx.beginPath();
    ctx.moveTo(110, 690);
    ctx.bezierCurveTo(120, 600, 230, 600, 256, 690);
    ctx.bezierCurveTo(282, 600, 392, 600, 402, 690);
    ctx.closePath();
    ctx.fill();

    // BAN PLASTIC: a carrier bag in a crossed ring
    const cx = 768;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(cx, 250, 170, 0, Math.PI * 2);
    ctx.stroke();
    // the bag: two handles, a body that widens at the foot
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx - 26, 168, 24, Math.PI, 0);
    ctx.arc(cx + 26, 168, 24, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 62, 176);
    ctx.lineTo(cx + 62, 176);
    ctx.lineTo(cx + 92, 340);
    ctx.lineTo(cx - 92, 340);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = board;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(cx - 118, 132);
    ctx.lineTo(cx + 118, 368);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 80px ${face}`;
    ctx.fillText('BAN', cx, 540, 400);
    ctx.fillText('PLASTIC', cx, 636, 440);
    // the back of a board
    ctx.fillStyle = '#3b4146';
    ctx.fillRect(1000, 744, 24, 24);
  };
  return proceduralTexture('road-signs', 1024 * k, 768 * k, draw);
}

/** The red lotus of the Manakula Vinayagar institutions in its white disc, simplified */
function vinayagarEmblem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const disc = (k: number, colour: string) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(x, y, r * k, 0, Math.PI * 2); ctx.fill(); };
  disc(1, '#ffffff');
  disc(0.93, '#c9ccd0');
  disc(0.88, '#ffffff');
  disc(0.66, '#d9dcdf');
  disc(0.62, '#ffffff');
  ctx.fillStyle = '#d2232f';
  for (const [turn, w, h] of [[-0.95, 0.15, 0.36], [0.95, 0.15, 0.36], [-0.48, 0.16, 0.42], [0.48, 0.16, 0.42], [0, 0.17, 0.46]]) {
    ctx.save();
    ctx.translate(x, y + r * 0.36);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.ellipse(0, -r * h, r * w, r * h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  for (const dx of [-0.2, 0, 0.2]) { ctx.beginPath(); ctx.arc(x + dx * r, y - r * (dx ? 0.12 : 0.24), r * 0.06, 0, Math.PI * 2); ctx.fill(); }
}

/**
 * Every name south of the junction on one sheet (south/signArt.ts): the Arch Gate in English and Tamil, the hospital, the college, RUSI and its rooftop
 * letters, Melting Mouth, Nandhni Canteen and the three tall boards. From the drive-through and the photos. Half its size on a phone
 */
export function getSouthSignTexture(): THREE.CanvasTexture {
  const k = isHandheld() ? 0.5 : 1;
  const draw: DrawFn = (ctx) => {
    ctx.scale(k, k);
    const latin = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    const tamil = '"Nirmala UI", "Noto Sans Tamil", "Tamil Sangam MN", Latha, sans-serif';
    const A = SOUTH_ART;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const box = ([x, y, w, h]: readonly number[], colour: string) => { ctx.fillStyle = colour; ctx.fillRect(x, y, w, h); };
    const words = (t: string, x: number, y: number, size: number, max: number, face = latin, colour = '#ffffff', weight = 700) => { ctx.fillStyle = colour; ctx.font = `${weight} ${size}px ${face}`; ctx.fillText(t, x, y, max); };

    // ---- The gate's two bands of glass: dark where the trees stand in it, bright where the sky does
    for (const [[x, y, w, h], tree] of [[A.gateEnglish, 0.24], [A.gateTamil, 0.82]] as const) {
      const sky = ctx.createLinearGradient(x, y, x + w, y);
      const dark = '#0f3b45';
      sky.addColorStop(0, tree < 0.5 ? dark : '#2ba3c6');
      sky.addColorStop(tree, dark);
      sky.addColorStop(tree < 0.5 ? 0.62 : 0.4, '#177f9f');
      sky.addColorStop(1, tree < 0.5 ? '#2ba3c6' : dark);
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(8, 40, 48, 0.55)';
      for (let i = 1; i < 6; i++) ctx.fillRect(x + (w * i) / 6 - 1.5, y, 3, h);
    }
    const [ex, ey] = A.gateEnglish;
    words('Sri', ex + 66, ey + 38, 40, 90);
    words('MANAKULA', ex + 218, ey + 104, 82, 372);
    words('VINAYAGAR', ex + 792, ey + 104, 82, 412);
    vinayagarEmblem(ctx, ex + 496, ey + 94, 78);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex + 34, ey + 162, 372, 6);
    ctx.fillRect(ex + 590, ey + 162, 404, 6);
    words('Medical College and Hospital', ex + 512, ey + 196, 42, 620, latin, '#ffffff', 600);
    const [tx, ty] = A.gateTamil;
    words('ஸ்ரீ மணக்குள', tx + 214, ty + 92, 66, 380, tamil);
    words('விநாயகர்', tx + 790, ty + 92, 74, 400, tamil);
    vinayagarEmblem(ctx, tx + 496, ty + 90, 78);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(tx + 34, ty + 158, 372, 6);
    ctx.fillRect(tx + 590, ty + 158, 404, 6);
    words('மருத்துவக் கல்லூரி மற்றும் மருத்துவமனை', tx + 512, ty + 194, 36, 940, tamil, '#ffffff', 600);

    // ---- Over the doors
    box(A.hospital, '#1d3f73');
    words('SMVMCH  HOSPITAL BLOCK', 512, A.hospital[1] + 38, 52, 960);
    box(A.college, '#23262b');
    words('SRI MANAKULA VINAYAGAR MEDICAL COLLEGE', 512, A.college[1] + 38, 42, 980, latin, '#f0dfae');

    // ---- RUSI: a sky-blue board, its name in maroon edged with white over a swash, ice cream on one side and milk on the other
    const [rx, ry, rw, rh] = A.rusi;
    const ice = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
    ice.addColorStop(0, '#1a7fc0');
    ice.addColorStop(0.5, '#2fb3cf');
    ice.addColorStop(1, '#1f74b4');
    ctx.fillStyle = ice;
    ctx.fillRect(rx, ry, rw, rh);
    const blob = (x: number, y: number, w: number, h: number, colour: string) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(rx + x, ry + y, w, h, 0, 0, Math.PI * 2); ctx.fill(); };
    for (const [x, y, w, h] of [[104, 30, 40, 13], [196, 40, 24, 11], [486, 34, 34, 12]]) blob(x, y, w, h, 'rgba(255, 255, 255, 0.35)');
    // the cow, two scoops in a glass, a cone
    blob(44, 104, 27, 44, '#f4f2ea');
    blob(32, 84, 10, 14, '#3a3533');
    blob(54, 126, 11, 13, '#3a3533');
    for (const [x, y, r, c] of [[92, 116, 24, '#f08fb4'], [146, 92, 26, '#f4a9c4'], [146, 66, 17, '#fbd3e0']] as const) blob(x, y, r, r, c);
    ctx.fillStyle = '#d9954a';
    ctx.beginPath();
    ctx.moveTo(rx + 122, ry + 108);
    ctx.lineTo(rx + 170, ry + 108);
    ctx.lineTo(rx + 146, ry + 164);
    ctx.closePath();
    ctx.fill();
    // a carton, a green-capped bottle, a white packet
    for (const [x, y, w, h, c] of [[466, 84, 54, 72, '#f6f3ea'], [472, 104, 42, 16, '#8fb5cf'], [530, 62, 30, 96, '#e9f3ea'], [534, 44, 22, 22, '#2f9a55'], [530, 98, 30, 30, '#c8472f'], [570, 58, 46, 100, '#f8f7f2'], [578, 82, 30, 22, '#d9a45c']] as const) box([rx + x, ry + y, w, h], c);
    const outlined = (t: string, x: number, y: number, size: number, max: number, face: string, edge: string, w: number, colour: string) => {
      ctx.font = `900 ${size}px ${face}`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = w;
      ctx.strokeStyle = edge;
      ctx.strokeText(t, x, y, max);
      ctx.fillStyle = colour;
      ctx.fillText(t, x, y, max);
    };
    const swash = (w: number, colour: string) => { ctx.strokeStyle = colour; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(rx + 226, ry + 122); ctx.quadraticCurveTo(rx + 300, ry + 152, rx + 400, ry + 138); ctx.stroke(); };
    swash(30, '#ffffff');
    outlined('RUSi', rx + 318, ry + 72, 122, 262, latin, '#ffffff', 22, '#6d2430');
    swash(15, '#6d2430');
    // the steel letters on the roof: pale faces with their dark sides showing, which is also what holds them against a bright sky
    const [lx, ly] = [A.rusiRoof[0] + 316, A.rusiRoof[1] + 46];
    // both of its names (the user, December 26): ருசி பாலகம் first and larger, ஐஸ் பார்லர் after it
    for (const [t, x, size, max] of [['ருசி பாலகம்', lx - 142, 60, 318], ['ஐஸ் பார்லர்', lx + 168, 52, 262]] as const) {
      outlined(t, x - 3, ly + 3, size, max, tamil, '#3d4247', 8, '#3d4247');
      outlined(t, x + 1, ly, size, max, tamil, '#f4f3ee', 2, '#f4f3ee');
    }

    // ---- Melting Mouth, Nandhini Canteen (the user's own spelling)
    const [mx, my] = A.melting;
    box(A.melting, '#6f2433');
    words('Melting Mouth', mx + 130, my + 34, 36, 244, latin, '#ffe3b8', 800);
    words('CAFE', mx + 130, my + 68, 20, 120, latin, '#f2b98a');
    const [nx, ny] = A.nandhini;
    box(A.nandhini, '#1f7a45');
    words('NANDHINI CANTEEN', nx + 186, ny + 42, 42, 352, latin, '#ffe9a0', 800);
    const [cx, cy] = A.medical;
    box(A.medical, '#dc5430');
    words('MEDICAL COLLEGE', cx + 93, cy + 20, 24, 176);
    words('BLOCK', cx + 93, cy + 46, 24, 176);
    words('மருத்துவக் கல்லூரி', cx + 93, cy + 74, 18, 176, tamil, '#ffffff', 600);

    // ---- The tall boards: the way in blue and white, the hospital's red and white one, and the goodbye
    const lines = (x: number, y: number, n: number, gap: number, colour: string, w = 84) => { ctx.fillStyle = colour; for (let i = 0; i < n; i++) ctx.fillRect(x, y + i * gap, w - ((i * 29) % 34), 5); };
    const [ax, ay, aw, ah] = A.wayTo;
    box(A.wayTo, '#eef2f7');
    ctx.fillStyle = '#2f62ab';
    ctx.fillRect(ax, ay, aw, 96);
    words('WAY TO', ax + 64, ay + 36, 30, 112);
    words('வழி', ax + 64, ay + 72, 26, 100, tamil);
    ['Hospital', 'Emergency', 'Pharmacy', 'College', 'MVIT', 'Canteen', 'Hostels'].forEach((t, i) => {
      words(t, ax + 72, ay + 130 + i * 42, 20, 92, latin, '#27476f', 700);
      ctx.beginPath();
      ctx.moveTo(ax + 8, ay + 124 + i * 42);
      ctx.lineTo(ax + 20, ay + 130 + i * 42);
      ctx.lineTo(ax + 8, ay + 136 + i * 42);
      ctx.closePath();
      ctx.fill();
    });
    const [ox, oy, ow, oh] = A.pylon;
    box(A.pylon, '#d9502f');
    ctx.fillStyle = '#f4f2ee';
    ctx.fillRect(ox, oy + 142, ow, 170);
    words('SMVMCH', ox + 64, oy + 36, 26, 112);
    lines(ox + 20, oy + 66, 4, 16, '#f6cabd');
    lines(ox + 20, oy + 162, 8, 18, '#8a9097');
    words('24 x 7', ox + 64, oy + oh - 76, 32, 108);
    words('EMERGENCY', ox + 64, oy + oh - 40, 19, 112);
    const [hx, hy] = A.thanks;
    const blue = ctx.createLinearGradient(hx, hy, hx, hy + ah);
    blue.addColorStop(0, '#5d86cf');
    blue.addColorStop(1, '#2d57a4');
    ctx.fillStyle = blue;
    ctx.fillRect(hx, hy, 128, ah);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    for (const s of [-1, 1]) {
      // two hands held together
      ctx.beginPath();
      ctx.moveTo(hx + 64, hy + 92);
      ctx.bezierCurveTo(hx + 64 + s * 10, hy + 112, hx + 64 + s * 26, hy + 142, hx + 64 + s * 26, hy + 172);
      ctx.lineTo(hx + 64 + s * 40, hy + 194);
      ctx.moveTo(hx + 64, hy + 92);
      ctx.lineTo(hx + 64, hy + 178);
      ctx.lineTo(hx + 64 + s * 22, hy + 206);
      ctx.stroke();
    }
    words('THANK YOU', hx + 64, hy + 252, 26, 112);
    words('நன்றி', hx + 64, hy + 292, 36, 112, tamil);
    words('VISIT AGAIN', hx + 64, hy + 336, 18, 104, latin, '#dbe6fa');
  };
  return proceduralTexture('south-signs', SOUTH_SHEET * k, SOUTH_SHEET * k, draw);
}

/**
 * Everything printed in the main block's lobby, and its glass, on one sheet (mainBlock/lobbyAtlas.ts). `hi` is for a computer's screen on Full:
 * 21 MB. Smooth's, and any phone's or tablet's, is a quarter of that: the directory board is still taller on it than such a screen is
 */
export function getLobbyTexture(hi: boolean): THREE.CanvasTexture {
  const size = hi ? LOBBY_SHEET : LOBBY_SHEET / 2;
  const t = proceduralTexture(hi ? 'lobby-hi' : 'lobby-lo', size, size, (ctx) => {
    ctx.scale(size / LOBBY_SHEET, size / LOBBY_SHEET);
    paintLobby(ctx);
  });
  t.anisotropy = detectTouchDevice() ? 4 : 8; // the wing signs are read on the slant
  return t;
}

/**
 * MVIT Ground League, one atlas for every printed thing in the arena (core/league): the barricade boards (two rows of two), three fest
 * banners and a net tile with a clear background (drawn alpha-tested), and the two team signs. UV rectangles: `LEAGUE_ATLAS`
 */
export const LEAGUE_ATLAS = {
  boardLeague: [0, 0.8125, 0.5, 1],
  boardCup: [0.5, 0.8125, 1, 1],
  boardFair: [0, 0.625, 0.5, 0.8125],
  boardDay: [0.5, 0.625, 1, 0.8125],
  banners: [[0, 0.125, 0.25, 0.625], [0.25, 0.125, 0.5, 0.625], [0.5, 0.125, 0.75, 0.625]],
  net: [0.75, 0.125, 1, 0.625],
  teamBlue: [0, 0, 0.5, 0.125],
  teamOrange: [0.5, 0, 1, 0.125],
} as const satisfies Record<string, readonly number[] | ReadonlyArray<readonly number[]>>;

export function getLeagueTexture(): THREE.CanvasTexture {
  const draw: DrawFn = (ctx) => {
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const text = (value: string, x: number, y: number, font: string, colour: string, width: number) => {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${font} ${face}`;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };
    // Barricade boards: a colour band, a chalk-white rule and the lettering
    const board = (x: number, y: number, bg: string, rule: string, title: string, ink: string) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, 512, 96);
      ctx.fillStyle = rule;
      ctx.fillRect(x, y + 8, 512, 5);
      ctx.fillRect(x, y + 83, 512, 5);
      text(title, x + 256, y + 49, '800 44px', ink, 470);
    };
    board(0, 0, '#1f5fbf', '#f4f1e6', 'MVIT GROUND LEAGUE', '#ffffff');
    board(512, 0, '#ee7418', '#fff3e2', 'GROUND-U GETHU CUP', '#ffffff');
    board(0, 96, '#f3eedf', '#a3173a', 'PLAY FAIR · STAY DRY', '#a3173a');
    board(512, 96, '#ffd23c', '#1b1d1f', 'SPORTS DAY 2026', '#1b1d1f');
    // Fest banners: bright diagonals, colour splashes and a word, like the hand-painted ones on the culturals stage
    const banner = (x: number, colours: string[], word: string, splash: string[]) => {
      const y = 192;
      ctx.fillStyle = colours[0];
      ctx.fillRect(x, y, 256, 256);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = colours[1 + (i % (colours.length - 1))];
        ctx.beginPath();
        ctx.moveTo(x + i * 56 - 60, y + 256);
        ctx.lineTo(x + i * 56 - 30, y + 256);
        ctx.lineTo(x + i * 56 + 120, y);
        ctx.lineTo(x + i * 56 + 90, y);
        ctx.closePath();
        ctx.fill();
      }
      splash.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x + 50 + i * 78, y + 70 + (i % 2) * 110, 30 + (i % 3) * 9, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 5; k++) {
          ctx.beginPath();
          ctx.arc(x + 50 + i * 78 + Math.cos(k * 1.3 + i) * 48, y + 70 + (i % 2) * 110 + Math.sin(k * 1.3 + i) * 44, 6 + (k % 2) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      });
      ctx.fillStyle = 'rgba(20, 22, 26, 0.72)';
      ctx.fillRect(x + 14, y + 186, 228, 52);
      text(word, x + 128, y + 213, '800 34px', '#ffffff', 210);
      // the frame's hem
      ctx.fillStyle = '#f4f1e6';
      ctx.fillRect(x, y, 256, 6);
      ctx.fillRect(x, y + 250, 256, 6);
    };
    banner(0, ['#7a2fbf', '#e8418d', '#ffb02e'], 'FEST 2026', ['#41d6f0', '#ffe14a', '#ff5fa8']);
    banner(256, ['#0e8f7e', '#ffd23c', '#2f6fd0'], 'SPORTS DAY', ['#ff7a2a', '#ffffff', '#ff4f8b']);
    banner(512, ['#e2512b', '#ffd23c', '#7a2fbf'], 'GROUND LEAGUE', ['#41d6f0', '#a6ff4a', '#ffffff']);
    // Net tile: clear between the cords, so the material's alpha test cuts the holes
    ctx.clearRect(768, 192, 256, 256);
    ctx.fillStyle = '#e9efe6';
    for (let i = 0; i <= 24; i++) {
      const p = Math.round((i * 256) / 24);
      ctx.fillRect(768 + Math.min(p, 253), 192, 3, 256);
      ctx.fillRect(768, 192 + Math.min(p, 253), 256, 3);
    }
    // Team signs on the tents
    const sign = (x: number, bg: string, word: string) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, 448, 512, 64);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 10, 456, 6, 48);
      ctx.fillRect(x + 496, 456, 6, 48);
      text(word, x + 256, 481, '800 40px', '#ffffff', 460);
    };
    sign(0, '#1f5fbf', 'TEAM BLUE');
    sign(512, '#ee7418', 'TEAM ORANGE');
  };
  const t = proceduralTexture('league-atlas', 1024, 512, draw);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * The Main Block classroom's prints and lit faces in one atlas (core/classroom): the polished cement floor with the windows' daylight on it,
 * the grey-green chalkboard, the soft daylight and sky beyond the grilles, the curtains' folds against the light, the Digital Board's
 * screen, the poster, the notice board, the whiteboard, a tube light, the timetable and the door's glass. Rects are [u0, v0, u1, v1]; the
 * canvas is laid out on a 1024 grid and drawn at half size for Fast
 */
export const CLASS_ATLAS = {
  chalk: [0, 0.75, 0.75, 1],
  tube: [0.75, 0.9375, 1, 1],
  doorGlass: [0.75, 0.75, 0.875, 0.9375],
  sky: [0.875, 0.75, 1, 0.9375],
  outside: [0, 0.46875, 0.5, 0.75],
  screen: [0.5, 0.46875, 1, 0.75],
  floor: [0, 0.21875, 0.25, 0.46875],
  poster: [0.25, 0.234375, 0.4375, 0.46875],
  notice: [0.4375, 0.28125, 0.625, 0.46875],
  white: [0.625, 0.28125, 0.8125, 0.46875],
  timetable: [0.8125, 0.28125, 1, 0.46875],
  curtain: [0, 0, 0.25, 0.21875],
  /** the floor under the player's bench (OWN_FLOOR) without its shadow, and with the shadow of the bench fallen on its back */
  benchBare: [0.2578125, 0.0078125, 0.3203125, 0.0546875],
  benchFallen: [0.328125, 0.0078125, 0.390625, 0.0546875],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** What the Digital Board's screen shows: the pills with one lit (today's concept, then a department each), and that pill's concept */
export interface ClassScreen {
  depts: readonly string[];
  dept: string;
  subject: string;
  title: string;
  gist: string;
  /** a formula or a line of code (today's only), and the exam tip or a department's example, with its label */
  code?: string;
  tip?: { label: string; text: string };
  /** the word on the dot by the header while it has not been read on this device */
  fresh?: string;
}
let classScreen: ClassScreen | null = null;
const SCREEN_DEPTS = ['TODAY', 'CSE', 'IT', 'AI&DS', 'ECE', 'EEE', 'MECH'];
/** The sizes tried for the words on the screen, largest first */
const CLASS_SCREEN_SIZES = [1.6, 1.5, 1.4, 1.3, 1.2, 1.12, 1.05, 0.98, 0.92, 0.86, 0.8] as const;

/**
 * The Digital Board's screen in MVIT's slate, crimson and gold: the header, the pills, then the whole concept, sized to fill the screen
 * (the card over it in the board view says the same in type of its own). Before the concepts load: the pills and grey lines where the words go
 */
function paintClassScreen(ctx: CanvasRenderingContext2D, scale: number): void {
  const [u0, v0, u1, v1] = CLASS_ATLAS.screen;
  const b = { x: u0 * 1024, y: (1 - v1) * 1024, w: (u1 - u0) * 1024, h: (v1 - v0) * 1024 };
  const face = '"Segoe UI", Roboto, Arial, sans-serif';
  const text = (value: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'left', width?: number) => {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.fillText(value, x, y, width);
  };
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  const bg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  bg.addColorStop(0, '#14191d');
  bg.addColorStop(1, '#242d33');
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#a3173a';
  ctx.fillRect(b.x, b.y, b.w, 46);
  ctx.fillStyle = '#e9b949';
  ctx.fillRect(b.x, b.y + 46, b.w, 4);
  text('CONCEPT OF THE DAY', b.x + 24, b.y + 24, `800 24px ${face}`, '#ffffff');
  text('MVIT', b.x + b.w - 20, b.y + 24, `800 20px ${face}`, '#f0c51c', 'right');
  const s = classScreen;
  if (s?.fresh) {
    ctx.fillStyle = '#f0c51c';
    ctx.fillRect(b.x + 300, b.y + 11, 66, 26);
    ctx.fillStyle = '#a3173a';
    ctx.beginPath();
    ctx.arc(b.x + 313, b.y + 24, 5, 0, Math.PI * 2);
    ctx.fill();
    text(s.fresh, b.x + 323, b.y + 25, `800 16px ${face}`, '#14191d', 'left', 40);
  }
  const depts = s?.depts ?? SCREEN_DEPTS;
  const lit = s ? depts.indexOf(s.dept) : 0;
  const pitch = (b.w - 42) / depts.length;
  depts.forEach((d, i) => {
    ctx.fillStyle = i === lit ? '#f0c51c' : 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(b.x + 24 + i * pitch, b.y + 66, pitch - 6, 30);
    text(d, b.x + 24 + (i + 0.5) * pitch - 3, b.y + 82, `700 15px ${face}`, i === lit ? '#14191d' : '#eef1f0', 'center', pitch - 11);
  });
  if (!s) {
    ctx.fillStyle = 'rgba(238, 241, 240, 0.9)';
    ctx.fillRect(b.x + 24, b.y + 126, 300, 18);
    ctx.fillStyle = 'rgba(238, 241, 240, 0.32)';
    for (let i = 0; i < 4; i++) ctx.fillRect(b.x + 24, b.y + 164 + i * 22, 440 - (i % 2) * 90, 10);
  } else {
    // the words as large as the screen has room for: from the largest size down until all of it fits, what is left over shared out between
    const wide = b.w - 48;
    const room = { y: b.y + 107, h: b.h - 107 - 13 };
    const width = (value: string, font: string) => {
      ctx.font = font;
      return (ctx.measureText(value) as TextMetrics | undefined)?.width ?? value.length * 8;
    };
    const layOut = (k: number) => {
      const px = (n: number) => Math.round(n * k);
      const wrapped = (value: string, font: string, w: number, most: number) => {
        ctx.font = font;
        return wrapLines(ctx, value, w, most);
      };
      const titleFont = `800 ${px(27)}px ${face}`;
      const bodyFont = `${px(17)}px ${face}`;
      const labelFont = `800 ${px(12)}px ${face}`;
      const tipFont = `${px(15)}px ${face}`;
      const title = wrapped(s.title, titleFont, wide, 2);
      const gist = wrapped(s.gist, bodyFont, wide, 5);
      const label = s.tip?.text ? s.tip.label.toUpperCase() : '';
      const indent = label ? width(label, labelFont) + 10 : 0;
      // the tip runs on after its label: a stand-in as wide as the label leads its first line
      const tip = s.tip?.text ? wrapped(s.tip.text, tipFont, wide - 14 - indent, 1) : [];
      const more = s.tip?.text && tip[0] !== s.tip.text ? wrapped(s.tip.text, tipFont, wide - 14, 3) : null;
      const codePx = s.code ? Math.min(px(17), Math.floor((px(17) * (wide - 20)) / Math.max(1, width(s.code, `700 ${px(17)}px Consolas, "Roboto Mono", monospace`)))) : 0;
      const blocks = [
        { h: px(15), draw: (y: number) => text(s.subject.toUpperCase(), b.x + 24, y + px(8), `800 ${px(14)}px ${face}`, '#e9b949', 'left', wide) },
        { h: title.length * px(29), draw: (y: number) => title.forEach((l, i) => text(l, b.x + 24, y + (i + 0.5) * px(29), titleFont, '#ffffff', 'left', wide)) },
        { h: gist.length * px(22), draw: (y: number) => gist.forEach((l, i) => text(l, b.x + 24, y + (i + 0.5) * px(22), bodyFont, 'rgba(238, 241, 240, 0.9)', 'left', wide)) },
        // today's: the line to remember in gold type on its own dark strip, then the tip behind a gold rule
        ...(s.code
          ? [{ h: px(27), draw: (y: number) => {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
              ctx.fillRect(b.x + 24, y, wide, px(27));
              text(s.code!, b.x + 34, y + px(14), `700 ${codePx}px Consolas, "Roboto Mono", monospace`, '#ffd75a', 'left', wide - 20);
            } }]
          : []),
        ...(label
          ? [{ h: more ? px(16) + more.length * px(19) : px(20), draw: (y: number) => {
              ctx.fillStyle = '#e9b949';
              ctx.fillRect(b.x + 24, y, 3, more ? px(16) + more.length * px(19) : px(20));
              text(label, b.x + 38, y + (more ? px(7) : px(10)), labelFont, '#e9b949');
              if (more) more.forEach((l, i) => text(l, b.x + 38, y + px(16) + (i + 0.5) * px(19), tipFont, '#ffffff', 'left', wide - 14));
              else text(tip[0], b.x + 38 + indent, y + px(10), tipFont, '#ffffff', 'left', wide - 14 - indent);
            } }]
          : []),
      ];
      const cut = [title, gist, more ?? []].some((ls) => ls.some((l) => l.endsWith('…')));
      return { blocks, cut, sum: blocks.reduce((n, x) => n + x.h, 0), gap: px(6) };
    };
    let page = layOut(CLASS_SCREEN_SIZES[0]);
    for (const k of CLASS_SCREEN_SIZES) {
      page = layOut(k);
      if (!page.cut && page.sum + page.gap * (page.blocks.length - 1) <= room.h) break;
    }
    const between = Math.min(18, Math.max(3, (room.h - page.sum) / Math.max(1, page.blocks.length - 1)));
    let y = room.y + Math.max(0, (room.h - page.sum - between * (page.blocks.length - 1)) / 2);
    for (const block of page.blocks) {
      block.draw(y);
      y += block.h + between;
    }
  }
  ctx.fillStyle = '#c22349';
  ctx.fillRect(b.x, b.y + b.h - 5, b.w, 5);
  ctx.restore();
}

/** Show a department's concept on the Digital Board (the pills in the board view): repaints the screen in every classroom atlas made */
export function setClassScreen(screen: ClassScreen | null): void {
  classScreen = screen;
  for (const [key, size] of [['classroom-atlas-hi', 1024], ['classroom-atlas-lo', 512]] as const) {
    const made = textureRegistry.get(key);
    const ctx = made?.canvas.getContext('2d', { willReadFrequently: true });
    if (!made || !ctx) continue;
    paintClassScreen(ctx, size / 1024);
    made.texture.needsUpdate = true;
  }
}

export function getClassroomTexture(hi: boolean): THREE.CanvasTexture {
  const size = hi ? 1024 : 512;
  const draw: DrawFn = (ctx) => {
    ctx.scale(size / 1024, size / 1024);
    const face = '"Segoe UI", Roboto, Arial, sans-serif';
    const chalkFace = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
    // a fixed little sequence, so the smudges and the felt never move between a draw and a redraw
    let seed = 2026;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const box = ([u0, v0, u1, v1]: readonly number[]) => ({ x: u0 * 1024, y: (1 - v1) * 1024, w: (u1 - u0) * 1024, h: (v1 - v0) * 1024 });
    const text = (value: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'left', width?: number) => {
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.font = font;
      ctx.fillStyle = colour;
      ctx.fillText(value, x, y, width);
    };
    /** a soft round glow: `colour` as "r, g, b", fading out from alpha `a` */
    const blob = (x: number, y: number, r: number, colour: string, a: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${colour}, ${a})`);
      g.addColorStop(1, `rgba(${colour}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    // The chalkboard: muted slate-green, wiped many times; today's lesson faint in chalk
    {
      const b = box(CLASS_ATLAS.chalk);
      ctx.fillStyle = '#5e7369';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 80; i++) {
        ctx.fillStyle = `rgba(232, 240, 234, ${0.012 + rand() * 0.03})`;
        ctx.beginPath();
        ctx.ellipse(b.x + rand() * b.w, b.y + rand() * b.h, 30 + rand() * 110, 8 + rand() * 26, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      const chalk = 'rgba(240, 244, 238, 0.62)';
      text('Unit 3 · Stacks & Queues', b.x + 56, b.y + 54, `600 34px ${chalkFace}`, chalk);
      ctx.strokeStyle = chalk;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(b.x + 56, b.y + 80);
      ctx.lineTo(b.x + 430, b.y + 77);
      ctx.stroke();
      text('push(x)  →  top + 1', b.x + 66, b.y + 124, `26px ${chalkFace}`, chalk);
      text('pop( )   →  top − 1', b.x + 66, b.y + 164, `26px ${chalkFace}`, chalk);
      text('LIFO', b.x + 66, b.y + 210, `26px ${chalkFace}`, 'rgba(250, 232, 170, 0.6)');
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) ctx.strokeRect(b.x + 560, b.y + 200 - i * 40, 110, 36);
      text('19/12', b.x + 735, b.y + 34, `22px ${chalkFace}`, chalk, 'right');
    }

    // Daylight beyond the grilles: bright warm white, a faint canopy low down and to the sides, nothing cartoon about it
    {
      const b = box(CLASS_ATLAS.outside);
      const sky = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      sky.addColorStop(0, '#f3f6f4');
      sky.addColorStop(0.5, '#fbf9f2');
      sky.addColorStop(1, '#f1eee4');
      ctx.fillStyle = sky;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      for (let i = 0; i < 34; i++) {
        const x = b.x + rand() * b.w;
        const y = b.y + b.h * (0.45 + rand() * 0.6);
        blob(x, y, 40 + rand() * 70, rand() > 0.5 ? '150, 168, 140' : '172, 186, 160', 0.16 + rand() * 0.12);
      }
      blob(b.x + b.w * 0.5, b.y + b.h * 0.35, b.w * 0.45, '255, 252, 240', 0.6); // the glare
      ctx.restore();
    }
    // The sky through the ventilators
    {
      const b = box(CLASS_ATLAS.sky);
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#eef3f4');
      g.addColorStop(1, '#fbfaf4');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }
    // The curtains: faded denim-navy cotton, lit from behind, the folds as soft dark and bright bands
    {
      const b = box(CLASS_ATLAS.curtain);
      ctx.fillStyle = '#3e4f74';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let x = 0; x < b.w; x += 2) {
        const t = x / b.w;
        const k = Math.sin(t * Math.PI * 14) * 0.5 + Math.sin(t * Math.PI * 31 + 1.3) * 0.25;
        ctx.fillStyle = k > 0 ? `rgba(150, 168, 200, ${k * 0.3})` : `rgba(16, 24, 44, ${-k * 0.5})`;
        ctx.fillRect(b.x + x, b.y, 2, b.h);
      }
      const hem = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      hem.addColorStop(0, 'rgba(20, 30, 60, 0.35)');
      hem.addColorStop(0.12, 'rgba(20, 30, 60, 0)');
      hem.addColorStop(0.9, 'rgba(20, 30, 60, 0)');
      hem.addColorStop(1, 'rgba(20, 30, 60, 0.3)');
      ctx.fillStyle = hem;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // The floor: polished slate-grey cement, darker and cooler on the door side, the windows' daylight lying across it towards the back,
    // and the room's contact shadows: a pool under every desk and bench (deepest under the desk's tray), along the walls and at the podium's
    // step. The canvas's top is the front wall, its right the window wall
    {
      const b = box(CLASS_ATLAS.floor);
      const zy = (z: number) => b.y + (z / ROOM.d) * b.h;
      const xx = (x: number) => b.x + ((x + ROOM.w / 2) / ROOM.w) * b.w;
      const g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
      g.addColorStop(0, '#53585d');
      g.addColorStop(0.55, '#62676c');
      g.addColorStop(1, '#757b80');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      // the sun's patches, one per window, slanting in from the right wall, barred faintly by the grille
      for (const [z0, z1] of [[0.75, 4.45], [5.05, 9.35]]) {
        const patch = ctx.createLinearGradient(xx(4), 0, xx(0.4), 0);
        patch.addColorStop(0, 'rgba(236, 232, 222, 0.42)');
        patch.addColorStop(1, 'rgba(236, 232, 222, 0)');
        ctx.fillStyle = patch;
        ctx.beginPath();
        ctx.moveTo(xx(4), zy(z0 + 0.1));
        ctx.lineTo(xx(4), zy(z1 - 0.1));
        ctx.lineTo(xx(0.6), zy(z1 - 0.6));
        ctx.lineTo(xx(0.6), zy(z0 + 0.5));
        ctx.closePath();
        ctx.fill();
      }
      // the polish's sheen and the cement's mottling
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = rand() > 0.5 ? `rgba(255, 255, 255, ${rand() * 0.045})` : `rgba(30, 32, 34, ${rand() * 0.06})`;
        ctx.fillRect(b.x + rand() * b.w, b.y + rand() * b.h, 2 + rand() * 6, 2 + rand() * 6);
      }
      // a soft-edged dark rectangle, x0..x1 by z0..z1 in metres, feathered `soft` metres out (stacked, no canvas filter: old Safari)
      const pool = (x0: number, x1: number, z0: number, z1: number, alpha: number, soft: number) => {
        const steps = 5;
        for (let i = 0; i < steps; i++) {
          const e = soft * (1 - i / steps);
          ctx.fillStyle = `rgba(14, 14, 18, ${alpha / steps})`;
          ctx.fillRect(xx(x0 - e), zy(z0 - e), xx(x1 + e) - xx(x0 - e), zy(z1 + e) - zy(z0 - e));
        }
      };
      // the daylight comes from the right: every shadow leans a little to the door side
      const lean = -0.07;
      const hw = BENCH.width / 2;
      // the player's own bench (it tumbles in Last Bench Dodge) gets its shadow last, after its patch of bare floor is copied out
      const own = (cx: number, r: number) => cx === BENCH.columns[1] && r === BACK_ROW;
      const seatPool = (cx: number, sz: number) => pool(cx - hw + lean, cx + hw + lean, sz - BENCH.seat.d / 2, sz + BENCH.seat.d / 2, 0.55, 0.07);
      for (const cx of BENCH.columns)
        for (let r = 0; r < BENCH.rows; r++) {
          const dz = BENCH.z0 + r * BENCH.pitch;
          const sz = dz + BENCH.seat.back;
          pool(cx - hw + lean, cx + hw + lean, dz - BENCH.desk.d / 2, dz + BENCH.desk.d / 2, 0.78, 0.09);
          pool(cx - hw + lean, cx + hw + lean, dz - BENCH.desk.d / 2, sz + BENCH.seat.d / 2, 0.22, 0.16); // the pair's wider dusk (kept: the desk's too)
          if (!own(cx, r)) seatPool(cx, sz);
        }
      // the walls' and the podium's contact: a dark edge at `wall` fading out by `into`, across x (the side walls) or along z
      const edge = (axis: 'x' | 'z', wall: number, into: number, alpha: number) => {
        const [a0, a1] = axis === 'x' ? [xx(wall), xx(into)] : [zy(wall), zy(into)];
        const e = axis === 'x' ? ctx.createLinearGradient(a0, 0, a1, 0) : ctx.createLinearGradient(0, a0, 0, a1);
        e.addColorStop(0, `rgba(14, 14, 18, ${alpha})`);
        e.addColorStop(1, 'rgba(14, 14, 18, 0)');
        ctx.fillStyle = e;
        const lo = Math.min(a0, a1);
        if (axis === 'x') ctx.fillRect(lo, b.y, Math.abs(a1 - a0), b.h);
        else ctx.fillRect(b.x, lo, b.w, Math.abs(a1 - a0));
      };
      const W = ROOM.w / 2;
      edge('x', -W, -W + 0.35, 0.5); // the door wall's skirting
      edge('x', W, W - 0.25, 0.35); // under the windows
      edge('z', ROOM.d, ROOM.d - 0.4, 0.45); // the back wall
      edge('z', PODIUM.z1, PODIUM.z1 + 0.22, 0.5); // the podium's step
      ctx.restore();
      // the patch under the player's bench, copied out bare twice (the canvas's own pixels: unscaled), then its shadows: upright on the
      // floor, fallen on its back in the second copy
      const k = size / 1024;
      const { x0, x1, z0, z1 } = OWN_FLOOR;
      const src = [xx(x0) * k, zy(z0) * k, (xx(x1) - xx(x0)) * k, (zy(z1) - zy(z0)) * k] as const;
      const bare = box(CLASS_ATLAS.benchBare);
      const fallen = box(CLASS_ATLAS.benchFallen);
      // each copy runs 3 px past its rect, so the filtering at its edges samples floor, never the atlas's next picture
      const P = 3;
      for (const d of [bare, fallen]) {
        const [sx, sy] = [src[2] / d.w, src[3] / d.h];
        ctx.drawImage(ctx.canvas, src[0] - P * sx, src[1] - P * sy, src[2] + 2 * P * sx, src[3] + 2 * P * sy, d.x - P, d.y - P, d.w + 2 * P, d.h + 2 * P);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      seatPool(BENCH.columns[1], BENCH.z0 + BACK_ROW * BENCH.pitch + BENCH.seat.back);
      ctx.restore();
      // the fallen bench: its back and backrest flat on the floor behind the seat, the seat's edge standing
      ctx.save();
      ctx.beginPath();
      ctx.rect(fallen.x, fallen.y, fallen.w, fallen.h);
      ctx.clip();
      const fx = (x: number) => fallen.x + ((x - x0) / (x1 - x0)) * fallen.w;
      const fz = (z: number) => fallen.y + ((z - z0) / (z1 - z0)) * fallen.h;
      const f = OWN_FALLEN;
      // light and soft, in many thin steps: a contact shadow, gone well inside the patch's edges
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const e = FALLEN_SOFT.edge * (1 - i / steps);
        ctx.fillStyle = `rgba(14, 14, 18, ${0.42 / steps})`;
        ctx.fillRect(fx(f.x0 - e + FALLEN_SOFT.lean), fz(f.z0 - e), fx(f.x1 + e) - fx(f.x0 - e), fz(f.z1 + e) - fz(f.z0 - e));
      }
      ctx.restore();
    }

    // The Digital Board's screen: Concept of the Day (painted on its own, so the board's pills can repaint it)
    paintClassScreen(ctx, size / 1024);

    // The poster: a stylised portrait (no photograph) and the quote, as on the classroom's wall
    {
      const b = box(CLASS_ATLAS.poster);
      ctx.fillStyle = '#13244a';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#1d3566';
      ctx.fillRect(b.x + 12, b.y + 12, b.w - 24, 128);
      const cx = b.x + b.w / 2;
      ctx.fillStyle = '#2a2f3a'; // suit
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 142, 58, 38, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f1f1ee'; // collar
      ctx.beginPath();
      ctx.moveTo(cx - 13, b.y + 106);
      ctx.lineTo(cx + 13, b.y + 106);
      ctx.lineTo(cx, b.y + 128);
      ctx.fill();
      ctx.fillStyle = '#c99a7c'; // face
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 78, 25, 31, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e4e4e0'; // white hair
      ctx.beginPath();
      ctx.ellipse(cx, b.y + 56, 26, 13, 0, Math.PI, 0);
      ctx.fill();
      text('RATAN TATA', cx, b.y + 158, `800 15px ${face}`, '#ffd75a', 'center');
      const lines = ['"If you want to walk fast,', 'walk alone. But if you', 'want to walk far,', 'walk together."'];
      lines.forEach((l, i) => text(l, cx, b.y + 184 + i * 15, `italic 600 12.5px ${face}`, '#ffffff', 'center', b.w - 20));
    }

    // The notice board: navy felt, three papers pinned up
    {
      const b = box(CLASS_ATLAS.notice);
      ctx.fillStyle = '#1e2c62';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = `rgba(255, 255, 255, ${rand() * 0.05})`;
        ctx.fillRect(b.x + rand() * b.w, b.y + rand() * b.h, 2, 2);
      }
      const papers: Array<[number, number, number, number, number, string]> = [[18, 20, 72, 92, -0.05, '#ff6b5b'], [100, 30, 70, 80, 0.04, '#ffd75a'], [44, 122, 100, 56, 0.02, '#6bd18b']];
      for (const [x, y, w, h, a, pin] of papers) {
        ctx.save();
        ctx.translate(b.x + x + w / 2, b.y + y + h / 2);
        ctx.rotate(a);
        ctx.fillStyle = '#f7f5ee';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.fillStyle = 'rgba(40, 40, 40, 0.45)';
        for (let k = 0; k < Math.floor(h / 14) - 1; k++) ctx.fillRect(-w / 2 + 8, -h / 2 + 16 + k * 12, w - 16 - (k % 3) * 10, 3);
        ctx.fillStyle = pin;
        ctx.beginPath();
        ctx.arc(0, -h / 2 + 7, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // The whiteboard: wiped, a ghost of last week's marker
    {
      const b = box(CLASS_ATLAS.white);
      ctx.fillStyle = '#f3f4f1';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = `rgba(120, 130, 150, ${0.03 + rand() * 0.05})`;
        ctx.beginPath();
        ctx.ellipse(b.x + rand() * b.w, b.y + rand() * b.h, 16 + rand() * 40, 5 + rand() * 8, rand() - 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      text('Assignment 2', b.x + 18, b.y + 46, `20px ${chalkFace}`, 'rgba(40, 70, 160, 0.5)');
      text('due Friday', b.x + 18, b.y + 76, `18px ${chalkFace}`, 'rgba(40, 70, 160, 0.4)');
    }

    // A tube light, lit: white in the middle, soft at the edges
    {
      const b = box(CLASS_ATLAS.tube);
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#e9eef0');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, '#e9eef0');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    // The timetable on the back wall: a cream board with a grid under a crimson head
    {
      const b = box(CLASS_ATLAS.timetable);
      ctx.fillStyle = '#f1e6cf';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#a3173a';
      ctx.fillRect(b.x, b.y, b.w, 30);
      text('TIME TABLE', b.x + b.w / 2, b.y + 16, `800 17px ${face}`, '#ffffff', 'center');
      ctx.strokeStyle = 'rgba(60, 50, 40, 0.55)';
      ctx.lineWidth = 2;
      const cols = 6;
      const rows = 5;
      const gw = (b.w - 20) / cols;
      const gh = (b.h - 50) / rows;
      for (let i = 0; i <= cols; i++) {
        ctx.beginPath();
        ctx.moveTo(b.x + 10 + i * gw, b.y + 40);
        ctx.lineTo(b.x + 10 + i * gw, b.y + b.h - 10);
        ctx.stroke();
      }
      for (let j = 0; j <= rows; j++) {
        ctx.beginPath();
        ctx.moveTo(b.x + 10, b.y + 40 + j * gh);
        ctx.lineTo(b.x + b.w - 10, b.y + 40 + j * gh);
        ctx.stroke();
      }
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (rand() > 0.3) {
        ctx.fillStyle = 'rgba(60, 50, 40, 0.5)';
        ctx.fillRect(b.x + 16 + i * gw, b.y + 50 + j * gh, gw * 0.5 + rand() * gw * 0.25, 4);
      }
    }

    // The door's glass: the corridor outside, pale and soft
    {
      const b = box(CLASS_ATLAS.doorGlass);
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, '#e3e8e8');
      g.addColorStop(0.7, '#c8d0d1');
      g.addColorStop(1, '#a9b2b3');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(b.x + 24, b.y + 10, 14, b.h - 20);
    }
  };
  const t = proceduralTexture(hi ? 'classroom-atlas-hi' : 'classroom-atlas-lo', size, size, draw);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------------------------------------------------------- The auditorium's LED screen (core/auditorium)

/**
 * What the LED screen over the stage shows: the event's banner, and below it either the act on stage with the crowd's hype (0..100) or what
 * the campus votes for (real counts this device has heard of, never invented: an empty list shows only the banner)
 */
export interface HallScreen {
  banner: string;
  sub: string;
  /** an act on stage: its name, tint and the hype meter */
  act: { name: string; tint: string; hype: number } | null;
  votes: { title: string; rows: Array<{ label: string; votes: number }> } | null;
}
let hallScreen: HallScreen = { banner: 'MVIT CULTURALS', sub: '', act: null, votes: null };
const HALL_SCREEN_KEY = 'hall-screen';

function paintHallScreen(ctx: CanvasRenderingContext2D): void {
  const [W, H] = [512, 256];
  const s = hallScreen;
  const face = '"Segoe UI", Roboto, Arial, sans-serif';
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#16052a');
  g.addColorStop(0.55, '#3a0b3d');
  g.addColorStop(1, '#0b1f4a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // the LED wall's fine grid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let x = 0; x < W; x += 4) ctx.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  // a marigold rule under the banner
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd36a';
  ctx.font = `800 40px ${face}`;
  ctx.fillText(s.banner, W / 2, 46, W - 40);
  ctx.fillStyle = '#f29a16';
  ctx.fillRect(W / 2 - 120, 76, 240, 4);
  ctx.fillStyle = '#f3e9ff';
  ctx.font = `600 20px ${face}`;
  ctx.fillText(s.sub, W / 2, 100, W - 40);
  if (s.act) {
    ctx.fillStyle = s.act.tint;
    ctx.font = `800 34px ${face}`;
    ctx.fillText(s.act.name.toUpperCase(), W / 2, 146, W - 40);
    const [x0, y0, w, h] = [56, 182, W - 112, 30];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x0, y0, w, h);
    const k = Math.max(0, Math.min(1, s.act.hype / 100));
    const bar = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    bar.addColorStop(0, '#e5571c');
    bar.addColorStop(1, '#ffd36a');
    ctx.fillStyle = bar;
    ctx.fillRect(x0, y0, w * k, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18px ${face}`;
    ctx.fillText(`HYPE ${Math.round(s.act.hype)}`, W / 2, y0 + h / 2 + 1);
  } else if (s.votes && s.votes.rows.length) {
    ctx.fillStyle = '#c9b8ff';
    ctx.font = `700 17px ${face}`;
    ctx.fillText(s.votes.title, W / 2, 132, W - 40);
    s.votes.rows.slice(0, 3).forEach((r, i) => {
      const y = 164 + i * 30;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 20px ${face}`;
      ctx.fillText(`${i + 1}. ${r.label}`, 70, y, 300);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd36a';
      ctx.fillText(String(r.votes), W - 70, y);
    });
  }
}

/** The LED screen's picture: one 512×256 canvas, repainted by setHallScreen() */
export function getHallScreenTexture(): THREE.CanvasTexture {
  const t = proceduralTexture(HALL_SCREEN_KEY, 512, 256, paintHallScreen);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Repaint the LED screen (only when what it shows changed: a new act, a step of the hype meter, the votes) */
export function setHallScreen(next: HallScreen): void {
  hallScreen = next;
  const made = textureRegistry.get(HALL_SCREEN_KEY);
  const ctx = made?.canvas.getContext('2d', { willReadFrequently: true });
  if (!made || !ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 512, 256);
  paintHallScreen(ctx);
  made.texture.needsUpdate = true;
}
