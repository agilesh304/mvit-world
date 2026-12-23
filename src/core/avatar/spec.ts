import type { AvatarStyle } from '../characters/avatarMesh';

/**
 * What one avatar looks like, as small whole numbers: each field picks one of its options below. The body silhouette (boy, girl, neutral)
 * and the shirt's colour are not in here: they are the profile's `style` and `color`, which the room has always passed on.
 *
 * Kept three ways:
 *  - `encodeLook()`: a short text for this device (`a1` and the packed number in base 36), read back by `decodeLook()`, which turns anything
 *    it does not understand into the default look;
 *  - `packLook()`: one whole number of 37 bits (two of them a version mark), the same number for the network;
 *  - `lookIntoYaw()`: that number folded into the heading of a pose row (`yaw + 4π·n`). A heading means the same after any number of full
 *    turns, so the room Worker and every older page pass it on and draw it as before, and a new page reads the look back out. An older
 *    page's rows carry no turns, which reads as "no look": the default for its silhouette.
 */
export interface AvatarLookSpec {
  skin: number;
  eyes: number;
  eyeColour: number;
  brows: number;
  nose: number;
  mouth: number;
  hair: number;
  hairColour: number;
  beard: number;
  glasses: number;
  outfit: number;
  bottom: number;
  shoes: number;
  bag: number;
  id: number;
}

/** Natural South Indian tones first, then lighter and deeper ones: [skin, its shadow] */
export const SKIN_TONES: ReadonlyArray<readonly [string, string]> = [
  ['#b67a50', '#8a5534'],
  ['#a06640', '#764527'],
  ['#c98f63', '#9d6540'],
  ['#87532f', '#5f371d'],
  ['#d9a67c', '#b07650'],
  ['#6d4126', '#492815'],
  ['#ecc4a0', '#c98f6c'],
  ['#51301e', '#341c10'],
];
export const EYE_SHAPES = ['almond', 'round', 'sleepy', 'sharp'] as const;
export const EYE_COLOURS = ['#4a2c17', '#24160f', '#7a5426', '#5d6b3c'] as const;
export const BROW_SHAPES = ['soft', 'thick', 'arched', 'straight'] as const;
export const NOSE_SHAPES = ['soft', 'broad', 'sharp', 'button'] as const;
export const MOUTHS = ['smile', 'calm', 'grin', 'smirk'] as const;
export const HAIR_STYLES = ['fade', 'curls', 'sidepart', 'slick', 'quiff', 'buzz', 'ponytail', 'braid', 'wavy', 'bun', 'bob', 'long'] as const;
/** [hair, its light, name's place in the copy] */
export const HAIR_COLOURS: ReadonlyArray<readonly [string, string]> = [
  ['#1c1614', '#6b5a52'],
  ['#2c1a11', '#6b4630'],
  ['#4d2b17', '#93603a'],
  ['#7d4a22', '#c08a4c'],
  ['#6f1f1d', '#b04a3c'],
  ['#8d8f94', '#d0d2d6'],
  ['#25365f', '#5d7cc2'],
  ['#b88746', '#ecc887'],
];
export const BEARDS = ['clean', 'stubble', 'pencil', 'thick', 'goatee', 'full'] as const;
export const EYEWEAR = ['none', 'round', 'rect', 'shades'] as const;
export const OUTFITS = ['formal', 'kurti', 'labcoat', 'hoodie', 'tee'] as const;
export const BOTTOM_COLOURS = ['#232a3a', '#3f5877', '#1b1b1e', '#8a7a5e', '#5b606b', '#ece7dc', '#5a2433', '#2f4a3c'] as const;
export const SHOES = ['formal', 'sneakers', 'casual'] as const;
/** The custom palette for the shirt; the first swatch in the studio is the department's own colour */
export const SHIRT_COLOURS = ['#f2f0ea', '#a9c7de', '#2f5fa8', '#1f2a44', '#8c2f39', '#d8663b', '#e3b23c', '#4d8b5b', '#2f7f83', '#7a4f97', '#d987a5', '#3a3a40'] as const;

export type LookField = keyof AvatarLookSpec;
/** Bits per field, lowest first, and how many options are real (a wider number is read as the last option's remainder) */
const FIELDS: ReadonlyArray<readonly [LookField, number, number]> = [
  ['skin', 3, SKIN_TONES.length],
  ['eyes', 2, EYE_SHAPES.length],
  ['eyeColour', 2, EYE_COLOURS.length],
  ['brows', 2, BROW_SHAPES.length],
  ['nose', 2, NOSE_SHAPES.length],
  ['mouth', 2, MOUTHS.length],
  ['hair', 4, HAIR_STYLES.length],
  ['hairColour', 3, HAIR_COLOURS.length],
  ['beard', 3, BEARDS.length],
  ['glasses', 2, EYEWEAR.length],
  ['outfit', 3, OUTFITS.length],
  ['bottom', 3, BOTTOM_COLOURS.length],
  ['shoes', 2, SHOES.length],
  ['bag', 1, 2],
  ['id', 1, 2],
];
export const LOOK_COUNTS = Object.fromEntries(FIELDS.map(([k, , n]) => [k, n])) as Record<LookField, number>;
export const LOOK_BITS = FIELDS.reduce((s, [, b]) => s + b, 0);
/** Two bits above the fields: 1 for this layout. 0 is "no look", so a stray full turn of an old page is never read as one */
const VERSION = 1;
const VERSION_AT = 2 ** LOOK_BITS;

/** The look someone has before they ever open the studio, and the one an older page's player gets */
export function defaultLook(style: AvatarStyle): AvatarLookSpec {
  const base: AvatarLookSpec = { skin: 0, eyes: 0, eyeColour: 0, brows: 0, nose: 0, mouth: 0, hair: 4, hairColour: 0, beard: 0, glasses: 0, outfit: 0, bottom: 0, shoes: 1, bag: 0, id: 1 };
  if (style === 'girl') return { ...base, skin: 2, eyes: 1, brows: 2, hair: 6, outfit: 1, bottom: 5, shoes: 2 };
  if (style === 'neutral') return { ...base, skin: 1, hair: 10, outfit: 3, bottom: 1 };
  return base;
}

/** Every field a whole number inside its options; anything else becomes `style`'s default */
export function cleanLook(v: unknown, style: AvatarStyle = 'boy'): AvatarLookSpec {
  const out = defaultLook(style);
  if (typeof v !== 'object' || v === null) return out;
  for (const [k, , n] of FIELDS) {
    const x = (v as Record<string, unknown>)[k];
    if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[k] = x;
  }
  return out;
}

/** A look as one whole number (37 bits, the version mark included): multiplied and divided, as shifts end at 32 */
export function packLook(look: AvatarLookSpec): number {
  let n = VERSION;
  for (let i = FIELDS.length - 1; i >= 0; i--) {
    const [k, bits, count] = FIELDS[i];
    const v = look[k];
    n = n * 2 ** bits + (Number.isInteger(v) && v >= 0 && v < count ? v : 0);
  }
  return n;
}
/** The look in a number, or null when it is not one of ours (another version, an older page, noise) */
export function unpackLook(n: unknown): AvatarLookSpec | null {
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || Math.floor(n / VERSION_AT) !== VERSION) return null;
  const out = {} as AvatarLookSpec;
  let rest = n % VERSION_AT;
  for (const [k, bits, count] of FIELDS) {
    const size = 2 ** bits;
    out[k] = (rest % size) % count;
    rest = Math.floor(rest / size);
  }
  return out;
}

const CODE = /^a1[0-9a-z]{1,9}$/;
export const encodeLook = (look: AvatarLookSpec): string => `a1${(packLook(look) - VERSION * VERSION_AT).toString(36)}`;
/** The look in a saved text; anything malformed gives `style`'s default */
export function decodeLook(code: unknown, style: AvatarStyle = 'boy'): AvatarLookSpec {
  if (typeof code !== 'string' || !CODE.test(code)) return defaultLook(style);
  const n = parseInt(code.slice(2), 36);
  return (n < VERSION_AT ? unpackLook(n + VERSION * VERSION_AT) : null) ?? defaultLook(style);
}

const TURN = Math.PI * 4;
export const plainYaw = (yaw: number): number => Math.atan2(Math.sin(yaw), Math.cos(yaw));
/** A heading that carries a look: the same direction, whole double turns further round */
export function lookIntoYaw(yaw: number, look: AvatarLookSpec | null): number {
  return look ? plainYaw(yaw) + TURN * packLook(look) : plainYaw(yaw);
}
/** The look a heading carries, if any. The heading itself may have been rounded on the way (0.1 at the coarsest) */
export function lookFromYaw(yaw: number): AvatarLookSpec | null {
  if (!Number.isFinite(yaw) || Math.abs(yaw) < TURN * VERSION_AT * 0.5) return null;
  return unpackLook(Math.round(yaw / TURN));
}

export const sameLook = (a: AvatarLookSpec | null | undefined, b: AvatarLookSpec | null | undefined): boolean => a === b || (!!a && !!b && packLook(a) === packLook(b));

export interface AvatarPreset {
  key: 'topper' | 'classic' | 'coder' | 'sports';
  style: AvatarStyle;
  /** null: the department's colour */
  shirt: string | null;
  look: AvatarLookSpec;
}
export const PRESETS: readonly AvatarPreset[] = [
  { key: 'topper', style: 'boy', shirt: '#a9c7de', look: { skin: 0, eyes: 0, eyeColour: 0, brows: 1, nose: 0, mouth: 0, hair: 2, hairColour: 0, beard: 3, glasses: 2, outfit: 0, bottom: 0, shoes: 0, bag: 1, id: 1 } },
  { key: 'classic', style: 'girl', shirt: '#2f7f83', look: { skin: 2, eyes: 1, eyeColour: 0, brows: 2, nose: 3, mouth: 0, hair: 7, hairColour: 0, beard: 0, glasses: 0, outfit: 1, bottom: 5, shoes: 2, bag: 0, id: 1 } },
  { key: 'coder', style: 'neutral', shirt: null, look: { skin: 1, eyes: 2, eyeColour: 1, brows: 0, nose: 0, mouth: 3, hair: 1, hairColour: 1, beard: 0, glasses: 1, outfit: 3, bottom: 1, shoes: 1, bag: 1, id: 1 } },
  { key: 'sports', style: 'boy', shirt: '#e3b23c', look: { skin: 3, eyes: 3, eyeColour: 1, brows: 3, nose: 1, mouth: 2, hair: 0, hairColour: 0, beard: 1, glasses: 3, outfit: 4, bottom: 2, shoes: 1, bag: 0, id: 0 } },
];

/** Hair that suits each silhouette in a random pick (anyone may choose any of them by hand) */
export const RANDOM_HAIR: Record<AvatarStyle, readonly number[]> = { boy: [0, 1, 2, 3, 4, 5], girl: [6, 7, 8, 9, 10, 11], neutral: [0, 1, 2, 4, 5, 6, 9, 10] };
/** One tap: a whole new person. `rand` gives 0..1 */
export function randomLook(rand: () => number = Math.random): { style: AvatarStyle; shirt: string | null; look: AvatarLookSpec } {
  const pick = <T,>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
  const style = pick(['boy', 'girl', 'neutral', 'boy', 'girl'] as const);
  const look = {} as AvatarLookSpec;
  for (const [k, , n] of FIELDS) look[k] = Math.min(n - 1, Math.floor(rand() * n));
  look.hair = pick(RANDOM_HAIR[style]);
  // mostly natural hair, the odd blue or silver
  look.hairColour = rand() < 0.85 ? pick([0, 0, 0, 1, 1, 2, 3]) : look.hairColour;
  look.beard = style === 'boy' ? look.beard : 0;
  look.glasses = rand() < 0.55 ? 0 : look.glasses;
  look.outfit = style === 'boy' ? pick([0, 2, 3, 4]) : look.outfit;
  look.id = rand() < 0.8 ? 1 : 0;
  return { style, shirt: rand() < 0.4 ? null : pick(SHIRT_COLOURS), look };
}
