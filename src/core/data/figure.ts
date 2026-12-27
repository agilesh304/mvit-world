import type { AvatarStyle } from '../characters/avatarMesh';
import { BEARDS, BOTTOM_COLOURS, HAIR_COLOURS, HAIR_STYLES, MOUTHS, OUTFITS, SHOES, SKIN_TONES, baseSpec, type AvatarLookSpec } from '../avatar/spec';
import { OG, SHIRTS, countOf, packLook, readLook, type HeroLook, type LookPart } from './look';

/**
 * The look of the two made-up characters, the girl and the neutral one (core/avatar draws them). The OG has a look of its own (look.ts) and a
 * face that is a real person's, so skin, face and outfit are chosen here and never there.
 *
 * Every field is a number into a short list, kept on this device for each of the two apart. To the others it goes in the card's own `look`
 * field: the room Worker lets a number through there as far as it is a look of look.ts, so ours is written as one (`toCard`), and the room
 * needs no change. The top's colour travels as the card's `colour`, which pages from before this show too. Pure: the card's reader runs
 * without three.js
 */
export type FigureStyle = Exclude<AvatarStyle, 'boy'>;
export const FIGURE_STYLES: readonly FigureStyle[] = ['girl', 'neutral'];
export const isFigure = (style: AvatarStyle): style is FigureStyle => style !== 'boy';

export interface FigureLook {
  /** the top's colour: 0 the department's, else one of look.ts SHIRTS */
  top: number;
  skin: number;
  eyes: number;
  mouth: number;
  beard: number;
  hair: number;
  hairColour: number;
  outfit: number;
  bottom: number;
  shoes: number;
  /** the wardrobe's glasses: which frames */
  frames: number;
}
export type FigurePart = keyof FigureLook;

/** The eyes on offer, each with the brows and the nose that go with it: [eyes, eyeColour, brows, nose] of avatar/spec.ts */
export const EYES = ['round', 'almond', 'sleepy', 'sharp'] as const;
const EYES_SPEC: Record<FigureStyle, ReadonlyArray<readonly [number, number, number, number]>> = {
  girl: [[1, 0, 2, 0], [0, 0, 0, 3], [2, 1, 2, 2], [3, 2, 3, 2]],
  neutral: [[1, 0, 0, 0], [0, 0, 0, 0], [2, 1, 3, 1], [3, 1, 1, 2]],
};
export const FRAMES = ['rect', 'round', 'shades'] as const;
const FRAMES_SPEC = [2, 1, 3] as const;

/** How many there are of each part that travels in the number, in the order they are packed: never reordered (that would redress everybody) */
const SENT: ReadonlyArray<readonly [Exclude<FigurePart, 'top'>, number]> = [
  ['skin', SKIN_TONES.length],
  ['eyes', EYES.length],
  ['mouth', MOUTHS.length],
  ['beard', BEARDS.length],
  ['hair', HAIR_STYLES.length],
  ['hairColour', HAIR_COLOURS.length],
  ['outfit', OUTFITS.length],
  ['bottom', BOTTOM_COLOURS.length],
  ['shoes', SHOES.length],
  ['frames', FRAMES.length],
];
export const partCount = (part: FigurePart): number => (part === 'top' ? SHIRTS.length : SENT.find(([p]) => p === part)![1]);
/** Different looks a card can carry of one of the two */
export const FIGURE_LOOKS = SENT.reduce((n, [, count]) => n * count, 1);

/** Before anything is chosen */
export function baseFigure(style: FigureStyle): FigureLook {
  const s = baseSpec(style);
  return { top: 0, skin: s.skin, eyes: style === 'girl' ? 0 : 1, mouth: s.mouth, beard: 0, hair: s.hair, hairColour: s.hairColour, outfit: s.outfit, bottom: s.bottom, shoes: s.shoes, frames: 0 };
}
const BASE: Record<FigureStyle, FigureLook> = { girl: baseFigure('girl'), neutral: baseFigure('neutral') };

/** What is on a list, whole; anything else is the style's own */
export function cleanFigure(style: FigureStyle, raw: unknown): FigureLook {
  const look = { ...BASE[style] };
  if (typeof raw !== 'object' || raw === null) return look;
  for (const part of Object.keys(look) as FigurePart[]) {
    const v = (raw as Record<string, unknown>)[part];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < partCount(part)) look[part] = v;
  }
  if (style === 'girl') look.beard = 0;
  return look;
}

/** The parts of a look.ts look, as places of a number: the room lets every number written with these through */
const PLACES: readonly LookPart[] = ['shirt', 'weave', 'trim', 'trousers', 'hair', 'cut', 'bag', 'cap'];
/** The look for the card's `look` field; 0 (left out) is the style as it comes */
export function toCard(style: FigureStyle, look: FigureLook): number {
  const base = BASE[style];
  let n = 0;
  for (let i = SENT.length - 1; i >= 0; i--) {
    const [part, count] = SENT[i];
    n = n * count + ((look[part] - base[part] + count) % count);
  }
  const out: HeroLook = { ...OG };
  for (const place of PLACES) {
    const count = countOf(place);
    out[place] = n % count;
    n = Math.floor(n / count);
  }
  return packLook(out);
}
/** ... and back: whatever comes, a whole look comes out */
export function fromCard(style: FigureStyle, sent: number | undefined): FigureLook {
  const look = { ...BASE[style] };
  const read = readLook(sent);
  let n = 0;
  for (let i = PLACES.length - 1; i >= 0; i--) n = n * countOf(PLACES[i]) + read[PLACES[i]];
  if (n >= FIGURE_LOOKS) return look;
  for (const [part, count] of SENT) {
    look[part] = (look[part] + (n % count)) % count;
    n = Math.floor(n / count);
  }
  if (style === 'girl') look.beard = 0;
  return look;
}
const seen = new Map<string, FigureLook>();
/** fromCard() for somebody drawn every frame: the same card gives the same object */
export function figureOf(style: FigureStyle, sent: number | undefined): FigureLook {
  const key = `${style}${sent ?? 0}`;
  let look = seen.get(key);
  if (!look) {
    if (seen.size > 200) seen.clear();
    seen.set(key, (look = fromCard(style, sent)));
  }
  return look;
}
export const sameFigure = (a: FigureLook, b: FigureLook): boolean => (Object.keys(a) as FigurePart[]).every((k) => a[k] === b[k]);

/** The top as worn: their own colour, or the department's */
export const topOf = (look: FigureLook, dept: string): string => (look.top ? SHIRTS[look.top] : dept);

/** All that the body and the painter want to know. `wear`: the wardrobe's bits (the glasses are part of the face) */
export function specOf(style: FigureStyle, look: FigureLook, id: boolean, wear = 0): AvatarLookSpec {
  const [eyes, eyeColour, brows, nose] = EYES_SPEC[style][look.eyes];
  return {
    skin: look.skin, eyes, eyeColour, brows, nose, mouth: look.mouth, hair: look.hair, hairColour: look.hairColour, beard: look.beard,
    glasses: wear & 4 ? FRAMES_SPEC[look.frames] : 0, outfit: look.outfit, bottom: look.bottom, shoes: look.shoes, bag: 0, id: id ? 1 : 0,
  };
}
/** In a match everyone wears the team's kit: a loose jersey, dark track pants, sneakers, no ID */
export const kitOf = (spec: AvatarLookSpec): AvatarLookSpec => ({ ...spec, outfit: OUTFITS.indexOf('tee'), bottom: 0, shoes: SHOES.indexOf('sneakers'), id: 0 });

/** The ready-made ones, by name (the dictionary's `figure.sets`): the first of each is the style as it comes */
export const SETS: Record<FigureStyle, Record<string, FigureLook>> = {
  girl: {
    own: BASE.girl,
    fest: { ...BASE.girl, top: 3, hair: 7, bottom: 5, mouth: 2 },
    lab: { ...BASE.girl, top: 14, hair: 9, outfit: 2, bottom: 0, shoes: 0, skin: 1, eyes: 1 },
    placement: { ...BASE.girl, top: 1, hair: 11, outfit: 0, bottom: 0, shoes: 0, skin: 4, mouth: 1 },
    hostel: { ...BASE.girl, top: 8, hair: 10, outfit: 3, bottom: 1, shoes: 1, skin: 3, eyes: 2 },
    ground: { ...BASE.girl, top: 6, hair: 6, outfit: 4, bottom: 2, shoes: 1, skin: 1, mouth: 3 },
  },
  neutral: {
    own: BASE.neutral,
    coder: { ...BASE.neutral, top: 2, hair: 1, bottom: 1, eyes: 2, mouth: 3 },
    lab: { ...BASE.neutral, top: 9, hair: 2, outfit: 2, bottom: 0, shoes: 0, skin: 2 },
    placement: { ...BASE.neutral, top: 14, hair: 3, outfit: 0, bottom: 0, shoes: 0, beard: 1, mouth: 1 },
    gethu: { ...BASE.neutral, top: 4, hair: 4, outfit: 4, bottom: 2, beard: 3, skin: 3, eyes: 3 },
    ground: { ...BASE.neutral, top: 12, hair: 5, outfit: 4, bottom: 0, beard: 1, skin: 1, mouth: 2 },
  },
};
export type FigureSet = 'own' | 'fest' | 'lab' | 'placement' | 'hostel' | 'ground' | 'coder' | 'gethu';
export const setsOf = (style: FigureStyle): FigureSet[] => Object.keys(SETS[style]) as FigureSet[];
export const setOf = (style: FigureStyle, look: FigureLook): FigureSet | null => setsOf(style).find((id) => sameFigure(SETS[style][id], look)) ?? null;

/** Somebody nobody chose: mostly natural hair, now and then a silver or a blue */
export function surpriseFigure(style: FigureStyle, random: () => number = Math.random): FigureLook {
  const any = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const of = <T,>(list: readonly T[]): T => list[any(list.length)];
  return {
    top: any(SHIRTS.length),
    skin: any(SKIN_TONES.length),
    eyes: any(EYES.length),
    mouth: any(MOUTHS.length),
    beard: style === 'girl' ? 0 : of([0, 0, 1, 2, 3, 4, 5]),
    hair: style === 'girl' ? 6 + any(6) : of([0, 1, 2, 3, 4, 5, 9, 10]),
    hairColour: random() < 0.8 ? of([0, 0, 0, 1, 1, 2, 3]) : any(HAIR_COLOURS.length),
    outfit: style === 'girl' ? any(OUTFITS.length) : of([0, 2, 3, 4]),
    bottom: any(BOTTOM_COLOURS.length),
    shoes: any(SHOES.length),
    frames: any(FRAMES.length),
  };
}
