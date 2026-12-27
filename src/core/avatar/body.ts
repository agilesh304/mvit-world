import * as THREE from 'three';
import type { AvatarStyle } from '../characters/avatarMesh';
import { SKIN_TONES, type AvatarLookSpec } from './spec';
import { BONE as B, TAIL_AT, handFrame, joints } from './skeleton';
import { Sculpt, clamp, lerp, smooth, table, type Rect, type Ring, type Vertex, type Weights } from './sculpt';

/**
 * One avatar's body as one mesh: the head with its own nose, brow and jaw, the hair, the clothes of its outfit, hands, shoes and gear, all
 * in one buffer with one texture (paint.ts), so whatever is chosen costs the same one draw call.
 * `far` builds the same person with about half the triangles, for the other players.
 */
export interface BodyRequest {
  look: AvatarLookSpec;
  style: AvatarStyle;
  /** on the head: nothing, the wardrobe's cap (in `cap`'s colour) or the Santa hat */
  hat: 'none' | 'cap' | 'santa';
  cap: string;
  press: boolean;
  gold: boolean;
  /** the wardrobe's backpack, over the look's own */
  pack: boolean;
  far: boolean;
}

/** `partKind`: 0 plain, 1 cloth of the shirt (a jersey can recolour it), 9-12 Selfie Mode's phone, screen, stick and flash */
export const KIND = { plain: 0, shirt: 1, phone: 9, screen: 10, stick: 11, flash: 12 } as const;

/** The atlas, in 1024ths (the painter and the shader read the same rects). The head's strip runs round from the back of the head */
export const RECT = {
  head: { x: 0, y: 0, w: 1024, h: 400 },
  /** the eyes' band again: half shut, shut, wide, happy */
  eyes: { x: 0, y: 402, w: 384, h: 94 },
  /** the mouth's patch again: grin, startled, effort */
  mouth: { x: 768, y: 402, w: 128, h: 94 },
  torso: { x: 0, y: 594, w: 640, h: 430 },
  arm: { x: 642, y: 594, w: 382, h: 190 },
  leg: { x: 642, y: 786, w: 190, h: 238 },
  shoe: { x: 834, y: 786, w: 190, h: 118 },
  card: { x: 834, y: 906, w: 92, h: 118 },
  hair: { x: 930, y: 908, w: 62, h: 114 },
  white: { x: 1002, y: 916, w: 14, h: 40 },
  skin: { x: 1002, y: 968, w: 14, h: 48 },
} as const satisfies Record<string, Rect>;

/** The head strip runs from here at the crown down to here under the chin, more of it given to the face than to the crown */
export const HEAD_V: ReadonlyArray<readonly [number, number]> = [[1.505, 0], [1.452, 0.14], [1.258, 1]];
export const headV = (y: number): number => table(HEAD_V, y, 1);
/** Round the head: `u` 0.5 is the nose, with more of the strip in front. The angle is from straight ahead, + towards the avatar's left */
export const headAngle = (u: number): number => {
  const w = (u - 0.5) * 2;
  return Math.PI * (0.6 * w + 0.4 * w * w * w);
};
/** Down the torso's strip: from the collar to the longest hem, the same scale for every outfit */
export const TORSO_TOP = 1.24;
export const TORSO_SPAN = 0.9;
/** Down the leg's strip and the arm's: from its first ring to its last */
export const LEG_T = [-0.1, 2.02] as const;
/** (the arm's own top is at -0.06: a few pixels of cloth above it, or the filter would mix in what lies over the strip) */
export const ARM_T = [-0.13, 2] as const;

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
const rgb = (hex: string, k = 1): readonly [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r * k, c.g * k, c.b * k];
};
const only = (bone: number): Weights => [[bone, 1]];

// ---- the head
/** [height, half width, the face's z, the back's z] */
const HEAD: ReadonlyArray<readonly [number, number, number, number]> = [
  [1.503, 0.004, 0.006, -0.006], [1.4985, 0.034, 0.04, -0.036], [1.488, 0.056, 0.066, -0.062], [1.468, 0.076, 0.088, -0.084], [1.442, 0.088, 0.1, -0.098],
  [1.412, 0.0925, 0.1045, -0.1025], [1.382, 0.0915, 0.1035, -0.099], [1.352, 0.0865, 0.1025, -0.09], [1.328, 0.0785, 0.1015, -0.077],
  [1.306, 0.0675, 0.0985, -0.06], [1.289, 0.054, 0.0945, -0.042], [1.276, 0.039, 0.0875, -0.022], [1.267, 0.024, 0.074, -0.004], [1.262, 0.006, 0.05, 0.02],
];
/** Where the features sit, in the head's own frame (paint.ts puts the eyes and the mouth on the same marks) */
export const FACE = { eyeX: 0.037, eyeY: 1.3765, browY: 1.401, noseY: 1.342, mouthY: 1.3125 } as const;
const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));

/** How each nose stands out: [bridge, tip, half width at the tip, height of the tip] */
const NOSES: ReadonlyArray<readonly [number, number, number, number]> = [[0.0075, 0.0205, 0.0115, 1.343], [0.006, 0.0205, 0.0145, 1.3425], [0.011, 0.0245, 0.0095, 1.341], [0.004, 0.018, 0.0115, 1.3465]];

/** How far a beard stands off the skin at (x, y) of the front of the face; the painter colours the same place */
export function beardAt(kind: number, x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  const front = smooth(0.0, 0.05, z);
  const lip = gauss(y - (1.3275 - ax * 0.12), 0.0052) * smooth(0.043, 0.03, ax);
  if (kind === 3) return front * lip * 0.0085;
  if (kind === 2) return front * lip * 0.0015;
  const chin = smooth(0.026, 0.017, ax) * smooth(1.306, 1.298, y) * smooth(1.262, 1.27, y);
  if (kind === 4) return front * (chin * 0.009 + lip * 0.0045);
  if (kind === 5) {
    // from the sideburns along the jaw to under the chin, off the cheeks
    const top = 1.306 + 0.052 * smooth(0.035, 0.088, ax);
    return (smooth(top + 0.004, top - 0.006, y) * smooth(-0.022, 0.0, z) * smooth(1.262, 1.272, y) * 0.0085 + front * lip * 0.0075) * (1 - 0.9 * gauss(ax, 0.02) * gauss(y - 1.3125, 0.0055));
  }
  return 0;
}

/** A point of the head's skin: `a` round from straight ahead (+ the avatar's left), `y` up; `plain` leaves the features out (hair sits on it) */
export function headPoint(a: number, y: number, look: AvatarLookSpec, style: AvatarStyle, out: THREE.Vector3, plain = false): THREE.Vector3 {
  const girl = style === 'girl' ? 1 : style === 'neutral' ? 0.5 : 0;
  // a softer, narrower jaw for a girl; a squarer one for a boy
  const jaw = smooth(1.345, 1.285, y);
  const hw = table(HEAD, y, 1) * (1 - 0.075 * girl * jaw + 0.085 * (1 - girl) * jaw);
  const s = Math.sin(a);
  const c = Math.cos(a);
  const e = 2 / 2.25;
  const depth = c > 0 ? table(HEAD, y, 2) : -table(HEAD, y, 3);
  out.set(hw * Math.sign(s) * Math.abs(s) ** e, y, depth * Math.sign(c) * Math.abs(c) ** e);
  if (plain || c <= 0) return out;
  const ax = Math.abs(out.x);
  const [bridge, tip, wide, at] = NOSES[look.nose] ?? NOSES[0];
  // nose: a ridge from between the brows to the tip, then sharply back to the lip, with a hint of the wings
  const down = smooth(1.398, at + 0.002, y);
  const under = smooth(at - 0.0145, at - 0.003, y);
  out.z += lerp(bridge, tip, down * down) * smooth(1.402, 1.386, y) * under * gauss(ax, lerp(0.0062, wide * 0.72, down));
  out.z += 0.006 * gauss(ax - wide, 0.0052) * gauss(y - at + 0.004, 0.0065);
  // the brow's edge, the hollows of the eyes, cheeks, lips and chin
  out.z += 0.0032 * gauss(y - 1.403, 0.008) * smooth(0.075, 0.03, ax) * (1 - 0.6 * girl);
  out.z -= 0.0062 * gauss(ax - FACE.eyeX, 0.017) * gauss(y - FACE.eyeY - 0.001, 0.0105);
  out.z += 0.0042 * gauss(ax - 0.05, 0.02) * gauss(y - 1.345, 0.016);
  out.z += 0.0042 * gauss(ax, 0.017) * gauss(y - FACE.mouthY, 0.0085);
  out.z -= 0.003 * gauss(ax, 0.02) * gauss(y - 1.2985, 0.004);
  out.z += (0.0055 - 0.0025 * girl) * gauss(ax, 0.017) * gauss(y - 1.284, 0.0085);
  const hairy = beardAt(look.beard, out.x, y, out.z);
  if (hairy) {
    // out from the middle of the head
    const l = Math.hypot(out.x, out.z);
    out.x += (out.x / l) * hairy;
    out.z += (out.z / l) * hairy;
  }
  return out;
}

/** The part of the head strip a point of the face paints on (0..1 across): found by halving, as the strip's angle has no easy inverse */
export function faceU(x: number, y: number): number {
  const p = v3();
  const look = { nose: 0, beard: 0 } as AvatarLookSpec;
  let lo = 0.5;
  let hi = 0.8;
  const ax = Math.abs(x);
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    if (headPoint(headAngle(m), y, look, 'neutral', p, true).x < ax) lo = m;
    else hi = m;
  }
  return x < 0 ? 1 - lo : lo;
}

function addHead(s: Sculpt, q: BodyRequest): void {
  const cols = q.far ? 22 : 36;
  const ys = q.far
    ? [1.503, 1.494, 1.47, 1.436, 1.402, 1.388, 1.372, 1.356, 1.3435, 1.333, 1.322, 1.31, 1.298, 1.284, 1.27, 1.262]
    : [1.503, 1.497, 1.483, 1.462, 1.438, 1.416, 1.404, 1.394, 1.385, 1.376, 1.367, 1.358, 1.35, 1.343, 1.337, 1.331, 1.325, 1.318, 1.311, 1.304, 1.297, 1.29, 1.281, 1.271, 1.262];
  const p = v3();
  s.grid(ys.length - 1, cols, true, RECT.head, KIND.plain, (i, j) => {
    const u = j / cols;
    const y = ys[i];
    headPoint(headAngle(u), y, q.look, q.style, p);
    // shade under the jaw and in the hollows of the eyes
    const tone = lerp(0.74, 1, smooth(1.268, 1.29, y)) * (1 - 0.1 * gauss(Math.abs(p.x) - 0.03, 0.012) * gauss(y - 1.384, 0.008));
    return { x: p.x, y: p.y, z: p.z, u, v: headV(y), tone, weights: only(B.head) };
  });
  // ears: a flattened shell each side, tipped back, its rim lit and its hollow dark
  const skin = rgb(SKIN_TONES[q.look.skin][0]);
  const n = q.far ? 7 : 10;
  for (const side of [-1, 1] as const) {
    const rings: Array<readonly [number, number, number]> = [[-0.004, 0.8, 1], [0.006, 1, 1], [0.0115, 0.82, 1.06], [0.0085, 0.56, 0.72], [0.0065, 0.2, 0.62]];
    s.grid(rings.length - 1, n, true, RECT.white, KIND.plain, (i, j) => {
      const [outward, k, shade] = rings[i];
      const t = (j / n) * Math.PI * 2;
      const h = 0.0265 * k * Math.sin(t);
      const w = 0.0145 * k * Math.cos(t) * (1 + 0.28 * Math.sin(t));
      return {
        x: side * (0.0895 + outward + 0.004 * smooth(0.005, -0.01, w)), y: 1.3615 + h, z: -0.009 - w - h * -0.18 - 0.35 * outward,
        u: 0.5, v: 0.5, tone: [skin[0] * shade, skin[1] * shade * 0.96, skin[2] * shade * 0.94], weights: only(B.head),
      };
    });
  }
  // neck: up into the head, down into the collar
  const girl = q.style === 'girl' ? 0.86 : q.style === 'neutral' ? 0.93 : 1;
  s.tube(
    [[1.3, 0.046, 0.05, 0.004], [1.27, 0.047, 0.05, 0], [1.245, 0.048, 0.051, -0.004], [1.215, 0.053, 0.054, -0.008], [1.185, 0.062, 0.056, -0.012]].map(([y, hw, hd, z]) => ({ c: v3(0, y, z), a: X, b: Z, hw: hw * girl, hd: hd * girl })),
    q.far ? 10 : 16, RECT.skin, KIND.plain,
    (_, i) => (i === 0 ? only(B.head) : i === 1 ? [[B.head, 0.6], [B.neck, 0.4]] : i === 2 ? [[B.neck, 0.8], [B.chest, 0.2]] : only(B.chest)),
    (i, t) => [0.6, 0.66, 0.8, 0.94, 0.9][i] * (1 - 0.1 * Math.max(0, Math.sin(t)) * (i < 2 ? 1 : 0))
  );
}

// ---- hair
/** The hairline on the skull: [angle from straight ahead, height]. The sideburn in front of the ear, over it, then the nape */
const LINE: ReadonlyArray<readonly [number, number]> = [[0, 1.4445], [0.5, 1.4435], [0.85, 1.434], [1.12, 1.412], [1.32, 1.374], [1.45, 1.368], [1.56, 1.39], [1.86, 1.391], [2.1, 1.355], [2.5, 1.318], [Math.PI, 1.31]];

/** Hair drawn back into a ponytail, a braid or a bun: the hairline arches, high over the middle of the brow and low at the temples (paint.ts paints the scalp under it as high) */
export const tiedBack = (hair: number): boolean => hair === 6 || hair === 7 || hair === 9;
export const tiedRise = (a: number): number => 0.012 * gauss(a, 0.24);
const arch = (a: number) => tiedRise(a) - 0.021 * gauss(side(a) - 0.82, 0.25);

interface Style {
  /** how far the hair stands off the skull: angle from the front (signed), 0 at the crown to 1 at the hairline */
  thick(a: number, s: number): number;
  /** the hairline moved up (+) or down at this angle */
  line?(a: number): number;
  /** pushes a point after it stands off (a quiff goes up and forward) */
  push?(p: THREE.Vector3, a: number, s: number): void;
}
const side = (a: number) => Math.abs(a);
/** 1 in front, 0 behind, by the angle */
const front = (a: number) => smooth(1.7, 0.4, side(a));
const bump = (a: number, s: number, k: number) => Math.sin(a * k + s * 3.1) * Math.sin(s * k * 1.6 + a * 2.3);
const HAIRS: readonly Style[] = [
  // fade: short and textured on top, brushed up a little in front; the sides are painted on the skin (paint.ts)
  { thick: (a, s) => lerp(0.02, 0.006, smooth(0.45, 1, s)) + 0.008 * front(a) * smooth(0.2, 0.75, s) + 0.0025 * bump(a, s, 9), line: (a) => 0.05 * smooth(0.72, 1.2, side(a)) + 0.022 * smooth(1.9, 2.6, side(a)) + 0.0028 * Math.sin(a * 19), push: (p, a, s) => { p.y += 0.007 * front(a) * smooth(0.55, 0.95, s); } },
  // curls: a full messy mop
  { thick: (a, s) => (0.031 + 0.013 * bump(a, s, 6.5) + 0.007 * bump(a + 1.3, s, 11)) * lerp(1, 0.4, smooth(0.6, 1, s) * (1 - front(a))), line: (a) => (-0.012 + 0.009 * Math.sin(a * 11 + 0.7)) * front(a) },
  // side part: combed over from a parting on the avatar's left, lower over the other temple
  {
    thick: (a, s) => 0.0145 + 0.016 * smooth(0.75, -0.5, a) * front(a) * smooth(0.0, 0.6, s) - 0.012 * gauss(a - 0.62, 0.085) * smooth(0.12, 0.4, s) - 0.009 * smooth(0.55, 1, s) * (1 - front(a)),
    line: (a) => front(a) * (0.008 * smooth(0.2, 0.62, a) - 0.013 * smooth(0.3, -0.8, a) + 0.0022 * Math.sin(a * 16)),
    push: (p, a, s) => { const k = front(a) * smooth(0.5, 0.95, s); p.y += 0.009 * k * smooth(-0.9, 0.35, a) * smooth(0.95, 0.55, a); p.x -= 0.006 * k; },
  },
  // slick: combed straight back, close to the skull, the hairline a little higher at the temples
  { thick: (a, s) => 0.0105 + 0.009 * front(a) * smooth(1.02, 0.5, s) + 0.0016 * Math.sin(a * 17), line: (a) => 0.006 * front(a) + 0.011 * gauss(side(a) - 0.68, 0.2) },
  // quiff: high in front, the sides short
  {
    thick: (a, s) => lerp(0.018, 0.005, smooth(0.5, 1, s + 0.12 * (1 - front(a)))) + 0.026 * smooth(0.95, 0.15, side(a)) * smooth(0.25, 0.8, s) * smooth(1.12, 0.86, s) + 0.0018 * Math.sin(a * 21),
    line: (a) => 0.034 * smooth(0.95, 1.3, side(a)) * smooth(2.7, 1.9, side(a)) + 0.018 * smooth(1.9, 2.6, side(a)) + 0.0026 * Math.sin(a * 17) * front(a) + 0.006 * gauss(side(a) - 0.7, 0.16),
    push: (p, a, s) => { const k = smooth(0.95, 0.1, side(a)) * smooth(0.35, 0.85, s) * smooth(1.1, 0.9, s); p.y += 0.014 * k; p.z += 0.005 * k; p.x -= 0.006 * k; },
  },
  // buzz
  { thick: () => 0.0034, line: (a) => 0.03 * smooth(1.0, 1.35, side(a)) + 0.004 * gauss(side(a) - 0.7, 0.18) },
  // ponytail: pulled back smooth
  { thick: (a, s) => 0.0095 + 0.004 * smooth(2.0, 2.9, side(a)) * smooth(0.9, 0.4, s) + 0.0012 * Math.sin(a * 19), line: arch },
  // braid: a middle parting, the hair drawn down and back over the temples
  { thick: (a, s) => 0.0125 - 0.0085 * gauss(a, 0.055) * smooth(0.08, 0.3, s) + 0.0012 * Math.sin(a * 15), line: arch },
  // open and wavy: a middle parting, full at the sides
  { thick: (a, s) => 0.018 - 0.013 * gauss(a, 0.06) * smooth(0.08, 0.3, s) + 0.012 * smooth(0.5, 1.3, side(a)) * smooth(0.35, 0.9, s) + 0.003 * Math.sin(s * 9 + a * 2), line: (a) => 0.008 * gauss(a, 0.26) - 0.012 * gauss(side(a) - 0.72, 0.18) - 0.05 * smooth(0.75, 1.15, side(a)) },
  // bun
  { thick: (a) => 0.01 + 0.0012 * Math.sin(a * 19), line: arch },
  // bob: a side sweep over the brow
  { thick: (a, s) => 0.019 - 0.012 * gauss(a - 0.45, 0.06) * smooth(0.08, 0.3, s) + 0.01 * smooth(0.6, 1.4, side(a)) * smooth(0.4, 1, s), line: (a) => -0.02 * front(a) * smooth(0.5, -0.5, a) + 0.004 * gauss(a - 0.5, 0.15) - 0.05 * smooth(0.8, 1.15, side(a)) },
  // long and straight, with a fringe
  { thick: (a, s) => 0.0175 + 0.006 * smooth(0.6, 1.3, side(a)) * smooth(0.4, 0.9, s) + 0.0012 * Math.sin(a * 23), line: (a) => (-0.034 + 0.0022 * Math.sin(a * 27)) * smooth(0.95, 0.7, side(a)) - 0.05 * smooth(0.85, 1.15, side(a)) },
];

const CENTRE = v3(0, 1.385, 0);
function hairVertex(p: THREE.Vector3, strand: number, along: number, tone: Vertex['tone'], weights: Weights): Vertex {
  // the strip of strands, there and back again
  const k = strand - Math.floor(strand);
  return { x: p.x, y: p.y, z: p.z, u: 0.06 + 0.88 * (k < 0.5 ? k * 2 : 2 - k * 2), v: clamp(along, 0.02, 0.98), tone, weights };
}

function addHair(s: Sculpt, q: BodyRequest): void {
  const style = HAIRS[q.look.hair] ?? HAIRS[0];
  const crown = style.thick(1.4, 0);
  const falling = q.look.hair === 8 || q.look.hair === 10 || q.look.hair === 11;
  const cols = q.far ? 20 : 34;
  const rows = q.far ? 7 : 11;
  const p = v3();
  const under = q.hat !== 'none';
  s.grid(rows + 1, cols, true, RECT.hair, KIND.plain, (i, j) => {
    const u = j / cols;
    const a = headAngle(u);
    const k = Math.min(1, i / rows);
    const line = table(LINE, side(a), 1) + (style.line?.(a) ?? 0);
    const y = 1.503 - (1.503 - line) * lerp(k * k, k, 0.35);
    headPoint(a, y, q.look, q.style, p, true);
    let t = lerp(crown, style.thick(a, k), smooth(0, 0.22, k));
    // hair that falls past the nape tucks its cap in under the fall
    if (falling) t *= lerp(1, smooth(0.98, 0.5, k), smooth(1.35, 1.75, side(a)));
    // a cap or the Santa hat presses it flat above the band
    if (under) t = Math.min(t, lerp(0.02, 0.0035, smooth(1.405, 1.425, y)));
    if (i > rows) t = -0.006;
    else if (i === rows) t *= 0.55;
    p.sub(CENTRE);
    const l = p.length() || 1;
    p.multiplyScalar((l + t) / l).add(CENTRE);
    if (!under && i <= rows) style.push?.(p, a, k);
    const tone = lerp(1, falling ? 0.94 : 0.76, smooth(0.6, 1, k)) * lerp(0.92, 1.06, front(a));
    return hairVertex(p, (a / Math.PI) * 5, k, tone, only(B.head));
  });

  const lock = (pts: ReadonlyArray<readonly [number, number, number, number, number]>, seg: number, bone: (i: number, p: THREE.Vector3) => Weights, lump: (i: number) => number = () => 1, twist = 0) => {
    // [x, y, z, half width, half depth] down the strand
    const at = pts.map(([x, y, z]) => v3(x, y, z));
    s.tube(
      pts.map(([, , , hw, hd], i) => {
        const along = at[Math.min(at.length - 1, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize();
        const b = Z.clone().addScaledVector(along, -along.z).normalize();
        const a = new THREE.Vector3().crossVectors(b, along).normalize();
        if (twist) {
          a.applyAxisAngle(along, twist * i);
          b.applyAxisAngle(along, twist * i);
        }
        return { c: at[i], a, b, hw: hw * lump(i), hd: hd * lump(i), e: 2, v: 0.06 + 0.88 * (i / (pts.length - 1)) };
      }),
      seg, { ...RECT.hair }, KIND.plain, (pt, i) => bone(i, pt), (i, t) => lerp(0.98, 0.76, i / pts.length) * (1 - 0.14 * Math.max(0, Math.sin(t))), [true, true], false, Math.max(2, seg >> 2)
    );
  };
  const falls = (_: number, pt: THREE.Vector3): Weights => {
    const k = smooth(1.31, 1.17, pt.y);
    return k <= 0 ? only(B.head) : [[B.head, 1 - k * 0.8], [B.chest, k * 0.8]];
  };
  const swings = (n: number) => (i: number): Weights => [[B.tail, smooth(0, 1.6, i)], [B.head, 1 - smooth(0, 1.6, i) + (n < 0 ? 1 : 0)]];
  const seg = q.far ? 7 : 11;
  const [tx, ty, tz] = TAIL_AT.toArray();
  const kind = q.look.hair;
  if (kind === 6) {
    lock([[tx, ty - 0.004, tz + 0.012, 0.018, 0.018], [tx, ty + 0.008, tz - 0.018, 0.021, 0.021], [tx, ty - 0.012, tz - 0.048, 0.031, 0.026], [tx, ty - 0.07, tz - 0.062, 0.036, 0.028], [tx, ty - 0.14, tz - 0.058, 0.034, 0.026], [tx, ty - 0.21, tz - 0.046, 0.026, 0.02], [tx, ty - 0.265, tz - 0.036, 0.01, 0.008]], seg, swings(0));
  } else if (kind === 7) {
    const n = q.far ? 9 : 17;
    lock(
      Array.from({ length: n }, (_, i) => {
        const k = i / (n - 1);
        return [0, lerp(1.335, 0.985, k), -0.088 - 0.052 * smooth(0, 0.3, k) + 0.008 * k, lerp(0.027, 0.017, k), lerp(0.021, 0.014, k)] as const;
      }),
      q.far ? 6 : 8, falls, (i) => (i === n - 1 ? 0.35 : i === n - 3 ? 0.62 : 0.84 + 0.3 * (i % 2)), 0
    );
  } else if (kind === 8 || kind === 11) {
    const wave = (i: number) => (kind === 8 ? 0.008 * Math.sin(i * 1.7) : 0);
    const end = kind === 8 ? 1.055 : 1.0;
    // the mass behind the neck and over the shoulder blades
    const n = q.far ? 8 : 13;
    lock(
      Array.from({ length: n }, (_, i) => {
        const k = i / (n - 1);
        // it comes out from under the cap of hair, then hangs clear of the back
        const y = lerp(1.435, end, k);
        const outFrom = smooth(1.435, 1.372, y);
        return [0, y, -0.056 - 0.068 * smooth(1.36, 1.2, y) + wave(i) * 0.4 * outFrom, (lerp(0.07, 0.101, outFrom) + 0.011 * Math.sin(k * Math.PI) + wave(i) * outFrom) * (k === 1 ? 0.72 : 1), (lerp(0.036, 0.071, outFrom) - 0.038 * smooth(1.35, 1.2, y)) * (k === 1 ? 0.6 : 1)] as const;
      }),
      q.far ? 10 : 16, falls
    );
    // a lock in front of each shoulder
    for (const d of [-1, 1] as const)
      lock(
        [[d * 0.088, 1.4, 0.026, 0.012, 0.03], [d * (0.097 + wave(1)), 1.345, 0.034, 0.015, 0.031], [d * (0.094 + wave(2)), 1.285, 0.045, 0.018, 0.028], [d * (0.088 + wave(3)), 1.225, 0.066, 0.021, 0.022], [d * (0.083 + wave(4)), 1.165, 0.096, 0.021, 0.017], [d * (0.078 + wave(5)), kind === 8 ? 1.1 : 1.075, 0.118, 0.017, 0.013], [d * 0.075, kind === 8 ? 1.06 : 1.03, 0.122, 0.006, 0.006]],
        q.far ? 6 : 9, falls
      );
  } else if (kind === 9) {
    const [by, bz, r] = [1.482, -0.093, 0.046];
    const n = q.far ? 5 : 8;
    s.grid(n, seg, true, RECT.hair, KIND.plain, (i, j) => {
      const t = (i / n) * Math.PI;
      const a = (j / seg) * Math.PI * 2;
      const k = r * (1 + 0.05 * Math.sin(a * 3 + t * 5));
      p.set(k * Math.sin(t) * Math.cos(a), k * 0.86 * Math.cos(t), k * Math.sin(t) * Math.sin(a)).applyAxisAngle(X, -0.7);
      return hairVertex(v3(p.x, by + p.y, bz + p.z), (a / Math.PI) * 2.5 + t, i / n, lerp(1.04, 0.74, i / n), only(B.head));
    });
  } else if (kind === 10) {
    // the bob's own weight: round behind the jaw, open to the face
    s.tube(
      [[1.41, 0.1, 0.018, -0.108], [1.37, 0.109, 0.022, -0.112], [1.33, 0.114, 0.028, -0.11], [1.297, 0.112, 0.032, -0.1], [1.276, 0.1, 0.026, -0.088]].map(([y, hw, f, b], i) => ({ c: v3(0, y, 0), a: X, b: Z, hw, hd: f, back: -b, e: 2.7, v: 0.3 + i * 0.16 })),
      q.far ? 14 : 22, { ...RECT.hair }, KIND.plain, () => only(B.head), (i) => lerp(1, 0.76, i / 4), [false, true], false, 5
    );
  }
}

// ---- the torso
/** [height, half width, front z, back z], collar to crotch */
const BOY: ReadonlyArray<readonly [number, number, number, number]> = [
  [1.24, 0.056, 0.046, -0.058], [1.222, 0.074, 0.05, -0.068], [1.204, 0.108, 0.056, -0.079], [1.186, 0.142, 0.063, -0.088], [1.166, 0.158, 0.074, -0.096], [1.13, 0.162, 0.089, -0.105],
  [1.08, 0.165, 0.101, -0.109], [1.03, 0.161, 0.105, -0.107], [0.97, 0.152, 0.103, -0.099], [0.9, 0.143, 0.099, -0.092], [0.83, 0.138, 0.096, -0.089], [0.76, 0.138, 0.095, -0.095],
  [0.7, 0.143, 0.094, -0.105], [0.65, 0.147, 0.092, -0.108], [0.6, 0.145, 0.086, -0.1], [0.565, 0.12, 0.07, -0.08],
];
const GIRL: ReadonlyArray<readonly [number, number, number, number]> = [
  [1.24, 0.05, 0.042, -0.054], [1.222, 0.064, 0.046, -0.062], [1.204, 0.092, 0.05, -0.071], [1.186, 0.124, 0.056, -0.079], [1.166, 0.141, 0.066, -0.086], [1.13, 0.142, 0.087, -0.093],
  [1.08, 0.144, 0.112, -0.095], [1.03, 0.139, 0.114, -0.091], [0.97, 0.127, 0.097, -0.083], [0.9, 0.116, 0.087, -0.076], [0.83, 0.117, 0.085, -0.077], [0.76, 0.134, 0.088, -0.092],
  [0.7, 0.15, 0.09, -0.107], [0.65, 0.157, 0.089, -0.111], [0.6, 0.153, 0.084, -0.102], [0.565, 0.122, 0.07, -0.082],
];
/** The cloth over it: how far it stands off, by height, and where it ends. `flare` widens towards the hem */
interface Cut {
  hem: number;
  ease(y: number): number;
  flare: number;
  /** sleeve: off the arm at the shoulder and at its end, and where along the arm it ends (0 shoulder, 1 elbow, 2 wrist) */
  sleeve: readonly [number, number, number];
  /** trousers: off the leg at the thigh and at the ankle */
  leg: readonly [number, number];
}
const CUTS: readonly Cut[] = [
  // formal: tucked in under the belt, a little cloth resting over it
  { hem: 0.545, ease: (y) => 0.006 + 0.006 * gauss(y - 0.75, 0.035) - 0.004 * smooth(0.72, 0.7, y), flare: 0, sleeve: [0.007, 0.0085, 1.9], leg: [0.01, 0.0135] },
  // kurti over a churidar
  { hem: 0.37, ease: (y) => 0.006 + 0.004 * smooth(0.95, 0.75, y), flare: 0.036, sleeve: [0.006, 0.0095, 1.42], leg: [0.003, 0.0035] },
  // lab coat over a shirt: the coat is a second shell, below
  { hem: 0.545, ease: () => 0.005, flare: 0, sleeve: [0.013, 0.0155, 1.88], leg: [0.01, 0.0135] },
  // hoodie: soft and roomy, gathered at the hem
  { hem: 0.615, ease: (y) => 0.017 + 0.009 * gauss(y - 0.73, 0.05) - 0.003 * smooth(0.66, 0.635, y), flare: 0, sleeve: [0.016, 0.0185, 1.9], leg: [0.011, 0.0125] },
  // the oversized tee
  { hem: 0.575, ease: (y) => 0.012 + 0.012 * smooth(1.1, 0.68, y), flare: 0.006, sleeve: [0.015, 0.03, 0.9], leg: [0.013, 0.015] },
];
export const cutOf = (look: AvatarLookSpec): Cut => CUTS[look.outfit] ?? CUTS[0];

/** The torso's cloth at a height: half width, front and back */
export function torsoAt(y: number, look: AvatarLookSpec, style: AvatarStyle, extra = 0): readonly [number, number, number] {
  const cut = cutOf(look);
  const read = (col: number) => (style === 'boy' ? table(BOY, y, col) : style === 'girl' ? table(GIRL, y, col) : (table(BOY, y, col) + table(GIRL, y, col)) / 2);
  // a long hem hangs straight down from the hips instead of closing at the crotch
  const low = Math.max(y, cut.hem < 0.55 || extra > 0 ? 0.65 : 0.6);
  const hang = y < low;
  const at = (col: number) => (cut.hem > 0.54 && cut.hem < 0.55 && !extra ? read(col) : hang ? (style === 'boy' ? table(BOY, low, col) : style === 'girl' ? table(GIRL, low, col) : (table(BOY, low, col) + table(GIRL, low, col)) / 2) : read(col));
  const e = cut.ease(y) + extra + (cut.flare + (extra ? 0.03 : 0)) * smooth(0.72, 0.3, y);
  const collar = smooth(1.235, 1.2, y);
  return [at(1) + e * collar, at(2) + e * collar, at(3) - e * collar];
}
const TORSO_E = 2.5;
/** The front (+1) or back (-1) of the cloth at `x` across: gear lies on it */
export function torsoZ(x: number, y: number, face: 1 | -1, look: AvatarLookSpec, style: AvatarStyle, extra = 0): number {
  const [hw, f, b] = torsoAt(y, look, style, extra);
  const u = Math.min(0.98, Math.abs(x) / hw);
  return (face > 0 ? f : b) * (1 - u ** TORSO_E) ** (1 / TORSO_E);
}

/** The torso follows hips, spine and chest; a hem below the hips goes with the thighs */
function torsoWeights(p: THREE.Vector3): Weights {
  if (p.y > 0.76) {
    const k = smooth(0.8, 1.04, p.y);
    return [[B.spine, 1 - k], [B.chest, k]];
  }
  const up = smooth(0.62, 0.76, p.y);
  // the front of a hem is pushed by whichever thigh comes up; the back mostly hangs
  const low = smooth(0.665, 0.53, p.y) * lerp(0.8, 0.97, smooth(-0.05, 0.05, p.z));
  const left = smooth(-0.05, 0.05, p.x);
  const hips = 1 - up;
  return [[B.spine, up], [B.hips, hips * (1 - low)], [B.thighN, hips * low * (1 - left)], [B.thighP, hips * low * left]];
}
const torsoTone = (y: number, t: number): number => {
  const sideways = Math.abs(Math.cos(t));
  return (1 - 0.2 * smooth(0.75, 1, sideways) * gauss(y - 1.06, 0.07)) * (1 - 0.18 * smooth(0.62, 0.56, y)) * lerp(0.9, 1, smooth(1.235, 1.2, y));
};

/** The lab coat's opening, as the angle its edge stands from straight ahead: a V at the chest, nearly closed at the button, wider at the hem */
export const coatGap = (y: number): number => 0.17 + 0.42 * smooth(0.98, 1.2, y) + 0.2 * smooth(0.8, 0.45, y);

function addTorso(s: Sculpt, q: BodyRequest): void {
  const cut = cutOf(q.look);
  // the coat's white is painted on the shirt's strip as well: under the belt the trousers take over from it
  const coat = q.look.outfit === 2;
  const end = coat ? 0.688 : cut.hem;
  const seg = q.far ? 14 : 24;
  const ys = (q.far ? [1.24, 1.215, 1.19, 1.165, 1.12, 1.05, 0.96, 0.86, 0.77, 0.7, 0.64] : [1.24, 1.226, 1.21, 1.194, 1.178, 1.16, 1.125, 1.08, 1.03, 0.97, 0.9, 0.83, 0.77, 0.725, 0.69, 0.65]).filter((y) => y > end + 0.02 || (coat && y > end));
  for (let y = 0.6; y > end + 0.03; y -= q.far ? 0.09 : 0.055) ys.push(y);
  ys.push(end);
  const ring = (y: number, extra: number): Ring => {
    const [hw, f, b] = torsoAt(y, q.look, q.style, extra);
    return { c: v3(0, y, 0), a: X, b: Z, hw, hd: f, back: -b, e: TORSO_E, v: (TORSO_TOP - y) / TORSO_SPAN };
  };
  const tucked = cut.hem > 0.54 && cut.hem < 0.55;
  s.tube(ys.map((y) => ring(y, 0)), seg, RECT.torso, KIND.shirt, torsoWeights, (i, t) => torsoTone(ys[i], t), [false, tucked && !coat], true);
  if (coat) {
    const seat = [end, 0.65, 0.6, cut.hem];
    s.tube(seat.map((y) => ({ ...ring(y, 0), v: 0.08 + 0.02 * (0.72 - y) })), seg, RECT.leg, KIND.plain, torsoWeights, (i, t) => torsoTone(seat[i], t) * 0.94, [false, true]);
  } else if (!tucked) {
    // the seat of the trousers inside an open hem
    const inner = [0.72, 0.65, 0.6, 0.555];
    s.tube(inner.map((y) => ({ c: v3(0, y, 0), a: X, b: Z, hw: table(q.style === 'girl' ? GIRL : BOY, y, 1) * 0.97, hd: table(BOY, y, 2) * 0.97, back: 0.1 * (y < 0.58 ? 0.82 : 0.98), e: TORSO_E, v: 0.08 + 0.02 * (0.72 - y) })), seg >> 1, RECT.leg, KIND.plain, torsoWeights, (i) => [0.7, 0.75, 0.7, 0.6][i], [false, true]);
  }

  if (q.look.outfit === 2) {
    // the lab coat: a shell round the back and sides, open down the front
    const cols = q.far ? 14 : 24;
    const rows = [1.222, 1.2, 1.18, 1.155, 1.11, 1.05, 0.98, 0.9, 0.82, 0.74, 0.66, 0.58, 0.5, 0.42].filter((_, i) => !q.far || i % 2 === 0 || i === 13);
    s.grid(rows.length - 1, cols, false, RECT.torso, KIND.plain, (i, j) => {
      const y = rows[i];
      const gap = coatGap(y);
      const t = lerp(gap, Math.PI * 2 - gap, j / cols);
      // (its front panels stand clear of the thighs)
      const [hw, f, b] = torsoAt(y, q.look, q.style, 0.0125 + 0.002 * Math.sin(t * 5) * smooth(0.8, 0.5, y) + 0.024 * smooth(0.2, 0.7, Math.cos(t)) * smooth(0.74, 0.6, y));
      const e = 2 / TORSO_E;
      const sn = Math.sin(t);
      const cs = Math.cos(t);
      const p = v3(hw * Math.sign(sn) * Math.abs(sn) ** e, y, (cs > 0 ? f : -b) * Math.sign(cs) * Math.abs(cs) ** e);
      const u = 0.5 + t / (Math.PI * 2);
      return { x: p.x, y, z: p.z, u: (u > 1 ? u - 1 : u) * 0.999, v: (TORSO_TOP - y) / TORSO_SPAN, tone: torsoTone(y, Math.PI / 2 - t), weights: torsoWeights(p) };
    });
  }
  if (q.look.outfit === 3) {
    // the hood, folded down behind the neck: a thick roll from one collarbone round the back to the other
    const n = q.far ? 8 : 14;
    const rings: Ring[] = Array.from({ length: n + 1 }, (_, i) => {
      const t = lerp(-2.5, 2.5, i / n);
      const back = smooth(1.2, 3, Math.PI - Math.abs(t));
      const c = v3(Math.sin(t) * -0.078, 1.212 + 0.012 * back - 0.02 * smooth(2.0, 2.5, Math.abs(t)), -Math.cos(t) * (0.082 + 0.014 * back) - 0.004);
      const along = v3(-Math.cos(t), 0, Math.sin(t)).normalize();
      const a = new THREE.Vector3().crossVectors(Y, along).normalize();
      return { c, a, b: Y, hw: lerp(0.016, 0.034, back), hd: lerp(0.018, 0.036, back) * (i === 0 || i === n ? 0.5 : 1), e: 2, v: 0.12 + 0.02 * (i / n) };
    });
    s.tube(rings, q.far ? 6 : 9, { ...RECT.torso, x: RECT.torso.x + 20, w: 60 }, KIND.shirt, () => only(B.chest), (_, t) => 0.86 + 0.14 * Math.sin(t), [true, true]);
  }
  if (q.look.outfit === 0 || q.look.outfit === 2) {
    // the shirt's collar: a band round the neck, folded out, open in front
    const cols = q.far ? 10 : 18;
    s.grid(2, cols, false, RECT.torso, KIND.shirt, (i, j) => {
      const t = lerp(0.3, Math.PI * 2 - 0.3, j / cols);
      const f = smooth(0.9, 0.3, Math.min(t, Math.PI * 2 - t));
      const k = q.style === 'girl' ? 0.89 : 1;
      const r = [0.0575, 0.0605, 0.079][i] * k;
      const y = [1.222, 1.2475 - 0.012 * f, 1.2125 - 0.02 * f][i];
      return { x: Math.sin(t) * r * (1 - 0.1 * f), y, z: Math.cos(t) * r * (i === 2 ? 1.02 : 0.96) - 0.006 + 0.004 * f * i, u: 0.04 + 0.05 * (j / cols), v: 0.075 + 0.015 * i, tone: [0.82, 1.06, 0.98][i], weights: only(B.chest) };
    });
  }
}

// ---- arms and hands
/** [along: 0 the shoulder, 1 the elbow, 2 the wrist; half width, half depth] */
const ARM: ReadonlyArray<readonly [number, number, number]> = [[-0.06, 0.012, 0.016], [-0.05, 0.024, 0.03], [-0.025, 0.035, 0.041], [0.01, 0.041, 0.047], [0.06, 0.045, 0.051], [0.18, 0.046, 0.051], [0.4, 0.0415, 0.0455], [0.7, 0.037, 0.041], [0.95, 0.034, 0.0375], [1.05, 0.0345, 0.0375], [1.25, 0.0355, 0.0375], [1.55, 0.03, 0.0335], [1.85, 0.0235, 0.029], [2, 0.021, 0.0275]];
const slim = (style: AvatarStyle) => (style === 'girl' ? 0.84 : style === 'neutral' ? 0.92 : 1);

function addArm(s: Sculpt, q: BodyRequest, d: -1 | 1): void {
  const J = joints().pos;
  const [upper, fore, hand] = d < 0 ? [B.armN, B.foreN, B.handN] : [B.armP, B.foreP, B.handP];
  const [S, E, W] = [J[upper], J[fore], J[hand]];
  const [ease0, ease1, end] = cutOf(q.look).sleeve;
  const thin = slim(q.style);
  const upDir = E.clone().sub(S).normalize();
  const lowDir = W.clone().sub(E).normalize();
  const at = (t: number) => (t <= 1 ? S.clone().lerp(E, t) : E.clone().lerp(W, t - 1)).add(v3(-d * 0.013 * (1 - thin) * 5 * smooth(1.2, -0.1, t) * 0.9 - d * 0.02 * smooth(0.08, -0.06, t), 0, 0));
    const ts = (q.far ? [-0.06, -0.04, 0.01, 0.1, 0.3, 0.6, 0.88, 1, 1.12, 1.4, 1.7, 2] : [-0.06, -0.05, -0.025, 0.01, 0.06, 0.18, 0.36, 0.58, 0.78, 0.92, 1, 1.08, 1.22, 1.42, 1.62, 1.8, 2]).filter((t) => Math.abs(t - end) > 0.06);
    const rows: Array<readonly [number, number]> = ts.filter((t) => t < end).map((t) => [t, lerp(ease0, ease1, Math.max(0, t / end))]);
    // the cuff: a step from the cloth down to the skin inside it
    rows.push([end - 0.012, ease1 + (q.look.outfit === 3 ? -0.006 : 0.0005)], [end, ease1 - 0.0015 - (q.look.outfit === 3 ? 0.005 : 0)], [end + 0.0001, 0.0002]);
    for (const t of ts) if (t > end) rows.push([t, 0]);
    // cloth that hangs: a loose sleeve bunches a little at the elbow
    const bunch = (t: number) => (t < end ? 0.0035 * gauss(t - 1.02, 0.12) * (ease1 / 0.01) : 0);
    const rings = rows.map(([t, e]): Ring => {
      const dir = upDir.clone().lerp(lowDir, smooth(0.8, 1.2, t)).normalize();
      const a = v3(d, 0, 0).addScaledVector(dir, -dir.x * d).normalize();
      const b = new THREE.Vector3().crossVectors(a, dir).normalize();
      if (b.z < 0) b.negate();
      const cap = smooth(-0.06, 0.3, t);
      const k = e > 0.0003 ? e * lerp(0.3, 1, cap) + bunch(t) : 0;
      return { c: at(t), a, b, hw: table(ARM, t, 1) * thin + k, hd: table(ARM, t, 2) * thin + k, e: 2.1, v: (t - ARM_T[0]) / (ARM_T[1] - ARM_T[0]), kind: t > end ? KIND.plain : KIND.shirt };
    });
    s.tube(
      rings, q.far ? 8 : 12, RECT.arm, KIND.shirt,
      (p, i) => {
        const t = rows[i][0];
        if (t < 0.16) {
          // the shoulder's top and armpit give with the chest
          const k = smooth(-0.06, 0.14, t) * 0.7 + 0.3;
          const inside = smooth(0.0, 0.03, (S.x - p.x) * d) * 0.25;
          return [[upper, k - inside], [B.chest, 1 - k + inside]];
        }
        if (t < 1.5) {
          const k = smooth(0.84, 1.16, t);
          return [[upper, 1 - k], [fore, k]];
        }
        const k = smooth(1.78, 2.04, t) * 0.7;
        return [[fore, 1 - k], [hand, k]];
      },
      (i, a) => {
        const t = rows[i][0];
        const inner = Math.max(0, -Math.cos(a));
        return (1 - 0.24 * inner * smooth(0.95, 0.1, t)) * (i > 0 && rows[i][1] <= 0.0003 && t < end + 0.01 ? 0.62 : 1);
      },
      [true, false], d < 0
    );
  // the hand: a palm with a mitt of three fingers, the index finger and the thumb each on their own
  const F = handFrame();
  const m = (v: THREE.Vector3) => v3(v.x * d, v.y, v.z);
  const [along, across, back] = [m(F.along), m(F.across), m(F.back)];
  const [fing, index] = d < 0 ? [B.fingN, B.indexN] : [B.fingP, B.indexP];
  const skin = rgb(SKIN_TONES[q.look.skin][0]);
  const k = lerp(0.9, 1, (thin - 0.84) / 0.16);
  const piece = (from: THREE.Vector3, dir: THREE.Vector3, rows: ReadonlyArray<readonly [number, number, number, number]>, seg: number, w: (i: number) => Weights, e = 2.6) => {
    // [along, half thickness, half width, shift across]
    const wide = across.clone().addScaledVector(dir, -across.dot(dir)).normalize();
    const thick = new THREE.Vector3().crossVectors(wide, dir).normalize();
    s.tube(
      rows.map(([t, h, half, shift]) => ({ c: from.clone().addScaledVector(dir, t * k).addScaledVector(wide, shift * k), a: thick, b: wide, hw: h * k, hd: half * k, e })),
      seg, RECT.white, KIND.plain, (_, i) => w(i),
      (i, a) => { const f = (1 - 0.08 * Math.max(0, -Math.cos(a) * d)) * (i === rows.length - 1 ? 1.06 : 1); return [skin[0] * f, skin[1] * f * 0.98, skin[2] * f * 0.97]; }, [false, true]
    );
  };
  const [seg, fseg] = q.far ? [6, 5] : [10, 7];
  piece(W, along, [[-0.016, 0.0195, 0.0255, 0], [0.012, 0.0185, 0.0275, 0.001], [0.042, 0.0165, 0.0345, 0.002], [0.066, 0.0145, 0.037, 0.0015], [0.083, 0.0125, 0.0355, 0.001]], seg, (i) => (i === 0 ? [[fore, 0.6], [hand, 0.4]] : only(hand)));
  piece(J[fing], along, [[-0.008, 0.0125, 0.0265, -0.0035], [0.022, 0.0118, 0.026, -0.0035], [0.05, 0.0105, 0.0235, -0.0035], [0.072, 0.0075, 0.0175, -0.002]], seg, (i) => (i === 0 ? [[hand, 0.5], [fing, 0.5]] : only(fing)), 3);
  piece(J[index], along, [[-0.008, 0.0108, 0.0098, 0], [0.026, 0.0098, 0.0092, 0], [0.056, 0.0088, 0.0084, 0], [0.078, 0.006, 0.006, 0]], fseg, (i) => (i === 0 ? [[hand, 0.5], [index, 0.5]] : only(index)), 2.1);
  const thumb = W.clone().addScaledVector(along, 0.018).addScaledVector(across, 0.021).addScaledVector(back, -0.004);
  piece(thumb, along.clone().multiplyScalar(0.9).addScaledVector(across, 0.34).addScaledVector(back, -0.34).normalize(), [[-0.012, 0.012, 0.013, 0], [0.016, 0.0122, 0.0125, 0], [0.04, 0.0105, 0.0105, 0], [0.06, 0.0065, 0.007, 0]], fseg, () => only(hand), 2.1);
}

// ---- legs and shoes
/** [along: 0 the hip, 1 the knee, 2 the ankle; half width, front, back] */
const LEG: ReadonlyArray<readonly [number, number, number, number]> = [[-0.1, 0.062, 0.08, 0.09], [0.1, 0.069, 0.084, 0.094], [0.35, 0.066, 0.079, 0.085], [0.7, 0.057, 0.067, 0.066], [0.92, 0.05, 0.061, 0.054], [1, 0.0495, 0.0595, 0.053], [1.12, 0.0465, 0.054, 0.056], [1.35, 0.046, 0.05, 0.064], [1.6, 0.041, 0.045, 0.057], [1.85, 0.034, 0.04, 0.043], [2.02, 0.032, 0.039, 0.04]];
/** [z from the ankle, half width, height of the upper] heel to toe */
const SHOE: ReadonlyArray<readonly [number, number, number]> = [[-0.066, 0.017, 0.045], [-0.059, 0.03, 0.068], [-0.036, 0.0365, 0.086], [-0.004, 0.038, 0.094], [0.03, 0.039, 0.08], [0.062, 0.0425, 0.06], [0.094, 0.045, 0.05], [0.124, 0.043, 0.045], [0.148, 0.034, 0.039], [0.163, 0.018, 0.029]];

function addLeg(s: Sculpt, q: BodyRequest, d: -1 | 1): void {
  const J = joints().pos;
  const [thigh, shin, foot, toe] = d < 0 ? [B.thighN, B.shinN, B.footN, B.toeN] : [B.thighP, B.shinP, B.footP, B.toeP];
  const [H, K, A] = [J[thigh], J[shin], J[foot]];
  const [e0, e1] = cutOf(q.look).leg;
  const thin = q.style === 'girl' ? 0.95 : q.style === 'neutral' ? 0.97 : 1;
  const churidar = q.look.outfit === 1;
  const ts = q.far ? [-0.1, 0.12, 0.45, 0.8, 1, 1.18, 1.5, 1.8, 2.02] : [-0.1, 0.05, 0.2, 0.4, 0.62, 0.8, 0.92, 1, 1.08, 1.2, 1.38, 1.58, 1.76, 1.9, 2.02];
  const at = (t: number) => (t <= 1 ? H.clone().lerp(K, t) : K.clone().lerp(A, t - 1));
  s.tube(
    ts.map((t) => {
      const e = lerp(e0 * lerp(0.35, 1, smooth(0, 0.45, t)), e1, smooth(0.2, 1.8, t));
      // trousers fall straight from the knee; a churidar gathers in small folds at the ankle
      const straight = churidar ? 0.0025 * Math.abs(Math.sin(t * 26)) * smooth(1.55, 1.75, t) : 0.0075 * smooth(1.35, 1.95, t);
      // under a hem that ends on the hips the thigh starts slimmer: it must not come through the cloth when it swings
      const under = q.look.outfit >= 3 ? lerp(0.87, 1, smooth(0.02, 0.42, t)) : churidar ? lerp(0.8, 1, smooth(0.12, 0.72, t)) : 1;
      return { c: at(t), a: X, b: Z, hw: table(LEG, t, 1) * thin * lerp(1, under, 0.4) + e + straight, hd: table(LEG, t, 2) * thin * under + e + straight, back: table(LEG, t, 3) * thin + e + straight * 0.8, e: 2.2, v: (t - LEG_T[0]) / (LEG_T[1] - LEG_T[0]) };
    }),
    q.far ? 9 : 14, RECT.leg, KIND.plain,
    (_, i) => {
      const t = ts[i];
      if (t < 0.4) {
        const k = lerp(0.62, 1, smooth(-0.05, 0.3, t));
        return [[thigh, k], [B.hips, 1 - k]];
      }
      const k = smooth(0.84, 1.16, t);
      return k > 0.999 && t > 1.9 ? [[shin, 0.82], [foot, 0.18]] : [[thigh, 1 - k], [shin, k]];
    },
    (i, a) => { const t = ts[i]; const inner = Math.max(0, -Math.cos(a) * d); return (1 - 0.3 * inner * smooth(1.2, 0, t)) * lerp(1, 0.9, smooth(1.7, 2, t)); },
    [false, true], d < 0
  );
  // the shoe, along the foot, turned out a little
  const yaw = d * 0.11;
  const dir = v3(Math.sin(yaw), 0, Math.cos(yaw));
  const wide = v3(Math.cos(yaw), 0, -Math.sin(yaw));
  const low = q.look.shoes === 2 ? 0.82 : 1;
  const grow = q.look.shoes === 1 ? 1.07 : q.look.shoes === 2 ? 0.98 : 1;
  const shoe = q.far ? SHOE.filter((_, i) => i % 2 === 0 || i === SHOE.length - 1) : SHOE;
  s.tube(
    shoe.map(([z, hw, h], i) => {
      const top = Math.max(0.026, h * low * (z < -0.045 ? 1 : 1));
      // a formal shoe's toe is long and slim, a sneaker's round and full
      const slimToe = q.look.shoes === 0 ? lerp(1, 0.86, smooth(0.08, 0.15, z)) : 1;
      return { c: A.clone().setY(top / 2).addScaledVector(dir, z * grow + (q.look.shoes === 0 && z > 0.1 ? 0.006 : 0)), a: wide, b: Y, hw: hw * slimToe * lerp(1, 0.94, (1 - thin) * 12), hd: top / 2, e: i === 0 || i === shoe.length - 1 ? 2.2 : 2.9, v: i / (shoe.length - 1) };
    }),
    q.far ? 8 : 12, RECT.shoe, KIND.plain,
    (p) => { const k = smooth(0.012, 0.05, p.z - 0.03); return [[foot, 1 - k], [toe, k]]; },
    (_, t) => lerp(0.8, 1, smooth(-1, 0.2, Math.sin(t))), [true, true]
  );
}

// ---- gear
/** Thin strap lying on the body: a flat ribbon along points, `wide` across */
function strap(s: Sculpt, pts: THREE.Vector3[], wide: number, colour: string, weights: (p: THREE.Vector3) => Weights, thick = 0.0032, across = X): void {
  const c = rgb(colour);
  s.tube(
    pts.map((p, i) => {
      const along = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      const a = across.clone().addScaledVector(along, -along.dot(across)).normalize();
      return { c: p, a, b: new THREE.Vector3().crossVectors(along, a).normalize(), hw: wide, hd: thick, e: 3 };
    }),
    4, RECT.white, KIND.plain, (p) => weights(p), (_, t) => { const k = 0.86 + 0.14 * Math.sin(t); return [c[0] * k, c[1] * k, c[2] * k]; }, [true, true]
  );
}
function box(s: Sculpt, c: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, hw: number, hh: number, deep: number, tone: readonly [number, number, number], weights: Weights, seg = 8, e = 7, rect: Rect = RECT.white, kind: number = KIND.plain): void {
  const n = new THREE.Vector3().crossVectors(a, b).normalize();
  s.tube([-deep / 2, deep / 2].map((t) => ({ c: c.clone().addScaledVector(n, t), a, b, hw, hd: hh, e })), seg, rect, kind, () => weights, () => tone, [true, true]);
}

/** The ID card: its middle, half width and half height; the lanyard's clip sits on its top edge */
export const ID_CARD = { y: 0.945, hw: 0.037, hh: 0.048 } as const;
const STRAP_GREEN = '#1f8a4c';
export const LANYARD_GOLD = '#e0aa2a';
export const PRESS_RED = '#b3173d';

function addGear(s: Sculpt, q: BodyRequest): void {
  const { look, style } = q;
  const coat = look.outfit === 2 ? 0.0125 : 0;
  const zAt = (x: number, y: number, f: 1 | -1) => torsoZ(x, y, f, look, style, coat);
  if (look.id) {
    // the strap from the sides of the neck to the clip, then the card, a breath off the cloth
    const colour = q.gold ? LANYARD_GOLD : STRAP_GREEN;
    const n = q.far ? 4 : 7;
    for (const d of [-1, 1] as const) {
      const w = q.style === 'girl' ? 0.9 : 1;
      const pts = [v3(0, 1.234, -0.0725 * w), v3(d * 0.045 * w, 1.234, -0.06 * w), v3(d * 0.07 * w, 1.231, -0.022), v3(d * 0.071 * w, 1.222, 0.026)];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const y = lerp(1.2, ID_CARD.y + ID_CARD.hh + 0.012, t);
        const x = d * lerp(0.058, 0.004, t ** 0.92);
        pts.push(v3(x, y, zAt(x, y, 1) + 0.005));
      }
      strap(s, pts, q.gold ? 0.0075 : 0.0068, colour, torsoWeights, 0.0026, d > 0 ? v3(0.8, 0.6, 0) : v3(0.8, -0.6, 0));
    }
    const top = ID_CARD.y + ID_CARD.hh;
    const zc = Math.max(zAt(0, ID_CARD.y, 1), zAt(ID_CARD.hw, ID_CARD.y, 1), zAt(0, top, 1)) + 0.0085;
    box(s, v3(0, top + 0.006, zc), X, Y, 0.0065, 0.009, 0.006, rgb(q.gold ? LANYARD_GOLD : '#c9ccd1'), torsoWeights(v3(0, top, 0)), 6, 4);
    const w = torsoWeights(v3(0, ID_CARD.y, 0));
    // the card's face, from its own cell of the atlas, and its thin edge behind
    box(s, v3(0, ID_CARD.y, zc - 0.002), X, Y, ID_CARD.hw, ID_CARD.hh, 0.003, [0.8, 0.82, 0.86], w, 8, 9);
    s.grid(1, 1, false, RECT.card, KIND.plain, (i, j) => ({ x: lerp(-ID_CARD.hw, ID_CARD.hw, j) * 0.985, y: ID_CARD.y + ID_CARD.hh * (1 - 2 * i) * 0.985, z: zc + 0.0008, u: j, v: i, tone: 1, weights: w }), [false, false], Z);
  }
  if (q.press) {
    const [x, y] = [0.082, 1.085];
    box(s, v3(x, y, zAt(x, y, 1) + 0.004), v3(0.96, 0, -0.28), Y, 0.024, 0.0165, 0.004, rgb(PRESS_RED), torsoWeights(v3(x, y, 0)));
    box(s, v3(x, y + 0.004, zAt(x, y, 1) + 0.0062), v3(0.96, 0, -0.28), Y, 0.0165, 0.004, 0.003, [0.9, 0.88, 0.84], torsoWeights(v3(x, y, 0)));
  }
  if (look.bag || q.pack) {
    // the bag on the back with its pocket, and a strap over each shoulder
    const main = rgb(q.pack ? '#39414d' : '#2c4a63');
    const back = Math.min(zAt(0, 1.08, -1), zAt(0, 0.95, -1));
    const zc = back - 0.05;
    const rows: ReadonlyArray<readonly [number, number, number]> = [[0.79, 0.085, 0.036], [0.8, 0.108, 0.05], [0.87, 0.117, 0.056], [1.0, 0.115, 0.055], [1.1, 0.106, 0.05], [1.155, 0.085, 0.04], [1.17, 0.05, 0.024]];
    const wt = (p: THREE.Vector3): Weights => { const k = smooth(0.8, 1.0, p.y); return [[B.spine, 1 - k], [B.chest, k]]; };
    s.tube(rows.map(([y, hw, hd]) => ({ c: v3(0, y, zc), a: X, b: Z, hw, hd, e: 3.4 })), q.far ? 10 : 16, RECT.white, KIND.plain, wt, (i, t) => { const k = lerp(0.72, 1.05, i / 6) * (Math.sin(t) > 0.4 ? 0.7 : 1); return [main[0] * k, main[1] * k, main[2] * k]; }, [true, true]);
    s.tube([[0.82, 0.076, 0.016], [0.83, 0.088, 0.024], [0.93, 0.09, 0.025], [0.962, 0.08, 0.016]].map(([y, hw, hd]) => ({ c: v3(0, y, zc - 0.05), a: X, b: Z, hw, hd, e: 3.2 })), q.far ? 8 : 12, RECT.white, KIND.plain, wt, (i) => { const k = [0.62, 0.8, 1.16, 1.3][i]; return [main[0] * k, main[1] * k, main[2] * k]; }, [true, true]);
    const x = style === 'girl' ? 0.086 : 0.098;
    for (const d of [-1, 1] as const) {
      const on = (y: number, f: 1 | -1, k = 1) => v3(d * x * k, y, zAt(x * k, y, f) + f * 0.0065);
      strap(s, [on(1.1, -1), on(1.165, -1), v3(d * x, 1.207, -0.052), v3(d * x, 1.216, -0.008), v3(d * x, 1.204, 0.034), on(1.165, 1), on(1.1, 1, 1.04), on(1.02, 1, 1.1), on(0.95, 1, 1.22)], 0.0135, q.pack ? '#2b313b' : '#223a4f', wt, 0.0052);
    }
  }
  const dark = rgb('#15130f');
  if (look.glasses) {
    // rims round the eyes, the bridge and the arms back to the ears; the shades have dark lenses
    const shape = look.glasses;
    const [rw, rh, e] = shape === 1 ? [0.0268, 0.0255, 2] : shape === 2 ? [0.0285, 0.0195, 4.4] : [0.0305, 0.0225, 3];
    const zf = 0.1125;
    const wrap = (x: number) => zf - 0.42 * Math.max(0, Math.abs(x) - 0.02) ** 1 * 0.55 - (shape === 3 ? 0.002 : 0);
    const n = q.far ? 10 : 18;
    const rimAt = (d: number, i: number, k: number) => {
      const t = (i / n) * Math.PI * 2;
      const x = d * FACE.eyeX * 1.02 + rw * k * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / e);
      const y = FACE.eyeY - 0.001 + rh * k * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / e) + (shape === 3 ? -0.004 * smooth(0.2, -1, Math.sin(t)) * d * Math.cos(t) * 0.6 : 0);
      return v3(x, y, wrap(x));
    };
    const frame = shape === 1 ? rgb('#6d4a26') : dark;
    const r = shape === 1 ? 0.0021 : 0.0029;
    for (const d of [-1, 1] as const) {
      const m = q.far ? 3 : 4;
      s.grid(n, m, true, RECT.white, KIND.plain, (i, j) => {
        const t = (j / m) * Math.PI * 2;
        const p = rimAt(d, i, 1);
        const o = p.clone().sub(rimAt(d, i, 0)).setZ(0).normalize();
        p.addScaledVector(o, r * Math.cos(t));
        p.z += r * Math.sin(t);
        return { x: p.x, y: p.y, z: p.z, u: 0.5, v: 0.5, tone: frame, weights: only(B.head) };
      });
      if (shape === 3) {
        const c = rimAt(d, 0, 0);
        s.grid(1, n, true, RECT.white, KIND.plain, (i, j) => {
          const p = i === 0 ? c : rimAt(d, j, 1);
          const k = i === 0 ? 1.7 : 0.8 + 1.1 * Math.max(0, Math.sin((j / n) * Math.PI * 2));
          return { x: p.x, y: p.y, z: p.z + (i === 0 ? 0.0035 : 0), u: 0.5, v: 0.5, tone: [0.012 * k, 0.014 * k, 0.02 * k], weights: only(B.head) };
        }, [false, false], Z);
      }
      const hinge = v3(d * (FACE.eyeX * 1.02 + rw), FACE.eyeY + 0.006, wrap(FACE.eyeX * 1.02 + rw));
      s.tube([hinge, v3(d * 0.0935, FACE.eyeY + 0.007, 0.052), v3(d * 0.0985, FACE.eyeY + 0.005, 0.0), v3(d * 0.097, FACE.eyeY - 0.012, -0.022)].map((c) => ({ c, a: X, b: Y, hw: 0.0018, hd: shape === 1 ? 0.0018 : 0.003, e: 2 })), 4, RECT.white, KIND.plain, () => only(B.head), () => frame, [true, true]);
    }
    const bx = FACE.eyeX * 1.02 - rw;
    s.tube([v3(-bx, FACE.eyeY + 0.005, wrap(0)), v3(0, FACE.eyeY + 0.0075, wrap(0) + 0.0012), v3(bx, FACE.eyeY + 0.005, wrap(0))].map((c) => ({ c, a: Y, b: Z, hw: r, hd: r, e: 2 })), 4, RECT.white, KIND.plain, () => only(B.head), () => frame, [true, true]);
  }
  if (q.hat === 'cap') {
    const c = rgb(q.cap);
    s.tube([[1.418, 0.1015, 0.1135, 0.1125], [1.45, 0.1005, 0.113, 0.1115], [1.482, 0.091, 0.103, 0.1], [1.508, 0.066, 0.076, 0.073], [1.518, 0.028, 0.034, 0.03]].map(([y, hw, f, b]) => ({ c: v3(0, y, 0), a: X, b: Z, hw, hd: f, back: b, e: 2.15 })), q.far ? 12 : 20, RECT.white, KIND.plain, () => only(B.head), (i) => { const k = [0.8, 1, 1.05, 1.08, 1.1][i]; return [c[0] * k, c[1] * k, c[2] * k]; }, [false, true]);
    // the peak: a curved tongue out over the brow
    const n = q.far ? 6 : 10;
    for (const face of [1, -1]) s.grid(2, n, false, RECT.white, KIND.plain, (i, j) => {
      const t = lerp(-1.02, 1.02, j / n);
      const r = 0.106 + i * 0.043 * Math.sqrt(Math.max(0, 1 - (t / 1.02) ** 2));
      const k = face > 0 ? 0.92 : 0.5;
      return { x: Math.sin(t) * r * 0.92, y: 1.426 - i * 0.008 - 0.016 * Math.sin(t) ** 2 - (face < 0 ? 0.004 : 0), z: Math.cos(t) * r, u: 0.5, v: 0.5, tone: [c[0] * k, c[1] * k, c[2] * k], weights: only(B.head) };
    }, [false, false], v3(0, face, 0));
  } else if (q.hat === 'santa') {
    const place = new THREE.Matrix4().makeTranslation(0, 1.422, 0.004).multiply(new THREE.Matrix4().makeRotationX(-0.3));
    const [red, white] = [rgb('#c01f2a'), rgb('#f4f1ea')];
    const at = (r: number, y: number, bend: number): Ring => ({ c: v3(0, y, bend).applyMatrix4(place), a: X, b: Z.clone().transformDirection(place), hw: r * 0.96, hd: r * 1.08, e: 2 });
    const seg = q.far ? 10 : 16;
    s.tube([at(0.1, -0.004, 0), at(0.1155, 0.014, 0), at(0.1155, 0.034, 0), at(0.1, 0.05, 0)], seg, RECT.white, KIND.plain, () => only(B.head), (i) => { const k = [0.8, 1, 1, 0.9][i]; return [white[0] * k, white[1] * k, white[2] * k]; });
    s.tube([at(0.101, 0.044, 0), at(0.088, 0.09, -0.006), at(0.062, 0.14, -0.024), at(0.034, 0.178, -0.056), at(0.012, 0.196, -0.09)], seg, RECT.white, KIND.plain, () => only(B.head), (i) => { const k = [0.8, 1, 1.05, 1, 0.9][i]; return [red[0] * k, red[1] * k, red[2] * k]; }, [false, true]);
    const c = v3(0, 0.194, -0.108).applyMatrix4(place);
    const m = q.far ? 5 : 7;
    s.grid(m, seg >> 1, true, RECT.white, KIND.plain, (i, j) => {
      const [t, a] = [(i / m) * Math.PI, (j / (seg >> 1)) * Math.PI * 2];
      return { x: c.x + 0.026 * Math.sin(t) * Math.cos(a), y: c.y + 0.026 * Math.cos(t), z: c.z + 0.026 * Math.sin(t) * Math.sin(a), u: 0.5, v: 0.5, tone: white, weights: only(B.head) };
    });
  }
  // what ties the hair
  if (look.hair === 6 && q.hat !== 'santa') {
    const c = rgb('#b3173d');
    s.tube([-0.006, 0.006].map((t) => ({ c: TAIL_AT.clone().add(v3(0, 0.004, -0.014 - t)), a: X, b: Y, hw: 0.0245, hd: 0.0245, e: 2 })), 10, RECT.white, KIND.plain, () => only(B.head), () => c, [true, true]);
  }
}

/**
 * Selfie Mode's phone, held in the P hand: a slim slab across the hand (its long side along the hand's forward, which turns upright when
 * the arm is raised), the screen facing back up the arm to the face, the flash on its back. On the stick it rides `stick` further out along
 * the forearm (the shader moves it, `uStickReach`), at the end of a thin rod from the fist. Half sizes and lengths in units (1.2 m)
 */
export const PHONE = { hw: 0.031, hh: 0.06, deep: 0.009, along: 0.03, stick: 0.36, rod: 0.0065 } as const;
/** The forearm's way down in the bind pose (elbow to palm, P arm): the stick runs along it */
export function forearm(): THREE.Vector3 {
  const J = joints();
  return J.pos[B.palmP].clone().sub(J.pos[B.foreP]).normalize();
}
function addPhone(s: Sculpt): void {
  const J = joints();
  const down = forearm();
  const long = v3(0, 0, 1).addScaledVector(down, -down.z).normalize();
  const wide = new THREE.Vector3().crossVectors(down, long).normalize();
  const mid = J.pos[B.palmP].clone().addScaledVector(down, PHONE.along);
  const slab = (kind: number, at: THREE.Vector3, a: number, b: number, hw: number, hh: number, tone: readonly [number, number, number]) =>
    s.tube([a, b].map((t) => ({ c: at.clone().addScaledVector(down, t), a: wide, b: long, hw, hd: hh, e: 7 })), 10, RECT.white, kind, () => only(B.palmP), () => tone, [true, true]);
  slab(KIND.phone, mid, -PHONE.deep / 2, PHONE.deep / 2, PHONE.hw, PHONE.hh, [0.075, 0.08, 0.095]);
  slab(KIND.screen, mid, -PHONE.deep / 2 - 0.0016, -PHONE.deep / 2 + 0.001, PHONE.hw - 0.0035, PHONE.hh - 0.006, [0.04, 0.07, 0.13]);
  const corner = mid.clone().addScaledVector(long, PHONE.hh - 0.014).addScaledVector(wide, PHONE.hw - 0.012);
  slab(KIND.flash, corner, PHONE.deep / 2 - 0.001, PHONE.deep / 2 + 0.0022, 0.0075, 0.0075, [0.9, 0.9, 0.86]);
  const from = J.pos[B.palmP].clone().addScaledVector(down, -0.015);
  const to = mid.clone().addScaledVector(down, PHONE.stick + PHONE.deep / 2);
  s.tube([from, from.clone().lerp(to, 0.5), to].map((c) => ({ c, a: wide, b: long, hw: PHONE.rod, hd: PHONE.rod, e: 2 })), 6, RECT.white, KIND.stick, () => only(B.palmP), () => [0.27, 0.28, 0.3], [true, true]);
}

/** What changes the mesh (the rest is paint): two requests with the same key share one buffer */
export function bodyKey(q: BodyRequest): string {
  const l = q.look;
  return [q.style, l.skin, l.nose, l.hair, l.beard, l.glasses, l.outfit, l.shoes, l.bag, l.id, q.hat, q.hat === 'cap' ? q.cap : '', +q.press, +(q.gold && !!l.id), +q.pack, +q.far].join('.');
}

export function buildBody(q: BodyRequest): THREE.BufferGeometry {
  const s = new Sculpt();
  addHead(s, q);
  addHair(s, q);
  addTorso(s, q);
  for (const d of [-1, 1] as const) {
    addArm(s, q, d);
    addLeg(s, q, d);
  }
  addGear(s, q);
  addPhone(s);
  const g = s.build();
  g.boundingSphere = new THREE.Sphere(v3(0, 0.75, 0), 1.0);
  g.name = 'avatar-body';
  return g;
}

