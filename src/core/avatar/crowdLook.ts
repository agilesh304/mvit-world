import type { AvatarLook, AvatarStyle, HairStyle } from '../characters/avatarMesh';
import { BOTTOM_COLOURS, HAIR_COLOURS, RANDOM_HAIR, SKIN_TONES, defaultLook, type AvatarLookSpec } from './spec';

/** A steady 0..1 stream for a key (a peer id, an athlete's name): the same person looks the same on every screen and every visit */
export function seeded(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Somebody whose page sends no look (an older one), or an athlete of the match: a look of their own from their key, never one face over and over */
export function crowdLook(key: string, style: AvatarStyle): AvatarLookSpec {
  const rand = seeded(key);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
  return {
    ...defaultLook(style),
    skin: pick([0, 0, 1, 1, 2, 3, 4]),
    eyes: pick([0, 1, 2, 3]),
    brows: style === 'girl' ? 2 : pick([0, 1, 3]),
    nose: pick([0, 1, 2, 3]),
    mouth: pick([0, 0, 1, 2]),
    hair: pick(RANDOM_HAIR[style]),
    hairColour: pick([0, 0, 0, 1, 1, 2]),
    beard: style === 'boy' ? pick([0, 0, 1, 1, 2, 3, 5]) : 0,
    glasses: pick([0, 0, 0, 0, 1, 2]),
    outfit: style === 'girl' ? pick([1, 1, 0]) : pick([0, 0, 3, 4]),
    bottom: style === 'girl' ? pick([5, 0, 6]) : pick([0, 1, 2, 3, 4]),
    shoes: pick([0, 1, 1, 2]),
    bag: pick([0, 1]),
  };
}

const CUTS: Readonly<Record<number, HairStyle>> = { 2: 'part', 3: 'part', 4: 'part', 8: 'wavy', 9: 'bun', 10: 'wavy', 11: 'wavy', 6: 'bun', 7: 'wavy' };
/** The same person on the instanced body (far off, past the pool of close ones, or with `?hero=0`): what it can show of their look */
export function instancedLook(look: AvatarLookSpec, shirt: string, hat = false, lanyard = true): AvatarLook {
  return {
    shirt: look.outfit === 2 ? '#eceff0' : shirt,
    trouser: BOTTOM_COLOURS[look.bottom],
    hair: HAIR_COLOURS[look.hairColour][0],
    skin: SKIN_TONES[look.skin][0],
    hairStyle: CUTS[look.hair] ?? 'crop',
    backpack: look.bag === 1,
    kurta: look.outfit === 1,
    lanyard,
    hat,
  };
}
