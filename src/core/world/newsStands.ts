import type { ChunkId } from './build/context';
import { AUD, HALL_HALF } from './build/auditorium';
import { AUDITORIUM_SPEC, BLUE_SHEDS } from './layout';

export type NewsStandId = 'main-block' | 'apj-space' | 'veranda';

export interface NewsStand {
  id: NewsStandId;
  /** foot of the stand, on the floor it stands on */
  position: [number, number, number];
  /** 0 faces +Z */
  rotationY: number;
  /** merged into this chunk, so the stands add no draw calls of their own */
  chunk: ChunkId;
  /** Distance from the middle of the stand to a wall behind it. The flag slides forward instead of cutting into that wall */
  wallBehind?: number;
  /** Upper limit for the flag, where something stands next to it */
  flagMax?: number;
}

/** Body of the stand, shared by geometry, collider and tap target */
export const STAND_SIZE = { width: 0.84, depth: 0.5, height: 1.72 };
/**
 * The headline board over the masthead, above a reader's head, so it is seen from behind whoever stands at the rack (8 by 5, as its picture:
 * textures.ts NEWS_SHEET.poster). `rim`: the board round the print
 */
export const STAND_POSTER = { width: 1.2, y0: 1.77, y1: 2.52, rim: 0.03 } as const;
/** How close you have to be for the prompt and the E key */
export const STAND_REACH = 2.6;

/** A spot on the auditorium veranda, given in the metres of its cross-section (see AUD) */
export const onVeranda = (x: number, z: number): [number, number, number] => {
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  return [ax + x * s, AUD.veranda.floorY * s, az + z * s];
};

/** Depth of the ochre pilasters on the corridor wall, and the gap to the stand, in the same metres */
const PILASTER = 0.38;
const OFF_PILASTER = 0.26;
/** Along the corridor wall at its west end, one bay from the canteen: pilaster 2 of 10 */
const PILASTER_X = -14.504;

export const NEWS_STANDS: NewsStand[] = [
  // Right of the rotunda entrance, turned towards people who cross the courtyard
  { id: 'main-block', position: [5.6, 0.06, -10.4], rotationY: -0.48, chunk: 'courtyard' },
  // Between the planter and the plaza, in view from the arrival point
  { id: 'apj-space', position: [27.5, 0.07, -9.1], rotationY: -0.6, chunk: 'apj' },
  { id: 'veranda', position: onVeranda(PILASTER_X, AUD.veranda.wallZ + PILASTER + OFF_PILASTER), rotationY: 0, chunk: 'auditorium', wallBehind: OFF_PILASTER * AUDITORIUM_SPEC.scale, flagMax: 1.25 },
];

const [SHED_X, SHED_Z, SHED_W] = BLUE_SHEDS[0];
/** Wall of the blue-roofed shed that the stall leans on, and the middle of the stall to that wall */
export const CANTEEN_WALL_X = SHED_X + SHED_W / 2;
export const CANTEEN_BACK = 0.72;

/**
 * The Small Canteen: in the corridor between the auditorium and the blue-roofed shed. The stall backs on to the shed and looks along the
 * veranda, so it closes the view for anyone walking west. Built by build/canteen.ts; where to stand and what opens is in spots.ts.
 */
export const SMALL_CANTEEN_SITE = {
  position: [CANTEEN_WALL_X + CANTEEN_BACK, 0.05, SHED_Z - 0.95] as [number, number, number],
  rotationY: Math.PI / 2,
  width: 3.4,
  depth: 1.35,
};

/** From the stall's own axes (x along the counter, z towards the customer) to the campus */
export const atCanteen = (x: number, z: number): [number, number] => {
  const { position: [cx, , cz], rotationY } = SMALL_CANTEEN_SITE;
  const [c, s] = [Math.cos(rotationY), Math.sin(rotationY)];
  return [cx + x * c + z * s, cz - x * s + z * c];
};

/** Seats of the hangout. Shared by build/canteen.ts, which draws them, and seats.ts, which lets people sit down */
export const HALL_END_X = AUDITORIUM_SPEC.position[0] - HALL_HALF * AUDITORIUM_SPEC.scale;
export const [, DECK, DECK_EDGE] = onVeranda(0, AUD.veranda.floorZ);
export const SEAT_DEPTH = 0.36;
/** Benches out of the walking line: [x, floor, z, length, rotationY] */
export const CANTEEN_SEATS: Array<[number, number, number, number, number]> = [
  [CANTEEN_WALL_X + 0.26, 0.05, SMALL_CANTEEN_SITE.position[2] + 2.9, 1.5, Math.PI / 2], // under the canopy, against the shed
  [7.5, DECK, DECK_EDGE - 0.25, 2.1, 0], // on the edge of the veranda, opposite the campus board
  [HALL_END_X - 0.27, 0.05, AUDITORIUM_SPEC.position[2] + 0.25, 1.8, Math.PI / 2], // against the end wall of the hall
];
