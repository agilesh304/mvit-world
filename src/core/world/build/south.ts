import { SURF, type GeoBuilder, type P2 } from '../geo';
import { FLOOR_H } from '../layout';
import {
  AVENUE_LAMPS, AVENUE_PATH, AVENUE_WALLS, AVENUE_WIDTH, BARRICADES, FLOORS, GATE_HALF, GATE_PLANTERS, KERBS, KERB_AT, KERB_H, PLAZA, ROAD_END, SECTION, atGate, avenueAt,
  avenueSide, avenueTrees, besideAvenue,
} from '../south/avenue';
import { OSM_ROADS } from '../south/osmRoads';
import {
  CLUMPS, EAST_POND, FORMER_BLOCKS, FORMER_ROAD, GATE_SHED, HOSPITAL_HIPS, HOSPITAL_TENTS, POLES, ROAD_WALLS, SHELL_LANES, SHOP_FRONTS, SOUTH_BLOCKS, VILLAGE, shopAt, streetAt, type House,
} from '../south/shell';
import type { CampusContext } from './context';
import { buildBlock } from './neighbours';
import { bus, car, motorbike } from './props';
import { globeYard } from './globeYard';
import { collegeFront } from './southCollege';
import { SLAB, forecourt } from './southForecourt';
import { archGate } from './southGate';
import { hospitalFront } from './southHospital';
import { araucaria, bush, convex, disc, pane } from './southKit';
import { MEDICAL_BOARD, THANKS_BOARD } from './southSigns';
import { offsetPolygon, ribbonOutline } from './terrain';

/**
 * South of the junction (docs/surroundings-spec, phase 1): the avenue down to the forecourt with its temple (southForecourt.ts) and the Arch Gate
 * (southGate.ts), the hospital's front with its canopy on one side (southHospital.ts), the college's front with its fountain on the other
 * (southCollege.ts) and its north side round the globe's yard with Nandhini Canteen (globeYard.ts), the main road, RUSI and the village beyond. **No draw
 * call of its own.** What you walk past and the big blocks go into the `neighboursSouth` chunk, which is drawn as part of `chunk-props` and throws
 * shadows; the flat things and the far, simple country go into the ground's mesh, whose shader knows only `GROUND_SURFACES`. What is printed is one
 * sheet of the campus's signs' mesh (southSigns.ts). All of it is built `later`, so no tree of the campus moves
 */
export function buildSouth(ctx: CampusContext): void {
  for (const pts of FORMER_BLOCKS) {
    ctx.gone.paved.push(pts);
    ctx.gone.solids.push({ tag: 'building', pts, y0: 0, y1: 14 });
  }
  ctx.gone.paved.push(ribbonOutline(FORMER_ROAD, 6.4));
  ctx.later(() => {
    for (const s of SOUTH_BLOCKS) buildBlock(ctx.chunks.neighboursSouth, ctx, s);
    hospitalRoofs(ctx.chunks.neighboursSouth);
    avenueGround(ctx);
    avenueWalls(ctx);
    avenueThings(ctx);
    forecourt(ctx);
    archGate(ctx);
    hospitalFront(ctx);
    collegeFront(ctx);
    globeYard(ctx);
    mouth(ctx);
    roads(ctx);
    country(ctx.chunks.ground);
  });
}

const EARTH = '#b3936a';
const KERB = '#c9c5bb';
const TAR = '#6b6964';
const WALL_GREY = '#bcbfbd';
const POST_GREY = '#8f9599';
const WHITE = '#efece2';
/** dark red-brown brick from the kerb to the wall (the avenue in the rain, and by night) */
const PAVING = '#8f5c4f';

// ---------------------------------------------------------------- The avenue
function avenueGround(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  // the junction's wide concrete with the yard before the hospital's north wing, and the pavers of the yard before its south wing
  g.mat(SURF.CONCRETE, SLAB).poly(FLOORS.junction, 0.0515).poly([[-29, 59.4], [-24.2, 60.8], [-24.2, 64.8], [-25, 66.4], [-29, 66.4]], 0.0505);
  g.mat(SURF.PAVER, '#b7afa2').poly(FLOORS.yard, 0.0515);
  ctx.pave(FLOORS.junction, FLOORS.yard);
  // the road between its kerbs (a hair over the west road's own layers, terrain.ts, whose last step it covers), then the forecourt has it
  g.mat(SURF.CONCRETE, KERB).ribbon(AVENUE_PATH, AVENUE_WIDTH + 1.1, 0.048);
  g.mat(SURF.CONCRETE, SLAB).ribbon(AVENUE_PATH, AVENUE_WIDTH + 0.06, 0.064);
  g.mat(SURF.CONCRETE, '#77736b');
  for (let z = 52; z < ROAD_END - 2; z += 7.4) g.ribbon([besideAvenue(z, -AVENUE_WIDTH / 2), besideAvenue(z, AVENUE_WIDTH / 2)], 0.07, 0.068);
  ctx.pave(ribbonOutline(AVENUE_PATH, AVENUE_WIDTH + 0.8));

  // brick from the kerb to the wall past the plaza, and to the hedge, the deck and the palms' lawn on the hospital's side
  for (const [side, far, z0, z1] of [[1, SECTION.wall - 0.1, 66, PLAZA.z0], [1, SECTION.wall - 0.1, PLAZA.z1, ROAD_END], [-1, SECTION.walk + 0.02, 65, ROAD_END]] as const) {
    const path = avenueSide((side * (SECTION.kerb + far)) / 2, z0, z1, 5);
    g.mat(SURF.CONCRETE, KERB).ribbon(avenueSide(side * 2.9, z0, z1, 4), 0.8, 0.0495); // the gutter
    g.mat(SURF.PAVER, PAVING).ribbon(path, far - SECTION.kerb, 0.058);
    ctx.pave(ribbonOutline(path, far - SECTION.kerb));
  }
  g.mat(SURF.CONCRETE, KERB).ribbon(avenueSide(2.9, PLAZA.z0, PLAZA.z1, 5), 0.8, 0.0495);

  // pavers from the gate out to the main road, between the white walls
  const { west, east } = GATE_PLANTERS;
  const floor: P2[] = [atGate(-GATE_HALF + 0.3, 0), ...west, ...[...east].reverse(), atGate(GATE_HALF - 0.3, 0)];
  g.mat(SURF.PAVER, '#a39a8a').poly(floor, 0.056);
  ctx.pave(floor);
  // the earth road's own surface comes up to it: the shoulder of the main road (roads)
}

/** The compound walls: grey plinth, square posts, dark railings, with a collider too tall to hop over */
function avenueWalls(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  for (const path of AVENUE_WALLS.rails) {
    ctx.colliders.path('fence', path, 0.3, 0, 4);
    b.mat(SURF.PLASTER, WALL_GREY).wallAlong(path, 0.3, 0, 0.62);
    ctx.rails.mat(0, '#363c40');
    ctx.railing(path, 0.62, 1.15);
    b.mat(SURF.PLASTER, POST_GREY);
    for (let i = 0; i < path.length - 1; i++) {
      const [a, e] = [path[i], path[i + 1]];
      const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / 3.8));
      const rot = Math.atan2(-(e[1] - a[1]), e[0] - a[0]);
      for (let k = 0; k < n; k++) {
        b.push(a[0] + ((e[0] - a[0]) * k) / n, 0, a[1] + ((e[1] - a[1]) * k) / n, rot);
        b.box(0, 0, 0, 0.34, 1.95, 0.34);
        b.pop();
      }
    }
    const last = path[path.length - 1];
    b.box(last[0], 0, last[1], 0.34, 1.95, 0.34);
    ctx.shade.skirt(path, 0.7, 0.35, 0.075, false);
  }
  for (const [a, e] of AVENUE_WALLS.cream) creamWall(ctx, a, e);
}

/**
 * The wall on each side of the gate, alike from the road and from inside (the user's photos of 2014 and May 2025): cream between pilasters, a terracotta
 * panel under a pierced star in every bay, a red ribbed coping
 */
function creamWall(ctx: CampusContext, a: P2, e: P2): void {
  const b = ctx.chunks.neighboursSouth;
  const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
  const [n, H, T] = [Math.round(len / 1.7), 2, 0.26];
  const bay = len / n;
  const CREAM = '#f0e7d3';
  b.push((a[0] + e[0]) / 2, 0, (a[1] + e[1]) / 2, Math.atan2(-(e[1] - a[1]), e[0] - a[0]));
  b.mat(SURF.PLASTER, CREAM).box(0, 0, 0, len, H, T, { top: false });
  for (const f of [0, Math.PI]) {
    b.push(0, 0, 0, f);
    b.mat(SURF.RIBBED, '#c23c33').quad([-len / 2, H - 0.04, T / 2 + 0.2], [len / 2, H - 0.04, T / 2 + 0.2], [len / 2, H + 0.26, 0], [-len / 2, H + 0.26, 0]);
    b.mat(SURF.PLASTER, '#e2d6bd').box(0, H - 0.2, T / 2 + 0.05, len, 0.09, 0.1, { back: false, bottom: true });
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + bay * (i + 0.5);
      b.mat(SURF.PLASTER, '#d99f82');
      pane(b, x, 0.08, bay * 0.52, 1, T / 2 + 0.012);
      b.mat(SURF.PAINT, '#4a443e');
      pane(b, x, 1.18, 0.54, 0.54, T / 2 + 0.012);
      b.mat(SURF.PLASTER, '#f7f1e2');
      for (let k = 0; k < 4; k++) {
        const [c, s] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
        const [r, h] = [k % 2 ? 0.34 : 0.27, 0.028];
        const at = (u: number, v: number): [number, number, number] => [x + c * u - s * v, 1.45 + s * u + c * v, T / 2 + 0.02 + k * 0.002];
        b.quad(at(-r, -h), at(r, -h), at(r, h), at(-r, h));
      }
      b.mat(SURF.PLASTER, CREAM).box(x - bay / 2, 0, T / 2 + 0.03, 0.3, H - 0.1, 0.06, { back: false, top: false });
    }
    b.pop();
  }
  b.pop();
  ctx.colliders.path('fence', [a, e], 0.3, 0, 4);
  ctx.shade.skirt([a, e], 0.7, 0.35, 0.075, false);
}

/** Along the footpaths: the raised kerbs, the trees' pits, notice boards on the lamp posts, the medical college's own board, buses in the hospital's yard */
function avenueThings(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  for (const { side, z0, z1, painted } of KERBS) {
    const line = (a: number, e: number, step: number) => avenueSide(side * KERB_AT, a, e, step);
    if (painted) {
      const n = Math.round((z1 - z0) / 0.96);
      for (let i = 0; i < n; i++) b.mat(SURF.PAINT, i % 2 ? '#26282b' : '#e2b42a').wallAlong(line(z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n, 2), 0.32, 0, KERB_H);
    } else b.mat(SURF.CONCRETE, '#c3bfb4').wallAlong(line(z0, z1, 4), 0.32, 0, KERB_H);
    ctx.colliders.path('low', line(z0, z1, 4), 0.3, 0, KERB_H);
  }
  // square pits in the brick, edged in concrete, with ground cover round the trunk. The one tree that stands in a bed of the plaza has its own
  avenueTrees(1).filter((t) => t.pit).forEach((t, i) => {
    b.push(t.x, 0, t.z, t.x < -20 ? avenueAt(t.z).heading : 0.2);
    b.mat(SURF.CONCRETE, '#bdb8ac').wallAlong([[-0.66, -0.66], [0.66, -0.66], [0.66, 0.66], [-0.66, 0.66]], 0.13, 0, 0.13, true);
    b.mat(SURF.EARTH, '#6f5a41').poly([[-0.62, -0.62], [0.62, -0.62], [0.62, 0.62], [-0.62, 0.62]], 0.075);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.8 + i; bush(b, Math.cos(a) * 0.4, 0.07, Math.sin(a) * 0.4, 0.27, 0.26 + (k % 2) * 0.08, k % 2 ? '#7fae3c' : '#5f9133'); }
    b.pop();
    ctx.shade.blob(t.x, t.z, 1.5, 0.5, 0.085, 8);
  });
  // green and white notices on the avenue's three posts
  for (const [x, z] of AVENUE_LAMPS.slice(0, 3)) {
    b.push(x, 0, z, avenueAt(z).heading);
    b.mat(SURF.PAINT, '#eef1ea').box(0, 2.25, 0, 0.66, 1, 0.12, { bottom: true });
    b.mat(SURF.PAINT, '#2f8a55').box(0, 3.02, 0, 0.6, 0.16, 0.14, { top: false, left: false, right: false });
    b.mat(SURF.PAINT, '#8fb37a').box(0, 2.62, 0, 0.36, 0.28, 0.14, { top: false, left: false, right: false });
    b.mat(SURF.PAINT, '#7d8a86').box(0, 2.38, 0, 0.5, 0.05, 0.14, { top: false, left: false, right: false });
    b.pop();
  }
  // MEDICAL COLLEGE BLOCK: orange over a pale list over orange, a pale lotus at its foot (the avenue in the rain)
  const M = MEDICAL_BOARD;
  b.push(M.x, 0, M.z, M.rot);
  b.mat(SURF.CONCRETE, '#8b8c8a').box(0, 0, 0, M.w + 0.2, 0.3, 0.5);
  b.mat(SURF.GLOSS, '#dc5430').box(0, 0.3, 0, M.w, 1.05, 0.2).box(0, 3.15, 0, M.w, 1.05, 0.2);
  b.mat(SURF.GLOSS, '#d9dcda').box(0, 1.35, 0, M.w, 1.8, 0.2, { top: false });
  for (const turn of [0, Math.PI]) {
    b.push(0, 0, 0, turn);
    b.mat(SURF.PAINT, '#6a7378');
    for (let i = 0; i < 7; i++) pane(b, -0.08 - ((i * 7) % 3) * 0.05, 1.53 + i * 0.22, 0.72 - ((i * 7) % 3) * 0.1, 0.06, 0.106);
    b.mat(SURF.PAINT, '#f0a58c');
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) disc(b, Math.sin(a) * 0.2, 0.72 + Math.cos(a) * 0.2, 0, 0.1, 0.106, 6);
    b.pop();
  }
  b.pop();
  ctx.colliders.box('prop', M.x, M.z, M.w + 0.2, 0.5, 0, 4.2, M.rot);
  // in the hospital's north yard: a college bus along the wing, a white car behind it
  for (const [z, long, draw] of [[72.6, 7.8, () => bus(b, false)], [80.4, 3.4, () => car(b, '#eceef0')]] as const) {
    const x = -38.6;
    b.push(x, 0.05, z, long > 4 ? Math.PI / 2 : 0);
    draw();
    b.pop();
    ctx.colliders.box('car', x, z, long > 4 ? 2.1 : 1.5, long, 0, long > 4 ? 2.6 : 1.4);
    ctx.shade.blob(x, z, long > 4 ? 3.6 : 1.8, 0.5, 0.07, 10);
  }
}

/** The mouth on the main road: a low white wall with a hedge down each side, the island with the pines and the blue board between its two ways, the police barricades */
function mouth(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  for (const path of [GATE_PLANTERS.west, GATE_PLANTERS.east]) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.5, 0, 0.78);
    b.mat(SURF.LEAF, '#4f7a33').wallAlong(path, 0.36, 0.78, 0.4);
    ctx.colliders.path('fence', path, 0.5, 0, 4);
    ctx.shade.skirt(path, 0.8, 0.35, 0.065, false);
  }
  const { island } = GATE_PLANTERS;
  b.mat(SURF.PLASTER, WHITE).wallAlong(island, 0.4, 0, 0.72, true);
  b.mat(SURF.GRASS, '#5f7f38').poly(island, 0.62);
  ctx.colliders.prism('fence', convex(island), 0, 4);
  ctx.shade.skirt(island, 0.8, 0.35, 0.065);
  for (const [x, z, h] of [[-42.1, 177.6, 11.5], [-42, 182.5, 9.4]]) araucaria(b, x, z, h, 0.6);
  for (const [x, z, c] of [[-41.2, 175.6, '#6f9a3a'], [-41, 178.6, '#c9b83a'], [-42.9, 180.2, '#5c8236'], [-40.9, 183.2, '#8a4a35'], [-42.6, 184, '#6f9a3a']] as const) bush(b, x, 0.62, z, 0.46, 0.66, c);
  const T = THANKS_BOARD;
  b.push(T.x, 0, T.z, T.rot);
  b.mat(SURF.GLOSS, '#3f6bb8').box(0, T.y0, 0, T.w, T.h, 0.18, { bottom: true });
  b.mat(SURF.CONCRETE, '#b9b6ae').box(0, 0.6, 0, T.w + 0.3, T.y0 - 0.6, 0.6);
  // its other side, to whoever comes: the group's red emblem on white, lines of small print, the crests of its colleges one under the other
  b.push(0, 0, 0, Math.PI);
  const head = T.y0 + T.h - 0.66;
  for (const [c, r0, r1, z] of [['#f3efe6', 0, 0.5, 0.094], ['#c2412f', 0.12, 0.33, 0.097], ['#f3efe6', 0.4, 0.43, 0.097]] as const) { b.mat(SURF.PAINT, c); disc(b, 0, head, r0, r1, z, 14); }
  b.mat(SURF.PAINT, '#f3efe6');
  for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; b.quad(...([[-0.02, 0.1], [0.02, 0.1], [0.02, 0.34], [-0.02, 0.34]] as const).map(([u, v]): [number, number, number] => [u * Math.cos(t) - v * Math.sin(t), head + u * Math.sin(t) + v * Math.cos(t), 0.1]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]); }
  b.mat(SURF.PAINT, '#c9d8ee');
  for (let i = 0; i < 4; i++) pane(b, 0, head - 0.72 - i * 0.13, 1.06 - (i % 2) * 0.2, 0.055, 0.094);
  (['#c2412f', '#2b2e33', '#2f8a78', '#c2412f', '#d9a32c'] as const).forEach((c, i) => {
    const y = head - 1.5 - i * 0.5;
    b.mat(SURF.PAINT, '#f3efe6');
    disc(b, -0.43, y, 0, 0.17, 0.094, 10);
    b.mat(SURF.PAINT, c);
    disc(b, -0.43, y, 0.05, 0.12, 0.098, 8);
    b.mat(SURF.PAINT, '#c9d8ee');
    for (let k = 0; k < 3; k++) pane(b, 0.18 - (k % 2) * 0.05, y + 0.08 - k * 0.1, 0.78 - (k % 2) * 0.1, 0.045, 0.094);
  });
  b.pop();
  b.pop();
  // against the cream wall on the college's side: the bank's blue cash machine, motorbikes one beside the other
  ctx.chunks.ground.mat(SURF.CONCRETE, '#b3a894').poly([[-32.2, 169.2], [-23.6, 166.9], [-22.8, 171.6], [-33, 173.6]], 0.036);
  b.push(-26.4, 0, 169, 0.26);
  b.mat(SURF.PLASTER, '#dfe3e6').box(0, 0, -0.1, 3.3, 2.9, 2.2, { front: false });
  b.mat(SURF.GLOSS, '#1f3f94').box(0, 2.05, 0.15, 3.5, 1, 2.1, { back: false, bottom: true }).box(-1.55, 0, 1, 0.3, 2.05, 0.3, { top: false }).box(1.55, 0, 1, 0.3, 2.05, 0.3, { top: false });
  b.mat(SURF.PAINT, '#e8c64a').box(0, 2.05, 0.18, 3.52, 0.2, 2.1, { back: false, top: false });
  b.mat(SURF.CURTAIN, '#5d7480', 71);
  pane(b, 0, 0.05, 2.8, 2, 0.95);
  b.mat(SURF.PAINT, '#f0b42e');
  disc(b, -0.9, 2.65, 0.08, 0.2, 1.22, 8);
  b.mat(SURF.PAINT, '#f4f2ea');
  for (const [y, w] of [[2.66, 1.3], [2.46, 1.0]] as const) pane(b, 0.45, y, w, 0.11, 1.215);
  b.pop();
  ctx.colliders.box('prop', -26.4, 169, 3.6, 2.6, 0, 3.05, 0.26);
  (['#8e1b1b', '#1d1f22', '#2d5fa8', '#3b3f44'] as const).forEach((c, i) => { b.push(-31.4 + i * 0.78, 0.05, 170.05 - i * 0.2, 0.26 + (i % 2) * 0.12); motorbike(b, c); b.pop(); });
  ctx.colliders.box('prop', -30.2, 169.75, 3.2, 1.9, 0, 1, 0.26);
  // the shed with the blue tin roof, on the road itself
  const S = GATE_SHED;
  b.push(S.x, 0, S.z, S.rot);
  b.mat(SURF.PAINT, '#4c4640').box(0, 0, 0, S.w - 0.8, 2.1, S.d - 0.6, { top: false });
  b.mat(SURF.RIBBED, '#4e93bd').quad([-S.w / 2, 2.1, S.d / 2 + 0.3], [S.w / 2, 2.1, S.d / 2 + 0.3], [S.w / 2, 2.9, -S.d / 2 - 0.2], [-S.w / 2, 2.9, -S.d / 2 - 0.2]);
  b.pop();

  const { from, to, gaps, each } = BARRICADES;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const rot = Math.atan2(-dz, dx);
  for (const [t0, t1] of gaps) for (let i = 0; i < each; i++) {
    const pitch = (Math.hypot(dx, dz) * (t1 - t0)) / each;
    const open = t0 === gaps[1][0];
    const t = open ? (i ? t1 - 0.005 : t0 + 0.005) : t0 + ((t1 - t0) * (i + 0.5)) / each;
    // the way out stands open: its two are swung round to the sides
    const [bx, bz, turn] = [from[0] + dx * t + (open ? 0.1 : 0), from[1] + dz * t + (open ? 0.75 : 0), rot + (open ? Math.PI / 2 + (i ? 0.1 : -0.06) : i ? 0.03 : -0.02)];
    if (open) ctx.colliders.box('low', bx, bz, pitch - 0.1, 0.4, 0, 1.1, turn);
    b.push(bx, 0, bz, turn);
    b.mat(SURF.PAINT, '#efbf1f').box(0, 0.42, 0, pitch - 0.16, 0.62, 0.06, { bottom: true });
    b.mat(SURF.PAINT, '#22262a').box(0, 0.66, 0, pitch - 0.5, 0.14, 0.08, { left: false, right: false, top: false });
    b.mat(SURF.GLOSS, '#d9d9d2');
    for (const s of [-1, 1]) b.box(s * (pitch / 2 - 0.2), 0, 0, 0.07, 1.12, 0.5, { top: false });
    b.pop();
  }
  // two scooters and a motorbike stand at RUSI's
  const rusi = SHOP_FRONTS.find((q) => q.id === 'rusi')!;
  const at = shopAt(rusi);
  b.push(at.x, 0, at.z, at.rot);
  [[-3.6, '#e0a21c'], [2.5, '#8e1b1b'], [4.4, '#1d1f22']].forEach(([x, c]) => { b.push(x as number, 0.05, rusi.d / 2 + 1.7, 2.2); motorbike(b, c as string); b.pop(); });
  b.pop();
  // nobody on foot gets past, but the camera sees over them when you turn round: low for it, tall for you (CampusContext.thin). It stops short of the houses.
  // Through the open one wheels do
  const cut = gaps[1][0] + 0.012;
  const mid: P2 = [from[0] + dx * cut, from[1] + dz * cut];
  ctx.colliders.path('low', [from, mid], 0.5, 0, 1.1);
  ctx.thin.path('fence', [from, mid], 0.5, 0, 4);
  ctx.thin.path('feet', [mid, to], 0.5, 0, 4);
  ctx.colliders.path('bounds', [-56, -44, -30, -16].map((x): P2 => [x, streetAt(x).z + 5.3]), 0.4, -1, 12);
}

/** Over the hospital's roofs (the satellite): two pale round tents, a white vault between them, violet hips over the ends of its wings */
function hospitalRoofs(b: GeoBuilder): void {
  const H = 5 * FLOOR_H;
  for (const [x, z, r] of HOSPITAL_TENTS) b.mat(SURF.PLASTER, '#d3d3cf').cyl(x, H, z, r, r, 1.2, 9, { top: false }).lathe(x, z, [[r + 0.5, H + 1.2], [r * 0.5, H + 2.1], [0, H + 3]], 9);
  b.mat(SURF.RIBBED, '#dcdedb').quad([-84, H + 0.9, 88], [-84, H + 0.9, 106.4], [-76.6, H + 2.4, 106.4], [-76.6, H + 2.4, 88]).quad([-76.6, H + 2.4, 88], [-76.6, H + 2.4, 106.4], [-69.4, H + 0.9, 106.4], [-69.4, H + 0.9, 88]);
  for (const [x, z, w, d] of HOSPITAL_HIPS) {
    const y = (w > d ? 4 : 5) * FLOOR_H;
    b.mat(SURF.PLASTER, '#ece6da').box(x, y, z, w - 1.2, 1.5, d - 1.2, { top: false });
    b.mat(SURF.PLASTER, '#b6b9e0').hipRoof(x, y + 1.5, z, w, d, 1.1);
  }
}

// ---------------------------------------------------------------- Roads
/** The public roads (OpenStreetMap) and the odd lanes set by hand: a dusty shoulder and a carriageway each, lanes under roads under the main road */
function roads(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  // the village's trodden earth, from the main road back
  const row = [-184, -154, -120, -80, -43, 0, 46, 95, 140, 168];
  g.mat(SURF.EARTH, '#a3916c').poly([...row.map((x): P2 => [x, streetAt(x).z]), ...[...row].reverse().map((x): P2 => [x + 8, streetAt(x).z + 62])], 0.008);
  for (const r of OSM_ROADS) {
    g.mat(SURF.EARTH, EARTH).ribbon(r.path, r.width + (r.rank === 2 ? 4 : 1.8), 0.012 + r.rank * 0.004);
    if (r.path.some(([, z]) => z < 150)) ctx.pave(ribbonOutline(r.path, r.width + 0.6));
  }
  for (const l of SHELL_LANES) {
    g.mat(l.surface === 'lane' ? SURF.ASPHALT : SURF.CONCRETE, l.surface === 'lane' ? '#7a766e' : '#bdb5a5').ribbon(l.path, l.width, 0.026);
    ctx.pave(ribbonOutline(l.path, l.width + 0.4));
  }
  for (const r of OSM_ROADS) g.mat(SURF.ASPHALT, r.rank === 0 ? '#7a766e' : TAR).ribbon(r.path, r.width, 0.03 + r.rank * 0.007);
}

// ---------------------------------------------------------------- The country round it, in the ground's mesh
function country(g: GeoBuilder): void {
  // the pond east of the hostels: still green water inside an earth bank
  g.mat(SURF.EARTH, '#9c8a63').poly(offsetPolygon(EAST_POND, 2.6), 0.012);
  g.mat(SURF.GLOSS, '#44705f').poly(EAST_POND, 0.034);

  for (const path of ROAD_WALLS) g.mat(SURF.PLASTER, '#e6dbbf').wallAlong(path, 0.3, 0, 1.9);
  for (const h of VILLAGE) villageHouse(g, h);
  parlour(g);
  for (const s of SHOP_FRONTS.filter((q) => q.id !== 'rusi')) {
    const at = shopAt(s);
    g.push(at.x, 0, at.z, at.rot);
    const f = s.d / 2;
    g.mat(SURF.CONCRETE, '#b9b2a4').poly([[-s.w / 2 - 0.8, f], [s.w / 2 + 0.8, f], [s.w / 2 + 0.8, f + 3], [-s.w / 2 - 0.8, f + 3]], 0.05);
    g.mat(SURF.PLASTER, s.wall).box(0, 0, 0, s.w, s.h, s.d);
    g.mat(SURF.PAINT, '#2a3036').quad([-s.w / 2 + 0.6, 0.1, f + 0.03], [s.w / 2 - 0.6, 0.1, f + 0.03], [s.w / 2 - 0.6, 2.5, f + 0.03], [-s.w / 2 + 0.6, 2.5, f + 0.03]);
    g.mat(SURF.PAINT, s.awning).quad([-s.w / 2, 2.55, f + 1.9], [s.w / 2, 2.55, f + 1.9], [s.w / 2, 3.05, f], [-s.w / 2, 3.05, f]);
    g.quad([s.w / 2, 2.53, f + 1.9], [-s.w / 2, 2.53, f + 1.9], [-s.w / 2, 3.03, f], [s.w / 2, 3.03, f]);
    g.mat(SURF.PAINT, s.board).box(0, 3.12, f + 0.1, s.w - 0.4, 0.95, 0.2, { back: false });
    g.pop();
  }
  for (const x of POLES) {
    const { z, rot } = streetAt(x);
    g.push(x + Math.sin(rot) * 5, 0, z + Math.cos(rot) * 5, rot);
    g.mat(SURF.CONCRETE, '#a9a59b').bar([0, 0, 0], [0, 8.4, 0], 0.26, 3);
    g.mat(SURF.PAINT, '#4a4f52').bar([0, 7.7, -0.9], [0, 7.7, 0.9], 0.1, 3);
    g.pop();
  }
  const GREENS = ['#4a6d33', '#3f6230', '#57793a'];
  CLUMPS.forEach(([x, z, s], i) => {
    g.mat(SURF.PAINT, '#6d5a45').bar([x, 0, z], [x, 1.6 * s, z], 0.36, 3);
    const k = 1 + 0.12 * Math.sin(i * 1.9);
    g.mat(SURF.LEAF, GREENS[i % 3]).lathe(x, z, [[0.7 * s, 1.1 * s], [2.1 * s * k, 2.0 * s], [1.9 * s, 3.3 * s * k], [0, 4.5 * s]], 6, 1, 0.9);
  });
}

/**
 * RUSI's ice-cream parlour across the main road from the gate: a long open front, dark inside, under a deep grey-green fascia, its board on the roof
 * (southSigns.ts prints it), freezers and banners along the front; beside it the long cream wall with its plants
 */
function parlour(g: GeoBuilder): void {
  const s = SHOP_FRONTS.find((q) => q.id === 'rusi')!;
  const at = shopAt(s);
  const [w, f] = [s.w, s.d / 2];
  g.push(at.x, 0, at.z, at.rot);
  g.mat(SURF.CONCRETE, '#aca597').poly([[-w / 2 - 0.6, f - 1], [w / 2 + 0.6, f - 1], [w / 2 + 0.6, f + 2.6], [-w / 2 - 0.6, f + 2.6]], 0.05);
  g.mat(SURF.PLASTER, s.wall).box(0, 0, -0.6, w, s.h, s.d - 1.2, { front: false });
  // inside: a warm back wall with shelves of tins, under tube lights
  g.mat(SURF.PAINT, '#8d7a66');
  pane(g, 0, 0.05, w, 2.7, f - 1.2);
  ([['#d8b36a', -4.3, 1.25, 2], ['#b9606a', -4.3, 1.75, 2], ['#e6ddc8', 0.3, 1.2, 1.5], ['#6fa7bd', 0.3, 1.7, 1.5], ['#d8b36a', 5, 1.3, 1.6], ['#7f9a5a', 5, 1.8, 1.6]] as const).forEach(([c, x, y, bw]) => { g.mat(SURF.PAINT, c); pane(g, x, y, bw, 0.32, f - 1.17); });
  g.mat(SURF.PAINT, '#fff3d6');
  for (const x of [-3.2, 0.9, 4]) pane(g, x, 2.36, 1.4, 0.09, f - 1.16);
  g.mat(SURF.PAINT, '#4a5a63');
  for (let i = 0; i <= 5; i++) g.box(-w / 2 + 0.1 + ((w - 0.2) * i) / 5, 0, f - 0.2, 0.2, 2.7, 0.2, { top: false });
  g.mat(SURF.PAINT, s.awning).box(0, 2.7, f - 0.1, w + 0.8, 0.86, 1.6, { back: false, bottom: true });
  g.mat(SURF.PAINT, '#7e9393');
  for (let i = 1; i < 9; i++) g.box(-w / 2 - 0.4 + ((w + 0.8) * i) / 9, 2.7, f + 0.71, 0.05, 0.86, 0.03, { back: false, top: false, bottom: false });
  // banners under the fascia, freezers and a counter behind them
  ([['#c8324a', -4.4, 2.2], ['#f0c51c', 0.7, 1.2], ['#c8324a', 4.6, 2], ['#3aa0c8', -1.6, 0.9]] as const).forEach(([c, x, bw]) => { g.mat(SURF.PAINT, c); pane(g, x, 2.22, bw, 0.44, f - 0.06); });
  ([['#e9eef0', -3.2], ['#3b8fc0', -1.2], ['#e9eef0', 1.7], ['#c8324a', 3.6]] as const).forEach(([c, x]) => g.mat(SURF.PAINT, c).box(x, 0.05, f - 0.75, 1.3, 0.95, 0.6, { back: false }));
  // the board's back and posts on the roof
  g.mat(SURF.PAINT, '#2a7fa8').box(0.6, s.h + 0.66, f - 0.8, 5, 1.38, 0.2);
  g.mat(SURF.PAINT, '#5a6266');
  for (const x of [-2.2, 0.6, 3.4]) g.bar([x, s.h - 0.1, f - 0.9], [x, s.h + 2.5, f - 0.9], 0.09, 4);
  g.bar([-2.7, s.h + 2.3, f - 0.88], [3.9, s.h + 2.3, f - 0.88], 0.07, 4);
  g.pop();
  const wall = [-40.4, -36, -30, -23.4].map((x): P2 => [x, streetAt(x).z + 5.9]);
  g.mat(SURF.PLASTER, '#e9dfc4').wallAlong(wall, 0.3, 0, 2.5);
  for (let i = 0; i < 6; i++) {
    const x = -39 + i * 3;
    const z = streetAt(x).z + 5.1;
    g.mat(SURF.LEAF, i % 2 ? '#4f7a33' : '#6a8f3c').lathe(x, z, [[0.1, 0.05], [0.62, 0.7], [0.4, 1.3 + (i % 3) * 0.35], [0, 1.7 + (i % 3) * 0.4]], 5);
  }
}

/** One low house: walls, a flat slab or a tiled hip over them, a door and windows as plain dark panes, a rolled shutter and an awning on a shop */
function villageHouse(g: GeoBuilder, h: House): void {
  const H = h.floors * 3 + 0.3;
  const f = h.d / 2 + 0.03;
  const pane = (x: number, y: number, w: number, t: number, colour: string) => g.mat(SURF.PAINT, colour).quad([x - w / 2, y, f], [x + w / 2, y, f], [x + w / 2, y + t, f], [x - w / 2, y + t, f]);
  g.push(h.x, 0, h.z, h.rot);
  g.mat(SURF.PLASTER, h.wall).box(0, 0, 0, h.w, H, h.d, { top: false });
  if (h.kind === 'tiled') g.mat(SURF.CONCRETE, '#a9573f').hipRoof(0, H - 0.1, 0, h.w + 1.3, h.d + 1.3, 2);
  else {
    g.mat(SURF.CONCRETE, '#c6bfb1').box(0, H, 0, h.w + 0.5, 0.26, h.d + 0.5);
    if (h.floors > 1) g.mat(SURF.PAINT, '#23272a').cyl(h.w * 0.28, H + 0.26, -h.d * 0.2, 0.7, 0.66, 1.3, 6);
  }
  if (h.kind === 'shop') {
    pane(0, 0.1, h.w - 1.4, 2.3, '#7f8b92');
    g.mat(SURF.PAINT, h.trim).quad([-h.w / 2 + 0.3, 2.45, f + 1.5], [h.w / 2 - 0.3, 2.45, f + 1.5], [h.w / 2 - 0.3, 2.85, f], [-h.w / 2 + 0.3, 2.85, f]);
  } else {
    pane(-h.w * 0.1, 0.15, 1.2, 2.1, h.trim);
    for (const x of [-0.34, 0.27]) pane(h.w * x, 1.1, 1.3, 1.15, '#2b3238');
  }
  for (let k = 1; k < h.floors; k++) for (const x of [-0.28, 0.24]) pane(h.w * x, k * 3 + 1, 1.5, 1.25, '#2b3238');
  g.pop();
}

/** For verify: the ways one walks here, from one point to the next. The road down its middle to the planter before the gate */
export const avenueRoute = (): P2[] => Array.from({ length: 56 }, (_, i) => [avenueAt(50 + i * 2).x, 50 + i * 2] as const);
/** The brick footpath past the plaza, the hospital's two yards, round the forecourt, the temple's brick paving, and both ways out of the gate */
export const WALKS: Readonly<Record<'footpath' | 'north yard' | 'south yard' | 'forecourt' | 'temple' | 'way out north' | 'way out south', readonly P2[]>> = {
  footpath: avenueSide((SECTION.path[0] + SECTION.path[1]) / 2, 102, 131, 4),
  'north yard': [[-35.4, 57], [-36.6, 66], [-36.4, 72], [-35.6, 83.2]],
  'south yard': [[-37.6, 118], [-37.8, 131], [-38.4, 136]],
  forecourt: [[-26, 137], [-26, 144.4], [-34.6, 148.6], [-41.4, 141], [-43, 150.6], [-49.6, 158], [-49.6, 164], [-43.6, 163.6]],
  temple: [[-36.2, 162.6], [-31, 163.4], [-24.4, 163.4]],
  'way out north': [[-37.4, 166], [-37.4, 176], [-38, 182.2]],
  'way out south': [[-43.8, 166], [-43.8, 172], [-45.6, 176], [-45.6, 183]],
};
