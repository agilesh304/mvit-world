import { SURF, polygonArea, type P2 } from '../geo';
import {
  APJ_TERRACE, AUDITORIUM_SPEC, AVENUE_ANNEX, AVENUE_SPEC, BACK_GATE, BUS_YARD, BUS_YARD_LOT, CLAY_COURT, COURTYARD_SPEC, GATE_APRON, GAZEBO_GARDEN, JUNCTION_PLAZA, LEFT_FRONT_SEGMENTS,
  PARKING_LOT, PARK_SPEC, POND_SPEC, ROAD_SPLINES, ROTUNDA_LAWN_LEFT, ROTUNDA_LAWN_RIGHT, RIGHT_FRONT_SEGMENTS, SPORTS_GROUND, SPORTS_GROUND_SPEC, WALKABLE_EXTENT,
  splinePoints, walkableEdges,
} from '../layout';
import { WEST_ROAD_END } from '../south/avenue';
import { BRICKS } from '../south/yard';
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
  // along A's walls: the inner one from the tower to the step, then the outer one
  LEFT_FRONT_SEGMENTS.inner.b, LEFT_FRONT_SEGMENTS.inner.a, LEFT_FRONT_SEGMENTS.outer.b,
  [-18.4, -0.9], [-16.4, 5.0], [-12.6, 9.6], [-7.3, 12.6], [12.0, 13.6], [12.4, 3.2], [9.3, -5.9], [10.4, -11.6], [15.3, -12.6],
  // along C's white section, and in under the tower's canopy
  RIGHT_FRONT_SEGMENTS.bays[0].a, RIGHT_FRONT_SEGMENTS.white.b, RIGHT_FRONT_SEGMENTS.white.a, [6.0, -18.6], [0, -17.4],
];

const GRASS = '#75834a';
const LAWN = '#72893f';
const EARTH = '#b3936a';
const KERB = '#c9c5bb';

export function buildTerrain(ctx: CampusContext): void {
  const b = ctx.chunks.ground;

  // Landscape: open fields to the horizon with the pond cut out
  b.mat(SURF.GRASS, GRASS).poly(circle(0, -45, 640, 36), 0, [POND_SPEC.shore]);
  // rank grass and creepers all round it, trodden mud along its edge (the balcony clips)
  b.mat(SURF.GRASS, '#5c7a36').poly(offsetPolygon(POND_SPEC.shore, 7), 0.004, [POND_SPEC.shore]);
  b.mat(SURF.EARTH, '#94805c').poly(offsetPolygon(POND_SPEC.shore, 1.5), 0.008, [POND_SPEC.shore]);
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
  // the bushy spit that all but cuts its near corner off
  for (const [x, z, rx, rz] of POND_SPEC.islets) b.mat(SURF.EARTH, '#7d7147').ellipsoid(x, -0.34, z, rx, 0.34, rz, 10, 4);
  ctx.colliders.path('water', [...shore, shore[0]], 0.5, -1, 2.2);
  ctx.pave(offsetPolygon(shore, 0.8));

  // Dusty shoulders first, then kerbs and carriageways, each road a hair above the previous one
  const roads = ROAD_SPLINES.map((r) => {
    const path = splinePoints(r.points, r.samples);
    // south of the junction the avenue has the way, where the satellite has it (south/avenue.ts): the west road is drawn as far as that, the park road up to it
    const drawn = r.id === 'west-road' ? path.filter((p) => p[1] < WEST_ROAD_END) : r.id === 'park-east-road' ? path.filter((p) => p[0] > -25) : path;
    return { ...r, path, drawn };
  });
  roads.forEach((r, i) => b.mat(SURF.EARTH, EARTH).ribbon(r.drawn, r.width + 3.6, 0.012 + i * 0.002));
  roads.forEach((r, i) => b.mat(SURF.CONCRETE, KERB).ribbon(r.drawn, r.width + 0.7, 0.03 + i * 0.002));
  b.mat(SURF.CONCRETE, '#b9b2a4').poly(JUNCTION_PLAZA, 0.046);
  roads.forEach((r, i) =>
    b.mat(r.surface === 'asphalt' ? SURF.ASPHALT : SURF.CONCRETE, r.surface === 'asphalt' ? '#6b6964' : '#b4ac9c').ribbon(r.drawn, r.width, 0.05 + i * 0.004)
  );
  roads.forEach((r) => ctx.pave(ribbonOutline(r.id === 'west-road' ? r.drawn : r.path, r.width + 0.8)));
  ctx.pave(JUNCTION_PLAZA);

  // Forecourt: grey pavers from the wings to the gate, with kerbed lawns by the rotunda
  b.mat(SURF.PAVER, '#b3aca0').poly(FORECOURT, 0.035);
  b.mat(SURF.CONCRETE, '#bdb6a8').poly(GATE_APRON, 0.052);
  b.mat(SURF.BRICK, '#b07258').poly([[-3.6, 10.6], [3.6, 10.6], [3.9, 15.6], [-5.4, 17.6]], 0.062);
  ctx.pave(FORECOURT, GATE_APRON, APJ_TERRACE);
  // Raised beds with grey stone edges at the foot of the two white walls (the film at 0:50), with slim dark cypresses against the wall
  // (in the courtyard's mesh, not the ground's: they stand up and throw shadows)
  const beds = ctx.chunks.courtyard;
  for (const lawn of [ROTUNDA_LAWN_LEFT, ROTUNDA_LAWN_RIGHT]) {
    beds.mat(SURF.STONE, '#8d9398').wallAlong(lawn, 0.24, 0, 0.42, true);
    b.mat(SURF.GRASS, LAWN).poly(lawn, 0.34);
    const [p, q] = lawn;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    beds.mat(SURF.LEAF, '#3d6b2e');
    for (let s = 0.7; s < l - 0.4; s += 1.05) {
      const [x, z] = [p[0] + ((q[0] - p[0]) * s) / l + nx * 0.42, p[1] + ((q[1] - p[1]) * s) / l + nz * 0.42];
      beds.lathe(x, z, [[0.1, 0.34], [0.24, 0.62], [0.19, 1.5], [0, 2.35 + 0.35 * Math.sin(s * 5)]], 5);
    }
    ctx.colliders.prism('low', lawn, 0, 0.9);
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

  // Auditorium forecourt of packed earth, the bus yard behind it, clay court
  const [ax, , az] = AUDITORIUM_SPEC.position;
  const verge: P2[] = [[ax - 23.5, az - 9], [ax + 23.6, az - 9], [ax + 23.6, az + 12.4], [ax - 23.5, az + 12.4]];
  b.mat(SURF.EARTH, '#c09a70').poly(verge, 0.02);
  ctx.pave(verge);
  b.mat(SURF.EARTH, '#c2a67c').poly(BUS_YARD_LOT, 0.022);
  b.mat(SURF.EARTH, '#c07b48').poly(CLAY_COURT, 0.034);
  ctx.pave(BUS_YARD_LOT, CLAY_COURT);
  b.mat(SURF.PAINT, '#e6dfcf');
  const line = (pts: P2[], w = 0.16, y = 0.04) => b.ribbon(pts, w, y);
  line([[12, -91.6], [33, -91.2], [32.4, -98.2], [13, -98.4], [12, -91.6]], 0.14);
  // Painted bays between the parked buses
  for (let i = 0; i <= BUS_YARD.count; i++) {
    const x = BUS_YARD.x0 + (i - 0.5) * BUS_YARD.pitch;
    line([[x, -147.2], [x, -137.6]], 0.14);
  }
  line([[BUS_YARD.x0 - 0.5 * BUS_YARD.pitch, -137.6], [BUS_YARD.x0 + (BUS_YARD.count - 0.5) * BUS_YARD.pitch, -137.6]], 0.14);

  ctx.later(() => buildSportsGround(ctx));

  // Tiled scooter strip on the lawn across the avenue
  const [kx, kz, kw, kd] = AVENUE_SPEC.strip;
  const strip: P2[] = [[kx - kw / 2, kz - kd / 2], [kx + kw / 2, kz - kd / 2], [kx + kw / 2, kz + kd / 2], [kx - kw / 2, kz + kd / 2]];
  b.mat(SURF.PAVER, '#c9a878').poly(strip, 0.034);
  ctx.pave(strip);
  // The brick path from the avenue to the Main Block's back gate
  ctx.later(() => {
    const path = splinePoints(BACK_GATE.path, 16);
    b.mat(SURF.PAVER, '#b98f74').ribbon(path, BACK_GATE.pathWidth, 0.042);
    b.mat(SURF.PAVER, '#b98f74').poly(BACK_GATE.apron, 0.046);
    ctx.pave(ribbonOutline(path, BACK_GATE.pathWidth), BACK_GATE.apron);
  });

  // Central park: lawns, sandy plaza, paths, flower beds
  b.mat(SURF.GRASS, LAWN).poly(PARK_SPEC.outline, 0.018);
  const [sx, , sz] = PARK_SPEC.statue;
  b.mat(SURF.CONCRETE, '#d6cdbb');
  for (const p of PARK_SPEC.paths) {
    const path = splinePoints(p.points, 10);
    if (!p.old) b.ribbon(path, p.width, 0.034); // replaced by PARK_WALKS (frontCampus.ts), kept as a no-tree zone
    ctx.pave(ribbonOutline(path, p.width));
  }
  // brick round the globe's island: the yard before the college goes on from it (globeYard.ts)
  b.mat(SURF.PAVER, BRICKS).ring(sx, sz, 0, PARK_SPEC.plazaRadius + 0.45, 0.044, 32);
  ctx.pave(circle(sx, sz, PARK_SPEC.plazaRadius + 0.4, 20));

  // Walkable ground and the invisible edge of the explorable area: the campus and the annex round the sports ground
  const { minX, maxX, minZ, maxZ } = WALKABLE_EXTENT;
  ctx.colliders.box('ground', (minX + maxX) / 2, (minZ + maxZ) / 2, maxX - minX + 20, maxZ - minZ + 20, -1, 0.04);
  for (const [x0, z0, x1, z1, ox, oz] of walkableEdges()) {
    // one unit thick, outside the edge, and one unit longer at each end so that corners close
    const [cx, cz] = [(x0 + x1) / 2 + ox * 0.5, (z0 + z1) / 2 + oz * 0.5];
    // down at the main road the camera may look over the edge (it has a stop of its own there: south.ts)
    (z0 === z1 && z0 === AVENUE_ANNEX.maxZ ? ctx.thin : ctx.colliders).box('bounds', cx, cz, ox ? 1 : x1 - x0 + 1, oz ? 1 : z1 - z0 + 1, -1, 12);
  }
}

/**
 * The Sports Ground: red-brown earth worn into the lawn, a ragged border of dry grass, tufts that survive along the edges, faint lines
 * swept by hand, the cricket strip a shade paler, and the footpath in from the east road
 */
function buildSportsGround(ctx: CampusContext): void {
  const b = ctx.chunks.ground;
  const S = SPORTS_GROUND_SPEC;
  // A fixed little sequence (foliage.ts has the shared generator, but importing it here would close a loop through gate.ts)
  let seed = 5150;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  // Dry, trodden grass round the earth, wider and rougher than the field
  const verge = offsetPolygon(SPORTS_GROUND, 2.2).map(([x, z]): P2 => [x + (rand() - 0.5) * 1.4, z + (rand() - 0.5) * 1.4]);
  b.mat(SURF.GRASS, '#8b8a50').poly(verge, 0.014);
  b.mat(SURF.EARTH, '#a06a4a').poly(SPORTS_GROUND, 0.022);
  /** A ragged blob: a circle whose every corner sits at its own distance */
  const patch = (cx: number, cz: number, r: number, seg: number): P2[] =>
    circle(cx, cz, r, seg, rand() * 6).map(([x, z]): P2 => {
      const k = 0.7 + rand() * 0.5;
      return [cx + (x - cx) * k, cz + (z - cz) * k];
    });
  // Worn earth where the play is, a shade darker: goal mouths and the middle
  const { x: px, z: pz, hw, hl, circle: cr, goal } = S.pitch;
  b.mat(SURF.EARTH, '#98644a');
  for (const k of [-1, 1]) b.poly(patch(px, pz + k * (hl - 2.4), 3.8, 14), 0.026);
  b.poly(patch(px, pz, cr + 1.8, 18), 0.025);
  // Grass that survives along the edges of the earth
  b.mat(SURF.GRASS, '#878a50');
  for (let i = 0; i < SPORTS_GROUND.length; i++) {
    const [ax, az] = SPORTS_GROUND[i];
    const [bx, bz] = SPORTS_GROUND[(i + 1) % SPORTS_GROUND.length];
    const t = 0.25 + rand() * 0.5;
    const [cx, cz] = [ax + (bx - ax) * t, az + (bz - az) * t];
    const [mx, mz] = [px - cx, pz - cz];
    const l = Math.hypot(mx, mz);
    const r = 1.0 + rand() * 1.6;
    b.poly(patch(cx + (mx / l) * r * 0.3, cz + (mz / l) * r * 0.3, r, 11), 0.028);
  }
  // Faint lines: touch lines, halfway line, centre circle, goal boxes
  b.mat(SURF.PAINT, '#dccdb5');
  const line = (pts: P2[], w = 0.14) => b.ribbon(pts, w, 0.032);
  const [x0, x1, z0, z1] = [px - hw, px + hw, pz - hl, pz + hl];
  line([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]);
  line([[x0, pz], [x1, pz]]);
  const ring = circle(px, pz, cr, 24);
  line([...ring, ring[0]]);
  for (const [z, k] of [[z0, 1], [z1, -1]] as const) line([[px - goal, z], [px - goal, z + k * 4.4], [px + goal, z + k * 4.4], [px + goal, z]]);
  // Cricket strip: rolled paler earth with white creases at both ends
  const c = S.cricket;
  b.mat(SURF.EARTH, '#c2946a').poly([[c.x - c.hw, c.z - c.hl], [c.x + c.hw, c.z - c.hl], [c.x + c.hw, c.z + c.hl], [c.x - c.hw, c.z + c.hl]], 0.03);
  b.mat(SURF.PAINT, '#ece4d4');
  for (const k of [-1, 1]) {
    const z = c.z + k * (c.hl - 1.1);
    b.ribbon([[c.x - c.hw - 0.6, z], [c.x + c.hw + 0.6, z]], 0.08, 0.036);
  }
  ctx.pave(verge);
  // Footpath in from the east road
  const path = splinePoints(S.path, 12);
  b.mat(SURF.CONCRETE, '#c9c0ae').ribbon(path, S.pathWidth, 0.034);
  ctx.pave(ribbonOutline(path, S.pathWidth + 0.4));
}
