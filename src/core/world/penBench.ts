import { APJ_SPACE_SPEC, apjPoint } from './layout';

/**
 * The Pen Fight Arena: one of the stone benches on the outer walk of APJ Space, with a deeper slab than its neighbours so that a pen is
 * big enough to grab on a phone. Its own axes: x to the right and z towards someone who stands on the outer side and looks over the bench
 * at the black frames. y = 0 is the top of the slab.
 */
const ANGLE = (104 * Math.PI) / 180;
const RADIUS = 16.03;
const [X, Z] = apjPoint(RADIUS, ANGLE);

export const PEN_BENCH = {
  x: X,
  z: Z,
  rotationY: Math.PI / 2 - ANGLE,
  width: 1.45,
  depth: 1.0,
  slab: 0.1,
  ground: APJ_SPACE_SPEC.lawnLevel,
  height: 0.46,
  /** top of the slab */
  y: APJ_SPACE_SPEC.lawnLevel + 0.46,
};

const C = Math.cos(PEN_BENCH.rotationY);
const S = Math.sin(PEN_BENCH.rotationY);

/** From the axes of the bench to the campus */
export const atBench = (x: number, z: number): [number, number] => [PEN_BENCH.x + x * C + z * S, PEN_BENCH.z - x * S + z * C];
/** and back */
export const toBench = (wx: number, wz: number): [number, number] => {
  const [dx, dz] = [wx - PEN_BENCH.x, wz - PEN_BENCH.z];
  return [dx * C - dz * S, dx * S + dz * C];
};

/** Height of the ground under a pen that has left the slab: the brick walk, or the striped lawn of the south bed on the outer side (APJ_SOUTH_BED) */
export const floorBelowBench = (z: number): number => (z > PEN_BENCH.depth / 2 + 0.07 ? -PEN_BENCH.y + PEN_BENCH.ground + 0.01 : -PEN_BENCH.height);

const standing = (x: number, y: number, z: number): [number, number, number] => {
  const [wx, wz] = atBench(x, z);
  return [wx, y, wz];
};
/** The rival's end of the bench. A friend stands here between matches and waves people over (npcs/greeter.ts) */
export const RIVAL_SPOT = standing(1.34, PEN_BENCH.ground, 0);
/** Looking along the bench, at whoever shoots from the other end */
export const RIVAL_YAW = PEN_BENCH.rotationY - Math.PI / 2;
/** Where the player waits while the match is on, at the left end of the bench (centre of the body capsule) */
export const PLAYER_SPOT = standing(-1.3, PEN_BENCH.ground + 0.85, 0);
/** Reaches past the friend, so that the button already says "Pen fight" when you walk up to them */
export const BENCH_REACH = 3;
