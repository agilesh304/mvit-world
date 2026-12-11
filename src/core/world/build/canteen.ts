import { SURF, type GeoBuilder, type P2, type P3 } from '../geo';
import { AUDITORIUM_SPEC } from '../layout';
import { CANTEEN_BACK, CANTEEN_WALL_X, SMALL_CANTEEN_SITE, atCanteen, onVeranda } from '../newsStands';
import { CAMPUS_BOARD, CANTEEN_COUNTER } from '../spots';
import { AUD, HALL_HALF } from './auditorium';
import type { CampusContext } from './context';

const STEEL = '#2b3238';
const BRIGHT_STEEL = '#c3c9cc';
const TEAL = '#2c6e6a';
const CREAM = '#efe6cf';
const CRIMSON = '#a3173a';
const CANARY = '#f0c51c';
const WOOD = '#8a5a34';

/** Heights above the veranda floor, shared with the lettering in campusScene.ts */
export const CANTEEN_SIGN = { width: 2.9, height: 0.3625, bottom: 2.46, z: 0.7 };
export const CANTEEN_MENU = { x: -0.62, width: 1.5, height: 1.125, bottom: 1.28, z: -0.62 };

const [, , SITE_Z] = SMALL_CANTEEN_SITE.position;
const HALL_END_X = AUDITORIUM_SPEC.position[0] - HALL_HALF * AUDITORIUM_SPEC.scale;
const [, DECK, DECK_EDGE] = onVeranda(0, AUD.veranda.floorZ);
const SEAT_DEPTH = 0.36;
/** Benches out of the walking line: [x, floor, z, length, rotationY] */
const SEATS: Array<[number, number, number, number, number]> = [
  [CANTEEN_WALL_X + 0.26, 0.05, SITE_Z + 2.9, 1.5, Math.PI / 2], // under the canopy, against the shed
  [7.5, DECK, DECK_EDGE - 0.25, 2.1, 0], // on the edge of the veranda, opposite the campus board
  [HALL_END_X - 0.27, 0.05, AUDITORIUM_SPEC.position[2] + 0.25, 1.8, Math.PI / 2], // against the end wall of the hall
];
/** Crate with two teas, beside the veranda bench */
const CRATE = { x: 8.95, y: DECK, z: DECK_EDGE - 0.25, size: 0.42 };
/** Tin canopy from the shed across the corridor. The posts stand in line with the truss foot, so the lane stays open */
const CANOPY = { x0: CANTEEN_WALL_X + 0.03, x1: 5.0, y0: 3.06, y1: 3.42, z0: SITE_Z - 2.3, z1: SITE_Z + 3.85 };
/** Second signboard, under the canopy edge: from the avenue the stall itself is only seen from the side */
export const AVENUE_SIGN = { x: (CANOPY.x0 + CANOPY.x1) / 2, bottom: 2.66, z: CANOPY.z1, width: 2.6, height: 0.325 };
const POSTS: P2[] = [[CANOPY.x1 - 0.14, CANOPY.z0 + 0.1], [CANOPY.x1 - 0.14, CANOPY.z1 - 0.1]];
/** Paving from the avenue, past the counter, to the yard behind the hall */
const LANE: P2[] = [[CANTEEN_WALL_X, -82.6], [HALL_END_X, -82.6], [HALL_END_X, -63.75], [1.0, -63.75], [1.0, -68.3], [CANTEEN_WALL_X, -68.3]];

/** Four-sided glass of tea on (x, y, z) */
function glass(b: GeoBuilder, x: number, y: number, z: number): void {
  b.mat(SURF.GLOSS, '#b5672a').cyl(x, y, z, 0.026, 0.034, 0.085, 5);
}

/** Display case with the day's snacks, left end of the counter */
function snackCase(b: GeoBuilder, x: number, y: number, z: number): void {
  const [W, H, D] = [0.96, 0.4, 0.32];
  b.push(x, y, z);
  b.mat(SURF.GLOSS, BRIGHT_STEEL).box(0, 0, 0, W, 0.03, D, {}).box(0, H, 0, W, 0.025, D, { bottom: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.bar([sx * (W / 2 - 0.015), 0.03, sz * (D / 2 - 0.015)], [sx * (W / 2 - 0.015), H, sz * (D / 2 - 0.015)], 0.025, 3);
  // Samosas, puffs and vadas below, bajjis on the upper tray
  for (const [i, sx] of [-0.37, -0.27, -0.32].entries()) b.mat(SURF.PAINT, i % 2 ? '#c98a3a' : '#d69a48').cyl(sx, 0.03, i === 2 ? -0.07 : 0.05, 0.062, 0.004, 0.09, 3, { top: false, flat: true, phase: i });
  for (const [i, sx] of [-0.12, 0.02, -0.05].entries()) b.mat(SURF.PAINT, i % 2 ? '#dba65a' : '#cf9447').box(sx, 0.03, i === 2 ? -0.07 : 0.06, 0.11, 0.055, 0.08);
  for (const [i, sx] of [0.2, 0.34, 0.27].entries()) b.mat(SURF.PAINT, '#b87a35').lathe(sx, i === 2 ? -0.07 : 0.05, [[0.062, 0.03], [0.066, 0.055], [0.044, 0.075], [0.02, 0.06]], 7);
  b.mat(SURF.GLOSS, BRIGHT_STEEL).box(0, 0.2, 0, W - 0.05, 0.015, D - 0.04, { bottom: true });
  for (let i = 0; i < 5; i++) b.mat(SURF.PAINT, i % 2 ? '#cf7f2c' : '#dd9a3c').ellipsoid(-0.32 + i * 0.16, 0.24, i % 2 ? 0.04 : -0.03, 0.065, 0.028, 0.045, 5, 2);
  b.pop();
}

/** Tea boiler with a brass lid and tap: the heart of the stall */
function boiler(b: GeoBuilder, x: number, y: number, z: number): void {
  b.mat(SURF.GLOSS, BRIGHT_STEEL).lathe(x, z, [[0.15, y], [0.17, y + 0.04], [0.17, y + 0.4], [0.12, y + 0.47]], 9);
  b.mat(SURF.GLOSS, '#c99a2e').lathe(x, z, [[0.13, y + 0.46], [0.1, y + 0.52], [0.02, y + 0.56], [0.03, y + 0.6], [0, y + 0.62]], 8);
  b.bar([x, y + 0.1, z + 0.15], [x, y + 0.1, z + 0.25], 0.035, 4).bar([x, y + 0.1, z + 0.24], [x, y + 0.05, z + 0.24], 0.025, 3);
}

function stall(b: GeoBuilder): void {
  const { width: W, height: H, back, front } = CANTEEN_COUNTER;
  const wall = -CANTEEN_BACK;
  const mid = (back + front) / 2;
  const deep = front - back;

  // Counter: painted panels with a canary band, dark stone top, side pieces back to the wall
  b.mat(SURF.PAINT, TEAL).box(0, 0, mid, W - 0.12, H - 0.06, deep - 0.08, { top: false });
  b.mat(SURF.PAINT, CANARY).quad([-W / 2 + 0.06, 0.62, front - 0.035], [W / 2 - 0.06, 0.62, front - 0.035], [W / 2 - 0.06, 0.72, front - 0.035], [-W / 2 + 0.06, 0.72, front - 0.035]);
  b.mat(SURF.PAINT, CREAM);
  for (let i = 0; i < 4; i++) {
    const x = -1.2 + i * 0.8;
    b.quad([x - 0.33, 0.1, front - 0.035], [x + 0.33, 0.1, front - 0.035], [x + 0.33, 0.54, front - 0.035], [x - 0.33, 0.54, front - 0.035]);
  }
  b.mat(SURF.GLOSS, STEEL).box(0, H - 0.06, mid, W, 0.06, deep, { bottom: true });
  for (const s of [-1, 1]) b.mat(SURF.PAINT, TEAL).box(s * (W / 2 - 0.08), 0, (wall + back) / 2, 0.12, H, back - wall, { back: false, front: false });

  // Frame: two posts carry the signboard, a tin roof runs back to the wall
  const postX = W / 2 - 0.1;
  b.mat(SURF.GLOSS, STEEL);
  for (const s of [-1, 1]) b.box(s * postX, H, 0.6, 0.06, CANTEEN_SIGN.bottom + 0.1 - H, 0.06, { top: false });
  b.mat(SURF.PAINT, CRIMSON).box(0, CANTEEN_SIGN.bottom - 0.03, CANTEEN_SIGN.z - 0.04, CANTEEN_SIGN.width + 0.1, CANTEEN_SIGN.height + 0.06, 0.07, { bottom: true });
  const [ry, rw] = [CANTEEN_SIGN.bottom + CANTEEN_SIGN.height, W / 2 - 0.04];
  b.mat(SURF.RIBBED, '#9aa3a6').quad([-rw, ry, 0.64], [rw, ry, 0.64], [rw, ry + 0.12, wall], [-rw, ry + 0.12, wall]);
  b.quad([rw, ry - 0.01, 0.64], [-rw, ry - 0.01, 0.64], [-rw, ry + 0.11, wall], [rw, ry + 0.11, wall]);

  // Striped awning, both sides, with a hanging hem
  const stripes = 10;
  const aw = 1.6;
  for (let i = 0; i < stripes; i++) {
    const x0 = -aw + (2 * aw * i) / stripes;
    const x1 = x0 + (2 * aw) / stripes;
    b.mat(SURF.PAINT, i % 2 ? CREAM : CRIMSON);
    const hang = (y: number): [P3, P3] => [[x0, y, 1.22], [x1, y, 1.22]];
    const [lo, hem] = [hang(2.14), hang(2.02)];
    const top: [P3, P3] = [[x0, 2.43, 0.7], [x1, 2.43, 0.7]];
    b.quad(lo[0], lo[1], top[1], top[0]).quad(lo[1], lo[0], top[0], top[1]);
    b.quad(hem[0], hem[1], lo[1], lo[0]).quad(hem[1], hem[0], lo[0], lo[1]);
  }
  // Bulbs on a wire under the awning: lamp surface, so they come on at dusk with the street lights
  b.mat(SURF.PAINT, STEEL).bar([-aw, 2.12, 1.0], [aw, 2.12, 1.0], 0.015, 3);
  b.mat(SURF.LAMP, '#ffe2a8');
  for (let i = 0; i < 7; i++) b.ellipsoid(-1.35 + i * 0.45, 2.06, 1.0, 0.045, 0.06, 0.045, 5, 3);

  // Menu board hangs from the roof (lettering: canteenSigns in campusScene.ts)
  const M = CANTEEN_MENU;
  b.mat(SURF.PAINT, WOOD).box(M.x, M.bottom - 0.04, M.z - 0.03, M.width + 0.08, M.height + 0.08, 0.05, { bottom: true, back: false });
  b.mat(SURF.PAINT, STEEL);
  for (const s of [-1, 1]) b.bar([M.x + s * 0.55, M.bottom + M.height + 0.04, M.z - 0.03], [M.x + s * 0.55, ry + 0.1, M.z - 0.03], 0.02, 3);

  // Shelf of jars behind Anna
  b.mat(SURF.PAINT, WOOD).box(0.98, 1.5, -0.6, 1.1, 0.04, 0.2, { bottom: true, back: false });
  ['#b5672a', '#d8b04a', '#8c3b2a', '#e4d7b0', '#6d8a4a'].forEach((c, i) => {
    const x = 0.56 + i * 0.21;
    b.mat(SURF.GLOSS, c).cyl(x, 1.54, -0.6, 0.07, 0.07, 0.17, 6, { top: false });
    b.mat(SURF.GLOSS, CRIMSON).cyl(x, 1.71, -0.6, 0.06, 0.06, 0.04, 6);
  });

  // On the counter
  snackCase(b, -1.02, H, mid);
  boiler(b, 1.22, H, mid - 0.04);
  for (const [x, z] of [[0.86, 0.5], [0.95, 0.42], [0.84, 0.36]]) glass(b, x, H, z);

  // Bananas from the roof edge, as on every tea stall
  b.mat(SURF.PAINT, '#5b4a2c').bar([1.42, 2.4, 0.5], [1.42, 1.98, 0.5], 0.02, 3);
  b.mat(SURF.PAINT, '#e8c32e');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const at = (r: number, y: number): P3 => [1.42 + Math.cos(a) * r, y, 0.5 + Math.sin(a) * r];
    b.bar(at(0.02, 2.0), at(0.085, 1.91), 0.04, 3).bar(at(0.085, 1.91), at(0.07, 1.8), 0.035, 3);
  }
}

function canopy(b: GeoBuilder): void {
  const { x0, x1, y0, y1, z0, z1 } = CANOPY;
  const heightAt = (x: number) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  const uv = [[z1, 0], [z0, 0], [z0, x1 - x0], [z1, x1 - x0]] as const;
  // Blue like the shed roof from above, pale and bright from below
  b.mat(SURF.RIBBED, '#3c79ad').quad([x1, y1, z1], [x1, y1, z0], [x0, y0, z0], [x0, y0, z1], uv);
  b.mat(SURF.RIBBED, '#d5d8d4').quad([x1, y1 - 0.02, z0], [x1, y1 - 0.02, z1], [x0, y0 - 0.02, z1], [x0, y0 - 0.02, z0], uv);
  b.mat(SURF.GLOSS, STEEL);
  b.bar([x1 - 0.14, y1 - 0.08, z0], [x1 - 0.14, y1 - 0.08, z1], 0.08, 4);
  for (const t of [0.02, 0.35, 0.68, 0.98]) {
    const z = z0 + (z1 - z0) * t;
    b.bar([x0, y0 - 0.05, z], [x1, y1 - 0.05, z], 0.05, 3);
  }
  for (const [x, z] of POSTS) b.box(x, 0.05, z, 0.09, heightAt(x) - 0.1, 0.09, { top: false });
  // Canary hem on the avenue side, where people arrive, and bulbs along the open edge
  b.mat(SURF.PAINT, CANARY);
  const hem: [P3, P3, P3, P3] = [[x0, y0 - 0.16, z1], [x1, y1 - 0.16, z1], [x1, y1 + 0.02, z1], [x0, y0 + 0.02, z1]];
  b.quad(hem[0], hem[1], hem[2], hem[3]).quad(hem[1], hem[0], hem[3], hem[2]);
  const S = AVENUE_SIGN;
  b.mat(SURF.PAINT, CRIMSON).box(S.x, S.bottom - 0.03, S.z - 0.04, S.width + 0.1, S.height + 0.06, 0.06, { bottom: true });
  b.mat(SURF.GLOSS, STEEL);
  for (const s of [-1, 1]) b.bar([S.x + s * 1.1, S.bottom + S.height, S.z - 0.04], [S.x + s * 1.1, heightAt(S.x + s * 1.1), S.z - 0.04], 0.03, 3);
  b.mat(SURF.LAMP, '#ffe2a8');
  for (let i = 0; i < 6; i++) b.ellipsoid(x1 - 0.14, y1 - 0.2, z0 + 0.6 + (i * (z1 - z0 - 1.2)) / 5, 0.05, 0.07, 0.05, 5, 3);
}

/**
 * The hangout at the west end of the auditorium: the tea stall against the blue-roofed shed, a canopy over the corridor, benches on both
 * sides and the campus board in the last bay of the veranda. The chunk is its own: one draw call nearby, nothing from across the campus
 * (DETAIL_REACH in campusScene.ts).
 */
export function buildCanteen(ctx: CampusContext): void {
  const b = ctx.chunks.canteen;
  const C = ctx.colliders;
  const { position: [x, y, z], rotationY } = SMALL_CANTEEN_SITE;
  const { width: W, height: H, back, front } = CANTEEN_COUNTER;
  ctx.chunks.ground.mat(SURF.PAVER, '#b5aa98').poly(LANE, 0.05);
  ctx.pave(LANE);

  b.push(x, y, z, rotationY);
  stall(b);
  b.pop();
  /** Collider box given in the stall's own axes */
  const solid = (lx: number, lz: number, w: number, d: number) => C.box('prop', ...atCanteen(lx, lz), w, d, y - 0.05, y + H, rotationY);
  solid(0, (back + front) / 2, W, front - back);
  for (const s of [-1, 1]) solid(s * (W / 2 - 0.08), (back - CANTEEN_BACK) / 2, 0.16, back + CANTEEN_BACK);
  ctx.shade.skirt([atCanteen(-W / 2, back), atCanteen(-W / 2, front), atCanteen(W / 2, front), atCanteen(W / 2, back)], 0.4, 0.5, y + 0.03);

  canopy(b);
  // The canopy is solid for the follow camera, or it would look down on the tin instead of the player
  C.box('prop', (CANOPY.x0 + CANOPY.x1) / 2, (CANOPY.z0 + CANOPY.z1) / 2, CANOPY.x1 - CANOPY.x0, CANOPY.z1 - CANOPY.z0, CANOPY.y0 - 0.06, CANOPY.y1);
  for (const [px, pz] of POSTS) ctx.thin.box('prop', px, pz, 0.12, 0.12, 0, CANOPY.y1);

  for (const [sx, sy, sz, length, turn] of SEATS) {
    b.push(sx, sy, sz, turn);
    b.mat(SURF.PAINT, WOOD);
    for (const s of [-1, 1]) b.box(0, 0.4, s * 0.095, length, 0.045, 0.17, { bottom: true });
    b.mat(SURF.GLOSS, STEEL);
    for (const s of [-1, 1]) b.box(s * (length / 2 - 0.2), 0, 0, 0.05, 0.4, SEAT_DEPTH - 0.04, { top: false });
    b.pop();
    C.box('prop', sx, sz, length, SEAT_DEPTH, sy - 0.05, sy + 0.45, turn);
    ctx.shade.blob(sx, sz, 0.8, 0.35, sy + 0.03, 8);
  }
  {
    const { x: cx, y: cy, z: cz, size } = CRATE;
    b.mat(SURF.PAINT, '#b2402f').box(cx, cy, cz, size, 0.44, size);
    glass(b, cx - 0.08, cy + 0.44, cz - 0.04);
    glass(b, cx + 0.09, cy + 0.44, cz + 0.06);
    C.box('prop', cx, cz, size, size, cy - 0.05, cy + 0.46);
    ctx.shade.blob(cx, cz, 0.45, 0.45, cy + 0.03, 8);
  }

  // Campus board on the veranda wall
  const [bx, by, bz] = CAMPUS_BOARD.position;
  const { width, height, bottom } = CAMPUS_BOARD;
  b.push(bx, by, bz, CAMPUS_BOARD.rotationY);
  b.mat(SURF.PAINT, WOOD).box(0, bottom - 0.07, 0.04, width + 0.14, height + 0.14, 0.08, { back: false, bottom: true });
  b.mat(SURF.GLOSS, STEEL).box(0, bottom + height + 0.16, 0.14, width, 0.04, 0.2, { back: false });
  b.mat(SURF.LAMP, '#ffe2a8').quad([-width / 2 + 0.05, bottom + height + 0.155, 0.06], [width / 2 - 0.05, bottom + height + 0.155, 0.06], [width / 2 - 0.05, bottom + height + 0.155, 0.22], [-width / 2 + 0.05, bottom + height + 0.155, 0.22]);
  b.mat(SURF.PAINT, WOOD).box(0, bottom - 0.12, 0.09, width, 0.03, 0.12, { back: false, bottom: true }); // chalk ledge
  b.mat(SURF.PAINT, '#f4f1e6').box(0.5, bottom - 0.09, 0.1, 0.09, 0.02, 0.02, { back: false });
  b.pop();
}
