import { SURF, type GeoBuilder, type P2 } from '../geo';
import { AVENUE_WALLS, FLOORS, GATE_ISLAND, SECTION, SIDE_MOUTHS, SUNKEN_GARDEN, TEMPLE, TEMPLE_BED, YARD_BEDS, besideAvenue } from '../south/avenue';
import { ROUND_GARDEN } from '../south/shell';
import type { CampusContext } from './context';
import { car } from './props';
import { boom, bush, convex, disc, pane } from './southKit';
import { WAY_BOARD } from './southSigns';
import { circle } from './terrain';

/**
 * The wide floor inside the Arch Gate, where the avenue, the road round the college and the one behind the hospital meet, and what stands round it on the
 * user's satellite pictures: the Vinayagar Temple, the low wall with the sunken garden behind it, the beds between the avenue and the hospital's yards.
 * Everything you can walk to or past goes into the props' mesh, the two gardens' floors and walls into the ground's
 */
export function forecourt(ctx: CampusContext): void {
  floor(ctx);
  lowWalls(ctx);
  yardBeds(ctx);
  temple(ctx);
  things(ctx);
  sunkenGarden(ctx.chunks.ground);
  roundGarden(ctx.chunks.ground);
}

export const SLAB = '#a19c92';
const GREY = '#a9aaa6';
const COPING = '#c4c2bb';
const WHITE = '#efece2';
const EDGE = '#e6e2d6';

/** Concrete cast in great slabs (the material has their joints), and the white arcs painted where the gate's leaves swing */
function floor(ctx: CampusContext): void {
  const g = ctx.chunks.ground;
  g.mat(SURF.CONCRETE, SLAB).poly(FLOORS.forecourt, 0.0545);
  ctx.pave(FLOORS.forecourt);
  g.mat(SURF.PAINT, '#dfddd4');
  for (const s of [-1, 1]) g.ribbon(Array.from({ length: 15 }, (_, i): P2 => { const a = (i / 14) * Math.PI * 0.62; return [-40.6 + s * (1.5 + Math.sin(a) * 4.1), 167.2 - 3.9 * Math.cos(a)]; }), 0.1, 0.06);
}

/** The forecourt's low grey walls (you stay inside, the camera sees over them) and the booms across the two side roads */
function lowWalls(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  for (const line of AVENUE_WALLS.low) {
    b.mat(SURF.PLASTER, GREY).wallAlong(line, 0.3, 0, 0.8);
    b.mat(SURF.CONCRETE, COPING).wallAlong(line, 0.42, 0.8, 0.08);
    ctx.colliders.path('low', line, 0.36, 0, 0.92);
    ctx.thin.path('fence', line, 0.36, 0, 4);
    ctx.shade.skirt(line, 0.7, 0.35, 0.075, false);
  }
  for (const [a, e] of [SIDE_MOUTHS.east, SIDE_MOUTHS.west]) {
    // two booms that meet in the middle, each from its post at the side
    const m: P2 = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const by = (p: P2, d: number): P2 => [p[0] + ((e[0] - a[0]) / l) * d, p[1] + ((e[1] - a[1]) / l) * d];
    boom(b, by(a, 0.3), by(m, -0.15));
    boom(b, by(e, -0.3), by(m, 0.15));
    ctx.colliders.path('low', [a, e], 0.36, 0, 1.15);
    ctx.thin.path('fence', [a, e], 0.36, 0, 4);
  }
}

/** The two raised beds between the avenue and the hospital's yards: a low grey wall round a hedge towards the junction, round a lawn under the palms towards the gate */
function yardBeds(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const g = ctx.chunks.ground;
  for (const kind of ['hedge', 'palms'] as const) {
    const [z0, z1] = YARD_BEDS[kind];
    const n = Math.round((z1 - z0) / 3.2);
    const side = (off: number) => Array.from({ length: n + 1 }, (_, i) => besideAvenue(z0 + ((z1 - z0) * i) / n, -off));
    const [near, far] = [side(SECTION.walk + 0.15), side(SECTION.bed)];
    const edge = [...near, ...[...far].reverse()];
    b.mat(SURF.PLASTER, GREY).wallAlong(edge, 0.3, 0, 0.62, true);
    b.mat(SURF.CONCRETE, COPING).wallAlong(edge, 0.4, 0.62, 0.07, true);
    g.mat(SURF.GRASS, '#6f9636').poly(edge, 0.56);
    ctx.shade.skirt(edge, 0.7, 0.35, 0.075);
    for (let i = 0; i < n; i++) ctx.colliders.prism('low', convex([near[i], near[i + 1], far[i + 1], far[i]]), 0, 1.2);
    if (kind === 'hedge') {
      b.mat(SURF.LEAF, '#587f36');
      for (const [a, e] of [[z0 + 0.6, 70.9], [75.7, z1 - 0.6]]) b.wallAlong([besideAvenue(a, -5.3), besideAvenue((a + e) / 2, -5.3), besideAvenue(e, -5.3)], 0.5, 0.56, 0.6);
      for (const [z, c] of [[71.6, '#8a4a35'], [75.1, '#c9b83a'], [66.4, '#6f9a3a'], [80.6, '#8a4a35']] as const) bush(b, ...((p) => [p[0], 0.56, p[1]] as const)(besideAvenue(z, -6.5)), 0.42, 0.62, c);
    } else for (const [z, off, c] of [[120, 5.5, '#c9b83a'], [122.5, 6.6, '#6f9a3a'], [126, 5.4, '#8a4a35'], [129.6, 6.6, '#c9b83a'], [131.8, 5.6, '#6f9a3a']] as const) bush(b, ...((p) => [p[0], 0.56, p[1]] as const)(besideAvenue(z, -off)), 0.42, 0.6, c);
  }
}

/**
 * The Vinayagar Temple. What the satellite shows is as it is: a flat brown roof inside a white parapet, a small pale tower over the inner end, brick paving
 * before the door, a bed of bushes along the forecourt. Its front is not on any picture yet: cream walls and a plain pillared porch before a wooden door
 */
function temple(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const T = TEMPLE;
  const [w, l, y] = [T.x1 - T.x0, T.z1 - T.z0, T.floor];
  const [cx, back] = [(T.x0 + T.x1) / 2, -l + T.porch]; // the hall's length, to the porch
  const H = 3.5;
  ctx.chunks.ground.mat(SURF.PAVER, '#a5654f').poly([[T.x0 - 0.1, T.z1 + 0.2], [T.x1, T.z1 + 0.2], [-23, 166.2], [-31.6, 168.2], [-33.6, 165.2]], 0.061);
  b.push(cx, 0, T.z1, 0);
  b.mat(SURF.STONE, '#a9a49a').box(0, 0, -l / 2, w, y, l);
  const hall = -T.porch + back / 2;
  b.mat(SURF.PLASTER, '#efe5cd').box(0, y, hall, w - 0.5, H - y, -back, { top: false });
  b.mat(SURF.PLASTER, '#a8513c').box(0, y, hall, w - 0.42, 0.42, -back + 0.08, { top: false });
  // the porch: four round pillars under the one flat roof
  for (const x of [-4, -1.45, 1.45, 4]) {
    b.mat(SURF.PLASTER, '#a8513c').box(x, y, -0.5, 0.62, 0.42, 0.62);
    b.mat(SURF.PLASTER, '#f3ead6').cyl(x, y + 0.42, -0.5, 0.21, 0.19, H - y - 0.72, 8, { top: false }).box(x, H - 0.3, -0.5, 0.6, 0.3, 0.6, { top: false, bottom: true });
  }
  b.mat(SURF.PLASTER, '#f4f0e6').box(0, H, -l / 2, w + 0.5, 0.22, l + 0.5, { top: false, bottom: true });
  const r = (w + 0.3) / 2;
  b.wallAlong([[-r, 0.15], [r, 0.15], [r, -l - 0.15], [-r, -l - 0.15]], 0.22, H + 0.22, 0.5, true);
  b.mat(SURF.ROOF, '#7a5847').poly([[-r, 0.15], [r, 0.15], [r, -l - 0.15], [-r, -l - 0.15]], H + 0.26);
  // the door in its frame, a lamp each side, a garland over it
  const d = -T.porch;
  b.mat(SURF.STONE, '#8f8a80').box(0, y, d + 0.06, 2.5, 2.75, 0.2, { back: false });
  b.mat(SURF.GLOSS, '#4f2c1d');
  for (const s of [-1, 1]) pane(b, s * 0.44, y + 0.12, 0.84, 2.3, d + 0.17);
  b.mat(SURF.PAINT, '#c99a3a');
  for (const s of [-1, 1]) for (const k of [0.5, 1.2, 1.9]) disc(b, s * 0.44, y + k, 0, 0.09, d + 0.18, 6);
  b.mat(SURF.PAINT, '#e08a22');
  for (let i = 0; i < 7; i++) pane(b, -0.96 + i * 0.32, y + 2.5 - (i % 2 ? 0.04 : 0.14), 0.24, i % 2 ? 0.14 : 0.26, d + 0.19);
  b.mat(SURF.LAMP, '#ffdf9a');
  for (const s of [-1, 1]) b.box(s * 1.75, 2.15, d + 0.1, 0.2, 0.3, 0.2, { back: false, bottom: true });
  // the little tower over the shrine: pale steps, a round cap, its pot of brass
  const [tx, tz] = [T.tower[0] - cx, T.tower[1] - T.z1];
  let ty = H + 0.26;
  for (const [i, [s, h]] of ([[3.3, 0.95], [2.6, 0.75], [1.95, 0.62]] as const).entries()) {
    b.mat(SURF.PLASTER, i % 2 ? '#e2c98f' : '#ecd9a8').box(tx, ty, tz, s, h, s, { top: false });
    b.mat(SURF.PLASTER, '#f3e8c8').box(tx, ty + h, tz, s + 0.24, 0.12, s + 0.24, { bottom: true });
    ty += h + 0.12;
  }
  b.mat(SURF.PLASTER, '#ecd9a8').lathe(tx, tz, [[0.62, ty], [0.8, ty + 0.3], [0.62, ty + 0.66], [0.16, ty + 0.86]], 8);
  b.mat(SURF.GLOSS, '#c99a3a').lathe(tx, tz, [[0.08, ty + 0.84], [0.2, ty + 1.04], [0.05, ty + 1.22], [0, ty + 1.46]], 6);
  b.pop();
  ctx.colliders.box('low', cx, (T.z0 + T.z1) / 2, w, l, 0, y);
  ctx.colliders.box('building', cx, T.z1 + hall, w - 0.4, -back, 0, H + 0.7);
  ctx.colliders.box('building', cx, (T.z0 + T.z1) / 2, w + 0.5, l + 0.5, H, H + 0.7);
  for (const x of [-4, -1.45, 1.45, 4]) ctx.colliders.box('prop', cx + x, T.z1 - 0.5, 0.62, 0.62, 0, H);
  ctx.shade.skirt([[T.x0, T.z0], [T.x1, T.z0], [T.x1, T.z1], [T.x0, T.z1]], 1.2, 0.45, 0.075);

  const bed = TEMPLE_BED;
  b.mat(SURF.PLASTER, EDGE).wallAlong(bed, 0.24, 0, 0.3, true);
  ctx.chunks.ground.mat(SURF.EARTH, '#6f5a41').poly(bed, 0.24);
  for (let i = 0; i < 12; i++) bush(b, -34.2 + (i % 2) * 1.35, 0.22, 151.7 + i * 0.74, 0.62 + (i % 3) * 0.08, 0.95 + ((i * 5) % 4) * 0.12, ['#5c8236', '#6f9a3a', '#4f7a33', '#7d9a3c'][i % 4]);
  ctx.colliders.prism('low', convex(bed), 0, 1.35);
}

/** The planter with the tall palm before the gate's pier, the blue board that shows the way at the tip of the palms' lawn, a guard's cabin, two cars, two posters */
function things(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const I = GATE_ISLAND;
  const ring = circle(I.x, I.z, I.r, 10);
  b.mat(SURF.PLASTER, WHITE).wallAlong(ring, 0.26, 0, 0.55, true);
  b.mat(SURF.EARTH, '#6f5a41').poly(ring, 0.45);
  for (let i = 0; i < 5; i++) bush(b, I.x + Math.cos(i * 1.26) * 0.55, 0.44, I.z + Math.sin(i * 1.26) * 0.55, 0.4, 0.62, i % 2 ? '#7fae3c' : '#9ab53f');
  ctx.colliders.cyl('low', I.x, I.z, I.r + 0.13, 0, 1.15, 10);
  ctx.shade.skirt(ring, 0.6, 0.4, 0.075);

  const W = WAY_BOARD;
  const foot = circle(W.x, W.z, 1.05, 8);
  b.mat(SURF.CONCRETE, '#bdb8ac').wallAlong(foot, 0.24, 0, 0.26, true);
  b.mat(SURF.GRASS, '#6f9636').poly(foot, 0.2);
  b.push(W.x, 0, W.z, W.rot);
  b.mat(SURF.GLOSS, '#2f62ab').box(0, 0.3, 0, 1.3, 4.6, 0.18);
  b.pop();
  ctx.colliders.cyl('low', W.x, W.z, 1.17, 0, 0.9, 8);
  ctx.thin.cyl('prop', W.x, W.z, 0.6, 0, 4.9, 6);

  // a small cabin with a brown roof behind the wall
  b.push(-44.7, 0, 134.4, 0.35);
  b.mat(SURF.PLASTER, '#ded6c4').box(0, 0, 0, 2.9, 2.5, 2.7, { top: false });
  b.mat(SURF.ROOF, '#6d4f44').box(0, 2.5, 0, 3.5, 0.18, 3.3, { bottom: true });
  b.push(0, 0, 0, Math.PI / 2);
  b.mat(SURF.GLOSS, '#22282c');
  pane(b, 0, 1, 1.6, 1, 1.46);
  b.pop();
  b.pop();
  ctx.colliders.box('prop', -44.7, 134.4, 2.9, 2.7, 0, 2.7, 0.35);

  for (const [x, z, rot] of [[-44.9, 144, 0.05], [-45, 148.4, -0.04]]) {
    b.push(x, 0.05, z, rot);
    car(b, '#eceef0');
    b.pop();
    ctx.colliders.box('car', x, z, 1.5, 3.4, 0, 1.4, rot);
    ctx.shade.blob(x, z, 1.8, 0.5, 0.08, 8);
  }
  // posters on frames against the wall (what they say cannot be read in the drive-through)
  for (const [z, c, d] of [[143.9, '#4b64a8', '#8a6fb0'], [147.4, '#3fa0a8', '#c8553f']] as const) {
    b.push(-46.55, 0, z, Math.PI / 2);
    b.mat(SURF.PAINT, '#4a4f52').box(-1.1, 0, 0, 0.08, 1, 0.08).box(1.1, 0, 0, 0.08, 1, 0.08);
    b.mat(SURF.PAINT, '#eceae2').box(0, 0.95, 0, 2.7, 1.75, 0.08, { bottom: true });
    b.mat(SURF.PAINT, c);
    pane(b, 0, 1.4, 2.5, 1.2, 0.05);
    b.mat(SURF.PAINT, d);
    pane(b, -0.5, 1.6, 1.1, 0.7, 0.06);
    b.pop();
  }
}

/** Behind the low wall: a round brick floor among white curved walls and three-cornered beds, a small six-sided pond (the satellite) */
function sunkenGarden(g: GeoBuilder): void {
  const S = SUNKEN_GARDEN;
  const bow = (r: number, a0: number, a1: number, n: number) => circle(S.x, S.z, r, n, a0, a1);
  const ray = (a: number, r0: number, r1: number): P2[] => [r0, r1].map((r) => [S.x + Math.cos(a) * r, S.z + Math.sin(a) * r]);
  g.mat(SURF.GRASS, '#5f7f38').ring(S.x, S.z, 0, S.r + 2.6, 0.018, 18);
  g.mat(SURF.PAVER, '#9b7b63').ring(S.x, S.z, 0, S.r, 0.03, 22);
  g.mat(SURF.CONCRETE, '#b5a48f').ring(S.x, S.z, 3.4, 5.6, 0.034, 9, -0.9, 1.1);
  g.mat(SURF.PLASTER, WHITE);
  g.wallAlong(bow(S.r, -2.2, 1.5, 13), 0.3, 0, 0.7).wallAlong(bow(5.6, -1.3, -0.35, 5), 0.34, 0, 0.5).wallAlong(bow(5.6, 0.1, 1.1, 5), 0.34, 0, 0.5).wallAlong(bow(3.4, -0.8, 0.5, 5), 0.3, 0, 0.42);
  for (const a of [-1.35, -0.62, 0.12, 0.8, 1.45]) g.wallAlong(ray(a, a === 0.12 ? 3.4 : 5.6, S.r), 0.28, 0, 0.6);
  g.mat(SURF.GRASS, '#7d9a3c').ring(S.x, S.z, 5.8, S.r - 0.2, 0.4, 5, -0.6, 0.1).ring(S.x, S.z, 5.8, S.r - 0.2, 0.4, 5, 0.82, 1.42);
  g.mat(SURF.LEAF, '#5c8236').lathe(S.x - 2.8, S.z - 0.8, [[1.5, 0.05], [1.3, 0.7], [0.7, 1.1], [0, 1.2]], 8);
  const [px, pz, pr] = S.pond;
  const pond = circle(px, pz, pr, 6);
  g.mat(SURF.PLASTER, WHITE).wallAlong(pond, 0.3, 0, 0.45, true);
  g.mat(SURF.GLOSS, '#33504a').poly(pond, 0.32);
}

/** The college's garden over the avenue's wall (the satellite): `ROUND_GARDEN`, built from its bed towards the avenue */
function roundGarden(g: GeoBuilder): void {
  const R = ROUND_GARDEN;
  /** u from the bed's middle towards the avenue, v along it; the whole leans a little towards the gate */
  const p = (u: number, v: number): P2 => [R.x - u, R.z + v + u * 0.12];
  const bow = (r: number, a0: number, a1: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return p(Math.cos(a) * r, Math.sin(a) * r); });
  g.mat(SURF.GRASS, '#6b8a3a').ring(R.x - 7, R.z + 1, 0, 17.4, 0.02, 22);
  // the fan of lawns, one dark, one light, each a low step up behind a white edge
  for (const [a0, a1, r1, c] of [[-0.42, -0.06, 22, '#466a35'], [-0.06, 0.3, 23, '#7dae4a'], [0.3, 0.56, 21, '#527838']] as const) {
    g.mat(SURF.GRASS, c).poly([...bow(15.6, a0, a1, 4), ...bow(r1, a0, a1, 6).reverse()], 0.1);
    g.mat(SURF.PLASTER, EDGE).wallAlong(bow(r1, a0, a1, 6), 0.24, 0, 0.22);
  }
  // brick round the bed, widening towards the seats
  const brick = '#a8705c';
  g.mat(SURF.PAVER, brick).ring(R.x, R.z, R.r - 0.1, R.r + 3.2, 0.036, 20).poly([p(3, -4.4), ...bow(15.4, -0.42, 0.56, 7), p(3, 4.8)], 0.0385);
  g.mat(SURF.PLASTER, WHITE).wallAlong(circle(R.x, R.z, R.r, 14), 0.26, 0, 0.45, true);
  g.mat(SURF.LEAF, '#5c8236').lathe(R.x, R.z, [[R.r - 0.3, 0.3], [R.r - 0.6, 0.8], [1.9, 1.1], [0, 1.25]], 9);
  g.mat(SURF.PLASTER, WHITE).wallAlong([p(3.4, -4.6), p(14.2, -6.4)], 0.26, 0, 0.6).wallAlong([p(3.4, 5), p(13.4, 8.6)], 0.26, 0, 0.6);
  // the seats: three rows in two blocks, a way through between them
  for (const [a0, a1] of [[-0.42, -0.08], [0.1, 0.54]]) for (let k = 0; k < 3; k++) {
    g.mat(SURF.PAVER, '#8d5c4c').poly([...bow(11.8 + k * 1.25, a0, a1, 4), ...bow(13.05 + k * 1.25, a0, a1, 4).reverse()], 0.28 * (k + 1));
    g.mat(SURF.PLASTER, EDGE).wallAlong(bow(11.8 + k * 1.25, a0, a1, 4), 0.14, 0, 0.28 * (k + 1) + 0.02);
  }
}
