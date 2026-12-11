import { SURF, type GeoBuilder, type P2 } from '../geo';
import {
  APJ_SPACE_SPEC, APJ_TERRACE, APJ_WEDGE, COURTYARD_SPEC, PARK_SPEC, RIGHT_FRONT_SEGMENTS, STRIPED_LAWN, splinePoints,
} from '../layout';
import type { CampusContext } from './context';
import { circle } from './terrain';

const STONE = '#8d9092';
const STONE_DARK = '#74787a';

/** Seated Buddha in carved grey stone, facing +Z. ~3.4 units tall including the lotus */
function buddha(b: GeoBuilder, x: number, y: number, z: number, s: number): void {
  b.push(x, y, z, 0, s);
  // Lotus throne
  b.mat(SURF.CONCRETE, STONE_DARK).lathe(0, 0, [[1.25, 0], [1.34, 0.1], [1.2, 0.2], [1.02, 0.28], [1.16, 0.42], [1.3, 0.54], [1.16, 0.6], [0, 0.6]], 20, 1, 0.86);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.push(Math.cos(a) * 1.16, 0.4, Math.sin(a) * 1.0, Math.PI / 2 - a);
    b.mat(SURF.CONCRETE, STONE).quad([-0.24, -0.1, 0.05], [0.24, -0.1, 0.05], [0.1, 0.22, 0.2], [-0.1, 0.22, 0.2]);
    b.pop();
  }
  b.mat(SURF.CONCRETE, STONE);
  // Crossed legs under the robe
  b.ellipsoid(0, 0.82, 0.1, 1.02, 0.27, 0.66, 14, 6);
  b.ellipsoid(-0.72, 0.82, 0.24, 0.42, 0.24, 0.46, 9, 5);
  b.ellipsoid(0.72, 0.82, 0.24, 0.42, 0.24, 0.46, 9, 5);
  b.ellipsoid(0.1, 0.94, 0.56, 0.44, 0.1, 0.16, 8, 4);
  // Torso: broad shoulders, narrow waist
  b.lathe(0, -0.06, [[0.56, 0.78], [0.5, 1.0], [0.47, 1.22], [0.56, 1.5], [0.66, 1.74], [0.6, 1.9], [0.36, 2.02], [0.17, 2.08], [0.16, 2.22]], 14, 1, 0.64);
  // Robe fold from the left shoulder
  b.mat(SURF.CONCRETE, STONE_DARK);
  b.bar([-0.5, 1.86, 0.18], [0.42, 1.1, 0.34], 0.11, 4);
  b.mat(SURF.CONCRETE, STONE);
  // Arms resting in the lap
  for (const k of [-1, 1]) {
    b.bar([k * 0.62, 1.78, -0.04], [k * 0.8, 1.2, 0.08], 0.3, 7);
    b.bar([k * 0.8, 1.24, 0.06], [k * 0.16, 1.02, 0.52], 0.24, 7);
    b.ellipsoid(k * 0.64, 1.78, -0.05, 0.2, 0.2, 0.2, 8, 4);
    b.ellipsoid(k * 0.8, 1.2, 0.07, 0.15, 0.15, 0.15, 7, 4);
  }
  b.ellipsoid(0, 1.04, 0.54, 0.26, 0.09, 0.14, 8, 4);
  // Head, ears, curled hair and ushnisha
  b.ellipsoid(0, 2.46, 0.03, 0.285, 0.345, 0.3, 12, 8);
  b.bar([0, 2.42, 0.31], [0, 2.52, 0.3], 0.07, 4);
  for (const k of [-1, 1]) b.ellipsoid(k * 0.29, 2.38, 0, 0.045, 0.17, 0.08, 6, 4);
  b.mat(SURF.CONCRETE, '#5d6264').ellipsoid(0, 2.58, -0.05, 0.315, 0.29, 0.31, 12, 6);
  b.ellipsoid(0, 2.88, -0.05, 0.15, 0.14, 0.15, 8, 5);
  b.pop();
}

export function buildCourtyard(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const C = COURTYARD_SPEC;

  // Concentric planter: pale curb, lawn, raised drum with the Buddha
  b.mat(SURF.CONCRETE, '#d8d2c4');
  b.cyl(0, 0, 0, C.curbRadius, C.curbRadius, C.curbH, 40, { top: false });
  b.ring(0, 0, C.lawnRadius, C.curbRadius, C.curbH, 40);
  b.mat(SURF.GRASS, '#7d9a3c').ring(0, 0, C.discRadius, C.lawnRadius, C.curbH - 0.06, 32);
  b.mat(SURF.CONCRETE, '#c9c3b6').cyl(0, 0, 0, C.discRadius, C.discRadius, C.discH, 32, { top: false });
  b.mat(SURF.CONCRETE, '#9d9992').ring(0, 0, 0, C.discRadius, C.discH, 32);
  b.mat(SURF.CONCRETE, '#bcb6aa').lathe(0, 0, [[1.75, C.discH], [1.75, C.discH + 0.3], [1.6, C.discH + 0.38], [0, C.discH + 0.38]], 24);
  buddha(b, 0, C.discH + 0.38, 0, 0.98);
  ctx.colliders.cyl('low', 0, 0, C.curbRadius, 0, 1.3, 20);
  ctx.colliders.cyl('prop', 0, 0, 1.7, 0, 4.4, 10);
  ctx.shade.blob(0, 0, C.curbRadius + 1.0, 0.4, 0.1, 18);
  ctx.shade.blob(0, 0, 2.4, 0.55, C.discH + 0.02, 16);

  // ---- APJ Space: terracotta terrace, round tan plaza, dark crescent steps
  const A = APJ_SPACE_SPEC;
  const [px, , pz] = A.secondPlazaCenter;
  b.mat(SURF.BRICK, '#b3664d').poly(APJ_TERRACE, 0.07);
  b.mat(SURF.CONCRETE, '#ddd7ca').ring(px, pz, A.secondPlazaRadius, A.secondPlazaRadius + 0.35, 0.1, 36);
  b.mat(SURF.BRICK, '#cfa27c').ring(px, pz, 0, A.secondPlazaRadius, 0.095, 36);
  b.mat(SURF.CONCRETE, '#3e4146').ring(px, pz, 0, 1.25, 0.112, 24);
  b.mat(SURF.CONCRETE, '#ddd7ca').ring(px, pz, 1.25, 1.45, 0.114, 24);
  const treads = 3;
  const dr = (A.stepsOuterRadius - A.secondPlazaRadius - 0.35) / treads;
  for (let i = 0; i < treads; i++) {
    const r0 = A.secondPlazaRadius + 0.35 + dr * i;
    const h = 0.16 * (i + 1);
    b.mat(SURF.CONCRETE, '#54575c');
    b.cyl(px, i * 0.16, pz, r0, r0, 0.16, 18, { top: false, inside: true, a0: A.stepsA0, a1: A.stepsA1 });
    b.mat(SURF.CONCRETE, '#686b70').ring(px, pz, r0, r0 + dr, h, 18, A.stepsA0, A.stepsA1);
    ctx.colliders.prism('low', [...circle(px, pz, r0, 9, A.stepsA0, A.stepsA1), ...circle(px, pz, A.stepsOuterRadius, 9, A.stepsA0, A.stepsA1).reverse()], 0, h);
  }
  b.mat(SURF.CONCRETE, '#d8d2c4').cyl(px, 0, pz, A.stepsOuterRadius, A.stepsOuterRadius, 0.48, 18, { top: false, a0: A.stepsA0, a1: A.stepsA1 });
  for (const a of [A.stepsA0, A.stepsA1]) {
    const p = (r: number): P2 => [px + Math.cos(a) * r, pz + Math.sin(a) * r];
    b.wallAlong([p(A.secondPlazaRadius + 0.4), p(A.stepsOuterRadius)], 0.3, 0, 0.6);
  }

  // White-kerbed wedge planter
  b.mat(SURF.PLASTER, '#ece8de').wallAlong(APJ_WEDGE, 0.3, 0, 0.5, true);
  b.mat(SURF.GRASS, '#7d9a3c').poly(APJ_WEDGE, 0.42);
  ctx.colliders.prism('low', APJ_WEDGE, 0, 1.0);

  // Granite plinth steps run along the foot of the right wing
  const foot: P2[] = [RIGHT_FRONT_SEGMENTS.white.a, RIGHT_FRONT_SEGMENTS.white.b, ...RIGHT_FRONT_SEGMENTS.bays.map((s) => s.b)];
  b.mat(SURF.CONCRETE, '#8b857c').wallAlong(foot.map(([x, z]): P2 => [x - 0.12, z + 0.55]), 1.3, 0, 0.16);

  // Lawn with mown diagonal stripes of white gravel, hedge on the fence side
  b.mat(SURF.GRASS, '#7a9a3a').poly(STRIPED_LAWN, 0.06);
  b.mat(SURF.CONCRETE, '#dcd8cc').wallAlong(STRIPED_LAWN, 0.2, 0, 0.14, true);
  b.mat(SURF.CONCRETE, '#e6e1d5');
  for (let x = 21; x < 45; x += 2.9) b.ribbon([[x, 9.0 - Math.max(0, x - 30) * 0.12], [x + 3.2, 3.4]], 0.34, 0.072);

  // ---- Central park: bronze figure on a round plinth, flower beds
  const [sx, , sz] = PARK_SPEC.statue;
  b.mat(SURF.CONCRETE, '#c4bcab').cyl(sx, 0, sz, 2.7, 2.7, 0.45, 24, { top: false });
  b.ring(sx, sz, 2.4, 2.7, 0.45, 24);
  b.mat(SURF.LEAF, '#b04a3c').ring(sx, sz, 1.1, 2.4, 0.42, 20);
  b.mat(SURF.STONE, '#8a8f93').lathe(sx, sz, [[1.1, 0.3], [1.1, 0.75], [0.85, 0.85], [0.8, 2.0], [0.95, 2.12], [0.95, 2.25], [0, 2.25]], 12);
  const BRONZE = '#6b5233';
  b.push(sx, 2.25, sz, Math.PI);
  b.mat(SURF.GLOSS, BRONZE).lathe(0, 0, [[0.36, 0], [0.3, 0.7], [0.27, 1.0], [0.34, 1.35], [0.3, 1.55], [0.1, 1.62], [0.09, 1.72]], 10, 1, 0.75);
  b.ellipsoid(0, 1.88, 0.01, 0.15, 0.19, 0.17, 8, 6);
  b.bar([0.32, 1.48, 0], [0.42, 1.0, 0.1], 0.15, 5);
  b.bar([-0.32, 1.48, 0], [-0.5, 1.75, 0.28], 0.15, 5);
  b.pop();
  ctx.colliders.cyl('low', sx, sz, 2.7, 0, 1.3, 14);
  ctx.colliders.cyl('prop', sx, sz, 1.0, 0, 4.2, 8);
  ctx.shade.blob(sx, sz, 3.7, 0.45, 0.08, 14);
  PARK_SPEC.flowerBeds.forEach(([x, z, r], i) => {
    b.mat(SURF.CONCRETE, '#d8d2c4').cyl(x, 0, z, r, r, 0.22, 14, { top: false });
    b.ring(x, z, r - 0.2, r, 0.22, 14);
    b.mat(SURF.LEAF, ['#c8503e', '#d9a136', '#b8486a', '#d46a38'][i % 4]).lathe(x, z, [[r - 0.2, 0.18], [r * 0.62, 0.42], [0, 0.52]], 12);
    b.mat(SURF.LEAF, '#577a2c').lathe(x, z, [[r * 0.36, 0.42], [r * 0.3, 0.8], [0, 0.95]], 8);
    ctx.colliders.cyl('low', x, z, r, 0, 1.0, 10);
    ctx.paved.push(circle(x, z, r + 0.3, 10));
  });
  ctx.pave(STRIPED_LAWN);
  void splinePoints;
}
