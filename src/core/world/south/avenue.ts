import type { P2 } from '../geo';
import { AVENUE_ANNEX, ROAD_SPLINES, splinePoints } from '../layout';

/**
 * The tree-lined avenue from the junction by the Black Steps down to the Arch Gate and the main road (docs/surroundings-spec, phase 1): measured on
 * the satellite picture the campus was measured on and on the user's drive-through. Everything here is by hand; OpenStreetMap's line of the same
 * avenue is only held against it (verify). Campus units; +z runs down the avenue, away from MVIT
 */
export const AVENUE_WIDTH = 5.6;
const WEST = ROAD_SPLINES.find((r) => r.id === 'west-road')!;
/** Where the campus's own west road ends and this begins */
const HEAD: P2 = [WEST.points[0][0], WEST.points[0][1]];
/** The middle of the road: from the end of the west road through the gate to the near edge of the main road */
export const AVENUE_LINE: P2[] = [HEAD, [-32.4, 114], [-35, 129], [-38.1, 144], [-41, 159], [-42.6, 172], [-43.35, 184.8]];
/** The same as drawn: it begins a step up the west road, so that no crack shows where they meet */
export const AVENUE_PATH: P2[] = [
  ((): P2 => {
    const [a, b] = splinePoints(WEST.points, WEST.samples);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) / l, a[1] + (b[1] - a[1]) / l];
  })(),
  ...splinePoints(AVENUE_LINE as Array<[number, number]>, 36),
];
/** The whole way, the west road's last stretch by the junction included: what stands along it is set out on this */
export const AVENUE_SPINE: P2[] = splinePoints([[-32.2, 58], [-31.7, 72], [-31.1, 86], ...(AVENUE_LINE as Array<[number, number]>)], 160);

/** A point of the way at height z (it only ever runs south), and the way it heads there (radians: x = sin, z = cos) */
export function avenueAt(z: number): { x: number; heading: number } {
  const line = AVENUE_SPINE;
  const i = Math.min(line.length - 1, Math.max(1, line.findIndex((p) => p[1] >= z)));
  const [a, b] = [line[i - 1], line[i]];
  const t = (z - a[1]) / (b[1] - a[1]);
  return { x: a[0] + (b[0] - a[0]) * t, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
/** `off` units beside the middle, square to the way: + is east (the college's side), - west (the hospital's) */
export function besideAvenue(z: number, off: number): P2 {
  const { x, heading } = avenueAt(z);
  return [x + Math.cos(heading) * off, z - Math.sin(heading) * off];
}
/** A line along the avenue from z0 to z1 at that distance beside it, a point every `step` */
export function avenueSide(off: number | ((z: number) => number), z0: number, z1: number, step = 7): P2[] {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const z = z0 + ((z1 - z0) * i) / n;
    return besideAvenue(z, typeof off === 'number' ? off : off(z));
  });
}

/** Across the way, from its middle out: kerb, planted verge with the trees and lamps, brick footpath, wall */
export const SECTION = { kerb: 3.15, tree: 4.15, path: [5.2, 7.6] as readonly [number, number], wall: 8.4 } as const;

/**
 * The Arch Gate, a clean stand-in for phase 2 (no lettering): local +x east along it, +z out to the main road. Two ways through for traffic either
 * side of the middle pier, a gate for people at each end. Terracotta outer piers as in the drive-through, not the orange of 2014
 */
export const ARCH_GATE = ((): { x: number; z: number; rot: number; bay: number; pier: number; side: number; walk: number; post: number; depth: number; height: number; clear: number } => {
  const { x, heading } = avenueAt(159);
  return { x, z: 159, rot: heading, bay: 5.2, pier: 2.6, side: 2.2, walk: 1.7, post: 0.5, depth: 1.6, height: 8.8, clear: 6.4 };
})();
/** Half the gate's whole width, to the outside of its end posts */
export const GATE_HALF = ARCH_GATE.pier / 2 + ARCH_GATE.bay + ARCH_GATE.side + ARCH_GATE.walk + ARCH_GATE.post;
/** The gate's own frame on the plan */
export function atGate(x: number, z: number): P2 {
  const G = ARCH_GATE;
  const [c, s] = [Math.cos(G.rot), Math.sin(G.rot)];
  return [G.x + x * c + z * s, G.z - x * s + z * c];
}

/** The walls open out to the gate's ends over its last stretch */
const flare = (z: number): number => {
  const t = Math.min(1, Math.max(0, (z - 143) / 12));
  return SECTION.wall + (GATE_HALF - 0.25 - SECTION.wall) * t * t * (3 - 2 * t);
};
/**
 * The compound walls: a low plinth with railings, the avenue's edge on both sides from the junction to the gate. West: the hospital's frontage, and
 * back along its north side; east: the college's grounds, and along the south side of the park road
 */
export const AVENUE_WALLS: { west: P2[]; east: P2[] } = {
  west: [[AVENUE_ANNEX.minX - 0.4, 66.4], besideAvenue(66.4, -SECTION.wall), ...avenueSide((z) => -flare(z), 73, 156, 7.5), atGate(-GATE_HALF + 0.25, 0)],
  east: [besideAvenue(66.6, SECTION.wall), ...avenueSide(flare, 73, 156, 7.5), atGate(GATE_HALF - 0.25, 0)],
};
/** The wall that shows why the grass ends south of the park road; its first stretch also shuts off the strip behind the avenue's east wall */
export const PARK_ROAD_WALL: P2[] = [besideAvenue(66.6, SECTION.wall), [-12, 66.9], [-0.4, 66.5]];
/** The white kerbed planters that lead from the gate to the main road's edge */
export const GATE_PLANTERS: { west: P2[]; east: P2[] } = {
  west: [atGate(-GATE_HALF + 0.3, 1), [-50.5, 164.6], [-50.3, 171], [-50.8, 177], [-51.5, 182.9]],
  east: [atGate(GATE_HALF - 0.3, 1), [-28.9, 166], [-26.6, 170.6], [-23.4, 174.6], [-20.9, 178]],
};
/** The police barricades across the mouth: the end of the walk, on the main road's shoulder */
export const BARRICADES = { from: [-51.3, 183.2] as P2, to: [-21.0, 178.4] as P2, count: 14 } as const;

/** Street lamps on the verges, between the trees: on the west side by the hospital's front, then turn about */
export const AVENUE_LAMPS: P2[] = [[76, -1], [98, 1], [120, -1], [141, 1]].map(([z, side]) => besideAvenue(z, side * SECTION.tree)).concat([atGate(-9.2, 9), atGate(8.2, 5)]);

/** One of the avenue's trees */
export interface AvenueTree {
  x: number;
  z: number;
  s: number;
}
/** Kept few and even (leaf cards are the phone's dearest pixels): one every 11 units a side on Full, about 15 on Smooth, turn about */
export const AVENUE_TREES = { from: 71, to: 149, pitch: 11.2 } as const;
export function avenueTrees(density: number): AvenueTree[] {
  const { from, to, pitch } = AVENUE_TREES;
  const step = pitch / Math.max(0.7, Math.min(1, density));
  const out: AvenueTree[] = [];
  for (const side of [-1, 1]) for (let i = 0, z = from + (side > 0 ? step / 2 : 0); z <= to; i++, z += step) {
    const [x, tz] = besideAvenue(z, side * SECTION.tree);
    if (AVENUE_LAMPS.some(([lx, lz]) => Math.hypot(lx - x, lz - tz) < 2.6)) continue;
    out.push({ x, z: tz, s: 1.02 + 0.14 * Math.sin(i * 1.7 + side) });
  }
  return out;
}
/** Light trees beyond the walls at the gate's end, where the plain clumps of the country (shell.ts) would be seen from too near */
export const BACKDROP_TREES: AvenueTree[] = [[-14, 147, 1.3], [-11, 157, 1.5], [-13, 168, 1.3], [-58, 157, 1.4], [-60, 167, 1.5], [-57, 177, 1.3]].map(([x, z, s]) => ({ x, z, s }));
/** Coconut palms on the hospital's forecourt, behind its wall (the drive-through) */
export const FORECOURT_PALMS: P2[] = [[78, -11.4], [92, -11.2], [106, -11.4], [119, -11.2]].map(([z, off]) => besideAvenue(z, off));

/**
 * Which half of the world is drawn whole. Down the avenue the campus behind you is a skyline: past `enter` the main block is its far massing, and
 * the courtyard, auditorium, parking, canteen, east blocks, pond and signs go (campusScene.ts), with plain silhouettes of the tall ones in the same
 * mesh. Coming back it all returns at `leave`. The band between the two is wider than anybody jogs on the spot, and it lies half way down the
 * avenue, 35 units past the junction, so nothing changes hands near the gates. The player decides; the camera only has a say once it is further back
 * than one on foot ever is (`follow`: turning round swings it from one side of you to the other, and that must change nothing), so a drone looking
 * down the avenue from over the campus keeps the campus
 */
export const SOUTH_SWAP = { enter: 97, leave: 87, follow: 14 } as const;
export const isSouth = (cameraZ: number, playerZ: number, was: boolean): boolean => Math.min(cameraZ + SOUTH_SWAP.follow, playerZ) > (was ? SOUTH_SWAP.leave : SOUTH_SWAP.enter);
