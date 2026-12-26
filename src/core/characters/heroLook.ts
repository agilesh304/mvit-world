import * as THREE from 'three';
import { createStore } from '../activities/store';
import { BAGS, HAIRS, OG, PRESETS, SHIRTS, TRIM, TROUSERS, isOg, packLook, readLook, type HeroLook, type PresetId } from '../data/look';
import { isPreviewHost } from '../net/host';
import type { HeroUniforms } from './heroRig';

const KEY = 'mvit_world_look_v1';
const start = (): HeroLook => {
  if (typeof window === 'undefined') return OG;
  // for shots: `?wearing=<number>` (packLook) or a preset's name, whatever this device has kept
  const asked = isPreviewHost() ? new URLSearchParams(window.location.search).get('wearing') : null;
  if (asked) return asked in PRESETS ? PRESETS[asked as PresetId] : readLook(Number(asked));
  try {
    return readLook(Number(window.localStorage.getItem(KEY)));
  } catch {
    return OG;
  }
};
/** The player's own look. The avatar reads it every frame, the campus card sends it along */
export const playerLookNow = createStore<HeroLook>(start());
export function keepLook(look: HeroLook): void {
  playerLookNow.set(look);
  try {
    if (isOg(look)) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, String(packLook(look)));
  } catch {
    // private window: it lasts the visit
  }
}

/** The look on one hero's material. `shirt: false` leaves the shirt's channels alone: a match's jersey, or another student's own colour, has them */
export function wearLook(u: HeroUniforms, look: HeroLook, capColour: THREE.ColorRepresentation, covered: boolean, shirt = true): void {
  if (shirt) {
    u.uTint.value = look.shirt || look.weave ? 1 : 0;
    u.uShirt.value.set(SHIRTS[look.shirt]);
    u.uWeave.value = look.weave;
    u.uTrim.value.set(look.trim ? SHIRTS[look.trim] : TRIM);
  } else u.uWeave.value = 0;
  u.uTrouser.value.set(TROUSERS[look.trousers]);
  u.uTrouserMix.value = look.trousers ? 1 : 0;
  u.uHair.value.set(HAIRS[look.hair]);
  u.uHairMix.value = look.hair ? 1 : 0;
  // under a cap or the Santa hat the hair lies as it always did
  u.uCut.value = covered ? 0 : look.cut;
  u.uPack.value.set(BAGS[look.bag]);
  u.uCap.value.set(look.cap ? BAGS[look.cap] : capColour);
}
