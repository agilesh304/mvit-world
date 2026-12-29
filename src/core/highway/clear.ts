import { SERVICE, SIDE_ROADS, VILLAGE, nearRoad } from './route';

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
export function clearOfRoads(x: number, z: number, room: number): boolean {
  if (nearRoad(SERVICE.path, x, z, 7 + room) || nearRoad(VILLAGE.path, x, z, 9.5 + room)) return false;
  return !SIDE_ROADS.some((r) => nearRoad(r.path, x, z, r.half + 2 + room));
}
/** The campus's own village and fields inside its treeline are drawn by the campus */
export const inCampus = (x: number, z: number, more = 0): boolean => Math.hypot(x, z + 45) < 326 + more && x > -312;
