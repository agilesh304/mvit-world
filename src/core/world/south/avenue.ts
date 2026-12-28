import type { P2 } from '../geo';
import { AVENUE_ANNEX, ROAD_SPLINES, splinePoints } from '../layout';

/**
 * The tree-lined avenue from the junction by the Black Steps down to the forecourt, the Arch Gate and the main road (docs/surroundings-spec, phase 1).
 * **Every position is measured on the user's four satellite pictures of 26 Dec 2026**, laid over the plan by places both have (the courtyard, APJ Space,
 * the plaza's pond, the canopy's corners): good to a unit or so. What things look like is from their drive-through and photos. OpenStreetMap's line of the
 * avenue is only held against this one (verify). Campus units; +z runs down the avenue, away from MVIT; +x is the college's side, -x the hospital's
 */
export const AVENUE_WIDTH = 5.6;
/** Where the campus's own west road is drawn to, and the avenue begins: in the junction's wide concrete (build/terrain.ts) */
export const WEST_ROAD_END = 47;
const WEST = ROAD_SPLINES.find((r) => r.id === 'west-road')!;
/** A point of the west road at height z */
const onWest = (z: number): [number, number] => {
  const line = splinePoints(WEST.points, 200);
  const i = line.findIndex((p) => p[1] <= z);
  const [a, b] = [line[i - 1], line[i]];
  return [a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]), z];
};
/**
 * The middle of the way: out of the west road, over the junction between the park's corner and the hospital's hedge, straight along the plaza and the
 * canopy's edge, then slowly over the forecourt to the middle of the gate and out to the main road
 */
export const AVENUE_LINE: P2[] = [
  onWest(WEST_ROAD_END - 1), [-31.9, 56], [-28.7, 65.5], [-26.6, 74], [-26.2, 82], [-26.2, 98], [-26.3, 110], [-27.2, 121], [-29.8, 131], [-33.6, 141], [-37.4, 151.5], [-40, 161.5], [-40.6, 168.9], [-41, 184],
];
export const AVENUE_SPINE: P2[] = splinePoints(AVENUE_LINE as Array<[number, number]>, 180);
/** Where the road between its kerbs opens into the forecourt */
export const ROAD_END = 133;
/** The road itself, as drawn */
export const AVENUE_PATH: P2[] = AVENUE_SPINE.filter((p) => p[1] < ROAD_END);

/** A point of the way at height z (it only ever runs south), and the way it heads there (radians: x = sin, z = cos) */
export function avenueAt(z: number): { x: number; heading: number } {
  const line = AVENUE_SPINE;
  const at = line.findIndex((p) => p[1] >= z);
  const i = at < 0 ? line.length - 1 : Math.max(1, at);
  const [a, b] = [line[i - 1], line[i]];
  const t = (z - a[1]) / (b[1] - a[1]);
  return { x: a[0] + (b[0] - a[0]) * t, heading: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
/** `off` units beside the middle, square to the way: + is the college's side, - the hospital's */
export function besideAvenue(z: number, off: number): P2 {
  const { x, heading } = avenueAt(z);
  return [x + Math.cos(heading) * off, z - Math.sin(heading) * off];
}
/** A line along the avenue from z0 to z1 at that distance beside it, a point every `step` */
export function avenueSide(off: number, z0: number, z1: number, step = 7): P2[] {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  return Array.from({ length: n + 1 }, (_, i) => besideAvenue(z0 + ((z1 - z0) * i) / n, off));
}

/**
 * Across the way, from its middle out. On the college's side: a raised kerb, brick paving with the trees in square pits near the kerb, wall. `path`: the
 * part of the paving nothing stands in. On the hospital's: a narrow brick walk to `walk`, then the hedge, the deck or the palms' lawn as far as `bed`
 */
export const SECTION = { kerb: 3.12, tree: 4.15, path: [5.2, 7.4] as readonly [number, number], wall: 8.2, walk: 4.7, bed: 7.2 } as const;
/** The kerb's height: a step anybody takes without noticing, and a hair under the lamps' pools of light (campusScene.ts) */
export const KERB_H = 0.1;
/** The kerbs' middle, from the way's */
export const KERB_AT = SECTION.kerb + 0.16;
/** The kerbs, from the junction to the forecourt; `painted`: black and yellow along the plaza (the night drive) */
export const KERBS: ReadonlyArray<{ side: 1 | -1; z0: number; z1: number; painted?: true }> = [
  { side: 1, z0: 66, z1: 99.5, painted: true }, { side: 1, z0: 99.5, z1: ROAD_END }, { side: -1, z0: 65, z1: ROAD_END },
];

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
 * The Arch Gate (build/southGate.ts), from the drive-through and the photo of 2014, where the satellite has it, square to the way: local +x is the
 * college's side, +z out to the main road. A way through for traffic either side of the middle pier, whose ends slope out to `foot`; then a white leg, a
 * strip of glass, and a terracotta block with a door for people. A little larger than life, so that the camera behind you passes under it
 */
export const ARCH_GATE: Frame & { bay: number; pier: number; leg: number; glass: number; side: number; depth: number; height: number; clear: number; foot: number } = {
  x: -40.6, z: 168.9, rot: 0, bay: 4, pier: 2.4, leg: 0.4, glass: 0.7, side: 2.3, depth: 2.6, height: 7.6, clear: 4.5, foot: 4.4,
};
/** From the middle of the gate out: the far edge of each way for traffic, where the terracotta begins, and half the gate's whole width */
export const GATE_BAY = ARCH_GATE.pier / 2 + ARCH_GATE.bay;
export const GATE_SIDE = GATE_BAY + ARCH_GATE.leg + ARCH_GATE.glass;
export const GATE_HALF = GATE_SIDE + ARCH_GATE.side;
/** The doors for people: the middle of each, and how wide they are */
export const GATE_DOOR = { x: GATE_SIDE + 0.99, w: 1.66 } as const;
/** The gate's own frame on the plan */
export const atGate = within(ARCH_GATE);

/**
 * The front of the SMVMCH Hospital Block (build/southHospital.ts), square to the avenue, its canopy's edge over the kerb: the raised deck under it.
 * Local +x runs along it to the north, +z out to the avenue, 0 at the deck's edge. `steps`: the two flights of black granite up to it. The building's face
 * is `deep` behind and runs on past the deck to both `ends`; its middle part stands `face` before that, round `axis`, between fins `portal` to each side
 */
export const HOSPITAL: Frame & { half: number; deep: number; floor: number; rise: number; run: number; steps: ReadonlyArray<readonly [number, number]>; axis: number; portal: number; face: number; ends: readonly [number, number] } = {
  x: -31, z: 100.2, rot: Math.PI / 2, half: 16, deep: 9.8, floor: 0.96, rise: 0.16, run: 0.42, steps: [[-16, -11.5], [1, 6.5]], axis: 2.6, portal: 8, face: 0.8, ends: [-27.8, 32.6],
};
export const atHospital = within(HOSPITAL);
/** The plane of its front wall */
const FACE = HOSPITAL.x - HOSPITAL.deep;

/**
 * The front of SMVMCH, the medical college (build/southCollege.ts), on the west face of the block that has stood there all along: local +x runs south
 * along it, +z out over the plaza to the avenue. `porch`: how far the white portico and the terrace it stands on come out. `recess`: half the width of the
 * middle part, between the two wings. `floor`: the terrace; `steps`: from where to where along the front its two flights of granite go down to the plaza
 */
export const COLLEGE: Frame & { half: number; porch: number; recess: number; floor: number; rise: number; run: number; steps: readonly [number, number] } = {
  x: 0, z: 84.5, rot: -Math.PI / 2, half: 17, porch: 5.2, recess: 7.7, floor: 0.64, rise: 0.16, run: 0.42, steps: [8, 11.4],
};
export const atCollege = within(COLLEGE);
/** One of the plaza's eight-cornered beds: lotus on water, a palm in a planter, a lawn with an agave, a tree */
export interface PlazaBed {
  x: number;
  z: number;
  r: number;
  kind: 'lotus' | 'palm' | 'agave' | 'tree';
}
const ROUND: P2 = [-14.1, 84.5];
/** A point of the plaza from its round pond: `a` along the avenue (+ south), `v` towards it (- towards the portico) */
export const atPlaza = (a: number, v: number): P2 => [ROUND[0] - v, ROUND[1] + a];
/**
 * The plaza before it, off the drone's pictures of 2024: a floor two steps up round the pond (`core`, with a `bay` towards the front and one towards the
 * avenue), a lotus pond on each of its four sides (`ponds` and the two lotus beds) and steps down between them at the four corners
 */
export const PLAZA = {
  z0: 67.6, z1: 102.3,
  fountain: { x: ROUND[0], z: ROUND[1], r: 1.75 },
  floor: 0.32,
  core: [[-2.2, -3.55], [2.2, -3.55], [4.85, -1.35], [4.85, 1.35], [2.2, 3.55], [-2.2, 3.55], [-4.85, 1.35], [-4.85, -1.35]].map(([a, v]) => atPlaza(a, v)) as readonly P2[],
  bays: [-1, 1].map((s) => [[-2.2, 3.55 * s], [2.2, 3.55 * s], [1.05, 4.9 * s], [-1.05, 4.9 * s]].map(([a, v]) => atPlaza(a, v))) as ReadonlyArray<readonly P2[]>,
  /** each as three pieces without a hollow corner (their colliders), and its whole edge */
  ponds: ([[-1, 7.8, 5.5, 4.3], [1, 8.35, 5.9, 4.7]] as const).map(([s, far, side, wide]) => {
    const p = (a: number, v: number) => atPlaza(a, v * s);
    return {
      edge: [p(-2.25, far), p(2.25, far), p(wide, side), p(2.3, 3.65), p(1.1, 5), p(-1.1, 5), p(-2.3, 3.65), p(-wide, side)],
      parts: [
        [p(-2.25, far), p(2.25, far), p(1.1, 5), p(-1.1, 5)],
        [p(2.25, far), p(wide, side), p(2.3, 3.65), p(1.1, 5)],
        [p(-2.25, far), p(-1.1, 5), p(-2.3, 3.65), p(-wide, side)],
      ],
    };
  }) as ReadonlyArray<{ edge: readonly P2[]; parts: ReadonlyArray<readonly P2[]> }>,
  beds: ([[7.3, 0, 2.35, 'lotus'], [-7.3, 0, 2.35, 'lotus'], [10.6, -4.2, 1.35, 'palm'], [-11.5, -4.6, 1.4, 'palm'], [14.6, -0.3, 2.05, 'agave'], [-14.4, 0.5, 1.75, 'tree']] as const)
    .map(([a, v, r, kind]) => { const [x, z] = atPlaza(a, v); return { x, z, r, kind }; }) as readonly PlazaBed[],
} as const;

/**
 * The forecourt: a wide open floor of concrete inside the gate, where the avenue, the road round the college's south side and the one behind the hospital meet.
 * `east`, `west`: the mouths of those two roads (the user's own map and the satellite), from one side to the other. A boom is down across both: you see
 * down them, you do not walk them
 */
export const SIDE_MOUTHS = { east: [[-22.4, 137], [-23.2, 143.2]], west: [[-51.3, 156.8], [-51.3, 166.2]] } as const satisfies Record<string, readonly [P2, P2]>;
/**
 * The Vinayagar Temple beside it (the user's map and the satellite; what it looks like is from their photo across the forecourt and the one from the road): a flat
 * roof on slim square pillars, open all round; `shrine`, the dark room under the golden tower, fills the north half, the rest is a hall you walk through
 */
export const TEMPLE = { x0: -31.9, x1: -23, z0: 149.6, z1: 161.6, floor: 0.28, shrine: { x0: -30, x1: -24.6, z0: 151, z1: 156.6 }, tower: [-27.3, 153.2] as P2 } as const;
/** Its bed of bushes on the forecourt's side */
export const TEMPLE_BED: P2[] = [[-35, 150.4], [-32.5, 150.4], [-32.5, 157], [-35, 157]];
/** The white planter with the tall palm before the gate's middle pier (the drive-through) */
export const GATE_ISLAND = { x: -41, z: 162.4, r: 1 } as const;
/** The sunken garden behind the forecourt's low wall: a round brick floor among white curved walls, a small pond */
export const SUNKEN_GARDEN = { x: -55.6, z: 143, r: 7.8, pond: [-61, 138.8, 2.1] } as const;

/**
 * What edges all this, every piece of it too tall to hop over:
 * - `rails`: the compound wall, a grey plinth with posts and railings: beside the hospital, past the plaza to the forecourt, from the temple towards the gate,
 *   along the park road
 * - `cream`: the last piece on each side up to the gate's ends: cream and terracotta panels with a pierced star in each, a red coping (the photos from the road)
 * - `low`: the forecourt's low grey wall from the hospital's corner past the garden
 * - `hedges`: white planters with a clipped hedge, the two ends of the college's plaza (the north one inside the wall along the park road)
 */
export const AVENUE_WALLS: { rails: P2[][]; cream: P2[][]; low: P2[][]; hedges: P2[][] } = {
  rails: [
    [[AVENUE_ANNEX.minX - 0.4, 66.4], [FACE - 0.4, 66.4], [FACE - 0.4, 68]],
    [besideAvenue(PLAZA.z1, SECTION.wall), ...avenueSide(SECTION.wall, 108, 131, 6), SIDE_MOUTHS.east[0]],
    [SIDE_MOUTHS.east[1], [TEMPLE.x1, TEMPLE.z0]],
    [[TEMPLE.x1 + 0.1, TEMPLE.z1 - 0.3], [-22.8, 166.4]],
    [[-21.9, 66.6], [-12, 66.7], [0.2, 66.4], [0.2, 67.7]],
  ],
  low: [
    [[FACE, 128], [-40.3, 131.8], [-42.4, 136.6], [-46.3, 142], [-46.2, 149], [-49.3, 152.6], SIDE_MOUTHS.west[0]],
  ],
  cream: [[[-22.8, 166.4], atGate(GATE_HALF - 0.2, 0)], [atGate(-GATE_HALF + 0.2, 0), SIDE_MOUTHS.west[1]]],
  hedges: [[[-21.9, PLAZA.z0], [-5.6, PLAZA.z0]], [besideAvenue(PLAZA.z1, SECTION.wall), [0.2, PLAZA.z1]]],
};
/** The two beds with a low grey wall between the avenue and the hospital's own yards, from where to where along it: a hedge towards the junction, the palms' lawn towards the gate */
export const YARD_BEDS = { hedge: [65.4, 81.4], palms: [119.4, 132.4] } as const;

/** Floors of concrete and pavers: the junction with the yard north of the canopy, the yard south of it, the forecourt */
export const FLOORS: { junction: P2[]; yard: P2[]; forecourt: P2[] } = {
  junction: [[-37.2, WEST_ROAD_END], [-37.4, 55.6], [-39.4, 62], [FACE - 0.2, 66.2], [FACE, 84.2], [-30.4, 84.2], [-30.6, 66], [-28.9, 60.6], [-28.6, WEST_ROAD_END]],
  yard: [[FACE, 116.2], [-30.4, 116.2], [-31.2, 122], [-33.4, 131.4], [-34.8, 134.8], [-40.4, 132], [FACE, 128]],
  forecourt: [
    besideAvenue(130.4, 3), AVENUE_WALLS.rails[1][AVENUE_WALLS.rails[1].length - 2], SIDE_MOUTHS.east[0], [-20.6, 137.2], [-21.4, 143.2], SIDE_MOUTHS.east[1], [TEMPLE.x1, TEMPLE.z0], [-22.8, 166.4],
    atGate(GATE_HALF, 0), atGate(-GATE_HALF, 0), SIDE_MOUTHS.west[1], [-53.6, 166.2], [-53.6, 156.8], ...[...AVENUE_WALLS.low[0]].reverse().slice(0, -1), besideAvenue(130.4, -3),
  ],
};
/**
 * Outside the gate: the white low walls that lead from its ends to the main road's edge, and between its two ways the long island with the pines and the
 * blue board (the satellite, the drive-through)
 */
export const GATE_PLANTERS: { west: P2[]; east: P2[]; island: P2[] } = {
  west: [atGate(-GATE_HALF + 0.3, 1.3), [-48.1, 176], [-47.7, 181], [-47.9, 185.4]],
  east: [atGate(GATE_HALF - 0.3, 1.3), [-34.4, 176.2], [-35.8, 178.2], [-35.8, 182.8], [-35.1, 185]],
  island: [[-41.3, 173.8], [-40.3, 177], [-40, 182.8], [-40.6, 184.4], [-43, 184.6], [-43.5, 181], [-42.4, 175.4]],
};
/** The police barricades across the two ways: the end of the walk, on the main road's shoulder. One straight line with the island in it */
/** The second gap, on the left as one leaves, stands open: riders go out there onto the highway (core/highway), nobody on foot does (tag `feet`) */
export const BARRICADES = { from: [-47.8, 184.2] as P2, to: [-35.8, 183] as P2, gaps: [[0.05, 0.36], [0.67, 0.98]] as ReadonlyArray<readonly [number, number]>, each: 2 } as const;
/** Everywhere one can stand south of the park road, all round: the avenue, the hospital's deck and yards, the plaza, the forecourt, the gate's mouth (verify) */
export const AVENUE_YARD: P2[] = [
  [FACE, 66.4], ...AVENUE_WALLS.low[0], ...[...AVENUE_WALLS.cream[1]].reverse(), ...GATE_PLANTERS.west, ...[...GATE_PLANTERS.east].reverse(), ...[...AVENUE_WALLS.cream[0]].reverse(), AVENUE_WALLS.rails[3][0],
  ...[...AVENUE_WALLS.rails[2]].reverse(), ...[...AVENUE_WALLS.rails[1]].reverse(), [0, PLAZA.z1], [0, 66.4], [-12, 66.7], [-21.9, 66.6],
];

/**
 * Street lamps: the first three on the verges, with a notice board on the post; two in the forecourt, two in the plaza, two at the gate's mouth.
 * None before the canopy
 */
export const AVENUE_LAMPS: P2[] = [besideAvenue(76, -4), besideAvenue(112.4, SECTION.tree), besideAvenue(126, -4), [-45.2, 151], [-32.8, 148], atCollege(-14.6, 6.1), atCollege(14.9, 6.1), [-46.6, 177.4], [-35, 173.4]];

/** One of the avenue's trees */
export interface AvenueTree {
  x: number;
  z: number;
  s: number;
  /** it stands in a pit of its own in the paving, or in one of the plaza's beds: planted whatever is paved round it */
  bed: true;
  /** in a square pit (south.ts) */
  pit: boolean;
  /** the avenue's own are dark, one by the garden is in red flower; none: the campus's greens */
  color?: string;
}
/**
 * Kept few (leaf cards are the phone's dearest pixels) and where the satellite has the big crowns: down the college's side past the plaza, at both ends of the
 * hospital's hedge, before the temple, by the gate, over the garden's wall. None under the canopy or before the fountain. [x, z, Smooth plants it too, in a pit]
 */
const ROW: ReadonlyArray<readonly [number, number, 0 | 1, boolean]> = [
  [...besideAvenue(67.2, -5.9), 1, false], [...besideAvenue(79.4, -5.9), 0, false],
  [...besideAvenue(107.4, SECTION.tree), 1, true], [...besideAvenue(117.6, SECTION.tree), 0, true], [...besideAvenue(128.2, SECTION.tree), 1, true],
  [-28.8, 146, 1, true], [-34, 164.2, 0, true], [-44.6, 139.4, 0, false], [-52.4, 152.4, 1, false],
];
/** old rain trees: big, and darker than the campus's own */
const SHADE = ['#46702c', '#3b6229', '#507830'];
const TREE_BED = PLAZA.beds.find((b) => b.kind === 'tree')!;
/** One in its bed, one in a pit at the plaza's south end */
export const PLAZA_TREES: ReadonlyArray<readonly [number, number, number, 0 | 1]> = [[TREE_BED.x, TREE_BED.z, 0.94, 1], [-18.6, 97.4, 0.92, 0]];
export function avenueTrees(density: number): AvenueTree[] {
  const all = density > 0.7;
  return [
    ...ROW.filter(([, , low]) => all || low).map(([x, z, , pit], i) => ({ x, z, s: 1.24 + 0.12 * Math.sin(i * 1.7 + 1), bed: true as const, pit, color: x < -44 && z < 145 ? '#8a5a33' : SHADE[i % SHADE.length] })),
    ...PLAZA_TREES.filter(([, , , low]) => all || low).map(([x, z, s]) => ({ x, z, s, bed: true as const, pit: x !== TREE_BED.x })),
  ];
}
/** Light trees beyond the walls, where the plain clumps of the country (shell.ts) would be seen from too near: the college's garden, round the temple, south of the gate */
export const BACKDROP_TREES: Array<Pick<AvenueTree, 'x' | 'z' | 's'>> = [[-14.6, 107, 1.3], [-15.6, 135, 1.3], [-18, 147, 1.3], [-17.4, 158, 1.5], [-24, 172.6, 1.3], [-54.4, 172, 1.5], [-55.6, 181, 1.3]].map(([x, z, s]) => ({ x, z, s }));
/** The palms on the lawn beside the avenue from the canopy to the forecourt, one in the hedge, the tall one before the gate */
export const FORECOURT_PALMS: P2[] = [...[120.8, 124.2, 127.8, 131.2].map((z) => besideAvenue(z, -6)), besideAvenue(73.4, -6), [GATE_ISLAND.x, GATE_ISLAND.z]];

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
