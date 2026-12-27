import type { AvatarStyle } from '../characters/avatarMesh';

/**
 * Everything the body (body.ts) and the painter (paint.ts) are told about one avatar, as small whole numbers: each field picks one of its
 * options below. The silhouette and the shirt's colour come beside it. What a player chooses, keeps and sends is the shorter list of
 * data/figure.ts; `specOf()` there makes one of these of it. Pure: the card's reader runs without three.js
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
/** [hair, its light] */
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
/** An athlete of a match, a stranger: the hair that suits each silhouette (a player may choose any of them) */
export const RANDOM_HAIR: Record<AvatarStyle, readonly number[]> = { boy: [0, 1, 2, 3, 4, 5], girl: [6, 7, 8, 9, 10, 11], neutral: [0, 1, 2, 4, 5, 6, 9, 10] };

/** Each silhouette before anything is chosen */
export function baseSpec(style: AvatarStyle): AvatarLookSpec {
  const base: AvatarLookSpec = { skin: 0, eyes: 0, eyeColour: 0, brows: 0, nose: 0, mouth: 0, hair: 4, hairColour: 0, beard: 0, glasses: 0, outfit: 0, bottom: 0, shoes: 1, bag: 0, id: 1 };
  if (style === 'girl') return { ...base, skin: 2, eyes: 1, brows: 2, hair: 6, outfit: 1, bottom: 5, shoes: 2 };
  if (style === 'neutral') return { ...base, skin: 1, hair: 10, outfit: 3, bottom: 1 };
  return base;
}
