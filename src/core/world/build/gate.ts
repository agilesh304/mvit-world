import * as THREE from 'three';
import { SURF, type P2, type P3 } from '../geo';
import { COMPOUND_WALL_PATHS, ENTRANCE_ARCH_SPEC, GAZEBO_ENTRANCE, GAZEBO_RAILING, GAZEBO_SPEC } from '../layout';
import type { CampusContext } from './context';
import { circle } from './terrain';

const PANEL = '#b9bfc3'; // matte light-grey composite panel
const JOINT = '#6e757a';
const TOWER = '#a4abb0';
const CRIMSON = '#8f1730'; // the bold maroon inner frame
const EYE_LINER = '#cdbb98';
const FRAME = 0.34;
const DOME = '#a89d8b'; // weathered warm stone
const SANDSTONE = '#d3bf9c';
const STUCCO = '#f1eee5'; // white balustrade, piers and the gazebo's columns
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

  // Matte light-grey composite panels in a segmented lintel and posts, inside a bold maroon frame (real-gate.jpg)
  const panels = (x0: number, x1: number, y0: number, y1: number, depth: number, cols: number, rows: number) => {
    // dark core, then each panel a little proud of it: the joints are the core showing between them
    b.mat(SURF.PLASTER, JOINT).box((x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, depth - 0.06, { top: false });
    b.mat(SURF.PLASTER, PANEL);
    const w = (x1 - x0) / cols;
    const h = (y1 - y0) / rows;
    for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) {
      b.box(x0 + w * (i + 0.5), y0 + h * k + 0.02, z, w - 0.05, h - 0.04, depth, { top: k === rows - 1, left: i === 0 || i === cols - 1, right: i === 0 || i === cols - 1 });
    }
  };
  for (const s of [-1, 1]) {
    const [a, e] = [s * (G.opening / 2), s * half].sort((p, q) => p - q);
    panels(a, e, 0, H - 0.95, D, 1, 4);
  }
  panels(-half - 0.25, half + 0.25, H - 0.95, H, D + 0.3, 7, 1);
  // The inner frame: a maroon band down each post's opening edge and one under the lintel, proud of the grey so it reads from the road
  b.mat(SURF.PAINT, CRIMSON);
  for (const s of [-1, 1]) b.box(s * (G.opening / 2 + FRAME / 2), 0, z, FRAME, H - 0.62, D + 0.14, { top: false });
  b.box(0, H - 1.08, z, G.opening + FRAME * 2, 0.46, D + 0.14, { bottom: true, top: false, left: false, right: false });
  for (const s of [-1, 1]) ctx.colliders.box('gate', s * (half - post / 2), z, post, D, 0, H);
  ctx.colliders.box('gate', 0, z, G.width, D, H - 1.1, H);
  // Downlights under the frame
  b.mat(SURF.LAMP, '#f4ecd8');
  for (const x of [-2.2, 0, 2.2]) b.quad([x - 0.22, H - 1.09, z - 0.2], [x + 0.22, H - 1.09, z - 0.2], [x + 0.22, H - 1.09, z + 0.2], [x - 0.22, H - 1.09, z + 0.2]);

  // Security cabin, built into the arch: grey panels up to the lintel, maroon strips over and under the glass (the lintel runs on over it)
  const cx = -half - 1.55;
  const cabinTop = H - 0.95;
  b.mat(SURF.PLASTER, PANEL).box(cx, 0, z - 0.2, 2.9, cabinTop, 2.4, { top: false });
  b.mat(SURF.PLASTER, PANEL).box(cx - 0.12, H - 0.95, z, 3.1, 0.95, D + 0.3, { bottom: true });
  b.mat(SURF.PAINT, CRIMSON);
  for (const y of [0.9, 2.1]) b.box(cx, y, z - 0.2, 3.0, 0.14, 2.52, { top: true, bottom: false });
  b.box(cx, cabinTop - 0.28, z - 0.2, 3.0, 0.2, 2.52, { top: false });
  b.mat(SURF.WINDOW, '#ffffff', 917);
  b.quad([cx - 0.9, 1.04, z + 1.02], [cx + 0.9, 1.04, z + 1.02], [cx + 0.9, 2.1, z + 1.02], [cx - 0.9, 2.1, z + 1.02], [[0, 0], [1.98, 0], [1.98, 0.68], [0, 0.68]]);
  b.quad([cx + 1.47, 1.04, z + 0.6], [cx + 1.47, 1.04, z - 1.0], [cx + 1.47, 2.1, z - 1.0], [cx + 1.47, 2.1, z + 0.6], [[0, 0], [1.32, 0], [1.32, 0.68], [0, 0.68]]);
  ctx.colliders.box('gate', cx, z - 0.2, 2.9, 2.4, 0, H - 0.9);
  ctx.shade.skirt([[cx - 1.45, z - 1.4], [cx - 1.45, z + 1.0], [cx + 1.45, z + 1.0], [cx + 1.45, z - 1.4]], 0.8, 0.5, 0.07);

  // Tall grey tower with a round eye
  const mx = half + 1.35;
  const mz = z - 1.5;
  const mh = 6.5;
  const mw = 2.7;
  const eyeY = 4.7;
  const eyeR = 0.82;
  const face: P2[] = [[-mw / 2, 0], [mw / 2, 0], [mw / 2, -mh], [-mw / 2, -mh]];
  const eye = circle(0, -eyeY, eyeR, 20);
  b.mat(SURF.PLASTER, TOWER);
  for (const s of [1, -1]) {
    b.pushMatrix(new THREE.Matrix4().makeTranslation(mx, 0, mz + s * 0.3).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    b.poly(face, 0, [eye]);
    b.pop();
  }
  b.box(mx, 0, mz, mw, mh, 0.6, { front: false, back: false });
  b.mat(SURF.PLASTER, PANEL).box(mx, mh, mz, mw + 0.14, 0.12, 0.74);
  b.pushMatrix(new THREE.Matrix4().makeTranslation(mx, eyeY, mz - 0.36).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
  b.mat(SURF.PAINT, EYE_LINER).cyl(0, 0, 0, eyeR - 0.1, eyeR - 0.1, 0.72, 20, { top: false, inside: true });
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
  const left = COMPOUND_WALL_PATHS.left;
  for (const path of [left.slice(0, GAZEBO_RAILING[0] + 1), left.slice(GAZEBO_RAILING[1]), COMPOUND_WALL_PATHS.right]) {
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

/** Low white classical balustrade (real-gazebo.jpg): a plinth, vase balusters cut out of the railing texture, a hand rail and square piers */
function balustrade(ctx: CampusContext, path: readonly P2[]): void {
  const b = ctx.chunks.courtyard;
  b.mat(SURF.PLASTER, STUCCO).wallAlong(path, 0.34, 0, 0.3);
  b.wallAlong(path, 0.22, 0.92, 0.1);
  ctx.rails.mat(0, STUCCO);
  ctx.railing(path, 0.3, 0.62, 2.16, 'baluster');
  const pier = (x: number, z: number, rot: number) => {
    b.push(x, 0, z, rot);
    b.mat(SURF.PLASTER, STUCCO).box(0, 0, 0, 0.42, 1.12, 0.42);
    b.box(0, 1.12, 0, 0.54, 0.08, 0.54).box(0, 1.2, 0, 0.36, 0.06, 0.36);
    b.pop();
  };
  for (let i = 0; i < path.length - 1; i++) {
    const [a, e] = [path[i], path[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / 3.0));
    const rot = Math.atan2(-(e[1] - a[1]), e[0] - a[0]);
    for (let k = 0; k < n; k++) pier(a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n, rot);
  }
  const end = path[path.length - 1];
  const last = path[path.length - 2];
  pier(end[0], end[1], Math.atan2(-(end[1] - last[1]), end[0] - last[0]));
  // taller than the railing: a jump, even with the strongest snack, does not clear it (verify)
  ctx.colliders.path('fence', path, 0.34, 0, 2.4);
  ctx.shade.skirt(path, 0.7, 0.35, 0.065, false);
}

/**
 * The gazebo garden's front: balustrade round the garden, with a wide entrance facing the junction. Outside the gap, three steps and a ramp go up
 * to a threshold terrace 0.3 high; inside, one step down to the lawn and a straight walk to the gazebo
 */
function gazeboFront(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const left = COMPOUND_WALL_PATHS.left;
  const E = GAZEBO_ENTRANCE;
  balustrade(ctx, [...left.slice(GAZEBO_RAILING[0], 5), E.p1]);
  balustrade(ctx, [E.p2, ...left.slice(5, GAZEBO_RAILING[1] + 1)]);

  ctx.later(() => {
    // local frame: origin on the middle of the gap, +x east along the wall, +z out towards the road
    const rot = Math.atan2(E.out[0], E.out[1]);
    const [c, s] = [Math.cos(rot), Math.sin(rot)];
    const at = (x: number, z: number): P2 => [E.centre[0] + x * c + z * s, E.centre[1] - x * s + z * c];
    const W = E.width;
    const box = (tag: 'low' | 'fence', x: number, z: number, w: number, d: number, y1: number) => {
      const [wx, wz] = at(x, z);
      ctx.colliders.box(tag, wx, wz, w, d, 0, y1, rot);
    };
    b.push(E.centre[0], 0, E.centre[1], rot);
    b.mat(SURF.CONCRETE, '#e3dfd3');
    // threshold terrace between the piers, flush with the plinth
    b.box(0, 0, -0.825, W, 0.3, 1.95);
    box('low', 0, -0.825, W, 1.95, 0.3);
    // steps out to the road: treads 0.4 deep, 0.1 each
    b.box(-0.925, 0, 0.35, W / 2 + 0.35, 0.2, 0.4);
    b.box(-0.925, 0, 0.75, W / 2 + 0.35, 0.1, 0.4);
    box('low', -0.925, 0.35, W / 2 + 0.35, 0.4, 0.2);
    box('low', -0.925, 0.75, W / 2 + 0.35, 0.4, 0.1);
    // cheek between the steps and the ramp
    b.mat(SURF.PLASTER, STUCCO).box(0.45, 0, 0.55, 0.2, 0.36, 1.0);
    // the ramp: a slope of eight slices, drawn smooth
    const [r0, r1] = [0.58, W / 2];
    const rampLen = 2.0;
    b.mat(SURF.CONCRETE, '#d9d4c8');
    b.quad([r0, 0.3, 0.15], [r1, 0.3, 0.15], [r1, 0.0, 0.15 + rampLen], [r0, 0.0, 0.15 + rampLen]);
    b.quad([r1, 0, 0.15], [r1, 0.3, 0.15], [r1, 0.0, 0.15 + rampLen], [r1, 0, 0.15 + rampLen]);
    b.quad([r0, 0.3, 0.15], [r0, 0, 0.15], [r0, 0, 0.15 + rampLen], [r0, 0.0, 0.15 + rampLen]);
    for (let k = 0; k < 8; k++) {
      const top = 0.3 * (1 - (k + 1) / 8);
      if (top > 0.02) box('low', (r0 + r1) / 2, 0.15 + (rampLen * (k + 0.5)) / 8, r1 - r0, rampLen / 8, top);
    }
    // one step down on the garden side, then the lawn
    b.mat(SURF.CONCRETE, '#e3dfd3').box(0, 0, -2.0, W, 0.15, 0.4);
    box('low', 0, -2.0, W, 0.4, 0.15);
    // the walk to the gazebo
    b.pop();
    const [gx, , gz] = GAZEBO_SPEC.position;
    const from = at(0, -2.2);
    const dist = Math.hypot(gx - from[0], gz - from[1]);
    const to: P2 = [from[0] + ((gx - from[0]) / dist) * (dist - 5.9), from[1] + ((gz - from[1]) / dist) * (dist - 5.9)];
    ctx.chunks.ground.mat(SURF.CONCRETE, '#d2cab9').ribbon([from, to], 2.2, 0.056);
    ctx.pave(circle(...at(0, 0.6), 3.2, 10), [from, to].length ? ribbonOutline2(from, to, 2.4) : []);
  });
}

/** A straight ribbon's outline, for ctx.pave */
function ribbonOutline2(a: P2, e: P2, w: number): P2[] {
  const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
  const [nx, nz] = [(-(e[1] - a[1]) / l) * (w / 2), ((e[0] - a[0]) / l) * (w / 2)];
  return [[a[0] + nx, a[1] + nz], [e[0] + nx, e[1] + nz], [e[0] - nx, e[1] - nz], [a[0] - nx, a[1] - nz]];
}

export function buildGazebo(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const Z = GAZEBO_SPEC;
  const [gx, , gz] = Z.position;
  // the open side of the ring of columns faces the entrance in the balustrade
  const gap = Math.atan2(GAZEBO_ENTRANCE.centre[1] - gz, GAZEBO_ENTRANCE.centre[0] - gx);

  b.mat(SURF.CONCRETE, '#cfc8b9');
  b.cyl(gx, 0, gz, Z.radius + 1.1, Z.radius + 1.1, 0.14, 24);
  b.cyl(gx, 0.14, gz, Z.radius + 0.6, Z.radius + 0.6, 0.14, 24);
  b.mat(SURF.BRICK, '#c79a76').ring(gx, gz, 0, Z.radius + 0.1, 0.29, 24);
  ctx.colliders.cyl('low', gx, gz, Z.radius + 1.0, 0, 0.14, 14);
  ctx.colliders.cyl('low', gx, gz, Z.radius + 0.55, 0, 0.28, 14);
  // Eight slender white columns, a plinth and a capital each
  for (let i = 0; i < 8; i++) {
    const a = gap + ((i + 0.5) / 8) * Math.PI * 2;
    const x = gx + Math.cos(a) * Z.radius;
    const z = gz + Math.sin(a) * Z.radius;
    b.mat(SURF.PLASTER, STUCCO);
    b.lathe(x, z, [[0.2, 0.28], [0.2, 0.42], [0.12, 0.5], [0.1, 0.66], [0.095, 2.92], [0.15, 3.02], [0.21, 3.1], [0.21, 3.16]], 8);
    ctx.colliders.cyl('prop', x, z, 0.2, 0, 3.2, 6);
  }
  // Cornice ring, then a true hemisphere (slightly flattened) in warm stone with a finial
  b.mat(SURF.PLASTER, STUCCO).lathe(gx, gz, [[Z.radius - 0.3, 3.14], [Z.radius + 0.3, 3.14], [Z.radius + 0.3, 3.5], [Z.radius + 0.5, 3.56], [Z.radius + 0.5, 3.72], [Z.radius + 0.1, 3.78]], 24);
  const R = Z.radius + 0.5;
  const dome: P2[] = Array.from({ length: 9 }, (_, i) => {
    const t = (i / 8) * (Math.PI / 2);
    return [Math.max(0, Math.cos(t) * R), 3.78 + Math.sin(t) * R * 0.9] as const;
  });
  b.mat(SURF.PLASTER, DOME).lathe(gx, gz, dome, 24);
  b.mat(SURF.PLASTER, STUCCO).lathe(gx, gz, [[0.16, 6.1], [0.1, 6.2], [0.07, 6.34], [0.12, 6.46], [0.1, 6.58], [0.0, 6.76]], 8);
  b.cyl(gx, 3.16, gz, Z.radius - 0.3, Z.radius - 0.3, 0.6, 16, { top: false, inside: true });
  b.mat(SURF.PLASTER, '#cdbf9e');
  b.pushMatrix(new THREE.Matrix4().makeTranslation(gx, 3.72, gz).multiply(new THREE.Matrix4().makeRotationX(Math.PI)));
  b.ring(0, 0, 0, Z.radius - 0.3, 0, 16);
  b.pop();
  ctx.shade.blob(gx, gz, Z.radius + 2.2, 0.5, 0.08, 16);
  ctx.pave(circle(gx, gz, Z.radius + 1.4, 16));

  // Freestanding sandstone portal frames on an arc behind it
  const arch = (a: number): P2 => [gx + Math.cos(a) * Z.archRadius, gz + Math.sin(a) * Z.archRadius];
  for (const a of Z.archThetas) {
    const [x, z] = arch(a);
    b.push(x, 0, z, Math.PI / 2 - a);
    b.mat(SURF.PLASTER, SANDSTONE);
    for (const s of [-1, 1]) b.box(s * 0.78, 0, 0, 0.3, 2.9, 0.42, { top: false });
    b.box(0, 2.9, 0, 1.86, 0.34, 0.5, { bottom: true });
    b.mat(SURF.PLASTER, '#ece3cf').box(0, 0, 0, 1.9, 0.16, 0.7);
    b.pop();
    ctx.colliders.box('prop', x, z, 1.86, 0.46, 0, 3.2, Math.PI / 2 - a);
    ctx.shade.blob(x, z, 1.4, 0.4, 0.06, 8);
    ctx.pave(circle(x, z, 1.2, 8));
  }
  // Curved garden path ring, the front with its balustrade and entrance
  const g = ctx.chunks.ground;
  g.mat(SURF.CONCRETE, '#d2cab9').ring(gx, gz, 4.6, 5.9, 0.05, 36);
  ctx.pave(circle(gx, gz, 6.0, 20));
  gazeboFront(ctx);
}
