import * as THREE from 'three';
import { SURF, type P2, type P3 } from '../geo';
import { COMPOUND_WALL_PATHS, ENTRANCE_ARCH_SPEC, GAZEBO_SPEC } from '../layout';
import type { CampusContext } from './context';
import { circle } from './terrain';

const SLATE = '#59636b';
const CRIMSON = '#94152f';
const STEEL = '#2b3034';

/** Where the steel lettering sits: centre, size and tilt of the plate on the stacked-slate wall */
export const SIGN_WALL = { x: 8.0, z: 13.75, width: 7.4, height: 2.3, depth: 0.55 };

export function buildGate(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const G = ENTRANCE_ARCH_SPEC;
  const z = G.position[2];
  const post = (G.width - G.opening) / 2;
  const half = G.width / 2;
  const H = G.height;
  const D = 1.25;

  // Slate composite-panel portal with a crimson reveal
  b.mat(SURF.GLOSS, SLATE);
  for (const s of [-1, 1]) b.box(s * (half - post / 2), 0, z, post, H, D, { top: false });
  b.box(0, H - 0.95, z, G.width + 0.5, 0.95, D + 0.3, { bottom: true });
  b.mat(SURF.PAINT, CRIMSON);
  for (const s of [-1, 1]) b.box(s * (G.opening / 2 - 0.06), 0, z, 0.14, H - 0.95, D + 0.12, { top: false });
  b.box(0, H - 1.08, z, G.opening, 0.14, D + 0.12, { bottom: true, top: false, left: false, right: false });
  b.mat(SURF.PAINT, '#cfd5d8').box(0, H - 0.3, z, G.width + 0.56, 0.05, D + 0.36);
  for (const s of [-1, 1]) ctx.colliders.box('gate', s * (half - post / 2), z, post, D, 0, H);
  ctx.colliders.box('gate', 0, z, G.width, D, H - 1.1, H);
  // Downlights in the lintel
  b.mat(SURF.LAMP, '#f4ecd8');
  for (const x of [-2.2, 0, 2.2]) b.quad([x - 0.22, H - 1.09, z - 0.2], [x + 0.22, H - 1.09, z - 0.2], [x + 0.22, H - 1.09, z + 0.2], [x - 0.22, H - 1.09, z + 0.2]);

  // Security cabin
  const cx = -half - 1.55;
  b.mat(SURF.PLASTER, '#e9e5dc').box(cx, 0, z - 0.2, 2.9, 2.75, 2.4, { top: false });
  b.mat(SURF.GLOSS, SLATE).box(cx, 2.75, z - 0.2, 3.3, 0.32, 2.9, { bottom: true });
  b.mat(SURF.WINDOW, '#ffffff', 917);
  b.quad([cx - 0.9, 1.0, z + 1.02], [cx + 0.9, 1.0, z + 1.02], [cx + 0.9, 2.1, z + 1.02], [cx - 0.9, 2.1, z + 1.02], [[0, 0], [1.98, 0], [1.98, 0.68], [0, 0.68]]);
  b.quad([cx + 1.47, 1.0, z + 0.6], [cx + 1.47, 1.0, z - 1.0], [cx + 1.47, 2.1, z - 1.0], [cx + 1.47, 2.1, z + 0.6], [[0, 0], [1.32, 0], [1.32, 0.68], [0, 0.68]]);
  ctx.colliders.box('gate', cx, z - 0.2, 2.9, 2.4, 0, 3);
  ctx.shade.skirt([[cx - 1.45, z - 1.4], [cx - 1.45, z + 1.0], [cx + 1.45, z + 1.0], [cx + 1.45, z - 1.4]], 0.8, 0.5, 0.07);

  // Tall monolith with a red-lined circular eye
  const mx = half + 1.35;
  const mz = z - 1.5;
  const mh = 6.5;
  const mw = 2.7;
  const eyeY = 4.7;
  const eyeR = 0.82;
  const face: P2[] = [[-mw / 2, 0], [mw / 2, 0], [mw / 2, -mh], [-mw / 2, -mh]];
  const eye = circle(0, -eyeY, eyeR, 20);
  b.mat(SURF.GLOSS, '#4c565e');
  for (const s of [1, -1]) {
    b.pushMatrix(new THREE.Matrix4().makeTranslation(mx, 0, mz + s * 0.3).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    b.poly(face, 0, [eye]);
    b.pop();
  }
  b.box(mx, 0, mz, mw, mh, 0.6, { front: false, back: false });
  b.pushMatrix(new THREE.Matrix4().makeTranslation(mx, eyeY, mz - 0.36).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
  b.mat(SURF.PAINT, CRIMSON).cyl(0, 0, 0, eyeR - 0.1, eyeR - 0.1, 0.72, 20, { top: false, inside: true });
  b.cyl(0, 0, 0, eyeR + 0.02, eyeR + 0.02, 0.72, 20, { top: false });
  b.ring(0, 0, eyeR - 0.1, eyeR + 0.02, 0.72, 20);
  b.pop();
  ctx.colliders.box('gate', mx, mz, mw, 0.6, 0, mh);

  // Stacked-slate sign wall on a stepped plinth, with brick-edged croton bed
  const S = SIGN_WALL;
  b.mat(SURF.STONE, '#4e5357').box(S.x, 0, S.z - S.depth / 2, S.width, S.height, S.depth);
  b.mat(SURF.CONCRETE, '#2f3336').box(S.x, S.height, S.z - S.depth / 2, S.width + 0.16, 0.1, S.depth + 0.16);
  b.mat(SURF.CONCRETE, '#cfc9bc').wallAlong([[S.x - S.width / 2, S.z + 0.1], [S.x - S.width / 2, S.z + 1.15], [S.x + S.width / 2, S.z + 1.15], [S.x + S.width / 2, S.z + 0.1]], 0.18, 0, 0.3);
  b.mat(SURF.EARTH, '#6b5138').poly([[S.x - S.width / 2, S.z], [S.x + S.width / 2, S.z], [S.x + S.width / 2, S.z + 1.15], [S.x - S.width / 2, S.z + 1.15]], 0.22);
  ctx.colliders.box('gate', S.x, S.z + 0.3, S.width, S.depth + 1.8, 0, S.height);
  ctx.shade.skirt([[S.x - S.width / 2, S.z - S.depth], [S.x - S.width / 2, S.z + 1.2], [S.x + S.width / 2, S.z + 1.2], [S.x + S.width / 2, S.z - S.depth]], 0.7, 0.45, 0.07);
  ctx.pave([[S.x - S.width / 2, S.z - 1], [S.x - S.width / 2, S.z + 1.4], [S.x + S.width / 2, S.z + 1.4], [S.x + S.width / 2, S.z - 1]]);

  // Iron leaves swung inwards
  ctx.rails.mat(0, STEEL);
  for (const s of [-1, 1]) {
    const hinge: P2 = [s * (G.opening / 2 - 0.12), z - 0.5];
    const tip: P2 = [hinge[0] - s * 0.65, hinge[1] - 3.1];
    ctx.railing([hinge, tip], 0.12, 2.5, 0.85);
    b.mat(SURF.GLOSS, STEEL);
    const p = (t: number, y: number): P3 => [hinge[0] + (tip[0] - hinge[0]) * t, y, hinge[1] + (tip[1] - hinge[1]) * t];
    b.bar(p(0, 0.1), p(0, 2.75), 0.1).bar(p(1, 0.1), p(1, 2.6), 0.1).bar(p(0, 0.3), p(1, 0.3), 0.08).bar(p(0, 2.5), p(1, 2.5), 0.08).bar(p(0, 1.4), p(1, 1.4), 0.06);
    ctx.colliders.path('gate', [hinge, tip], 0.12, 0, 2.6);
  }

  // ---- Compound wall: rendered base, dark pickets, pillars
  for (const path of [COMPOUND_WALL_PATHS.left, COMPOUND_WALL_PATHS.right]) {
    b.mat(SURF.PLASTER, '#c3c5c3').wallAlong(path, 0.3, 0, 0.85);
    ctx.rails.mat(0, '#363c40');
    ctx.railing(path, 0.85, 1.25);
    ctx.colliders.path('fence', path, 0.3, 0, 4);
    b.mat(SURF.PLASTER, '#d3d4d1');
    for (let i = 0; i < path.length - 1; i++) {
      const [a, e] = [path[i], path[i + 1]];
      const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
      const n = Math.max(1, Math.round(len / 3.4));
      for (let k = 0; k < n; k++) {
        b.push(a[0] + ((e[0] - a[0]) * k) / n, 0, a[1] + ((e[1] - a[1]) * k) / n, Math.atan2(-(e[1] - a[1]), e[0] - a[0]));
        b.box(0, 0, 0, 0.42, 2.25, 0.42);
        b.pop();
      }
    }
    const end = path[path.length - 1];
    b.box(end[0], 0, end[1], 0.42, 2.25, 0.42);
    ctx.shade.skirt(path, 0.7, 0.35, 0.065, false);
  }
}

export function buildGazebo(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const Z = GAZEBO_SPEC;
  const [gx, , gz] = Z.position;
  const WHITE = '#f2efe6';

  b.mat(SURF.CONCRETE, '#cfc8b9');
  b.cyl(gx, 0, gz, Z.radius + 1.1, Z.radius + 1.1, 0.14, 24);
  b.cyl(gx, 0.14, gz, Z.radius + 0.6, Z.radius + 0.6, 0.14, 24);
  b.mat(SURF.BRICK, '#c79a76').ring(gx, gz, 0, Z.radius + 0.1, 0.29, 24);
  ctx.colliders.cyl('low', gx, gz, Z.radius + 1.0, 0, 0.14, 14);
  ctx.colliders.cyl('low', gx, gz, Z.radius + 0.55, 0, 0.28, 14);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const x = gx + Math.cos(a) * Z.radius;
    const z = gz + Math.sin(a) * Z.radius;
    b.mat(SURF.PLASTER, WHITE);
    b.lathe(x, z, [[0.26, 0.28], [0.17, 0.56], [0.15, 2.9], [0.25, 3.16]], 7);
    ctx.colliders.cyl('prop', x, z, 0.2, 0, 3.2, 6);
  }
  b.mat(SURF.PLASTER, WHITE).lathe(gx, gz, [[Z.radius - 0.3, 3.14], [Z.radius + 0.3, 3.14], [Z.radius + 0.3, 3.5], [Z.radius + 0.5, 3.56], [Z.radius + 0.5, 3.72], [Z.radius + 0.1, 3.78]], 24);
  b.mat(SURF.PLASTER, '#ead9b2').lathe(gx, gz, [[Z.radius + 0.1, 3.78], [Z.radius - 0.1, 4.35], [Z.radius - 0.65, 4.95], [Z.radius - 1.45, 5.42], [0.42, 5.68], [0.16, 5.9], [0.0, 6.5]], 20);
  b.cyl(gx, 3.16, gz, Z.radius - 0.3, Z.radius - 0.3, 0.6, 16, { top: false, inside: true });
  b.mat(SURF.PLASTER, '#cdbf9e');
  b.pushMatrix(new THREE.Matrix4().makeTranslation(gx, 3.72, gz).multiply(new THREE.Matrix4().makeRotationX(Math.PI)));
  b.ring(0, 0, 0, Z.radius - 0.3, 0, 16);
  b.pop();
  ctx.shade.blob(gx, gz, Z.radius + 2.2, 0.5, 0.08, 16);
  ctx.pave(circle(gx, gz, Z.radius + 1.4, 16));

  // Terracotta portal frames on an arc behind it
  const arch = (a: number): P2 => [gx + Math.cos(a) * Z.archRadius, gz + Math.sin(a) * Z.archRadius];
  for (const a of Z.archThetas) {
    const [x, z] = arch(a);
    b.push(x, 0, z, Math.PI / 2 - a);
    b.mat(SURF.PLASTER, '#b5634a');
    for (const s of [-1, 1]) b.box(s * 0.78, 0, 0, 0.3, 2.9, 0.42, { top: false });
    b.box(0, 2.9, 0, 1.86, 0.34, 0.5, { bottom: true });
    b.mat(SURF.PLASTER, '#e8dfcc').box(0, 0, 0, 1.9, 0.16, 0.7);
    b.pop();
    ctx.colliders.box('prop', x, z, 1.86, 0.46, 0, 3.2, Math.PI / 2 - a);
    ctx.shade.blob(x, z, 1.4, 0.4, 0.06, 8);
    ctx.pave(circle(x, z, 1.2, 8));
  }
  // Curved garden path and low retaining walls
  const g = ctx.chunks.ground;
  g.mat(SURF.CONCRETE, '#d2cab9').ring(gx, gz, 4.6, 5.9, 0.05, 36);
  const walk: P2[] = [[gx + 1.5, gz + 5.2], [gx + 3.4, gz + 7.6], [gx + 5.6, gz + 8.4]];
  g.ribbon(walk, 1.6, 0.054);
  ctx.pave(circle(gx, gz, 6.0, 20));
  b.mat(SURF.CONCRETE, '#d9d2c3');
  for (const [a0, a1, r] of [[2.35, 3.05, 8.6], [0.2, 0.85, 8.2]]) {
    const p = circle(gx, gz, r, 8, a0, a1);
    b.wallAlong(p, 0.34, 0, 0.5);
    ctx.colliders.path('low', p, 0.34, 0, 0.9);
  }
}
