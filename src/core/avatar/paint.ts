import type { AvatarStyle } from '../characters/avatarMesh';
import { BOTTOM_COLOURS, EYE_COLOURS, HAIR_COLOURS, SKIN_TONES, type AvatarLookSpec } from './spec';
import { ARM_T, FACE, HEAD_V, LEG_T, RECT, TORSO_SPAN, TORSO_TOP, beardAt, coatGap, cutOf, faceU, headV, tiedBack, tiedRise, torsoAt } from './body';
import { ATLAS, clamp, lerp, smooth, table, type Rect } from './sculpt';

/**
 * The avatar's texture: skin, face, clothes, shoes, hair and ID card painted on one canvas (1024 for the player, 512 for the others), so
 * nothing that is chosen costs a second texture or draw call. The eyes and the mouth are painted again in a few more moods beside the head;
 * the shader (skin.ts) shows one or the other, so a blink or a grin repaints nothing.
 */
export interface PaintRequest {
  look: AvatarLookSpec;
  style: AvatarStyle;
  shirt: string;
}
/** The other moods' cells, in the order the shader counts them (0 is the face as it is) */
export const EYES = { open: 0, half: 1, shut: 2, wide: 3, happy: 4 } as const;
export const MOUTH = { own: 0, grin: 1, startled: 2, effort: 3 } as const;
/** The eyes' band and the mouth's patch on the head strip, in atlas pixels: what the cells replace */
export const EYE_BAND: Rect = { x: 512 - RECT.eyes.w / 2, y: Math.round(headV(1.388) * RECT.head.h - RECT.eyes.h / 2), w: RECT.eyes.w, h: RECT.eyes.h };
export const MOUTH_PATCH: Rect = { x: 512 - RECT.mouth.w / 2, y: Math.round(headV(FACE.mouthY) * RECT.head.h - RECT.mouth.h / 2) + 2, w: RECT.mouth.w, h: RECT.mouth.h };
export const CELL_GAP = 2;
export const eyeCell = (i: number): readonly [number, number] => [RECT.eyes.x + ((i - 1) % 2) * RECT.eyes.w, RECT.eyes.y + Math.floor((i - 1) / 2) * (RECT.eyes.h + CELL_GAP)];
export const mouthCell = (i: number): readonly [number, number] => [RECT.mouth.x + ((i - 1) % 2) * RECT.mouth.w, RECT.mouth.y + Math.floor((i - 1) / 2) * (RECT.mouth.h + CELL_GAP)];

type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];
const parse = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: readonly number[], a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join(',')},${a})`;
const mix = (a: string, b: string, t: number): string => {
  const [p, q] = [parse(a), parse(b)];
  return `#${p.map((v, i) => Math.round(clamp(lerp(v, q[i], t), 0, 255)).toString(16).padStart(2, '0')).join('')}`;
};
const dark = (c: string, t: number) => mix(c, '#0b0708', t);
const light = (c: string, t: number) => mix(c, '#fff6ec', t);
export const lumaOf = (hex: string): number => {
  const [r, g, b] = parse(hex).map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const alpha = (c: string, a: number) => css(parse(c), a);

/** A small repeatable noise, so the same look always paints the same picture */
function dice(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

/** Runs `draw` in thousandths of a unit round (x, y) of the face, + right as you look at the strip (the avatar's left) and + down */
function onFace(g: Ctx, x: number, y: number, draw: () => void): void {
  const at = faceU(x, y);
  const near = faceU(Math.abs(x) + 0.006, y);
  const back = faceU(Math.max(0, Math.abs(x) - 0.006), y);
  const kx = ((near - back) * RECT.head.w) / (Math.abs(x) + 0.006 - Math.max(0, Math.abs(x) - 0.006)) / 1000;
  const ky = ((headV(y - 0.005) - headV(y + 0.005)) * RECT.head.h) / 10;
  g.save();
  g.translate(at * RECT.head.w, headV(y) * RECT.head.h);
  g.scale(kx, ky);
  draw();
  g.restore();
}

function soft(g: Ctx, x: number, y: number, rx: number, ry: number, colour: string, a: number, turn = 0): void {
  g.save();
  g.translate(x, y);
  if (turn) g.rotate(turn);
  g.scale(rx, ry);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, alpha(colour, a));
  f.addColorStop(0.55, alpha(colour, a * 0.55));
  f.addColorStop(1, alpha(colour, 0));
  g.fillStyle = f;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

/** A fold of cloth: a slim shaded line `long` each way from its middle, with the light catching the cloth just under it */
function pleat(g: Ctx, x: number, y: number, long: number, turn: number, shade: string, shine: string, a: number): void {
  soft(g, x, y, long, 5.5, shade, a, turn);
  soft(g, x - Math.sin(turn) * 6, y + Math.cos(turn) * 6, long * 0.85, 5, shine, a * 0.5, turn);
}

/** [half width, upper lid, lower lid, how far the outer corner lifts] in thousandths */
const EYES_AT: ReadonlyArray<readonly [number, number, number, number]> = [[18.4, 10.2, 6.6, 2.4], [17.4, 12, 8, 0.6], [18.4, 8, 6.8, -0.6], [19.2, 9, 5.8, 4.4]];
/** Brows: [thickness, arch, slope down to the nose, length] */
const BROWS_AT: ReadonlyArray<readonly [number, number, number, number]> = [[4.6, 3.2, 1, 20], [7.2, 2.8, 0.8, 21.5], [4, 6, 1.6, 21], [5.4, 0.6, 0.4, 20.5]];

function eye(g: Ctx, d: number, q: PaintRequest, mood: number): void {
  const [skin, shadow] = SKIN_TONES[q.look.skin];
  const [w, up0, lo0, lift] = EYES_AT[q.look.eyes] ?? EYES_AT[0];
  const girl = q.style === 'girl';
  const open = [1, 0.5, 0, 1.24, 0][mood];
  const up = up0 * open;
  const lo = lo0 * (mood === EYES.wide ? 1.15 : mood === EYES.half ? 0.92 : open ? 1 : 0);
  const lash = dark(HAIR_COLOURS[Math.min(q.look.hairColour, 1)][0], 0.3);
  const crease = dark(shadow, 0.25);
  onFace(g, d * FACE.eyeX, FACE.eyeY, () => {
    const outer: [number, number] = [d * w, -lift];
    const inner: [number, number] = [-d * w, 1.2];
    soft(g, 0, -4, 25, 15, shadow, 0.34);
    const lids = () => {
      g.beginPath();
      g.moveTo(inner[0], inner[1]);
      g.bezierCurveTo(-d * w * 0.5, -up * 1.32, d * w * 0.42, -up * 1.42, outer[0], outer[1]);
      g.bezierCurveTo(d * w * 0.5, lo * 1.25, -d * w * 0.45, lo * 1.3, inner[0], inner[1]);
      g.closePath();
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (open > 0) {
      lids();
      g.save();
      g.clip();
      g.fillStyle = '#f4efe9';
      g.fillRect(-30, -20, 60, 40);
      const iris = EYE_COLOURS[q.look.eyeColour];
      const r = Math.min(9.4, up0 * 0.86 + 1);
      const cy = mood === EYES.wide ? 0 : -0.9;
      const f = g.createRadialGradient(0, cy + 2, 0.5, 0, cy, r);
      f.addColorStop(0, light(iris, 0.28));
      f.addColorStop(0.62, iris);
      f.addColorStop(1, dark(iris, 0.62));
      g.fillStyle = f;
      g.beginPath();
      g.arc(0, cy, mood === EYES.wide ? r * 0.88 : r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0c0807';
      g.beginPath();
      g.arc(0, cy, r * 0.43, 0, Math.PI * 2);
      g.fill();
      // the upper lid's shadow on the eye, then the lights
      const top = g.createLinearGradient(0, -up * 1.1, 0, -up * 1.1 + 7);
      top.addColorStop(0, 'rgba(30,16,12,0.5)');
      top.addColorStop(1, 'rgba(30,16,12,0)');
      g.fillStyle = top;
      g.fillRect(-30, -20, 60, 40);
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath();
      g.ellipse(-2.7, cy - 3, 2, 1.8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath();
      g.arc(2.8, cy + 2.8, 1.1, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // lower lid
      g.strokeStyle = alpha(crease, 0.6);
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-d * w * 0.8, 2);
      g.bezierCurveTo(-d * w * 0.4, lo * 1.25, d * w * 0.5, lo * 1.2, outer[0], outer[1] + 0.6);
      g.stroke();
    }
    // the lash line
    g.strokeStyle = lash;
    g.lineWidth = girl ? 3.1 : 2.3;
    g.beginPath();
    if (mood === EYES.happy) {
      g.moveTo(inner[0], 3.4);
      g.bezierCurveTo(-d * w * 0.5, -6.8, d * w * 0.5, -7.4, outer[0], 2.4);
    } else if (mood === EYES.shut) {
      g.moveTo(inner[0], 2);
      g.bezierCurveTo(-d * w * 0.5, 6.4, d * w * 0.5, 6.2, outer[0], 1);
    } else {
      g.moveTo(inner[0] + d * 1.5, inner[1] - 0.4);
      g.bezierCurveTo(-d * w * 0.5, -up * 1.32, d * w * 0.42, -up * 1.42, outer[0], outer[1]);
      if (girl) g.lineTo(d * (w + 3.4), -lift - 3.4);
    }
    g.stroke();
    if (girl && open === 0) {
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(outer[0], 1.6);
      g.lineTo(d * (w + 3.4), mood === EYES.shut ? 4 : 0.4);
      g.stroke();
    }
    // the fold over the lid
    g.strokeStyle = alpha(crease, 0.5);
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-d * w * 0.72, -up * 0.72 - 3.6);
    g.bezierCurveTo(-d * w * 0.3, -up * 1.2 - 4.4, d * w * 0.4, -up * 1.25 - 4.4, d * w * 0.98, -lift - 3.8);
    g.stroke();
    void skin;
  });
  // the brow
  const [thick, arch, slope, length] = BROWS_AT[q.look.brows] ?? BROWS_AT[0];
  const brow = dark(q.look.hairColour >= 5 ? '#2c1a11' : HAIR_COLOURS[q.look.hairColour][0], 0.12);
  const t = thick * (girl ? 0.8 : 1);
  const raise = [0, 2.2, 0, -5, -1.6][mood];
  onFace(g, d * FACE.eyeX, FACE.browY, () => {
    const inX = -d * length * 0.86;
    const outX = d * length;
    const inY = raise * (mood === EYES.half ? 1.7 : 1) + slope;
    const midY = -arch + raise;
    const outY = raise + 2.4;
    g.beginPath();
    g.moveTo(inX, inY - t * 0.42);
    g.bezierCurveTo(inX * 0.3, midY - t * 0.62, outX * 0.45, midY - t * 0.62, outX, outY);
    g.bezierCurveTo(outX * 0.45, midY + t * 0.36, inX * 0.3, midY + t * 0.5, inX, inY + t * 0.52);
    g.closePath();
    g.fillStyle = alpha(brow, 0.86);
    g.fill();
    g.strokeStyle = alpha(brow, 0.7);
    g.lineWidth = 0.7;
    for (let i = 0; i < 11; i++) {
      const k = i / 10;
      const x = lerp(inX, outX * 0.9, k);
      const y = lerp(inY, outY, k) - arch * Math.sin(k * Math.PI) * 0.9;
      g.beginPath();
      g.moveTo(x, y + t * 0.5 * (1 - k * 0.6));
      g.lineTo(x + d * 2.6, y - t * 0.62 * (1 - k * 0.7));
      g.stroke();
    }
  });
}

function mouth(g: Ctx, q: PaintRequest, mood: number): void {
  const [skin, shadow] = SKIN_TONES[q.look.skin];
  const girl = q.style === 'girl';
  const lip = mix(mix(skin, '#9c3f3c', girl ? 0.55 : 0.3), shadow, 0.18);
  const line = dark(mix(shadow, '#6b2320', 0.35), 0.45);
  onFace(g, 0, FACE.mouthY, () => {
    g.lineCap = 'round';
    const lips = (w: number, corner: number, up: number, lo: number, open: number) => {
      // upper lip, with its bow, then the lower
      g.fillStyle = dark(lip, 0.14);
      g.beginPath();
      g.moveTo(-w, corner);
      g.bezierCurveTo(-w * 0.55, -up * 0.8 - open, -w * 0.2, -up * 1.35 - open, 0, -up * 0.85 - open);
      g.bezierCurveTo(w * 0.2, -up * 1.35 - open, w * 0.55, -up * 0.8 - open, w, corner);
      g.bezierCurveTo(w * 0.5, 1 - open * 0.6, -w * 0.5, 1 - open * 0.6, -w, corner);
      g.fill();
      const f = g.createLinearGradient(0, open, 0, open + lo * 1.4);
      f.addColorStop(0, lip);
      f.addColorStop(0.5, light(lip, 0.16));
      f.addColorStop(1, lip);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(-w, corner);
      g.bezierCurveTo(-w * 0.6, lo * 1.25 + open, w * 0.6, lo * 1.25 + open, w, corner);
      g.bezierCurveTo(w * 0.5, 0.6 + open, -w * 0.5, 0.6 + open, -w, corner);
      g.fill();
    };
    const teeth = (w: number, top: number, bottom: number, corner: number, split = false) => {
      g.beginPath();
      g.moveTo(-w, corner);
      g.bezierCurveTo(-w * 0.55, top, w * 0.55, top, w, corner);
      g.bezierCurveTo(w * 0.6, bottom, -w * 0.6, bottom, -w, corner);
      g.closePath();
      g.save();
      g.clip();
      g.fillStyle = '#3b1213';
      g.fillRect(-30, -20, 60, 50);
      g.fillStyle = '#c4574f';
      g.beginPath();
      g.ellipse(0, bottom * 0.98, w * 0.5, bottom * 0.4, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f7f3ec';
      g.fillRect(-30, -20, 60, 20 + (split ? bottom * 0.95 : top + (bottom - top) * 0.52));
      if (split) {
        g.strokeStyle = 'rgba(70,40,36,0.55)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(-w, corner + 1.4);
        g.lineTo(w, corner + 1.4);
        for (let x = -w + 3; x < w; x += 3.8) {
          g.moveTo(x, -8);
          g.lineTo(x, 9);
        }
        g.stroke();
      }
      g.restore();
    };
    const own = q.look.mouth;
    if (mood === MOUTH.own && own !== 2) {
      const smile = own === 0 ? -3.4 : own === 3 ? -1 : 0.2;
      const w = own === 1 ? 16 : 17.5;
      lips(w, smile, girl ? 5.4 : 4.2, girl ? 7 : 5.8, 0);
      g.strokeStyle = line;
      g.lineWidth = 1.7;
      g.beginPath();
      if (own === 3) {
        g.moveTo(-w, 0.8);
        g.bezierCurveTo(-w * 0.4, 2, w * 0.4, 1.6, w + 1, -4);
      } else {
        g.moveTo(-w - 0.5, smile - 0.6);
        g.bezierCurveTo(-w * 0.45, own === 0 ? 2.2 : 0.9, w * 0.45, own === 0 ? 2.2 : 0.9, w + 0.5, smile - 0.6);
      }
      g.stroke();
      soft(g, own === 3 ? 0 : -w - 1, smile, 3.4, 4, line, own === 3 ? 0 : 0.5);
      soft(g, w + 1, own === 3 ? -4 : smile, 3.4, 4, line, 0.5);
    } else if (mood === MOUTH.own || mood === MOUTH.grin) {
      // a grin with the teeth: wider still when a reaction asks for it
      const big = mood === MOUTH.grin ? 1 : 0;
      const w = 18.5 + big * 1.8;
      lips(w + 0.8, -4.6 - big, 3.6, 8.5 + big * 4.5, 1.4);
      teeth(w - 1.4, -1.6 - big, 9 + big * 6, -4 - big);
      soft(g, -w - 1.6, -5, 3.4, 4.4, line, 0.55);
      soft(g, w + 1.6, -5, 3.4, 4.4, line, 0.55);
    } else if (mood === MOUTH.startled) {
      g.fillStyle = lip;
      g.beginPath();
      g.ellipse(0, 3, 9.6, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#36100f';
      g.beginPath();
      g.ellipse(0, 3, 6.8, 9, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#c4574f';
      g.beginPath();
      g.ellipse(0, 9, 4.6, 3.4, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      // teeth set: a hard sprint
      lips(16.5, 0.6, 4, 7.4, 2.2);
      teeth(14.4, -4.4, 7.4, 0.8, true);
    }
  });
}

/** Where the painted hair starts, by the angle from straight ahead: the same line the hair's mesh ends at, with no style's own move */
const SCALP: ReadonlyArray<readonly [number, number]> = [[0, 1.4465], [0.5, 1.4455], [0.85, 1.436], [1.12, 1.414], [1.32, 1.376], [1.45, 1.37], [1.56, 1.392], [1.86, 1.393], [2.1, 1.357], [2.5, 1.32], [Math.PI, 1.312]];

function head(g: Ctx, q: PaintRequest): void {
  const { look } = q;
  const [skin, shadow] = SKIN_TONES[look.skin];
  const { w: W, h: H } = RECT.head;
  const girl = q.style === 'girl';
  g.fillStyle = skin;
  g.fillRect(0, 0, W, H + 1);
  // a little life in the skin: warm cheeks, a lit forehead and nose, shade towards the jaw and the back
  const down = g.createLinearGradient(0, H * 0.6, 0, H);
  down.addColorStop(0, alpha(shadow, 0));
  down.addColorStop(0.75, alpha(shadow, 0.42));
  down.addColorStop(1, alpha(dark(shadow, 0.2), 0.85));
  g.fillStyle = down;
  g.fillRect(0, 0, W, H);
  for (const [x0, x1] of [[W * 0.3, W * 0.08], [W * 0.7, W * 0.92]] as const) {
    const f = g.createLinearGradient(x0, 0, x1, 0);
    f.addColorStop(0, alpha(shadow, 0));
    f.addColorStop(1, alpha(shadow, 0.6));
    g.fillStyle = f;
    g.fillRect(Math.min(x0, x1) - (x1 < x0 ? W * 0.08 : 0), 0, W * 0.3, H);
  }
  onFace(g, 0, 1.418, () => soft(g, 0, 0, 46, 18, light(skin, 0.3), 0.32));
  for (const d of [-1, 1]) {
    onFace(g, d * 0.05, 1.343, () => soft(g, 0, 0, 22, 15, mix(skin, '#d0463a', 0.62), girl ? 0.32 : 0.17));
    onFace(g, d * 0.047, 1.352, () => soft(g, 0, 0, 14, 6, light(skin, 0.4), 0.2));
    // the side of the nose, and its wing
    onFace(g, d * 0.0115, 1.365, () => soft(g, 0, 0, 5, 20, shadow, 0.34));
  }
  onFace(g, 0, FACE.noseY, () => {
    const wide = [9.6, 12.4, 8.4, 9.8][look.nose] ?? 9.6;
    soft(g, 0, -4, 6.5, 8, light(skin, 0.5), 0.42);
    soft(g, 0, 9.4, wide * 1.3, 4.6, dark(shadow, 0.12), 0.42);
    g.fillStyle = alpha(dark(shadow, 0.5), 0.6);
    for (const d of [-1, 1]) {
      g.beginPath();
      g.ellipse(d * wide * 0.46, 7.4, wide * 0.24, 1.7, d * -0.25, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = alpha(dark(shadow, 0.3), 0.5);
    g.lineWidth = 1.4;
    g.lineCap = 'round';
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(d * wide * 0.82, 3.4, 4.6, d > 0 ? -0.9 : Math.PI - 0.9 + 1.8 - 1.8, d > 0 ? 1.15 : Math.PI + 0.9, false);
      g.stroke();
    }
  });
  onFace(g, 0, 1.2985, () => soft(g, 0, 0, 13, 3.6, dark(shadow, 0.15), 0.4));
  if (girl && look.outfit === 1) {
    // a small bindi with the kurti
    onFace(g, 0, 1.4045, () => {
      g.fillStyle = '#7f1022';
      g.beginPath();
      g.arc(0, 0, 2.3, 0, Math.PI * 2);
      g.fill();
    });
  }

  // the scalp under the hair, faded out over the sides for the short cuts
  const [hair] = HAIR_COLOURS[look.hairColour];
  const short = look.hair === 0 || look.hair === 4 || look.hair === 5;
  const rand = dice(17 + look.hair * 31);
  const step = 4;
  for (let x = 0; x < W; x += step) {
    const w = ((x + step / 2) / W - 0.5) * 2;
    const a = Math.abs(Math.PI * (0.6 * w + 0.4 * w * w * w));
    const y = headV(table(SCALP, a, 1) + (tiedBack(look.hair) ? tiedRise(a) : 0)) * H;
    const sides = short ? smooth(0.7, 1.15, a) : 0;
    const f = g.createLinearGradient(0, y - 74, 0, y + 2.5);
    f.addColorStop(0, alpha(hair, 0.97));
    f.addColorStop(sides ? 0.32 : 0.9, alpha(hair, lerp(0.96, 0.86, sides)));
    f.addColorStop(1, alpha(hair, lerp(0.55, 0.1, sides)));
    g.fillStyle = f;
    g.fillRect(x, 0, step + 0.6, y + 2.5);
  }
  // fine hairs on the hairline
  g.strokeStyle = alpha(hair, 0.5);
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 0; i < 260; i++) {
    const u = rand();
    const w = (u - 0.5) * 2;
    const a = Math.abs(Math.PI * (0.6 * w + 0.4 * w * w * w));
    const y = headV(table(SCALP, a, 1) + (tiedBack(look.hair) ? tiedRise(a) : 0)) * H;
    g.moveTo(u * W, y - 5);
    g.lineTo(u * W + (rand() - 0.5) * 5, y + 1 + rand() * 4);
  }
  g.stroke();

  if (look.beard) {
    const colour = dark(look.hairColour >= 6 ? HAIR_COLOURS[1][0] : hair, 0.05);
    const tone = parse(colour);
    const cell = 3;
    const y0 = Math.floor(headV(1.375) * H);
    for (let py = y0; py < H; py += cell)
      for (let px = W * 0.22; px < W * 0.78; px += cell) {
        const w = ((px + cell / 2) / W - 0.5) * 2;
        const a = Math.PI * (0.6 * w + 0.4 * w * w * w);
        const y = yOf(py + cell / 2);
        // the front of the face, near enough: the beard's own shape decides
        const x = Math.sin(a) * 0.09 * lerp(1, 0.7, smooth(1.33, 1.28, y));
        const z = Math.cos(a) * 0.1;
        let k: number;
        if (look.beard === 1) {
          const jaw = beardAt(5, x, y, z) / 0.0085;
          k = clamp(jaw, 0, 1) * (0.2 + 0.24 * rand());
        } else k = clamp(beardAt(look.beard, x, y, z) / (look.beard === 2 ? 0.0011 : 0.0042), 0, 1) * (0.86 + 0.14 * rand());
        if (k < 0.03) continue;
        g.fillStyle = css(tone.map((v) => v + (rand() - 0.5) * 22), k);
        g.fillRect(px, py, cell + 0.4, cell + 0.4);
      }
  }

  // each mood's cell starts from this same bare face
  const c = g.canvas;
  const k = c.width / ATLAS;
  const copy = (from: Rect, to: readonly [number, number]) => g.drawImage(c, from.x * k, from.y * k, from.w * k, from.h * k, to[0], to[1], from.w, from.h);
  for (let i = 1; i <= 4; i++) copy(EYE_BAND, eyeCell(i));
  for (let i = 1; i <= 3; i++) copy(MOUTH_PATCH, mouthCell(i));
  const cell = (from: Rect, to: readonly [number, number], draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect(to[0], to[1], from.w, from.h);
    g.clip();
    g.translate(to[0] - from.x, to[1] - from.y);
    draw();
    g.restore();
  };
  const eyes = (mood: number) => { eye(g, -1, q, mood); eye(g, 1, q, mood); };
  eyes(EYES.open);
  for (let i = 1; i <= 4; i++) cell(EYE_BAND, eyeCell(i), () => eyes(i));
  mouth(g, q, MOUTH.own);
  for (let i = 1; i <= 3; i++) cell(MOUTH_PATCH, mouthCell(i), () => mouth(g, q, i));
}
/** The height of a row of the head strip */
function yOf(py: number): number {
  const v = py / RECT.head.h;
  const [a, b, c] = HEAD_V;
  return v < b[1] ? lerp(a[0], b[0], v / b[1]) : lerp(b[0], c[0], (v - b[1]) / (c[1] - b[1]));
}

function torso(g: Ctx, q: PaintRequest): void {
  const { look, style, shirt } = q;
  const R = RECT.torso;
  const [skin, shadow] = SKIN_TONES[look.skin];
  const Y = (y: number) => R.y + ((TORSO_TOP - y) / TORSO_SPAN) * R.h;
  const k = R.h / TORSO_SPAN;
  /** straight ahead is the middle of the strip; `x` across the front (or, with `back`, the back) */
  const X = (x: number, y: number) => {
    const [hw] = torsoAt(y, look, style);
    return R.x + R.w * (0.5 + (Math.sign(x) * Math.asin(Math.min(1, Math.abs(x) / hw) ** 1.25)) / (Math.PI * 2));
  };
  const A = (a: number) => R.x + R.w * (0.5 + a / (Math.PI * 2));
  g.save();
  g.beginPath();
  g.rect(R.x, R.y, R.w, R.h);
  g.clip();
  const bottom = BOTTOM_COLOURS[look.bottom];
  const fold = lumaOf(shirt) > 0.35 ? dark(shirt, 0.32) : dark(shirt, 0.45);
  const cloth = (c: string) => {
    g.fillStyle = c;
    g.fillRect(R.x, R.y, R.w, R.h);
  };
  const path = (pts: ReadonlyArray<readonly [number, number]>, colour: string, width: number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x, y), Y(y)) : g.moveTo(X(x, y), Y(y))));
    g.stroke();
  };
  const shape = (pts: ReadonlyArray<readonly [number, number]>, colour: string) => {
    g.fillStyle = colour;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x, y), Y(y)) : g.moveTo(X(x, y), Y(y))));
    g.closePath();
    g.fill();
  };
  const folds = (c: string, strength = 1) => {
    // the sides fall away into shade; slim creases run in from the armpits and gather over the waist, front and back
    const shine = light(shirt, 0.35);
    for (const d of [-1, 1]) soft(g, A(d * Math.PI * 0.5), Y(0.92), 30, 120, c, 0.16 * strength);
    for (const d of [-1, 1])
      for (const [x, y, long, turn, a] of [[0.118, 1.052, 34, -0.75, 0.3], [0.126, 1.0, 26, -0.55, 0.24], [0.112, 0.822, 32, 0.42, 0.26], [0.122, 0.782, 24, 0.3, 0.24], [0.084, 0.752, 26, 0.12, 0.2]] as const) pleat(g, X(d * x, y + d * 0.008), Y(y + d * 0.008), long, d * turn, c, shine, a * strength);
    for (const d of [-1, 1])
      for (const [a, y, long, turn, s] of [[0.7, 1.06, 30, 0.8, 0.26], [0.78, 0.84, 34, -0.35, 0.24], [0.86, 0.78, 30, -0.2, 0.22]] as const) pleat(g, A(d * Math.PI * a), Y(y), long, d * turn, c, shine, s * strength);
  };
  const vee = (wide: number, deep: number, round = false) => {
    // the throat's skin in the open collar
    const f = g.createLinearGradient(0, Y(1.24), 0, Y(deep));
    f.addColorStop(0, dark(shadow, 0.12));
    f.addColorStop(1, skin);
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(A(-wide), R.y - 1);
    if (round) g.bezierCurveTo(A(-wide), Y(deep), A(wide), Y(deep), A(wide), R.y - 1);
    else {
      g.lineTo(X(0, deep), Y(deep));
      g.lineTo(A(wide), R.y - 1);
    }
    g.closePath();
    g.fill();
  };
  const button = (x: number, y: number, c: string, r = 2.6) => {
    g.fillStyle = alpha(dark(c, 0.55), 0.6);
    g.beginPath();
    g.arc(X(x, y) + 0.5, Y(y) + 1, r + 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.arc(X(x, y), Y(y), r, 0, Math.PI * 2);
    g.fill();
  };

  if (look.outfit === 0 || look.outfit === 2) {
    cloth(shirt);
    folds(fold);
    // the placket down the front and its buttons
    path([[0.0125, 1.2], [0.0125, 0.71]], alpha(fold, 0.55), 1.6);
    path([[-0.0125, 1.2], [-0.0125, 0.71]], alpha(fold, 0.32), 1.2);
    vee(0.62, 1.178);
    for (let y = 1.15; y > 0.74; y -= 0.078) button(0, y, light(shirt, 0.65));
    // the pocket on the left chest, with a pen in it
    shape([[0.052, 1.112], [0.106, 1.112], [0.106, 1.05], [0.079, 1.036], [0.052, 1.05]], alpha(fold, 0.13));
    path([[0.052, 1.112], [0.052, 1.05], [0.079, 1.036], [0.106, 1.05], [0.106, 1.112], [0.052, 1.112]], alpha(fold, 0.55), 1.4);
    path([[0.092, 1.123], [0.092, 1.1]], '#20304f', 3);
    // belt and trousers
    g.fillStyle = bottom;
    g.fillRect(R.x, Y(0.708), R.w, R.h);
    soft(g, X(0, 0.6), Y(0.6), 40, 50, dark(bottom, 0.6), 0.2);
    for (const d of [-1, 1]) path([[d * 0.075, 0.69], [d * 0.118, 0.632]], alpha(dark(bottom, 0.65), 0.8), 1.8);
    g.fillStyle = '#1d1512';
    g.fillRect(R.x, Y(0.716), R.w, 0.026 * k);
    g.fillStyle = 'rgba(255,240,220,0.13)';
    g.fillRect(R.x, Y(0.714), R.w, 1.6);
    g.strokeStyle = '#c9c3b2';
    g.lineWidth = 2.6;
    g.strokeRect(X(-0.016, 0.7), Y(0.7135), X(0.016, 0.7) - X(-0.016, 0.7), 0.0205 * k);
    if (look.outfit === 2) {
      // the coat's white everywhere the shell covers; its edge, lapels, pockets and buttons
      const white = '#f1f3f2';
      const grey = '#aab3b8';
      const ys = Array.from({ length: 30 }, (_, i) => 1.24 - (i / 29) * 0.84);
      for (const d of [-1, 1]) {
        g.fillStyle = white;
        g.beginPath();
        ys.forEach((y, i) => (i ? g.lineTo(A(d * (coatGap(y) - 0.05)), Y(y)) : g.moveTo(A(d * (coatGap(y) - 0.05)), Y(y))));
        g.lineTo(A(d * Math.PI) + d * 4, Y(0.4));
        g.lineTo(A(d * Math.PI) + d * 4, R.y - 1);
        g.closePath();
        g.fill();
      }
      for (const d of [-1, 1]) {
        g.strokeStyle = alpha(grey, 0.75);
        g.lineWidth = 1.6;
        g.beginPath();
        ys.forEach((y, i) => (i ? g.lineTo(A(d * (coatGap(y) + 0.13)), Y(y)) : g.moveTo(A(d * (coatGap(y) + 0.13)), Y(y))));
        g.stroke();
        // lapel
        g.fillStyle = '#e2e7e8';
        g.beginPath();
        g.moveTo(A(d * 1.05), Y(1.235));
        g.lineTo(A(d * 1.12), Y(1.165));
        g.lineTo(A(d * 0.86), Y(1.15));
        g.lineTo(A(d * 0.93), Y(1.128));
        g.lineTo(A(d * (coatGap(1.0) + 0.02)), Y(0.99));
        g.lineTo(A(d * coatGap(1.12)), Y(1.12));
        g.lineTo(A(d * coatGap(1.22)), Y(1.235));
        g.closePath();
        g.fill();
        g.stroke();
        // hip pocket
        g.strokeRect(A(d * 0.86) - 25, Y(0.72), 50, 0.115 * k);
        soft(g, A(d * 0.86), Y(0.724), 26, 5, grey, 0.6);
        soft(g, A(d * 1.5), Y(0.95), 16, 80, grey, 0.4);
        soft(g, A(d * 2.5), Y(0.8), 26, 90, grey, 0.34);
      }
      g.strokeRect(A(0.92) - 20, Y(1.075), 40, 0.07 * k);
      path([[0.0, 0.0]], white, 0);
      for (const y of [0.955, 0.855, 0.76]) {
        g.fillStyle = '#c9d0d3';
        g.beginPath();
        g.arc(A(coatGap(y) + 0.07), Y(y), 3, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (look.outfit === 1) {
    cloth(shirt);
    const trim = lumaOf(shirt) > 0.4 ? mix(shirt, '#8c2f39', 0.7) : '#e2bd62';
    // block print: small flowers in rows, all round
    const rand = dice(5);
    for (let row = 0; row < 15; row++)
      for (let i = 0; i < 20; i++) {
        const x = R.x + ((i + (row % 2) / 2) / 20) * R.w;
        const y = Y(1.16 - row * 0.054);
        g.fillStyle = alpha(trim, 0.5 + rand() * 0.12);
        for (let p = 0; p < 4; p++) {
          g.beginPath();
          g.arc(x + Math.cos((p * Math.PI) / 2) * 2.3, y + Math.sin((p * Math.PI) / 2) * 2.3, 1.35, 0, Math.PI * 2);
          g.fill();
        }
      }
    folds(fold, 1.1);
    for (const a of [0.55, 1.15, 1.9, 2.6]) for (const d of [-1, 1]) soft(g, A(d * a), Y(0.52), 9, 74, fold, 0.3);
    // yoke: an embroidered panel down the front
    const panel = dark(shirt, 0.18);
    shape([[-0.034, 1.21], [0.034, 1.21], [0.032, 0.98], [0, 0.955], [-0.032, 0.98]], alpha(panel, 0.85));
    path([[-0.034, 1.2], [-0.032, 0.98], [0, 0.955], [0.032, 0.98], [0.034, 1.2]], trim, 3.4);
    vee(0.86, 1.142, true);
    g.strokeStyle = trim;
    g.lineWidth = 4.4;
    g.beginPath();
    g.moveTo(A(-0.88), R.y - 2);
    g.bezierCurveTo(A(-0.88), Y(1.139), A(0.88), Y(1.139), A(0.88), R.y - 2);
    g.stroke();
    for (let y = 1.12; y > 0.99; y -= 0.032) button(0, y, trim, 2.4);
    // hem border, side slits
    const hem = Y(cutOf(look).hem);
    g.fillStyle = trim;
    g.fillRect(R.x, hem - 17, R.w, 4);
    g.fillRect(R.x, hem - 8, R.w, 9);
    for (const d of [-1, 1]) {
      g.strokeStyle = alpha(dark(shirt, 0.7), 0.85);
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(A((d * Math.PI) / 2), Y(0.62));
      g.lineTo(A((d * Math.PI) / 2), hem);
      g.stroke();
    }
  } else if (look.outfit === 3) {
    cloth(shirt);
    folds(fold, 1.25);
    const rib = dark(shirt, 0.2);
    const hem = Y(cutOf(look).hem);
    g.fillStyle = rib;
    g.fillRect(R.x, hem - 0.05 * k, R.w, 0.06 * k);
    g.strokeStyle = alpha(dark(shirt, 0.5), 0.5);
    g.lineWidth = 1;
    g.beginPath();
    for (let x = R.x; x < R.x + R.w; x += 6) {
      g.moveTo(x, hem - 0.049 * k);
      g.lineTo(x, hem);
    }
    g.stroke();
    // the pouch pocket
    shape([[-0.062, 0.835], [0.062, 0.835], [0.102, 0.735], [0.098, 0.683], [-0.098, 0.683], [-0.102, 0.735]], alpha(dark(shirt, 0.3), 0.35));
    path([[-0.098, 0.683], [-0.102, 0.735], [-0.062, 0.835], [0.062, 0.835], [0.102, 0.735], [0.098, 0.683]], alpha(dark(shirt, 0.6), 0.6), 2);
    // neckline and drawstrings
    g.fillStyle = alpha(dark(shirt, 0.45), 0.8);
    g.fillRect(R.x, R.y, R.w, 9);
    const cord = lumaOf(shirt) > 0.3 ? '#4a4a50' : '#efece4';
    for (const d of [-1, 1]) {
      path([[d * 0.022, 1.2], [d * 0.025, 1.12 - d * 0.012], [d * 0.0235, 1.085 - d * 0.012]], cord, 3);
      path([[d * 0.0235, 1.085 - d * 0.012], [d * 0.0235, 1.072 - d * 0.012]], '#b9b9b4', 3.6);
    }
    letters(g, 'MVIT', X(0, 1.02), Y(1.022), 46, lumaOf(shirt) > 0.3 ? dark(shirt, 0.72) : '#f3efe6');
  } else {
    cloth(shirt);
    folds(fold, 1.2);
    const print = lumaOf(shirt) > 0.3 ? dark(shirt, 0.72) : '#f3efe6';
    // crew neck
    g.fillStyle = dark(shirt, 0.22);
    g.fillRect(R.x, R.y, R.w, 13);
    vee(0.72, 1.206, true);
    // the print: a setting sun in bars, and the college's letters
    const cx = X(0, 1.05);
    const cy = Y(1.045);
    g.save();
    g.beginPath();
    g.arc(cx, cy, 31, Math.PI, 0);
    g.closePath();
    g.clip();
    g.fillStyle = mix(print, '#e2702c', 0.75);
    for (let i = 0; i < 6; i++) g.fillRect(cx - 34, cy - 31 + i * 6.6 - i * i * 0.18, 68, 5.4 - i * 0.55);
    g.restore();
    letters(g, 'MVIT', cx, cy + 13, 27, print);
    g.fillStyle = alpha(dark(shirt, 0.5), 0.5);
    g.fillRect(R.x, Y(cutOf(look).hem) - 7, R.w, 1.6);
  }
  g.restore();
}

function letters(g: Ctx, text: string, x: number, y: number, size: number, colour: string): void {
  g.font = `800 ${size}px "Baloo 2", "Trebuchet MS", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(text, x, y);
}

function arm(g: Ctx, q: PaintRequest): void {
  const { look, style, shirt } = q;
  const R = RECT.arm;
  const [skin, shadow] = SKIN_TONES[look.skin];
  const V = (t: number) => R.y + ((t - ARM_T[0]) / (ARM_T[1] - ARM_T[0])) * R.h;
  const end = cutOf(look).sleeve[2];
  const cloth = look.outfit === 2 ? '#f1f3f2' : shirt;
  const fold = look.outfit === 2 ? '#aab3b8' : dark(shirt, 0.42);
  g.save();
  g.beginPath();
  g.rect(R.x, R.y, R.w, R.h);
  g.clip();
  g.fillStyle = skin;
  g.fillRect(R.x, R.y, R.w, R.h);
  soft(g, R.x + R.w * 0.02, V(1.4), 90, 70, shadow, 0.5);
  soft(g, R.x + R.w * 0.98, V(1.4), 90, 70, shadow, 0.5);
  g.fillStyle = cloth;
  g.fillRect(R.x, R.y, R.w, V(end) - R.y + 1);
  // creases round the elbow and over the cuff, the inside of the sleeve in its own shade
  for (const [u, t, long, turn, a] of [[0.46, 0.93, 54, 0.14, 0.3], [0.56, 1.03, 46, -0.12, 0.28], [0.4, 1.14, 36, 0.1, 0.2], [0.55, 1.62, 44, 0.08, 0.2], [0.34, 0.3, 40, 0.35, 0.14], [0.68, 0.42, 36, -0.3, 0.14]] as const) if (t < end - 0.06) pleat(g, R.x + R.w * u, V(t), long, turn, fold, light(cloth, 0.35), a * (look.outfit === 3 ? 1.3 : 1));
  // the cuff
  if (look.outfit === 3) {
    g.fillStyle = dark(shirt, 0.2);
    g.fillRect(R.x, V(end - 0.13), R.w, V(end) - V(end - 0.13));
    g.strokeStyle = alpha(dark(shirt, 0.5), 0.5);
    g.lineWidth = 1;
    g.beginPath();
    for (let x = R.x; x < R.x + R.w; x += 8) {
      g.moveTo(x, V(end - 0.13));
      g.lineTo(x, V(end));
    }
    g.stroke();
  } else if (look.outfit === 1) {
    const trim = lumaOf(shirt) > 0.4 ? mix(shirt, '#8c2f39', 0.7) : '#e2bd62';
    g.fillStyle = trim;
    g.fillRect(R.x, V(end - 0.09), R.w, 3);
    g.fillRect(R.x, V(end - 0.045), R.w, 5);
    // a few bangles
    if (style === 'girl')
      for (const [t, c] of [[1.8, '#e0b03a'], [1.845, '#8c2f39'], [1.89, '#e0b03a']] as const) {
        g.fillStyle = c;
        g.fillRect(R.x, V(t), R.w, 2.6);
      }
  } else {
    g.fillStyle = alpha(fold, 0.5);
    g.fillRect(R.x, V(end - (look.outfit === 4 ? 0.05 : 0.12)), R.w, 1.5);
  }
  if (look.outfit === 4 && style !== 'girl') {
    // a watch
    g.fillStyle = '#17181c';
    g.fillRect(R.x, V(1.83), R.w, V(1.91) - V(1.83));
    g.fillStyle = '#c9ccd1';
    g.fillRect(R.x + R.w * 0.52, V(1.815), 30, V(1.925) - V(1.815));
    g.fillStyle = '#101a2c';
    g.fillRect(R.x + R.w * 0.52 + 4, V(1.835), 22, V(1.905) - V(1.835));
  }
  g.restore();
}

function legAndShoe(g: Ctx, q: PaintRequest): void {
  const { look, shirt } = q;
  const R = RECT.leg;
  const c = BOTTOM_COLOURS[look.bottom];
  const V = (t: number) => R.y + ((t - LEG_T[0]) / (LEG_T[1] - LEG_T[0])) * R.h;
  g.fillStyle = c;
  g.fillRect(R.x, R.y, R.w, R.h);
  const fold = dark(c, 0.55);
  g.save();
  g.beginPath();
  g.rect(R.x, R.y, R.w, R.h);
  g.clip();
  for (const [u, t, rx, ry, a] of [[0.5, 0.95, 40, 7, 0.34], [0.46, 1.07, 34, 6, 0.3], [0.2, 0.2, 40, 10, 0.24], [0.8, 0.24, 40, 10, 0.24], [0.5, 1.86, 50, 6, 0.4], [0.3, 1.76, 34, 5, 0.3], [0.05, 1, 16, 90, 0.2], [0.95, 1, 16, 90, 0.2]] as const) soft(g, R.x + R.w * u, V(t), rx, ry, fold, a);
  if (look.outfit === 0 || look.outfit === 2) {
    // a pressed crease
    g.fillStyle = alpha(light(c, 0.35), 0.3);
    g.fillRect(R.x + R.w * 0.5 - 1, V(0.1), 2, R.h);
  } else if (look.outfit !== 1) {
    // jeans: worn at the thigh and the knee, a double seam, a turned hem
    soft(g, R.x + R.w * 0.5, V(0.5), 30, 50, light(c, 0.5), 0.26);
    soft(g, R.x + R.w * 0.5, V(1), 24, 18, light(c, 0.5), 0.24);
    g.fillStyle = alpha(mix(c, '#d69a4a', 0.7), 0.7);
    g.fillRect(R.x + R.w * 0.74, R.y, 1.3, R.h);
    g.fillStyle = alpha(light(c, 0.3), 0.6);
    g.fillRect(R.x, V(1.9), R.w, R.h);
  }
  g.restore();

  // the shoe: across is round the foot (the sole at both ends of the strip), down is from heel to toe
  const S = RECT.shoe;
  const at = (u: number, v: number): [number, number] => [S.x + S.w * u, S.y + S.h * v];
  g.save();
  g.beginPath();
  g.rect(S.x, S.y, S.w, S.h);
  g.clip();
  const [upper, sole] = look.shoes === 0 ? ['#1a1513', '#0e0b0a'] : look.shoes === 1 ? ['#eceae4', '#f8f7f2'] : ['#9a6a3e', '#e8ddc6'];
  g.fillStyle = upper;
  g.fillRect(S.x, S.y, S.w, S.h);
  if (look.shoes === 0) {
    soft(g, ...at(0.5, 0.86), 30, 12, '#8d8078', 0.75);
    soft(g, ...at(0.36, 0.45), 12, 26, '#6d625b', 0.5);
    soft(g, ...at(0.64, 0.45), 12, 26, '#6d625b', 0.5);
    g.fillStyle = '#060505';
    g.fillRect(...at(0.3, 0.63), S.w * 0.4, 1.6);
  } else if (look.shoes === 1) {
    const accent = lumaOf(shirt) > 0.55 ? '#2f5fa8' : shirt;
    g.fillStyle = accent;
    for (const u of [0.27, 0.73]) {
      g.beginPath();
      g.moveTo(...at(u - 0.045, 0.3));
      g.lineTo(...at(u + 0.045, 0.3));
      g.lineTo(...at(u + 0.03 * Math.sign(u - 0.5) * -1 + 0.02, 0.62));
      g.lineTo(...at(u + 0.03 * Math.sign(u - 0.5) * -1 - 0.02, 0.62));
      g.fill();
    }
    g.fillRect(...at(0.24, 0), S.w * 0.52, S.h * 0.1);
    g.fillStyle = '#d3d0c8';
    g.fillRect(...at(0.4, 0.84), S.w * 0.2, S.h * 0.16);
  } else {
    soft(g, ...at(0.5, 0.86), 34, 12, light('#9a6a3e', 0.5), 0.5);
    g.strokeStyle = '#5f3d20';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(...at(0.28, 0.66));
    g.bezierCurveTo(...at(0.38, 0.78), ...at(0.62, 0.78), ...at(0.72, 0.66));
    g.stroke();
  }
  if (look.shoes === 1) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    for (let v = 0.44; v < 0.68; v += 0.07) {
      g.beginPath();
      g.moveTo(...at(0.42, v));
      g.lineTo(...at(0.58, v + 0.02));
      g.stroke();
    }
    g.strokeStyle = 'rgba(70,66,60,0.4)';
    g.lineWidth = 1;
    g.strokeRect(...at(0.4, 0.4), S.w * 0.2, S.h * 0.32);
  }
  // the opening at the ankle
  g.fillStyle = 'rgba(12,8,8,0.75)';
  g.fillRect(...at(0.41, 0.2), S.w * 0.18, S.h * 0.16);
  const band = look.shoes === 0 ? 0.2 : 0.235;
  g.fillStyle = sole;
  g.fillRect(S.x, S.y, S.w * band, S.h);
  g.fillRect(S.x + S.w * (1 - band), S.y, S.w * band, S.h);
  g.fillStyle = 'rgba(20,14,12,0.45)';
  g.fillRect(S.x + S.w * band, S.y, 1.8, S.h);
  g.fillRect(S.x + S.w * (1 - band) - 1.8, S.y, 1.8, S.h);
  g.restore();
}

function card(g: Ctx, q: PaintRequest): void {
  const R = RECT.card;
  const [skin] = SKIN_TONES[q.look.skin];
  g.fillStyle = '#fbfaf6';
  g.fillRect(R.x, R.y, R.w, R.h);
  g.fillStyle = '#146b3a';
  g.fillRect(R.x, R.y, R.w, 25);
  letters(g, 'MVIT', R.x + R.w / 2, R.y + 13.5, 19, '#ffffff');
  // the photo
  g.fillStyle = '#cfe0ea';
  g.fillRect(R.x + 29, R.y + 32, 34, 38);
  g.fillStyle = q.look.outfit === 2 ? '#ffffff' : q.shirt;
  g.beginPath();
  g.ellipse(R.x + 46, R.y + 72, 15, 12, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = HAIR_COLOURS[q.look.hairColour][0];
  g.beginPath();
  g.arc(R.x + 46, R.y + 47, 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(R.x + 46, R.y + 50, 7.4, 8.8, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2b2f36';
  g.fillRect(R.x + 18, R.y + 77, 56, 5);
  g.fillStyle = '#8b939c';
  g.fillRect(R.x + 25, R.y + 86, 42, 3.4);
  g.fillStyle = '#20242a';
  for (let x = 0; x < 52; x += 4) g.fillRect(R.x + 20 + x, R.y + 96, 1 + ((x * 7) % 3), 12);
  g.fillStyle = '#e0aa2a';
  g.fillRect(R.x, R.y + R.h - 6, R.w, 6);
}

function strands(g: Ctx, q: PaintRequest): void {
  const R = RECT.hair;
  const [hair, shine] = HAIR_COLOURS[q.look.hairColour];
  const rand = dice(91);
  g.fillStyle = hair;
  g.fillRect(R.x - 2, R.y - 2, R.w + 4, R.h + 4);
  for (let i = 0; i < 74; i++) {
    const x = R.x + rand() * R.w;
    const up = rand();
    g.strokeStyle = up < 0.5 ? alpha(dark(hair, 0.5), 0.55) : alpha(shine, 0.1 + 0.22 * rand());
    g.lineWidth = 0.7 + rand() * 1.5;
    g.beginPath();
    g.moveTo(x, R.y - 2);
    g.bezierCurveTo(x + (rand() - 0.5) * 5, R.y + R.h * 0.3, x + (rand() - 0.5) * 5, R.y + R.h * 0.7, x + (rand() - 0.5) * 3, R.y + R.h + 2);
    g.stroke();
  }
  // the band of light round the head
  const f = g.createLinearGradient(0, R.y + R.h * 0.3, 0, R.y + R.h * 0.68);
  f.addColorStop(0, alpha(shine, 0));
  f.addColorStop(0.5, alpha(shine, 0.3));
  f.addColorStop(1, alpha(shine, 0));
  g.fillStyle = f;
  g.fillRect(R.x - 2, R.y + R.h * 0.3, R.w + 4, R.h * 0.38);
}

/** What changes the picture: two requests with the same key paint the same */
export const paintKey = (q: PaintRequest): string => `${q.style}.${q.shirt}.${Object.values(q.look).join('.')}`;

/** Paints the whole atlas on a square canvas of any size */
export function paintAvatar(g: Ctx, q: PaintRequest): void {
  const k = g.canvas.width / ATLAS;
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, ATLAS, ATLAS);
  g.fillStyle = SKIN_TONES[q.look.skin][0];
  g.fillRect(0, 0, ATLAS, ATLAS);
  head(g, q);
  torso(g, q);
  arm(g, q);
  legAndShoe(g, q);
  card(g, q);
  strands(g, q);
  g.fillStyle = '#ffffff';
  g.fillRect(RECT.white.x - 4, RECT.white.y - 6, 28, RECT.white.h + 12);
  g.fillStyle = SKIN_TONES[q.look.skin][0];
  g.fillRect(RECT.skin.x - 4, RECT.skin.y - 4, 28, RECT.skin.h + 12);
  g.restore();
}
