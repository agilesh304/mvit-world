import * as THREE from 'three';
import { SURF, type P2, type P3 } from '../geo';
import { APJ_GATEWAY, COMPOUND_WALL_PATHS, ENTRANCE_ARCH_SPEC, GAZEBO_ENTRANCE, GAZEBO_RAILING, GAZEBO_SPEC, wallRuns } from '../layout';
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
  for (const path of wallRuns().plain) {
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
  apjGateway(ctx);
}

/**
 * APJ Space's east gateway (`APJ_GATEWAY`, real photo): an open way through the compound wall from the brick terrace by Santa's Sleigh to the
 * east road, in the Main Gate's dress: slate-grey composite piers with the crimson reveal on the opening's edge, a cap, and two iron leaves
 * swung in against the terrace. **No arch, no lintel.** All in the courtyard chunk and the shared rails (0 draw calls); the brick threshold
 * outside is laid `later`, so the trees roll as before and only what stood on it is dropped
 */
function apjGateway(ctx: CampusContext): void {
  const b = ctx.chunks.courtyard;
  const G = APJ_GATEWAY;
  const x = G.x;
  const [z0, z1] = G.gap;
  const P = G.pier;
  const H = G.height;
  for (const [edge, out] of [[z0, -1], [z1, 1]] as const) {
    const zc = edge + (out * P) / 2;
    // the dark core, then four grey panels proud of it (the Main Gate's posts), a crimson reveal down the opening's edge and a cap
    b.mat(SURF.PLASTER, JOINT).box(x, 0, zc, P + 0.1, H, P - 0.06, { top: false });
    b.mat(SURF.PLASTER, PANEL);
    for (let k = 0; k < 4; k++) b.box(x, 0.02 + (k * (H - 0.2)) / 4, zc, P + 0.16, (H - 0.2) / 4 - 0.04, P, { top: false, bottom: false });
    b.mat(SURF.PAINT, CRIMSON).box(x, 0, edge - out * 0.06, P + 0.24, H - 0.25, 0.12, { top: false });
    b.mat(SURF.PLASTER, PANEL).box(x, H - 0.2, zc, P + 0.34, 0.22, P + 0.22);
    b.mat(SURF.PLASTER, JOINT).box(x, H + 0.02, zc, P + 0.12, 0.08, P);
    ctx.colliders.box('gate', x, zc, P + 0.24, P, 0, H);
    // the iron leaf, swung in to lie open against the terrace, a little splayed (the Main Gate's leaves)
    const hinge: P2 = [x - 0.2, edge - out * 0.1];
    const tip: P2 = [hinge[0] - 2.05, hinge[1] + out * 0.55];
    ctx.rails.mat(0, STEEL);
    ctx.railing([hinge, tip], 0.12, 2.05, 0.85);
    b.mat(SURF.GLOSS, STEEL);
    const p = (t: number, y: number): P3 => [hinge[0] + (tip[0] - hinge[0]) * t, y, hinge[1] + (tip[1] - hinge[1]) * t];
    b.bar(p(0, 0.1), p(0, 2.3), 0.09).bar(p(1, 0.1), p(1, 2.15), 0.09).bar(p(0, 0.25), p(1, 0.25), 0.07).bar(p(0, 2.05), p(1, 2.05), 0.07).bar(p(0, 1.15), p(1, 1.15), 0.05);
    ctx.colliders.path('gate', [hinge, tip], 0.12, 0, 2.2);
  }
  ctx.later(() => {
    // the brick threshold through the gap and out over the verge to the road's edge
    const T: P2[] = [[x - 0.6, z0], [x + 1.1, z0], [x + 1.1, z1], [x - 0.6, z1]];
    ctx.chunks.ground.mat(SURF.PAVER, '#b4553d').poly(T, 0.045);
    ctx.pave(T);
  });
}

/** Low white classical balustrade (real-gazebo.jpg): a plinth, vase balusters cut out of the railing texture, a hand rail and square piers */
function balustrade(ctx: CampusContext, path: readonly P2[]): void {
  const b = ctx.chunks.props;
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
  const b = ctx.chunks.props;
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
    b.pop();
    // The walk to the gazebo. It leaves the step at an angle (the gazebo is not square behind the gap), so its foot flares out to the step's
    // whole width (no wedge of lawn between them), and it runs on across the ring path to under the gazebo's plinth: no lawn on the way
    const { from, to } = gazeboWalk();
    const walk = ctx.chunks.ground.mat(SURF.CONCRETE, WALK);
    walk.ribbon([from, to], WALK_WIDTH, 0.056);
    const flare = gazeboWalkFoot();
    walk.poly(flare, 0.056);
    ctx.pave(circle(...at(0, 0.6), 3.2, 10), ribbonOutline2(from, to, WALK_WIDTH + 0.2), flare);
  });
}

/** The gazebo garden's walks: one stone for the ring, the walk in from the gap and the colonnade's walk */
const WALK = '#d2cab9';
const WALK_WIDTH = 2.2;
/** The gazebo's outer plinth (buildGazebo): walks run on under its edge */
const PLINTH_R = GAZEBO_SPEC.radius + 1.1;

/** The walk from the gap's inner step to the gazebo: its ends, its direction and its right-hand side, world */
export function gazeboWalk(): { from: P2; to: P2; dir: P2; side: P2 } {
  const E = GAZEBO_ENTRANCE;
  const rot = Math.atan2(E.out[0], E.out[1]);
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const at = (x: number, z: number): P2 => [E.centre[0] + x * c + z * s, E.centre[1] - x * s + z * c];
  const [gx, , gz] = GAZEBO_SPEC.position;
  const start = at(0, -2.2);
  const dist = Math.hypot(gx - start[0], gz - start[1]);
  const dir: P2 = [(gx - start[0]) / dist, (gz - start[1]) / dist];
  // from under the step (hidden by it) to under the plinth's edge
  const from: P2 = [start[0] - dir[0] * 0.6, start[1] - dir[1] * 0.6];
  const to: P2 = [gx - dir[0] * (PLINTH_R - 0.2), gz - dir[1] * (PLINTH_R - 0.2)];
  return { from, to, dir, side: [-dir[1], dir[0]] };
}

/** The walk's foot: from the inner step's whole width in to the walk's own, a short flare */
function gazeboWalkFoot(): P2[] {
  const E = GAZEBO_ENTRANCE;
  const rot = Math.atan2(E.out[0], E.out[1]);
  const [c, s] = [Math.cos(rot), Math.sin(rot)];
  const at = (x: number, z: number): P2 => [E.centre[0] + x * c + z * s, E.centre[1] - x * s + z * c];
  const { dir, side } = gazeboWalk();
  const start = at(0, -2.2);
  const k = 1.6;
  const mid: P2 = [start[0] + dir[0] * k, start[1] + dir[1] * k];
  const half = WALK_WIDTH / 2;
  // the step's corners a hair inside its ends (under the step: z -2.1), then the walk's two sides
  return [at(-E.width / 2 + 0.05, -2.1), at(E.width / 2 - 0.05, -2.1), [mid[0] + side[0] * half, mid[1] + side[1] * half], [mid[0] - side[0] * half, mid[1] - side[1] * half]];
}

/**
 * The colonnade's walk: behind the dome the sandstone portals stood each on its own slab in the lawn, which from above read as a curved path
 * broken into pieces and ending in the grass. Now one band runs under them all, from the ring path's outer edge out past their backs, and
 * eases back into the ring at both ends (no end in the lawn). Late, so the campus's trees roll as before; a tree on it gives way
 */
function colonnadeWalk(ctx: CampusContext): void {
  const Z = GAZEBO_SPEC;
  const [gx, , gz] = Z.position;
  const r0 = 5.9;
  const r1 = Z.archRadius + 0.55;
  const [a0, a1] = [Z.archThetas[0] - 0.42, Z.archThetas[Z.archThetas.length - 1] + 0.42];
  const ease = 0.34;
  const seg = 40;
  const outer: P2[] = [];
  const inner: P2[] = [];
  const g = ctx.chunks.ground.mat(SURF.CONCRETE, WALK);
  let last = -1;
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg;
    // full width under the portals, easing down to the ring's edge at both ends
    const e = Math.min(1, (a - a0) / ease, (a1 - a) / ease);
    const t = e * e * (3 - 2 * e);
    const r = r0 + (r1 - r0) * t;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // a hair over the ring's edge, so no seam of lawn shows between them
    const k = g.vert([gx + c * (r0 - 0.05), 0.05, gz + s * (r0 - 0.05)], [0, 1, 0], a * r1, r0);
    g.vert([gx + c * Math.max(r, r0 + 0.01), 0.05, gz + s * Math.max(r, r0 + 0.01)], [0, 1, 0], a * r1, r);
    if (last >= 0) g.tri(last, k, last + 1).tri(last + 1, k, k + 1);
    last = k;
    inner.push([gx + c * r0, gz + s * r0]);
    outer.push([gx + c * (r + 0.1), gz + s * (r + 0.1)]);
  }
  ctx.pave([...outer, ...inner.reverse()]);
}

/** A straight ribbon's outline, for ctx.pave */
function ribbonOutline2(a: P2, e: P2, w: number): P2[] {
  const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
  const [nx, nz] = [(-(e[1] - a[1]) / l) * (w / 2), ((e[0] - a[0]) / l) * (w / 2)];
  return [[a[0] + nx, a[1] + nz], [e[0] + nx, e[1] + nz], [e[0] - nx, e[1] - nz], [a[0] - nx, a[1] - nz]];
}

/** All of it in the props chunk, not the courtyard's: the white dome closes the view up the avenue, from where the courtyard is not drawn (south/avenue.ts SOUTH_SWAP) */
export function buildGazebo(ctx: CampusContext): void {
  const b = ctx.chunks.props;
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
  g.mat(SURF.CONCRETE, WALK).ring(gx, gz, 4.6, 5.9, 0.05, 36);
  ctx.pave(circle(gx, gz, 6.0, 20));
  ctx.later(() => colonnadeWalk(ctx));
  gazeboFront(ctx);
}
