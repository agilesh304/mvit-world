import { SURF, polygonArea, type P2 } from '../geo';
import {
  APJ_TERRACE, AUDITORIUM_SPEC, AVENUE_SPEC, CLAY_COURT, COURTYARD_SPEC, GATE_APRON, GAZEBO_GARDEN, JUNCTION_PLAZA, LEFT_FRONT, PARKING_LOT,
  PARK_SPEC, POND_SPEC, ROAD_SPLINES, ROTUNDA_LAWN_LEFT, ROTUNDA_LAWN_RIGHT, RIGHT_FRONT, SPORTS_GROUND, WORLD_BOUNDS, splinePoints,
} from '../layout';
import type { CampusContext } from './context';

export const circle = (cx: number, cz: number, r: number, seg = 24, a0 = 0, a1 = Math.PI * 2): P2[] =>
  Array.from({ length: seg }, (_, i): P2 => {
    const a = a0 + ((a1 - a0) * i) / (a1 - a0 >= Math.PI * 2 - 1e-6 ? seg : seg - 1);
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });

/** Closed outline of a ribbon, for site tests */
export function ribbonOutline(path: readonly P2[], width: number): P2[] {
  const side = (s: number): P2[] =>
    path.map(([x, z], i) => {
      const [px, pz] = path[Math.max(0, i - 1)];
      const [nx, nz] = path[Math.min(path.length - 1, i + 1)];
      const l = Math.hypot(nx - px, nz - pz) || 1;
      return [x - ((nz - pz) / l) * s, z + ((nx - px) / l) * s];
    });
  return [...side(width / 2), ...side(-width / 2).reverse()];
}

/** Grow (or shrink) a polygon along its vertex normals */
export function offsetPolygon(pts: readonly P2[], d: number): P2[] {
  const sign = polygonArea(pts) > 0 ? 1 : -1;
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const e0 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1;
    const e1 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
    const nx = -((p[1] - a[1]) / e0 + (b[1] - p[1]) / e1) * sign;
    const nz = ((p[0] - a[0]) / e0 + (b[0] - p[0]) / e1) * sign;
    const l = Math.hypot(nx, nz) || 1;
    const k = Math.min(1.6, 2 / Math.max(0.8, l)) / l;
    return [p[0] + nx * k * d, p[1] + nz * k * d];
  });
}

export const FORECOURT: P2[] = [
  [LEFT_FRONT.start[0] + 0.4, LEFT_FRONT.start[1] - 1.2],
  [-18.4, -1.0], [-16.4, 5.0], [-12.6, 9.6], [-7.3, 12.6], [12.0, 13.6], [12.4, 3.2], [9.3, -5.9], [10.4, -11.6], [15.3, -12.6],
  [14.6, -16.2], [RIGHT_FRONT.start[0], RIGHT_FRONT.start[1]], [0, -14],
];

const GRASS = '#75834a';
const LAWN = '#72893f';
const EARTH = '#b3936a';
const KERB = '#c9c5bb';

export function buildTerrain(ctx: CampusContext): void {
  const b = ctx.chunks.ground;

  // Landscape: open fields to the horizon with the pond cut out
  b.mat(SURF.GRASS, GRASS).poly(circle(0, -45, 640, 36), 0, [POND_SPEC.shore]);
  const bed = offsetPolygon(POND_SPEC.shore, -2.2);
  b.mat(SURF.EARTH, '#7c6d4b');
  const shore = POND_SPEC.shore;
  shore.forEach((p, i) => {
    const j = (i + 1) % shore.length;
    const [q, r, s] = [shore[j], bed[j], bed[i]];
    b.quad([s[0], -0.75, s[1]], [r[0], -0.75, r[1]], [q[0], 0.0, q[1]], [p[0], 0.0, p[1]]);
    b.quad([p[0], 0.0, p[1]], [q[0], 0.0, q[1]], [r[0], -0.75, r[1]], [s[0], -0.75, s[1]]);
  });
  b.mat(SURF.EARTH, '#8f8258').wallAlong(offsetPolygon(shore, 0.5), 1.0, 0, 0.05, true);
  ctx.colliders.path('water', [...shore, shore[0]], 0.5, -1, 2.2);
  ctx.pave(offsetPolygon(shore, 0.8));

  // Dusty shoulders first, then kerbs and carriageways, each road a hair above the previous one
  const roads = ROAD_SPLINES.map((r) => ({ ...r, path: splinePoints(r.points, r.samples) }));
  roads.forEach((r, i) => b.mat(SURF.EARTH, EARTH).ribbon(r.path, r.width + 3.6, 0.012 + i * 0.002));
  roads.forEach((r, i) => b.mat(SURF.CONCRETE, KERB).ribbon(r.path, r.width + 0.7, 0.03 + i * 0.002));
  b.mat(SURF.CONCRETE, '#b9b2a4').poly(JUNCTION_PLAZA, 0.046);
  roads.forEach((r, i) =>
    b.mat(r.surface === 'asphalt' ? SURF.ASPHALT : SURF.CONCRETE, r.surface === 'asphalt' ? '#6b6964' : '#b4ac9c').ribbon(r.path, r.width, 0.05 + i * 0.004)
  );
  roads.forEach((r) => ctx.pave(ribbonOutline(r.path, r.width + 0.8)));
  ctx.pave(JUNCTION_PLAZA);

  // Forecourt: grey pavers from the wings to the gate, with kerbed lawns by the rotunda
  b.mat(SURF.PAVER, '#b3aca0').poly(FORECOURT, 0.035);
  b.mat(SURF.CONCRETE, '#bdb6a8').poly(GATE_APRON, 0.052);
  b.mat(SURF.BRICK, '#b07258').poly([[-3.6, 10.6], [3.6, 10.6], [3.9, 15.6], [-5.4, 17.6]], 0.062);
  ctx.pave(FORECOURT, GATE_APRON, APJ_TERRACE);
  for (const lawn of [ROTUNDA_LAWN_LEFT, ROTUNDA_LAWN_RIGHT]) {
    b.mat(SURF.CONCRETE, '#dcd8cc').wallAlong(lawn, 0.24, 0, 0.2, true);
    b.mat(SURF.GRASS, LAWN).poly(lawn, 0.13);
  }
  // Two curved path bands sweep round the courtyard towards the left wing
  const D = Math.PI / 180;
  b.mat(SURF.GRASS, LAWN).ring(0, 0, 11.9, 13.2, 0.05, 14, 135 * D, 205 * D);
  b.mat(SURF.CONCRETE, '#8d8a86').ring(0, 0, 13.2, 14.3, 0.055, 14, 135 * D, 200 * D);
  b.mat(SURF.CONCRETE, '#d9d3c6').ring(0, 0, 14.3, 14.55, 0.07, 14, 135 * D, 200 * D);
  b.mat(SURF.GRASS, LAWN).ring(0, 0, 14.55, 16.2, 0.05, 12, 140 * D, 196 * D);

  // Courtyard disc
  const C = COURTYARD_SPEC;
  b.mat(SURF.CONCRETE, '#ddd7ca').ring(0, 0, C.brickRadius, C.outerRadius, 0.082, 48);
  b.mat(SURF.BRICK, '#c79a76').ring(0, 0, C.curbRadius, C.brickRadius, 0.078, 48);
  b.mat(SURF.CONCRETE, '#4a4c50').ring(0, 0, C.brickRadius - 0.55, C.outerRadius + 0.5, 0.092, 18, 222 * D, 318 * D);

  // Garden around the gazebo
  b.mat(SURF.GRASS, LAWN).poly(GAZEBO_GARDEN, 0.028);
  // Car park
  b.mat(SURF.CONCRETE, '#a8a196').poly(PARKING_LOT.outline, 0.036);
  b.mat(SURF.CONCRETE, '#a8a196').poly(PARKING_LOT.apron, 0.04);
  ctx.pave(PARKING_LOT.outline, PARKING_LOT.apron);

  // Auditorium forecourt of packed earth, sports ground, clay court
  const [ax, , az] = AUDITORIUM_SPEC.position;
  const verge: P2[] = [[ax - 23.5, az - 9], [ax + 23.6, az - 9], [ax + 23.6, az + 12.4], [ax - 23.5, az + 12.4]];
  b.mat(SURF.EARTH, '#c09a70').poly(verge, 0.02);
  ctx.pave(verge);
  b.mat(SURF.EARTH, '#c2a67c').poly(SPORTS_GROUND, 0.022);
  b.mat(SURF.EARTH, '#c07b48').poly(CLAY_COURT, 0.034);
  ctx.pave(SPORTS_GROUND, CLAY_COURT);
  // White running lane and goal areas on the ground
  b.mat(SURF.PAINT, '#e6dfcf');
  const line = (pts: P2[], w = 0.16) => b.ribbon(pts, w, 0.04);
  line([[6, -106], [42, -106]]);
  line([[42, -106], [42, -138]]);
  line([[42, -138], [6, -138]]);
  line([[6, -138], [6, -106]]);
  line([[6, -122], [42, -122]]);
  const ringLine = circle(24, -122, 4.4, 25);
  line([...ringLine, ringLine[0]]);
  line([[12, -91.6], [33, -91.2], [32.4, -98.2], [13, -98.4], [12, -91.6]], 0.14);

  // Tiled scooter strip on the lawn across the avenue
  const [kx, kz, kw, kd] = AVENUE_SPEC.strip;
  const strip: P2[] = [[kx - kw / 2, kz - kd / 2], [kx + kw / 2, kz - kd / 2], [kx + kw / 2, kz + kd / 2], [kx - kw / 2, kz + kd / 2]];
  b.mat(SURF.PAVER, '#c9a878').poly(strip, 0.034);
  ctx.pave(strip);

  // Central park: lawns, sandy plaza, paths, flower beds
  b.mat(SURF.GRASS, LAWN).poly(PARK_SPEC.outline, 0.018);
  const [sx, , sz] = PARK_SPEC.statue;
  b.mat(SURF.CONCRETE, '#d6cdbb');
  for (const p of PARK_SPEC.paths) {
    const path = splinePoints(p.points, 10);
    b.ribbon(path, p.width, 0.034);
    ctx.pave(ribbonOutline(path, p.width));
  }
  b.mat(SURF.CONCRETE, '#cfc8ba').ring(sx, sz, PARK_SPEC.plazaRadius, PARK_SPEC.plazaRadius + 0.45, 0.05, 32);
  b.mat(SURF.EARTH, '#cdb48c').ring(sx, sz, 0, PARK_SPEC.plazaRadius, 0.044, 32);
  ctx.pave(circle(sx, sz, PARK_SPEC.plazaRadius + 0.4, 20));

  // Walkable ground and the invisible edge of the explorable area
  const { minX, maxX, minZ, maxZ } = WORLD_BOUNDS;
  ctx.colliders.box('ground', (minX + maxX) / 2, (minZ + maxZ) / 2, maxX - minX + 20, maxZ - minZ + 20, -1, 0.04);
  for (const [cx, cz, w, d] of [
    [minX - 0.5, (minZ + maxZ) / 2, 1, maxZ - minZ], [maxX + 0.5, (minZ + maxZ) / 2, 1, maxZ - minZ],
    [(minX + maxX) / 2, minZ - 0.5, maxX - minX, 1], [(minX + maxX) / 2, maxZ + 0.5, maxX - minX, 1],
  ]) ctx.colliders.box('bounds', cx, cz, w, d, -1, 12);
}
