import { createStore } from '../activities/store';
import { decodeLook, defaultLook, encodeLook, sameLook, type AvatarLookSpec } from './spec';
import type { AvatarStyle } from '../characters/avatarMesh';

/**
 * This player's own look (the studio writes it, the avatar and the campus room read it). Kept on the device next to the profile as one
 * short text (`encodeLook`); the silhouette and the shirt's colour are the profile's own (`style`, `color`).
 * The ID on the chest is not in here: it is worn or not in the conduct (data/conduct.ts), one truth for PT Sir and the picture.
 */
export const LOOK_KEY = 'mvit_world_avatar';

const savedStyle = (): AvatarStyle => {
  try {
    const s = (JSON.parse(window.localStorage.getItem('mvit_world_profile') ?? 'null') as { style?: unknown } | null)?.style;
    return s === 'girl' || s === 'neutral' ? s : 'boy';
  } catch {
    return 'boy';
  }
};
/** The saved look, or null when this player has never made one (their silhouette's own default is worn then) */
export function loadLook(): AvatarLookSpec | null {
  if (typeof window === 'undefined') return null;
  try {
    const code = window.localStorage.getItem(LOOK_KEY);
    return code ? decodeLook(code, savedStyle()) : null;
  } catch {
    return null;
  }
}

/** The silhouette in the profile (App writes it when it changes), for the places that draw the player without the profile at hand */
export const myStyle = createStore<AvatarStyle>(typeof window === 'undefined' ? 'boy' : savedStyle());

/** null: never made one, so the silhouette's default */
export const myLook = createStore<AvatarLookSpec | null>(loadLook());

/** The ID on the chest or not (App writes it from the conduct) */
export const myIdOn = createStore<boolean>(true);

let shown: AvatarLookSpec | null = null;
let from: { look: AvatarLookSpec | null; style: AvatarStyle; id: boolean } | null = null;
/** The look this player wears now, the ID as it really is: what the others are told */
export function myLookNow(): AvatarLookSpec {
  const look = myLook.get();
  const style = myStyle.get();
  const id = myIdOn.get();
  if (!shown || !from || from.look !== look || from.style !== style || from.id !== id) {
    from = { look, style, id };
    shown = { ...(look ?? defaultLook(style)), id: id ? 1 : 0 };
  }
  return shown;
}

export function setMyLook(look: AvatarLookSpec, save = true): void {
  if (!sameLook(look, myLook.get())) myLook.set(look);
  if (!save || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOOK_KEY, encodeLook(look));
  } catch {
    // a full or closed storage: the look lasts for this visit
  }
}
