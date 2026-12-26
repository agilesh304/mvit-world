import { SURF, type GeoBuilder, type P2 } from '../geo';
import { FLOOR_H } from '../layout';
import { BRICKS, LAWN_KERB, YARD, YARD_BEDS, YARD_PAVING, YARD_TOPIARY } from '../south/yard';
import type { CampusContext } from './context';
import { blockWalls } from './neighbours';
import { bush, convex, pane, topiary, windowIn } from './southKit';

/**
 * The brick yard round the globe and what the college shows it, off the user's photos (docs/surroundings-spec): **Nandhini Canteen** straight across from
 * the globe, the rose tower with its blue glass beside it, the white stairs, the tall terracotta frame round the corner of the court, the east wing with
 * its round end and blue pilasters behind the palms, the north wing's bowed end with its balconies. Where it all stands: south/yard.ts. The globe and
 * its island are in frontCampus.ts. All of it goes into meshes that are there already
 */
export function globeYard(ctx: CampusContext): void {
  paving(ctx);
  canteen(ctx);
  tower(ctx);
  stairs(ctx);
  frame(ctx);
  court(ctx);
  eastWing(ctx);
  northWing(ctx);
}

const WHITE = '#f4f1ea';
const ROSE = '#d6b2a6';
const BASE = '#d6c0b7';
const FRAME = '#cf9c8a';
const DARK = '#2c2724';
const BLUE = '#2a7cc0';
const LAWN = '#7c9a3e';

/** Runs `draw` in the frame of a wall that looks at the globe: x still runs east but counted backwards (`-x`), +z out of the wall at `z` */
function facingGlobe(b: GeoBuilder, z: number, draw: () => void): void {
  b.push(0, 0, z, Math.PI);
  draw();
  b.pop();
}

/** A line moved sideways by `d` (to the right of the way it runs, seen from above with +z ahead) */
function beside(path: readonly P2[], d: number): P2[] {
  return path.map((p, i) => {
    const [a, e] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
    return [p[0] + ((e[1] - a[1]) / l) * d, p[1] - ((e[0] - a[0]) / l) * d] as const;
  });
}

/** The pavers, the white kerbs with their beds and the palm lawn, yellow flowers along its edge */
function paving(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const g = ctx.chunks.ground;
  Object.values(YARD_PAVING).forEach((area, i) => {
    g.mat(SURF.PAVER, BRICKS).poly(area, 0.0455 + i * 0.0018);
    ctx.pave(area);
  });
  // the palm lawn, from its kerb to the wing's wall
  const W = YARD.round;
  g.mat(SURF.GRASS, LAWN).poly([...LAWN_KERB, [29.4, 59.6], [W.x0, 57], [31, W.z0], [36, W.z0], [36, 34], [28, 33.4], [24.6, 31.6], [23.4, 34], [18.6, 38.4]], 0.0215);
  for (const [path, closed] of [[LAWN_KERB, false], ...YARD_BEDS.map((k) => [k, true] as const)] as const) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.28, 0, 0.34, closed);
    ctx.colliders.path('low', closed ? [...path, path[0]] : path, 0.28, 0, 0.34);
    ctx.shade.skirt(path, 0.5, 0.35, 0.078, closed);
  }
  // the flowers: a low strip inside the lawn's kerb, yellow with green between
  const strip = beside(LAWN_KERB, 0.4);
  for (let i = 0; i < strip.length - 1; i++) {
    const [a, e] = [strip[i], strip[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / 0.8));
    const p = (k: number): P2 => [a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n];
    for (let k = 0; k < n; k++) b.mat(SURF.LEAF, (k + i) % 3 ? '#e0bd22' : '#7f9a35').wallAlong([p(k), p(k + 1)], 0.36, 0, 0.3 + ((k * 3 + i) % 4) * 0.05);
  }
  // hedges and crotons inside the two beds, along the side the globe sees
  const rows: ReadonlyArray<readonly [number, number, string]> = [
    [4.8, 54.1, '#c9662d'], [5.8, 54.3, '#7f9a35'], [6.5, 56.6, '#d9a32c'], [6.8, 58.6, '#5f8f35'], [4.1, 55.4, '#7f9a35'], [2.8, 57.8, '#b23a2c'], [1.6, 59.5, '#7f9a35'], [4.2, 60.9, '#5f8f35'],
    [13.9, 52.4, '#7f9a35'], [15.2, 53, '#c9662d'], [16.6, 54.6, '#7f9a35'], [18, 56.4, '#d9a32c'], [18.9, 58.8, '#5f8f35'], [13.6, 54.9, '#d9a32c'], [13.6, 58.4, '#5f8f35'], [16.4, 60.9, '#b23a2c'],
  ];
  for (const [x, z, c] of rows) bush(b, x, 0.02, z, 0.44, 0.62, c);
  for (const [x, z, h] of YARD_TOPIARY.slice(4)) {
    topiary(b, x, 0, z, h);
    ctx.colliders.cyl('prop', x, z, h * 0.3, 0, h, 6); // its whole crown: you go round it, and so does the camera
  }
}

/** Nandhini Canteen: dark inside behind an open front, a counter with its glass case, shelves and price boards, two tables to stand at. Its board is printed in southSigns.ts */
function canteen(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const C = YARD.canteen;
  const [w, d, m, F] = [C.x1 - C.x0, YARD.wall - C.z0, -(C.x0 + C.x1) / 2, C.floor];
  const [c0, c1] = C.counter;
  facingGlobe(b, YARD.wall, () => {
    b.mat(SURF.PAVER, '#b5a28c').poly([[m - w / 2, 0], [m + w / 2, 0], [m + w / 2, d], [m - w / 2, d]], F);
    b.mat(SURF.CONCRETE, '#cfc9bb').box(m, 0, d / 2, w, F, d, { top: false, back: false });
    // the back wall: a rose skirting, dark above it, the store's door
    b.mat(SURF.PLASTER, '#8d7a6c');
    pane(b, m, F, w, C.slab - F, 0.03);
    b.mat(SURF.GLOSS, DARK);
    pane(b, m + 0.4, F + 0.86, 5.8, 1.3, 0.05);
    pane(b, m - 3.4, F, 0.95, 2.05, 0.05);
    // shelves: jars, packets, bottles in rows, under a tube light
    const goods = ['#c0392b', '#e0b030', '#2f7fb5', '#5a9a4a', '#d9772b', '#e9e2d2', '#8e4a9a', '#c8324a'];
    for (let row = 0; row < 2; row++) {
      b.mat(SURF.PAINT, '#a58a68');
      pane(b, m + 0.4, F + 0.94 + row * 0.58, 5.5, 0.05, 0.07);
      for (let i = 0; i < 11; i++) { b.mat(SURF.PAINT, goods[(i * 3 + row * 5) % goods.length]); pane(b, m - 2.1 + i * 0.5, F + 0.99 + row * 0.58, 0.36, 0.24 + ((i * 7 + row) % 3) * 0.06, 0.07); }
    }
    b.mat(SURF.LAMP, '#fff1cf');
    pane(b, m + 0.4, F + 2.06, 5, 0.07, 0.08);
    // the price boards over them
    for (let i = 0; i < 3; i++) {
      const x = m - 1.5 + i * 1.9;
      b.mat(SURF.PAINT, i === 1 ? '#2f6f4a' : '#f3ead0');
      pane(b, x, F + 2.2, 1.7, 0.54, 0.07);
      b.mat(SURF.PAINT, i === 1 ? '#f3ead0' : '#9c3b2c');
      for (let k = 0; k < 3; k++) pane(b, x - 0.2 + (k % 2) * 0.12, F + 2.3 + k * 0.14, 1.1 - (k % 2) * 0.2, 0.05, 0.08);
    }
    // the counter, steel on top; a glass case with the day's snacks, two jars, a drinks cooler at its end
    const [cz, cd] = [YARD.wall - (c0 + c1) / 2, c1 - c0 - 0.1];
    b.mat(SURF.PLASTER, '#e9e2d2').box(m + 0.6, F, cz, 5.6, 0.86, cd);
    b.mat(SURF.PLASTER, '#a8513c').box(m + 0.6, F, cz, 5.64, 0.18, cd + 0.04, { top: false });
    b.mat(SURF.GLOSS, '#9aa0a4').box(m + 0.6, F + 0.86, cz, 5.8, 0.06, cd + 0.14, { bottom: true });
    b.mat(SURF.PAINT, '#c98a3c').box(m + 1.7, F + 0.94, cz - 0.02, 2, 0.12, 0.3).mat(SURF.PAINT, '#e3b766').box(m + 1.5, F + 1.06, cz - 0.02, 1.2, 0.1, 0.26);
    b.mat(SURF.GLOSS, '#c9dde2').box(m + 1.7, F + 1.34, cz, 2.3, 0.05, 0.44, { bottom: true });
    for (const x of [0.6, 1.7, 2.8]) b.box(m + x, F + 0.92, cz + 0.19, 0.04, 0.42, 0.04, { top: false });
    for (const [x, c] of [[-0.6, '#d9772b'], [-1.05, '#e9d9a0']] as const) b.mat(SURF.GLOSS, c).cyl(m + x, F + 0.92, cz, 0.13, 0.13, 0.3, 7);
    b.mat(SURF.GLOSS, '#c62f2b').box(m + 3.72, F, 0.42, 0.62, 1.75, 0.6);
    b.mat(SURF.GLOSS, '#dfe9ec');
    pane(b, m + 3.72, F + 0.3, 0.5, 1.2, 0.73);

    // the slab over it all, lights on its underside, slim columns along its edge
    b.mat(SURF.PLASTER, WHITE).box(m, C.slab, (d + 0.2) / 2, w, 0.24, d + 0.2, { bottom: true, back: false });
    b.mat(SURF.LAMP, '#fff1cf');
    for (const x of [-2.6, 0, 2.6]) b.box(m + x, C.slab - 0.05, 1.6, 0.9, 0.05, 0.14, { top: false, bottom: true });
    for (let i = 0; i < 4; i++) {
      const x = -(C.x0 + 0.5 + (i * (w - 1)) / 3);
      b.mat(SURF.PLASTER, WHITE).cyl(x, F, d - 0.32, 0.12, 0.12, C.slab - F, 8, { top: false }).box(x, F, d - 0.32, 0.36, 0.14, 0.36);
      ctx.colliders.box('prop', -x, C.z0 + 0.32, 0.3, 0.3, 0, C.slab);
    }
    // two steel tables to stand at
    for (const x of [8.7, 13.3]) {
      const z = YARD.wall - 65.45;
      b.mat(SURF.GLOSS, '#b9bfc3').cyl(-x, F + 0.98, z, 0.4, 0.4, 0.05, 10, { bottom: true }).cyl(-x, F, z, 0.05, 0.05, 0.98, 5, { top: false }).cyl(-x, F, z, 0.24, 0.22, 0.04, 8);
      ctx.colliders.cyl('prop', x, 65.45, 0.38, 0, F + 1.03, 8);
    }
    // the name's board stands on the slab's edge
    const B = C.board;
    b.mat(SURF.GLOSS, '#17603a').box(-B.x, B.y - 0.05, d + 0.02, B.w + 0.14, B.h + 0.1, 0.14, { bottom: true });
    b.mat(SURF.PAINT, '#8a9094');
    for (const s of [-1, 1]) b.bar([-B.x + s * 2, B.y + 0.7, d - 0.05], [-B.x + s * 2, C.slab + 0.2, d - 1.3], 0.06, 4);
  });
  ctx.colliders.box('low', -m, C.z0 + d / 2, w, d, 0, F);
  ctx.colliders.box('prop', -m - 0.6, (c0 + c1) / 2, 5.8, c1 - c0, 0, F + 1.3);
  ctx.colliders.box('prop', -m - 3.72, 67.08, 0.7, 0.84, 0, F + 1.75);
  ctx.colliders.box('building', -m, C.z0 + d / 2 - 0.1, w, d + 0.2, C.slab, C.slab + 0.24);
  ctx.shade.skirt([[C.x0, C.z0], [C.x1, C.z0], [C.x1, YARD.wall], [C.x0, YARD.wall]], 0.9, 0.5, 0.079);
}

/** The rose tower: a strip of blue glass up its whole height, towards the road's side, and a thin cream roof that stands out all round */
function tower(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const T = YARD.tower;
  const [cx, back, w] = [(T.x0 + T.x1) / 2, 70.4, T.x1 - T.x0];
  const d = back - T.z0;
  b.mat(SURF.PLASTER, ROSE).box(cx, 0, T.z0 + d / 2, w, T.h, d, { top: false });
  b.mat(SURF.PLASTER, '#f3ead8').box(cx, T.h, T.z0 + d / 2, w + 1.5, 0.26, d + 1.5, { bottom: true });
  b.mat(SURF.PLASTER, '#bf978b').box(cx, T.h - 0.5, T.z0 + d / 2, w + 0.1, 0.5, d + 0.1, { top: false });
  facingGlobe(b, T.z0, () => {
    b.mat(SURF.CURTAIN, BLUE, 57);
    pane(b, -3.1, 2.75, 3, T.h - 3.6, 0.04);
    b.mat(SURF.PLASTER, '#f3ead8');
    for (let y = 2.6; y < T.h; y += FLOOR_H) b.box(-3.1, y, 0.06, 3.1, 0.14, 0.12, { back: false, bottom: true });
    for (const s of [-1, 1]) b.box(-3.1 + s * 1.55, 0, 0.06, 0.12, T.h - 0.85, 0.12, { back: false, top: false });
    b.mat(SURF.CURTAIN, '#35506a', 59);
    pane(b, -3.1, 0.05, 2.9, 2.5, 0.04);
  });
  // and round on the side towards the road, narrower
  b.push(T.x0, 0, T.z0 + 1.5, -Math.PI / 2);
  b.mat(SURF.CURTAIN, BLUE, 61);
  pane(b, 0, 2.75, 1.6, T.h - 3.6, 0.04);
  b.pop();
  ctx.colliders.box('building', cx, T.z0 + d / 2, w, d, 0, T.h);
  ctx.shade.skirt([[T.x0, T.z0], [T.x1, T.z0], [T.x1, YARD.wall], [T.x0, YARD.wall]], 1.4, 0.5, 0.0785);
}

/** The white stairs that stand out of the wall, rose below, a window on every landing */
function stairs(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const S = YARD.stairs;
  const [cx, w, d] = [(S.x0 + S.x1) / 2, S.x1 - S.x0, YARD.wall + 1.2 - S.z0];
  const z = S.z0 + d / 2;
  b.mat(SURF.PLASTER, '#dabfb5').box(cx, 0, z, w, FLOOR_H * 2, d, { top: false, back: false });
  b.mat(SURF.PLASTER, WHITE).box(cx, FLOOR_H * 2, z, w, S.h - FLOOR_H * 2, d).box(cx, S.h, z, w + 0.3, 0.16, d + 0.3, { bottom: true }).box(cx, FLOOR_H * 2 - 0.06, z, w + 0.16, 0.14, d + 0.16, { bottom: true, back: false });
  facingGlobe(b, S.z0, () => {
    b.mat(SURF.PLASTER, '#8f4a3e');
    pane(b, -cx + 0.7, 0.05, 1.1, 2.15, 0.03);
    b.mat(SURF.PLASTER, WHITE).box(-cx + 0.7, 2.3, 0.3, 1.7, 0.12, 0.6, { back: false, bottom: true });
    for (let f = 1; f < 4; f++) for (const x of [-0.9, 0.8]) windowIn(b, -cx + x, f * FLOOR_H + 0.75, 0.85, 1.0, 0.03, 820 + f * 7 + x);
  });
  ctx.colliders.box('building', cx, S.z0 + (YARD.wall - S.z0) / 2, w, YARD.wall - S.z0, 0, S.h);
  ctx.shade.skirt([[S.x0, S.z0], [S.x1, S.z0], [S.x1, YARD.wall], [S.x0, YARD.wall]], 1, 0.45, 0.078);
}

/** The terracotta frame: two tall legs that meet at a corner which nothing holds up, so that you walk into the court through it */
function frame(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const F = YARD.frame;
  const t = F.thick;
  /** a piece of a leg, `a`..`e` along it from the corner: along +x (0) or along +z (1) */
  const piece = (leg: 0 | 1, a: number, e: number, y0: number, y1: number, under = false) => {
    const [cx, cz, w, d] = leg ? [F.x, F.z + (a + e) / 2, t, e - a] : [F.x + (a + e) / 2, F.z, e - a, t];
    b.mat(SURF.PLASTER, FRAME).box(cx, y0, cz, w, y1 - y0, d, { top: y1 !== F.h, bottom: under });
    ctx.colliders.box('building', cx, cz, w, d, y0, y1);
  };
  const [p0, p1] = F.pillar;
  for (const [leg, len] of [[0, F.east - F.x], [1, F.south - F.z]] as const) {
    const start = leg ? t / 2 : -t / 2;
    piece(leg, start, len, F.open, F.h, true);
    piece(leg, p0, p1, 0, F.open);
    piece(leg, p1, F.solid, 0, F.sill);
    piece(leg, F.solid, len, 0, F.open);
  }
  b.mat(SURF.PLASTER, WHITE).wallAlong([[F.east, F.z], [F.x, F.z], [F.x, F.south]], t + 0.24, F.h, 0.2);
  // the court's roof beams, thin and white, from one leg to the other
  for (const k of [2.2, 4.4, 6.6]) b.bar([F.x + k, F.h - 0.3, F.z], [F.x, F.h - 0.3, F.z + k], 0.22, 4);
  ctx.shade.skirt([[F.x - t / 2, F.z - t / 2], [F.east, F.z - t / 2], [F.east, F.z + t / 2], [F.x + t / 2, F.z + t / 2], [F.x + t / 2, F.south], [F.x - t / 2, F.south]], 0.9, 0.4, 0.0795);
}

/** Behind the frame: the wing's open corridors one over the other, a bed of bushes where the court goes on past the round end */
function court(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const F = YARD.frame;
  const [x0, x1, h] = [F.x + F.thick / 2, 36, FLOOR_H * 4];
  // the stretch of corridor between the two blocks, which nothing closed
  b.mat(SURF.PLASTER, '#e9dfd6').box(32, 0, 69, 8, h, 3, { front: false });
  ctx.colliders.box('building', 32, 69, 8, 3, 0, h);
  facingGlobe(b, YARD.wall, () => {
    const [c, w] = [-(x0 + x1) / 2, x1 - x0];
    b.mat(SURF.PLASTER, '#8c7a70');
    pane(b, c, 0.05, w, h - 0.3, 0.03);
    for (let f = 0; f < 4; f++) {
      b.mat(SURF.GLOSS, DARK);
      for (let i = 0; i < 6; i++) pane(b, -x0 - 1.4 - i * 2.4, f * FLOOR_H + 0.1, 1, 2.1, 0.05);
      b.mat(SURF.PLASTER, WHITE).box(c, (f + 1) * FLOOR_H - 0.22, 0.55, w, f < 3 ? 1.12 : 0.6, 0.16, { bottom: true, back: false });
      b.mat(SURF.PLASTER, '#d8cfc6').box(c, (f + 1) * FLOOR_H - 0.22, 0.24, w, 0.12, 0.46, { bottom: true, front: false, back: false });
    }
    b.mat(SURF.PLASTER, WHITE);
    for (let i = 0; i < 5; i++) b.box(-x0 - 0.2 - i * 3.5, 0, 0.55, 0.3, h, 0.3, { top: false });
  });
  ctx.colliders.box('building', (x0 + x1) / 2, YARD.wall - 0.36, x1 - x0, 0.72, 0, h);
  const bed: P2[] = [[28.1, 60.4], [28.9, 60.4], [28.9, 66.7], [28.1, 66.7]];
  b.mat(SURF.PLASTER, WHITE).wallAlong(bed, 0.2, 0, 0.42, true);
  b.mat(SURF.EARTH, '#6f5a41').poly(bed, 0.34);
  for (let i = 0; i < 6; i++) bush(b, 28.5, 0.32, 60.9 + i * 1.06, 0.44, 0.7 + (i % 2) * 0.2, ['#5f8f35', '#d9a32c', '#7f9a35'][i % 3]);
  ctx.colliders.prism('low', convex(bed), 0, 1.2);
  ctx.chunks.ground.mat(SURF.GRASS, LAWN).poly([[29.4, 59.6], [36, 63.9], [36, 67.5], [29.4, 67.5]], 0.0215);
}

/** The east wing's long side over the palm lawn: blue pilasters two floors high, a white pergola along the roof, its round end with another, the blue tower where the wings meet */
function eastWing(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const R = YARD.round;
  const h = R.floors * FLOOR_H;
  const cz = (R.z0 + R.z1) / 2;
  const [half, bow] = [(R.z1 - R.z0) / 2, 3];
  const curve = Array.from({ length: 9 }, (_, i): P2 => { const a = -Math.PI / 2 + (Math.PI * i) / 8; return [R.x0 + bow - Math.cos(a) * bow, cz + Math.sin(a) * half]; });
  const pts: P2[] = [[R.x1, R.z0], ...curve, [R.x1, R.z1]];
  blockWalls(b, pts, h, '#f4eeea', BASE, '#d9bfb5');
  b.mat(SURF.ROOF, '#b87262').poly(pts, h);
  b.mat(SURF.PLASTER, WHITE).wallAlong(pts, 0.3, h, 0.5);
  // the ring of posts and its beam
  b.wallAlong(pts, 0.42, h + 2.3, 0.4);
  for (const [i, p] of pts.entries()) if (i % 2) b.bar([p[0], h + 0.4, p[1]], [p[0], h + 2.3, p[1]], 0.26, 4);
  for (const [i, p] of curve.entries()) if (i > 0 && i < 8) b.bar([p[0], h + 2.5, p[1]], [R.x0 + bow + 1.6, h + 2.5, cz + (p[1] - cz) * 0.35], 0.14, 4);
  ctx.colliders.prism('building', convex(pts), 0, h + 0.5);
  ctx.pave(pts);
  ctx.shade.skirt(pts, 1.6, 0.5, 0.0775);

  // the long wall: pilasters, the pergola over it
  const top = 5 * FLOOR_H;
  for (const z of [39, 44.6, 50.2]) {
    b.mat(SURF.GLOSS, '#2c5ea6').box(35.8, 0, z, 0.5, FLOOR_H * 2 + 0.1, 0.95, { right: false });
    ctx.colliders.box('building', 35.8, z, 0.5, 0.95, 0, FLOOR_H * 2);
  }
  b.mat(SURF.PLASTER, WHITE);
  for (let z = 37.6; z <= 54.6; z += 2.8) {
    b.box(36.2, top + 0.6, z, 0.34, 1.9, 0.34, { top: false });
    b.box(37.4, top + 2.55, z, 2.7, 0.22, 0.18, { bottom: true });
  }
  for (const x of [36.2, 38.6]) b.box(x, top + 2.4, 46, 0.36, 0.36, 17.8, { bottom: true });
  for (let i = 0; i < 9; i++) bush(b, 35.1 + (i % 2) * 0.2, 0.02, 38 + i * 1.9 + (i % 3) * 0.3, 0.55, 0.8 + (i % 3) * 0.2, ['#4f7a33', '#6f9a3a', '#3f6b2f'][i % 3]);
  ctx.colliders.box('low', 35.2, 46, 1.2, 17, 0, 1.2);

  // the blue tower in the corner
  const J = YARD.joint;
  const [jx, jz, jw, jd] = [(J.x0 + J.x1) / 2, (J.z0 + J.z1) / 2, J.x1 - J.x0, J.z1 - J.z0];
  b.mat(SURF.PLASTER, '#d9c6bd').box(jx, 0, jz, jw, J.h, jd).box(jx, J.h, jz, jw + 0.4, 0.2, jd + 0.4, { bottom: true });
  b.push(J.x0, 0, jz, -Math.PI / 2);
  b.mat(SURF.CURTAIN, BLUE, 63);
  pane(b, 0.45, 0.1, 2.1, J.h - 0.7, 0.04);
  b.pop();
  b.push(jx, 0, J.z1, 0);
  b.mat(SURF.CURTAIN, BLUE, 65);
  pane(b, -0.9, 0.1, 1.5, J.h - 0.7, 0.04);
  b.pop();
  ctx.colliders.box('building', jx, jz, jw, jd, 0, J.h);
  ctx.pave([[J.x0, J.z0], [J.x1, J.z0], [J.x1, J.z1], [J.x0, J.z1]]);
}

/** The north wing's end, bowed out over the lawn: blank below a white ledge, two balconies over two above it, a curved white pergola on top */
function northWing(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const [mid, top] = [2 * FLOOR_H, 4 * FLOOR_H];
  const bow: P2[] = [[25.2, 24], [24.35, 25.2], [24.2, 26.6], [25.6, 31.4], [26.5, 32.6], [28, 33.4]];
  const shape = convex([...bow, [27, 26]]);
  b.mat(SURF.PLASTER, BASE).walls(bow, 0, mid, true, false);
  b.mat(SURF.PLASTER, '#f4eeea').walls(bow, mid, top + 0.7, true, false);
  b.mat(SURF.PLASTER, WHITE).wallAlong(bow, 0.3, mid - 0.08, 0.18).wallAlong(bow, 0.3, top + 0.66, 0.16);
  b.mat(SURF.ROOF, '#b87262').poly(shape, top + 0.02);
  // the pergola: posts on the bow, a curved beam on them, slats back over the roof
  b.mat(SURF.PLASTER, WHITE).wallAlong(bow, 0.4, top + 2.5, 0.36);
  for (let i = 0; i < bow.length - 1; i++) for (const k of [0, 0.5]) {
    const p: P2 = [bow[i][0] + (bow[i + 1][0] - bow[i][0]) * k, bow[i][1] + (bow[i + 1][1] - bow[i][1]) * k];
    b.bar([p[0], top + 0.7, p[1]], [p[0], top + 2.5, p[1]], 0.22, 4).bar([p[0], top + 2.66, p[1]], [p[0] + 3.4, top + 2.66, p[1] - 0.3], 0.13, 4);
  }
  // the balconies, two over two, on the long face
  const [a, e] = [bow[2], bow[3]];
  const rot = Math.atan2(-(e[1] - a[1]), e[0] - a[0]); // +x along the face
  const out = Math.cos(rot + Math.PI) > 0 ? rot + Math.PI : rot; // turned so that +z looks off it
  const face = Math.sin(out) < 0 ? out : out + Math.PI;
  b.push((a[0] + e[0]) / 2, 0, (a[1] + e[1]) / 2, face);
  for (const y of [mid + 0.15, mid + FLOOR_H + 0.15]) for (const x of [-1.15, 1.15]) {
    b.mat(SURF.PLASTER, '#8a6f66');
    pane(b, x, y, 2.05, 2.2, 0.02);
    b.mat(SURF.PLASTER, '#6b544c');
    pane(b, x, y + 1.8, 2.05, 0.4, 0.025);
    b.mat(SURF.PLASTER, '#efe8e0');
    pane(b, x + 0.35, y, 0.75, 1.75, 0.03);
    b.mat(SURF.PAINT, '#3a3432');
    for (const r of [0.3, 0.55, 0.8]) b.bar([x - 1, y + r, 0.09], [x + 1, y + r, 0.09], 0.04, 3);
    for (let i = 0; i < 5; i++) b.bar([x - 1 + i * 0.5, y, 0.09], [x - 1 + i * 0.5, y + 0.8, 0.09], 0.04, 3);
    b.mat(SURF.PLASTER, WHITE).box(x, y - 0.12, 0.08, 2.2, 0.12, 0.2, { back: false, bottom: true });
  }
  b.pop();
  ctx.colliders.prism('building', shape, 0, top + 0.7);
  ctx.pave(shape);
  ctx.shade.skirt(shape, 1.4, 0.45, 0.0775);
  for (let i = 0; i < 6; i++) {
    const [x, z] = [23.4 + (i > 3 ? (i - 3) * 0.9 : 0), 25.6 + i * 1.5];
    bush(b, x, 0.02, z, 0.55, 0.9 + (i % 2) * 0.25, ['#4f7a33', '#6f9a3a', '#3f6b2f'][i % 3]);
    ctx.colliders.cyl('low', x, z, 0.5, 0, 1.1, 6);
  }
}

/** The island in the middle of the yard: a white kerb, a mound of lawn, crotons red, orange and yellow, a clipped hedge, four small round-headed trees */
export function globeIsland(b: GeoBuilder, x: number, z: number): void {
  const R = YARD.island;
  const K = 0.28;
  b.mat(SURF.PLASTER, WHITE).cyl(x, 0, z, R, R, 0.42, 28, { top: false }).ring(x, z, R - K, R, 0.42, 28).cyl(x, 0.2, z, R - K, R - K, 0.22, 20, { top: false, inside: true });
  b.mat(SURF.GRASS, LAWN).lathe(x, z, [[R - K, 0.3], [2.2, 0.46], [1.1, 0.6], [0, 0.64]], 18);
  const ring = (n: number, r: number, from: number, to: number, size: number, h: number, colours: readonly string[]) => {
    for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / n; bush(b, x + Math.cos(a) * r, 0.34, z + Math.sin(a) * r, size, h * (1 + (i % 3) * 0.12), colours[i % colours.length]); }
  };
  ring(4, 2.6, 0.2, 1.0, 0.42, 0.62, ['#c9562d', '#d9772b', '#b23a2c']); // the red bank
  ring(5, 2.62, 1.75, 2.9, 0.44, 0.55, ['#5f8f35', '#4f7a33']); // the hedge
  ring(5, 2.62, 3.4, 4.6, 0.36, 0.5, ['#7f9a35', '#c9b83a', '#6f9a3a']);
  ring(4, 2.6, 5.0, 6.1, 0.38, 0.5, ['#d9a32c', '#7f9a35', '#c9562d']);
  for (const [tx, tz, h] of YARD_TOPIARY.slice(0, 4)) topiary(b, tx, 0.4, tz, h);
}

/** The black foot the globe stands on, flared at the bottom and under the axis */
export function globeFoot(b: GeoBuilder, x: number, z: number, top: number): void {
  b.mat(SURF.GLOSS, '#1d2023').lathe(x, z, [[0.44, 0.56], [0.42, 0.7], [0.21, 0.86], [0.17, top - 0.2], [0.3, top - 0.05], [0.3, top], [0, top]], 12);
}
