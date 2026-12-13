import type { P2, P3 } from '../../core/world/geo';
import { APJ_DECK_Y, APJ_SPACE_SPEC, ENTRANCE_ARCH_SPEC, apjPoint } from '../../core/world/layout';
import { atCanteen, SMALL_CANTEEN_SITE } from '../../core/world/newsStands';
import { STAR_SITE } from '../teaser/star';

/** Where the Christmas decor stands. Plain numbers: decor.ts builds the meshes, lights.ts the bulbs, verify checks the clearances */
const [CX, , CZ] = APJ_SPACE_SPEC.center;
const PED = APJ_SPACE_SPEC.pedestal;

/** The Starlight Tree, on the round pedestal in the middle of APJ Space */
export const TREE = {
  x: CX,
  z: CZ,
  /** top of the pedestal's coping */
  base: PED.h + 0.1,
  /** six tiers of boughs: bottom edge, height, radius */
  tiers: Array.from({ length: 6 }, (_, i) => ({ y: PED.h + 0.5 + i * 0.78, h: 1.36 - i * 0.08, r: 1.3 - i * 0.19 })),
  /** centre of the gold star on top */
  starY: 6.22,
  /** solid for the player: trunk and boughs above the pedestal */
  collider: { r: 1.05, y0: 0.97, y1: 6.0 },
};
/** The radius of the boughs at height y (0 above the top) */
export const treeRadiusAt = (y: number): number => {
  for (const t of [...TREE.tiers].reverse()) if (y >= t.y && y <= t.y + t.h) return t.r * (1 - (y - t.y) / t.h) * 0.94 + 0.06;
  return 0;
};

/** The black portal frames round the crescent (build/apj.ts draws them from the same spec) */
const F = APJ_SPACE_SPEC.frames;
export const FRAME_ANGLES = Array.from({ length: F.count }, (_, i) => F.a0 + ((F.a1 - F.a0) * i) / (F.count - 1));
export const FRAME = { inner: F.inner, outer: F.outer, tube: F.tube, foot: APJ_DECK_Y, beam: APJ_DECK_Y + F.height - F.tube / 2 };
export const framePost = (r: number, a: number): P2 => apjPoint(r, a);

/** The light canopy: one strand from the star to the inner end of every beam, sagging like a real wire */
export const STRAND_SAG = 0.55;
export const strandEnds = (): Array<[P3, P3]> =>
  FRAME_ANGLES.map((a) => {
    const [x, z] = apjPoint(FRAME.inner - FRAME.tube / 2 - 0.05, a); // tied to the inner post, on the side facing the tree
    const out = [Math.cos(a), Math.sin(a)];
    return [[CX + out[0] * 0.18, TREE.starY - 0.3, CZ + out[1] * 0.18], [x, FRAME.beam + 0.02, z]];
  });
/** Point at t (0..1) along a sagging wire */
export function sagAt([a, b]: [P3, P3], t: number, sag = STRAND_SAG): P3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
}

/** Paper stars (natchathiram): centre, turn, size, the two colours of its points */
export interface LanternSite {
  id: string;
  at: P3;
  rotationY: number;
  r: number;
  colours: [string, string];
  /** where its cord is tied, straight above (none: it stands on a frame) */
  hook?: number;
}
const [GX, , GZ] = ENTRANCE_ARCH_SPEC.position;
const GATE_FRONT = GZ + 1.25 / 2 + 0.32;
const [canteenX, canteenZ] = atCanteen(0, 0.78);
export const LANTERNS: LanternSite[] = [
  // Main Gate: one each side of the opening, on the road face, high enough to clear the NEW EDITION flag and the lintel's downlights
  { id: 'gate-west', at: [GX - 3.85, 3.7, GATE_FRONT], rotationY: 0, r: 0.5, colours: ['#d8283f', '#f2c230'], hook: 4.55 },
  { id: 'gate-east', at: [GX + 3.85, 3.7, GATE_FRONT], rotationY: 0, r: 0.5, colours: ['#f2c230', '#d8283f'], hook: 4.55 },
  // Small Canteen: on top of the signboard
  { id: 'canteen', at: [canteenX, 3.16, canteenZ], rotationY: SMALL_CANTEEN_SITE.rotationY, r: 0.3, colours: ['#2f9b6a', '#f2c230'] },
  // Buddha Courtyard: the star that stood half-made all month, finished, on its trestle
  { id: 'courtyard', at: [STAR_SITE.x, 1.28, STAR_SITE.z], rotationY: STAR_SITE.rotationY, r: 0.78, colours: ['#d8283f', '#f2c230'] },
];

/** Gift boxes on the pedestal, under the lowest boughs */
export const GIFTS: Array<{ a: number; w: number; h: number; colour: string; ribbon: string }> = [
  { a: 0.3, w: 0.36, h: 0.3, colour: '#c22349', ribbon: '#f2c230' },
  { a: 1.5, w: 0.3, h: 0.36, colour: '#2f6fb3', ribbon: '#f4efe6' },
  { a: 2.6, w: 0.4, h: 0.26, colour: '#f2c230', ribbon: '#c22349' },
  { a: 3.7, w: 0.32, h: 0.32, colour: '#2f9b6a', ribbon: '#f2c230' },
  { a: 4.9, w: 0.34, h: 0.28, colour: '#f4efe6', ribbon: '#2f9b6a' },
];
export const GIFT_RADIUS = 0.86;

/** Tap the tree from this close */
export const TREE_TAP_DISTANCE = 18;
