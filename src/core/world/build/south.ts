import { SURF, type GeoBuilder, type P2 } from '../geo';
import { AVENUE_ANNEX } from '../layout';
import {
  AVENUE_PATH, AVENUE_SLAB, AVENUE_WALLS, AVENUE_WIDTH, BARRICADES, GATE_BAY, GATE_HALF, GATE_PLANTERS, SECTION, atGate, avenueAt, avenueSide, besideAvenue,
} from '../south/avenue';
import { OSM_ROADS } from '../south/osmRoads';
import {
  CLUMPS, EAST_POND, FORMER_BLOCKS, POLES, ROAD_WALLS, ROUND_GARDEN, SHELL_LANES, SHOP_FRONTS, SOUTH_BLOCKS, VILLAGE, shopAt, streetAt, type House,
} from '../south/shell';
import type { CampusContext } from './context';
import { buildBlock } from './neighbours';
import { motorbike } from './props';
import { collegeFront } from './southCollege';
import { archGate } from './southGate';
import { hospitalFront } from './southHospital';
import { araucaria, pane } from './southKit';
import { THANKS_BOARD } from './southSigns';
import { offsetPolygon, ribbonOutline } from './terrain';

/**
 * South of the junction (docs/surroundings-spec, phase 1): the avenue down to the Arch Gate (southGate.ts), the hospital's front with its canopy on one
 * side (southHospital.ts), the college's front with its fountain on the other (southCollege.ts), the main road, RUSI and the village beyond. **No draw
 * call of its own.** What you walk past and the big blocks go into the `neighboursSouth` chunk, which is drawn as part of `chunk-props` and throws
 * shadows; the flat things and the far, simple country go into the ground's mesh, whose shader knows only `GROUND_SURFACES`. What is printed is one
 * sheet of the campus's signs' mesh (southSigns.ts). All of it is built `later`, so no tree of the campus moves
 */
export function buildSouth(ctx: CampusContext): void {
  for (const pts of FORMER_BLOCKS) {
    ctx.gone.paved.push(pts);
    ctx.gone.solids.push({ tag: 'building', pts, y0: 0, y1: 14 });
  }
  ctx.later(() => {
    for (const s of SOUTH_BLOCKS) buildBlock(ctx.chunks.neighboursSouth, ctx, s);
    avenueGround(ctx);
    avenueWalls(ctx);
    archGate(ctx);
    hospitalFront(ctx);
    collegeFront(ctx);
    mouth(ctx);
    roads(ctx);
    country(ctx.chunks.ground);
  });
}

const EARTH = '#b3936a';
const KERB = '#c9c5bb';
const TAR = '#6b6964';
/** the avenue is a road of pale concrete, cast in slabs (the drive-through) */
const SLAB = '#a19c92';
const WALL_GREY = '#bcbfbd';
const POST_GREY = '#8f9599';
const WHITE = '#efece2';
/** the terracotta pavers of the walk past the Black Steps carry on down the avenue */
const PAVING = '#b3654c';

// ---------------------------------------------------------------- The avenue
function avenueGround(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  // a hair under the west road's own layers (terrain.ts), whose last step it covers
  g.mat(SURF.EARTH, EARTH).ribbon(AVENUE_PATH, AVENUE_WIDTH + 3.6, 0.017);
  g.mat(SURF.CONCRETE, KERB).ribbon(AVENUE_PATH, AVENUE_WIDTH + 0.7, 0.035);
  // the concrete begins at the park road's mouth, over the tar of the west road's last stretch
  g.mat(SURF.CONCRETE, SLAB).ribbon(AVENUE_SLAB, AVENUE_WIDTH + 0.06, 0.064);
  g.mat(SURF.CONCRETE, '#77736b');
  for (let z = 74; z < 150; z += 7.4) {
    const i = AVENUE_SLAB.findIndex((p) => p[1] >= z);
    const [a, e] = [AVENUE_SLAB[i - 1], AVENUE_SLAB[i]];
    const [x, half] = [a[0] + ((e[0] - a[0]) * (z - a[1])) / (e[1] - a[1]), AVENUE_WIDTH / 2];
    const { heading } = avenueAt(z);
    g.ribbon([[x - Math.cos(heading) * half, z + Math.sin(heading) * half], [x + Math.cos(heading) * half, z - Math.sin(heading) * half]], 0.07, 0.068);
  }
  ctx.pave(ribbonOutline(AVENUE_PATH, AVENUE_WIDTH + 0.8));

  // brick footpaths on both sides, on a pale edging: the west one from the kerb by the bus, the east one from the park road
  const mid = (SECTION.path[0] + SECTION.path[1]) / 2;
  const wide = SECTION.path[1] - SECTION.path[0];
  for (const [side, z0] of [[-1, 59], [1, 66.9]] as const) {
    const path = avenueSide(side * mid, z0, 156, 6);
    g.mat(SURF.CONCRETE, KERB).ribbon(path, wide + 0.3, 0.038);
    g.mat(SURF.PAVER, PAVING).ribbon(path, wide, 0.047);
    ctx.pave(ribbonOutline(path, wide + 0.2));
  }

  // the hospital's yard behind the wall north of the canopy
  const court: P2[] = [...avenueSide(-SECTION.wall - 0.2, 69, 89, 10), [-46.6, 89], [-46.6, 69]];
  g.mat(SURF.PAVER, '#b7afa2').poly(court, 0.03);

  // the gate's own ground: the road widens to both its ways through, then the paved mouth between the planters
  const { west, east } = GATE_PLANTERS;
  const floor: P2[] = [atGate(-GATE_HALF + 0.3, -5), atGate(-GATE_HALF + 0.3, 1), ...west.slice(1), [-51.4, 184.6], [-20.8, 179.6], ...[...east].reverse().slice(0, -1), atGate(GATE_HALF - 0.3, 1), atGate(GATE_HALF - 0.3, -5)];
  g.mat(SURF.PAVER, '#b9ad98').poly(floor, 0.05);
  ctx.pave(floor);
  // the concrete widens to both ways through and stops at the gate: pavers from there out to the main road
  const slab = ([[-2.83, -14], [-4.4, -9], [-GATE_BAY, -5.4], [-GATE_BAY, 1.6]] as const);
  g.mat(SURF.CONCRETE, SLAB).poly([...slab.map(([x, z]) => atGate(x, z)), ...[...slab].reverse().map(([x, z]) => atGate(-x, z))], 0.066);
}

/** The compound walls: grey plinth, square posts, dark railings, with a collider too tall to hop over */
function avenueWalls(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const wall = (path: readonly P2[]) => {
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
    ctx.colliders.path('fence', path, 0.3, 0, 4);
    ctx.shade.skirt(path, 0.7, 0.35, 0.065, false);
  };
  AVENUE_WALLS.rails.forEach(wall); // the lawn's wall and the plaza's hedges: southHospital.ts, southCollege.ts
}

/** The mouth on the main road: a white planter with a clipped hedge down each side, and the yellow police barricades the drive-through passes */
function mouth(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  for (const path of [GATE_PLANTERS.west, GATE_PLANTERS.east]) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.6, 0, 0.72);
    b.mat(SURF.LEAF, '#4f7a33').wallAlong(path, 0.44, 0.72, 0.5);
    ctx.colliders.path('fence', path, 0.6, 0, 4);
    ctx.shade.skirt(path, 0.8, 0.35, 0.065, false);
  }
  // the pines and the blue THANK YOU board behind the west planter, a blue tin-roofed shed behind the east one (the drive-through)
  for (const [x, z, h] of [[-53.8, 167.6, 11.5], [-54.6, 173.4, 9.4]]) {
    araucaria(b, x, z, h);
    ctx.colliders.cyl('prop', x, z, 0.4, 0, 6, 6);
  }
  const T = THANKS_BOARD;
  b.push(T.x, 0, T.z, Math.PI - 0.35);
  b.mat(SURF.GLOSS, '#3f6bb8').box(0, T.y0, 0, T.w, T.h, 0.18, { bottom: true });
  b.mat(SURF.CONCRETE, '#b9b6ae').box(0, 0, 0, T.w + 0.3, T.y0, 0.6);
  b.pop();
  b.push(-19.6, 0, 168.4, 0.5);
  b.mat(SURF.PAINT, '#4c4640').box(0, 0, 0, 5.4, 2.1, 3.6, { top: false });
  b.mat(SURF.RIBBED, '#4e93bd').quad([-3.1, 2.1, 2.3], [3.1, 2.1, 2.3], [3.1, 2.9, -2.1], [-3.1, 2.9, -2.1]);
  b.pop();

  const { from, to, count } = BARRICADES;
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dz);
  const pitch = len / count;
  const rot = Math.atan2(-dz, dx);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    b.push(from[0] + dx * t, 0, from[1] + dz * t, rot + (i % 3 - 1) * 0.03);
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
  // nobody gets past, but the camera sees over them when you turn round: low for it, tall for you (CampusContext.thin). It stops short of the houses
  ctx.colliders.path('low', [from, to], 0.5, 0, 1.1);
  ctx.thin.path('fence', [from, to], 0.5, 0, 4);
  ctx.colliders.path('bounds', [-56, -44, -30, -16].map((x): P2 => [x, streetAt(x).z + 5.3]), 0.4, -1, 12);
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

  // the college's round garden, over the wall
  const R = ROUND_GARDEN;
  g.mat(SURF.GRASS, '#72893f').ring(R.x, R.z, 0, R.r, 0.02, 20);
  g.mat(SURF.PAVER, '#c9a878').ring(R.x, R.z, R.r - 2, R.r - 0.6, 0.034, 20).ring(R.x, R.z, 0, 1.8, 0.034, 10);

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
  for (const x of [-1.6, 0.6, 2.8]) g.bar([x, s.h - 0.1, f - 0.9], [x, s.h + 2.3, f - 0.9], 0.09, 4);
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

/** For verify: how far the footpaths and the road run clear of the avenue's walls and trees */
export const avenueRoute = (): P2[] => Array.from({ length: Math.floor((AVENUE_ANNEX.maxZ - 5 - 62) / 2) }, (_, i) => [avenueAt(62 + i * 2).x, 62 + i * 2] as const);
/** The west footpath, from the junction to the gate */
export const footpathRoute = (side: number): P2[] => Array.from({ length: 44 }, (_, i) => besideAvenue(68 + i * 2, side * ((SECTION.path[0] + SECTION.path[1]) / 2)));
