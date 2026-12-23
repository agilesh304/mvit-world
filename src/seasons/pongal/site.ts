import type { P2, P3 } from '../../core/world/geo';
import { CAMPUS_ANCHORS } from '../../core/world/anchors';
import { ROTUNDA_SPEC, towerPoint } from '../../core/world/layout';
import { POSTCARD_SPOT } from '../../core/world/playables';

/**
 * Where everything of the Pongal campus stands. Plain numbers: decor.ts and kolam.ts build it, steam.ts breathes over it, index.tsx makes it
 * solid and verify checks the clearances. All of it lies on one line from the gate: thoranam, kolam, pot, Buddha, red tower
 */
const [GX, , GZ] = CAMPUS_ANCHORS.ENTRANCE_ARCH.position;
/** The top of the courtyard's bricks; its pale rim (0.082) runs under the big kolam's far edge, so every kolam lies just over that */
const BRICKS = 0.078;
export const GROUND = 0.0855;

/** The big kolam lies round the courtyard's photo spot, inside the gate's open leaves */
export const KOLAM = { x: POSTCARD_SPOT.x, z: POSTCARD_SPOT.z, r: 2.62 } as const;
/** Two small sikku kolams on the bricks either side of it */
export const SIDE_KOLAMS: readonly P2[] = [[-4.75, 6.35], [4.75, 6.35]];
export const SIDE_KOLAM_R = 1.0;

/** The clay pot on its hearth, between the kolam and the Buddha's planter */
export const POT = {
  x: 0,
  z: 5.36,
  ground: BRICKS,
  /** the hearth's height, the pot's widest radius, and its mouth: where the milk boils over and the steam leaves */
  hearth: 0.27,
  r: 0.52,
  mouth: 1.2,
  mouthR: 0.35,
  /** solid for the player */
  collider: { r: 0.66, h: 1.3 },
} as const;
/** The action button offers the pot this near its middle (a step off the hearth); its name shows from a little further (from the gate it would
 *  lie on the Buddha), and a cheer boils it over from anywhere on the kolam */
export const AT_POT = 2.1;
export const NAMED_POT = 3.2;
export const BY_POT = 7;

/** Sugarcane, tied in two bundles that flank the pot. `lean`: how far a bundle's top goes out to its side */
export const CANES = [
  { x: -1.36, z: 5.2, lean: -0.34 },
  { x: 1.36, z: 5.2, lean: 0.34 },
] as const;
export const CANE = { height: 3.05, r: 0.2 } as const;

/** Plantain trees tied to the gate's two posts, on the road side */
const POST_X = CAMPUS_ANCHORS.ENTRANCE_ARCH.width / 2 - 0.5;
export const PLANTAINS: readonly P2[] = [[GX - POST_X, GZ + 0.93], [GX + POST_X, GZ + 0.93]];
export const PLANTAIN_R = 0.15;

/** The painted clay bull that stands for Mattu Pongal, west of the kolam, looking at the pot */
export const BULL = { x: -5.75, z: 8.55, yaw: 2.02, plinth: 0.14, half: [0.46, 0.98] as const, h: 1.7 } as const;

/** Little clay lamps round the kolam's rim, clear of the straight way in (bearings from its middle, 0 along +x) */
export const LAMPS: readonly P3[] = [0.32, 0.86, Math.PI - 0.86, Math.PI - 0.32, Math.PI + 0.36, -0.36].map((a): P3 => [KOLAM.x + Math.cos(a) * (KOLAM.r + 0.16), GROUND, KOLAM.z + Math.sin(a) * (KOLAM.r + 0.16)]);

/** Mango-leaf and marigold thoranam: a string from `a` to `b` (its two tied ends), facing `yaw`, sagging `sag` in the middle, `loops` swags under it */
export interface Thoranam {
  id: string;
  a: P3;
  b: P3;
  yaw: number;
  sag: number;
  loops: number;
}
const OPEN = 3.3;
/** Under the gate's lintel, on the road's face and on the courtyard's */
const UNDER = 3.6;
/** Round the front of the red tower's entrance canopy: its rim (radius, height of the underside), in straight pieces between bearings */
const rim = (deg: number): P3 => {
  const a = (deg * Math.PI) / 180;
  const [x, z] = towerPoint([Math.cos(a) * ROTUNDA_SPEC.canopyRim[0], Math.sin(a) * ROTUNDA_SPEC.canopyRim[1]]);
  return [x, ROTUNDA_SPEC.canopyY - 0.04, z];
};
const CANOPY_CUTS = [128, 109, 90, 71, 52];
export const THORANAMS: readonly Thoranam[] = [
  { id: 'gate-road', a: [GX - OPEN, UNDER, GZ + 0.84], b: [GX + OPEN, UNDER, GZ + 0.84], yaw: 0, sag: 0.1, loops: 6 },
  { id: 'gate-court', a: [GX + OPEN, UNDER, GZ - 0.84], b: [GX - OPEN, UNDER, GZ - 0.84], yaw: Math.PI, sag: 0.1, loops: 6 },
  ...CANOPY_CUTS.slice(1).map((deg, i): Thoranam => ({ id: `tower-${i}`, a: rim(CANOPY_CUTS[i]), b: rim(deg), yaw: Math.PI / 2 - ((deg + CANOPY_CUTS[i]) * Math.PI) / 360, sag: 0.05, loops: 2 })),
];
/** The lowest any of it hangs: over everybody's head */
export const HANGS_TO = 2.02;
