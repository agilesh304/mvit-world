import type { P2 } from '../geo';

/**
 * The brick yard round the globe and the college's side of it, off the user's photos of 26 Dec 2026 (the globe, the palm lawn and the north wing, all of
 * November 2014) and measured on their satellite pictures. **Nandhini Canteen is here**: the long open ground floor straight across from the globe, between
 * the rose tower and the white stairs (the user, and `globe-roundabout.png`), not in the college's front by the plaza as Google's pin has it.
 * World units; the block's north wall is `wall`, everything below stands before it, towards the globe (-z)
 */
export const YARD = {
  wall: 67.5,
  /** the globe's round island: its white kerb's outer edge. Inside `NY_SPOTS`' ring for the ground crackers (3.4), which stays as it was */
  island: 3.3,
  /** the rose tower with the tall strip of blue glass */
  tower: { x0: 1.1, x1: 6.9, z0: 63.4, h: 14.4 },
  /** the canteen: a floor a small step up, open to the yard under a white slab on slim columns; its board stands on the slab's edge */
  canteen: { x0: 6.9, x1: 15.1, z0: 64.4, floor: 0.12, slab: 2.95, counter: [66.35, 66.95] as const, board: { x: 11, y: 3.2, w: 5.2, h: 1.118 } },
  /** the white stairs that stand out beside it */
  stairs: { x0: 15.1, x1: 18.8, z0: 65.5, h: 12.2 },
  /**
   * The tall terracotta frame round the corner of the college's court: two legs that meet at a corner, open round that corner to the ground, one pillar
   * on each leg, an opening over a sill past it
   */
  frame: { x: 21.2, z: 60, east: 29.4, south: 67.5, thick: 0.6, h: 10.9, open: 7.9, sill: 1.95, pillar: [1.65, 2.2] as const, solid: 4.3 },
  /** the round end of the east wing */
  round: { x0: 29.4, x1: 36, z0: 55, z1: 63.9, floors: 4 },
  /** the slim blue tower where the two wings meet */
  joint: { x0: 32.6, x1: 36, z0: 33.8, z1: 37, h: 14.9 },
} as const;

/** Its tan pavers, worn pale (the globe's photo) */
export const BRICKS = '#c8aa89';

/** The yard's paving, piece by piece: from the park road to the globe's ring, from the ring straight to the canteen, from the ring to the frame */
export const YARD_PAVING: Readonly<Record<'fromRoad' | 'toCanteen' | 'apron' | 'toFrame' | 'court', readonly P2[]>> = {
  fromRoad: [[0.4, 49.4], [-1.4, 51.6], [-3.6, 55], [-5.4, 58.6], [-6.2, 61], [-5.6, 64.7], [-1.4, 64.7], [-1.4, 61.7], [0.8, 61.7], [0.8, 59.8], [3.1, 56.5], [3.9, 54.5], [5.3, 53.3], [7, 54.2], [7.3, 51.6]],
  toCanteen: [[6.8, 51.6], [11.4, 50], [14, 51], [13.4, 51.8], [13.1, 54.2], [13, 62.2], [7.5, 62.2], [6.9, 54]],
  apron: [[-1.4, 61.7], [20.9, 61.7], [20.9, 67.5], [-0.2, 67.5], [-0.2, 64.7], [-3, 64.7]],
  toFrame: [[11, 50], [13.8, 47.4], [14.2, 44], [15, 43.6], [15.2, 47], [17.8, 49.8], [21, 52.4], [23.6, 55], [24.2, 58.8], [24.2, 59.7], [20.9, 59.7], [20.9, 61.8], [19.8, 61.8], [19.8, 59.6], [19, 56.3], [15.7, 52.2], [13.9, 50.9]],
  court: [[20.9, 59.7], [29.4, 59.7], [29.4, 67.5], [20.9, 67.5]],
};
/** Beds inside white kerbs: one on each side of the way to the canteen. Their trees were there before them */
export const YARD_BEDS: ReadonlyArray<readonly P2[]> = [
  [[5.2, 53.1], [6.9, 54], [7.5, 61.6], [0.6, 61.6], [0.6, 59.7], [2.9, 56.4], [3.7, 54.4]],
  [[13.9, 50.9], [15.7, 52.2], [19, 56.3], [19.8, 59.6], [19.8, 61.6], [13, 61.6], [13, 54.2], [13.3, 51.7]],
];
/** The white kerb of the palm lawn before the east wing, yellow flowers along it: from the round bed by the globe to the foot of the frame */
export const LAWN_KERB: readonly P2[] = [[15.1, 43.7], [15.2, 47], [17.8, 49.8], [21, 52.4], [23.6, 55], [24.2, 58.8], [24.2, 59.6]];
/** Palms on that lawn (foliage.ts) */
export const YARD_PALMS: readonly P2[] = [[20.6, 48.4], [24.6, 50.8], [27.2, 46.6], [22.4, 44.4], [30.4, 50], [26.8, 54.6], [31.6, 43.4], [27.4, 39.6]];
/** Small round-headed trees: four on the globe's island, off the line along which the camera follows you to the canteen, and six in the two beds [x, z, height] */
export const YARD_TOPIARY: ReadonlyArray<readonly [number, number, number]> = [
  [7.7, 42.6, 1.55], [4.4, 43.7, 1.6], [7.4, 47.3, 1.45], [4.7, 46.9, 1.5],
  [6.2, 55.4, 1.9], [5.9, 60.6, 1.8], [2.2, 60.4, 1.85], [14.3, 56.6, 1.9], [14.2, 60.6, 1.8], [18.6, 60.6, 1.85],
];

/** For verify: from the globe to the counter, round to the frame and into the court behind it, and in from the road */
export const YARD_WALKS: Readonly<Record<'to the canteen' | 'to the frame' | 'from the road', readonly P2[]>> = {
  'to the canteen': [[9.6, 50.2], [10.2, 55], [10.4, 60], [10.8, 63.6], [10.8, 65.6]],
  'to the frame': [[13, 48.8], [15.6, 50.4], [19.4, 53.8], [21.8, 57.4], [22, 60.8], [24.6, 63.6]],
  'from the road': [[-4.4, 62.6], [-2.2, 58], [1.6, 53.8], [3.6, 50.6]],
};
