import type { AvatarStyle } from '../characters/avatarMesh';

/**
 * How the player's own student looks: colours for the shirt, its pattern, the trousers, the hair and its cut, the backpack and the cap.
 * Every channel is a number into a short list, and 0 is always the original, so `OG` (all zeros) is the character as it was: the shader takes
 * its old path for every channel at 0. Nothing here is a texture, a triangle or a draw call: it is a handful of uniforms of the hero's own
 * material (`characters/heroLook.ts`). The two drawn looks (`avatarMesh.ts`) take the plain colours of it.
 *
 * It is kept on this device under its own key, and goes to the others as one small number on the campus card (`packLook`). Pure: the card's
 * reader (`presence/crowd.ts`) runs without three.js
 */
export interface HeroLook {
  shirt: number;
  weave: number;
  /** the pattern's second colour, from the shirt's own list (0: cream) */
  trim: number;
  trousers: number;
  hair: number;
  cut: number;
  bag: number;
  /** the wardrobe's cap (0: the department's colour) */
  cap: number;
}
export type LookPart = keyof HeroLook;

/** Colours, as the eye reads them. The first of every list stands for "as it was" and is only its swatch */
export const SHIRTS: readonly string[] = [
  '#7fb0b8', '#f1efe8', '#1d1f24', '#8e1b2d', '#1c2f5c', '#1e6141', '#e3a41c', '#e8694a',
  '#5b3b93', '#11807f', '#e78ba8', '#6b7433', '#ec7a1c', '#8c929c', '#3a78c9', '#6e4427',
];
export const TROUSERS: readonly string[] = ['#23252a', '#4a668f', '#a68c60', '#dddbd3', '#4d5534', '#5d1b2a', '#6f747d', '#25345c'];
export const HAIRS: readonly string[] = ['#24211f', '#5a3320', '#9c4a1b', '#c99436', '#9da1a8', '#a81f33', '#2456b8', '#1f8f63'];
export const BAGS: readonly string[] = ['#39414d', '#b3202f', '#1f5fae', '#e8b01e', '#1f7a4d', '#6a3fa0', '#e9e6dd', '#e8701e'];

export const WEAVES = ['plain', 'hoops', 'pin', 'checks', 'band', 'split', 'jersey'] as const;
export type Weave = (typeof WEAVES)[number];
export const CUTS = ['og', 'big', 'quiff', 'short'] as const;
export type Cut = (typeof CUTS)[number];
/** The second colour with `trim` at 0 */
export const TRIM = '#f1efe8';

export const OG: HeroLook = { shirt: 0, weave: 0, trim: 0, trousers: 0, hair: 0, cut: 0, bag: 0, cap: 0 };
/** How many there are of each, in the order they are packed: never reordered, only ever added to at the end of a list (16 and 8 are full) */
const SIZES: ReadonlyArray<readonly [LookPart, number, number]> = [
  // part, bits, how many
  ['shirt', 4, SHIRTS.length],
  ['weave', 3, WEAVES.length],
  ['trim', 4, SHIRTS.length],
  ['trousers', 3, TROUSERS.length],
  ['hair', 3, HAIRS.length],
  ['cut', 2, CUTS.length],
  ['bag', 3, BAGS.length],
  ['cap', 3, BAGS.length],
];
export const countOf = (part: LookPart): number => SIZES.find(([p]) => p === part)![2];

/** One whole number for the look (25 bits); 0 is the original */
export function packLook(look: HeroLook): number {
  let n = 0;
  let at = 0;
  for (const [part, bits, count] of SIZES) {
    const v = look[part];
    n += (Number.isInteger(v) && v > 0 && v < count ? v : 0) * 2 ** at;
    at += bits;
  }
  return n;
}
/** The look of a number from anywhere (a stranger's card, a link, this device's storage): whatever is not on a list is the original */
export function readLook(raw: unknown): HeroLook {
  const look = { ...OG };
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0 || raw >= 2 ** 25) return look;
  let n = raw;
  for (const [part, bits, count] of SIZES) {
    const v = n % 2 ** bits;
    n = Math.floor(n / 2 ** bits);
    look[part] = v < count ? v : 0;
  }
  return look;
}
export const isOg = (look: HeroLook): boolean => packLook(look) === 0;
const seen = new Map<number, HeroLook>();
/** readLook() for somebody drawn every frame: the same number gives the same object */
export function lookOf(n: number): HeroLook {
  let look = seen.get(n);
  if (!look) {
    if (seen.size > 200) seen.clear();
    seen.set(n, (look = readLook(n)));
  }
  return look;
}

/** The ready-made ones: their names are the dictionary's (`look.presets`). The original is always the first */
export const PRESETS = {
  og: OG,
  freshers: { ...OG, shirt: 1, trousers: 1, bag: 2, hair: 0, cut: 2 },
  match: { ...OG, shirt: 3, weave: 6, trim: 6, trousers: 3, bag: 1, cap: 1 },
  checks: { ...OG, shirt: 5, weave: 3, trim: 2, trousers: 2, hair: 1, bag: 4 },
  night: { ...OG, shirt: 2, weave: 4, trim: 8, trousers: 6, hair: 4, cut: 1, bag: 5 },
  kaapi: { ...OG, shirt: 15, weave: 1, trim: 0, trousers: 2, hair: 2, bag: 7 },
  beach: { ...OG, shirt: 7, weave: 1, trim: 1, trousers: 1, hair: 3, cut: 2, bag: 3 },
  topper: { ...OG, shirt: 1, weave: 2, trim: 4, trousers: 7, cut: 3, bag: 2 },
} as const satisfies Record<string, HeroLook>;
export type PresetId = keyof typeof PRESETS;
export const PRESET_IDS = Object.keys(PRESETS) as PresetId[];
export const presetOf = (look: HeroLook): PresetId | null => PRESET_IDS.find((id) => packLook(PRESETS[id]) === packLook(look)) ?? null;

/** Something nobody chose: a shirt that is not the original's, its second colour never its own, the rest by luck */
export function surpriseLook(random: () => number = Math.random): HeroLook {
  const any = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const shirt = 1 + any(SHIRTS.length - 1);
  let trim = any(SHIRTS.length);
  if (trim === shirt || (trim === 0 && shirt === 1)) trim = shirt === 2 ? 6 : 2;
  return { shirt, weave: any(WEAVES.length), trim, trousers: any(TROUSERS.length), hair: random() < 0.5 ? 0 : any(HAIRS.length), cut: any(CUTS.length), bag: any(BAGS.length), cap: any(BAGS.length) };
}

/** The shirt's plain colour for whatever has no pattern: the drawn looks, the rider of the Campus Ride, a sleeve seen from the eyes */
export const shirtOf = (look: HeroLook, style: AvatarStyle, dept: string): string => (look.shirt ? SHIRTS[look.shirt] : style === 'boy' ? SHIRTS[0] : dept);
