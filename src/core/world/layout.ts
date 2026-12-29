import * as THREE from 'three';
import type { P2 } from './geo';
import { EYE } from './build/mainBlock/mainBlockOverrides';
import {
  A_WALLS, C_WALLS, HALO_METRES, LAYOUT as MAIN_BLOCK, OUTLINE, PROW, ROOF_Y, SITE, STACK_S, TURRETS, WALL_TOP, Y8, YELLOW_S, backGate, canopyAt, curveAt, fromTower, offWall, toCampus, units,
} from './build/mainBlock/footprint';

/**
 * Canonical campus plan. Units are ~1.2 m. Everything was measured on the rectified satellite image
 * (0.34 units per pixel of public/debug/satellite-mvit.jpg) with roof lean removed, then checked against the
 * drone footage. +Z = towards the Main Gate, -X = west road, origin = Buddha plinth.
 */
export interface DistrictZone {
  id:
    | 'courtyard' | 'main_block' | 'auditorium' | 'open_ground' | 'entrance'
    | 'pond' | 'central_park' | 'gazebo' | 'parking' | 'canteen' | 'bus_yard' | 'avenue';
  label: string;
  center: [number, number, number];
  radius: number;
  teleportPos: [number, number, number];
  teleportYaw: number;
}

export interface Area {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
/** The campus proper */
export const WORLD_BOUNDS: Area = { minX: -52, maxX: 60, minZ: -152, maxZ: 64 };
/**
 * The real sports ground lies east of the east road, past the yellow arched block and beside the blue-roofed sheds. A second walkable rectangle,
 * joined to the first where they overlap (x 56..60, z -152..-126); the footpath crosses the road shoulder into it between the two red-roofed blocks
 */
export const EAST_ANNEX: Area = { minX: 56, maxX: 128, minZ: -190, maxZ: -126 };
/**
 * The tree avenue south of the junction, down to the Arch Gate and the main road's shoulder (south/avenue.ts): a third rectangle, joined to the first
 * at the park road (z 60..64), wide enough for the college's plaza. Inside it walls, hedges, planters and the barricades are what stops you, not its edge
 */
export const AVENUE_ANNEX: Area = { minX: -52, maxX: -0.6, minZ: 60, maxZ: 185 };
/** The last strip of Central Park, up to the college's north wall: Nandhini Canteen and the court behind the terracotta frame (south/yard.ts) */
export const YARD_ANNEX: Area = { minX: -0.6, maxX: 29.4, minZ: 60, maxZ: 67.6 };
export const WALKABLE_AREAS: readonly Area[] = [WORLD_BOUNDS, EAST_ANNEX, AVENUE_ANNEX, YARD_ANNEX];
/** Box round everything walkable */
export const WALKABLE_EXTENT: Area = {
  minX: Math.min(...WALKABLE_AREAS.map((a) => a.minX)),
  maxX: Math.max(...WALKABLE_AREAS.map((a) => a.maxX)),
  minZ: Math.min(...WALKABLE_AREAS.map((a) => a.minZ)),
  maxZ: Math.max(...WALKABLE_AREAS.map((a) => a.maxZ)),
};
export const inArea = (a: Area, x: number, z: number, margin = 0): boolean => x > a.minX + margin && x < a.maxX - margin && z > a.minZ + margin && z < a.maxZ - margin;
/** Inside the walkable area, at least `margin` from its edge (a negative margin reaches past it) */
export const inWalkable = (x: number, z: number, margin = 0): boolean => WALKABLE_AREAS.some((a) => inArea(a, x, z, margin));
/** Nearest point at least `margin` inside the walkable area */
export function clampWalkable(x: number, z: number, margin: number): [number, number] {
  let best: [number, number] = [x, z];
  let bestD = Infinity;
  for (const a of WALKABLE_AREAS) {
    const p: [number, number] = [Math.min(Math.max(x, a.minX + margin), a.maxX - margin), Math.min(Math.max(z, a.minZ + margin), a.maxZ - margin)];
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < bestD) [best, bestD] = [p, d];
  }
  return best;
}
/**
 * The outline of the walkable area as wall pieces [x0, z0, x1, z1, outX, outZ]: every edge of every rectangle, minus the stretch that runs
 * inside another one. `out` points away from the walkable side
 */
export function walkableEdges(): Array<[number, number, number, number, number, number]> {
  const edges: Array<[number, number, number, number, number, number]> = [];
  const covered = (x: number, z: number, self: Area) => WALKABLE_AREAS.some((a) => a !== self && x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ);
  for (const a of WALKABLE_AREAS) {
    const sides: Array<[number, number, number, number, number, number]> = [
      [a.minX, a.minZ, a.minX, a.maxZ, -1, 0], [a.maxX, a.minZ, a.maxX, a.maxZ, 1, 0],
      [a.minX, a.minZ, a.maxX, a.minZ, 0, -1], [a.minX, a.maxZ, a.maxX, a.maxZ, 0, 1],
    ];
    for (const [x0, z0, x1, z1, ox, oz] of sides) {
      // Cut the edge where other rectangles start and end, and keep the pieces whose middle is not inside one of them
      const along = x0 === x1 ? [z0, z1] : [x0, x1];
      const cuts = new Set(along);
      for (const b of WALKABLE_AREAS) for (const c of x0 === x1 ? [b.minZ, b.maxZ] : [b.minX, b.maxX]) if (c > along[0] && c < along[1]) cuts.add(c);
      const ts = [...cuts].sort((p, q) => p - q);
      for (let i = 0; i < ts.length - 1; i++) {
        const m = (ts[i] + ts[i + 1]) / 2;
        const [mx, mz] = x0 === x1 ? [x0, m] : [m, z0];
        if (!covered(mx, mz, a)) edges.push(x0 === x1 ? [x0, ts[i], x0, ts[i + 1], ox, oz] : [ts[i], z0, ts[i + 1], z0, ox, oz]);
      }
    }
  }
  return edges;
}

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
/**
 * The main block is measured: `docs/main-block-spec/main_block_layout.json`, tuned by `build/mainBlock/mainBlockOverrides.ts`, set down on the campus by
 * its one parent transform (`SITE`). What stands here is only what the rest of the campus asks about it, in campus units, derived from there
 */
/** A storey of the neighbouring blocks (and of the façade shader). The main block's own storeys are `units(floorToFloor)`, 2.79 */
export const FLOOR_H = 2.75;
export const WING_ROOF_Y = units(ROOF_Y);
export const PARAPET_H = units(WALL_TOP - ROOF_Y);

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

/** A point of the tower's own frame (metres: x right, z out as you walk up to it) on the campus */
export const towerPoint = (p: P2): P2 => toCampus(fromTower(p));
const T = MAIN_BLOCK.tower;
/** The entrance tower ("rotunda" in the older code): a curved bay between two columns, flat glass to both sides, a thin disc and its steel halo */
export const ROTUNDA_SPEC = {
  position: [SITE.x, 0, SITE.z] as [number, number, number],
  /** of the curved front bay; the disc on top is wider */
  radius: units(T.drumRadius),
  discRadius: units(T.discRadius),
  /** top of the disc */
  height: units(MAIN_BLOCK.levels.towerDiscTopY),
  /** the steel ring: radius and middle of its pipe */
  haloRadius: units(T.haloRingRadius),
  haloY: units(HALO_METRES),
  canopyRadius: units(T.canopy.outerRadiusFromCentre),
  /** a point of its crescent's rim, just clear of the edge, at a bearing in degrees (`towerPoint`) */
  canopyRim: (deg: number): P2 => canopyAt(deg, 0.08),
  /** its underside */
  canopyY: units(T.canopy.undersideY),
  /** the lobby's floor, at the top of the porch steps */
  porchY: units(MAIN_BLOCK.levels.plinthY),
};

export interface FacadeSeg {
  a: P2;
  b: P2;
}
const seg = ({ a, e }: { a: P2; e: P2 }): FacadeSeg => ({ a: toCampus(a), b: toCampus(e) });
/** A's courtyard side, left to right as you look at it: the yellow outer wall, then, set back, the white inner wall to the tower */
export const LEFT_FRONT_SEGMENTS: { outer: FacadeSeg; inner: FacadeSeg } = { outer: seg(A_WALLS.outer), inner: seg(A_WALLS.inner) };
/** A's outer corner, over the maroon prow */
export const LEFT_NOSE: P2 = LEFT_FRONT_SEGMENTS.outer.a;
/**
 * C's courtyard side, left to right: the white section, the seven bays between the eight yellow pilasters (their centre lines), and the blank
 * gable after Y8. The maroon stack stands in bay `STACK_BAY`, against its left pilaster
 */
const PILASTERS = [...YELLOW_S.map((s) => curveAt(s)), Y8];
export const RIGHT_FRONT_SEGMENTS: { white: FacadeSeg; bays: FacadeSeg[]; end: FacadeSeg } = {
  white: seg(C_WALLS.white),
  bays: PILASTERS.slice(1).map((e, i) => seg({ a: PILASTERS[i], e })),
  end: seg(C_WALLS.gable),
};
export const STACK_BAY = 2;
/** The doorway under the maroon stack: the middle of its threshold, and the way out of it */
export const STACK_DOORWAY = ((): { at: P2; out: P2 } => {
  const { a, b } = seg({ a: curveAt(STACK_S - 1), e: curveAt(STACK_S + 1) });
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] };
})();

/** Outline of the three wings, the hub and the tower's front, corner by corner */
export const MAIN_BLOCK_OUTLINE: P2[] = OUTLINE.map(toCampus);
/** The one-storey maroon prow round A's outer corner */
export const MAIN_BLOCK_PROW: P2[] = PROW.map(toCampus);

/**
 * The back gate on the block's rear, across the avenue from the auditorium (mainBlock/backGate.ts): the red tower's footprint, the middle of its doors, the
 * foot of its steps, the brick path to it from the avenue (between two palms, past the end of the scooters, round the trees of the rear court) and the
 * brick apron it ends on, which keeps the view of the tower open
 */
export const BACK_GATE = ((): { outline: P2[]; door: P2; foot: P2; path: Array<[number, number]>; pathWidth: number; apron: P2[] } => {
  const { width, depth, tread } = EYE.backGate;
  const at = (x: number, z: number) => toCampus(backGate(x, z));
  const [fx, fz] = at(width / 2, depth + tread * 2);
  return {
    outline: [at(0, 0), at(0, depth), at(width, depth), at(width, 0)],
    door: at(width / 2, 0),
    foot: [fx, fz],
    path: [[23.1, -59.2], [23.1, -53.2], [23.5, -49.6], [fx - 0.2, fz - 3.6], [fx, fz - 2]],
    pathWidth: 1.9,
    apron: [at(-1.9, depth - 0.4), at(-1.9, depth + 5.2), at(width + 3.4, depth + 5.2), at(width + 3.4, depth - 0.4)],
  };
})();

export const STAIR_TOWERS: Array<{ x: number; z: number; r: number; h: number }> = TURRETS.map((t) => {
  const [x, z] = toCampus(t.p);
  return { x, z, r: units(t.r), h: units(t.top) };
});

// ---------------------------------------------------------------- Plazas
const DEG = Math.PI / 180;
/**
 * APJ Space is one set of concentric arcs (satellite tile, then the 2024 walk-through clips): plaza, dark granite steps,
 * raised deck with the black portal frames, brick path, striped lawn, outer brick walk. Angles: x = cos, z = sin.
 */
export const APJ_SPACE_SPEC = {
  center: [33.8, 0, -6.9] as [number, number, number],
  plazaRadius: 4.95,
  /** raised grey pedestal in the middle of the plaza */
  pedestal: { r: 1.45, h: 0.62 },
  steps: { count: 4, rise: 0.16, tread: 0.45 },
  deckOuter: 8.8,
  /** the crescent */
  a0: 28 * DEG,
  a1: 136 * DEG,
  /** side entry steps climb between these radii at both ends of the deck */
  sideSteps: [6.75, 8.15] as [number, number],
  frames: { count: 11, a0: 35 * DEG, a1: 129 * DEG, inner: 6.72, outer: 8.46, height: 2.75, tube: 0.13 },
  /** ground behind the deck lies almost level with it */
  lawnLevel: 0.48,
  lawnA0: 30 * DEG,
  lawnA1: 152 * DEG,
  path: [8.8, 10.5] as [number, number],
  lawn: [10.65, 14.9] as [number, number],
  walk: [15.05, 16.6] as [number, number],
};
export const APJ_DECK_Y = APJ_SPACE_SPEC.steps.count * APJ_SPACE_SPEC.steps.rise;
export const apjPoint = (r: number, a: number): P2 => [APJ_SPACE_SPEC.center[0] + Math.cos(a) * r, APJ_SPACE_SPEC.center[2] + Math.sin(a) * r];
/** Ring sector around the plaza centre as a closed outline */
export function apjSector(r0: number, r1: number, a0: number, a1: number, seg: number): P2[] {
  const at = (r: number) => Array.from({ length: seg + 1 }, (_, i) => apjPoint(r, a0 + ((a1 - a0) * i) / seg));
  return [...at(r1), ...(r0 > 0.01 ? at(r0).reverse() : [APJ_SPACE_SPEC.center].map((c): P2 => [c[0], c[2]]))];
}
export const STRIPED_LAWN: P2[] = apjSector(APJ_SPACE_SPEC.path[0], APJ_SPACE_SPEC.walk[1], APJ_SPACE_SPEC.lawnA0, APJ_SPACE_SPEC.lawnA1, 16);

/** Point `d` units out of C's yellow curve, `s` metres from Y1's centre */
const offCurve = (s: number, d: number): P2 => toCampus(offWall(curveAt(s - 0.5), curveAt(s + 0.5), 0.5, d / SITE.scale));
/** The same beside the bay between Y7 and Y8, past the fold: `t` from 0 to 1 */
const offFold = (t: number, d: number): P2 => toCampus(offWall(PILASTERS[6], Y8, 5 * t, d / SITE.scale));
/** Centre lines of the low curved planter that hugs the yellow curve, left and right of the maroon stack; it closes in on the wall at the north
 *  end, where December's sleigh lets its riders off */
export const APJ_FACADE_BEDS: P2[][] = [
  [offCurve(0.6, 0.96), offCurve(5.2, 0.96), offCurve(10.2, 0.96)],
  [offCurve(16.4, 0.96), offCurve(19.4, 0.96), offCurve(25.2, 0.96), offCurve(31.6, 0.8), offCurve(37.0, 0.52), offFold(0.9, 0.52)],
];
/** Brick terrace between the right wing and the crescent: it runs a little way in under the wall */
export const APJ_TERRACE: P2[] = [
  [9.3, -5.9],
  [10.4, -11.6],
  [15.3, -12.6],
  offCurve(-0.6, 0.5),
  ...[5.2, 11.4, 14.6, 19.4, 25.2, 31.6, 37.5].map((s) => offCurve(s, s > 11 && s < 15 ? -1.0 : -0.1)),
  offFold(1.1, -0.1),
  [47.8, -8.6],
  [47.8, -1.0],
  apjPoint(9.2, 28 * DEG),
  apjPoint(6.9, 40 * DEG),
  apjPoint(6.5, 82 * DEG),
  apjPoint(6.9, 124 * DEG),
  apjPoint(9.0, 152 * DEG),
  [19.6, -0.6],
  [15.4, 1.4],
  [12.4, 3.2],
  [10.6, 4.2],
  [11.2, 0],
];

/** Long grey-kerbed planter with three round shrubs and the dark spire sculpture at its courtyard end */
export const APJ_WEDGE: P2[] = [[11.9, -7.7], [24.8, -9.3], [25.2, -6.6], [13.6, -3.9]];
export const APJ_WEDGE_SHRUBS: P2[] = [[16.6, -6.6], [19.7, -7.2], [22.7, -7.7]];
export const APJ_SCULPTURE: P2 = [13.9, -6.2];
/**
 * The south bed (expected-apj-extension.jpg): the whole grass gap between the brick terrace, the outside of the outer walk and the compound fence is
 * one raised bed at lawn level, in the same striped grass, from the courtyard rim in the west to the south-east corner of the compound. A stone
 * retaining wall with a red-brick cap (`front`) starts behind the lamp post at the end of the outer walk, follows the terrace edge and runs down to
 * the fence; everywhere else the bed ends against the outer walk or flush under the fence, so no strip of plain grass is left. The trees that grew
 * here stand in the lawn, and so does the Pen Fight Arena's outer side. `stripes` are the angles of the white pebble strips fanning out of the plaza
 */
export const APJ_SOUTH_BED = ((): { outline: P2[]; front: P2[]; stripes: number[] } => {
  const R = APJ_SPACE_SPEC.walk[1];
  const [aA, aE] = [APJ_SPACE_SPEC.lawnA1, APJ_SPACE_SPEC.lawnA0];
  const arc = Array.from({ length: 25 }, (_, i) => apjPoint(R, aA + ((aE - aA) * i) / 24));
  // the compound fence: along the south side from (47.4, 13.2) back to (11.9, 13.6), and up the east side; the bed ends under it
  const east: P2[] = [[49.1, 1.8], [49.1, 10.9]];
  const south: P2[] = [[47.3, 13.1], [40, 12.95], [32, 12.85], [24, 12.85], [16, 13.05], [12.2, 13.45]];
  const front: P2[] = [arc[0], [15.5, 2.77], [12.2, 4.4], south[south.length - 1]];
  const stripes = [120, 126.5, 133, 139.5, 146, 152.5, 159, 165.5, 172].map((d) => d * DEG);
  // the fan carries on east of the Pen Fight Arena (whose worn patch, at 96 to 112 degrees, is left bare) to the south-east corner
  for (let d = 87; d > 31; d -= 6.6) stripes.push(d * DEG);
  return { outline: [...arc, ...east, ...south, front[2], front[1]], front, stripes };
})();
/** The raised triangular planter with grey stone edges in front of C's white section (the drone clip, and the film at 0:50) */
export const ROTUNDA_LAWN_RIGHT: P2[] = [
  toCampus(offWall(C_WALLS.white.a, C_WALLS.white.e, 0.4, 0.9)), toCampus(offWall(C_WALLS.white.a, C_WALLS.white.e, 9.0, 0.9)),
  toCampus(offWall(C_WALLS.white.a, C_WALLS.white.e, 10.6, 4.6)), toCampus(offWall(C_WALLS.white.a, C_WALLS.white.e, 0.4, 3.2)),
];
/** The narrow planted strip at the foot of A's white inner wall */
export const ROTUNDA_LAWN_LEFT: P2[] = ([[1.0, 0.7], [14.6, 0.7], [14.6, 2.7], [1.0, 2.7]] as P2[]).map(([s, d]) => toCampus(offWall(A_WALLS.inner.a, A_WALLS.inner.e, s, d)));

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
  colliderSize: [42.6, 20.2] as [number, number],
};
/** Paved avenue kerb, scooter strip and lawn between the main block and the auditorium (October 2022 photo) */
export const AVENUE_SPEC = { z: -61.4, palmZ: -57.4, strip: [20.5, -54.6, 13.0, 2.6] as [number, number, number, number] };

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
    surface: 'concrete',
  },
  {
    // past z 47 it is the avenue to the Arch Gate, drawn and paved by build/south.ts (south/avenue.ts keeps its measured line)
    id: 'west-road',
    points: [[-26.2, 99.1], [-26.2, 82], [-26.6, 74], [-28.7, 65.5], [-31.9, 56], [-34.2, 44], [-38.4, 30.5], [-42.6, 17], [-45.4, 2], [-46.4, -20], [-47, -61], [-47.2, -95], [-44.6, -125], [-40.6, -156], [-40, -200]],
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
    points: [[-29.1, 62.2], [-20, 63.5], [-4, 62.8]],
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
  left: [[-7.3, 12.4], [-10.2, 14.6], [-12.6, 18.0], [-18.4, 23.4], [-24.6, 29.4], [-29.2, 30.2], [-34.0, 24.6], [-37.6, 17.2], [-39.9, 10.6], [-41.4, 2.4], [-41.9, -5.6], [-32.9, -5.2]],
  right: [[11.9, 13.6], [16.0, 13.1], [24.0, 12.9], [32.0, 12.9], [40.0, 13.0], [47.4, 13.2], [49.2, 11.0], [49.3, 2.0], [49.2, -7.0], [47.35, -12.2]],
};

/**
 * APJ Space's east gateway (real photo, overnight realism pass): the grey dwarf wall and black pickets behind the brick terrace, beside Santa's
 * Sleigh, open here onto the east road like the Main Gate does onto the gate road: two slate-grey piers with the gate's crimson reveal and two
 * iron leaves swung in, **no arch or lintel**. It lies on the east run of `COMPOUND_WALL_PATHS.right`, between its points 7 and 8; `wallRuns()`
 * is the wall as it is built, in pieces either side of the gap. `gap` is the clear opening between the piers' inner faces, along z
 */
export const APJ_GATEWAY = { x: 49.25, gap: [-5.6, -0.8] as [number, number], pier: 0.9, height: 2.9 };
/** The compound wall as built: the left wall's plain runs and the right wall in two runs either side of the APJ gateway */
export function wallRuns(): { plain: P2[][] } {
  const right = COMPOUND_WALL_PATHS.right;
  const G = APJ_GATEWAY;
  const i = right.findIndex((p, k) => k < right.length - 1 && p[1] >= G.gap[1] && right[k + 1][1] <= G.gap[0]);
  const at = (z: number): P2 => {
    const [a, b] = [right[i], right[i + 1]];
    const t = (z - a[1]) / (b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) * t, z];
  };
  const pierHalf = G.pier / 2;
  const north = [...right.slice(0, i + 1), at(G.gap[1] + pierHalf)];
  const south = [at(G.gap[0] - pierHalf), ...right.slice(i + 1)];
  const left = COMPOUND_WALL_PATHS.left;
  return { plain: [left.slice(0, GAZEBO_RAILING[0] + 1), left.slice(GAZEBO_RAILING[1]), north, south] };
}

/**
 * The left wall is plain stucco and iron from the gate to point 2, a low white balustrade round the gazebo garden (points 2 to 7, `GAZEBO_RAILING`)
 * and plain again to the west road. The garden is entered through a gap in the stretch between points 4 and 5, which faces the road junction
 */
export const GAZEBO_RAILING: readonly [number, number] = [2, 7];
export const GAZEBO_ENTRANCE = ((): { p1: P2; p2: P2; centre: P2; width: number; out: P2 } => {
  const [a, b] = [COMPOUND_WALL_PATHS.left[4], COMPOUND_WALL_PATHS.left[5]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u: P2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const width = 4.4;
  const from = (len - width) / 2;
  const at = (s: number): P2 => [a[0] + u[0] * s, a[1] + u[1] * s];
  const [p1, p2] = [at(from), at(from + width)];
  return { p1, p2, centre: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2], width, out: [u[1], -u[0]] };
})();

// ---------------------------------------------------------------- Front campus (real-photo pass)
/**
 * Curved black granite steps in the angled corner of Central Park (expected-black-steps.jpg): the corner where the park's north-west edge, along the
 * gate road, meets its west edge, along the west road. Every ring is centred on that corner, so the arc runs parallel to both sidewalks, the
 * paver apron in front of it lies flush against them and the seats look straight out across the junction. Five tiers climb from the apron:
 * [inner radius, outer radius, top]. `corner`, `edge1` and `edge2` are vertices of `PARK_SPEC.outline` (verify checks they still are)
 */
export const BLACK_STEPS = {
  centre: [-28.0, 46.4] as P2,
  /** the far ends of the two park edges that meet at the corner: the gate road side and the west road side */
  edge1: [-21.4, 37.6] as P2,
  edge2: [-28.4, 58.6] as P2,
  tiers: [[6.4, 7.0, 0.17], [7.0, 7.6, 0.34], [7.6, 8.2, 0.51], [8.2, 8.8, 0.68], [8.8, 9.4, 0.85]] as Array<[number, number, number]>,
  back: [9.4, 9.9, 1.25] as [number, number, number],
  /** the arc stops short of both edges, so the apron has room to taper out along them */
  a0: -41 * DEG,
  a1: 70 * DEG,
  /** how far the apron reaches along each edge, and how far past the edge it is drawn so that no sliver of grass is left */
  apronReach: 8.4,
  apronBleed: 0.03,
  /** the two seats sit on the top tier at these angles (from the corner), and the camera behind them needs the trees cleared out to `clearTo` */
  seatRadius: 9.1,
  seatDeg: [48, 4] as [number, number],
  clearTo: 12.5,
};
export const stepsPoint = (r: number, a: number): P2 => [BLACK_STEPS.centre[0] + Math.cos(a) * r, BLACK_STEPS.centre[1] + Math.sin(a) * r];
/** The directions (angles from the corner) of the two park edges */
export const stepsEdgeAngles = (): [number, number] => {
  const S = BLACK_STEPS;
  return [Math.atan2(S.edge1[1] - S.centre[1], S.edge1[0] - S.centre[0]), Math.atan2(S.edge2[1] - S.centre[1], S.edge2[0] - S.centre[0])];
};
export function stepsSector(r0: number, r1: number, a0 = BLACK_STEPS.a0, a1 = BLACK_STEPS.a1, seg = 10): P2[] {
  const at = (r: number) => Array.from({ length: seg + 1 }, (_, i) => stepsPoint(r, a0 + ((a1 - a0) * i) / seg));
  return [...at(r1), ...at(r0).reverse()];
}
/**
 * The paved apron in front of the steps: from the corner itself, flush along both park edges, out to the first tier, which it follows round and then
 * eases back out to `apronReach` along each edge. No grass is left between it and the sidewalks, and it ends in a curve, not a wedge
 */
export function stepsApron(seg = 26): P2[] {
  const S = BLACK_STEPS;
  const [e1, e2] = stepsEdgeAngles();
  const [t0, t1] = [e1 - S.apronBleed, e2 + S.apronBleed];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const rOut = (a: number) => {
    const w = a < S.a0 ? ease((a - t0) / (S.a0 - t0)) : a > S.a1 ? ease((t1 - a) / (t1 - S.a1)) : 1;
    return S.apronReach + (S.tiers[0][0] - S.apronReach) * w;
  };
  return [S.centre, ...Array.from({ length: seg + 1 }, (_, i) => t0 + ((t1 - t0) * i) / seg).map((a) => stepsPoint(rOut(a), a))];
}

/** The signs on the entry road: tall orange-red boards on posts (real-sign-speed.jpg, real-sign-plastic.jpg). Facing is the way the board looks */
export const ROAD_SIGNS = [
  { id: 'speed', x: -11.5, z: 18.5, facing: -0.64, bottom: 1.75, width: 0.96, height: 1.44 },
  { id: 'plastic', x: 14.0, z: 14.0, facing: 0.36, bottom: 1.75, width: 0.96, height: 1.44 },
] as const;
/**
 * The Black Steps to Main Gate walk (the user's walk video): shade trees along the park's edge carry painted white plates with black numbers,
 * 241 by the steps to 245 nearest the gate. `face` is the way the plate looks (towards the walk and the road). These trees are planted on
 * purpose (foliage.ts, after every grove), with a fixed size so the plate sits on the trunk
 */
export const NUMBERED_TREES: Array<{ n: number; x: number; z: number; face: number }> = [
  { n: 241, x: -18.86, z: 36.99, face: Math.atan2(-0.718, -0.695) },
  { n: 242, x: -16.3, z: 34.34, face: Math.atan2(-0.718, -0.695) },
  { n: 243, x: -12.19, z: 30.58, face: Math.atan2(-0.634, -0.773) },
  { n: 244, x: -9.95, z: 28.74, face: Math.atan2(-0.634, -0.773) },
  { n: 245, x: -7.86, z: 27.03, face: Math.atan2(-0.634, -0.773) },
];
/**
 * The Rock Beach tourist bus (a tease, "Coming soon"): parked on the kerb across the west road from the Black Steps, along the road, its nose
 * (local +x) to the junction so the destination board greets everyone who comes round from the gate. `spot` is where its card shows
 */
export const ROCK_BEACH_BUS = { x: -38.5, z: 50.4, rotY: Math.atan2(0.995, -0.0995), length: 9.4, width: 2.55, spot: [-38.1, 44.2] as P2, reach: 3.0 };
/** The red-and-white boom barrier at the Main Gate (the walk video): its post just outside the portal's east pier, the arm raised (open) */
export const BOOM_BARRIER = { x: 3.62, z: 13.45, arm: 5.4, raised: 1.36 };

/** The speed breaker across the gate road beside the first sign: centre, the way it runs across the road (to the south side) and its width */
export const SPEED_BREAKER = { x: -9.75, z: 21.55, across: [0.455, 0.89] as P2, width: 5.0 };

// ---------------------------------------------------------------- Car park behind the left wing
export const PARKING_LOT: { outline: P2[]; apron: P2[]; cars: Array<[number, number, number, number]>; bikes: Array<[number, number, number, number]> } = {
  outline: [[-43.4, -17.4], [-36.2, -13.6], [-32.8, -11.9], [-29.6, -14.6], [-31.6, -16.8], [-16.2, -30.2], [-25.2, -40.8], [-36.0, -44.4], [-43.4, -44.4]],
  apron: [[-45.0, -27.6], [-42.6, -27.6], [-42.6, -33.6], [-45.0, -33.6]],
  /** [x, z, rotY, colour index] */
  cars: [
    [-34.6, -18.2, 0.76, 0], [-32.6, -20.0, 0.76, 1], [-30.6, -21.8, 0.76, 2], [-28.6, -23.6, 0.76, 3],
    [-30.6, -35.6, -0.85, 4], [-32.2, -37.4, -0.85, 1], [-33.8, -39.2, -0.85, 5],
    [-39.8, -40.6, 1.57, 2], [-39.8, -38.2, 1.57, 0],
  ],
  /** rows of two-wheelers: [x, z, rotY, count] */
  bikes: [[-40.6, -21.0, 0.0, 8], [-38.0, -42.6, 1.57, 5], [AVENUE_SPEC.strip[0] - 4.6, AVENUE_SPEC.strip[1], 0.0, 9]],
};

// ---------------------------------------------------------------- North: pond, bus yard; east: the sports ground
export const POND_SPEC = {
  center: [-17.5, 0, -98.0] as [number, number, number],
  /** the bushy spit in it: [x, z, rx, rz] */
  islets: [[-20.6, -91.4, 1.1, 2.4], [-19.2, -94.6, 1.0, 1.5]] as Array<[number, number, number, number]>,
  /** closed shoreline, traced from the satellite image (dry-season size from the drone footage) */
  shore: ((): P2[] => {
    const pts: Array<[number, number]> = [[-28.4, -101], [-27.6, -92], [-22, -86.6], [-14, -85.8], [-8, -89.6], [-5.4, -97], [-8.6, -104.6], [-13.4, -109.4], [-20.4, -111], [-26, -107.8]];
    return new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
      .getPoints(40).slice(0, 40).map((p) => [p.x, p.z] as const);
  })(),
};

/** Packed beige lot behind the auditorium where the college buses park */
export const BUS_YARD_LOT: P2[] = [[2, -104], [10, -101], [30, -101.6], [46.6, -100], [47.4, -120], [46.8, -148], [20, -151], [-2, -149], [-4, -132], [-1, -114]];
export const CLAY_COURT: P2[] = [[9, -89.4], [34, -88.8], [36, -93], [33.4, -100], [14, -100.4], [8, -96]];
/** Yellow college buses lined up at the far end of the lot (from the drone footage) */
export const BUS_YARD = { x0: 8.5, z: -142.5, count: 9, pitch: 3.5, rotY: Math.PI / 2 };
export const COLLEGE_BUS = { position: [24, 0, -134.6] as [number, number, number], rotationY: 0.04, length: 7.8, width: 2.5 };

/**
 * The real Sports Ground (drone photo, and the plot the user marked): wide red-brown earth on the open lawn east of the yellow arched block,
 * beside the two blue-roofed sheds. Its long side runs along the red-roofed blocks; dense shade trees part it from the sheds and palms line
 * the far edge. Pitch lines are faint, as on a ground that is swept by hand
 */
export const SPORTS_GROUND: P2[] = [
  [86.2, -134.4], [94, -133.2], [104, -132.8], [113.6, -133.4], [118.8, -136.4], [120.2, -146], [120.4, -160], [119.6, -173], [117, -180.6],
  [108, -183.2], [96, -183.4], [89.6, -181.6], [86.4, -175], [85.4, -160], [85.4, -146],
];
export const SPORTS_GROUND_SPEC = {
  /** football pitch: centre, half width (x), half length (z) */
  pitch: { x: 102.8, z: -158.2, hw: 13.4, hl: 20.8, circle: 4.4, goal: 5.2 },
  /** cricket strip beside the centre circle, along z */
  cricket: { x: 94.6, z: -158.2, hw: 0.95, hl: 7.6 },
  /** from the east road shoulder, between the yellow arched block and the north-east block, to the near corner of the ground */
  path: [[54.4, -142.2], [62, -142], [70, -141.8], [78.6, -142.1], [86.6, -143.2]] as P2[],
  pathWidth: 2.6,
  /** a college bus parked along the rim, under the red-roofed block */
  bus: { position: [81.7, 0, -165.4] as [number, number, number], rotationY: Math.PI / 2 + 0.03 },
  /** street lamps along the footpath and the west rim */
  lamps: [[70.0, 0, -139.8], [83.4, 0, -138.6], [83.2, 0, -156.0]] as [number, number, number][],
  /** concrete-and-teak benches [x, z, rotY]: the west rim beside the footpath, and the shady east edge. Both look over the ground */
  benches: [[83.2, -149.4, Math.PI / 2 + 0.06], [122.9, -161.0, -Math.PI / 2 - 0.08]] as Array<[number, number, number]>,
};
export const OPEN_GROUND_SPEC = { center: [SPORTS_GROUND_SPEC.pitch.x, 0, SPORTS_GROUND_SPEC.pitch.z] as [number, number, number], width: 26, depth: 40 };

// ---------------------------------------------------------------- Central park (between the gate road and SMVMCH)
export const PARK_SPEC = {
  statue: [6.6, 0, 45.0] as [number, number, number],
  plazaRadius: 7.2,
  outline: [[-21.4, 37.6], [-15.4, 31.4], [-7.6, 25.0], [1.4, 21.9], [13.0, 20.6], [23.0, 20.6], [23.4, 58.0], [-28.4, 58.6], [-28.0, 46.4]] as P2[],
  /**
   * `old` paths are no longer drawn (a sweeping walk in `PARK_WALKS` or the brick yard replaces them) but still keep trees off their line, so the groves stay as
   * they were rolled
   */
  paths: [
    { points: [[1.6, 20.6], [3.4, 27], [5.4, 33], [6.6, 39]], width: 4.0, old: true },
    { points: [[13, 47.6], [18, 52], [23.2, 54.6]], width: 2.4, old: true },
    { points: [[1, 49.8], [-6, 54], [-16, 57.6], [-28.4, 57.6]], width: 2.4 },
    { points: [[-0.4, 43], [-9, 41.2], [-17.6, 40.2], [-24.4, 41.8]], width: 1.8, old: true },
  ] as Array<{ points: [number, number][]; width: number; old?: boolean }>,
  flowerBeds: [[-7.6, 33.4, 2.2], [15.4, 33.0, 1.6], [-13.6, 48.6, 2.0], [15.6, 41.6, 1.3]] as Array<[number, number, number]>,
};

/**
 * Sweeping walks across Central Park (real-park-wide.jpg): from the gate road in a long S round the lawn to the globe, and from the globe in an
 * arc under the trees to the black steps. Built after the groves were rolled, so any tree on them is dropped and the rest stay where they were
 */
export const PARK_WALKS: Array<{ points: [number, number][]; width: number }> = [
  { points: [[1.6, 20.6], [5.6, 24.4], [10.6, 29.2], [11.8, 34.4], [9.4, 39.2], [7.4, 41.0]], width: 3.6 },
  { points: [[-0.4, 43.4], [-5.8, 40.8], [-10.2, 37.8], [-12.6, 34.6], [-14.8, 31.8]], width: 2.2 },
];

// ---------------------------------------------------------------- Neighbours
export interface BuildingSpec {
  id: string;
  /** simple footprint */
  pts: P2[];
  floors: number;
  wall: string;
  /** the colour of its two lower floors, where that is not the wall's: a white ledge runs between the two */
  base?: string;
  accent: string;
  /** square light well [cx, cz, size] */
  well?: [number, number, number];
  roof: string;
  teal?: boolean;
  pergola?: boolean;
  solar?: boolean;
  /** hipped corner turrets */
  turrets?: boolean;
  /** extra geometry on the west front, which closes the view down the avenue */
  landmark?: 'twinTower' | 'archedGlass';
}
const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const TILE = '#b87262';

export const HOSTEL_BLOCKS: BuildingSpec[] = [
  { id: 'hostel-1', pts: rect(62.4, -72.4, 87.6, -46.4), floors: 5, wall: '#f1ead8', accent: '#d8a79b', well: [75, -59.6, 9], roof: TILE, turrets: true, landmark: 'twinTower' },
  { id: 'hostel-2', pts: rect(63.6, -37.4, 89, -11.6), floors: 4, wall: '#eceff1', accent: '#9fb9c9', well: [76, -24.6, 9], roof: TILE, turrets: true },
  { id: 'hostel-3', pts: rect(64.8, -3.6, 90.4, 19.4), floors: 4, wall: '#f0e4de', accent: '#d8a79b', well: [77.4, 7.8, 9], roof: TILE, turrets: true, solar: true },
];
export const NORTH_HOSTEL_BLOCKS: BuildingSpec[] = [
  { id: 'north-hostel-a', pts: [[-56, -15], [-56, -27], [-58.4, -27], [-58.4, -42], [-56, -42], [-56, -56], [-72, -56], [-72, -15]], floors: 5, wall: '#f1f1ee', accent: '#7f98a8', well: [-65, -35, 7], roof: TILE },
  { id: 'north-hostel-b', pts: rect(-71, -82, -56.6, -60.4), floors: 5, wall: '#f1f1ee', accent: '#7f98a8', roof: TILE },
];
export const OTHER_BLOCKS: BuildingSpec[] = [
  // SMVEC academic block south of the gate road: L-shape with white roof pergolas
  { id: 'smvec-north', pts: [[25.2, 24], [52, 22.6], [52, 34], [36, 34], [28, 33.4], [25.6, 29.6]], floors: 4, wall: '#f4eeea', base: '#d6c0b7', accent: '#d9bfb5', roof: TILE, pergola: true },
  // it ends at the college's ring (south/shell.ts), where the satellite pictures have it
  { id: 'smvec-south', pts: rect(36, 34, 53, 73.6), floors: 5, wall: '#f4eeea', base: '#d6c0b7', accent: '#d9bfb5', roof: TILE },
  // Faces Central Park across the globe's yard: the rose tower, Nandhini Canteen, the white stairs and the terracotta frame before it are in build/globeYard.ts
  { id: 'smvec-canteen', pts: rect(0, 67.5, 28, 101.5), floors: 4, wall: '#f6f2ec', base: '#dabfb5', accent: '#c98d85', roof: TILE },
  // The hospitals beyond the west road, the college's ring and south wing: south/shell.ts, at their real places
  // East of the road, north of the hostels: the yellow block with the arched blue glass, then a white one
  { id: 'yellow-arch', pts: rect(64, -138, 79, -92), floors: 3, wall: '#f2d9a6', accent: '#d8a86a', roof: TILE, landmark: 'archedGlass' },
  { id: 'north-east', pts: rect(62, -172, 78, -146), floors: 3, wall: '#f0ece4', accent: '#c98a4e', roof: '#a8564a', turrets: true },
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
  [-9.2, 0, -8.2], [10.2, 0, 7.4], [-10.2, 0, 7.4], [18.4, 0, 0.0], [26.6, 0, -11.4], [44.6, 0, -4.4],
  // gate road
  [-11.0, 0, 18.4], [9.0, 0, 13.6], [22.0, 0, 13.8], [36.0, 0, 13.8], [-20.6, 0, 26.6],
  // junction and west road
  [-35.0, 0, 26.2], [-41.75, 0, 4.0], [-42.8, 0, -14.0], [-43.4, 0, -48.0], [-43.8, 0, -74.0], [-43.4, 0, -100.0],
  // service road
  [-30.0, 0, -58.4], [-8.0, 0, -58.4], [14.0, 0, -58.4], [34.0, 0, -58.4],
  // east road
  [49.8, 0, 6.0], [49.8, 0, -16.0], [49.8, 0, -38.0], [49.8, 0, -84.0], [49.0, 0, -108.0], [48.6, 0, -130.0],
  // footpath to the sports ground, and its west rim
  ...SPORTS_GROUND_SPEC.lamps,
  // park
  [-1.2, 0, 36.0], [13.6, 0, 38.6], [-2.4, 0, 51.6], [14.6, 0, 52.0],
];

/** Concrete-and-teak benches: [x, z, rotY] */
export const BENCHES: Array<[number, number, number]> = [
  [-8.1, -5.4, 0.98], [-8.1, 5.4, 2.16], [8.1, -5.4, -0.98], [8.1, 5.4, -2.16],
  [44.9, -7.4, -1.35], [18.6, -10.9, 0.15],
  [-0.6, 45.0, 1.57], [13.8, 45.0, -1.57], [6.6, 52.2, 3.14], [-10.8, 37.6, 0.2],
  [-3.2, -94.0, -1.35], [-12.6, -83.6, Math.PI + 0.12], // both look over the pond
  ...SPORTS_GROUND_SPEC.benches,
];

/** Plain stone slab seats along the outer walk behind the striped lawn: [x, z, rotY, ground level]. The one at 104 degrees is the Pen Fight Arena (penBench.ts) */
export const STONE_BENCHES: Array<[number, number, number, number]> = [50, 74, 128].map((d) => {
  const [x, z] = apjPoint(APJ_SPACE_SPEC.walk[1] - 0.34, d * DEG);
  return [x, z, -Math.PI / 2 - d * DEG, APJ_SPACE_SPEC.lawnLevel];
});

export const DISTRICTS: DistrictZone[] = [
  { id: 'courtyard', label: 'Buddha Courtyard', center: [0, 0, 0], radius: 12.5, teleportPos: [5.8, 0.9, 5.6], teleportYaw: 0.62 },
  { id: 'main_block', label: 'APJ Space', center: [29, 0, -5], radius: 19, teleportPos: [24.6, 0.9, -4.6], teleportYaw: -1.35 },
  { id: 'entrance', label: 'Main Gate', center: [0, 0, 18], radius: 10, teleportPos: [0, 0.9, 15.4], teleportYaw: 0 },
  { id: 'gazebo', label: 'Gazebo Garden', center: [-26, 0, 18.6], radius: 12, teleportPos: [-23.0, 0.8, 11.0], teleportYaw: 2.88 },
  { id: 'auditorium', label: 'MVIT Auditorium', center: [26, 0, -70], radius: 24, teleportPos: [9.0, 0.8, -61.4], teleportYaw: -0.95 },
  { id: 'canteen', label: 'Small Canteen', center: [4, 0, -72.4], radius: 8, teleportPos: [4.6, 0.88, -72.35], teleportYaw: Math.PI / 2 },
  { id: 'open_ground', label: 'Sports Ground', center: [103, 0, -158], radius: 30, teleportPos: [84.2, 0.8, -142.8], teleportYaw: -0.89 },
  { id: 'bus_yard', label: 'Bus Yard', center: [22, 0, -124], radius: 26, teleportPos: [22, 0.8, -104.5], teleportYaw: 0 },
  { id: 'pond', label: 'Campus Pond', center: [-17.5, 0, -98], radius: 19, teleportPos: [-3.4, 0.8, -90.6], teleportYaw: 1.1 },
  { id: 'central_park', label: 'Central Park', center: [0, 0, 42], radius: 23, teleportPos: [4.6, 0.8, 30.0], teleportYaw: Math.PI },
  { id: 'parking', label: 'West Parking', center: [-36, 0, -32], radius: 15, teleportPos: [-41.2, 0.8, -30.0], teleportYaw: -1.3 },
  { id: 'avenue', label: 'Arch Gate Avenue', center: [-32, 0, 122], radius: 34, teleportPos: [-26.3, 0.9, 110], teleportYaw: 3.05 },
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
