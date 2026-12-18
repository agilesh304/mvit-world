import type { CampusContext } from './context';
import { SURF, type GeoBuilder, type P3 } from '../geo';
import { wheel } from './props';
import {
  VIP_BOX, VIP_CAR, VIP_CARPET, VIP_GUARDS, VIP_ON, VIP_POST_X, VIP_POST_Z, VIP_ROT, VIP_SHERU, VIP_TERRACE_Y, vipAt, vipGroundY,
} from '../vipCorner';
import { GAZEBO_ENTRANCE } from '../layout';

/**
 * Sheru Bhai's VIP corner (vipCorner.ts), the static part: his car on the plaza by the kerb, the red carpet up the gazebo garden's front
 * steps between brass stanchions, his round podium on the terrace and the locked Petition Box. Built late (`ctx.later`), so the campus's
 * trees roll as if it were not there; the gazebo and its walls are untouched. Sheru and his bodyguards are the layer's (SheruLayer.tsx);
 * their colliders are here, with the podium and the posts they stand by
 */
const GOLD = '#c9a23a';
const BRASS = '#b8892e';
const WHITE = '#f3efe4';
const VELVET = '#8e0f1c';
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

/** The red carpet with gold edges, over the terrace, down both treads and their risers, and out onto the plaza */
function carpet(b: GeoBuilder): void {
  const { x, width: w, from, to } = VIP_CARPET;
  const pieces: Array<[number, number, number]> = [[from, 0.15, VIP_TERRACE_Y], [0.15, 0.55, 0.2], [0.55, 0.95, 0.1], [0.95, to, 0.03]];
  const lay = (colour: string, cx: number, width: number, lift: number) => {
    b.mat(SURF.PAINT, colour);
    for (const [z0, z1, y] of pieces) b.box(cx, y, (z0 + z1) / 2, width, 0.012 + lift, z1 - z0);
    // the risers between them
    for (const [z, y0, y1] of [[0.15, 0.2, VIP_TERRACE_Y], [0.55, 0.1, 0.2], [0.95, 0.03, 0.1]] as const) b.box(cx, y0, z + 0.008, width, y1 - y0 + 0.012, 0.016);
  };
  lay(CARPET, x, w, 0);
  for (const s of [-1, 1]) lay(GOLD, x + s * (w / 2 - 0.03), 0.05, 0.003);
}

/** Sheru's round podium on the terrace: a gold drum with a red top */
function podium(b: GeoBuilder, x: number, z: number): void {
  b.mat(SURF.GLOSS, GOLD).cyl(x, VIP_TERRACE_Y, z, 0.46, 0.44, 0.07, 18);
  b.mat(SURF.PAINT, CARPET).cyl(x, VIP_TERRACE_Y + 0.07, z, 0.4, 0.4, 0.008, 18);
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

    // ---- On the steps, in the entrance's own frame (as build/gate.ts builds them)
    const b = ctx.chunks.courtyard;
    b.push(GAZEBO_ENTRANCE.centre[0], 0, GAZEBO_ENTRANCE.centre[1], VIP_ROT);
    carpet(b);
    podium(b, VIP_SHERU.x, VIP_SHERU.z);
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

    // ---- Colliders: posts and the people stop the player but the follow camera looks past them (thin); the box is a prop
    for (const x of VIP_POST_X) for (const z of VIP_POST_Z) ctx.thin.cyl('prop', ...vipAt(x, z), 0.08, 0, vipGroundY(z) + 0.95, 6);
    const [bx, bz] = vipAt(VIP_BOX.x, VIP_BOX.z);
    ctx.colliders.box('prop', bx, bz, 0.54, 0.4, 0, 1.35, VIP_ROT);
    ctx.shade.blob(bx, bz, 0.4, 0.45, 0.07, 8);
    ctx.thin.cyl('prop', ...vipAt(VIP_SHERU.x, VIP_SHERU.z), 0.3, 0, 2.2, 10);
    for (const g of VIP_GUARDS) ctx.thin.cyl('prop', ...vipAt(g.x, g.z), 0.26, 0, 2.1, 8);
  });
}
