import type { P2 } from '../world/geo';
import { BRIDGES, ENDS, FINISH, LENGTH, OPENINGS, PER_METRE, ROAD, SERVICE, SLIP, VILLAGE, along, at, offRoad, railOff, SIDE_ROADS } from './route';

/**
 * What stands beside the road until its own shops and signs come (Step 2, from the owner's video): trees, palms, a kilometre stone, lamps in the middle by
 * the three villages. **Nothing in here pretends to be a real place**: it is planting, the same kind the country round there has, strewn by a fixed dice
 */
const dice = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Yellow-topped stones, one a kilometre, at the left edge */
export const STONES: ReadonlyArray<{ x: number; z: number; yaw: number; s: number }> = (() => {
  const out: Array<{ x: number; z: number; yaw: number; s: number }> = [];
  for (let s = SLIP.to + 420 * PER_METRE; s < ENDS.to; s += 1000 * PER_METRE) {
    const p = at(s);
    const q = at(s, railOff(p.gap) + 0.55);
    out.push({ x: q.x, z: q.z, yaw: q.yaw, s });
  }
  return out;
})();

/** Lamps stand in the middle for so far either side of a village */
const LIT = 210;
export const LAMPS: readonly number[] = (() => {
  const out: number[] = [];
  for (const c of [BRIDGES[0].s, BRIDGES[1].s, FINISH + 60]) for (let s = c - LIT; s <= c + LIT; s += 35) if (!OPENINGS.some((o) => Math.abs(s - o.s) < o.half + 1)) out.push(s);
  return out;
})();

export interface Plant {
  x: number;
  z: number;
  /** along the highway, to know when it is near */
  s: number;
  scale: number;
  turn: number;
  tint: number;
}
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

export const PLANTS: { trees: readonly Plant[]; palms: readonly Plant[] } = (() => {
  const [trees, palms]: [Plant[], Plant[]] = [[], []];
  const random = dice(332);
  for (let s = 40; s < LENGTH - 40; s += 13) for (const side of [1, -1] as const) {
    // now a row by the road, now an open field with a clump far out in it
    const thick = 0.5 + 0.5 * Math.sin(s * 0.011 + side * 1.7) * Math.sin(s * 0.0037 + side);
    if (random() > 0.35 + 0.6 * thick) continue;
    const near = random() < 0.62;
    const d = side * (near ? ROAD.limit + 2.4 + random() * 5 : ROAD.limit + 12 + random() * 75);
    const p = at(s + random() * 9, d);
    if (inCampus(p.x, p.z) || !clearOfRoads(p.x, p.z, 1.2)) continue;
    const q = { x: p.x, z: p.z, s, scale: 0.85 + random() * 0.75, turn: random() * 6.28, tint: random() };
    // coconut and palmyra stand together, by the fields
    if (Math.sin(s * 0.02 + side * 2) > 0.25 ? random() < 0.72 : random() < 0.16) palms.push({ ...q, scale: 0.95 + random() * 0.5 });
    else trees.push(q);
  }
  // and along the service road and the last of the village road, a row of its own
  for (const [road, from] of [[SERVICE, 20], [VILLAGE, 190]] as const) for (let k = from; k < road.length - 14; k += 15) {
    const i = Math.min(road.path.length - 2, Math.floor((k / road.length) * (road.path.length - 1)));
    const [a, b] = [road.path[i], road.path[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // the campus's side of the service road, both sides of the other
    for (const side of road === SERVICE ? [1] : [1, -1]) {
      if (random() < 0.3) continue;
      const off = (road === SERVICE ? 9.4 : 11.4) + random() * 4;
      const [nx, nz] = [((b[1] - a[1]) / l) * side, (-(b[0] - a[0]) / l) * side];
      const [x, z] = [a[0] + nx * off, a[1] + nz * off];
      if (inCampus(x, z) || offRoad(SERVICE, x, z).off < 9 || offRoad(VILLAGE, x, z).off < 11 || Math.abs(along(x, z).d) < ROAD.limit) continue;
      const q = { x, z, s: along(x, z).s, scale: 0.8 + random() * 0.6, turn: random() * 6.28, tint: random() };
      (random() < 0.3 ? palms : trees).push(q);
    }
  }
  const order = (p: Plant, q: Plant) => p.s - q.s;
  return { trees: trees.sort(order), palms: palms.sort(order) };
})();
