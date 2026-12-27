import * as THREE from 'three';
import { SURF, type GeoBuilder } from '../geo';
import { BLACK_STEPS, BOOM_BARRIER, NUMBERED_TREES, ROCK_BEACH_BUS, PARK_SPEC, PARK_WALKS, ROAD_SIGNS, SPEED_BREAKER, splinePoints, stepsApron, stepsPoint, stepsSector } from '../layout';
import { drawBreakers } from '../../ride/breakerMesh';
import { strokeText } from './strokeText';
import type { CampusContext } from './context';
import { YARD, YARD_TOPIARY } from '../south/yard';
import { globeFoot, globeIsland } from './globeYard';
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
    buildWalkDetails(ctx);
    buildRockBeachBus(ctx);
  });
}

// ---------------------------------------------------------------- Black granite steps
const BLACK = '#1d2125';
const BLACK_TREAD = '#363d44';
/** the terracotta pavers of the walk past the steps (the user's walk video) */
const PAVING = '#b3654c';
const SEG = 20;

/** (in the props chunk, like the globe: both are seen from the avenue, where the courtyard's chunk is not drawn) */
function buildBlackSteps(ctx: CampusContext): void {
  const b = ctx.chunks.props;
  const S = BLACK_STEPS;
  const [cx, cz] = S.centre;
  const tiers = [...S.tiers, [S.back[0], S.back[1], S.back[2]] as [number, number, number]];

  // A curved paver apron that fills the corner flush against both sidewalks and runs out along them. The trees behind the rim and round the
  // seat cameras are cleared right back to `clearTo`, so a trunk never touches the steps
  const apron = stepsApron();
  ctx.chunks.ground.mat(SURF.PAVER, PAVING).poly(apron, 0.056);
  ctx.pave(apron, stepsSector(S.tiers[0][0] - 0.4, S.clearTo, S.a0 - 0.12, S.a1 + 0.12, 14));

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
const SILVER = '#aab0b3';
/** plates of the same steel, gone brown and bronze in the weather (the user's photo) */
const LAND = ['#9b8d79', '#a89a86', '#8c8172'];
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

/** An open globe of latitude and longitude rings with the continents as steel plates, on a black foot in its round island (the user's photo; globeYard.ts) */
function globe(b: GeoBuilder, x: number, z: number): void {
  const R = 1.2;
  const GY = 2.6;
  globeIsland(b, x, z);
  globeFoot(b, x, z, GY - R - 0.02);

  // the globe, tipped over like a school one
  const spin = 0.9;
  b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(x, GY, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spin, -0.41, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  const ring = (point: (t: number) => [number, number, number], n: number, size: number) => {
    for (let i = 0; i < n; i++) b.bar(point((i / n) * Math.PI * 2), point(((i + 1) / n) * Math.PI * 2), size);
  };
  b.mat(SURF.GLOSS, SILVER);
  for (let k = 0; k < 6; k++) {
    const phi = (k * Math.PI) / 6;
    ring((t) => [R * Math.cos(t) * Math.cos(phi), R * Math.sin(t), R * Math.cos(t) * Math.sin(phi)], 20, 0.045);
  }
  for (const lat of [-67.5, -45, -22.5, 0, 22.5, 45, 67.5]) {
    const a = (lat * Math.PI) / 180;
    ring((t) => [R * Math.cos(a) * Math.cos(t), R * Math.sin(a), R * Math.cos(a) * Math.sin(t)], 20, 0.045);
  }
  b.mat(SURF.GLOSS, '#5b6268').bar([0, -R - 0.42, 0], [0, R + 0.32, 0], 0.07);
  // continents: every 9 degree cell whose centre is on land, drawn as a patch just proud of the rings, both sides
  const step = 9;
  const at = (lon: number, lat: number): [number, number, number] => {
    const [lo, la] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
    return [R * 1.006 * Math.cos(la) * Math.cos(lo), R * 1.006 * Math.sin(la), R * 1.006 * Math.cos(la) * Math.sin(lo)];
  };
  for (let lat = -81; lat < 81; lat += step) for (let lon = -180; lon < 180; lon += step) {
    if (!CONTINENTS.some((poly) => inOutline(lon + step / 2, lat + step / 2, poly))) continue;
    const [p0, p1, p2, p3] = [at(lon, lat), at(lon + step, lat), at(lon + step, lat + step), at(lon, lat + step)];
    b.mat(SURF.GLOSS, LAND[Math.abs(Math.floor(lon / 27) + Math.floor(lat / 18)) % 3]).quad(p0, p1, p2, p3).quad(p3, p2, p1, p0);
  }
  b.pop();
}

function buildGlobe(ctx: CampusContext): void {
  const [gx, , gz] = PARK_SPEC.statue;
  globe(ctx.chunks.props, gx, gz);
  ctx.colliders.cyl('low', gx, gz, YARD.island, 0, 0.5, 24); // close to the round: the crackers' ring starts right outside it (NY_SPOTS)
  const bed = circle(gx, gz, YARD.island - 0.7, 14);
  ctx.colliders.path('low', [...bed, bed[0]], 0.8, 0, 1.15); // the crotons and the hedge round it
  ctx.colliders.cyl('prop', gx, gz, 1.0, 0, 4.0, 8);
  for (const [x, z, h] of YARD_TOPIARY.slice(0, 4)) ctx.colliders.cyl('prop', x, z, h * 0.3, 0, 0.4 + h, 6);
  ctx.shade.blob(gx, gz, YARD.island + 0.9, 0.45, 0.08, 14);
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
    if (s.id === 'speed') {
      // SPEED LIMIT 10 KMPH in white, as on the real board by the gate (the walk video), painted on the face that looks down the road
      const f = 0.026;
      b.mat(SURF.PAINT, '#f6f1e6');
      strokeText(b, 'SPEED', [0, s.bottom + s.height - 0.2, f], [1, 0, 0], [0, 1, 0], { h: 0.12, stroke: 0.022 });
      strokeText(b, 'LIMIT', [0, s.bottom + s.height - 0.4, f], [1, 0, 0], [0, 1, 0], { h: 0.12, stroke: 0.022 });
      strokeText(b, '10', [0, s.bottom + s.height * 0.42, f], [1, 0, 0], [0, 1, 0], { h: 0.44, w: 0.24, gap: 0.08, stroke: 0.06 });
      strokeText(b, 'KMPH', [0, s.bottom + 0.16, f], [1, 0, 0], [0, 1, 0], { h: 0.1, stroke: 0.02 });
    }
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
  drawBreakers(b);
}

// ---------------------------------------------------------------- The walk from the Black Steps to the Main Gate
/**
 * From the user's walk video: a painted white plate with a black number on each shade tree along the park's edge (241 by the steps to 245
 * by the gate; the trees themselves are planted in foliage.ts), and the red-and-white boom barrier beside the Main Gate, its arm raised. All
 * in the props chunk: no draw call. The trees' trunk lean is +x at rot 0 (foliage.ts `createNearTreeGeometry`), so the plate follows it
 */
function buildWalkDetails(ctx: CampusContext): void {
  const b = ctx.chunks.props;
  for (const t of NUMBERED_TREES) {
    const y = 1.62;
    // the trunk's centre and radius at the plate's height (0.27 at the foot to 0.17 at 2.3, leaning 0.12 in x over that)
    const k = (y + 0.1) / 2.4;
    const [cx, cz, r] = [t.x + 0.12 * k, t.z + 0.05 * k, 0.27 - 0.1 * k];
    const [fx, fz] = [Math.sin(t.face), Math.cos(t.face)];
    const d = r + 0.012;
    b.push(cx + fx * d, 0, cz + fz * d, t.face);
    b.mat(SURF.PAINT, '#f4f2ea').box(0, y - 0.13, 0, 0.36, 0.26, 0.03);
    b.mat(SURF.PAINT, '#15171a');
    strokeText(b, String(t.n), [0, y, 0.017], [1, 0, 0], [0, 1, 0], { h: 0.15, w: 0.075, gap: 0.03, stroke: 0.024 });
    b.pop();
    // the plate stands proud of the trunk's own collider: a slim post round both, so nobody walks through it (and the camera ignores it)
    ctx.thin.cyl('prop', cx, cz, r + 0.2, 0.9, 2.1, 6);
  }

  // the boom barrier: a squat steel housing on a plinth, the arm in red and white bands, raised high (open), a counterweight behind
  const B = BOOM_BARRIER;
  b.push(B.x, 0, B.z, 0);
  b.mat(SURF.CONCRETE, '#b9b3a7').box(0, 0, 0, 0.6, 0.12, 0.5);
  b.mat(SURF.GLOSS, '#e9e5da').box(0, 0.12, 0, 0.36, 0.86, 0.32);
  b.mat(SURF.PAINT, '#c8202c').box(0, 0.6, 0, 0.37, 0.12, 0.33, { top: false, bottom: false });
  const pivot: P3c = [-0.22, 0.86, 0];
  const dir: P3c = [-Math.cos(B.raised), Math.sin(B.raised), 0];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const [a, e] = [(B.arm * i) / n, (B.arm * (i + 1)) / n];
    b.mat(SURF.PAINT, i % 2 ? '#f3efe6' : '#d32631').bar([pivot[0] + dir[0] * a, pivot[1] + dir[1] * a, 0], [pivot[0] + dir[0] * e, pivot[1] + dir[1] * e, 0], 0.07, 4);
  }
  b.mat(SURF.GLOSS, '#3a3f44').bar([pivot[0] - dir[0] * 0.55, pivot[1] - dir[1] * 0.55, 0], pivot, 0.12, 4);
  b.pop();
  ctx.thin.cyl('prop', B.x, B.z, 0.26, 0, 1.2, 6);
  ctx.pave(circle(B.x, B.z, 0.7, 6));
  ctx.shade.blob(B.x, B.z, 0.5, 0.35, 0.07, 6);
}
type P3c = [number, number, number];

// ---------------------------------------------------------------- The Rock Beach tourist bus (a tease)
/**
 * A white Pondy tourist coach with a teal skirt and a sea-blue and orange sweep down its sides, parked on the kerb across the west road from
 * the Black Steps, nose to the junction. Its black destination board reads ROCK BEACH over COMING SOON in amber, front and back. The card and
 * the vote are HTML (world/teases.ts BEACH_SPOT). Merged into the props chunk: no draw call. Nose towards local +x, its left (door) side -z
 */
function buildRockBeachBus(ctx: CampusContext): void {
  const b = ctx.chunks.props;
  const R = ROCK_BEACH_BUS;
  const L = R.length;
  const W = R.width - 0.15;
  const [hw, hl] = [W / 2, L / 2];
  b.push(R.x, 0.03, R.z, R.rotY);
  // body: teal skirt, white sides, a curved-looking roof in two steps, the sweep along both sides
  b.mat(SURF.GLOSS, '#17777c').box(0, 0.34, 0, L, 0.62, W, { bottom: true, top: false });
  b.mat(SURF.GLOSS, '#f1f1ec').box(0, 0.96, 0, L, 2.1, W, { bottom: false, top: false });
  b.mat(SURF.PAINT, '#e9e9e3').box(0, 3.06, 0, L - 0.2, 0.12, W - 0.12).box(0, 3.18, 0, L - 1.2, 0.14, W - 0.6);
  b.mat(SURF.GLOSS, '#2b84c6');
  for (const s of [-1, 1]) {
    const z = s * (hw + 0.012);
    const q = (x0: number, y0: number, x1: number, y1: number, rise: number) =>
      s > 0 ? b.quad([x0, y0, z], [x1, y0 + rise, z], [x1, y1 + rise, z], [x0, y1, z]) : b.quad([x1, y0 + rise, z], [x0, y0, z], [x0, y1, z], [x1, y1 + rise, z]);
    q(-hl, 0.98, hl - 0.6, 1.22, 0.32);
  }
  b.mat(SURF.GLOSS, '#f08a24');
  for (const s of [-1, 1]) {
    const z = s * (hw + 0.014);
    const q = (x0: number, y0: number, x1: number, y1: number, rise: number) =>
      s > 0 ? b.quad([x0, y0, z], [x1, y0 + rise, z], [x1, y1 + rise, z], [x0, y1, z]) : b.quad([x1, y0 + rise, z], [x0, y0, z], [x0, y1, z], [x1, y1 + rise, z]);
    q(-hl, 1.24, hl - 1.2, 1.34, 0.26);
  }
  // tinted side windows, the driver's windscreen and the door on the left (-z) side
  b.mat(SURF.GLOSS, '#1a2630');
  const panes = 6;
  for (let i = 0; i < panes; i++) {
    const [x0, x1] = [-hl + 0.4 + (i * (L - 2.0)) / panes + 0.05, -hl + 0.4 + ((i + 1) * (L - 2.0)) / panes - 0.05];
    b.quad([x0, 1.7, hw + 0.016], [x1, 1.7, hw + 0.016], [x1, 2.78, hw + 0.016], [x0, 2.78, hw + 0.016]);
    b.quad([x1, 1.7, -hw - 0.016], [x0, 1.7, -hw - 0.016], [x0, 2.78, -hw - 0.016], [x1, 2.78, -hw - 0.016]);
  }
  b.quad([hl - 0.35, 0.42, -hw - 0.018], [hl - 1.25, 0.42, -hw - 0.018], [hl - 1.25, 2.78, -hw - 0.018], [hl - 0.35, 2.78, -hw - 0.018]);
  b.quad([hl + 0.012, 1.35, hw - 0.12], [hl + 0.012, 1.35, -hw + 0.12], [hl + 0.012, 2.5, -hw + 0.12], [hl + 0.012, 2.5, hw - 0.12]);
  b.quad([-hl - 0.012, 1.7, -hw + 0.2], [-hl - 0.012, 1.7, hw - 0.2], [-hl - 0.012, 2.6, hw - 0.2], [-hl - 0.012, 2.6, -hw + 0.2]);
  // bumpers, head lamps and a grille
  b.mat(SURF.GLOSS, '#c9cdd1').box(hl + 0.06, 0.32, 0, 0.14, 0.26, W + 0.04).box(-hl - 0.06, 0.32, 0, 0.14, 0.26, W + 0.04);
  b.mat(SURF.LAMP, '#fff4d6');
  for (const s of [-1, 1]) {
    // facing +x, so left to right is +z to -z
    const [zHi, zLo] = s > 0 ? [hw - 0.18, hw - 0.58] : [-(hw - 0.58), -(hw - 0.18)];
    b.quad([hl + 0.02, 0.7, zHi], [hl + 0.02, 0.7, zLo], [hl + 0.02, 0.92, zLo], [hl + 0.02, 0.92, zHi]);
  }
  b.mat(SURF.PAINT, '#3a3f44').box(hl, 0.66, 0, 0.05, 0.44, 0.9);
  // the destination board, front and back: black, amber letters
  for (const end of [1, -1]) {
    const x = end * (hl + 0.02);
    b.mat(SURF.PAINT, '#121416').box(x - end * 0.03, 2.6, 0, 0.06, 0.52, W - 0.3);
    b.mat(SURF.LAMP, '#ffb31f');
    const right: [number, number, number] = [0, 0, -end];
    strokeText(b, 'ROCK BEACH', [x + end * 0.004, 2.98, 0], right, [0, 1, 0], { h: 0.2, stroke: 0.04 });
    strokeText(b, 'COMING SOON', [x + end * 0.004, 2.72, 0], right, [0, 1, 0], { h: 0.11, stroke: 0.024 });
  }
  // wheels
  b.mat(SURF.PAINT, '#1b1c1e');
  for (const s of [-1, 1]) for (const x of [-hl + 1.5, hl - 1.9]) {
    b.pushMatrix(new THREE.Matrix4().makeTranslation(x, 0.47, s * (hw - 0.12)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    b.cyl(0, -0.16, 0, 0.47, 0.47, 0.32, 8);
    b.pop();
  }
  b.pop();
  const c = Math.cos(R.rotY);
  const sn = Math.sin(R.rotY);
  const q = (u: number, v: number): [number, number] => [R.x + u * c + v * sn, R.z - u * sn + v * c];
  ctx.colliders.box('car', R.x, R.z, L, W, 0, 3.2, R.rotY);
  ctx.shade.skirt([q(-hl, -hw), q(-hl, hw), q(hl, hw), q(hl, -hw)], 1.1, 0.7, 0.06);
  ctx.pave([q(-hl - 0.5, -hw - 0.5), q(-hl - 0.5, hw + 0.5), q(hl + 0.5, hw + 0.5), q(hl + 0.5, -hw - 0.5)]);
}
