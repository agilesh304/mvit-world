import { SPORTS_GROUND_SPEC } from '../../world/layout';

/**
 * The Super Over on the Sports Ground's own cricket strip (SPORTS_GROUND_SPEC.cricket, its stumps already drawn by props.ts): the batter's
 * end is the north one, nearer the footpath. Pure numbers for the scene, the spot and verify
 */
const C = SPORTS_GROUND_SPEC.cricket;
/** z of the stumps at each end (props.ts: `c.hl - 1.1` from the middle) */
export const STUMPS_NEAR_Z = C.z + (C.hl - 1.1);
export const STUMPS_FAR_Z = C.z - (C.hl - 1.1);
/** the popping crease in front of the batter's stumps, and the bowler's release point */
export const CREASE_Z = STUMPS_NEAR_Z - 1.22;
export const RELEASE: [number, number, number] = [C.x - 0.15, 2.1, STUMPS_FAR_Z + 1.0];
export const STRIP_X = C.x;

/** Where the player stands to bat ("Bat a Super Over"): beside the batter's stumps, off the strip */
export const CRICKET_SPOT = { x: C.x + 1.6, z: STUMPS_NEAR_Z + 0.4, reach: 2.0 };

/** The lens behind the stumps, down the strip; an upright phone stands further back with a wider lens */
export function overShot(aspect: number): { eye: [number, number, number]; look: [number, number, number]; fov: number } {
  const upright = aspect < 1;
  return {
    eye: [C.x + 0.55, upright ? 1.9 : 1.6, STUMPS_NEAR_Z + (upright ? 3.4 : 2.2)],
    look: [C.x, 0.35, STUMPS_FAR_Z + 1.5],
    fov: upright ? 66 : 48,
  };
}
