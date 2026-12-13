import { SURF, pointInPolygon, type GeoBuilder, type P2 } from '../geo';
import {
  APJ_DECK_Y, APJ_FACADE_BEDS, APJ_SCULPTURE, APJ_SOUTH_BED, APJ_SPACE_SPEC, APJ_TERRACE, APJ_WEDGE, STONE_BENCHES, STRIPED_LAWN, apjPoint, apjSector,
} from '../layout';
import { PEN_BENCH, atBench } from '../penBench';
import type { CampusContext } from './context';
import { circle } from './terrain';

const DEG = Math.PI / 180;
const BRICK_TERRACE = '#b5806c';
const BRICK_PATH = '#a8624f';
const GRANITE = '#2e3136';
const GRANITE_TREAD = '#5c6268';
const DECK = '#a2aab0';
const GREY = '#969da1';
const PEBBLE = '#dfdcd2';
/** Segments of the crescent: geometry and collider share them, so feet meet the steps exactly where they are drawn */
const ARC = 20;

/** A line drawn by hand with a stub of chalk: short strokes that wander and thin out */
function chalk(b: GeoBuilder, pts: readonly P2[], width = 0.009, seed = 1): void {
  const y = 0.0022;
  let k = seed;
  const jitter = () => (((k = (k * 16807) % 2147483647) / 2147483647) - 0.5) * 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(len / 0.16));
    const at = (t: number): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    let from = at(0);
    for (let s = 0; s < n; s++) {
      const to = at((s + 1) / n);
      const end: P2 = [to[0] + jitter() * 0.004, to[1] + jitter() * 0.004];
      b.ribbon([from, end], width * (0.8 + jitter() * 0.3), y);
      from = s % 3 === 1 ? [end[0] + ((q[0] - p[0]) / len) * 0.012, end[1] + ((q[1] - p[1]) / len) * 0.012] : end; // the chalk skips
    }
  }
}

/** The Pen Fight Arena: a stone bench with a deep slab, scratched and chalked by years of free periods */
function penBench(ctx: CampusContext): void {
  const b = ctx.chunks.apj;
  const { x, z, rotationY, width: W, depth: D, height, slab, ground } = PEN_BENCH;
  b.push(x, ground, z, rotationY);
  b.mat(SURF.CONCRETE, '#b9b2a6');
  for (const s of [-1, 1]) b.box(s * (W / 2 - 0.2), 0, 0, 0.18, height - slab, D - 0.24, { top: false });
  b.mat(SURF.CONCRETE, '#8f574c').box(0, height - slab, 0, W, slab, D, { bottom: true });
  b.pop();

  b.push(x, ground + height, z, rotationY);
  b.mat(SURF.PAINT, '#e9e4d6');
  const [cx, cz] = [W / 2 - 0.045, D / 2 - 0.045];
  chalk(b, [[-cx, -cz], [cx, -cz], [cx, cz], [-cx, cz], [-cx, -cz]], 0.008, 7);
  chalk(b, [[0, -cz], [0, cz]], 0.006, 11);
  const ring = Array.from({ length: 15 }, (_, i): P2 => [Math.cos((i / 14) * 6.2) * 0.13, Math.sin((i / 14) * 6.2) * 0.13]);
  chalk(b, ring, 0.006, 23);
  // Where the two pens start, and the score of some long finished match
  for (const s of [-1, 1]) chalk(b, [[s * 0.4 - 0.03, -0.2], [s * 0.4 + 0.03, -0.2]], 0.005, 31), chalk(b, [[s * 0.4 - 0.03, 0.2], [s * 0.4 + 0.03, 0.2]], 0.005, 37);
  b.mat(SURF.PAINT, '#c9bfae');
  for (let i = 0; i < 4; i++) chalk(b, [[0.53 + i * 0.022, 0.33], [0.536 + i * 0.022, 0.4]], 0.005, 41 + i);
  chalk(b, [[0.515, 0.385], [0.615, 0.345]], 0.005, 47);
  chalk(b, [[-0.62, -0.4], [-0.57, -0.33], [-0.52, -0.4], [-0.645, -0.355], [-0.5, -0.355], [-0.62, -0.4]], 0.0045, 53); // a star
  b.pop();
  ctx.colliders.box('prop', x, z, W, D, 0, ground + height + 0.24, rotationY);
  ctx.shade.skirt([atBench(-W / 2 + 0.1, -D / 2), atBench(-W / 2 + 0.1, D / 2), atBench(W / 2 - 0.1, D / 2), atBench(W / 2 - 0.1, -D / 2)], 0.35, 0.45, ground + 0.02);

  // Grass worn down to the earth where everyone stands to watch, on the south bed's lawn. foliage.ts keeps plants off it (inPenBenchView)
  const worn = apjSector(APJ_SPACE_SPEC.walk[1], 18.5, 96 * DEG, 112 * DEG, 6);
  ctx.chunks.apj.mat(SURF.EARTH, '#a98d66').poly(worn, APJ_SPACE_SPEC.lawnLevel + 0.025);
}

const BED_STONE = '#62666a';
const BED_CAP = '#a5604d';

/**
 * The raised bed south of the crescent: striped lawn from the courtyard rim to the south-east corner of the compound, flush under the fence, with a
 * stone wall with a red-brick cap along its front edge. Built `later` and tagged as ground, so the trees that were growing here stay, and stand in the grass (see APJ_SOUTH_BED)
 */
function southBed(ctx: CampusContext): void {
  const b = ctx.chunks.apj;
  const A = APJ_SPACE_SPEC;
  const [px, , pz] = A.center;
  const L = A.lawnLevel;
  const S = APJ_SOUTH_BED;
  b.mat(SURF.GRASS, '#6f9636').poly(S.outline, L + 0.01);
  b.mat(SURF.STONE, BED_STONE).wallAlong(S.front, 0.34, 0, L - 0.04);
  b.mat(SURF.BRICK, BED_CAP).wallAlong(S.front, 0.46, L - 0.1, 0.14);
  // The pebble strips go on fanning out of the plaza, up to the walls
  b.mat(SURF.ASPHALT, PEBBLE);
  for (const a of S.stripes) {
    const along = (r: number): P2 => [px + Math.cos(a) * r, pz + Math.sin(a) * r];
    // from where the ray comes into the lawn to where it leaves it, kept off the walls
    let start = A.walk[1];
    while (start < 40 && !pointInPolygon(...along(start), S.outline)) start += 0.1;
    let end = start;
    while (end < 40 && pointInPolygon(...along(end + 0.1), S.outline)) end += 0.1;
    if (end - start > 1.5) b.ribbon([along(start + 0.45), along(end - 0.45)], 0.4, L + 0.028);
  }
  // A floor to stand on. Tagged ground, so that it does not push out the trees that already stand in it
  ctx.colliders.prism('ground', S.outline, 0, L);
}

export function buildApjSpace(ctx: CampusContext): void {
  const b = ctx.chunks.apj;
  const C = ctx.colliders;
  const A = APJ_SPACE_SPEC;
  const [px, , pz] = A.center;

  /** Small dark lamp drum, as fixed on every wall and planter here */
  const puck = (x: number, y: number, z: number) => b.mat(SURF.PAINT, '#1b1d20').cyl(x, y, z, 0.1, 0.1, 0.13, 5);
  /** Straight flight at the end of a ring: climbs to `top` against angle `a`, descending towards `dir` */
  const endSteps = (r0: number, r1: number, a: number, dir: 1 | -1, top: number, colour: string) => {
    const depth = 0.42;
    const n = Math.round(top / A.steps.rise) - 1;
    for (let k = 0; k < n; k++) {
      const h = top - A.steps.rise * (k + 1);
      const t = dir * depth * (k + 0.5);
      const r = (r0 + r1) / 2;
      b.push(px, 0, pz, -a);
      b.mat(SURF.CONCRETE, colour).box(r, 0, t, r1 - r0, h, depth, dir > 0 ? { back: false } : { front: false });
      b.pop();
      C.box('low', px + Math.cos(a) * r - Math.sin(a) * t, pz + Math.sin(a) * r + Math.cos(a) * t, r1 - r0, depth, 0, h, -a);
    }
  };

  // ---- Terrace and the fan-cobbled plaza
  b.mat(SURF.BRICK, BRICK_TERRACE).poly(APJ_TERRACE, 0.07);
  b.mat(SURF.CONCRETE, '#86a09a').ribbon([[41.6, -10.2], [42.5, -3.4]], 0.42, 0.084); // drain grating across the terrace
  b.mat(SURF.FAN, '#c2ac98').poly(circle(px, pz, A.plazaRadius, 36), 0.09);
  b.mat(SURF.CONCRETE, '#cfc8bb').ring(px, pz, A.plazaRadius - 0.02, A.plazaRadius + 0.24, 0.094, 24, A.a1, A.a0 + Math.PI * 2);

  // Raised round pedestal: grey plaster drum under a granite coping with lamps
  const D = A.pedestal;
  b.mat(SURF.CONCRETE, GREY).cyl(px, 0, pz, D.r, D.r, D.h, 24, { top: false });
  b.mat(SURF.CONCRETE, GRANITE).cyl(px, D.h, pz, D.r + 0.1, D.r + 0.1, 0.1, 24, { top: false });
  b.ring(px, pz, D.r - 0.3, D.r + 0.1, D.h + 0.1, 24);
  b.mat(SURF.CONCRETE, '#7d8488').ring(px, pz, 0, D.r - 0.3, D.h + 0.06, 14);
  for (let i = 0; i < 5; i++) puck(px + Math.cos(i * 1.257 + 0.3) * (D.r - 0.08), D.h + 0.1, pz + Math.sin(i * 1.257 + 0.3) * (D.r - 0.08));
  C.cyl('low', px, pz, D.r + 0.1, 0, D.h + 0.35, 16);
  ctx.shade.blob(px, pz, D.r + 0.9, 0.5, 0.105, 18);

  // ---- Crescent: dark granite risers, paler treads, broad grey deck
  const { count, rise, tread } = A.steps;
  for (let i = 0; i < count; i++) {
    const r0 = A.plazaRadius + tread * i;
    const r1 = i === count - 1 ? A.deckOuter : r0 + tread;
    const y = rise * (i + 1);
    b.mat(SURF.CONCRETE, GRANITE).cyl(px, y - rise, pz, r0, r0, rise, ARC, { top: false, inside: true, a0: A.a0, a1: A.a1 });
    if (i === count - 1) {
      b.mat(SURF.CONCRETE, GRANITE_TREAD).ring(px, pz, r0, r0 + 0.34, y, ARC, A.a0, A.a1);
      b.mat(SURF.CONCRETE, DECK).ring(px, pz, r0 + 0.34, r1, y, ARC, A.a0, A.a1);
    } else b.mat(SURF.CONCRETE, GRANITE_TREAD).ring(px, pz, r0, r1, y, ARC, A.a0, A.a1);
    C.prism('low', apjSector(r0, A.deckOuter, A.a0, A.a1, ARC), 0, y);
  }
  b.mat(SURF.CONCRETE, GRANITE).cyl(px, 0, pz, A.deckOuter, A.deckOuter, APJ_DECK_Y, ARC, { top: false, a0: A.a0, a1: A.a1 });

  // Plastered end walls either side of the entry steps
  for (const [a, dir] of [[A.a0, -1], [A.a1, 1]] as const) {
    const wallH = APJ_DECK_Y + 0.1;
    for (const [r0, r1] of [[A.plazaRadius - 0.05, A.sideSteps[0]], [A.sideSteps[1], A.deckOuter + 0.1]]) {
      b.push(px, 0, pz, -a);
      b.mat(SURF.CONCRETE, GREY).box((r0 + r1) / 2, 0, dir * 0.15, r1 - r0, wallH, 0.3);
      b.pop();
      const r = (r0 + r1) / 2;
      C.box('low', px + Math.cos(a) * r - Math.sin(a) * dir * 0.15, pz + Math.sin(a) * r + Math.cos(a) * dir * 0.15, r1 - r0, 0.3, 0, wallH, -a);
      const p = apjPoint(r1 - 0.2, a + (dir * 0.15) / r1);
      puck(p[0], wallH, p[1]);
    }
    endSteps(A.sideSteps[0], A.sideSteps[1], a, dir, APJ_DECK_Y, GREY);
  }

  // ---- The black portal frames: inner and outer post, one flat beam across the walkway
  const F = A.frames;
  b.mat(SURF.PAINT, '#15171a');
  for (let i = 0; i < F.count; i++) {
    const a = F.a0 + ((F.a1 - F.a0) * i) / (F.count - 1);
    b.push(px, APJ_DECK_Y, pz, -a);
    for (const r of [F.inner, F.outer]) {
      b.box(r, 0, 0, F.tube, F.height, F.tube, { top: false });
      const p = apjPoint(r, a);
      ctx.thin.box('prop', p[0], p[1], F.tube, F.tube, 0, APJ_DECK_Y + F.height, -a);
    }
    b.box((F.inner + F.outer) / 2, F.height - F.tube, 0, F.outer - F.inner + F.tube, F.tube, F.tube, { bottom: true });
    b.pop();
  }

  // ---- Raised lawn behind the deck: brick path, pebble-striped grass, outer brick walk
  const L = A.lawnLevel;
  const [l0, l1] = [A.lawnA0, A.lawnA1];
  const ring = (r0: number, r1: number, y: number, seg = 16, a0 = l0, a1 = l1) => b.ring(px, pz, r0, r1, y, seg, a0, a1);
  b.mat(SURF.BRICK, BRICK_PATH);
  ring(A.path[0], A.path[1], L);
  b.mat(SURF.CONCRETE, '#b6b3aa');
  ring(A.path[1], A.lawn[0], L + 0.05);
  ring(A.lawn[1], A.walk[0], L + 0.05);
  b.mat(SURF.GRASS, '#6f9636');
  ring(A.lawn[0], A.lawn[1], L + 0.01);
  b.mat(SURF.BRICK, '#b4786a');
  ring(A.walk[0], A.walk[1], L);
  b.mat(SURF.CONCRETE, '#a9a69d').cyl(px, 0, pz, A.walk[1], A.walk[1], L, 16, { top: false, a0: l0, a1: l1 });
  // Edges of the two kerbs, or the pen fight camera looks in under them
  const kerb = (r: number, inside: boolean) => b.mat(SURF.CONCRETE, '#a29f96').cyl(px, L, pz, r, r, 0.05, 16, { top: false, inside, a0: l0, a1: l1 });
  kerb(A.walk[0], false);
  kerb(A.lawn[0], false);
  kerb(A.path[1], true);
  kerb(A.lawn[1], true);
  // Retaining wall where the crescent has ended but the lawn has not
  b.mat(SURF.CONCRETE, GREY).cyl(px, 0, pz, A.path[0], A.path[0], L, 3, { top: false, inside: true, a0: A.a1, a1: l1 });
  C.prism('low', STRIPED_LAWN, 0, L);
  for (const [a, dir] of [[l0, -1], [l1, 1]] as const) {
    const [p, q] = [apjPoint(A.path[0], a), apjPoint(A.walk[1], a)];
    b.mat(SURF.CONCRETE, GREY);
    if (dir > 0) b.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], L, q[1]], [p[0], L, p[1]]);
    else b.quad([q[0], 0, q[1]], [p[0], 0, p[1]], [p[0], L, p[1]], [q[0], L, q[1]]);
    endSteps(A.path[0], A.path[1], a, dir, L, '#a39a90');
    // The outer walk steps down at its east end only: at the west end it runs into the south bed's wall (southBed)
    if (dir < 0) endSteps(A.walk[0], A.walk[1], a, dir, L, '#a39a90');
  }
  // White pebble strips fan out from the plaza, a little off the radius like the real ones
  b.mat(SURF.ASPHALT, PEBBLE);
  for (let i = 0; i < 9; i++) {
    const a = (40 + i * 10.6) * DEG;
    b.ribbon([apjPoint(A.lawn[0] + 0.05, a - 0.05), apjPoint(A.lawn[1] - 0.05, a + 0.07)], 0.4, L + 0.028);
  }
  // Overgrown grey paver patch and chevrons at the courtyard end
  b.mat(SURF.PAVER, '#a7a79a');
  ring(11.6, 14.0, L + 0.018, 3, 134 * DEG, 148 * DEG);
  b.mat(SURF.ASPHALT, PEBBLE).ribbon([apjPoint(A.lawn[0] + 0.1, 133 * DEG), apjPoint(12.9, 143 * DEG), apjPoint(A.lawn[1] - 0.05, 135 * DEG)], 0.36, L + 0.032);
  ctx.pave(STRIPED_LAWN);

  for (const [x, z, rot, y] of STONE_BENCHES) {
    b.push(x, y, z, rot);
    b.mat(SURF.CONCRETE, '#b9b2a6').box(-0.55, 0, 0, 0.16, 0.36, 0.4, { top: false }).box(0.55, 0, 0, 0.16, 0.36, 0.4, { top: false });
    b.mat(SURF.CONCRETE, '#9c5f52').box(0, 0.36, 0, 1.6, 0.1, 0.46, { bottom: true });
    b.pop();
    C.box('prop', x, z, 1.6, 0.46, 0, y + 0.7, rot);
  }

  penBench(ctx);

  // ---- Long shrub planter with a granite seat along both sides, and the dark spire sculpture
  b.mat(SURF.CONCRETE, GREY).wallAlong(APJ_WEDGE, 0.32, 0, 0.52, true);
  b.mat(SURF.GRASS, '#6f8f38').poly(APJ_WEDGE, 0.46);
  C.prism('low', APJ_WEDGE, 0, 1.05);
  const side = (p: P2, q: P2, d: number): P2[] => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n: P2 = [(-(q[1] - p[1]) / l) * d, ((q[0] - p[0]) / l) * d];
    return [0.1, 0.93].map((t): P2 => [p[0] + (q[0] - p[0]) * t + n[0], p[1] + (q[1] - p[1]) * t + n[1]]);
  };
  for (const seat of [side(APJ_WEDGE[0], APJ_WEDGE[1], -0.42), side(APJ_WEDGE[3], APJ_WEDGE[2], 0.42)]) {
    b.mat(SURF.CONCRETE, '#44484d').wallAlong(seat, 0.5, 0, 0.3);
    C.path('low', seat, 0.5, 0, 0.3);
  }
  for (const [x, z] of APJ_WEDGE) puck(x, 0.52, z);
  const [sx, sz] = APJ_SCULPTURE;
  b.mat(SURF.CONCRETE, GRANITE).box(sx, 0.4, sz, 1.5, 0.26, 1.0);
  b.mat(SURF.GLOSS, '#22272a');
  for (const [dx, dz, s] of [[0, 0, 1], [-0.45, 0.18, 0.78], [0.42, -0.14, 0.62]]) {
    b.push(sx + dx, 0.6, sz + dz, dx * 4, s);
    b.lathe(0, 0, [[0.16, 0], [0.24, 0.45], [0.1, 0.8], [0.2, 1.15], [0.07, 1.5], [0.13, 1.8], [0, 2.7]], 4);
    b.pop();
  }
  C.cyl('prop', sx, sz, 0.8, 0, 2.6, 6);

  ctx.later(() => southBed(ctx));

  // ---- Low curved planter hugging the right wing
  for (const path of APJ_FACADE_BEDS) {
    b.mat(SURF.CONCRETE, GREY).wallAlong(path, 0.92, 0, 0.44);
    b.mat(SURF.LEAF, '#6c9438').wallAlong(path, 0.7, 0.44, 0.3);
    C.path('low', path, 0.92, 0, 0.95);
  }
}
