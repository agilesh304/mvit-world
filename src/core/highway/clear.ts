import type { P2 } from '../world/geo';
import { SERVICE, SIDE_ROADS, VILLAGE, offRoad } from './route';

/** Where something may stand beside the road, and the dice that say what (the same every time) */
export const dice = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Far enough from every road that is drawn, the hedge and the campus's own country */
const sides = SIDE_ROADS.map((r) => {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, z] of r.path) [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
  const cum = [0];
  return { road: { path: r.path as P2[], cum: r.path.map((_, i) => i) as number[], length: cum[0], half: r.half }, x0: x0 - 6, x1: x1 + 6, z0: z0 - 6, z1: z1 + 6 };
});
export function clearOfRoads(x: number, z: number, room: number): boolean {
  if (offRoad(SERVICE, x, z).off < 7 + room || offRoad(VILLAGE, x, z).off < 9.5 + room) return false;
  return !sides.some((q) => x > q.x0 - room && x < q.x1 + room && z > q.z0 - room && z < q.z1 + room && offRoad(q.road, x, z).off < q.road.half + 2 + room);
}
/** The campus's own village and fields inside its treeline are drawn by the campus */
export const inCampus = (x: number, z: number, more = 0): boolean => Math.hypot(x, z + 45) < 326 + more && x > -312;
