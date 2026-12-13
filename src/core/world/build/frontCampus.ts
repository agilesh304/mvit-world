import * as THREE from 'three';
import { SURF, type GeoBuilder } from '../geo';
import { BLACK_STEPS, PARK_SPEC, PARK_WALKS, ROAD_SIGNS, SPEED_BREAKER, splinePoints, stepsApron, stepsPoint, stepsSector } from '../layout';
import type { CampusContext } from './context';
import { circle, ribbonOutline } from './terrain';

/**
 * The front of the campus, rebuilt from photographs: the curved black granite steps across the road from the gazebo, the open wire globe in
 * Central Park with its sweeping walks, and the signs and speed breaker on the entry road. The gazebo, its balustrade and the gate are in gate.ts.
 * Everything that adds paving or solids is built `later`, so the groves stay as they were rolled and only the trees in the way are dropped.
 */
export function buildFrontCampus(ctx: CampusContext): void {
  ctx.later(() => {
    buildBlackSteps(ctx);
    buildGlobe(ctx);
    buildParkWalks(ctx);
    buildRoadSigns(ctx);
  });
}

// ---------------------------------------------------------------- Black granite steps
const BLACK = '#1d2125';
const BLACK_TREAD = '#363d44';
const PAVING = '#c0b6a5';
const SEG = 16;

function buildBlackSteps(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const S = BLACK_STEPS;
  const [cx, cz] = S.centre;
  const tiers = [...S.tiers, [S.back[0], S.back[1], S.back[2]] as [number, number, number]];

  // A curved paver apron from the road kerb to the first tier, tapering into the sidewalk at both ends. The trees behind the rim and round the
  // seat cameras are cleared right back to `clearTo`, so a trunk never touches the steps
  ctx.chunks.ground.mat(SURF.PAVER, PAVING).poly(stepsApron().outline, 0.056);
  ctx.pave(stepsApron().outline, stepsSector(S.tiers[0][0] - 0.4, S.clearTo, S.a0 - 0.12, S.a1 + 0.12, 14));

  // Glossy risers facing the entrance, dark treads, then a taller curved back wall
  tiers.forEach(([r0, r1, top], i) => {
    const below = i === 0 ? 0 : tiers[i - 1][2];
    b.mat(SURF.GLOSS, BLACK).cyl(cx, below, cz, r0, r0, top - below, SEG, { top: false, inside: true, a0: S.a0, a1: S.a1 });
    b.mat(SURF.GLOSS, i === tiers.length - 1 ? BLACK : BLACK_TREAD).ring(cx, cz, r0, r1, top, SEG, S.a0, S.a1);
  });
  b.mat(SURF.GLOSS, BLACK).cyl(cx, 0, cz, S.back[1], S.back[1], S.back[2], SEG, { top: false, a0: S.a0, a1: S.a1 });
  // Plain ends, stepped like the tiers
  for (const [a, dir] of [[S.a0, -1], [S.a1, 1]] as const) {
    for (const [r0, r1, top] of tiers) {
      const [p0, p1] = [stepsPoint(r0, a), stepsPoint(r1, a)];
      const quad = (rev: boolean) => {
        const pts: Array<[number, number, number]> = [[p0[0], 0, p0[1]], [p1[0], 0, p1[1]], [p1[0], top, p1[1]], [p0[0], top, p0[1]]];
        if (rev !== dir > 0) pts.reverse();
        b.quad(pts[0], pts[1], pts[2], pts[3]);
      };
      quad(false);
      quad(true);
    }
  }
  tiers.forEach(([r0, , top]) => ctx.colliders.prism('low', stepsSector(r0, S.back[1], S.a0, S.a1, SEG), 0, top));
  ctx.shade.skirt(stepsSector(S.tiers[0][0], S.back[1], S.a0, S.a1, SEG), 0.8, 0.4, 0.07);
}

// ---------------------------------------------------------------- Wire globe
const SILVER = '#b4bcc3';
const LAND = '#4f9c86';
const SOIL = ['#c24a3a', '#e0b13a', '#d56a8a', '#4f7c30'];
/** Rough outlines of the land, in [longitude, latitude] degrees: enough for a recognisable silhouette at 9 degrees a cell */
const CONTINENTS: Array<Array<[number, number]>> = [
  [[-168, 65], [-125, 70], [-85, 72], [-60, 60], [-52, 48], [-70, 43], [-80, 25], [-97, 18], [-85, 10], [-78, 8], [-105, 20], [-118, 32], [-124, 48], [-140, 60]],
  [[-80, 10], [-60, 10], [-35, -6], [-40, -22], [-58, -38], [-68, -55], [-75, -45], [-72, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [0, 50], [10, 55], [28, 60], [40, 60], [40, 45], [28, 41], [15, 38], [5, 37]],
  [[-17, 21], [-10, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -12], [35, -25], [20, -35], [12, -17], [8, 4], [-8, 5], [-17, 14]],
  [[40, 60], [60, 70], [100, 76], [140, 72], [170, 65], [142, 50], [130, 35], [122, 25], [108, 12], [100, 2], [90, 22], [78, 8], [70, 22], [58, 25], [44, 15], [35, 32], [40, 45]],
  [[114, -22], [131, -12], [142, -11], [153, -27], [146, -39], [135, -35], [115, -34]],
];
const inOutline = (lon: number, lat: number, poly: Array<[number, number]>) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** An open globe of latitude and longitude rings with the continents as patches, on a low round flowerbed (real-globe-park.jpg) */
function globe(b: GeoBuilder, x: number, z: number): void {
  const R = 1.2;
  const GY = 2.6;
  // low round flowerbed pedestal
  b.mat(SURF.CONCRETE, '#cfc8b8').cyl(x, 0, z, 2.6, 2.6, 0.34, 28, { top: false });
  b.ring(x, z, 2.25, 2.6, 0.34, 28);
  b.mat(SURF.LEAF, SOIL[0]).lathe(x, z, [[2.25, 0.3], [1.9, 0.44], [1.55, 0.5]], 20);
  b.mat(SURF.LEAF, SOIL[1]).lathe(x, z, [[1.55, 0.5], [1.2, 0.6], [0.95, 0.64]], 20);
  b.mat(SURF.LEAF, SOIL[3]).lathe(x, z, [[0.95, 0.64], [0.78, 0.7], [0, 0.72]], 14);
  b.mat(SURF.CONCRETE, '#8e9396').lathe(x, z, [[0.82, 0.62], [0.82, 0.8], [0.66, 0.92], [0.6, 1.06], [0, 1.06]], 14);

  // the globe, tipped over like a school one
  const spin = 0.9;
  b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(x, GY, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spin, -0.41, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  const ring = (point: (t: number) => [number, number, number], n: number, size: number) => {
    for (let i = 0; i < n; i++) b.bar(point((i / n) * Math.PI * 2), point(((i + 1) / n) * Math.PI * 2), size);
  };
  b.mat(SURF.GLOSS, SILVER);
  for (let k = 0; k < 3; k++) {
    const phi = (k * Math.PI) / 3;
    ring((t) => [R * Math.cos(t) * Math.cos(phi), R * Math.sin(t), R * Math.cos(t) * Math.sin(phi)], 20, 0.05);
  }
  for (const lat of [-60, -30, 0, 30, 60]) {
    const a = (lat * Math.PI) / 180;
    ring((t) => [R * Math.cos(a) * Math.cos(t), R * Math.sin(a), R * Math.cos(a) * Math.sin(t)], 20, 0.05);
  }
  b.mat(SURF.GLOSS, '#5b6268').bar([0, -R - 0.42, 0], [0, R + 0.32, 0], 0.07);
  // continents: every 9 degree cell whose centre is on land, drawn as a patch just proud of the rings, both sides
  b.mat(SURF.GLOSS, LAND);
  const step = 9;
  const at = (lon: number, lat: number): [number, number, number] => {
    const [lo, la] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    return [R * 1.006 * Math.cos(la) * Math.cos(lo), R * 1.006 * Math.sin(la), R * 1.006 * Math.cos(la) * Math.sin(lo)];
  };
  for (let lat = -81; lat < 81; lat += step) for (let lon = -180; lon < 180; lon += step) {
    if (!CONTINENTS.some((poly) => inOutline(lon + step / 2, lat + step / 2, poly))) continue;
    const [p0, p1, p2, p3] = [at(lon, lat), at(lon + step, lat), at(lon + step, lat + step), at(lon, lat + step)];
    b.quad(p0, p1, p2, p3).quad(p3, p2, p1, p0);
  }
  b.pop();
}

function buildGlobe(ctx: CampusContext): void {
  const [gx, , gz] = PARK_SPEC.statue;
  globe(ctx.chunks.courtyard, gx, gz);
  ctx.colliders.cyl('low', gx, gz, 2.6, 0, 0.5, 14);
  ctx.colliders.cyl('prop', gx, gz, 1.0, 0, 4.0, 8);
  ctx.shade.blob(gx, gz, 3.6, 0.45, 0.08, 14);
}

// ---------------------------------------------------------------- Sweeping walks
function buildParkWalks(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  for (const w of PARK_WALKS) {
    const path = splinePoints(w.points, 18);
    g.mat(SURF.CONCRETE, '#d6cdbb').ribbon(path, w.width, 0.036);
    ctx.pave(ribbonOutline(path, w.width + 0.3));
  }
}

// ---------------------------------------------------------------- Entry road: signs and speed breaker
const STEEL = '#2d3236';
const BOARD = '#e04a28';

function buildRoadSigns(ctx: CampusContext): void {
  const b = ctx.chunks.props;
  for (const s of ROAD_SIGNS) {
    b.push(s.x, 0, s.z, s.facing);
    b.mat(SURF.GLOSS, STEEL).bar([0, 0, -0.09], [0, s.bottom + s.height + 0.1, -0.09], 0.09);
    b.mat(SURF.PAINT, BOARD).box(0, s.bottom, 0, s.width, s.height, 0.05, { bottom: true });
    b.pop();
    ctx.thin.cyl('prop', s.x, s.z, 0.07, 0, 3.4, 4);
    ctx.pave(circle(s.x, s.z, 0.9, 6));
    ctx.shade.blob(s.x, s.z, 0.6, 0.3, 0.07, 6);
  }
  // The speed breaker: a low hump across the carriageway in alternating white and black bands
  const B = SPEED_BREAKER;
  const rot = Math.atan2(-B.across[1], B.across[0]);
  b.push(B.x, 0, B.z, rot);
  const bands = 5;
  const depth = 0.2;
  for (let i = 0; i < bands; i++) {
    b.mat(SURF.PAINT, i % 2 === 0 ? '#ece6d4' : '#3b3a3a').box(0, 0.05, (i - (bands - 1) / 2) * depth, B.width, 0.065, depth);
  }
  b.pop();
}
