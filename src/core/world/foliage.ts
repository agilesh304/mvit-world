import * as THREE from 'three';
import {
  APJ_FOOTPATHS,
  APJ_SPACE_SPEC,
  AUDITORIUM_SPEC,
  CENTRAL_CORE_SPEC,
  COLLEGE_BUS,
  COMPOUND_WALL_PATHS,
  COURTYARD_SPEC,
  GAZEBO_SPEC,
  HOSTEL_BACKDROP_BLOCKS,
  LEFT_STAIRWELL_LOCAL,
  LEFT_WING_COMPLEX,
  PARKING_LOT,
  RIGHT_CRIMSON_STAIR_LOCAL,
  RIGHT_STAIRWELL_LOCAL,
  RIGHT_WING_COMPLEX,
  ROAD_SPLINES,
  ROTUNDA_SPEC,
  SIDEWALK_SPLINES,
  SMVMCH_BACKDROP_BLOCKS,
  buildApjTerraceShape,
} from './layout';

export interface TreePlacement {
  x: number;
  z: number;
  s: number;
  shade: number;
}

/** Canopy bounding sphere used by the follow camera. Filled by FoliageAndPerimeter with the trees it mounts. */
export interface CanopySphere {
  x: number;
  y: number;
  z: number;
  r: number;
  trunkR: number;
}
export const liveCanopies: CanopySphere[] = [];

/** Spheres enclosing the rendered canopy meshes (checked against the real geometry by scripts/verify-world.mjs) */
export const BROADLEAF_CANOPY = { y: 3.25, r: 1.75 };
export const PALM_CANOPY = { y: 4.55, r: 2.2 };

/** Palms in the back/side green belts (none in the Courtyard, Parking Lot, or on a road verge) */
export const PALM_POSITIONS: Array<[number, number, number]> = [
  [-14.5, 0, -35.6],
  [-6.5, 0, -35.6],
  [1.5, 0, -35.6],
  [9.5, 0, -35.6],
  [17.5, 0, -35.6],
  [25.5, 0, -35.6],
  [33.5, 0, -35.6],
  [36.5, 0, -24.0],
  [36.5, 0, -14.0],
  [-22.5, 0, -35.6],
];

/** Pencil-cypress / Ashoka trees along the white Main Block facade */
export const CYPRESS_POSITIONS: Array<[number, number, number]> = [
  [-9.4, 0, -7.0],
  [-12.4, 0, -4.7],
  [-15.2, 0, -2.5],
  [-17.9, 0, -0.4],
  [6.8, 0, -11.4],
  [10.2, 0, -10.5],
  [13.5, 0, -9.2],
  [21.1, 0, -7.1],
  [24.5, 0, -6.1],
];

/** The last three stand where APJ paving runs up to the facade, so they grow in raised curbed planters */
export const CYPRESS_IN_PLANTERS = CYPRESS_POSITIONS.slice(6);

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = { x: number; z: number };

function distToPolyline(x: number, z: number, pts: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const dx = pts[i + 1].x - a.x;
    const dz = pts[i + 1].z - a.z;
    const t = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

/** Distance outside a rotated rectangle (0 when inside) */
function distToRect(
  x: number,
  z: number,
  origin: readonly [number, number, number],
  rotY: number,
  cx: number,
  cz: number,
  w: number,
  d: number
): number {
  const dx = x - origin[0];
  const dz = z - origin[2];
  const lx = dx * Math.cos(rotY) - dz * Math.sin(rotY);
  const lz = dx * Math.sin(rotY) + dz * Math.cos(rotY);
  return Math.hypot(Math.max(0, Math.abs(lx - cx) - w / 2), Math.max(0, Math.abs(lz - cz) - d / 2));
}

const spline = (points: [number, number][]): Pt[] =>
  new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(60);

function createTreeSiteTest(): (x: number, z: number, s: number) => boolean {
  const ORIGIN = [0, 0, 0] as const;
  const roads = ROAD_SPLINES.map((r) => ({ pts: spline(r.points), half: r.width / 2 }));
  const walks = [
    ...SIDEWALK_SPLINES.map((p) => ({ pts: spline(p), half: 0.75 })),
    ...APJ_FOOTPATHS.map((p) => ({ pts: spline(p.points), half: p.width / 2 })),
  ];
  const fences = [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right].map((p) => p.map(([x, z]) => ({ x, z })));
  const terrace = buildApjTerraceShape()
    .getPoints(16)
    .map((p) => ({ x: p.x, z: -p.y }));
  const insideTerrace = (x: number, z: number) => {
    let inside = false;
    for (let i = 0, j = terrace.length - 1; i < terrace.length; j = i++) {
      const a = terrace[i];
      const b = terrace[j];
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const [gx, , gz] = GAZEBO_SPEC.position;
  const [px, , pz] = APJ_SPACE_SPEC.secondPlazaCenter;
  const L = LEFT_WING_COMPLEX;
  const R = RIGHT_WING_COMPLEX;
  const P = PARKING_LOT;

  return (x, z, s) => {
    const canopy = BROADLEAF_CANOPY.r * s;
    const rect = (o: readonly [number, number, number], rot: number, cx: number, cz: number, w: number, d: number) =>
      distToRect(x, z, o, rot, cx, cz, w, d);

    // Paving: the trunk stays off it (canopies may overhang, as on the real campus avenues)
    if (roads.some((r) => distToPolyline(x, z, r.pts) < r.half + 0.9)) return false;
    if (Math.hypot(x + 31, z + 86) < 5.6) return false; // NW cul-de-sac
    if (walks.some((w) => distToPolyline(x, z, w.pts) < w.half + 0.5)) return false;
    if (fences.some((f) => distToPolyline(x, z, f) < 0.8)) return false;
    if (Math.hypot(x, z) < COURTYARD_SPEC.outerRadius + 0.9) return false;
    if (Math.hypot(x - px, z - pz) < APJ_SPACE_SPEC.amphitheaterOuterRadius + 0.6) return false;
    if (insideTerrace(x, z) || distToPolyline(x, z, terrace) < 0.6) return false;
    if (rect(L.position, L.rotationY, P.cx, P.cz, P.width, P.depth) < 2.6) return false;
    const ap = P.apron;
    if (rect(L.position, L.rotationY, ap.cx, ap.cz, ap.width, ap.depth) < 1.0) return false;
    if (rect(COLLEGE_BUS.position, COLLEGE_BUS.rotationY, 0, 0, COLLEGE_BUS.length, COLLEGE_BUS.width) < canopy) return false;

    // Buildings: the whole canopy stays clear of campus walls
    const wall = canopy + 0.2;
    for (const c of [L, R]) {
      if (c.boxes.some((b) => rect(c.position, c.rotationY, b.cx, b.cz, b.width, b.depth) < wall)) return false;
    }
    for (const [c, t] of [[L, LEFT_STAIRWELL_LOCAL], [R, RIGHT_STAIRWELL_LOCAL]] as const) {
      if (rect(c.position, c.rotationY, t.cx, t.cz, 0, 0) < t.radius + wall) return false;
    }
    const st = RIGHT_CRIMSON_STAIR_LOCAL;
    if (rect(R.position, R.rotationY, st.cx, st.cz, st.width, st.depth) < wall) return false;
    const core = CENTRAL_CORE_SPEC;
    if (rect(core.position, 0, 0, 0, core.width, core.depth) < wall) return false;
    if (Math.hypot(x - ROTUNDA_SPEC.position[0], z - ROTUNDA_SPEC.position[2]) < ROTUNDA_SPEC.haloRadius + wall) return false;
    const [aw, ad] = AUDITORIUM_SPEC.colliderSize;
    if (rect(AUDITORIUM_SPEC.position, 0, 0, 0, aw, ad) < wall) return false;
    if (Math.hypot(x - gx, z - gz) < GAZEBO_SPEC.archRadius + 0.4 + canopy * 0.6) return false;
    if (rect(ORIGIN, 0, 1.85, 13.6, 16.6, 4.2) < canopy) return false; // Main Gate, cabin & stone sign wall

    // Distant backdrops across the road: trunks and crown cores stay outside the walls
    if (HOSTEL_BACKDROP_BLOCKS.some((b) => rect(b.center, 0, 0, 0, b.size, b.size) < 1.1)) return false;
    if (SMVMCH_BACKDROP_BLOCKS.some((b) => rect(b.center, 0, 0, 0, b.width, b.depth) < 1.1)) return false;
    return true;
  };
}

/** [x, z, trees at full density, spread radius] */
const GROVES: Array<[number, number, number, number]> = [
  // Dense curved grove belt between APJ terraced lawn and +Z/East compound wall
  [25.5, 12.2, 5, 3.6],
  [31.5, 9.2, 5, 3.4],
  [34.2, 2.2, 5, 3.4],
  [34.8, -5.8, 5, 3.4],
  // Lush back-buffer belt between Main Block rear wall & back service road (z ~ -33..-37)
  [-22.0, -34.0, 4, 3.8],
  [-8.0, -34.5, 4, 3.8],
  [8.0, -34.5, 4, 3.8],
  [24.0, -35.5, 4, 3.8],
  // South buffer between MVIT & SMVMCH (framing X=0 Gate avenue)
  [-26, 28, 4, 5.5],
  [-15, 30, 4, 5.2],
  [15, 29, 4, 5.2],
  [27, 29, 4, 5.5],
  [38, 28, 3, 5.0],
  [-20, 40, 4, 6.5],
  [20, 42, 4, 6.5],
  // East road outside APJ Space (framing Hostels border)
  [46, 17, 3, 4.2],
  [46, -4, 3, 4.0],
  [46, -11, 3, 4.0],
  [46, -32, 3, 4.0],
  [46, -55, 3, 4.2],
  [46, -68, 3, 4.5],
  // Behind Auditorium & framing NW Open Green Ground
  [6, -70, 4, 5.2],
  [20, -70, 4, 5.2],
  [33, -70, 3, 4.8],
  [16, -79, 4, 5.8],
  [-5, -62, 3, 3.6],
  [-5, -78, 3, 3.6],
  [-40, -58, 3, 4.2],
  [-40, -76, 3, 4.2],
  [-31, -94, 4, 4.2],
  [-20, -92, 4, 5.5],
  // West border outside the west road
  [-40, 18, 4, 4.5],
  [-42, 0, 4, 4.5],
  [-43.5, -20, 4, 4.5],
  [-41, -37, 4, 4.5],
];

/** Curated accent trees (courtyard pockets, SW gazebo, APJ edges): [x, z, scale, shade] */
const ACCENT_TREES: Array<[number, number, number, number]> = [
  [-13.0, -1.6, 0.96, 0],
  [-14.5, 6.2, 1.04, 1],
  [11.5, 9.2, 0.98, 2],
  [-27.5, -28.0, 1.18, 2],
  [-5.5, -46.2, 1.12, 0],
  [34.5, -46.0, 1.1, 2],
];

export function buildTreePlacements(treeDensity: number): TreePlacement[] {
  const rand = mulberry32(42069);
  const retryRand = mulberry32(1307);
  const canPlant = createTreeSiteTest();
  const list: TreePlacement[] = [];

  for (const [cx, cz, fullCount, spread] of GROVES) {
    const count = Math.max(2, Math.round(fullCount * treeDensity));
    for (let g = 0; g < count; g++) {
      const s = 0.85 + rand() * 0.6; // 0.85..1.45 natural height/crown variation
      const shade = Math.floor(rand() * 3);
      let next = rand;
      // Re-roll inside the same grove until the site is clear of paving, fences and buildings
      for (let attempt = 0; attempt < 40; attempt++) {
        const ang = next() * Math.PI * 2;
        const dist = (0.15 + next() * 0.85) * spread;
        const x = cx + Math.cos(ang) * dist;
        const z = cz + Math.sin(ang) * dist;
        next = retryRand;
        // Keep the X = -7.5..+7.5 Gate sightline open on the South side
        if (z > 18 && Math.abs(x) < 7.6) continue;
        if (!canPlant(x, z, s)) continue;
        list.push({ x, z, s, shade });
        break;
      }
    }
  }

  for (const [x, z, s, shade] of ACCENT_TREES) {
    if (canPlant(x, z, s)) list.push({ x, z, s, shade });
    else console.warn(`[foliage] accent tree at (${x}, ${z}) is blocked and was skipped`);
  }
  return list;
}
