import * as THREE from 'three';
import type { P2 } from './geo';

/**
 * Canonical campus plan. Units are ~1.2 m. Everything was measured on the rectified satellite image
 * (0.34 units per pixel of public/debug/satellite-mvit.jpg) with roof lean removed, then checked against the
 * drone footage. +Z = towards the Main Gate, -X = west road, origin = Buddha plinth.
 */
export interface DistrictZone {
  id:
    | 'courtyard' | 'main_block' | 'auditorium' | 'open_ground' | 'entrance'
    | 'pond' | 'central_park' | 'gazebo' | 'parking';
  label: string;
  center: [number, number, number];
  radius: number;
  teleportPos: [number, number, number];
  teleportYaw: number;
}

export const WORLD_BOUNDS = { minX: -52, maxX: 60, minZ: -152, maxZ: 64 };

export const SATELLITE_CALIBRATION = {
  url: '/debug/satellite-mvit.jpg',
  width: 448 * 0.34,
  depth: 540 * 0.34,
  position: [(224 - 137) * 0.34, 0.2, (270 - 386) * 0.34] as [number, number, number],
};

export const PLAYER_SPAWN = {
  /** On the brick apron outside the gate: portal, Buddha and rotunda line up on the X = 0 axis */
  position: [0, 0.9, 15.4] as [number, number, number],
  /** yaw = 0 places the camera at +Z looking towards -Z */
  yaw: 0,
};

// ---------------------------------------------------------------- Main block
export const FLOOR_H = 2.75;
export const WING_FLOORS = 5;
export const WING_ROOF_Y = FLOOR_H * WING_FLOORS;
export const PARAPET_H = 0.85;

export const COURTYARD_SPEC = {
  center: [0, 0, 0] as [number, number, number],
  brickRadius: 9.7,
  outerRadius: 11.0,
  curbRadius: 4.5,
  lawnRadius: 4.1,
  discRadius: 2.7,
  curbH: 0.42,
  discH: 0.72,
};

export const ROTUNDA_SPEC = {
  position: [0, 0, -18.2] as [number, number, number],
  radius: 4.3,
  /** straight glass flanks run back into the wings from the drum */
  backZ: -26,
  mainTopY: FLOOR_H * 6,
  lanternTopY: FLOOR_H * 6 + 2.35,
  height: FLOOR_H * 6 + 2.95,
  haloRadius: 6.0,
  canopyRadius: 6.4,
  canopyY: 2.62,
};

export type BayKind = 'window' | 'narrow' | 'slot' | 'pilaster' | 'endPilaster' | 'blank' | 'pier';
export interface Bay {
  kind: BayKind;
  width: number;
}

/** Left wing front, from the rotunda outwards (from the drone footage) */
export const LEFT_FRONT_BAYS: Bay[] = [
  { kind: 'narrow', width: 2.7 },
  { kind: 'pier', width: 0.7 },
  { kind: 'window', width: 3.2 },
  { kind: 'pier', width: 1.0 },
  { kind: 'slot', width: 3.0 },
  { kind: 'pier', width: 1.0 },
  { kind: 'window', width: 3.0 },
  { kind: 'pilaster', width: 1.05 },
  { kind: 'window', width: 3.6 },
  { kind: 'pilaster', width: 1.05 },
  { kind: 'window', width: 3.6 },
  { kind: 'blank', width: 2.2 },
  { kind: 'window', width: 3.6 },
  { kind: 'endPilaster', width: 1.75 },
];
const bayWidth = (bays: Bay[]) => bays.reduce((s, b) => s + b.width, 0);
export const LEFT_FRONT = {
  start: [-5.6, -15.2] as P2,
  /** unit direction along the facade, away from the rotunda */
  dir: [-0.668, 0.744] as P2,
  length: bayWidth(LEFT_FRONT_BAYS),
};
const along = (o: P2, d: P2, s: number): P2 => [o[0] + d[0] * s, o[1] + d[1] * s];
export const LEFT_NOSE: P2 = along(LEFT_FRONT.start, LEFT_FRONT.dir, LEFT_FRONT.length);

/**
 * Right wing front: a short white section, then 7 window bays between 8 yellow pilasters. Each bay turns a little
 * further towards the courtyard, which gives the real building its concave sweep.
 */
export const RIGHT_FRONT = {
  start: [6.6, -17.4] as P2,
  whiteLength: 8.0,
  bays: 7,
  bayWidth: 4.15,
  headingStart: 0.11,
  headingEnd: 0.29,
  endWidth: 2.2,
  /** Crimson stair stands in this bay, against its left pilaster */
  stairBay: 2,
};
export interface FacadeSeg {
  a: P2;
  b: P2;
}
export const RIGHT_FRONT_SEGMENTS: { white: FacadeSeg; bays: FacadeSeg[]; end: FacadeSeg } = (() => {
  const R = RIGHT_FRONT;
  const step = (p: P2, h: number, l: number): P2 => [p[0] + Math.cos(h) * l, p[1] + Math.sin(h) * l];
  const w1 = step(R.start, 0.14, R.whiteLength);
  const bays: FacadeSeg[] = [];
  let p = w1;
  for (let i = 0; i < R.bays; i++) {
    const n = step(p, R.headingStart + ((R.headingEnd - R.headingStart) * i) / (R.bays - 1), R.bayWidth);
    bays.push({ a: p, b: n });
    p = n;
  }
  return { white: { a: R.start, b: w1 }, bays, end: { a: p, b: step(p, R.headingEnd, R.endWidth) } };
})();

/** Roof outline of the whole main block: one polygon, measured corner by corner */
export const MAIN_BLOCK_OUTLINE: P2[] = [
  LEFT_FRONT.start,
  LEFT_NOSE,
  // West end: stepped balconies
  [-31.4, 5.6],
  [-32.2, 1.2],
  [-34.6, 0.4],
  [-34.2, -4.6],
  [-36.2, -5.4],
  [-35.5, -11.5],
  // Re-entrant corner over the car park, then the rear left bar
  [-19.0, -27.5],
  [-29.5, -39.5],
  [-14.5, -52.0],
  [2.2, -37.2],
  // Rear court and the deep right bar
  [8.5, -35.5],
  [33.0, -35.5],
  [33.0, -47.8],
  [44.4, -47.8],
  [44.4, -29.0],
  [48.6, -29.0],
  [48.6, -13.2],
  RIGHT_FRONT_SEGMENTS.end.b,
  ...[...RIGHT_FRONT_SEGMENTS.bays].reverse().map((s) => s.b),
  RIGHT_FRONT_SEGMENTS.white.b,
  RIGHT_FRONT.start,
  [5.4, -20.4],
  [-5.2, -20.4],
];

export const STAIR_TOWERS: Array<{ x: number; z: number; r: number; h: number }> = [
  { x: -36.0, z: -8.4, r: 2.3, h: WING_ROOF_Y + 2.6 },
  { x: -14.6, z: -52.4, r: 2.5, h: WING_ROOF_Y + 2.4 },
  { x: 49.2, z: -20.5, r: 2.6, h: WING_ROOF_Y + 2.4 },
];

/** Raised roof rooms [x, z, w, d, h, rotY, tiled top] */
export const ROOF_ROOMS: Array<[number, number, number, number, number, number, boolean]> = [
  [-8.6, -33.4, 5.6, 5.6, 2.3, 0.75, true],
  [1.6, -29.4, 5.4, 5.4, 2.0, 0.75, true],
  [23.4, -31.2, 4.6, 3.8, 3.0, 0, false],
  [-9.4, -21.0, 3.8, 3.2, 1.7, 0.84, true],
];

// ---------------------------------------------------------------- Plazas
export const APJ_SPACE_SPEC = {
  secondPlazaCenter: [34.5, 0, -6.4] as [number, number, number],
  secondPlazaRadius: 4.8,
  stepsOuterRadius: 7.7,
  stepsA0: 0.25,
  stepsA1: Math.PI - 0.1,
};

const inset = (p: P2, d: number): P2 => [p[0] - 0.2 * d, p[1] + d]; // out of the facade, towards +Z
/** Terracotta terrace between the right wing and the curved lawn */
export const APJ_TERRACE: P2[] = [
  [9.3, -5.9],
  [10.4, -11.6],
  [15.3, -12.6],
  ...RIGHT_FRONT_SEGMENTS.bays.map((s) => inset(s.b, 1.3)),
  [47.6, -6.4],
  [47.6, -3.0],
  [42.0, -0.4],
  [36.0, 1.2],
  [28.6, -0.6],
  [23.0, -1.0],
  [17.0, 0.4],
  [12.4, 3.2],
  [10.6, 4.2],
  [11.2, 0],
];

/** White-kerbed planter wedge with three round shrubs */
export const APJ_WEDGE: P2[] = [[12.6, -7.4], [25.6, -10.0], [26.2, -7.4], [14.4, -3.6]];
export const APJ_WEDGE_SHRUBS: P2[] = [[15.2, -6.3], [18.8, -7.2], [22.4, -8.0]];
export const ROTUNDA_LAWN_RIGHT: P2[] = [[7.4, -15.6], [14.4, -14.6], [13.4, -12.2], [9.6, -11.2]];
export const ROTUNDA_LAWN_LEFT: P2[] = [[-7.4, -12.2], [-8.6, -9.0], [-16.6, 0.2], [-18.0, -1.2]];
export const STRIPED_LAWN: P2[] = [[18.5, 2.2], [27.8, 0.8], [36.0, 2.6], [46.0, 0.4], [47.6, 3.0], [46.2, 8.0], [30.0, 10.6], [18.5, 9.4]];

// ---------------------------------------------------------------- Gate and gazebo
export const ENTRANCE_ARCH_SPEC = {
  position: [0, 0, 11.9] as [number, number, number],
  rotationY: 0,
  width: 8.4,
  opening: 6.8,
  height: 4.7,
};

export const GAZEBO_SPEC = {
  position: [-25.0, 0, 18.6] as [number, number, number],
  radius: 2.7,
  archRadius: 7.0,
  /** x = cos, z = sin: an arc on the building side, open in the middle like the real one */
  archThetas: [3.3, 3.62, 3.94, 4.26, 5.2, 5.52, 5.84],
};
export const GAZEBO_GARDEN: P2[] = [
  [-38.4, 9.0], [-34.0, 9.6], [-27.0, 10.2], [-19.0, 9.6], [-14.4, 12.4], [-14.6, 17.0], [-19.6, 22.6], [-25.4, 28.6],
  [-29.6, 29.2], [-34.6, 23.4], [-37.8, 16.2],
];

// ---------------------------------------------------------------- Auditorium
export const AUDITORIUM_SPEC = {
  position: [26.2, 0, -76.4] as [number, number, number],
  /** the photo-measured cross-section (Pattern 5) is drawn at this scale */
  scale: 1.11,
  fins: 10,
  finPitch: 4.6,
  width: 43.0,
  wallHeight: 6.4,
  hedgeZ: 9.1 * 1.11,
  colliderSize: [42.6, 20.2] as [number, number],
};

// ---------------------------------------------------------------- Roads
export interface SplineRoadSpec {
  id: string;
  points: [number, number][];
  width: number;
  samples: number;
  surface: 'asphalt' | 'concrete' | 'earth';
}

export const ROAD_SPLINES: SplineRoadSpec[] = [
  {
    id: 'gate-road',
    points: [[-33, 37], [-25.5, 34.2], [-17.5, 28], [-9.5, 21.4], [0, 18.4], [12, 17.2], [28, 16.9], [43, 17], [52, 19.4], [58.5, 26], [65, 37], [71.5, 50], [74, 66], [74.5, 100]],
    width: 5.0,
    samples: 72,
    surface: 'asphalt',
  },
  {
    id: 'east-road',
    points: [[53.2, 19.4], [53, 8], [53, -20], [53, -62], [52.6, -100], [51.6, -140], [51.4, -200]],
    width: 5.2,
    samples: 30,
    surface: 'asphalt',
  },
  {
    id: 'north-service-road',
    points: [[-47, -61.4], [-20, -61.4], [10, -61.4], [53, -61.4]],
    width: 4.6,
    samples: 14,
    surface: 'asphalt',
  },
  {
    id: 'west-road',
    points: [[-31, 100], [-32, 66], [-34.2, 44], [-38.4, 30.5], [-42.6, 17], [-45.4, 2], [-46.4, -20], [-47, -61], [-47.2, -95], [-44.6, -125], [-40.6, -156], [-40, -200]],
    width: 5.6,
    samples: 64,
    surface: 'asphalt',
  },
  {
    id: 'medical-road',
    points: [[-35, 40], [-48, 37.6], [-66, 36.4], [-110, 35]],
    width: 5.0,
    samples: 18,
    surface: 'asphalt',
  },
  {
    id: 'park-east-road',
    points: [[-32.6, 62], [-20, 63.5], [-4, 62.8]],
    width: 4.0,
    samples: 10,
    surface: 'concrete',
  },
];

/** The wide concrete junction south-west of the gazebo garden */
export const JUNCTION_PLAZA: P2[] = [
  [-41.8, 16.6], [-37.4, 20.4], [-33.6, 26.4], [-29.0, 31.4], [-24.4, 31.6], [-21.2, 34.8], [-25.2, 38.6], [-29.8, 45.0], [-31.4, 54.0], [-35.6, 54.0], [-38.0, 42.0], [-41.4, 40.6], [-44.0, 34.0], [-43.6, 25.0],
];
/** Paved forecourt between the gate and the road */
export const GATE_APRON: P2[] = [[-8.2, 13.0], [-3.9, 11.0], [3.9, 11.0], [4.2, 13.2], [4.6, 16.0], [-6.4, 18.6]];

export function splinePoints(points: readonly (readonly [number, number])[], samples: number): P2[] {
  return new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    .getSpacedPoints(samples)
    .map((p) => [p.x, p.z] as const);
}

// ---------------------------------------------------------------- Fences
export const COMPOUND_WALL_PATHS: { left: [number, number][]; right: [number, number][] } = {
  left: [[-7.3, 12.4], [-10.2, 14.6], [-12.6, 18.0], [-18.4, 23.4], [-24.6, 29.4], [-29.2, 30.2], [-34.0, 24.6], [-37.6, 17.2], [-39.9, 10.6], [-41.4, 2.4], [-41.9, -5.6], [-38.2, -6.6]],
  right: [[11.9, 13.6], [16.0, 13.1], [24.0, 12.9], [32.0, 12.9], [40.0, 13.0], [47.4, 13.2], [49.2, 11.0], [49.3, 2.0], [49.2, -7.0], [48.6, -13.2]],
};

// ---------------------------------------------------------------- Car park behind the left wing
export const PARKING_LOT: { outline: P2[]; apron: P2[]; cars: Array<[number, number, number, number]>; bikes: Array<[number, number, number, number]> } = {
  outline: [[-43.4, -17.4], [-36.2, -13.6], [-20.0, -28.2], [-30.4, -39.8], [-36.0, -44.4], [-43.4, -44.4]],
  apron: [[-45.0, -27.6], [-42.6, -27.6], [-42.6, -33.6], [-45.0, -33.6]],
  /** [x, z, rotY, colour index] */
  cars: [
    [-34.6, -18.2, 0.76, 0], [-32.6, -20.0, 0.76, 1], [-30.6, -21.8, 0.76, 2], [-28.6, -23.6, 0.76, 3],
    [-30.6, -35.6, -0.85, 4], [-32.2, -37.4, -0.85, 1], [-33.8, -39.2, -0.85, 5],
    [-39.8, -40.6, 1.57, 2], [-39.8, -38.2, 1.57, 0],
  ],
  /** rows of two-wheelers: [x, z, rotY, count] */
  bikes: [[-40.6, -21.0, 0.0, 8], [-38.0, -42.6, 1.57, 5]],
};

// ---------------------------------------------------------------- North: pond, sports ground, bus yard
export const POND_SPEC = {
  center: [-17.5, 0, -98.0] as [number, number, number],
  /** closed shoreline, traced from the satellite image (dry-season size from the drone footage) */
  shore: ((): P2[] => {
    const pts: Array<[number, number]> = [[-28.4, -101], [-27.6, -92], [-22, -86.6], [-14, -85.8], [-8, -89.6], [-5.4, -97], [-8.6, -104.6], [-13.4, -109.4], [-20.4, -111], [-26, -107.8]];
    return new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
      .getPoints(40).slice(0, 40).map((p) => [p.x, p.z] as const);
  })(),
};

export const OPEN_GROUND_SPEC = { center: [22.0, 0, -118.0] as [number, number, number], width: 40, depth: 34 };
export const SPORTS_GROUND: P2[] = [[2, -104], [10, -101], [30, -101.6], [46.6, -100], [47.4, -120], [46.8, -148], [20, -151], [-2, -149], [-4, -132], [-1, -114]];
export const CLAY_COURT: P2[] = [[9, -89.4], [34, -88.8], [36, -93], [33.4, -100], [14, -100.4], [8, -96]];
/** Yellow college buses lined up at the far end of the ground (from the drone footage) */
export const BUS_YARD = { x0: 8.5, z: -142.5, count: 9, pitch: 3.5, rotY: Math.PI / 2 };
export const COLLEGE_BUS = { position: [24, 0, -134.6] as [number, number, number], rotationY: 0.04, length: 7.8, width: 2.5 };

// ---------------------------------------------------------------- Central park (between the gate road and SMVMCH)
export const PARK_SPEC = {
  statue: [6.6, 0, 45.0] as [number, number, number],
  plazaRadius: 7.2,
  outline: [[-21.4, 37.6], [-15.4, 31.4], [-7.6, 25.0], [1.4, 21.9], [13.0, 20.6], [23.0, 20.6], [23.4, 58.0], [-28.4, 58.6], [-28.0, 46.4]] as P2[],
  paths: [
    { points: [[1.6, 20.6], [3.4, 27], [5.4, 33], [6.6, 39]], width: 4.0 },
    { points: [[13, 47.6], [18, 52], [23.2, 54.6]], width: 2.4 },
    { points: [[1, 49.8], [-6, 54], [-16, 57.6], [-28.4, 57.6]], width: 2.4 },
    { points: [[-0.4, 43], [-9, 41.2], [-17.6, 40.2], [-24.4, 41.8]], width: 1.8 },
  ] as Array<{ points: [number, number][]; width: number }>,
  flowerBeds: [[-7.6, 33.4, 2.2], [15.4, 33.0, 1.6], [-13.6, 48.6, 2.0], [15.6, 41.6, 1.3]] as Array<[number, number, number]>,
};

// ---------------------------------------------------------------- Neighbours
export interface BuildingSpec {
  id: string;
  /** simple footprint */
  pts: P2[];
  floors: number;
  wall: string;
  accent: string;
  /** square light well [cx, cz, size] */
  well?: [number, number, number];
  roof: string;
  teal?: boolean;
  pergola?: boolean;
  solar?: boolean;
  /** hipped corner turrets */
  turrets?: boolean;
}
const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const WHITE = '#efece6';
const TILE = '#b87262';

export const HOSTEL_BLOCKS: BuildingSpec[] = [
  { id: 'hostel-1', pts: rect(62.4, -72.4, 87.6, -46.4), floors: 4, wall: WHITE, accent: '#d8a79b', well: [75, -59.6, 9], roof: TILE, turrets: true },
  { id: 'hostel-2', pts: rect(63.6, -37.4, 89, -11.6), floors: 4, wall: '#eceff1', accent: '#9fb9c9', well: [76, -24.6, 9], roof: TILE, turrets: true },
  { id: 'hostel-3', pts: rect(64.8, -3.6, 90.4, 19.4), floors: 4, wall: '#f0e4de', accent: '#d8a79b', well: [77.4, 7.8, 9], roof: TILE, turrets: true, solar: true },
];
export const NORTH_HOSTEL_BLOCKS: BuildingSpec[] = [
  { id: 'north-hostel-a', pts: [[-56, -15], [-56, -27], [-58.4, -27], [-58.4, -42], [-56, -42], [-56, -56], [-72, -56], [-72, -15]], floors: 5, wall: '#f1f1ee', accent: '#7f98a8', well: [-65, -35, 7], roof: TILE },
  { id: 'north-hostel-b', pts: rect(-71, -82, -56.6, -60.4), floors: 5, wall: '#f1f1ee', accent: '#7f98a8', roof: TILE },
];
export const OTHER_BLOCKS: BuildingSpec[] = [
  // SMVEC academic block south of the gate road: L-shape with white roof pergolas
  { id: 'smvec-north', pts: [[25.2, 24], [52, 22.6], [52, 34], [36, 34], [28, 33.4], [25.6, 29.6]], floors: 4, wall: '#f3ebe6', accent: '#e3c8bd', roof: TILE, pergola: true },
  { id: 'smvec-south', pts: rect(36, 34, 53, 88), floors: 5, wall: '#f3ebe6', accent: '#3f93a8', roof: TILE, pergola: true },
  { id: 'smvec-canteen', pts: rect(0, 66, 28, 100), floors: 4, wall: '#eadfce', accent: '#d9b46a', roof: TILE },
  // SMVMCH medical college beyond the west road: curved white front, muted teal roofs
  { id: 'smvmch-front', pts: [[-58, 47], [-55.4, 54], [-54.6, 63], [-55.4, 72], [-58, 80], [-76, 80], [-76, 47]], floors: 5, wall: '#e9e6de', accent: '#b9c3c9', roof: '#4f8f98', teal: true },
  { id: 'smvmch-rear', pts: rect(-100, 44, -76, 88), floors: 6, wall: '#e4dccb', accent: '#b9c3c9', roof: '#4f8f98', teal: true },
  // East of the road, north of the hostels: nursing college and the yellow block
  { id: 'nursing', pts: rect(63, -128, 78, -92), floors: 3, wall: '#f0e7d6', accent: '#e0b24e', roof: TILE, solar: true },
  { id: 'yellow-block', pts: rect(62, -168, 78, -138), floors: 3, wall: '#ead9a6', accent: '#c98a4e', roof: '#a8564a', turrets: true },
  { id: 'smv-school', pts: [[2, -196], [16, -196], [16, -192], [32, -192], [32, -196], [48, -196], [48, -210], [2, -210]], floors: 4, wall: '#f1ece0', accent: '#5f8d94', roof: TILE },
  // Staff quarters south-east
  { id: 'staff-a', pts: rect(82, 28, 98, 46), floors: 4, wall: '#edd8d0', accent: '#c98d80', roof: TILE, solar: true },
  { id: 'staff-b', pts: rect(90, 52, 108, 72), floors: 4, wall: '#edd8d0', accent: '#c98d80', roof: TILE },
];
/** Blue-roofed sheds: [x, z, w, d, h] */
export const BLUE_SHEDS: Array<[number, number, number, number, number]> = [
  [-1.6, -71.4, 6.6, 6.0, 3.2],
  [-62, 4, 9, 24, 3.4],
  [-74, 6, 9, 26, 3.4],
  [112, -118, 24, 16, 5],
  [112, -96, 24, 12, 5],
];

// ---------------------------------------------------------------- Street furniture
export const LAMP_POST_POSITIONS: [number, number, number][] = [
  // courtyard rim and APJ terrace
  [-9.2, 0, -8.2], [10.2, 0, 7.4], [-10.2, 0, 7.4], [20.2, 0, -1.8], [29.0, 0, -12.2], [43.6, 0, -2.6],
  // gate road
  [-11.0, 0, 18.4], [9.0, 0, 13.6], [22.0, 0, 13.8], [36.0, 0, 13.8], [-20.6, 0, 26.6],
  // junction and west road
  [-35.0, 0, 26.2], [-41.75, 0, 4.0], [-42.8, 0, -14.0], [-43.4, 0, -48.0], [-43.8, 0, -74.0], [-43.4, 0, -100.0],
  // service road
  [-30.0, 0, -58.4], [-8.0, 0, -58.4], [14.0, 0, -58.4], [34.0, 0, -58.4],
  // east road
  [49.8, 0, 6.0], [49.8, 0, -16.0], [49.8, 0, -38.0], [49.8, 0, -84.0], [49.0, 0, -108.0], [48.6, 0, -130.0],
  // park
  [-1.2, 0, 36.0], [13.6, 0, 38.6], [-2.4, 0, 51.6], [14.6, 0, 52.0],
];

/** Concrete-and-teak benches: [x, z, rotY] */
export const BENCHES: Array<[number, number, number]> = [
  [-8.1, -5.4, 0.98], [-8.1, 5.4, 2.16], [8.1, -5.4, -0.98], [8.1, 5.4, -2.16],
  [28.8, -11.2, 0.22], [40.4, -8.4, -0.5], [23.6, -2.2, 3.14], [17.2, -10.9, 0.15],
  [-0.6, 45.0, 1.57], [13.8, 45.0, -1.57], [6.6, 52.2, 3.14], [-10.8, 37.6, 0.2],
  [-3.2, -94.0, -1.35], [-12.6, -83.6, 0.12],
];

export const DISTRICTS: DistrictZone[] = [
  { id: 'courtyard', label: 'Buddha Courtyard', center: [0, 0, 0], radius: 12.5, teleportPos: [5.8, 0.9, 5.6], teleportYaw: 0.62 },
  { id: 'main_block', label: 'APJ Space', center: [29, 0, -5], radius: 19, teleportPos: [30.0, 0.8, 0.4], teleportYaw: 0.25 },
  { id: 'entrance', label: 'Main Gate', center: [0, 0, 18], radius: 10, teleportPos: [0, 0.9, 15.4], teleportYaw: 0 },
  { id: 'gazebo', label: 'Gazebo Garden', center: [-26, 0, 18.6], radius: 12, teleportPos: [-23.0, 0.8, 11.0], teleportYaw: 2.88 },
  { id: 'auditorium', label: 'MVIT Auditorium', center: [26, 0, -70], radius: 24, teleportPos: [9.0, 0.8, -61.4], teleportYaw: -0.95 },
  { id: 'open_ground', label: 'Sports Ground', center: [22, 0, -122], radius: 30, teleportPos: [22, 0.8, -104.5], teleportYaw: 0 },
  { id: 'pond', label: 'Campus Pond', center: [-17.5, 0, -98], radius: 19, teleportPos: [-3.4, 0.8, -90.6], teleportYaw: 1.1 },
  { id: 'central_park', label: 'Central Park', center: [0, 0, 42], radius: 23, teleportPos: [4.6, 0.8, 30.0], teleportYaw: Math.PI },
  { id: 'parking', label: 'West Parking', center: [-36, 0, -32], radius: 15, teleportPos: [-41.2, 0.8, -30.0], teleportYaw: -1.3 },
];

export function detectDistrict(x: number, z: number): DistrictZone {
  let best = DISTRICTS[0];
  let bestScore = Infinity;
  for (const d of DISTRICTS) {
    // Normalised distance, so a small zone inside a large one wins near its own centre
    const score = Math.hypot(x - d.center[0], z - d.center[2]) / d.radius;
    if (score < bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}
