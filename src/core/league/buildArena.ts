import * as THREE from 'three';
import { ColliderSet, GeoBuilder, SURF, type P2, type P3, type Solid } from '../world/geo';
import { ShadeBuilder } from '../world/build/context';
import { bus, wheel } from '../world/build/props';
import { COLLEGE_BUS, SPORTS_GROUND_SPEC } from '../world/layout';
import { LEAGUE_ATLAS } from '../world/textures';
import { ARENA, COVER, PROPS, SPAWNS, TEAM_COLOURS, toWorld, type Team } from './arenaLayout';

/**
 * The Ground League arena as geometry and colliders, built once per detail tier in the arena's own frame (arenaLayout.ts), then turned
 * and moved onto the Sports Ground in one matrix. Four meshes in all:
 * - `solid`: everything with the campus surface material (wood, steel, canvas, paint, the floor and its chalk)
 * - `print`: textured, alpha-tested: barricade boards, fest banners, team signs, nets (both faces drawn, so the material stays one-sided)
 * - `glow`: additive light without light objects: floodlight halos, soft pools on the pitch, the crate's colour smoke
 * - `shade`: contact shadow under every prop
 * Colliders: `solids` stop player and camera; `thin` (poles, nets, the barricade) stop the player only, so the camera looks past them.
 */
export interface ArenaGeometry {
  solid: THREE.BufferGeometry;
  print: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  shade: THREE.BufferGeometry;
  collider: THREE.BufferGeometry;
  thinCollider: THREE.BufferGeometry;
  /** in world space, for verify, the walking map and the bots */
  solids: Solid[];
  thinSolids: Solid[];
  /** What stops a splash, in world space: every solid and thin collider but the rails it flies through and the tall stop over the boards */
  cover: Solid[];
}

type Frame = { u: number; v: number; a: number };
type Rect = readonly [number, number, number, number];

/** A point of a prop's own frame (x along it, z across) in the arena frame */
export const at = (f: Frame, x: number, z: number): [number, number] => {
  const c = Math.cos(f.a);
  const s = Math.sin(f.a);
  return [f.u + x * c - z * s, f.v + x * s + z * c];
};

/** Additive glow quads: flat on the ground, or turned to the camera in the shader. `pulse` < 0 holds still */
class GlowBuilder {
  private pos: number[] = [];
  private corner: number[] = [];
  private tint: number[] = [];
  private params: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();

  private quad(points: P3[], hex: string, size: number, billboard: boolean, pulse: number, strength: number): void {
    const base = this.pos.length / 3;
    this.c.set(hex);
    const corners: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    points.forEach((p, i) => {
      this.pos.push(...p);
      this.corner.push(...corners[i]);
      this.tint.push(this.c.r, this.c.g, this.c.b);
      this.params.push(size, billboard ? 1 : 0, pulse, strength);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  billboard(u: number, y: number, v: number, size: number, hex: string, strength: number, pulse = -1): this {
    const p: P3 = [u, y, v];
    this.quad([p, p, p, p], hex, size, true, pulse, strength);
    return this;
  }

  /** Flat ellipse on the ground, radius ru along u and rv along v */
  pool(u: number, v: number, ru: number, rv: number, hex: string, strength: number, pulse = -1, y = 0.08): this {
    this.quad([[u - ru, y, v + rv], [u + ru, y, v + rv], [u + ru, y, v - rv], [u - ru, y, v - rv]], hex, 0, false, pulse, strength);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('corner', new THREE.Float32BufferAttribute(this.corner, 2));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute('params', new THREE.Float32BufferAttribute(this.params, 4));
    g.setIndex(this.idx);
    return g;
  }
}

const WOOD = '#9a6b40';
const WOOD_DARK = '#6e4a2c';
const STEEL = '#8d949a';
const CHALK = '#f3efe2';

class ArenaKit {
  readonly solid = new GeoBuilder();
  readonly print = new GeoBuilder();
  readonly glow = new GlowBuilder();
  readonly shade = new ShadeBuilder();
  readonly colliders = new ColliderSet();
  readonly thin = new ColliderSet();
  /** thin for the player, open to splashes: hand rails a balloon flies between */
  readonly rails = new ColliderSet();
  /** a tiny repeatable sequence, so the worn patches never move */
  private seed = 9157;

  constructor(readonly hi: boolean) {}

  rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  /** segments for round things: fewer on the Fast setting */
  seg(n: number): number {
    return this.hi ? n : Math.max(4, Math.round(n * 0.6));
  }

  enter(f: Frame, y = 0): GeoBuilder {
    return this.solid.push(f.u, y, f.v, -f.a);
  }

  /** A textured quad from the atlas, a-b-c-d counter-clockwise seen from the front, rect [u0, v0, u1, v1] */
  printed(a: P3, b: P3, c: P3, d: P3, [u0, v0, u1, v1]: Rect): void {
    this.print.quad(a, b, c, d, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }

  /** A net wall from x0 to x1 along local x at depth z (in the current print frame), both faces, in tiles about as long as it is tall */
  net(x0: number, x1: number, z: number, y0: number, y1: number): void {
    const n = Math.max(1, Math.round(Math.abs(x1 - x0) / (y1 - y0)));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n;
      const b = x0 + ((x1 - x0) * (i + 1)) / n;
      this.printed([a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], LEAGUE_ATLAS.net);
      this.printed([b, y0, z], [a, y0, z], [a, y1, z], [b, y1, z], LEAGUE_ATLAS.net);
    }
  }

  /** A box collider in a prop's frame */
  box(set: ColliderSet, tag: Solid['tag'], f: Frame, x: number, z: number, w: number, d: number, y0: number, y1: number): void {
    set.box(tag, ...at(f, x, z), w, d, y0, y1, -f.a);
  }
}

// ---------------------------------------------------------------- Floor, chalk and the barricade
function floor(k: ArenaKit): void {
  const b = k.solid;
  const { wall, halfU, halfV } = ARENA;
  const ext = 0.8;
  // Freshly swept earth for the fixture: a shade redder than the everyday ground under it
  b.mat(SURF.EARTH, '#a8603e').poly([[-wall.u - ext, -wall.v - ext], [wall.u + ext, -wall.v - ext], [wall.u + ext, wall.v + ext], [-wall.u - ext, wall.v + ext]], 0.045);
  // Worn where the feet go: the spawn mouths, the middle, the foot of the ramp
  const patch = (u: number, v: number, r: number, hex: string) => {
    const pts: P2[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const q = r * (0.72 + k.rand() * 0.45);
      pts.push([u + Math.cos(a) * q * 1.25, v + Math.sin(a) * q]);
    }
    b.mat(SURF.EARTH, hex).poly(pts, 0.049);
  };
  patch(-14.2, 0, 2.8, '#9a5638');
  patch(14.2, 0, 2.8, '#9a5638');
  patch(0, 0, 3.4, '#985436');
  patch(-17.2, -6.4, 1.6, '#9c5839');
  // Chalk: touch lines, halfway, centre circle, the boxes at both ends, corner arcs
  b.mat(SURF.PAINT, CHALK);
  const line = (pts: P2[], w = 0.15) => b.ribbon(pts, w, 0.056);
  const ring = (u: number, v: number, r: number, a0: number, a1: number, n: number) => {
    const pts: P2[] = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([u + Math.cos(a) * r, v + Math.sin(a) * r]);
    }
    return pts;
  };
  line([[-halfU, -halfV], [halfU, -halfV], [halfU, halfV], [-halfU, halfV], [-halfU, -halfV]]);
  line([[0, -halfV], [0, halfV]]);
  line(ring(0, 0, 4.2, 0, Math.PI * 2, k.seg(36)));
  for (const s of [-1, 1]) {
    const e = s * halfU;
    line([[e, -8.2], [e - s * 6.6, -8.2], [e - s * 6.6, 8.2], [e, 8.2]]);
    line([[e, -4.2], [e - s * 2.6, -4.2], [e - s * 2.6, 4.2], [e, 4.2]]);
    line(ring(e - s * 6.6, 0, 2.6, s < 0 ? -1.0 : Math.PI - 1.0, s < 0 ? 1.0 : Math.PI + 1.0, k.seg(12)));
    for (const t of [-1, 1]) {
      const arc: P2[] = [];
      for (let i = 0; i <= 6; i++) {
        const p = (i / 6) * (Math.PI / 2);
        arc.push([e - s * 0.9 * Math.cos(p), t * halfV - t * 0.9 * Math.sin(p)]);
      }
      line(arc);
    }
  }
  // Faint dashes where the blueprints split the grids, so "Grid 4" can be called across the ground
  b.mat(SURF.PAINT, '#e3d6c3');
  for (const u of [-halfU / 2, halfU / 2]) for (let v = -halfV + 0.4; v < halfV - 0.6; v += 1.6) b.ribbon([[u, v], [u, v + 0.8]], 0.07, 0.055);
  for (let u = -halfU + 0.4; u < halfU - 0.6; u += 1.6) if (Math.abs(u) > 4.6 || Math.abs(u) < 0.1) b.ribbon([[u, 0], [u + 0.8, 0]], 0.07, 0.055);
  // Spawn pads in team paint
  for (const team of ['blue', 'orange'] as const) {
    b.mat(SURF.PAINT, TEAM_COLOURS[team].jersey);
    for (const s of SPAWNS[team]) b.ring(s.u, s.v, 0, 0.42, 0.058, k.seg(14));
  }
  // The cricket strip, rolled paler, with creases and stumps (stumps stop nobody)
  const c = PROPS.cricket;
  b.mat(SURF.EARTH, '#c99a6c').poly([[c.u0, c.v - c.width / 2], [c.u1, c.v - c.width / 2], [c.u1, c.v + c.width / 2], [c.u0, c.v + c.width / 2]], 0.052);
  b.mat(SURF.PAINT, CHALK);
  for (const u of [c.u0 + 1.0, c.u1 - 1.0]) {
    b.ribbon([[u, c.v - c.width / 2 - 0.5], [u, c.v + c.width / 2 + 0.5]], 0.07, 0.058);
    for (const dv of [-0.11, 0, 0.11]) b.bar([u, 0, c.v + dv], [u, 0.6, c.v + dv], 0.04, 3);
  }
}

function barricade(k: ArenaKit): void {
  const { u: U, v: V, height: H, block } = ARENA.wall;
  const b = k.solid;
  const boards = [LEAGUE_ATLAS.boardLeague, LEAGUE_ATLAS.boardDay, LEAGUE_ATLAS.boardCup, LEAGUE_ATLAS.boardFair];
  let n = 0;
  // The four sides, walked anticlockwise seen from above; the printed face looks in at the pitch
  const corners: P2[] = [[-U, -V], [U, -V], [U, V], [-U, V]];
  for (let s = 0; s < 4; s++) {
    const [x0, z0] = corners[s];
    const [x1, z1] = corners[(s + 1) % 4];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.max(1, Math.round(len / 3.0));
    const a = Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const f: Frame = { u: x0 + (x1 - x0) * t, v: z0 + (z1 - z0) * t, a };
      const w = len / count - 0.08;
      // In the board's frame +z points in at the pitch (the sides run anticlockwise)
      k.print.push(f.u, 0, f.v, -f.a);
      k.printed([-w / 2, 0.2, 0.035], [w / 2, 0.2, 0.035], [w / 2, H, 0.035], [-w / 2, H, 0.035], boards[n++ % boards.length]);
      k.print.pop();
      k.enter(f);
      b.mat(SURF.PAINT, '#3a4046').box(0, 0.2, 0, w, H - 0.2, 0.06, { front: false });
      b.mat(SURF.GLOSS, '#c9ced2');
      for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) b.box(x, 0, -0.12, 0.08, 0.2, 0.42).box(x, 0.2, -0.02, 0.06, H - 0.18, 0.06, { front: false });
      b.pop();
    }
  }
  // One closed ring, tall enough that no jump from a bus roof clears it; thin, so the camera may stand outside and look over
  k.thin.path('fence', [...corners, corners[0]], 0.3, 0, block);
}

// ---------------------------------------------------------------- Floodlights
function floodlights(k: ArenaKit): void {
  const { u: FU, v: FV, height: H } = ARENA.floodlight;
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [u, v] = [su * FU, sv * FV];
    const b = k.solid;
    b.mat(SURF.CONCRETE, '#bdb7aa').box(u, 0, v, 0.9, 0.45, 0.9);
    b.mat(SURF.GLOSS, STEEL).cyl(u, 0.45, v, 0.24, 0.13, H - 0.45, k.seg(8), { top: false });
    // Ladder rungs up the side facing away from the pitch (a hint of scale)
    if (k.hi) for (let y = 1.2; y < H - 1; y += 0.9) b.bar([u + su * 0.28, y, v + sv * 0.05], [u + su * 0.28, y + 0.04, v - sv * 0.32], 0.03, 3);
    // The head: a frame of lamps tilted down at the middle of the pitch
    const h = Math.atan2(-v, -u);
    b.push(u, H, v, Math.PI / 2 - h);
    b.pushMatrix(new THREE.Matrix4().makeRotationX(0.62));
    b.mat(SURF.GLOSS, '#5d6469').box(0, -0.8, -0.1, 2.7, 1.6, 0.16);
    b.mat(SURF.LAMP, '#fbf6e8');
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) b.box(-1.0 + c * 0.66, -0.66 + r * 0.72, 0.0, 0.5, 0.5, 0.1, { bottom: true });
    b.pop();
    b.pop();
    k.thin.cyl('prop', u, v, 0.3, 0, H, 8);
    k.colliders.box('low', u, v, 0.9, 0.9, 0, 0.45);
    // Halo round the head and a hot core, a little in front of it towards the pitch
    const [du, dv] = [Math.cos(h) * 0.45, Math.sin(h) * 0.45];
    k.glow.billboard(u + du, H - 0.5, v + dv, 3.4, '#fff2d8', 0.55);
    k.glow.billboard(u + du, H - 0.5, v + dv, 1.3, '#ffffff', 0.9);
    k.shade.blob(u, v, 1.1, 0.5);
  }
  // Soft pools where the beams land: one per quarter, slightly warm, and a brighter band down the middle
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.glow.pool(su * 10.5, sv * 6.4, 13, 9.5, '#ffeccc', 0.17);
  k.glow.pool(0, 0, 16, 7, '#fff4de', 0.12);
}

// ---------------------------------------------------------------- Tents (shamiana), goals
function tent(k: ArenaKit, team: Team): void {
  const T = team === 'blue' ? PROPS.blueTent : PROPS.orangeTent;
  const back = team === 'blue' ? -1 : 1; // the side away from the pitch, along u
  const f: Frame = { u: T.u, v: T.v, a: 0 };
  const b = k.enter(f);
  const [hd, hw] = [T.depth / 2, T.width / 2];
  const ov = 0.18;
  const colour = TEAM_COLOURS[team].jersey;
  // Poles
  b.mat(SURF.GLOSS, '#dfe2e4');
  const poles: P2[] = [[-hd, -hw], [hd, -hw], [hd, hw], [-hd, hw], [0, -hw], [0, hw]];
  for (const [x, z] of poles) {
    b.bar([x, 0, z], [x, T.eave, z], 0.08, 4);
    k.thin.cyl('prop', ...at(f, x, z), 0.1, 0, T.eave, 6);
  }
  // Striped roof: two long slopes and two hipped ends, in stripes of team colour and white, a shade darker underneath
  const ridge = hw - hd;
  const E = (x: number, z: number): P3 => [x, T.eave, z];
  const R = (z: number): P3 => [0, T.peak, z];
  const lerp = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const stripes = k.hi ? 10 : 6;
  const facet = (e0: P3, e1: P3, r0: P3, r1: P3, n: number) => {
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const q: [P3, P3, P3, P3] = [lerp(e0, e1, t0), lerp(e0, e1, t1), lerp(r0, r1, t1), lerp(r0, r1, t0)];
      b.mat(SURF.PAINT, i % 2 ? '#f6f3ea' : colour).quad(...q);
      b.mat(SURF.PAINT, i % 2 ? '#cfccc4' : TEAM_COLOURS[team].deep).quad(q[1], q[0], q[3], q[2]);
    }
  };
  const [x0, x1, z0, z1] = [-hd - ov, hd + ov, -hw - ov, hw + ov];
  facet(E(x1, z1), E(x1, z0), R(ridge), R(-ridge), stripes); // +x slope
  facet(E(x0, z0), E(x0, z1), R(-ridge), R(ridge), stripes); // -x slope
  facet(E(x1, z0), E(x0, z0), R(-ridge), R(-ridge), 4); // -z end
  facet(E(x0, z1), E(x1, z1), R(ridge), R(ridge), 4); // +z end
  // Scalloped valance round the eaves
  const edges: Array<[P2, P2]> = [[[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]], [[x0, z1], [x1, z1]]];
  for (const [[ax, az], [bx, bz]] of edges) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(2, Math.round(len / (k.hi ? 0.42 : 0.7)));
    for (let i = 0; i < n; i++) {
      const p = lerp([ax, T.eave, az], [bx, T.eave, bz], i / n);
      const q = lerp([ax, T.eave, az], [bx, T.eave, bz], (i + 1) / n);
      const m = lerp(p, q, 0.5);
      const tip: P3 = [m[0], T.eave - 0.24, m[2]];
      b.mat(SURF.PAINT, i % 2 ? colour : '#f6f3ea');
      const i0 = b.vert(p, [0, 0, 1], 0, 0);
      b.vert(q, [0, 0, 1], 1, 0);
      b.vert(tip, [0, 0, 1], 0.5, 1);
      b.tri(i0, i0 + 1, i0 + 2).tri(i0, i0 + 2, i0 + 1);
    }
  }
  // Back drape in team colour, the team sign on its inside, and a bench for the squad
  const bx = back * hd;
  b.mat(SURF.PAINT, TEAM_COLOURS[team].deep);
  b.quad([bx, 0.9, -hw], [bx, 0.9, hw], [bx, T.eave, hw], [bx, T.eave, -hw]);
  b.quad([bx, 0.9, hw], [bx, 0.9, -hw], [bx, T.eave, -hw], [bx, T.eave, hw]);
  b.pop();
  k.print.push(f.u, 0, f.v, -f.a);
  const s = -back * 0.03;
  const sign = team === 'blue' ? LEAGUE_ATLAS.teamBlue : LEAGUE_ATLAS.teamOrange;
  if (back < 0) k.printed([bx + s, 1.5, hw - 0.6], [bx + s, 1.5, -hw + 0.6], [bx + s, 2.05, -hw + 0.6], [bx + s, 2.05, hw - 0.6], sign);
  else k.printed([bx + s, 1.5, -hw + 0.6], [bx + s, 1.5, hw - 0.6], [bx + s, 2.05, hw - 0.6], [bx + s, 2.05, -hw + 0.6], sign);
  k.print.pop();
  k.thin.box('prop', ...at(f, bx, 0), 0.12, T.width, 0, T.eave);
  const bench: Frame = { u: T.u + back * (hd - 0.7), v: T.v, a: Math.PI / 2 };
  k.enter(bench);
  woodBench(k, 3.2);
  k.solid.pop();
  k.box(k.colliders, 'low', bench, 0, 0, 3.2, 0.46, 0, 0.5);
  k.shade.blob(T.u, T.v, 3.4, 0.32, 0.072, 12);
}

/** A plain plank bench along local x, seat at 0.44 */
function woodBench(k: ArenaKit, length: number): void {
  const b = k.solid;
  b.mat(SURF.PAINT, WOOD).box(0, 0.38, 0, length, 0.07, 0.42);
  b.mat(SURF.PAINT, WOOD_DARK);
  for (const x of [-length / 2 + 0.2, length / 2 - 0.2]) b.box(x, 0, 0, 0.09, 0.38, 0.36);
  if (k.hi) b.box(0, 0.12, 0, length - 0.4, 0.05, 0.06);
}

function goal(k: ArenaKit, side: -1 | 1): void {
  // The campus goals stand here already (their posts are thin colliders in the campus); the arena draws them with nets
  const { hl } = SPORTS_GROUND_SPEC.pitch;
  const u = -side * hl; // world z = pz + side * hl  ->  u = -side * hl
  const out = Math.sign(u); // away from the pitch
  const half = 2.6;
  const [h, depth] = [2.1, 1.0];
  const b = k.solid;
  b.mat(SURF.PAINT, '#f1efe8');
  b.bar([u, 0, -half], [u, h, -half], 0.12, 4).bar([u, 0, half], [u, h, half], 0.12, 4).bar([u, h, -half], [u, h, half], 0.12, 4);
  b.mat(SURF.GLOSS, '#b9bec2');
  const ub = u + out * depth;
  for (const z of [-half, half]) b.bar([u, h, z], [ub, 1.4, z], 0.05, 3).bar([ub, 1.4, z], [ub, 0, z], 0.05, 3);
  b.bar([ub, 1.4, -half], [ub, 1.4, half], 0.05, 3);
  // Nets: back, top, sides (frames in the print builder's own axes: x along v for the back)
  k.print.push(ub, 0, 0, Math.PI / 2);
  k.net(-half, half, 0, 0, 1.4);
  k.print.pop();
  for (const z of [-half, half]) {
    k.print.push(u, 0, z, 0);
    const [a, c] = out > 0 ? [0, depth] : [-depth, 0];
    k.net(a, c, 0, 0, 1.6);
    k.print.pop();
  }
  // the roof net sloping from the crossbar down to the back frame
  for (const [y0, y1, z0, z1] of [[h, 1.4, -half, half]] as const) {
    const p: P3[] = [[u, y0, z0], [u, y0, z1], [ub, y1, z1], [ub, y1, z0]];
    k.printed(p[0], p[1], p[2], p[3], LEAGUE_ATLAS.net);
    k.printed(p[1], p[0], p[3], p[2], LEAGUE_ATLAS.net);
  }
  k.thin.box('prop', ub, 0, 0.1, half * 2 + 0.2, 0, 1.4);
  for (const z of [-half, half]) k.thin.box('prop', u + (out * depth) / 2, z, depth, 0.1, 0, 1.6);
}

// ---------------------------------------------------------------- Buses, the ramp and the roof bridge
function buses(k: ArenaKit): void {
  const roof = PROPS.busRoof;
  const L = COLLEGE_BUS.length;
  const W = COLLEGE_BUS.width - 0.5;
  for (const id of ['bus1', 'bus2'] as const) {
    const f: Frame = PROPS[id];
    const b = k.enter(f, 0.03);
    bus(b, k.hi);
    // Roof hatches and the yellow roof rails seen in the concept, flat enough to walk over
    b.mat(SURF.PAINT, '#f6f4ee');
    for (const x of [-1.8, 1.6]) b.box(x, roof - 0.03, 0, 0.8, 0.06, 0.8);
    b.mat(SURF.GLOSS, '#e9b01c');
    for (const z of [-W / 2 + 0.06, W / 2 - 0.06]) b.box(0, roof - 0.03, z, L - 0.4, 0.05, 0.06);
    b.pop();
    k.box(k.colliders, 'car', f, 0, 0, L, W + 0.04, 0, roof);
    const corners = [at(f, -L / 2 - 0.2, -W / 2 - 0.3), at(f, L / 2 + 0.2, -W / 2 - 0.3), at(f, L / 2 + 0.2, W / 2 + 0.3), at(f, -L / 2 - 0.2, W / 2 + 0.3)];
    k.shade.skirt(corners, 1.0, 0.62, 0.068);
  }
  // Ramp behind bus 1's rear (-x in its frame): eighteen slices in the collider, one smooth deck to the eye
  const R = PROPS.ramp;
  const f: Frame = PROPS.bus1;
  const xTop = -L / 2;
  const xFoot = xTop - R.length;
  const hw = R.width / 2;
  const b = k.enter(f);
  const yAt = (x: number) => 0.04 + ((x - xFoot) / R.length) * (roof - 0.04);
  b.mat(SURF.PAINT, WOOD);
  b.quad([xFoot, yAt(xFoot), hw], [xTop, roof, hw], [xTop, roof, -hw], [xFoot, yAt(xFoot), -hw]);
  b.mat(SURF.PAINT, WOOD_DARK);
  // stringers under both edges, battens across the deck, legs down to the ground
  for (const z of [-hw, hw]) {
    const side: [P3, P3, P3, P3] = [[xFoot, 0.0, z], [xTop, roof - 0.22, z], [xTop, roof, z], [xFoot, yAt(xFoot) + 0.02, z]];
    b.quad(...side).quad(side[1], side[0], side[3], side[2]);
  }
  const battens = k.hi ? 12 : 6;
  for (let i = 1; i < battens; i++) {
    const x = xFoot + (R.length * i) / battens;
    b.box(x, yAt(x), 0, 0.07, 0.035, R.width);
  }
  b.mat(SURF.PAINT, '#5a3d25');
  for (const t of [0.35, 0.7]) {
    const x = xFoot + R.length * t;
    for (const z of [-hw + 0.08, hw - 0.08]) b.bar([x, 0, z], [x, yAt(x) - 0.04, z], 0.09, 4);
  }
  b.pop();
  for (let i = 0; i < R.slices; i++) {
    const x = xFoot + ((i + 0.5) * R.length) / R.slices;
    k.box(k.colliders, 'low', f, x, 0, R.length / R.slices + 0.02, R.width, 0, ((i + 0.5) / R.slices) * roof);
  }
  k.shade.skirt([at(f, xFoot, -hw), at(f, xTop, -hw), at(f, xTop, hw), at(f, xFoot, hw)], 0.5, 0.3, 0.066);

  // The bridge from bus 1's front to bus 2's rear: planks on two beams, a hand rail on each side, a gap you can walk under
  const B = PROPS.bridge;
  const x0 = L / 2 - B.overlap;
  const x1 = L / 2 + B.gap + B.overlap;
  const bw = B.width / 2;
  const top = roof + 0.12;
  const d = k.enter(f);
  d.mat(SURF.PAINT, WOOD).box((x0 + x1) / 2, roof, 0, x1 - x0, 0.12, B.width);
  d.mat(SURF.PAINT, WOOD_DARK);
  for (const z of [-bw + 0.05, bw - 0.05]) d.box((x0 + x1) / 2, roof - 0.16, z, B.gap + 0.4, 0.16, 0.1);
  d.mat(SURF.GLOSS, '#d8dcdf');
  const posts = k.hi ? 5 : 3;
  for (const z of [-bw, bw]) {
    for (let i = 0; i < posts; i++) {
      const x = L / 2 + 0.15 + ((B.gap - 0.3) * i) / (posts - 1);
      d.bar([x, top, z], [x, top + 0.9, z], 0.05, 3);
    }
    d.bar([L / 2 + 0.15, top + 0.9, z], [L / 2 + B.gap - 0.15, top + 0.9, z], 0.05, 3);
  }
  d.pop();
  k.box(k.colliders, 'low', f, (x0 + x1) / 2, 0, x1 - x0, B.width, roof - 0.16, top);
  for (const z of [-bw, bw]) k.box(k.rails, 'prop', f, L / 2 + B.gap / 2, z, B.gap - 0.2, 0.08, top, top + 0.95);

  // Phase 2A: roof cover on the side that faces the middle (an AC unit and a luggage rack on each bus), so a perch has somewhere to duck
  const RC = COVER.busRoof;
  for (const id of ['bus1', 'bus2'] as const) {
    const bf: Frame = PROPS[id];
    const spots = RC[id];
    const r = k.enter(bf, 0.03);
    const { ac, rack } = RC;
    r.mat(SURF.GLOSS, '#d9dcdc').box(spots.ac.x, roof, spots.ac.z, ac.length, ac.height - 0.06, ac.width);
    r.mat(SURF.PAINT, '#3c4247').box(spots.ac.x, roof + ac.height - 0.06, spots.ac.z, ac.length - 0.06, 0.06, ac.width - 0.06);
    r.mat(SURF.PAINT, '#1e2226').cyl(spots.ac.x, roof + ac.height - 0.005, spots.ac.z, 0.27, 0.27, 0.012, k.seg(14));
    if (k.hi) {
      r.mat(SURF.PAINT, '#9aa1a6');
      for (let i = -2; i <= 2; i++) r.box(spots.ac.x + i * 0.19, roof + 0.12, spots.ac.z - ac.width / 2 - 0.004, 0.06, ac.height - 0.3, 0.01);
    }
    // the rack: a yellow rail frame and the bags strapped in it
    r.mat(SURF.GLOSS, '#e9b01c');
    for (const dx of [-rack.length / 2, rack.length / 2]) for (const dz of [-rack.width / 2, rack.width / 2]) r.bar([spots.rack.x + dx, roof, spots.rack.z + dz], [spots.rack.x + dx, roof + rack.height, spots.rack.z + dz], 0.045, 4);
    for (const dz of [-rack.width / 2, rack.width / 2]) r.bar([spots.rack.x - rack.length / 2, roof + rack.height, spots.rack.z + dz], [spots.rack.x + rack.length / 2, roof + rack.height, spots.rack.z + dz], 0.045, 4);
    const bags: Array<[number, number, number, string]> = [[-0.26, 0.42, 0.34, '#7a2e3a'], [0.24, 0.5, 0.3, '#2f4f6e'], [-0.02, 0.2, 0.36, '#4d6b3c']];
    bags.forEach(([dx, h, w, hex], i) => r.mat(SURF.PAINT, hex).box(spots.rack.x + dx, roof + (i === 2 ? 0.42 : 0), spots.rack.z, w, h, rack.width - 0.12));
    r.pop();
    k.box(k.colliders, 'prop', bf, spots.ac.x, spots.ac.z, ac.length + 0.04, ac.width + 0.04, roof, roof + ac.height);
    k.box(k.colliders, 'prop', bf, spots.rack.x, spots.rack.z, rack.length + 0.06, rack.width + 0.06, roof, roof + rack.height);
  }

  // Bus 2's own way up from Orange's half: a stair of stacked crates out of its front, eight columns, every rise under 0.3
  const S2 = COVER.bus2Steps;
  const f2: Frame = PROPS.bus2;
  const rise = roof / S2.steps;
  const c = k.enter(f2);
  for (let j = 1; j < S2.steps; j++) {
    const x = L / 2 + (S2.steps - j - 0.5) * S2.run;
    c.mat(SURF.PAINT, j % 2 ? '#a87648' : '#94633a').box(x, 0, S2.z, S2.run - 0.015, j * rise, S2.width);
    if (k.hi) {
      // a seam at every crate
      c.mat(SURF.PAINT, '#5a3d25');
      for (let n = 1; n < j; n++) c.box(x, n * rise - 0.012, S2.z, S2.run + 0.004, 0.024, S2.width + 0.004, { top: false, bottom: false });
    }
    k.box(k.colliders, 'low', f2, x, S2.z, S2.run + 0.01, S2.width, 0, j * rise);
  }
  c.pop();
  const xs = L / 2 + (S2.steps - 1) * S2.run;
  k.shade.skirt([at(f2, L / 2, S2.z - S2.width / 2), at(f2, xs, S2.z - S2.width / 2), at(f2, xs, S2.z + S2.width / 2), at(f2, L / 2, S2.z + S2.width / 2)], 0.45, 0.35, 0.066);
}

/**
 * Glowing rings round the woofers on all four faces of a speaker cabinet (half-sizes hw along x, hd along z), at the given heights. The
 * floodlights leave the faces towards the middle in shade, so a cabinet seen from a step away (ducked beside it, in Eyes) would be a
 * featureless black slab on the screen without something lit on it
 */
function cabinetRings(b: GeoBuilder, colour: string, x: number, z: number, hw: number, hd: number, ys: readonly number[], seg: number): void {
  b.mat(SURF.LAMP, colour);
  const faces: Array<[number, number, number]> = [[0, 1, hd], [0, -1, hd], [1, 0, hw], [-1, 0, hw]];
  for (const [nx, nz, off] of faces) {
    // along the face, so that (along x up) points out of it: the rings face outwards
    const tx = nz;
    const tz = -nx;
    const r = Math.min(0.2, (nx ? hd : hw) - 0.04);
    for (const y of ys) {
      const cx = x + nx * (off + 0.004);
      const cz = z + nz * (off + 0.004);
      let first = 0;
      for (let a = 0; a <= seg; a++) {
        const c = Math.cos((a / seg) * Math.PI * 2);
        const s = Math.sin((a / seg) * Math.PI * 2);
        const inner = b.vert([cx + tx * c * r * 0.82, y + s * r * 0.82, cz + tz * c * r * 0.82], [nx, 0, nz], 0, 0);
        b.vert([cx + tx * c * r, y + s * r, cz + tz * c * r], [nx, 0, nz], 0, 0);
        if (a === 0) first = inner;
      }
      // inner, outer, next outer, next inner: counter-clockwise seen from outside
      for (let a = 0; a < seg; a++) {
        const i0 = first + a * 2;
        b.tri(i0, i0 + 1, i0 + 3).tri(i0, i0 + 3, i0 + 2);
      }
    }
  }
}

// ---------------------------------------------------------------- DJ stage, crate, bleacher
function stage(k: ArenaKit): void {
  const S = PROPS.stage;
  const f: Frame = S;
  const [hl, hd] = [S.length / 2, S.depth / 2];
  const b = k.enter(f);
  b.mat(SURF.PAINT, '#3d4149').box(0, 0, 0, S.length, S.height - 0.06, S.depth, { top: false });
  b.mat(SURF.PAINT, WOOD).box(0, S.height - 0.06, 0, S.length + 0.08, 0.06, S.depth + 0.08);
  if (k.hi) {
    b.mat(SURF.PAINT, WOOD_DARK);
    for (let z = -hd + 0.45; z < hd; z += 0.45) b.box(0, S.height + 0.001, z, S.length, 0.004, 0.025, { front: false, back: false, left: false, right: false });
  }
  // steps up both ends
  const rise = S.height / S.steps;
  for (const s of [-1, 1]) {
    for (let j = 1; j < S.steps; j++) {
      const x = s * (hl + (S.steps - j - 0.5) * S.stepRun);
      b.mat(SURF.PAINT, j % 2 ? WOOD : '#a87648').box(x, 0, 0, S.stepRun, j * rise, S.stepWidth);
      k.box(k.colliders, 'low', f, x, 0, S.stepRun + 0.01, S.stepWidth, 0, j * rise);
    }
  }
  // DJ desk with two decks, speakers on the back corners and two more on the ground in front
  b.mat(SURF.PAINT, '#22252a').box(0, S.height, -0.55, 1.9, 0.86, 0.72);
  b.mat(SURF.GLOSS, '#3b4046').box(0, S.height + 0.86, -0.55, 1.95, 0.04, 0.76);
  b.mat(SURF.PAINT, '#121315');
  for (const x of [-0.52, 0.52]) b.cyl(x, S.height + 0.9, -0.55, 0.22, 0.22, 0.03, k.seg(14));
  b.mat(SURF.LAMP, '#55e0ff').box(0, S.height + 0.9, -0.55, 0.36, 0.02, 0.3);
  const speaker = (x: number, y: number, z: number, h: number) => {
    b.mat(SURF.PAINT, '#33363d').box(x, y, z, 0.62, h, 0.5);
    // LED bands all the way round: the floodlights leave the side towards the middle in shade, and a cabinet seen from a step away would
    // read as a black hole on the screen without them
    b.mat(SURF.LAMP, '#ff4fd8');
    for (const t of [0.16, 0.5]) b.box(x, y + h * t, z, 0.634, 0.034, 0.514, { top: false, bottom: false });
    b.mat(SURF.LAMP, '#46e0ff').box(x, y + h - 0.07, z, 0.634, 0.034, 0.514, { top: false, bottom: false });
    cabinetRings(b, '#46e0ff', x, z, 0.31, 0.25, [y + h * 0.3, y + h * 0.7], k.hi ? 12 : 8);
    if (!k.hi) return;
    b.mat(SURF.PAINT, '#5f646c');
    for (const t of [0.3, 0.7]) {
      const i = b.vert([x, y + h * t, z + 0.252], [0, 0, 1], 0, 0);
      for (let a = 0; a <= 10; a++) b.vert([x + Math.cos((a / 10) * Math.PI * 2) * 0.2, y + h * t + Math.sin((a / 10) * Math.PI * 2) * 0.2, z + 0.252], [0, 0, 1], 0, 0);
      for (let a = 0; a < 10; a++) b.tri(i, i + 1 + a, i + 2 + a);
    }
  };
  for (const x of [-hl + 0.45, hl - 0.45]) speaker(x, S.height, -hd + 0.35, 1.1);
  for (const x of [-1.7, 1.7]) speaker(x, 0, hd + 0.45, 1.35);
  // a backdrop truss with the fest banner
  b.mat(SURF.GLOSS, '#c9ced2');
  for (const x of [-2.2, 2.2]) b.bar([x, S.height, -hd + 0.08], [x, 3.7, -hd + 0.08], 0.1, 4);
  b.bar([-2.25, 3.65, -hd + 0.08], [2.25, 3.65, -hd + 0.08], 0.12, 4);
  b.pop();
  k.print.push(f.u, 0, f.v, -f.a);
  k.printed([-2.05, 2.25, -hd + 0.14], [2.05, 2.25, -hd + 0.14], [2.05, 3.55, -hd + 0.14], [-2.05, 3.55, -hd + 0.14], LEAGUE_ATLAS.banners[2]);
  k.printed([2.05, 2.25, -hd + 0.02], [-2.05, 2.25, -hd + 0.02], [-2.05, 3.55, -hd + 0.02], [2.05, 3.55, -hd + 0.02], LEAGUE_ATLAS.banners[0]);
  k.print.pop();
  // Phase 2A: a waist-high console along the front edge, cover for whoever holds the stage (the steps at both ends stay open)
  const K = COVER.console;
  const kb = k.enter(f);
  kb.mat(SURF.PAINT, '#24272c').box(K.x, S.height, K.z, K.length, K.height - 0.05, K.depth);
  kb.mat(SURF.GLOSS, '#3b4046').box(K.x, S.height + K.height - 0.05, K.z, K.length + 0.04, 0.05, K.depth + 0.04);
  kb.mat(SURF.LAMP, '#ff4fd8').box(K.x, S.height + 0.3, K.z + K.depth / 2 + 0.004, K.length - 0.2, 0.05, 0.01, { back: false });
  kb.mat(SURF.LAMP, '#46e0ff').box(K.x, S.height + 0.42, K.z + K.depth / 2 + 0.004, K.length - 0.5, 0.03, 0.01, { back: false });
  kb.pop();
  k.box(k.colliders, 'prop', f, K.x, K.z, K.length + 0.04, K.depth + 0.04, S.height, S.height + K.height);
  k.box(k.colliders, 'low', f, 0, 0, S.length, S.depth, 0, S.height);
  k.box(k.colliders, 'prop', f, 0, -0.55, 1.95, 0.76, S.height, S.height + 0.92);
  for (const x of [-hl + 0.45, hl - 0.45]) k.box(k.colliders, 'prop', f, x, -hd + 0.35, 0.64, 0.52, S.height, S.height + 1.1);
  for (const x of [-1.7, 1.7]) k.box(k.colliders, 'prop', f, x, hd + 0.45, 0.64, 0.52, 0, 1.35);
  for (const x of [-2.2, 2.2]) k.thin.cyl('prop', ...at(f, x, -hd + 0.08), 0.1, S.height, 3.7, 5);
  k.shade.skirt([at(f, -hl - 1.8, -hd), at(f, hl + 1.8, -hd), at(f, hl + 1.8, hd + 0.8), at(f, -hl - 1.8, hd + 0.8)], 0.8, 0.55, 0.068);
}

function crate(k: ArenaKit): void {
  const C = PROPS.crate;
  const s = C.size;
  const b = k.solid;
  b.mat(SURF.PAINT, '#94633a').box(C.u, 0, C.v, s, s, s);
  b.mat(SURF.PAINT, '#6e4528');
  const h = s / 2 + 0.012;
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
    // an X of planks on every side
    const p = (x: number, y: number): P3 => [C.u + nx * h + (nz ? x : 0), y, C.v + nz * h + (nx ? x : 0)];
    b.bar(p(-h + 0.08, 0.06), p(h - 0.08, s - 0.06), 0.07, 4).bar(p(h - 0.08, 0.06), p(-h + 0.08, s - 0.06), 0.07, 4);
  }
  // Glowing seams round the lid: the supply drop everyone runs for
  b.mat(SURF.LAMP, '#ffd75a');
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) b.box(C.u + nx * (h + 0.005), s - 0.09, C.v + nz * (h + 0.005), nz ? s : 0.02, 0.05, nx ? s : 0.02);
  k.colliders.box('prop', C.u, C.v, s + 0.05, s + 0.05, 0, s);
  k.glow.pool(C.u, C.v, 2.4, 2.4, '#ffcf5a', 0.42, 0.0);
  k.glow.billboard(C.u - 0.15, s + 0.65, C.v - 0.1, 0.75, '#46e0ff', 0.55, 0.4);
  k.glow.billboard(C.u + 0.2, s + 1.05, C.v + 0.15, 0.85, '#ff4fd8', 0.5, 2.2);
  k.glow.billboard(C.u, s + 0.2, C.v, 1.1, '#ffd75a', 0.35, 1.3);
  k.shade.blob(C.u, C.v, 1.1, 0.55);
}

function bleacher(k: ArenaKit): void {
  const B = PROPS.bleacher;
  const f: Frame = B;
  const b = k.enter(f);
  // tiers rise away from the pitch (-z in its frame); the front is z = 0
  for (let t = 0; t < B.tiers; t++) {
    const z = -(t + 0.5) * B.tread;
    const y1 = (t + 1) * B.rise;
    b.mat(SURF.GLOSS, '#7d8489').box(0, 0, z, B.length, y1 - 0.06, B.tread - 0.04, { top: false });
    b.mat(SURF.PAINT, t % 2 ? WOOD : '#a87648').box(0, y1 - 0.06, z, B.length + 0.06, 0.06, B.tread);
    k.box(k.colliders, 'low', f, 0, z, B.length, B.tread, 0, y1);
  }
  // a rail along the back
  const zb = -B.tiers * B.tread + 0.05;
  const yb = B.tiers * B.rise;
  b.mat(SURF.GLOSS, '#c9ced2');
  for (const x of [-B.length / 2 + 0.1, 0, B.length / 2 - 0.1]) b.bar([x, yb, zb], [x, yb + 0.9, zb], 0.06, 4);
  b.bar([-B.length / 2 + 0.1, yb + 0.9, zb], [B.length / 2 - 0.1, yb + 0.9, zb], 0.06, 4);
  b.pop();
  k.box(k.rails, 'prop', f, 0, zb, B.length, 0.1, yb, yb + 0.95);
  k.shade.skirt([at(f, -B.length / 2, 0.2), at(f, B.length / 2, 0.2), at(f, B.length / 2, -B.tiers * B.tread), at(f, -B.length / 2, -B.tiers * B.tread)], 0.7, 0.5, 0.068);
}

// ---------------------------------------------------------------- Cricket nets, tyres, drums
function cricketNets(k: ArenaKit): void {
  for (const N of PROPS.nets) {
    const f: Frame = N;
    const [hl, hw] = [N.length / 2, N.width / 2];
    const b = k.enter(f);
    b.mat(SURF.GLOSS, '#2f7a4c');
    for (const x of [-hl, hl]) for (const z of [-hw, hw]) b.bar([x, 0, z], [x, N.height, z], 0.07, 4);
    for (const z of [-hw, hw]) b.bar([-hl, N.height, z], [hl, N.height, z], 0.06, 4);
    for (const x of [-hl, hl]) b.bar([x, N.height, -hw], [x, N.height, hw], 0.06, 4);
    b.pop();
    k.print.push(f.u, 0, f.v, -f.a);
    for (const z of [-hw, hw]) k.net(-hl, hl, z, 0.02, N.height);
    // the roof net
    const p: P3[] = [[-hl, N.height, hw], [hl, N.height, hw], [hl, N.height, -hw], [-hl, N.height, -hw]];
    k.printed(p[0], p[1], p[2], p[3], LEAGUE_ATLAS.net);
    k.printed(p[1], p[0], p[3], p[2], LEAGUE_ATLAS.net);
    k.print.pop();
    for (const z of [-hw, hw]) k.box(k.thin, 'prop', f, 0, z, N.length + 0.14, 0.1, 0, N.height);
  }
  // Old tyres: a stack of three and two lying flat
  const tyre = (u: number, v: number, y: number) => {
    k.solid.mat(SURF.PAINT, '#1d1e20').lathe(u, v, [[0.2, y], [0.33, y + 0.015], [0.38, y + 0.12], [0.33, y + 0.225], [0.2, y + 0.24]], k.seg(12));
    k.solid.mat(SURF.PAINT, '#121314').ring(u, v, 0, 0.2, y + 0.06, k.seg(10));
  };
  const T = PROPS.tyres;
  for (const y of [0, 0.24, 0.48]) tyre(T.u, T.v, y);
  k.colliders.cyl('prop', T.u, T.v, 0.4, 0, 0.72, 8);
  for (const [du, dv] of [[0.85, 0.3], [0.35, 0.95]] as const) {
    tyre(T.u + du, T.v + dv, 0);
    k.colliders.cyl('low', T.u + du, T.v + dv, 0.4, 0, 0.24, 8);
  }
  k.shade.blob(T.u + 0.4, T.v + 0.4, 1.4, 0.5);
  // Blue drums
  const D = PROPS.drums;
  for (const [du, dv] of [[0, 0], [0.68, 0.1], [0.3, 0.64], [-0.4, 0.55]] as const) {
    const [u, v] = [D.u + du, D.v + dv];
    k.solid.mat(SURF.GLOSS, '#2c5ea8').cyl(u, 0, v, 0.3, 0.3, 0.88, k.seg(12));
    if (k.hi) k.solid.mat(SURF.GLOSS, '#244d8b').cyl(u, 0.28, v, 0.31, 0.31, 0.05, 12, { top: false }).cyl(u, 0.6, v, 0.31, 0.31, 0.05, 12, { top: false });
    k.colliders.cyl('prop', u, v, 0.32, 0, 0.88, 8);
  }
  k.shade.blob(D.u + 0.15, D.v + 0.35, 1.3, 0.5);
}

// ---------------------------------------------------------------- Orange half: banners, cans, van, benches, trunk, tower, cart, stall
function banners(k: ArenaKit): void {
  PROPS.banners.forEach((B, i) => {
    const f: Frame = B;
    const b = k.enter(f);
    b.mat(SURF.GLOSS, '#c9ced2');
    for (const x of [-1.28, 1.28]) {
      b.bar([x, 0, 0], [x, 1.98, 0], 0.07, 4);
      b.box(x, 0, 0, 0.5, 0.05, 0.36);
    }
    b.bar([-1.28, 1.95, 0], [1.28, 1.95, 0], 0.06, 4);
    b.pop();
    k.print.push(f.u, 0, f.v, -f.a);
    // the art faces the Orange tent (+z here); its back shows another banner
    k.printed([-1.22, 0.42, 0.02], [1.22, 0.42, 0.02], [1.22, 1.9, 0.02], [-1.22, 1.9, 0.02], LEAGUE_ATLAS.banners[i % 3]);
    k.printed([1.22, 0.42, -0.02], [-1.22, 0.42, -0.02], [-1.22, 1.9, -0.02], [1.22, 1.9, -0.02], LEAGUE_ATLAS.banners[(i + 1) % 3]);
    k.print.pop();
    k.box(k.colliders, 'prop', f, 0, 0, 2.62, 0.16, 0, 1.98);
    k.shade.skirt([at(f, -1.3, -0.25), at(f, 1.3, -0.25), at(f, 1.3, 0.25), at(f, -1.3, 0.25)], 0.4, 0.35, 0.068);
  });
}

function waterCans(k: ArenaKit): void {
  const C = PROPS.waterCans;
  const can = (u: number, y: number, v: number) => {
    k.solid.mat(SURF.GLOSS, '#4a93dc').cyl(u, y, v, 0.2, 0.2, 0.3, k.seg(10), { top: false });
    k.solid.cyl(u, y + 0.3, v, 0.2, 0.08, 0.08, k.seg(10), { top: false });
    k.solid.mat(SURF.PAINT, '#f2f4f5').cyl(u, y + 0.38, v, 0.07, 0.07, 0.05, 6);
  };
  const ring: P2[] = [[0, 0], [0.42, 0], [-0.42, 0], [0.21, 0.37], [-0.21, 0.37], [0.21, -0.37], [-0.21, -0.37]];
  ring.forEach(([du, dv]) => can(C.u + du, 0, C.v + dv));
  for (const [du, dv] of [[0.21, 0.12], [-0.21, 0.12], [0, -0.24]] as const) can(C.u + du, 0.43, C.v + dv);
  k.colliders.cyl('prop', C.u, C.v, 0.66, 0, 0.86, 10);
  k.shade.blob(C.u, C.v, 1.0, 0.5);
}

function van(k: ArenaKit): void {
  const V = PROPS.van;
  const f: Frame = V;
  const [L, W, H] = [V.length, V.width, V.height];
  const b = k.enter(f, 0.03);
  // body along local x, nose at +x
  b.mat(SURF.GLOSS, '#eef0f1').box(-0.25, 0.32, 0, L - 0.5, H - 0.32, W, { bottom: true });
  b.box(L / 2 - 0.25, 0.32, 0, 0.5, 0.62, W - 0.04, { bottom: true });
  b.mat(SURF.GLOSS, '#1d2329');
  for (const s of [-1, 1]) {
    const z = s * (W / 2 + 0.005);
    const pane: [P3, P3, P3, P3] = [[-L / 2 + 0.5, 1.0, z], [L / 2 - 0.6, 1.0, z], [L / 2 - 0.6, H - 0.12, z], [-L / 2 + 0.5, H - 0.12, z]];
    if (s > 0) b.quad(...pane);
    else b.quad(pane[1], pane[0], pane[3], pane[2]);
  }
  b.quad([L / 2 - 0.5 + 0.005, 0.98, W / 2 - 0.1], [L / 2 - 0.5 + 0.005, 0.98, -W / 2 + 0.1], [L / 2 - 0.5 + 0.005, H - 0.1, -W / 2 + 0.1], [L / 2 - 0.5 + 0.005, H - 0.1, W / 2 - 0.1]);
  b.mat(SURF.PAINT, '#8a1f2b').box(-0.25, 0.62, 0, L - 0.48, 0.1, W + 0.02, { top: false, bottom: false });
  b.mat(SURF.LAMP, '#fff3d6');
  for (const s of [-1, 1]) b.box(L / 2 + 0.005, 0.72, s * (W / 2 - 0.22), 0.02, 0.12, 0.26);
  b.push(0, 0, 0, Math.PI / 2);
  for (const s of [1, -1]) for (const z of [-L * 0.3, L * 0.3]) wheel(b, s * (W / 2 - 0.08), z, 0.32, 0.2, s, k.seg(10));
  b.pop();
  b.pop();
  k.box(k.colliders, 'car', f, 0, 0, L + 0.06, W + 0.06, 0, H);
  k.shade.skirt([at(f, -L / 2, -W / 2), at(f, L / 2, -W / 2), at(f, L / 2, W / 2), at(f, -L / 2, W / 2)], 0.8, 0.6, 0.068);
}

function benchesAndTrunk(k: ArenaKit): void {
  for (const B of PROPS.benches) {
    k.enter(B);
    woodBench(k, 1.9);
    k.solid.pop();
    k.box(k.colliders, 'low', B, 0, 0, 1.9, 0.46, 0, 0.48);
    k.shade.blob(B.u, B.v, 1.0, 0.35);
  }
  const T = PROPS.trunk;
  const b = k.enter(T);
  b.mat(SURF.PAINT, '#7c4f2d').box(0, 0, 0, 1.2, 0.5, 0.66);
  b.mat(SURF.PAINT, '#5c3a20').box(0, 0.5, 0, 1.24, 0.12, 0.7);
  b.mat(SURF.GLOSS, '#c9a54a');
  for (const x of [-0.42, 0.42]) b.box(x, 0, 0, 0.06, 0.63, 0.72);
  b.pop();
  k.box(k.colliders, 'prop', T, 0, 0, 1.26, 0.72, 0, 0.62);
  k.shade.blob(T.u, T.v, 0.9, 0.45);
}

function tower(k: ArenaKit): void {
  const T = PROPS.tower;
  const f: Frame = { u: T.u, v: T.v, a: 0 };
  const h = T.size / 2;
  const b = k.enter(f);
  b.mat(SURF.PAINT, WOOD_DARK);
  for (const x of [-h + 0.1, h - 0.1]) for (const z of [-h + 0.1, h - 0.1]) b.box(x, 0, z, 0.18, T.deck + 1.0, 0.18);
  if (k.hi) for (const z of [-h + 0.1, h - 0.1]) b.bar([-h + 0.1, 0.2, z], [h - 0.1, T.deck - 0.2, z], 0.08, 4).bar([h - 0.1, 0.2, z], [-h + 0.1, T.deck - 0.2, z], 0.08, 4);
  b.mat(SURF.PAINT, WOOD).box(0, T.deck - 0.12, 0, T.size, 0.12, T.size, { bottom: true });
  // rails on three sides; the stairs come up on the +u side
  b.mat(SURF.PAINT, '#a87648');
  for (const [x0, z0, x1, z1] of [[-h + 0.1, -h + 0.1, h - 0.1, -h + 0.1], [-h + 0.1, h - 0.1, h - 0.1, h - 0.1], [-h + 0.1, -h + 0.1, -h + 0.1, h - 0.1]] as const) {
    for (const y of [T.deck + 0.5, T.deck + 0.95]) b.bar([x0, y, z0], [x1, y, z1], 0.07, 4);
  }
  // stairs
  const rise = T.deck / T.steps;
  for (let j = 1; j < T.steps; j++) {
    const x = h + (T.steps - j - 0.5) * T.stepRun;
    b.mat(SURF.PAINT, j % 2 ? WOOD : '#a87648').box(x, j * rise - 0.07, 0, T.stepRun, 0.07, T.stepWidth);
    k.box(k.colliders, 'low', f, x, 0, T.stepRun + 0.01, T.stepWidth, 0, j * rise);
  }
  b.mat(SURF.PAINT, WOOD_DARK);
  const xFoot = h + (T.steps - 1) * T.stepRun;
  for (const z of [-T.stepWidth / 2, T.stepWidth / 2]) b.quad([xFoot, 0, z], [h, T.deck - 0.25, z], [h, T.deck - 0.05, z], [xFoot, 0.2, z]).quad([h, T.deck - 0.25, z], [xFoot, 0, z], [xFoot, 0.2, z], [h, T.deck - 0.05, z]);
  // a whistle-red flag on the corner post
  b.mat(SURF.PAINT, '#d83a2a').quad([-h + 0.1, T.deck + 1.0, -h + 0.1], [-h - 0.5, T.deck + 0.85, -h + 0.1], [-h - 0.5, T.deck + 1.25, -h + 0.1], [-h + 0.1, T.deck + 1.35, -h + 0.1]);
  b.pop();
  k.box(k.colliders, 'low', f, 0, 0, T.size, T.size, T.deck - 0.12, T.deck);
  for (const x of [-h + 0.1, h - 0.1]) for (const z of [-h + 0.1, h - 0.1]) k.thin.box('prop', T.u + x, T.v + z, 0.2, 0.2, 0, T.deck + 1.0);
  // Phase 2A: fest banners tied on the rails towards Blue (-u) and towards the middle (-v): cover in front, open from behind
  k.print.push(f.u, 0, f.v, 0);
  const [y0, y1] = [T.deck + 0.06, T.deck + 0.94];
  const [p0, p1] = [-h + 0.22, h - 0.22];
  const xr = -h + 0.1 - 0.05;
  k.printed([xr, y0, p0], [xr, y0, p1], [xr, y1, p1], [xr, y1, p0], LEAGUE_ATLAS.banners[1]);
  k.printed([xr + 0.02, y0, p1], [xr + 0.02, y0, p0], [xr + 0.02, y1, p0], [xr + 0.02, y1, p1], LEAGUE_ATLAS.banners[2]);
  const zr = -h + 0.1 - 0.05;
  k.printed([p1, y0, zr], [p0, y0, zr], [p0, y1, zr], [p1, y1, zr], LEAGUE_ATLAS.banners[0]);
  k.printed([p0, y0, zr + 0.02], [p1, y0, zr + 0.02], [p1, y1, zr + 0.02], [p0, y1, zr + 0.02], LEAGUE_ATLAS.banners[1]);
  k.print.pop();
  k.thin.box('prop', T.u, T.v - h + 0.1, T.size, 0.12, T.deck, T.deck + 1.0);
  k.rails.box('prop', T.u, T.v + h - 0.1, T.size, 0.1, T.deck, T.deck + 1.0);
  k.thin.box('prop', T.u - h + 0.1, T.v, 0.12, T.size, T.deck, T.deck + 1.0);
  k.shade.skirt([[T.u - h, T.v - h], [T.u + h + T.steps * T.stepRun, T.v - h], [T.u + h + T.steps * T.stepRun, T.v + h], [T.u - h, T.v + h]], 0.9, 0.5, 0.068);
}

function teaCartAndStall(k: ArenaKit): void {
  const C = PROPS.teaCart;
  const b = k.enter(C);
  b.mat(SURF.GLOSS, '#c9ced2').box(0, 0.36, 0, 1.3, 0.6, 0.66, { bottom: true });
  b.mat(SURF.PAINT, '#2a6f9e').box(0, 0.62, 0.335, 1.3, 0.14, 0.01, { top: false, bottom: false });
  b.mat(SURF.GLOSS, '#b4bac0').cyl(-0.35, 0.96, 0, 0.18, 0.15, 0.36, k.seg(10));
  b.mat(SURF.GLOSS, '#e9e2c6');
  for (const x of [0.15, 0.4]) b.cyl(x, 0.96, 0.05, 0.09, 0.09, 0.24, 6);
  b.push(0, 0, 0, Math.PI / 2);
  for (const s of [1, -1]) wheel(b, s * 0.36, 0.3, 0.32, 0.06, s, k.seg(10));
  b.pop();
  b.pop();
  k.box(k.colliders, 'prop', C, 0, 0, 1.4, 0.8, 0, 1.25);
  k.shade.blob(C.u, C.v, 0.95, 0.45);

  const S = PROPS.foodStall;
  const f: Frame = S;
  const [hw, hd] = [S.width / 2, S.depth / 2];
  const s = k.enter(f);
  // counter faces the pitch (-v in the arena, -z here)
  s.mat(SURF.PAINT, '#f3e7cf').box(0, 0, -hd + 0.3, S.width, 0.95, 0.6);
  s.mat(SURF.PAINT, '#ee7418').box(0, 0.95, -hd + 0.3, S.width + 0.06, 0.05, 0.66);
  s.mat(SURF.GLOSS, '#dfe2e4');
  for (const x of [-hw, hw]) for (const z of [-hd, hd]) s.bar([x, 0, z], [x, 2.4, z], 0.07, 4);
  // striped gable roof, ridge along x
  const stripes = k.hi ? 8 : 4;
  for (let i = 0; i < stripes; i++) {
    const [x0, x1] = [-hw - 0.15 + ((S.width + 0.3) * i) / stripes, -hw - 0.15 + ((S.width + 0.3) * (i + 1)) / stripes];
    const col = i % 2 ? '#f6f3ea' : '#ee7418';
    for (const z of [-1, 1]) {
      const e = z * (hd + 0.15);
      const top: [P3, P3, P3, P3] = z > 0 ? [[x0, 2.4, e], [x1, 2.4, e], [x1, 2.85, 0], [x0, 2.85, 0]] : [[x1, 2.4, e], [x0, 2.4, e], [x0, 2.85, 0], [x1, 2.85, 0]];
      s.mat(SURF.PAINT, col).quad(...top);
      s.mat(SURF.PAINT, i % 2 ? '#cfccc4' : '#b9520c').quad(top[1], top[0], top[3], top[2]);
    }
  }
  // snacks on the counter
  s.mat(SURF.PAINT, '#e8a23a');
  for (const x of [-0.8, -0.3, 0.3, 0.8]) s.box(x, 1.0, -hd + 0.3, 0.32, 0.12, 0.28);
  s.pop();
  k.box(k.colliders, 'prop', f, 0, -hd + 0.3, S.width + 0.06, 0.66, 0, 1.0);
  for (const x of [-hw, hw]) k.thin.cyl('prop', ...at(f, x, hd), 0.08, 0, 2.4, 5);
  k.shade.blob(S.u, S.v, 1.9, 0.4);
}

// ---------------------------------------------------------------- Phase 2A: hide-and-hit cover
function midCover(k: ArenaKit): void {
  const C = COVER;
  // A road case on its side, tipped against a smaller one: black, aluminium edges and latches
  {
    const F = C.flightCase;
    const b = k.enter(F);
    b.mat(SURF.PAINT, '#202326').box(-F.length / 2 + 0.3, 0, 0.12, 0.5, 0.16, 0.5);
    b.pushMatrix(new THREE.Matrix4().makeRotationZ(-0.1));
    b.mat(SURF.PAINT, '#26292d').box(0, 0.02, 0, F.length, F.height - 0.1, F.depth);
    b.mat(SURF.GLOSS, '#c9ced2');
    for (const y of [0.02, F.height - 0.12]) for (const z of [-F.depth / 2, F.depth / 2]) b.box(0, y, z, F.length + 0.03, 0.05, 0.05);
    for (const x of [-F.length / 2, F.length / 2]) for (const z of [-F.depth / 2, F.depth / 2]) b.box(x, 0.02, z, 0.05, F.height - 0.1, 0.05);
    b.mat(SURF.GLOSS, '#e3c25a');
    for (const x of [-0.35, 0.35]) b.box(x, F.height * 0.5, F.depth / 2 + 0.02, 0.12, 0.1, 0.03);
    b.pop();
    b.pop();
    k.box(k.colliders, 'prop', F, 0, 0, F.length + 0.1, F.depth + 0.06, 0, F.height);
    k.shade.blob(F.u, F.v, 1.0, 0.5);
  }
  // A cricket scoreboard: a green board on a base, team strips and white number plates, both faces
  {
    const F = C.scoreboard;
    const b = k.enter(F);
    const [hl, hd] = [F.length / 2, F.depth / 2];
    b.mat(SURF.PAINT, '#1f4a32').box(0, 0, 0, F.length, F.height - 0.1, F.depth);
    b.mat(SURF.PAINT, '#efe8d4').box(0, F.height - 0.1, 0, F.length + 0.06, 0.1, F.depth + 0.06);
    for (const s of [-1, 1]) {
      const z = s * (hd + 0.006);
      b.mat(SURF.PAINT, TEAM_COLOURS.blue.jersey).box(-hl / 2, F.height - 0.34, z, hl - 0.2, 0.16, 0.012);
      b.mat(SURF.PAINT, TEAM_COLOURS.orange.jersey).box(hl / 2, F.height - 0.34, z, hl - 0.2, 0.16, 0.012);
      b.mat(SURF.PAINT, '#f6f3ea');
      for (const x of [-hl / 2 - 0.2, -hl / 2 + 0.2, hl / 2 - 0.2, hl / 2 + 0.2]) b.box(x, F.height - 0.72, z, 0.3, 0.3, 0.012);
      if (k.hi) for (const x of [-hl + 0.25, 0, hl - 0.25]) b.box(x, 0.16, z, 0.36, 0.08, 0.012);
    }
    b.mat(SURF.GLOSS, '#8d949a');
    for (const x of [-hl + 0.15, hl - 0.15]) b.bar([x, 0, -hd - 0.55], [x, F.height - 0.25, -hd], 0.06, 4);
    b.pop();
    k.box(k.colliders, 'prop', F, 0, 0, F.length + 0.04, F.depth + 0.06, 0, F.height);
    k.box(k.rails, 'prop', F, 0, -hd - 0.3, F.length - 0.2, 0.5, 0, 0.5);
    k.shade.skirt([at(F, -hl, -hd - 0.4), at(F, hl, -hd - 0.4), at(F, hl, hd), at(F, -hl, hd)], 0.4, 0.4, 0.068);
  }
  // Speaker boxes, two stacked and one beside: an L to peek round
  {
    const F = C.speakers;
    const b = k.enter(F);
    const cab = (x: number, y: number, z: number, h: number) => {
      b.mat(SURF.PAINT, '#33363d').box(x, y, z, 0.75, h, 0.56);
      // a glowing band round each cabinet, as on the stage's speakers: never a black slab up close
      b.mat(SURF.LAMP, h > 0.6 ? '#46e0ff' : '#ff4fd8').box(x, y + h - 0.07, z, 0.764, 0.028, 0.574, { top: false, bottom: false });
      cabinetRings(b, '#ff4fd8', x, z, 0.375, 0.28, (h > 0.6 ? [0.32, 0.72] : [0.5]).map((t) => y + h * t), k.hi ? 12 : 8);
      b.mat(SURF.PAINT, '#5f646c');
      const n = k.hi ? 12 : 8;
      for (const t of h > 0.6 ? [0.32, 0.72] : [0.5]) {
        const i = b.vert([x, y + h * t, z + 0.282], [0, 0, 1], 0, 0);
        for (let a = 0; a <= n; a++) b.vert([x + Math.cos((a / n) * Math.PI * 2) * 0.2, y + h * t + Math.sin((a / n) * Math.PI * 2) * 0.2, z + 0.282], [0, 0, 1], 0, 0);
        for (let a = 0; a < n; a++) b.tri(i, i + 1 + a, i + 2 + a);
      }
    };
    cab(0, 0, 0, 0.62);
    cab(0.06, 0.62, -0.02, 0.56);
    cab(0.86, 0, 0.12, 0.62);
    b.pop();
    k.box(k.colliders, 'prop', F, 0.03, -0.01, 0.84, 0.62, 0, 1.18);
    k.box(k.colliders, 'prop', F, 0.86, 0.12, 0.79, 0.6, 0, 0.62);
    k.shade.blob(F.u + 0.4, F.v, 1.1, 0.5);
  }
  // Kabaddi mats, stacked any old way: waist high, a place to crouch
  {
    const F = C.mats;
    const b = k.enter(F);
    const cols = ['#c0392b', '#2b6cb0', '#e0b12a', '#c0392b', '#2b6cb0'];
    const t = F.height / cols.length;
    cols.forEach((hex, i) => b.mat(SURF.PAINT, hex).box(Math.sin(i * 2.1) * 0.05, i * t, Math.cos(i * 1.7) * 0.04, F.length - 0.1, t - 0.008, F.depth - 0.1));
    b.pop();
    k.box(k.colliders, 'prop', F, 0, 0, F.length + 0.02, F.depth + 0.02, 0, F.height);
    k.shade.blob(F.u, F.v, 1.1, 0.45);
  }
}

function flankCover(k: ArenaKit): void {
  // North flank behind the buses: a stack of blue bottle crates and two towers of red plastic chairs
  {
    const F = COVER.bisleri;
    const b = k.enter(F);
    const ch = F.height / 3;
    for (const x of [-F.length / 4, F.length / 4])
      for (let i = 0; i < 3; i++) {
        b.mat(SURF.GLOSS, i % 2 ? '#2a6fc0' : '#2f7fd4').box(x, i * ch, 0, F.length / 2 - 0.03, ch - 0.02, F.depth);
        if (k.hi && i === 2) {
          b.mat(SURF.PAINT, '#e8f1f8');
          for (const dx of [-0.2, 0, 0.2]) for (const dz of [-0.15, 0.15]) b.cyl(x + dx, F.height - 0.02, dz, 0.035, 0.035, 0.03, 5);
        }
      }
    b.pop();
    k.box(k.colliders, 'prop', F, 0, 0, F.length + 0.04, F.depth + 0.04, 0, F.height);
    k.shade.blob(F.u, F.v, 1.0, 0.5);
  }
  {
    const F = COVER.chairs;
    const b = k.enter(F);
    for (const x of [-F.length / 4, F.length / 4]) {
      b.mat(SURF.GLOSS, '#c8282e').box(x, 0.0, 0.05, F.length / 2 - 0.06, 0.82, F.depth - 0.12);
      b.box(x, 0.45, -F.depth / 2 + 0.06, F.length / 2 - 0.06, F.height - 0.45, 0.08);
      b.mat(SURF.PAINT, '#9c1d22');
      for (let y = 0.12; y < 0.82; y += k.hi ? 0.08 : 0.16) b.box(x, y, 0.05, F.length / 2 - 0.03, 0.02, F.depth - 0.1, { top: false, bottom: false });
    }
    b.pop();
    k.box(k.colliders, 'prop', F, 0, 0, F.length + 0.04, F.depth + 0.04, 0, F.height);
    k.shade.blob(F.u, F.v, 0.9, 0.5);
  }
  // Orange's water cans: a chest-high wall of 20 litre cans along v, with a shorter leg along u (an L of peek corners)
  {
    const W = COVER.canWall;
    const can = (u: number, y: number, v: number) => {
      k.solid.mat(SURF.GLOSS, '#4a93dc').cyl(u, y, v, 0.2, 0.2, 0.3, k.seg(10), { top: false });
      k.solid.cyl(u, y + 0.3, v, 0.2, 0.08, 0.08, k.seg(10), { top: false });
      k.solid.mat(SURF.PAINT, '#f2f4f5').cyl(u, y + 0.38, v, 0.07, 0.07, 0.05, 6);
    };
    const n = Math.round((W.v1 - W.v0) / 0.42) + 1;
    for (let t = 0; t < W.tiers; t++) for (let i = 0; i < n - (t === W.tiers - 1 ? 1 : 0); i++) can(W.u, t * 0.43, W.v0 + i * 0.42 + (t === W.tiers - 1 ? 0.21 : 0));
    for (let t = 0; t < 2; t++) for (const du of [0.42, 0.84]) can(W.u - du, t * 0.43, W.v0);
    k.colliders.box('prop', W.u, (W.v0 + W.v1) / 2, 0.46, W.v1 - W.v0 + 0.46, 0, W.tiers * 0.43);
    k.colliders.box('prop', W.u - 0.63, W.v0, W.leg, 0.46, 0, 0.86);
    k.shade.blob(W.u - 0.2, (W.v0 + W.v1) / 2 - 0.2, 1.3, 0.5);
  }
}

// ---------------------------------------------------------------- Assembly
const toArena = new THREE.Matrix4().compose(
  new THREE.Vector3(ARENA.centre.x, 0, ARENA.centre.z),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ARENA.yaw),
  new THREE.Vector3(1, 1, 1)
);

const worldSolids = (set: ColliderSet): Solid[] => set.solids.map((s) => ({ ...s, pts: s.pts.map(([u, v]) => toWorld(u, v) as P2) }));

function collide(solids: Solid[]): THREE.BufferGeometry {
  const set = new ColliderSet();
  set.solids.push(...solids);
  return set.build();
}

const cache = new Map<boolean, ArenaGeometry>();

/** The arena for one detail tier, built once (React remounts and later matches reuse the buffers) */
export function buildArena(highDetail: boolean): ArenaGeometry {
  const hit = cache.get(highDetail);
  if (hit) return hit;
  const k = new ArenaKit(highDetail);
  floor(k);
  barricade(k);
  floodlights(k);
  tent(k, 'blue');
  tent(k, 'orange');
  goal(k, -1);
  goal(k, 1);
  buses(k);
  stage(k);
  crate(k);
  bleacher(k);
  cricketNets(k);
  banners(k);
  waterCans(k);
  van(k);
  benchesAndTrunk(k);
  tower(k);
  teaCartAndStall(k);
  midCover(k);
  flankCover(k);
  const moved = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(toArena);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  };
  const solid = moved(k.solid.build());
  const print = moved(k.print.build());
  print.deleteAttribute('surf');
  print.deleteAttribute('color');
  const solids = worldSolids(k.colliders);
  const blocking = worldSolids(k.thin);
  const thinSolids = [...blocking, ...worldSolids(k.rails)];
  const out: ArenaGeometry = {
    solid,
    print,
    glow: moved(k.glow.build()),
    shade: moved(k.shade.build()),
    collider: collide(solids),
    thinCollider: collide(thinSolids),
    solids,
    thinSolids,
    // the barricade's tall stop is only there for players: a splash that clears the boards just lands outside
    cover: [...solids, ...blocking.filter((s) => s.tag !== 'fence')],
  };
  cache.set(highDetail, out);
  return out;
}
