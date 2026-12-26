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
/** What the pale concrete covers: the west road's last stretch exactly as its tar was laid (the same samples), then the avenue */
export const AVENUE_SLAB: P2[] = [
  ...(splinePoints(WEST.points, WEST.samples) as P2[]).filter(([, z]) => z > 67.4 && z < AVENUE_PATH[0][1] - 0.5).reverse(),
  ...AVENUE_PATH,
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

/** A place with its own front: a point given in it (+x along the front, +z out of it, as three.js turns a thing by `rot`), on the plan */
interface Frame {
  x: number;
  z: number;
  rot: number;
}
const within = (f: Frame) => {
  const [c, s] = [Math.cos(f.rot), Math.sin(f.rot)];
  return (x: number, z: number): P2 => [f.x + x * c + z * s, f.z - x * s + z * c];
};

/**
 * The Arch Gate (build/southGate.ts), from the drive-through and the photo of 2014: local +x east along it, +z out to the main road. A way through
 * for traffic either side of the middle pier, whose ends slope out to `foot`; then a white leg, a strip of glass, and a terracotta block with a door
 * for people. Real proportions (7.5 m high, 4.2 m clear) made a third larger, so that the camera behind you passes under it
 */
export const ARCH_GATE = ((): Frame & { bay: number; pier: number; leg: number; glass: number; side: number; depth: number; height: number; clear: number; foot: number } => {
  const { x, heading } = avenueAt(159);
  return { x, z: 159, rot: heading, bay: 4.4, pier: 2.8, leg: 0.4, glass: 0.9, side: 2.6, depth: 2.6, height: 7.6, clear: 4.5, foot: 4.6 };
})();
/** From the middle of the gate out: the far edge of each way for traffic, where the terracotta begins, and half the gate's whole width */
export const GATE_BAY = ARCH_GATE.pier / 2 + ARCH_GATE.bay;
export const GATE_SIDE = GATE_BAY + ARCH_GATE.leg + ARCH_GATE.glass;
export const GATE_HALF = GATE_SIDE + ARCH_GATE.side;
/** The doors for people: the middle of each, and how wide they are */
export const GATE_DOOR = { x: GATE_SIDE + 0.99, w: 1.66 } as const;
/** The gate's own frame on the plan */
export const atGate = within(ARCH_GATE);

/**
 * The front of the SMVMCH Hospital Block (build/southHospital.ts): the raised deck under the great canopy, right on the avenue. Local +x runs along it
 * to the north, +z out to the avenue, 0 at the deck's edge. `steps`: the two flights of black granite up to it. The building's face is `deep` behind
 */
export const HOSPITAL = ((): Frame & { half: number; deep: number; floor: number; rise: number; run: number; steps: ReadonlyArray<readonly [number, number]> } => {
  const [a, e] = [besideAvenue(90, -SECTION.wall), besideAvenue(124, -SECTION.wall)];
  return { x: (a[0] + e[0]) / 2, z: (a[1] + e[1]) / 2, rot: Math.atan2(e[0] - a[0], e[1] - a[1]) + Math.PI / 2, half: 16, deep: 9, floor: 0.96, rise: 0.16, run: 0.3, steps: [[-16, -11.5], [1, 6.5]] };
})();
export const atHospital = within(HOSPITAL);

/**
 * The front of SMVMCH, the medical college (build/southCollege.ts), on the west face of the block that has stood there all along: local +x runs south
 * along it, +z out over the plaza to the avenue. `porch`: how far the white portico stands out
 */
export const COLLEGE: Frame & { half: number; porch: number } = { x: 0, z: 83, rot: -Math.PI / 2, half: 17, porch: 5.2 };
export const atCollege = within(COLLEGE);
/** The plaza before it: from the avenue's footpath to the portico, between two hedges. Its fountain, and the planters in a row with it */
export const PLAZA = {
  z0: 71.2, z1: 100.8,
  fountain: { x: -17.4, z: 83, r: 2.5 },
  octagons: [[-17.4, 75.6, 2], [-17.2, 91, 2.2], [-15.6, 96.8, 1.7]] as ReadonlyArray<readonly [number, number, number]>,
} as const;

/** The walls close in on the gate's ends over its last stretch */
const flare = (z: number): number => {
  const t = Math.min(1, Math.max(0, (z - 143) / 12));
  return SECTION.wall + (GATE_HALF - 0.25 - SECTION.wall) * t * t * (3 - 2 * t);
};
/**
 * What edges the avenue, all of it too tall to hop over:
 * - `rails`: the compound wall, a grey plinth with posts and railings: north of the hospital, past the plaza to the gate, along the park road
 * - `lawn`: the low grey wall of the hospital's raised lawn with its palms, from the canopy's steps to the gate
 * - `hedges`: white planters with a clipped hedge, the two ends of the college's plaza
 */
const CORNER = { north: besideAvenue(PLAZA.z0, SECTION.wall), south: besideAvenue(PLAZA.z1, SECTION.wall) };
export const AVENUE_WALLS: { rails: P2[][]; lawn: P2[]; hedges: P2[][] } = {
  rails: [
    [[AVENUE_ANNEX.minX - 0.4, 66.4], besideAvenue(66.4, -SECTION.wall), ...avenueSide(-SECTION.wall, 73, 85, 6), atHospital(HOSPITAL.half + 0.1, 0)],
    [CORNER.south, ...avenueSide(flare, 107, 156, 7), atGate(GATE_HALF - 0.25, 0)],
    [besideAvenue(66.6, SECTION.wall), [-12, 66.9], [-0.4, 66.5]],
  ],
  lawn: [atHospital(-HOSPITAL.half - 0.1, 0), ...avenueSide((z) => -flare(z), 129.5, 156, 6.5), atGate(-GATE_HALF + 0.25, 0)],
  hedges: [[besideAvenue(66.6, SECTION.wall), CORNER.north, [-0.2, PLAZA.z0]], [CORNER.south, [-8.4, PLAZA.z1]]],
};
/** Everywhere one can stand south of the park road, all round: the avenue, the hospital's deck, the plaza, the gate's mouth (verify) */
export const AVENUE_YARD: P2[] = [
  ...AVENUE_WALLS.rails[0].slice(1), atHospital(HOSPITAL.half, -HOSPITAL.deep), atHospital(-HOSPITAL.half, -HOSPITAL.deep), ...AVENUE_WALLS.lawn,
  [-52.2, 164], [-52.6, 184], [-20.4, 179], [-22, 172], ...[...AVENUE_WALLS.rails[1]].reverse(), [-8.4, PLAZA.z1], [0, PLAZA.z1], [0, PLAZA.z0], CORNER.north, besideAvenue(66.6, SECTION.wall),
];
/** The white kerbed planters that lead from the gate to the main road's edge */
export const GATE_PLANTERS: { west: P2[]; east: P2[] } = {
  west: [atGate(-GATE_HALF + 0.3, 1.3), [-50.5, 164.6], [-50.3, 171], [-50.8, 177], [-51.5, 182.9]],
  east: [atGate(GATE_HALF - 0.3, 1.3), [-28.9, 166], [-26.6, 170.6], [-23.4, 174.6], [-20.9, 178]],
};
/** The police barricades across the mouth: the end of the walk, on the main road's shoulder */
export const BARRICADES = { from: [-51.3, 183.2] as P2, to: [-21.0, 178.4] as P2, count: 14 } as const;

/** Street lamps on the verges, between the trees and clear of the canopy; two in the plaza, two at the gate's mouth */
export const AVENUE_LAMPS: P2[] = [[76, -1], [99.5, 1], [127, -1], [140, 1]].map(([z, side]) => besideAvenue(z, side * SECTION.tree)).concat([[-13.7, 73.2], [-12.4, 98.4], atGate(-9.2, 9), atGate(9.4, 7.6)]);

/** One of the avenue's trees */
export interface AvenueTree {
  x: number;
  z: number;
  s: number;
  /** it stands in one of the plaza's planters, which nobody can walk into anyway */
  bed?: true;
}
/**
 * Kept few (leaf cards are the phone's dearest pixels) and where the real ones are: dense down the college's side, none under the hospital's canopy or
 * before the fountain, two in the plaza. The third number: Smooth plants it too
 */
const ROW: ReadonlyArray<readonly [number, number, 0 | 1]> = [
  [70.5, -1, 1], [82, -1, 0], [132.5, -1, 1], [143.5, -1, 0],
  [72, 1, 1], [94.6, 1, 0], [105.3, 1, 1], [115.5, 1, 0], [125.6, 1, 1], [135.9, 1, 0], [146.4, 1, 1],
];
const PLAZA_TREES: ReadonlyArray<readonly [number, number, number, 0 | 1]> = [[-17.4, 75.6, 0.94, 1], [-15.6, 96.8, 0.9, 0]];
export function avenueTrees(density: number): AvenueTree[] {
  const all = density > 0.7;
  return [
    ...ROW.filter(([, , low]) => all || low).map(([z, side], i) => {
      const [x, tz] = besideAvenue(z, side * SECTION.tree);
      return { x, z: tz, s: 1.04 + 0.14 * Math.sin(i * 1.7 + side) };
    }),
    ...PLAZA_TREES.filter(([, , , low]) => all || low).map(([x, z, s]) => ({ x, z, s, bed: true as const })),
  ];
}
/** Light trees beyond the walls at the gate's end, where the plain clumps of the country (shell.ts) would be seen from too near */
export const BACKDROP_TREES: AvenueTree[] = [[-14, 147, 1.3], [-11, 157, 1.5], [-13, 168, 1.3], [-58, 157, 1.4], [-60, 167, 1.5], [-57, 177, 1.3]].map(([x, z, s]) => ({ x, z, s }));
/** The row of palms on the hospital's lawn, from the canopy to the gate (the drive-through) */
export const FORECOURT_PALMS: P2[] = [128.6, 133.4, 138.2, 143, 148].map((z) => besideAvenue(z, -flare(z) - 1.9));

/**
 * Which half of the world is drawn whole. Down the avenue the campus behind you is a skyline: past `enter` the main block is its far massing, and
 * the courtyard, auditorium, parking, canteen, east blocks and pond go (campusScene.ts), with plain silhouettes of the tall ones in the same
 * mesh. Coming back it all returns at `leave`. The band between the two is wider than anybody jogs on the spot, and it lies half way down the
 * avenue, 35 units past the junction, so nothing changes hands near the gates. The player decides; the camera only has a say once it is further back
 * than one on foot ever is (`follow`: turning round swings it from one side of you to the other, and that must change nothing), so a drone looking
 * down the avenue from over the campus keeps the campus
 */
export const SOUTH_SWAP = { enter: 97, leave: 87, follow: 14 } as const;
export const isSouth = (cameraZ: number, playerZ: number, was: boolean): boolean => Math.min(cameraZ + SOUTH_SWAP.follow, playerZ) > (was ? SOUTH_SWAP.leave : SOUTH_SWAP.enter);
