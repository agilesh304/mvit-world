import type { ChunkId } from './build/context';
import { AUD } from './build/auditorium';
import { AUDITORIUM_SPEC } from './layout';

export type NewsStandId = 'main-block' | 'apj-space' | 'veranda';

export interface NewsStand {
  id: NewsStandId;
  /** foot of the stand, on the floor it stands on */
  position: [number, number, number];
  /** 0 faces +Z */
  rotationY: number;
  /** merged into this chunk, so the stands add no draw calls of their own */
  chunk: ChunkId;
}

/** Body of the stand, shared by geometry, collider and tap target */
export const STAND_SIZE = { width: 0.84, depth: 0.5, height: 1.72 };
/** How close you have to be for the prompt and the E key */
export const STAND_REACH = 2.6;

/** A spot on the auditorium veranda, given in the metres of its cross-section (see AUD) */
const onVeranda = (x: number, z: number): [number, number, number] => {
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  return [ax + x * s, AUD.veranda.floorY * s, az + z * s];
};

/** Along the corridor wall, just before the steps to the dining hall: pilaster 8 of 10 */
const PILASTER_X = 10.36;

export const NEWS_STANDS: NewsStand[] = [
  // Right of the rotunda entrance, turned towards people who cross the courtyard
  { id: 'main-block', position: [5.6, 0.06, -10.4], rotationY: -0.48, chunk: 'courtyard' },
  // Between the planter and the plaza, in view from the arrival point
  { id: 'apj-space', position: [27.5, 0.07, -9.1], rotationY: -0.6, chunk: 'apj' },
  { id: 'veranda', position: onVeranda(PILASTER_X, AUD.veranda.wallZ + 0.38 + 0.26), rotationY: 0, chunk: 'auditorium' },
];

/**
 * Reserved for the Small Canteen: the empty wall bay right beside the veranda stand. The counter backs on to the wall and leaves
 * a lane to walk past. `npm run verify` fails if anything is built here before the canteen is.
 */
export const SMALL_CANTEEN_SITE = {
  position: onVeranda(PILASTER_X - 2.3, AUD.veranda.wallZ + 0.65),
  rotationY: 0,
  width: 3.4,
  depth: 1.35,
};

export function standNear(x: number, z: number): NewsStand | null {
  let best: NewsStand | null = null;
  let reach = STAND_REACH;
  for (const s of NEWS_STANDS) {
    const d = Math.hypot(s.position[0] - x, s.position[2] - z);
    if (d < reach) {
      reach = d;
      best = s;
    }
  }
  return best;
}
