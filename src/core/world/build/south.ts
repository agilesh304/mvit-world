import { SURF, type GeoBuilder, type P2 } from '../geo';
import { AVENUE_ANNEX } from '../layout';
import {
  ARCH_GATE, AVENUE_PATH, AVENUE_WALLS, AVENUE_WIDTH, BARRICADES, GATE_HALF, GATE_PLANTERS, PARK_ROAD_WALL, SECTION, atGate, avenueAt, avenueSide, besideAvenue,
} from '../south/avenue';
import { OSM_ROADS } from '../south/osmRoads';
import {
  CLUMPS, EAST_POND, FORMER_BLOCKS, FOUNTAIN, POLES, ROAD_WALLS, ROUND_GARDEN, SHELL_LANES, SHOP_FRONTS, SOUTH_BLOCKS, VILLAGE, shopAt, streetAt, type House,
} from '../south/shell';
import type { CampusContext } from './context';
import { buildBlock } from './neighbours';
import { offsetPolygon, ribbonOutline } from './terrain';

/**
 * South of the junction (docs/surroundings-spec, phase 1): the avenue down to the Arch Gate, the hospitals and the college beside it as plain blocks,
 * the main road and the village beyond. **No draw call of its own.** What you walk past (walls, gate, planters, barricades) and the big blocks go into
 * the `neighboursSouth` chunk, which is drawn as part of `chunk-props` and throws shadows; the flat things and the far, simple country go into the
 * ground's mesh, whose shader knows only `GROUND_SURFACES`. Nothing here loads a texture. All of it is built `later`, so no tree of the campus moves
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
/** the terracotta pavers of the walk past the Black Steps carry on down the avenue */
const PAVING = '#b3654c';

// ---------------------------------------------------------------- The avenue
function avenueGround(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  // a hair under the west road's own layers (terrain.ts), whose last step it covers
  g.mat(SURF.EARTH, EARTH).ribbon(AVENUE_PATH, AVENUE_WIDTH + 3.6, 0.017);
  g.mat(SURF.CONCRETE, KERB).ribbon(AVENUE_PATH, AVENUE_WIDTH + 0.7, 0.035);
  g.mat(SURF.ASPHALT, TAR).ribbon(AVENUE_PATH, AVENUE_WIDTH, 0.061);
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

  // the hospital's forecourt behind its wall
  const court: P2[] = [...avenueSide(-SECTION.wall - 0.2, 69, 123, 9), [-46.2, 123], [-46.2, 69]];
  g.mat(SURF.PAVER, '#b7afa2').poly(court, 0.03);

  // the gate's own ground: the road widens to both its ways through, then the paved mouth between the planters
  const { west, east } = GATE_PLANTERS;
  const floor: P2[] = [atGate(-GATE_HALF + 0.3, -3), atGate(-GATE_HALF + 0.3, 1), ...west.slice(1), [-51.4, 184.6], [-20.8, 179.6], ...[...east].reverse().slice(0, -1), atGate(GATE_HALF - 0.3, 1), atGate(GATE_HALF - 0.3, -3)];
  g.mat(SURF.CONCRETE, '#b4ac9c').poly(floor, 0.042);
  ctx.pave(floor);
  const half = ARCH_GATE.pier / 2 + ARCH_GATE.bay;
  // it narrows again past the gate and opens out onto the main road
  const tar = ([[-2.8, -14], [-4.4, -8], [-half, -3.4], [-half, 7], [-5.2, 11.5], [-4.6, 16], [-5.2, 20], [-7.6, 25.4]] as const);
  g.mat(SURF.ASPHALT, TAR).poly([...tar.map(([x, z]) => atGate(x, z)), ...[...tar].reverse().map(([x, z]) => atGate(-x, z))], 0.056);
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
  wall(AVENUE_WALLS.west);
  wall(AVENUE_WALLS.east);
  wall(PARK_ROAD_WALL);

  // closed iron gates in the walls where the college's loop and the lane behind the hospital meet the avenue
  for (const [z, side] of [[110, 1], [152.4, -1]] as const) {
    const path = side > 0 ? AVENUE_WALLS.east : AVENUE_WALLS.west;
    const i = path.findIndex((p, k) => k > 0 && k < path.length - 1 && p[1] <= z && path[k + 1][1] > z);
    const [a, e] = [path[i], path[i + 1]];
    const t = (z - a[1]) / (e[1] - a[1]);
    b.push(a[0] + (e[0] - a[0]) * t, 0, z, Math.atan2(-(e[1] - a[1]), e[0] - a[0]));
    b.mat(SURF.GLOSS, '#3a4247').box(0, 0.1, 0, 3.5, 1.9, 0.36, { left: false, right: false });
    b.mat(SURF.PLASTER, WHITE);
    for (const s of [-1.95, 1.95]) b.box(s, 0, 0, 0.5, 2.5, 0.5);
    b.pop();
  }
}

/** The Arch Gate's stand-in: right in place, size and colours, its name and its slant for phase 2 */
function archGate(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const G = ARCH_GATE;
  const D = G.depth;
  const solid = (x: number, w: number, d: number, y0: number, y1: number) => {
    const [wx, wz] = atGate(x, 0);
    ctx.colliders.box('gate', wx, wz, w, d, y0, y1, G.rot);
    if (!y0) ctx.shade.skirt([atGate(x - w / 2, -d / 2), atGate(x + w / 2, -d / 2), atGate(x + w / 2, d / 2), atGate(x - w / 2, d / 2)], 0.8, 0.45, 0.075);
  };
  b.push(G.x, 0, G.z, G.rot);
  // the middle pier: grey composite panels round a dark core, on a low kerbed island, a blue X brace up both faces
  b.mat(SURF.CONCRETE, KERB).box(0, 0, 0, G.pier + 0.5, 0.16, D + 1.2);
  b.mat(SURF.PLASTER, '#6e757a').box(0, 0.16, 0, G.pier - 0.06, G.height - 0.16, D - 0.06, { top: false });
  b.mat(SURF.PLASTER, '#b3b9bd');
  for (let k = 0; k < 4; k++) b.box(0, 0.2 + k * 2.16, 0, G.pier, 2.1, D, { top: k === 3 });
  b.mat(SURF.GLOSS, '#2c6cb3');
  for (const f of [-1, 1]) {
    const z = f * (D / 2 + 0.07);
    b.bar([-0.95, 0.7, z], [0.95, 5.9, z], 0.2, 4).bar([0.95, 0.7, z], [-0.95, 5.9, z], 0.2, 4);
  }
  // the terracotta outer piers, a slim dark reveal on the side of the way through; then a lower gate for people and its white end post
  const inner = G.pier / 2 + G.bay;
  for (const s of [-1, 1]) {
    const x = s * (inner + G.side / 2);
    b.mat(SURF.PAINT, '#b4573a').box(x, 0, 0, G.side, G.height + 0.35, D + 0.2);
    b.mat(SURF.PLASTER, '#5d6469').box(s * (inner - 0.06), 0, 0, 0.12, G.clear, D + 0.3, { top: false });
    const p0 = inner + G.side;
    b.mat(SURF.PLASTER, WHITE).box(s * (p0 + G.walk + G.post / 2), 0, 0, G.post, 3.5, D - 0.4);
    b.mat(SURF.PLASTER, '#b3b9bd').box(s * (p0 + (G.walk + G.post) / 2), 3.0, 0, G.walk + G.post, 0.5, D - 0.5, { bottom: true });
  }
  // the header right across: dark, reflecting glass between two grey lips. Bare: the real letters come with phase 2
  const across = inner * 2;
  b.mat(SURF.GLOSS, '#222b33').box(0, G.clear + 0.3, 0, across, 1.9, D - 0.3, { left: false, right: false });
  b.mat(SURF.PLASTER, '#b3b9bd');
  b.box(0, G.clear, 0, across, 0.3, D, { left: false, right: false, bottom: true });
  b.box(0, G.clear + 2.2, 0, across, 0.28, D, { left: false, right: false, bottom: true });
  b.pop();
  solid(0, G.pier, D, 0, G.height);
  solid(0, across, D, G.clear, G.height);
  for (const s of [-1, 1]) {
    solid(s * (inner + G.side / 2), G.side, D + 0.2, 0, G.height);
    solid(s * (inner + G.side + G.walk + G.post / 2), G.post, D - 0.4, 0, 3.5);
  }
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

  // flat stand-ins for phase 3: the fountain plaza beside the avenue, the college's round garden
  const F = FOUNTAIN;
  g.mat(SURF.CONCRETE, '#d6cdbb').ring(F.x, F.z, 0, F.r, 0.03, 20);
  g.mat(SURF.GRASS, '#72893f').ring(F.x, F.z, 3.2, F.r - 1.1, 0.04, 20);
  g.mat(SURF.CONCRETE, '#cfc8ba').cyl(F.x, 0, F.z, 2.4, 2.4, 0.45, 14, { top: false }).ring(F.x, F.z, 2.0, 2.4, 0.45, 14);
  g.mat(SURF.GLOSS, '#4a8c96').ring(F.x, F.z, 0, 2.0, 0.34, 14);
  const R = ROUND_GARDEN;
  g.mat(SURF.GRASS, '#72893f').ring(R.x, R.z, 0, R.r, 0.02, 20);
  g.mat(SURF.PAVER, '#c9a878').ring(R.x, R.z, R.r - 2, R.r - 0.6, 0.034, 20).ring(R.x, R.z, 0, 1.8, 0.034, 10);

  for (const path of ROAD_WALLS) g.mat(SURF.PLASTER, '#e6dbbf').wallAlong(path, 0.3, 0, 1.9);
  for (const h of VILLAGE) villageHouse(g, h);
  for (const s of SHOP_FRONTS) {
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
