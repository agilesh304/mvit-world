import { SURF, type ColliderTag, type GeoBuilder, type P2 } from '../geo';
import { AVENUE_WALLS, COLLEGE, PLAZA, SECTION, atCollege, avenueSide } from '../south/avenue';
import type { CampusContext } from './context';
import { arcRoof, arcSheet, arch, pane, potted } from './southKit';
import { circle } from './terrain';

/** From the photos at the fountain (2014): rose-brown panels, blue glass, a white portico with columns in threes */
const TAUPE = '#b7a39e';
const ROSE = '#a47f78';
const BLUE = '#2f86d8';
const WHITE = '#f3f0e8';
const DARK = '#2a2624';

/**
 * The front of SMVMCH, the medical college, over its plaza with the fountain. You can walk from the avenue across the plaza and up under the portico;
 * the doors are shut. Its name over them is in the signs' mesh (southSigns.ts). In the front's own frame: +x south along it, +z out to the avenue
 */
export function collegeFront(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const { half: L } = COLLEGE;
  const solid = (tag: ColliderTag, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => {
    const [x, z] = atCollege((x0 + x1) / 2, (z0 + z1) / 2);
    ctx.colliders.box(tag, x, z, x1 - x0, z1 - z0, y0, y1, COLLEGE.rot);
  };
  const windows = (list: ReadonlyArray<readonly [number, number, number, number]>, z: number) => { b.mat(SURF.GLOSS, DARK); for (const [x, y, w, h] of list) pane(b, x, y, w, h, z); };

  b.push(COLLEGE.x, 0, COLLEGE.z, COLLEGE.rot);
  // ---- The middle: panels up to a stepped parapet with a round head, and under it the blue window in a deep round reveal
  b.mat(SURF.PANEL, TAUPE, 1.15);
  pane(b, 0, 0, L * 2, 11.9, 0.12);
  b.box(0, 11.9, -0.15, 13, 1.1, 0.54);
  arcSheet(b, -3.1, 3.1, () => 13, (x) => 13 + Math.sqrt(Math.max(0, 9.61 - x * x)) * 0.72, 0.12, 10);
  arcRoof(b, arch(0, 13, 3.1, 10, 0.72), -0.42, 0.12);
  b.mat(SURF.PLASTER, '#d3c6c0');
  arcSheet(b, -1.95, 1.95, () => 8.1, (x) => 11.1 + Math.sqrt(Math.max(0, 3.8 - x * x)), 0.16, 10);
  b.mat(SURF.CURTAIN, BLUE, 51);
  arcSheet(b, -1.35, 1.35, () => 8.1, (x) => 11.1 + Math.sqrt(Math.max(0, 1.82 - x * x)), 0.2, 8);
  windows([[-5, 8.5, 1.5, 1], [5, 8.5, 1.5, 1], [-7.4, 5.7, 1.3, 1.1], [7.4, 5.7, 1.3, 1.1], [-7.4, 8.5, 1.1, 1], [7.4, 8.5, 1.1, 1]], 0.16);

  // ---- The two wings, a little forward, under their curved grey roofs
  for (const s of [-1, 1]) {
    const m = s * 12.8;
    const [w, out] = [8.4, 1.7];
    const eave = (x: number) => 11.6 + 1.75 * Math.cos(((x - m) * s + 0.9) * 0.27); // off its middle, higher towards the outer end
    b.mat(SURF.PANEL, TAUPE, 1.05);
    pane(b, m, 0, w, 11.2, out);
    arcSheet(b, m - w / 2, m + w / 2, () => 11.2, eave, out, 6);
    b.mat(SURF.PANEL, ROSE, 1.05).box(m, 0, out / 2, w, 12, out - 0.02, { front: false, back: false, top: false });
    // the blue glass under the roof, coming down in the middle; portholes either side of it
    b.mat(SURF.CURTAIN, BLUE, 53 + s);
    arcSheet(b, m - w / 2 + 0.5, m + w / 2 - 0.5, () => 10, (x) => eave(x) - 0.5, out + 0.04, 6);
    pane(b, m, 7.5, 1.7, 2.5, out + 0.04);
    b.mat(SURF.GLOSS, '#1f3a5c');
    for (const k of [-2.5, 2.5]) arcSheet(b, m + k - 0.42, m + k + 0.42, (x) => 8.8 - Math.sqrt(Math.max(0, 0.1764 - (x - m - k) ** 2)), (x) => 8.8 + Math.sqrt(Math.max(0, 0.1764 - (x - m - k) ** 2)), out + 0.04, 8);
    windows([-2.6, 0, 2.6].flatMap((k) => [[m + k, 5.5, 1.2, 0.95], [m + k, 3.1, 1.2, 0.95], [m + k, 0.35, 1.25, 1.9]] as const), out + 0.04);
    b.mat(SURF.PLASTER, '#c9bcb4');
    for (const y of [6.65, 4.25]) b.box(m, y, out + 0.2, 2, 0.5, 0.4, { back: false, bottom: true });
    // the strip of blue glass down the outer corner
    b.mat(SURF.CURTAIN, '#4aa4e4', 57 + s);
    pane(b, s * (L - 0.45), 0.9, 0.9, 9.6, out + 0.07);
    b.mat(SURF.PLASTER, '#bdb9b0');
    const line = Array.from({ length: 7 }, (_, i): P2 => { const x = m - w / 2 - 0.6 + ((w + 1.2) * i) / 6; return [x, eave(x) + 0.12]; });
    arcRoof(b, line, -0.6, out + 0.9);
    arcRoof(b, line.map(([x, y]) => [x, y - 0.26] as const), -0.6, out + 0.9, true);
    arcSheet(b, line[0][0], line[6][0], (x) => eave(x) - 0.14, (x) => eave(x) + 0.12, out + 0.9, 6);
    solid('building', m - w / 2, m + w / 2, 0, out, 0, 12);
  }

  portico(ctx, solid);
  b.pop();
  plaza(ctx);
}

/** The white portico: three bays, a barrel vault over the middle one, a pediment with a swept top, columns in threes and pairs */
function portico(ctx: CampusContext, solid: (tag: ColliderTag, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => void): void {
  const b = ctx.chunks.neighboursSouth;
  const P = COLLEGE.porch;
  const [FLOOR, HEAD, TOP, r] = [0.32, 3.9, 5, 2];
  // the floor and the step up to it
  b.mat(SURF.CONCRETE, '#e6e1d6').box(0, 0, (P + 0.5) / 2, 17, FLOOR, P + 0.5, { back: false }).box(0, 0, P + 0.75, 17, FLOOR / 2, 0.5, { back: false });
  solid('low', -8.5, 8.5, 0, P + 0.5, 0, FLOOR);
  solid('low', -8.5, 8.5, P + 0.4, P + 1, 0, FLOOR / 2);
  // the beams over the side bays, with a cornice
  for (const s of [-1, 1]) {
    b.mat(SURF.PLASTER, WHITE).box(s * (r + 8.2) / 2, HEAD, P / 2, 8.2 - r, TOP - HEAD, P, { back: false, bottom: true });
    b.mat(SURF.PLASTER, '#e2d9c8').box(s * (r + 8.4) / 2, TOP, P / 2, 8.4 - r, 0.14, P + 0.3, { back: false });
  }
  // the vault, and the pediment over its mouth
  const round = arch(0, HEAD, r, 10);
  b.mat(SURF.PLASTER, '#e3dac6');
  arcRoof(b, round, 0.1, P, true);
  const swept = (x: number) => 5.5 + 1.75 * Math.cos(Math.min(1, Math.abs(x) / 4.4) * Math.PI * 0.5) ** 1.3;
  b.mat(SURF.PLASTER, WHITE);
  arcSheet(b, -4.4, 4.4, (x) => (Math.abs(x) < r ? HEAD + Math.sqrt(r * r - x * x) : TOP), swept, P + 0.06, 22);
  const top = Array.from({ length: 13 }, (_, i): P2 => { const x = -4.4 + (8.8 * i) / 12; return [x, swept(x)]; });
  b.mat(SURF.PLASTER, '#e2d9c8');
  arcRoof(b, top, P - 0.5, P + 0.22);
  arcSheet(b, -4.4, 4.4, (x) => swept(x) - 0.14, swept, P + 0.22, 12);
  b.box(0, swept(0) - 0.05, P, 0.5, 0.3, 0.5);
  solid('building', -8.2, 8.2, 0, P, HEAD, TOP + 0.2);
  // columns: a block, a shaft, a head
  const at: P2[] = [];
  for (const s of [-1, 1]) for (const x of [2.45, 3.1, 3.75, 7.15, 7.8]) at.push([s * x, P - 0.45]);
  for (const s of [-1, 1]) for (const x of [2.45, 7.8]) at.push([s * x, 1]);
  for (const [x, z] of at) {
    b.mat(SURF.PLASTER, WHITE).box(x, FLOOR, z, 0.5, 0.36, 0.5).box(x, HEAD - 0.26, z, 0.52, 0.26, 0.52, { top: false, bottom: true });
    b.cyl(x, FLOOR + 0.36, z, 0.2, 0.165, HEAD - FLOOR - 0.62, 8, { top: false });
  }
  for (const s of [-1, 1]) {
    solid('prop', s > 0 ? 2.2 : -4, s > 0 ? 4 : -2.2, P - 0.72, P - 0.18, 0, HEAD);
    solid('prop', s > 0 ? 6.9 : -8.06, s > 0 ? 8.06 : -6.9, P - 0.72, P - 0.18, 0, HEAD);
    for (const x of [2.45, 7.8]) ctx.colliders.cyl('prop', ...atCollege(s * x, 1), 0.27, 0, HEAD, 6);
    // a low white wall closes each side bay, crotons on it
    b.mat(SURF.PLASTER, WHITE).box(s * 5.45, FLOOR, P - 0.45, 2.9, 0.42, 0.34);
    solid('low', s > 0 ? 4 : -6.9, s > 0 ? 6.9 : -4, P - 0.65, P - 0.25, 0, FLOOR + 1.3);
    for (const [i, x] of [4.6, 5.45, 6.3].entries()) potted(b, s * x, P - 0.45, i + (s > 0 ? 1 : 0), FLOOR + 0.42);
  }
  // the doors: dark glass between white panels
  b.mat(SURF.CURTAIN, '#ffffff', 61);
  pane(b, 0, FLOOR, 3.5, 2.75, 0.2);
  b.mat(SURF.PLASTER, WHITE);
  for (const s of [-1, 1]) b.box(s * 1.95, FLOOR, 0.24, 0.4, 3.4, 0.26, { back: false });
  b.mat(SURF.GLOSS, DARK);
  for (const s of [-1, 1]) for (const x of [4.3, 6.4]) pane(b, s * x, FLOOR + 0.1, 0.9, 2.3, 0.16);
}

/** The plaza: beige pavers, the fountain with its black granite rim, white planters with angles to them, pots of crotons, a canteen's counter */
function plaza(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const g = ctx.chunks.ground;
  const { z0, z1, fountain: F, octagons } = PLAZA;
  const floor: P2[] = [...avenueSide(SECTION.path[1] - 0.1, z0 + 0.1, z1 - 0.1, 7), [0, z1], [0, z0]];
  g.mat(SURF.PAVER, '#cdb48c').poly(floor, 0.044);
  ctx.pave(floor);

  // ---- The fountain: white outside, a broad black rim, pale tiles down to the water, a blue ring with its nozzles and the jets from them
  const { x, z, r } = F;
  b.mat(SURF.PLASTER, WHITE).cyl(x, 0, z, r, r, 0.44, 20, { top: false });
  b.mat(SURF.GLOSS, '#1f2124', 1).ring(x, z, r - 0.72, r + 0.06, 0.45, 20).cyl(x, 0.38, z, r + 0.06, r + 0.06, 0.07, 20, { top: false });
  b.mat(SURF.PLASTER, '#dfe3e2').cyl(x, 0.08, z, r - 0.72, r - 0.72, 0.37, 20, { top: false, inside: true });
  b.mat(SURF.GLOSS, '#5e9c9c').ring(x, z, 0, r - 0.72, 0.2, 20);
  const JETS = 8;
  const turn = (i: number, d: number, y: number) => { const a = (i / JETS) * Math.PI * 2 + 0.2; return [x + Math.cos(a) * d, y, z + Math.sin(a) * d] as const; };
  b.mat(SURF.PAINT, '#2a62b8');
  for (let i = 0; i < JETS; i++) b.bar(turn(i, 0.95, 0.5), turn(i + 1, 0.95, 0.5), 0.07, 4).cyl(turn(i, 0.95, 0)[0], 0.44, turn(i, 0.95, 0)[2], 0.05, 0.12, 0.22, 5);
  b.mat(SURF.PAINT, '#eaf5f7');
  for (let i = 0; i < JETS; i++) {
    const arc = [0, 0.25, 0.5, 0.75, 1].map((t) => turn(i, 0.95 - t * 0.7, 0.64 + 3.3 * t * (1 - t) + 0.2 * (1 - t) - 0.38 * t));
    for (let k = 0; k < arc.length - 1; k++) b.bar(arc[k], arc[k + 1], 0.055 - k * 0.006, 3);
  }
  for (const [dx, dz, h] of [[0, 0, 1.7], [0.12, 0.05, 1.45], [-0.1, 0.09, 1.4], [0.02, -0.13, 1.5]]) b.cyl(x + dx, 0.2, z + dz, 0.05, 0.015, h, 4, { top: false });
  ctx.colliders.cyl('water', x, z, r + 0.06, 0, 1.1, 14);
  ctx.shade.skirt(circle(x, z, r, 16), 0.7, 0.45, 0.075);

  // ---- The eight-cornered planters in a row with it
  octagons.forEach(([ox, oz, or], i) => {
    const ring = circle(ox, oz, or, 8, Math.PI / 8, Math.PI * 2.125);
    b.mat(SURF.PLASTER, WHITE).wallAlong(ring, 0.26, 0, 0.5, true);
    b.mat(SURF.EARTH, '#7a5c40').poly(ring, 0.36);
    b.mat(SURF.LEAF, i % 2 ? '#6f8f3a' : '#5c8236').lathe(ox, oz, [[or - 0.25, 0.36], [or - 0.35, 0.8], [or * 0.55, 1.05], [0, 1.1]], 8);
    ctx.colliders.cyl('low', ox, oz, or + 0.12, 0, 1.3, 8);
    ctx.shade.skirt(ring, 0.6, 0.4, 0.075);
  });

  // ---- Two white planters that open like arms before the portico, and pots round the fountain
  for (const s of [-1, 1]) {
    const arm: P2[] = [[-7.6, 83 + s * 4.6], [-10.2, 83 + s * 5.4], [-12, 83 + s * 8.4], [-10.2, 83 + s * 9.6], [-7.6, 83 + s * 9.2]];
    b.mat(SURF.PLASTER, WHITE).wallAlong(arm, 0.24, 0, 0.55, true);
    b.mat(SURF.GRASS, '#6f9636').poly(arm, 0.42);
    b.mat(SURF.LEAF, '#c0932c').cyl(-9.6, 0.42, 83 + s * 7.4, 0.5, 0.75, 0.5, 6);
    b.mat(SURF.LEAF, '#a83c2f').cyl(-8.7, 0.42, 83 + s * 6.1, 0.4, 0.6, 0.55, 6);
    ctx.colliders.prism('low', s > 0 ? arm : [...arm].reverse(), 0, 1);
    ctx.shade.skirt(arm, 0.6, 0.4, 0.075);
  }
  [[-13.4, 80.6], [-13.4, 85.4], [-20.9, 80.4], [-20.9, 85.6], [-14, 88.4], [-13.8, 77.6]].forEach(([px, pz], i) => {
    potted(b, px, pz, i, 0.05);
    ctx.colliders.cyl('prop', px, pz, 0.26, 0, 1.2, 6);
  });
  // low white planters on the avenue's side: you come in by the fountain, or at the south end
  for (const [a, e] of [[z0 + 0.6, 78.6], [88, 95]] as const) {
    const path = avenueSide(SECTION.wall, a, e, 3.5);
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.5, 0, 0.46);
    b.mat(SURF.LEAF, '#7d9a37').wallAlong(path, 0.36, 0.46, 0.36);
    ctx.colliders.path('low', path, 0.5, 0, 0.85);
    ctx.shade.skirt(path, 0.6, 0.35, 0.065, false);
  }
  // the hedges at its two ends
  for (const path of AVENUE_WALLS.hedges) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.6, 0, 0.6);
    b.mat(SURF.LEAF, '#587f36').wallAlong(path, 0.46, 0.6, 0.6);
    ctx.colliders.path('low', path, 0.6, 0, 1.2);
    ctx.thin.path('fence', path, 0.6, 0, 4);
    ctx.shade.skirt(path, 0.8, 0.35, 0.065, false);
  }
  canteen(b, ctx);
}

/** Nandhni Canteen, the low yellow-roofed place at the plaza's south end: a counter under an awning */
function canteen(b: GeoBuilder, ctx: CampusContext): void {
  const [x, z, w, d] = [-4.2, 103.9, 8.4, 5.6];
  b.push(x, 0, z, Math.PI);
  const f = d / 2;
  b.mat(SURF.PLASTER, '#efe3c4').box(0, 0, 0, w, 3.2, d, { top: false });
  b.mat(SURF.RIBBED, '#d9b34a').hipRoof(0, 3.2, 0, w + 0.9, d + 0.9, 0.9);
  b.mat(SURF.PAINT, '#33302b');
  pane(b, 0, 0.95, w - 1.8, 1.25, f + 0.02);
  b.mat(SURF.PLASTER, '#b85a3c').box(0, 0.86, f + 0.16, w - 1.4, 0.1, 0.36, { back: false, bottom: true });
  b.mat(SURF.PAINT, '#d9b34a').quad([-w / 2, 2.2, f + 1.1], [w / 2, 2.2, f + 1.1], [w / 2, 2.42, f], [-w / 2, 2.42, f]).quad([w / 2, 2.18, f + 1.1], [-w / 2, 2.18, f + 1.1], [-w / 2, 2.4, f], [w / 2, 2.4, f]);
  ['#c0392b', '#2f7fb5', '#e0b030', '#5a9a4a'].forEach((c, i) => { b.mat(SURF.PAINT, c); pane(b, -2.4 + i * 1.6, 1.0, 0.9, 0.5, f + 0.05); });
  b.pop();
  ctx.colliders.box('building', x, z, w, d, 0, 4);
  ctx.shade.skirt([[x - w / 2, z - f], [x + w / 2, z - f], [x + w / 2, z + f], [x - w / 2, z + f]], 0.9, 0.45, 0.06);
}
