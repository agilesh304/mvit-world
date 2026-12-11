import * as THREE from 'three';

export interface WingSpec {
  id: string;
  position: [number, number, number];
  rotationY: number;
  width: number;
  depth: number;
  height: number;
  floors: number;
  bays: number;
  pilasterSide: 'left' | 'right' | 'none';
  hasCrimsonStairBay?: boolean;
  hasFrontPergola?: boolean;
  isRearReturn?: boolean;
}

export interface SplineRoadSpec {
  id: string;
  points: [number, number][];
  width: number;
  samples: number;
}

export interface DistrictZone {
  id: 'courtyard' | 'main_block' | 'auditorium' | 'open_ground' | 'entrance';
  label: string;
  center: [number, number, number];
  radius: number;
  teleportPos: [number, number, number];
  teleportYaw: number;
}

export const WORLD_BOUNDS = {
  minX: -46,
  maxX: 39.5,
  minZ: -92,
  maxZ: 38,
};

export const SATELLITE_CALIBRATION = {
  url: '/debug/satellite-mvit.jpg',
  width: 125.44,
  depth: 151.2,
  position: [23.52, 0.03, -26.6] as [number, number, number],
};

export const PLAYER_SPAWN = {
  position: [0, 0.8, 7.6] as [number, number, number],
  /** yaw = 0 places camera at +Z looking straight down -Z hero axis: Buddha -> Crimson Rotunda */
  yaw: 0,
};

export const COURTYARD_SPEC = {
  center: [0, 0, 0] as [number, number, number],
  outerRadius: 11.4,
  planterOuterRadius: 5.4,
  planterInnerRadius: 4.2,
  monumentRadius: 2.6,
};

export const ROTUNDA_SPEC = {
  position: [0, 0, -12.6] as [number, number, number],
  radius: 3.4,
  height: 14.8,
  haloRadius: 4.2,
};

export const CENTRAL_CORE_SPEC = {
  /** Solid Central Lobby Core Block directly behind the compact Rotunda: x: [-7.5, +5.5], z: [-21.5, -12.2] */
  position: [-1.0, 0, -16.85] as [number, number, number],
  width: 13.0,
  depth: 9.3,
  height: 12.0,
  penthouse: {
    position: [-1.2, 12.0, -17.2] as [number, number, number],
    width: 3.8,
    depth: 3.8,
    height: 2.4,
  },
};

export interface LocalWingBox {
  id: string;
  cx: number;
  cz: number;
  width: number;
  depth: number;
  height: number;
}

export interface WingComplexSpec {
  id: 'left-complex' | 'right-complex';
  position: [number, number, number];
  rotationY: number;
  boxes: LocalWingBox[];
}

/**
 * Unified Rotated Wing Complexes fused directly into the Central Core Block + compact Rotunda.
 * All sub-wings, windows, pilasters, chajjas, pergolas, and solar decks live in local 90-deg group coordinates.
 */
export const LEFT_WING_COMPLEX: WingComplexSpec = {
  id: 'left-complex',
  position: [-3.5, 0, -12.8],
  rotationY: 0.66, // +38 deg: -X sweeps forward-left toward Gazebo, +Z faces Courtyard & Gate
  boxes: [
    { id: 'left-front-bar', cx: -10.0, cz: -4.5, width: 24.0, depth: 9.0, height: 12.0 },
    { id: 'left-rear-return', cx: -7.0, cz: -16.0, width: 12.0, depth: 15.0, height: 12.0 },
  ],
};

export const LEFT_STAIRWELL_LOCAL = {
  cx: -22.0,
  cz: -4.5,
  radius: 2.0,
  height: 12.6,
};

export const RIGHT_STAIRWELL_LOCAL = {
  cx: 28.0,
  cz: -4.75,
  radius: 2.0,
  height: 12.6,
};

export const RIGHT_WING_COMPLEX: WingComplexSpec = {
  id: 'right-complex',
  position: [3.2, 0, -13.2],
  rotationY: -0.28, // -16 deg: +X sweeps right along APJ Space, +Z faces APJ Space & Gate
  boxes: [
    { id: 'right-front-bar', cx: 13.0, cz: -4.75, width: 30.0, depth: 9.5, height: 12.0 },
    { id: 'right-inner-rear', cx: 6.5, cz: -12.25, width: 13.0, depth: 6.5, height: 12.0 },
    { id: 'right-deep-rear', cx: 20.0, cz: -16.75, width: 14.0, depth: 15.5, height: 12.0 },
  ],
};

export const RIGHT_CRIMSON_STAIR_LOCAL = {
  cx: 15.5,
  cz: 1.0,
  width: 3.2,
  depth: 2.0,
  height: 12.0,
};

export const APJ_SPACE_SPEC = {
  terraceCenter: [16.5, 0, -2.5] as [number, number, number],
  secondPlazaCenter: [23.5, 0, -4.0] as [number, number, number],
  secondPlazaRadius: 4.6,
  amphitheaterOuterRadius: 7.6,
  lawnCenter: [25.5, 0, 4.5] as [number, number, number],
};

/** APJ paved terrace outline. Shape coordinates are (x, -z): the geometry is rotated -90 deg about X. */
export function buildApjTerraceShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(6.5, 9.8);
  shape.quadraticCurveTo(14.0, 10.6, 22.8, 9.4);
  shape.quadraticCurveTo(29.8, 7.6, 30.2, 1.8);
  shape.quadraticCurveTo(29.4, -4.4, 23.0, -6.2);
  shape.quadraticCurveTo(16.2, -5.8, 10.2, -5.2);
  shape.quadraticCurveTo(7.4, -1.8, 6.5, 9.8);
  return shape;
}

export const APJ_FOOTPATHS: Array<{ points: [number, number][]; width: number; samples: number }> = [
  { points: [[18.5, 4.0], [24.0, 4.2], [29.5, 3.2], [33.5, 0.5]], width: 1.2, samples: 14 },
  { points: [[15.0, 9.5], [22.5, 10.2], [29.5, 8.8]], width: 1.15, samples: 12 },
];

/** College bus parked on the outer SW road shoulder, clear of the asphalt */
export const COLLEGE_BUS = { position: [-18.0, 0.03, 25.9] as [number, number, number], rotationY: 0.08, length: 6.9, width: 2.4 };

export const AUDITORIUM_SPEC = {
  /** Set back so the +Z truss footings & hedges (z=-44.9) stand clear of the service road curb (z=-44.48) */
  position: [14.0, 0, -55.0] as [number, number, number],
  width: 30.0,
  hallLength: 26.8,
  depth: 11.2,
  roofWidth: 15.7,
  wallHeight: 5.8,
  eaveY: 4.65,
  apexY: 11.25,
  /** Player-blocking footprint: 22 truss footings (rx +-14.7, z +-9.65, 0.8m pads) + road-side box hedges */
  colliderSize: [30.4, 20.5] as [number, number],
};

/** Rear Left-Wing Parking Lot, in LEFT_WING_COMPLEX local coordinates */
export const PARKING_LOT = {
  cx: -18.6,
  cz: -14.7,
  width: 10.4,
  depth: 11.2,
  carLength: 2.75,
  carWidth: 1.25,
  /** Wing-side row stands 0.7m clear of the yellow pilaster faces (lx=-13.34); 3.8m aisle between rows */
  rowCx: { wing: -15.415, outer: -21.965 },
  stallCz: [-10.64, -12.67, -14.7, -16.73, -18.76],
  /** Drive apron continuing the central aisle out to the west road */
  apron: { cx: -18.69, cz: -23.2, width: 3.8, depth: 5.8 },
};

export const OPEN_GROUND_SPEC = {
  center: [-20.0, 0, -70.0] as [number, number, number],
  width: 24.0,
  depth: 32.0,
};

export const GAZEBO_SPEC = {
  position: [-19.0, 0, 13.4] as [number, number, number],
  radius: 2.4,
  /** 5 brick portal arches on the SW side, between the pavilion and the compound fence */
  archRadius: 4.3,
  archThetas: [0, 1, 2, 3, 4].map((a) => Math.PI * 0.78 + a * 0.3),
};

export const ENTRANCE_ARCH_SPEC = {
  position: [0, 0, 13.0] as [number, number, number],
  rotationY: 0,
  width: 8.6,
  height: 4.6,
};

/** Shared CatmullRom centerline for South-East perimeter road, brick sidewalk & compound fence */
const PERIMETER_ROAD_POINTS: [number, number][] = [
  [-32.0, 22.0],
  [-22.0, 22.0],
  [-11.0, 19.6],
  [0.0, 19.2],
  [14.0, 19.2],
  [27.0, 19.8],
  [37.5, 22.0],
  [41.5, 11.5],
  [41.5, -15.0],
  [41.5, -41.5],
  [41.5, -86.0],
];

const PERIMETER_ROAD_WIDTH = 5.4;
const WEST_ROAD_WIDTH = 5.0;

/** West road centerline: runs outside the Rear Parking Lot (satellite: x ~ -36 beside the Left Wing) */
const WEST_ROAD_POINTS: [number, number][] = [
  [-32.0, 22.0],
  [-35.5, 6.0],
  [-37.4, -14.0],
  [-34.5, -41.5],
  [-35.0, -64.0],
  [-31.0, -86.0],
];

/** Fence centerline to asphalt edge. Pillars are 0.38m wide, so their outer face stays >= 1.6m clear. */
export const FENCE_ROAD_CLEARANCE = 1.85;
/** Brick sidewalk (1.5m wide) sits between the curb and the fence's exterior face */
const SIDEWALK_ROAD_CLEARANCE = 0.88;

function sampleCenterline(points2D: [number, number][], samples = 240): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(
    points2D.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal'
  ).getPoints(samples);
}

/**
 * Trace a line on the campus side of a road at a constant distance from its asphalt edge, keeping only points
 * that hold that distance from BOTH boundary roads (so tight bends and the SW junction never fold onto asphalt).
 */
function traceInsideRoad(
  road: 'perimeter' | 'west',
  clearance: number,
  keep: (x: number, z: number) => boolean,
  spacing = 3.0
): [number, number][] {
  const roads = {
    perimeter: { pts: sampleCenterline(PERIMETER_ROAD_POINTS), half: PERIMETER_ROAD_WIDTH / 2, inward: 1 },
    west: { pts: sampleCenterline(WEST_ROAD_POINTS), half: WEST_ROAD_WIDTH / 2, inward: -1 },
  };
  const { pts, half, inward } = roads[road];
  const out: [number, number][] = [];
  let last: [number, number] | null = null;
  for (let i = 1; i < pts.length - 1; i++) {
    const tx = pts[i + 1].x - pts[i - 1].x;
    const tz = pts[i + 1].z - pts[i - 1].z;
    const k = (inward * (half + clearance)) / (Math.hypot(tx, tz) || 1);
    const x = pts[i].x + tz * k;
    const z = pts[i].z - tx * k;
    const valid =
      keep(x, z) &&
      Object.values(roads).every((r) =>
        r.pts.every((p) => Math.hypot(p.x - x, p.z - z) >= r.half + clearance - 0.02)
      );
    if (!valid) continue;
    last = [x, z];
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(x - prev[0], z - prev[1]) >= spacing) out.push(last);
  }
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** Compound fence: always on the campus side of the road curb, joined to the cabin and the stone sign wall */
export const COMPOUND_WALL_PATHS: { left: [number, number][]; right: [number, number][] } = {
  left: [
    [-6.1, 13.0],
    ...traceInsideRoad('perimeter', FENCE_ROAD_CLEARANCE, (x) => x < -10.5).reverse(),
    ...traceInsideRoad('west', FENCE_ROAD_CLEARANCE, (_x, z) => z > -2.0),
  ],
  right: [
    [9.8, 14.6],
    ...traceInsideRoad('perimeter', FENCE_ROAD_CLEARANCE, (x, z) => x > 12.5 && z > -18.0),
  ],
};

export const SIDEWALK_SPLINES: [number, number][][] = [
  traceInsideRoad('perimeter', SIDEWALK_ROAD_CLEARANCE, (x) => x < -3.9).reverse(),
  traceInsideRoad('perimeter', SIDEWALK_ROAD_CLEARANCE, (x, z) => x > 3.9 && z > -18.0),
];

/** 3 Square Courtyard Hostels strictly across East Perimeter Road (calibrated to satellite-mvit.jpg) */
export const HOSTEL_BACKDROP_BLOCKS: Array<{
  center: [number, number, number];
  size: number;
  height: number;
}> = [
  { center: [55, 0, -45], size: 15.0, height: 10.5 },
  { center: [55, 0, -21], size: 15.0, height: 10.5 },
  { center: [55, 0, 5.5], size: 15.0, height: 10.5 },
];

/** Distant SMVMCH / SMVEC Medical College silhouettes far behind +Z trees */
export const SMVMCH_BACKDROP_BLOCKS: Array<{
  center: [number, number, number];
  width: number;
  depth: number;
  height: number;
}> = [
  { center: [-10, 0, 58], width: 16, depth: 11, height: 11 },
  { center: [10, 0, 62], width: 20, depth: 13, height: 13 },
  { center: [28, 0, 56], width: 14, depth: 10, height: 10 },
];

/** Smooth CatmullRom spline roads following reference/1000129017.jpg */
export const ROAD_SPLINES: SplineRoadSpec[] = [
  {
    id: 'south-east-loop',
    points: PERIMETER_ROAD_POINTS,
    width: PERIMETER_ROAD_WIDTH,
    samples: 64,
  },
  {
    id: 'back-service-road',
    points: [
      [-35.0, -41.5],
      [-16.0, -41.5],
      [10.0, -41.5],
      [41.5, -41.5],
    ],
    width: 5.2,
    samples: 24,
  },
  {
    id: 'west-connector',
    points: WEST_ROAD_POINTS,
    width: WEST_ROAD_WIDTH,
    samples: 36,
  },
  {
    id: 'gate-avenue',
    points: [
      [0, 13.0],
      [0, 19.6],
    ],
    width: 5.8,
    samples: 8,
  },
];

export const LAMP_POST_POSITIONS: [number, number, number][] = [
  [-6.5, 0, 16.2],
  [10.8, 0, 16.2],
  [-16.5, 0, 17.5],
  [19.5, 0, 16.3],
  [30.5, 0, 17.2],
  [38.5, 0, 6.0],
  [38.5, 0, -10.0],
  [38.5, 0, -26.0],
  [38.5, 0, -38.5],
  [22.0, 0, -38.5],
  [2.0, 0, -38.5],
  [-18.0, 0, -38.5],
  [-9.5, 0, -3.5],
  [9.5, 0, -3.5],
  [-18.5, 0, -29.5],
  [-31.5, 0, -56.0],
];

export const DISTRICTS: DistrictZone[] = [
  {
    id: 'courtyard',
    label: 'Central Courtyard',
    center: [0, 0, 0],
    radius: 12.5,
    teleportPos: [0, 0.8, 7.6],
    teleportYaw: 0,
  },
  {
    id: 'main_block',
    label: 'APJ Space & Main Block',
    center: [17, 0, -5],
    radius: 19,
    teleportPos: [20.5, 0.8, 3.0],
    teleportYaw: 0.35,
  },
  {
    id: 'auditorium',
    label: 'MVIT Auditorium',
    center: [16, 0, -50.5],
    radius: 19,
    teleportPos: [16.0, 0.8, -38.5],
    teleportYaw: 0,
  },
  {
    id: 'open_ground',
    label: 'Open Green Ground',
    center: [-20, 0, -70],
    radius: 22,
    teleportPos: [-20.0, 0.8, -48.0],
    teleportYaw: 0,
  },
  {
    id: 'entrance',
    label: 'MVIT Main Gate',
    center: [0, 0, 16],
    radius: 11,
    teleportPos: [0, 0.8, 22.0],
    teleportYaw: 0,
  },
];

export function detectDistrict(x: number, z: number): DistrictZone {
  let best = DISTRICTS[0];
  let bestScore = Infinity;
  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.center[0], z - d.center[2]);
    if (dist <= d.radius && dist < bestScore) {
      best = d;
      bestScore = dist;
    }
  }
  if (bestScore < Infinity) return best;

  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.center[0], z - d.center[2]);
    if (dist < bestScore) {
      best = d;
      bestScore = dist;
    }
  }
  return best;
}
