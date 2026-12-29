import { clearOfRoads, dice, inCampus } from './clear';
import { ENDS, LENGTH, OPENINGS, PER_METRE, ROAD, SERVICE, SLIP, VILLAGE, along, at, isOpen, offRoad, railOff, roadAt, sideLimit } from './route';
import { LANE_TREES } from './lane';
import { SHOPS_FROM, TOWN } from './town';

/**
 * What stands beside the road but its houses (town.ts): trees, palms, a kilometre stone, lamps down the middle, the posts of the signs. **Nothing in here
 * pretends to be a real place**: it is planting, the same kind the country round there has, strewn by a fixed dice
 */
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

/** Lamps with an arm to each side, down the middle all the way */
export const LAMPS: readonly number[] = (() => {
  const out: number[] = [];
  for (let s = ENDS.from + 12; s <= ENDS.to - 6; s += 38) if (!isOpen(s, 3)) out.push(s);
  return out;
})();

/** What is printed over and beside the road (prints.ts): `way` 1 for whoever rides out, -1 for whoever comes back; `over` reaches over the carriageway */
export type SignId = 'village' | 'thanks' | 'stop' | 'out1' | 'out2' | 'out3' | 'home1' | 'home2' | 'left' | 'turn' | 'nostop' | 'nh' | 'slow';
export interface Sign {
  id: SignId;
  s: number;
  way: 1 | -1;
  /** where its post stands, off the middle */
  d: number;
  over: boolean;
}
export const SIGNS: readonly Sign[] = (() => {
  const out: Sign[] = [];
  const edge = (s: number, way: 1 | -1) => way * (railOff(at(s).gap) + 0.7);
  const over = (id: SignId, s: number, way: 1 | -1) => out.push({ id, s, way, d: edge(s, way), over: true });
  over('out1', 905, 1);
  over('out2', 2230, 1);
  over('out3', 3260, 1);
  over('home2', 3130, -1);
  over('home1', 2060, -1);
  over('home1', 1230, -1);
  for (const o of OPENINGS) for (const way of [1, -1] as const) {
    // told a good way before, and a keep-left on the nose of the kerb itself
    out.push({ id: 'turn', s: o.s - way * (o.half + 34), way, d: edge(o.s - way * (o.half + 34), way), over: false }, { id: 'left', s: o.s + way * (o.half + 0.7), way, d: 0, over: false });
  }
  for (const [id, s, way] of [['nh', 1050, 1], ['nostop', 1440, 1], ['nh', 2480, 1], ['nostop', 2700, 1], ['slow', 1900, 1], ['slow', 3480, 1], ['nh', 3900, -1], ['nostop', 1960, -1], ['nh', 2400, -1], ['slow', 1500, -1], ['nostop', 3420, -1]] as const) if (!isOpen(s, 5)) out.push({ id, s, way, d: edge(s, way), over: false });
  return out;
})();
/** The green board over the end of the village road, on two posts: where it stands, and which way the road goes there */
export const VILLAGE_BOARD = (() => {
  const p = roadAt(VILLAGE, VILLAGE.path.reduce((n, q, i) => (q[0] > -313 ? VILLAGE.cum[i] : n), 0), { x: 0, z: 0, yaw: 0 });
  return { ...p, half: 5.3, s: along(p.x, p.z).s };
})();
/** Whatever a wheel can run into beside the road */
export const POSTS: ReadonlyArray<{ x: number; z: number; s: number; r: number }> = [
  ...STONES.map((q) => ({ x: q.x, z: q.z, s: q.s, r: 0.24 })),
  ...SIGNS.filter((q) => q.d !== 0).map((q) => {
    const p = at(q.s, q.d);
    return { x: p.x, z: p.z, s: q.s, r: q.over ? 0.18 : 0.08 };
  }),
  ...[1, -1].map((w) => ({ x: VILLAGE_BOARD.x + Math.cos(VILLAGE_BOARD.yaw) * w * VILLAGE_BOARD.half, z: VILLAGE_BOARD.z - Math.sin(VILLAGE_BOARD.yaw) * w * VILLAGE_BOARD.half, s: VILLAGE_BOARD.s, r: 0.16 })),
].sort((a, b) => a.s - b.s);

export interface Plant {
  x: number;
  z: number;
  /** along the highway, to know when it is near */
  s: number;
  scale: number;
  turn: number;
  tint: number;
  /** by the village road (lane.ts) */
  lane?: true;
}
export const PLANTS: { trees: readonly Plant[]; palms: readonly Plant[] } = (() => {
  const [trees, palms]: [Plant[], Plant[]] = [[], []];
  const random = dice(332);
  for (let s = 40; s < LENGTH - 40; s += 13) for (const side of [1, -1] as const) {
    // now a row by the road, now an open field with a clump far out in it
    const thick = 0.5 + 0.5 * Math.sin(s * 0.011 + side * 1.7) * Math.sin(s * 0.0037 + side);
    if (random() > 0.35 + 0.6 * thick) continue;
    // (in a village behind its houses)
    const near = random() < 0.62 && sideLimit(s, side) === ROAD.limit;
    const d = side * (near ? ROAD.limit + 2.4 + random() * 5 : ROAD.limit + 14 + random() * 73);
    const p = at(s + random() * 9, d);
    if (inCampus(p.x, p.z) || !clearOfRoads(p.x, p.z, 1.2)) continue;
    const q = { x: p.x, z: p.z, s, scale: 0.85 + random() * 0.75, turn: random() * 6.28, tint: random() };
    // coconut and palmyra stand together, by the fields
    if (Math.sin(s * 0.02 + side * 2) > 0.25 ? random() < 0.72 : random() < 0.16) palms.push({ ...q, scale: 0.95 + random() * 0.5 });
    else trees.push(q);
  }
  // the plots left green between the houses
  TOWN.green.forEach((g) => {
    if (!clearOfRoads(g.x, g.z, 1)) return;
    const q = { ...g, scale: 0.8 + random() * 0.65, turn: random() * 6.28, tint: random() };
    (random() < 0.34 ? palms : trees).push(q);
  });
  // and along the village road up to its last shops, a row of its own
  const road = VILLAGE;
  for (let k = 190; k < road.length - 14; k += 15) {
    const i = Math.min(road.path.length - 2, Math.floor((k / road.length) * (road.path.length - 1)));
    const [a, b] = [road.path[i], road.path[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (a[0] < SHOPS_FROM + 4) break;
    for (const side of [1, -1]) {
      if (random() < 0.3) continue;
      const off = 11.4 + random() * 4;
      const [nx, nz] = [((b[1] - a[1]) / l) * side, (-(b[0] - a[0]) / l) * side];
      const [x, z] = [a[0] + nx * off, a[1] + nz * off];
      if (inCampus(x, z) || offRoad(SERVICE, x, z).off < 9 || offRoad(VILLAGE, x, z).off < 11 || Math.abs(along(x, z).d) < ROAD.limit) continue;
      const q = { x, z, s: along(x, z).s, scale: 0.8 + random() * 0.6, turn: random() * 6.28, tint: random() };
      (random() < 0.3 ? palms : trees).push(q);
    }
  }
  // those that shade the way from the gate, in the campus's own country
  for (const { palm, ...q } of LANE_TREES) (palm ? palms : trees).push({ ...q, lane: true });
  const order = (p: Plant, q: Plant) => p.s - q.s;
  return { trees: trees.sort(order), palms: palms.sort(order) };
})();
