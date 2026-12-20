import * as THREE from 'three';
import { GeoBuilder, SURF } from '../world/geo';
import { HALL, HALL_SCREEN, PODIUM, hallChairs } from './hallLayout';

/**
 * The auditorium's geometry from the real photos, in the hall's own frame (hallLayout.ts), cached per tier:
 * - `solid` (the surface shader): terrazzo floor and its aisle, the red carpet apron, the lavender band and cream walls, maroon drapes, wood
 *   columns with black speakers, the pitched white acoustic ceiling and its dark middle spine, the stage, its cream side panels with green
 *   diamonds, the marigold border, the podium, and every maroon chair on its silver frame;
 * - `glow` (unlit): the angled LED strips across the ceiling, the spine's downlights, the stage's footlights;
 * - `beams`: the stage lights' cones, drawn additive and pulsed by the Hype Stage (HallWorld).
 * Fast leaves the chairs' frames and the drapes' folds out. No colliders: nobody walks in here, the camera is placed
 */
export interface HallGeometry {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  beams: THREE.BufferGeometry;
}

const cache = new Map<boolean, HallGeometry>();

const TERRAZZO = '#c9cac6';
const LAVENDER = '#a497cf';
const CREAM = '#ece6d6';
const WOOD = '#8a5634';
const MAROON = '#6c1b2c';
const CHAIR = '#7a2335';
const SILVER = '#b9bec4';
const WHITE = '#f2f1ec';

export function buildHall(highDetail: boolean): HallGeometry {
  const made = cache.get(highDetail);
  if (made) return made;
  const b = new GeoBuilder();
  const glow = new GeoBuilder();
  const beams = new GeoBuilder();
  const { w, d, wallH, ridgeH, band, stage } = HALL;
  const hw = w / 2;

  // ---- floor: terrazzo, the aisle a shade lighter, the red carpet apron before the stage
  b.mat(SURF.CONCRETE, TERRAZZO).poly([[-hw, 0], [hw, 0], [hw, d], [-hw, d]], 0);
  b.mat(SURF.CONCRETE, '#d4d5d1').poly([[-HALL.aisle / 2, HALL.apron[1]], [HALL.aisle / 2, HALL.apron[1]], [HALL.aisle / 2, d - 1], [-HALL.aisle / 2, d - 1]], 0.005);
  b.mat(SURF.PAINT, '#c8322c').poly([[-hw + 0.6, HALL.apron[0]], [hw - 0.6, HALL.apron[0]], [hw - 0.6, HALL.apron[1]], [-hw + 0.6, HALL.apron[1]]], 0.012);

  // ---- walls: lavender band, cream above; inward-facing quads (the camera is always inside)
  const wall = (a: [number, number], e: [number, number], y0: number, y1: number) => b.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]]);
  const sides: Array<[[number, number], [number, number]]> = [
    [[-hw, d], [-hw, 0]], // left wall, seen from inside
    [[hw, 0], [hw, d]], // right wall
    [[hw, d], [-hw, d]], // back wall
  ];
  for (const [a, e] of sides) {
    b.mat(SURF.PLASTER, LAVENDER);
    wall(a, e, 0, band);
    b.mat(SURF.PLASTER, CREAM);
    wall(a, e, band, wallH);
  }
  // the back wall's gable up to the ridge, and the front wall behind the stage (cream)
  b.mat(SURF.PLASTER, CREAM);
  b.quad([hw, wallH, d], [-hw, wallH, d], [0, ridgeH, d], [0, ridgeH, d]);
  wall([-hw, 0], [hw, 0], 0, wallH);
  b.quad([-hw, wallH, 0], [hw, wallH, 0], [0, ridgeH, 0], [0, ridgeH, 0]);
  // a dark skirting line where the lavender meets the floor and a wood rail where it meets the cream
  b.mat(SURF.PAINT, '#4b4152');
  for (const [a, e] of sides) wall(a, e, 0, 0.14);
  b.mat(SURF.PAINT, WOOD);
  for (const [a, e] of sides) wall(a, e, band - 0.06, band + 0.06);

  // ---- wood columns with black PA speakers, and maroon drapes between them low on the side walls
  for (let i = 0; i < HALL.columns.count; i++) {
    const z = HALL.columns.z0 + i * HALL.columns.pitch;
    for (const s of [-1, 1]) {
      const x = s * (hw - 0.22);
      b.mat(SURF.PAINT, WOOD).box(x, 0, z, 0.44, wallH - 0.4, 0.62, { bottom: false });
      if (i % 2 === 0) b.mat(SURF.GLOSS, '#16171a').box(x - s * 0.36, 4.6, z, 0.3, 0.7, 0.46);
      if (i < HALL.columns.count - 1) {
        // a drape between this column and the next, in a few folds
        const [z0, z1] = [z + 0.5, z + HALL.columns.pitch - 0.5];
        const folds = highDetail ? 7 : 1;
        for (let k = 0; k < folds; k++) {
          const [za, zb] = [z0 + ((z1 - z0) * k) / folds, z0 + ((z1 - z0) * (k + 1)) / folds];
          b.mat(SURF.PAINT, k % 2 ? MAROON : '#5a1424');
          const xi = s * (hw - (k % 2 ? 0.1 : 0.16));
          if (s < 0) b.quad([xi, 0.15, zb], [xi, 0.15, za], [xi, band - 0.1, za], [xi, band - 0.1, zb]);
          else b.quad([xi, 0.15, za], [xi, 0.15, zb], [xi, band - 0.1, zb], [xi, band - 0.1, za]);
        }
      }
    }
  }

  // ---- the pitched acoustic ceiling: two white slopes from the walls to the dark spine, LED strips angled across them
  const spine = 1.6;
  b.mat(SURF.PLASTER, WHITE);
  for (const s of [-1, 1]) {
    const q: Array<[number, number, number]> = [[s * hw, wallH, 0], [s * spine, ridgeH, 0], [s * spine, ridgeH, d], [s * hw, wallH, d]];
    // faces down, into the hall
    if (s > 0) b.quad(q[3], q[2], q[1], q[0]);
    else b.quad(q[0], q[1], q[2], q[3]);
  }
  b.mat(SURF.PAINT, '#34343a');
  b.quad([-spine, ridgeH + 0.35, 0], [spine, ridgeH + 0.35, 0], [spine, ridgeH + 0.35, d], [-spine, ridgeH + 0.35, d]);
  for (const s of [-1, 1]) {
    const q: Array<[number, number, number]> = [[s * spine, ridgeH, 0], [s * spine, ridgeH + 0.35, 0], [s * spine, ridgeH + 0.35, d], [s * spine, ridgeH, d]];
    if (s > 0) b.quad(q[3], q[2], q[1], q[0]);
    else b.quad(q[0], q[1], q[2], q[3]);
  }
  const ceilY = (x: number) => wallH + ((ridgeH - wallH) * (hw - Math.abs(x))) / (hw - spine);
  glow.mat(SURF.LAMP, '#fffbef');
  const strips = highDetail ? 14 : 9;
  for (let i = 0; i < strips; i++) {
    for (const s of [-1, 1]) {
      // each strip runs from near the wall up towards the spine, angled back towards the stage, as in the photo
      const z = 3 + (i * (d - 6)) / (strips - 1);
      const [x0, x1] = [s * (hw - 1.0), s * (spine + 0.7)];
      const [z0, z1] = [z + 1.8, z - 1.8];
      const p = (x: number, zz: number, off: number): [number, number, number] => [x, ceilY(x) - 0.03, zz + off];
      if (s > 0) glow.quad(p(x0, z0, 0.07), p(x1, z1, 0.07), p(x1, z1, -0.07), p(x0, z0, -0.07));
      else glow.quad(p(x0, z0, -0.07), p(x1, z1, -0.07), p(x1, z1, 0.07), p(x0, z0, 0.07));
    }
  }
  // downlights along the spine
  for (let z = 2; z < d; z += 2.6) for (const x of [-0.8, 0.8]) glow.quad([x - 0.14, ridgeH + 0.33, z - 0.14], [x + 0.14, ridgeH + 0.33, z - 0.14], [x + 0.14, ridgeH + 0.33, z + 0.14], [x - 0.14, ridgeH + 0.33, z + 0.14]);

  // ---- the stage: a wood front, a dark top, the marigold border along its edge, footlights
  b.mat(SURF.PAINT, '#3b2a22').box(0, 0, stage.d / 2, stage.w, stage.h, stage.d, { bottom: false });
  b.mat(SURF.PAINT, WOOD).quad([-stage.w / 2, 0, stage.d + 0.005], [stage.w / 2, 0, stage.d + 0.005], [stage.w / 2, stage.h, stage.d + 0.005], [-stage.w / 2, stage.h, stage.d + 0.005]);
  const flowers = highDetail ? 64 : 28;
  for (let i = 0; i < flowers; i++) {
    const x = -stage.w / 2 + 0.3 + (i * (stage.w - 0.6)) / (flowers - 1);
    b.mat(SURF.LEAF, i % 3 === 0 ? '#f7f3ea' : i % 2 ? '#f29a16' : '#e5571c').box(x, stage.h - 0.36, stage.d + 0.12, (stage.w / flowers) * 0.9, 0.3, 0.22);
  }
  b.mat(SURF.LEAF, '#3f7a2c').box(0, stage.h - 0.46, stage.d + 0.06, stage.w - 0.4, 0.12, 0.1);
  glow.mat(SURF.LAMP, '#ffe7b0');
  for (let x = -stage.w / 2 + 1.5; x < stage.w / 2; x += 2.4) glow.quad([x - 0.25, stage.h + 0.01, stage.d - 0.3], [x - 0.25, stage.h + 0.01, stage.d - 0.12], [x + 0.25, stage.h + 0.01, stage.d - 0.12], [x + 0.25, stage.h + 0.01, stage.d - 0.3]);

  // the back of the stage: cream panels with green diamonds either side of the screen, a dark frame round it
  const S = HALL_SCREEN;
  b.mat(SURF.PAINT, '#202326').box(S.x, S.y - S.h / 2 - 0.2, 0.08, S.w + 0.5, S.h + 0.4, 0.16);
  for (const s of [-1, 1]) {
    const x0 = s * (S.w / 2 + 0.5);
    const x1 = s * (stage.w / 2 - 1.0);
    b.mat(SURF.PLASTER, '#efe6cf');
    const [xa, xb] = s > 0 ? [x0, x1] : [x1, x0];
    b.quad([xa, stage.h, 0.04], [xb, stage.h, 0.04], [xb, 7.4, 0.04], [xa, 7.4, 0.04]);
    b.mat(SURF.PAINT, '#3f8a3a');
    for (let k = 0; k < 3; k++) for (const y of [3.1, 5.3]) {
      const cx = xa + ((xb - xa) * (k + 0.5)) / 3;
      const r = 0.3;
      b.quad([cx, y - r, 0.06], [cx + r, y, 0.06], [cx, y + r, 0.06], [cx - r, y, 0.06]);
    }
  }
  // the podium at stage right, with a slim mic
  const [px, py, pz] = PODIUM;
  b.mat(SURF.PAINT, '#6b3f25').box(px, py, pz, 1.0, 1.15, 0.7);
  b.mat(SURF.PAINT, '#4a2b19').box(px, py + 1.15, pz - 0.05, 1.1, 0.08, 0.8);
  b.mat(SURF.GLOSS, '#202226').bar([px, py + 1.2, pz - 0.2], [px - 0.1, py + 1.6, pz + 0.05], 0.025, 4);

  // the open mic at the stage's front, a little left of the middle: the performer's own, in the foreground of the stage view
  b.mat(SURF.GLOSS, '#1c1d20').bar([0.4, stage.h, 5.6], [0.4, stage.h + 1.45, 5.6], 0.035, 4).bar([0.4, stage.h + 1.45, 5.6], [0.4, stage.h + 1.55, 5.85], 0.03, 4);
  b.box(0.4, stage.h, 5.6, 0.36, 0.03, 0.36);
  b.mat(SURF.GLOSS, '#3a3c40').box(0.4, stage.h + 1.52, 5.9, 0.07, 0.12, 0.09);

  // ---- the chairs: maroon cushion and back on a silver frame, in rows either side of the aisle
  for (const [x, z] of hallChairs()) {
    b.mat(SURF.PAINT, CHAIR).box(x, 0.44, z, 0.5, 0.1, 0.46);
    b.box(x, 0.54, z + 0.24, 0.5, 0.5, 0.07);
    if (highDetail) {
      b.mat(SURF.GLOSS, SILVER);
      for (const sx of [-0.23, 0.23]) b.bar([x + sx, 0, z - 0.18], [x + sx, 0.44, z - 0.18], 0.03, 3).bar([x + sx, 0, z + 0.24], [x + sx, 1.04, z + 0.27], 0.03, 3);
    } else b.mat(SURF.GLOSS, SILVER).box(x, 0, z + 0.04, 0.46, 0.44, 0.04);
  }

  // ---- the stage lights' cones from a truss over the stage's front: additive, pulsed by the show
  beams.mat(SURF.LAMP, '#ffffff');
  const truss = 7.6;
  for (let i = 0; i < 6; i++) {
    const x = -10 + i * 4;
    const foot: [number, number] = [x * 0.55, 3.6];
    const r = 1.4;
    for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
      beams.quad([x - dx * 0.12, truss, 6.6 - dz * 0.12], [x + dx * 0.12, truss, 6.6 + dz * 0.12], [foot[0] + dx * r, stage.h + 0.02, foot[1] + dz * r], [foot[0] - dx * r, stage.h + 0.02, foot[1] - dz * r]);
    }
  }
  b.mat(SURF.GLOSS, '#1d1f22').box(0, truss, 6.6, stage.w - 2, 0.25, 0.25);

  const out: HallGeometry = { solid: b.build(), glow: glow.build(), beams: beams.build() };
  cache.set(highDetail, out);
  return out;
}
