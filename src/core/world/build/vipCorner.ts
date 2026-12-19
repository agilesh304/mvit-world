import * as THREE from 'three';
import type { CampusContext } from './context';
import { SURF, type GeoBuilder, type P2, type P3 } from '../geo';
import { wheel } from './props';
import {
  LOUNGE_FLOOR, LOUNGE_YAW, VIP_BOX, VIP_CAR, VIP_CARPET, VIP_CARPET_END, VIP_GUARDS, VIP_LAMP, VIP_ON, VIP_POST_X, VIP_POST_Z, VIP_ROT, VIP_SOFA,
  VIP_TABLE, loungeAt, vipAt, vipGroundAt, vipGroundY,
} from '../vipCorner';
import { GAZEBO_ENTRANCE } from '../layout';

/**
 * Sheru Bhai's VIP corner (vipCorner.ts), the static part: his car on the plaza by the kerb, the locked Petition Box and the brass stanchions
 * at the gazebo garden's front steps; the red carpet from the plaza up the steps and along the walk into the gazebo; inside it the velvet
 * sofa, the coffee table with samosas and chai, and the lamp under the dome. Built late (`ctx.later`), so the campus's trees roll as if it
 * were not there; the gazebo and its walls are untouched. All in the courtyard and vehicles chunks: no draw call of its own. Sheru and his
 * bodyguards are the layer's (SheruLayer.tsx); their colliders are here, with the sofa's and the table's
 */
const GOLD = '#c9a23a';
const BRASS = '#b8892e';
const WHITE = '#f3efe4';
const VELVET = '#7a0f1f';
const VELVET_LIGHT = '#8c1626';
const CARPET = '#a5121f';

/** A long, upright, boxy saloon in pearl white with gold trim: gold grille, bumpers, beltline and rims. Nose towards +Z */
function vipCar(b: GeoBuilder): void {
  const W = VIP_CAR.halfWidth;
  const body: Array<[number, number]> = [[-1.92, 0.28], [-1.96, 0.64], [-1.86, 0.9], [1.0, 0.92], [1.86, 0.88], [1.95, 0.6], [1.92, 0.28]];
  b.mat(SURF.GLOSS, WHITE);
  for (let i = 0; i < body.length - 1; i++) {
    const [[z0, y0], [z1, y1]] = [body[i], body[i + 1]];
    b.quad([-W, y0, z0], [-W, y1, z1], [W, y1, z1], [W, y0, z0]);
  }
  for (const s of [1, -1]) {
    for (let i = 1; i < body.length - 1; i++) {
      const k = b.vert([s * W, body[0][1], body[0][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i][1], body[i][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i + 1][1], body[i + 1][0]], [s, 0, 0], 0, 0);
      if (s > 0) b.tri(k, k + 1, k + 2);
      else b.tri(k, k + 2, k + 1);
    }
  }
  // The glasshouse: upright, dark glass, a white roof with a gold edge
  const g: Array<[number, number]> = [[-1.56, 0.92], [-1.4, 1.5], [0.6, 1.52], [1.0, 0.92]];
  const top = W - 0.1;
  b.mat(SURF.GLOSS, '#1b2127');
  b.quad([-W + 0.02, g[0][1], g[0][0]], [-top, g[1][1], g[1][0]], [top, g[1][1], g[1][0]], [W - 0.02, g[0][1], g[0][0]]);
  b.quad([W - 0.02, g[3][1], g[3][0]], [top, g[2][1], g[2][0]], [-top, g[2][1], g[2][0]], [-W + 0.02, g[3][1], g[3][0]]);
  b.quad([W - 0.02, g[3][1], g[3][0]], [W - 0.02, g[0][1], g[0][0]], [top, g[1][1], g[1][0]], [top, g[2][1], g[2][0]]);
  b.quad([-W + 0.02, g[0][1], g[0][0]], [-W + 0.02, g[3][1], g[3][0]], [-top, g[2][1], g[2][0]], [-top, g[1][1], g[1][0]]);
  b.mat(SURF.GLOSS, WHITE).quad([-top, g[2][1], g[2][0]], [top, g[2][1], g[2][0]], [top, g[1][1], g[1][0]], [-top, g[1][1], g[1][0]]);
  b.mat(SURF.GLOSS, GOLD);
  b.box(0, g[2][1], (g[1][0] + g[2][0]) / 2, top * 2 + 0.03, 0.025, g[2][0] - g[1][0] + 0.03);
  // pillars between the door glasses
  for (const s of [-1, 1]) b.bar([s * (W - 0.03), 0.92, -0.32], [s * (top + 0.01), 1.51, -0.32], 0.07, 4);
  // Gold trim: beltline, sills, door handles, mirrors
  for (const s of [-1, 1]) {
    b.box(s * (W + 0.006), 0.84, -0.4, 0.012, 0.045, 2.9);
    b.box(s * (W + 0.005), 0.33, 0, 0.01, 0.05, 3.1);
    for (const z of [-0.55, 0.42]) b.box(s * (W + 0.012), 0.74, z, 0.014, 0.03, 0.14);
    b.box(s * (W + 0.07), 0.98, 0.82, 0.12, 0.08, 0.06);
  }
  // Nose: a tall gold grille with dark slats, square lamps, a gold bumper and a small gold mascot on the bonnet
  b.box(0, 0.34, 1.93, 0.64, 0.52, 0.07);
  b.mat(SURF.PAINT, '#2a2a26');
  for (let i = 0; i < 6; i++) b.box(-0.24 + i * 0.096, 0.39, 1.968, 0.022, 0.42, 0.01);
  b.mat(SURF.PAINT, '#fbf6e2');
  for (const s of [-1, 1]) b.box(s * 0.56, 0.56, 1.925, 0.32, 0.13, 0.04);
  b.mat(SURF.GLOSS, GOLD);
  b.box(0, 0.08, 1.96, 1.68, 0.18, 0.14).box(0, 0.08, -1.96, 1.68, 0.18, 0.14);
  b.box(0, 0.89, 1.7, 0.035, 0.1, 0.05);
  // Tail: red lamps, a cream plate
  b.mat(SURF.PAINT, '#9c1c1c');
  for (const s of [-1, 1]) b.box(s * 0.6, 0.5, -1.965, 0.26, 0.18, 0.03);
  b.mat(SURF.PAINT, '#f1e8cf').box(0, 0.26, -2.04, 0.5, 0.11, 0.012);
  // Wheels with gold rims
  for (const s of [1, -1]) {
    for (const z of [-1.22, 1.22]) {
      wheel(b, s * (W - 0.08), z, 0.33, 0.22, s, 10);
    }
  }
}

/** Gold rims over the wheels' own hubs: a flat disc on each outer face, facing out */
function rims(b: GeoBuilder): void {
  const W = VIP_CAR.halfWidth;
  const seg = 10;
  b.mat(SURF.GLOSS, GOLD);
  for (const s of [1, -1]) {
    for (const z of [-1.22, 1.22]) {
      const x = s * (W - 0.08 + 0.11 + 0.022);
      const base = b.vert([x, 0.33, z], [s, 0, 0], 0, 0);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 * -s;
        b.vert([x, 0.33 + Math.sin(a) * 0.2, z + Math.cos(a) * 0.2], [s, 0, 0], 0, 0);
        if (i > 0) b.tri(base, base + i, base + i + 1);
      }
    }
  }
}

/** A brass stanchion: a weighted base, the pole and a ball on top. `y` the ground under it */
function post(b: GeoBuilder, x: number, y: number, z: number): void {
  b.mat(SURF.GLOSS, GOLD);
  b.cyl(x, y, z, 0.12, 0.1, 0.035, 10);
  b.bar([x, y + 0.03, z], [x, y + 0.9, z], 0.045, 6);
  b.cyl(x, y + 0.88, z, 0.035, 0.05, 0.04, 6).cyl(x, y + 0.92, z, 0.05, 0.02, 0.05, 6);
}

/** A velvet rope from one post's hook to the next, sagging */
function rope(b: GeoBuilder, a: P3, e: P3): void {
  b.mat(SURF.PAINT, VELVET);
  const n = 5;
  const at = (t: number): P3 => [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t - 0.12 * 4 * t * (1 - t), a[2] + (e[2] - a[2]) * t];
  for (let i = 0; i < n; i++) b.bar(at(i / n), at((i + 1) / n), 0.034, 4);
}

/**
 * Lay a strip over the ground along `path` (world), as a carpet lies: lanes across it at `offsets` from the middle, each point on the ground
 * under it (vipGroundAt) plus `lift`. Sampled every 4 cm, and every sample whose lanes stand level with both neighbours is dropped, so a
 * flat run is one long quad and a step's edge stays sharp (a 4 cm fold) whatever angle the carpet crosses it at. The one turn is mitred
 */
function drape(b: GeoBuilder, path: readonly P2[], offsets: readonly number[], lift: number): void {
  type Row = { p: P2; n: P2; keep: boolean };
  const rows: Row[] = [];
  const normal = (a: P2, e: P2): P2 => {
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
    return [-(e[1] - a[1]) / l, (e[0] - a[0]) / l];
  };
  for (let k = 0; k < path.length - 1; k++) {
    const [a, e] = [path[k], path[k + 1]];
    const n = normal(a, e);
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / 0.04));
    for (let i = 0; i <= steps; i++) {
      if (i === steps && k < path.length - 2) continue; // the turn belongs to the next segment, mitred
      let rn = n;
      if (i === 0 && k > 0) {
        const m = normal(path[k - 1], a);
        const d = 1 + m[0] * n[0] + m[1] * n[1];
        rn = [(m[0] + n[0]) / d, (m[1] + n[1]) / d];
      }
      rows.push({ p: [a[0] + ((e[0] - a[0]) * i) / steps, a[1] + ((e[1] - a[1]) * i) / steps], n: rn, keep: i === 0 || i === steps });
    }
  }
  const heights = rows.map((r) => offsets.map((o) => vipGroundAt(r.p[0] + r.n[0] * o, r.p[1] + r.n[1] * o)));
  const same = (i: number, j: number) => heights[i].every((y, k) => Math.abs(y - heights[j][k]) < 1e-4);
  rows.forEach((r, i) => {
    if (i > 0 && i < rows.length - 1 && (!same(i, i - 1) || !same(i, i + 1))) r.keep = true;
  });
  let last = -1;
  rows.forEach((r, i) => {
    if (!r.keep) return;
    const first = b.vert([r.p[0] + r.n[0] * offsets[0], heights[i][0] + lift, r.p[1] + r.n[1] * offsets[0]], [0, 1, 0], 0, 0);
    for (let k = 1; k < offsets.length; k++) b.vert([r.p[0] + r.n[0] * offsets[k], heights[i][k] + lift, r.p[1] + r.n[1] * offsets[k]], [0, 1, 0], 0, 0);
    if (last >= 0) for (let k = 0; k < offsets.length - 1; k++) b.tri(last + k, last + k + 1, first + k + 1).tri(last + k, first + k + 1, first + k);
    last = first;
  });
}

/** The carpet's line: from the plaza up the steps, the turn on the terrace, then straight down the walk's line into the gazebo */
export function vipCarpetPath(): P2[] {
  return [vipAt(VIP_CARPET.x, VIP_CARPET.from), vipAt(VIP_CARPET.x, VIP_CARPET.turn), loungeAt(0, VIP_CARPET_END)];
}

/** The red carpet with gold edges, over every level on its way (in world space: the courtyard chunk with nothing pushed) */
function carpet(b: GeoBuilder): void {
  const path = vipCarpetPath();
  const h = VIP_CARPET.width / 2;
  b.mat(SURF.PAINT, CARPET);
  drape(b, path, [-h, -h / 2, 0, h / 2, h], 0.012);
  b.mat(SURF.PAINT, GOLD);
  for (const s of [-1, 1]) drape(b, path, [s * (h - 0.055), s * (h - 0.01)], 0.015);
}

/** A round bolster from `a` to `e`, both ends closed */
function roll(b: GeoBuilder, a: P3, e: P3, r: number, seg: number): void {
  const dir = new THREE.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2]);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len));
  b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
  b.cyl(0, 0, 0, r, r, len, seg, { top: true, bottom: true });
  b.pop();
}

/**
 * The VIP sofa: crimson velvet on a plinth with a gold band, gold feet, two seat cushions and two tufted back cushions, a rolled back and
 * rolled arms. Facing +Z, its middle at the origin on the floor (VIP_SOFA's sizes)
 */
function sofa(b: GeoBuilder): void {
  const { width: W, depth: D, seat, back, arm } = VIP_SOFA;
  const [hw, hd] = [W / 2, D / 2];
  b.mat(SURF.GLOSS, GOLD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(sx * (hw - 0.07), 0, sz * (hd - 0.07), 0.035, 0.05, 0.08, 6);
  b.mat(SURF.PAINT, VELVET).box(0, 0.08, 0, W, 0.2, D);
  b.mat(SURF.GLOSS, GOLD).box(0, 0.085, hd + 0.003, W + 0.004, 0.03, 0.006).box(0, 0.085, -hd - 0.003, W + 0.004, 0.03, 0.006);
  for (const sx of [-1, 1]) b.box(sx * (hw + 0.003), 0.085, 0, 0.006, 0.03, D + 0.004);
  // the back: a panel to just under the top, a bolster along it, gold piping in front of the bolster
  const backZ = -hd + 0.1;
  b.mat(SURF.PAINT, VELVET).box(0, 0.28, backZ, W, back - 0.37, 0.2);
  roll(b, [-hw, back - 0.09, backZ], [hw, back - 0.09, backZ], 0.1, 8);
  // the arms: a block each and a bolster on top
  for (const sx of [-1, 1]) {
    b.box(sx * (hw - 0.08), 0.28, 0.02, 0.16, arm - 0.36, D - 0.04);
    roll(b, [sx * (hw - 0.08), arm - 0.06, -hd + 0.02], [sx * (hw - 0.08), arm - 0.06, hd - 0.01], 0.09, 8);
  }
  // seat cushions and back cushions, a shade lighter, with gold buttons tufting the backs
  const inner = W / 2 - 0.16;
  for (const sx of [-1, 1]) {
    const cx = sx * (inner / 2 + 0.005);
    b.mat(SURF.PAINT, VELVET_LIGHT).box(cx, 0.28, 0.08, inner - 0.02, seat - 0.28, D - 0.24);
    b.box(cx, seat, backZ + 0.17, inner - 0.04, back - seat - 0.16, 0.14);
    b.mat(SURF.GLOSS, GOLD);
    for (const bx of [-0.22, 0, 0.22]) b.box(cx + bx, seat + 0.27, backZ + 0.245, 0.03, 0.03, 0.012);
  }
}

/** The coffee table: a gold base and pedestal, a marble top in a gold rim, a plate of samosas and two glasses of chai. Origin on the floor */
function coffeeTable(b: GeoBuilder): void {
  const { radius: r, height: h } = VIP_TABLE;
  b.mat(SURF.GLOSS, GOLD).cyl(0, 0, 0, 0.19, 0.15, 0.035, 12).cyl(0, 0.035, 0, 0.04, 0.035, h - 0.07, 6, { top: false });
  b.cyl(0, h - 0.04, 0, r + 0.015, r + 0.015, 0.022, 16, { top: false, bottom: true });
  b.mat(SURF.GLOSS, '#f1ece2').cyl(0, h - 0.035, 0, r, r, 0.035, 16);
  // the plate and two samosas, golden and three-cornered
  b.mat(SURF.PAINT, '#f7f1e2').cyl(-0.06, h, -0.03, 0.12, 0.12, 0.012, 10);
  b.mat(SURF.PAINT, '#c98a3a');
  b.cyl(-0.1, h + 0.012, -0.05, 0.055, 0, 0.055, 3, { phase: 0.4 });
  b.cyl(-0.02, h + 0.012, 0.0, 0.05, 0, 0.05, 3, { phase: 1.3 });
  // two glasses of chai, the tea showing through
  for (const [x, z] of [[0.15, 0.08], [0.1, -0.15]] as const) {
    b.mat(SURF.GLOSS, '#b7773d').cyl(x, h, z, 0.026, 0.03, 0.07, 8);
    b.mat(SURF.PAINT, '#e8d3b0').cyl(x, h + 0.07, z, 0.031, 0.031, 0.006, 8);
  }
}

/** The lamp under the dome: a gold rod from the ceiling, a gold shade, a warm disc under it (SURF.LAMP glows after dark). Origin on the floor */
function lamp(b: GeoBuilder): void {
  const ceiling = 3.72 - LOUNGE_FLOOR;
  const low = VIP_LAMP.low - LOUNGE_FLOOR;
  b.mat(SURF.GLOSS, GOLD).cyl(0, ceiling - 0.04, 0, 0.09, 0.09, 0.04, 10, { top: false, bottom: true });
  b.bar([0, ceiling - 0.04, 0], [0, low + 0.16, 0], 0.03, 4);
  b.cyl(0, low + 0.02, 0, 0.27, 0.07, 0.16, 12, { top: true });
  b.cyl(0, low + 0.02, 0, 0.27, 0.07, 0.16, 12, { top: false, inside: true });
  b.mat(SURF.LAMP, '#ffe1a6').cyl(0, low + 0.03, 0, 0.17, 0.17, 0.05, 10, { top: false, bottom: true });
}

/** The Petition Box: brass on a black stand, a slot in the lid, a cream plaque and a fat padlock on the hasp. Faces +Z */
function petitionBox(b: GeoBuilder, x: number, y: number, z: number): void {
  b.mat(SURF.GLOSS, '#1e1f21');
  b.box(x, y, z, 0.34, 0.03, 0.28);
  b.bar([x, y + 0.03, z], [x, y + 0.82, z], 0.07, 4);
  b.mat(SURF.GLOSS, BRASS).box(x, y + 0.82, z, 0.48, 0.4, 0.34);
  b.mat(SURF.GLOSS, GOLD).box(x, y + 1.22, z, 0.52, 0.05, 0.38);
  b.mat(SURF.PAINT, '#1a1410').box(x, y + 1.265, z, 0.24, 0.006, 0.035);
  b.mat(SURF.PAINT, '#f3ead0').box(x, y + 1.06, z + 0.171, 0.32, 0.1, 0.01);
  b.mat(SURF.PAINT, '#4a2e1a');
  for (const [dy, w] of [[0.03, 0.22], [0.0, 0.16]] as const) b.box(x, y + 1.08 + dy - 0.02, z + 0.177, w, 0.012, 0.004);
  // the hasp and the padlock
  b.mat(SURF.GLOSS, '#b9bec2').box(x, y + 1.17, z + 0.18, 0.05, 0.08, 0.02);
  b.bar([x - 0.035, y + 0.92, z + 0.2], [x - 0.035, y + 1.0, z + 0.2], 0.016, 3).bar([x - 0.035, y + 1.0, z + 0.2], [x + 0.035, y + 1.0, z + 0.2], 0.016, 3).bar([x + 0.035, y + 1.0, z + 0.2], [x + 0.035, y + 0.92, z + 0.2], 0.016, 3);
  b.mat(SURF.GLOSS, '#d6a92f').box(x, y + 0.84, z + 0.2, 0.11, 0.1, 0.05, { bottom: true });
}

export function buildVipCorner(ctx: CampusContext): void {
  if (!VIP_ON) return;
  ctx.later(() => {
    // ---- The car, on the plaza by the kerb
    const C = VIP_CAR;
    const v = ctx.chunks.vehicles;
    v.push(C.x, 0.046, C.z, C.yaw);
    vipCar(v);
    rims(v);
    v.pop();
    ctx.colliders.box('car', C.x, C.z, C.halfWidth * 2 + 0.06, C.halfLength * 2 + 0.16, 0, C.height, C.yaw);
    ctx.shade.blob(C.x, C.z, 2.2, 0.6, 0.06, 10);

    // ---- The carpet, from the plaza to the sofa's feet
    const b = ctx.chunks.courtyard;
    carpet(b);

    // ---- On the steps, in the entrance's own frame (as build/gate.ts builds them): the stanchions and the Petition Box
    b.push(GAZEBO_ENTRANCE.centre[0], 0, GAZEBO_ENTRANCE.centre[1], VIP_ROT);
    for (const x of VIP_POST_X) {
      VIP_POST_Z.forEach((z, i) => {
        post(b, x, vipGroundY(z), z);
        if (i > 0) {
          const z0 = VIP_POST_Z[i - 1];
          rope(b, [x, vipGroundY(z0) + 0.84, z0], [x, vipGroundY(z) + 0.84, z]);
        }
      });
    }
    petitionBox(b, VIP_BOX.x, vipGroundY(VIP_BOX.z), VIP_BOX.z);
    b.pop();

    // ---- In the gazebo, in the lounge's frame: the sofa, the table, the lamp
    const [sx, sz] = loungeAt(VIP_SOFA.x, VIP_SOFA.z);
    b.push(sx, LOUNGE_FLOOR, sz, LOUNGE_YAW);
    sofa(b);
    b.pop();
    const [tx, tz] = loungeAt(VIP_TABLE.x, VIP_TABLE.z);
    b.push(tx, LOUNGE_FLOOR, tz, LOUNGE_YAW);
    coffeeTable(b);
    b.pop();
    const [lx, lz] = loungeAt(VIP_LAMP.x, VIP_LAMP.z);
    b.push(lx, LOUNGE_FLOOR, lz, LOUNGE_YAW);
    lamp(b);
    b.pop();

    // ---- Colliders: posts and the bodyguards stop the player but the follow camera looks past them (thin); the box, sofa and table are props
    for (const x of VIP_POST_X) for (const z of VIP_POST_Z) ctx.thin.cyl('prop', ...vipAt(x, z), 0.08, 0, vipGroundY(z) + 0.95, 6);
    const [bx, bz] = vipAt(VIP_BOX.x, VIP_BOX.z);
    ctx.colliders.box('prop', bx, bz, 0.54, 0.4, 0, 1.35, VIP_ROT);
    ctx.shade.blob(bx, bz, 0.4, 0.45, 0.07, 8);
    ctx.colliders.box('prop', sx, sz, VIP_SOFA.width, VIP_SOFA.depth, 0, LOUNGE_FLOOR + VIP_SOFA.back, LOUNGE_YAW);
    ctx.shade.blob(sx, sz, 1.15, 0.5, 0.08, 10);
    ctx.colliders.cyl('prop', tx, tz, VIP_TABLE.radius + 0.02, 0, LOUNGE_FLOOR + VIP_TABLE.height, 10);
    for (const g of VIP_GUARDS) ctx.thin.cyl('prop', g.x, g.z, 0.26, 0, 2.1, 8);
  });
}
