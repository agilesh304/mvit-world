import * as THREE from 'three';
import { SURF, type GeoBuilder, type P2, type P3 } from '../geo';
import { AUDITORIUM_SPEC } from '../layout';
import type { CampusContext } from './context';

/**
 * Cross-section measured from reference/1000129016.jpg (perspective-rectified) and frames/1000129008_0012.png, in metres
 * before AUDITORIUM_SPEC.scale. Each truss leans OUTWARD as it rises, so the round shoulder overhangs the walkway and is
 * the widest point of the building. See docs/VERIFIED_PATTERNS.md, Pattern 5.
 *
 * The shoulder is on the avenue side only (the user's balcony photo, December 2026): behind it the roof runs down to the back in one straight slope and
 * ends in a low eave. The photo's own camera, worked out from the fins, gives 7.6 degrees (5 to 10 fit it); on the satellite picture it is as wide as here.
 */
export const AUD = {
  /** broad and flat, a quarter of the bay (the balcony clips of December 2026); the lattice under each is slimmer */
  finThickness: 0.96,
  trussWidth: 0.42,
  finDepth: 0.75,
  sheetInset: 0.4,
  soffitInset: 0.5,
  lean: THREE.MathUtils.degToRad(24.5),
  baseZ: 5.95,
  baseY: 1.0,
  finBottomY: 4.4,
  sheetBottomY: 4.65,
  shoulderR: 1.85,
  shoulderY: 7.1,
  /** how the roof falls from the shoulder to the back, and where it ends */
  slope: THREE.MathUtils.degToRad(8.5),
  rearZ: -8.55,
  /** the lattice columns that carry each fin at the back: their two chords */
  rearLeg: [-6.45, -7.15],
  wallZ: 5.0,
  wallTopY: 6.05,
  hedgeOuterZ: 9.1,
  /**
   * Avenue side (+Z), from the job-fair still and the July 2026 clip: the hall wall stands well back and runs up to the
   * sloping roof, which leaves a paved corridor between the wall and the truss feet. The campus board (build/canteen.ts) hangs in
   * `boardBay`, and steps at the west end lead down to the Small Canteen.
   */
  veranda: { wallZ: 2.2, wallTopY: 7.66, floorY: 0.45, floorZ: 5.25, steps: 3, tread: 0.4, stepBays: [1, 4, 7], stepWidth: 2.9, boardBay: 0, endSteps: { z: 3.6, width: 2.7 } },
};
/** Half the length of the hall walls, in the same metres. The roof reaches 0.55 further */
export const HALL_HALF = ((AUDITORIUM_SPEC.fins - 1) * AUDITORIUM_SPEC.finPitch) / AUDITORIUM_SPEC.scale / 2 - 0.55;
/** Deep blue in 2014, sun and rain have washed it out to a pale violet grey (the user's balcony clips, December 2026) */
const FIN_BLUE = '#d8d7de';
/** The sheet annexe at the canteen's end */
const SHEET_BLUE = '#3b9ad6';
/** Walls of the corridor: warm tan below, cream panels above, ochre pilasters */
const TAN = '#d3a064';
/** Boys hostel dining hall: the tan block that closes the corridor at its east end */
export const DINING = { x0: 15.2, z1: 4.95, h: 3.35, doorZ: 3.5 };
const OCHRE = '#ad7439';
const LEAN_TAN = Math.tan(AUD.lean);
/** |z| of the leaning outer line (truss chord + straight fin edge) at height y */
export const audLegZ = (y: number) => AUD.baseZ + (y - AUD.baseY) * LEAN_TAN;

export interface ProfilePoint {
  z: number;
  y: number;
  nz: number;
  ny: number;
  s: number;
}

/** Roof outline from the +Z lower edge, over the round shoulder and down the long slope to the eave at the back (-Z), inset along its true normals */
export function auditoriumProfile(bottomY: number, inset: number, arcSegs = 7): ProfilePoint[] {
  const R = AUD.shoulderR;
  const tangentY = AUD.shoulderY - R * Math.sin(AUD.lean);
  const centerZ = audLegZ(tangentY) - R * Math.cos(AUD.lean);
  const all: Array<[number, number, number, number]> = [[audLegZ(bottomY), bottomY, Math.cos(AUD.lean), -Math.sin(AUD.lean)]];
  // the arc turns on past its top until it lies along the slope, so that the roof leaves it without a kink
  const arcEnd = Math.PI / 2 + AUD.slope;
  for (let i = 0; i <= arcSegs; i++) {
    const a = -AUD.lean + (arcEnd + AUD.lean) * (i / arcSegs);
    all.push([centerZ + R * Math.cos(a), AUD.shoulderY + R * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  const [topZ, topY, nz, ny] = all[all.length - 1];
  for (const t of [1 / 3, 2 / 3, 1]) all.push([topZ + (AUD.rearZ - topZ) * t, topY - (topZ - AUD.rearZ) * t * Math.tan(AUD.slope), nz, ny]);
  let s = 0;
  return all.map(([z, y, nz, ny], i) => {
    if (i > 0) s += Math.hypot(z - all[i - 1][0], y - all[i - 1][1]);
    return { z: z - nz * inset, y: y - ny * inset, nz, ny, s };
  });
}

/** Height of the roof over its long slope at z, `inset` below its outer face */
export const slopeY = (z: number, inset = 0): number => {
  const R = AUD.shoulderR;
  const tangentY = AUD.shoulderY - R * Math.sin(AUD.lean);
  const centerZ = audLegZ(tangentY) - R * Math.cos(AUD.lean);
  return AUD.shoulderY + (R - inset) / Math.cos(AUD.slope) - (centerZ - z) * Math.tan(AUD.slope);
};

/** Strip following the profile between x0 and x1; facing 1 = outside, -1 = seen from below */
function skin(b: GeoBuilder, p: ProfilePoint[], x0: number, x1: number, facing: 1 | -1): void {
  for (let i = 0; i < p.length - 1; i++) {
    const [a, c] = [p[i], p[i + 1]];
    const na: P3 = [0, a.ny * facing, a.nz * facing];
    const nc: P3 = [0, c.ny * facing, c.nz * facing];
    if (facing > 0) b.quad([x0, a.y, a.z], [x1, a.y, a.z], [x1, c.y, c.z], [x0, c.y, c.z], [[x0, a.s], [x1, a.s], [x1, c.s], [x0, c.s]], [na, na, nc, nc]);
    else b.quad([x1, a.y, a.z], [x0, a.y, a.z], [x0, c.y, c.z], [x1, c.y, c.z], [[x1, a.s], [x0, a.s], [x0, c.s], [x1, c.s]], [na, na, nc, nc]);
  }
}

export function buildAuditorium(ctx: CampusContext): void {
  const b = ctx.chunks.auditorium;
  const { position, scale, fins, finPitch } = AUDITORIUM_SPEC;
  const [ax, , az] = position;
  const pitch = finPitch / scale;
  const finXs = Array.from({ length: fins }, (_, i) => (i - (fins - 1) / 2) * pitch);
  const bays = finXs.slice(1).map((x) => x - pitch / 2);
  const roofHalf = finXs[fins - 1];
  const hall = HALL_HALF;
  const { wallZ, wallTopY, veranda: V } = AUD;

  b.push(ax, 0, az, 0, scale);
  // Hall: one shell for the rear and the ends, dark set-back infill under the roof
  const depth = wallZ + V.wallZ;
  const midZ = (V.wallZ - wallZ) / 2;
  b.mat(SURF.PLASTER, '#dcbb85').box(0, 0, midZ, hall * 2, wallTopY, depth, { top: false, front: false });
  b.mat(SURF.CONCRETE, '#b9ada0').box(0, 0, midZ - 0.05, hall * 2 + 0.1, 0.9, depth, { front: false });
  // up under the slope: a dark strip along the back, cream panels in both gables
  const under = (z: number) => slopeY(z, AUD.soffitInset + 0.02);
  b.mat(SURF.PAINT, '#3c3d3b').quad([hall, wallTopY, 0.05 - wallZ], [-hall, wallTopY, 0.05 - wallZ], [-hall, under(-wallZ), 0.05 - wallZ], [hall, under(-wallZ), 0.05 - wallZ]);
  b.mat(SURF.PLASTER, '#ddd8c6');
  b.quad([hall, wallTopY, V.wallZ], [hall, wallTopY, -wallZ], [hall, under(-wallZ), -wallZ], [hall, under(V.wallZ), V.wallZ]);
  b.quad([-hall, wallTopY, -wallZ], [-hall, wallTopY, V.wallZ], [-hall, under(V.wallZ), V.wallZ], [-hall, under(-wallZ), -wallZ]);

  // ---- Rear (-Z): pilasters on the truss lines, low windows, vents
  b.push(0, 0, 0, Math.PI);
  for (const x of finXs) {
    const cx = THREE.MathUtils.clamp(x, 0.25 - hall, hall - 0.25);
    b.mat(SURF.PLASTER, OCHRE).box(cx, 0, wallZ + 0.1, 0.5, wallTopY, 0.24, { back: false, top: false });
    b.mat(SURF.PLASTER, TAN).box(x, 0, -(AUD.rearLeg[0] + AUD.rearLeg[1]) / 2, 0.62, AUD.baseY, 1.1);
  }
  b.mat(SURF.PLASTER, '#cbb083').box(0, 2.6, wallZ + 0.28, hall * 2, 0.12, 0.6, { back: false, bottom: true });
  bays.forEach((x, i) => {
    b.mat(SURF.WINDOW, '#ffffff', 500 + i);
    b.quad([x - 1.32, 0.95, wallZ + 0.06], [x + 1.32, 0.95, wallZ + 0.06], [x + 1.32, 2.45, wallZ + 0.06], [x - 1.32, 2.45, wallZ + 0.06], [[0, 0], [2.64, 0], [2.64, 0.68], [0, 0.68]]);
    b.mat(SURF.PAINT, '#2a2e31').quad([x - 1.5, 2.85, wallZ + 0.03], [x + 1.5, 2.85, wallZ + 0.03], [x + 1.5, 3.35, wallZ + 0.03], [x - 1.5, 3.35, wallZ + 0.03]);
  });
  b.pop();

  // ---- Avenue side (+Z): the walk-through veranda
  const wz = V.wallZ;
  b.mat(SURF.CONCRETE, '#8f9c92').box(0, 0, (wz + V.floorZ) / 2, hall * 2, V.floorY, V.floorZ - wz, { back: false });
  const band = (y0: number, y1: number, surf: number, colour: string) =>
    b.mat(surf, colour).quad([-hall, y0, wz], [hall, y0, wz], [hall, y1, wz], [-hall, y1, wz]);
  band(V.floorY, 3.5, SURF.PLASTER, TAN);
  band(3.5, V.wallTopY, SURF.PLASTER, '#e8cd97');
  for (const x of finXs) {
    const cx = THREE.MathUtils.clamp(x, 0.3 - hall, hall - 0.3);
    b.mat(SURF.PLASTER, OCHRE).box(cx, V.floorY, wz + 0.19, 0.6, V.wallTopY - V.floorY, 0.38, { back: false, top: false });
    // Long tan plinth under each truss foot, high enough to sit on
    b.mat(SURF.PLASTER, '#d6a565').box(x, 0, 5.82, 0.8, AUD.baseY, 1.5);
  }
  bays.forEach((x, i) => {
    const half = pitch / 2 - 0.3;
    // Louvred vents under the cream panels: the ribs of the sheet texture, turned on their side
    b.mat(SURF.RIBBED, '#6f6250').quad([x - half, 3.62, wz + 0.03], [x + half, 3.62, wz + 0.03], [x + half, 4.6, wz + 0.03], [x - half, 4.6, wz + 0.03], [[0, 0], [0, 4], [1.5, 4], [1.5, 0]]);
    b.mat(SURF.PLASTER, OCHRE).box(x, 3.46, wz + 0.1, half * 2, 0.14, 0.2, { back: false, left: false, right: false, bottom: true });
    if (V.stepBays.includes(i)) {
      // Doorway with a jutting lintel slab, and a flight of steps from the avenue
      const y = V.floorY;
      b.mat(SURF.PAINT, '#7a6450').quad([x - 0.85, y, wz + 0.04], [x + 0.85, y, wz + 0.04], [x + 0.85, y + 2.15, wz + 0.04], [x - 0.85, y + 2.15, wz + 0.04]);
      b.mat(SURF.PAINT, '#e8e4d8');
      for (const s of [-1, 1]) b.box(x + s * 1.18, y, wz + 0.12, 0.72, 2.1, 0.07, { back: false }); // white leaves folded open
      b.mat(SURF.PLASTER, OCHRE).box(x, y + 2.2, wz + 0.28, 2.5, 0.26, 0.56, { back: false, bottom: true });
      for (let k = 1; k < V.steps; k++) b.mat(SURF.CONCRETE, '#a3aca2').box(x, 0, V.floorZ + V.tread * (k - 0.5), V.stepWidth, (V.floorY * (V.steps - k)) / V.steps, V.tread, { back: false });
      b.mat(SURF.PAVER, '#a9aca2').quad([x - 1.5, 0.035, 11.35], [x + 1.5, 0.035, 11.35], [x + 1.5, 0.035, 6.05], [x - 1.5, 0.035, 6.05]);
    } else {
      // clipped round, dark and low, each on its bed of red pavers between white kerbs
      b.mat(SURF.PAVER, i % 2 ? '#a07a68' : '#aa8571').quad([x - 1.5, 0.034, 11.35], [x + 1.5, 0.034, 11.35], [x + 1.5, 0.034, 6.05], [x - 1.5, 0.034, 6.05]);
      b.mat(SURF.LEAF, i % 2 ? '#3a6428' : '#416c2b').ellipsoid(x, 0.4, 7.25, 1.42, 0.62, 0.72, 12, 6);
      if (i % 3 === 2) {
        // squares of white kerb, set in the paving like stepping stones
        b.mat(SURF.CONCRETE, '#e3dfd3');
        for (let k = 0; k < 3; k++) b.box(x, 0, 8.65 + k * 0.92, 1.15, 0.055, 0.72);
        b.mat(SURF.PAVER, '#8d7768');
        for (let k = 0; k < 3; k++) b.box(x, 0, 8.65 + k * 0.92, 0.75, 0.062, 0.4);
      }
      if (i !== V.boardBay) b.mat(SURF.PAINT, i % 2 ? '#efe9dc' : '#c9d6dc').quad([x - 0.35, 1.75, wz + 0.03], [x + 0.35, 1.75, wz + 0.03], [x + 0.35, 2.6, wz + 0.03], [x - 0.35, 2.6, wz + 0.03]); // notices
    }
    b.mat(SURF.CONCRETE, '#ddd8cb').box(x - pitch / 2, 0, 8.85, 0.16, 0.06, 4.9);
    // Round lamp hanging from the purlins
    b.mat(SURF.LAMP, '#efe6cf').lathe(x, 3.9, [[0, 6.6], [0.2, 6.75], [0.2, 6.95], [0.06, 7.1]], 6);
    b.mat(SURF.PAINT, '#4a4f54').bar([x, 7.1, 3.9], [x, slopeY(3.9, AUD.soffitInset), 3.9], 0.05, 3);
  });

  // Steps at the open west end, down to the canteen
  for (let k = 1; k < V.steps; k++) b.mat(SURF.CONCRETE, '#a3aca2').box(-hall - V.tread * (k - 0.5), 0, V.endSteps.z, V.tread, (V.floorY * (V.steps - k)) / V.steps, V.endSteps.width, { right: false });

  // Dining hall across the far end of the corridor
  const dx0 = DINING.x0;
  b.mat(SURF.PLASTER, TAN).box((dx0 + hall) / 2, 0, (wz + DINING.z1) / 2, hall - dx0, DINING.h, DINING.z1 - wz, { back: false });
  b.mat(SURF.PAINT, '#6d5a49').quad([dx0 - 0.03, V.floorY, DINING.doorZ - 0.6], [dx0 - 0.03, V.floorY, DINING.doorZ + 0.6], [dx0 - 0.03, V.floorY + 2.15, DINING.doorZ + 0.6], [dx0 - 0.03, V.floorY + 2.15, DINING.doorZ - 0.6]);
  b.mat(SURF.RIBBED, '#868b8d').quad([dx0 - 0.5, DINING.h + 1.0, 6.4], [hall, DINING.h + 1.0, 6.4], [hall, DINING.h + 1.35, wz], [dx0 - 0.5, DINING.h + 1.35, wz]);
  b.quad([hall, DINING.h + 0.98, 6.4], [dx0 - 0.5, DINING.h + 0.98, 6.4], [dx0 - 0.5, DINING.h + 1.33, wz], [hall, DINING.h + 1.33, wz]);

  for (const end of [1, -1] as const) {
    b.push(end * hall, 0, midZ, end * (Math.PI / 2));
    // brown pilasters right up to the roof (the balcony photo). In this frame +x is the back at the east end and the front at the west one
    const zOf = (x: number) => midZ - end * x;
    // cream over the tan at the canteen's end
    if (end < 0) b.mat(SURF.PLASTER, '#ece6d6').quad([-1, 2.9, 0.03], [depth / 2, 2.9, 0.03], [depth / 2, wallTopY, 0.03], [-1, wallTopY, 0.03]);
    b.mat(SURF.PLASTER, end < 0 ? '#b48c5e' : OCHRE);
    for (const x of [-3.3, 0, 3.3]) b.box(x, 0, 0.1, 0.5, Math.min(under(zOf(x - 0.25)), under(zOf(x + 0.25))), 0.22, { back: false, top: false });
    b.mat(SURF.PAINT, '#3b3029').quad([-2.6, 0.1, 0.07], [-0.6, 0.1, 0.07], [-0.6, 2.7, 0.07], [-2.6, 2.7, 0.07]);
    if (end < 0) {
      // the canteen's end: the annexe of blue sheet under the back half of the roof, down to a pale plinth, with its two little windows;
      // air conditioners and their duct box high on the cream wall beside it
      const [s0, s1, out] = [-depth / 2 - 2.1, -0.95, 0.52];
      const sheet = (p: P2, q: P2, y0: number, y1p: number, y1q: number) => {
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        b.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1q, q[1]], [p[0], y1p, p[1]], [[0, 0], [l, 0], [l, y1q - y0], [0, y1p - y0]]);
      };
      const lid = (x: number) => slopeY(zOf(x), AUD.finDepth - 0.04);
      b.mat(SURF.RIBBED, SHEET_BLUE);
      sheet([s0, out], [s1, out], 0.55, lid(s0), lid(s1));
      sheet([s1, out], [s1, 0], 0.55, lid(s1), lid(s1));
      sheet([s0, -2.2], [s0, out], 0.55, lid(s0), lid(s0));
      b.mat(SURF.PLASTER, '#cfe0d2').box((s0 + s1) / 2, 0, out / 2 - 0.2, s1 - s0 + 0.08, 0.55, out + 0.44, { back: false });
      b.mat(SURF.PAINT, '#22303a');
      for (const x of [s0 + 2.6, s0 + 4.2]) b.quad([x - 0.3, 1.5, out + 0.02], [x + 0.3, 1.5, out + 0.02], [x + 0.3, 2.3, out + 0.02], [x - 0.3, 2.3, out + 0.02]);
      // the last rib's own lattice column, up from the ground beside it
      b.mat(SURF.GLOSS, '#c4c8cc');
      const legs = [s1 + 0.2, s1 + 0.55];
      for (const x of legs) b.bar([x, 0, out - 0.1], [x, lid(x), out - 0.1], 0.08, 4);
      for (let k = 0; k < 11; k++) b.bar([legs[k % 2], 0.2 + k * 0.58, out - 0.1], [legs[(k + 1) % 2], 0.78 + k * 0.58, out - 0.1], 0.045, 3);
      for (const x of [0.8, 1.8]) {
        b.mat(SURF.PAINT, '#dfe2e1').box(x, 5.0, 0.3, 0.95, 0.72, 0.42, { back: false, bottom: true });
        // its fan, round and dark
        b.mat(SURF.PAINT, '#3a4046');
        const mid = b.vert([x - 0.08, 5.36, 0.515], [0, 0, 1], 0, 0);
        for (let k = 0; k <= 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          b.vert([x - 0.08 + Math.cos(a) * 0.29, 5.36 + Math.sin(a) * 0.29, 0.515], [0, 0, 1], 0, 0);
          if (k) b.tri(mid, mid + k, mid + k + 1);
        }
      }
      b.mat(SURF.PAINT, '#d3dbdc').box(2.66, 4.7, 0.42, 0.74, 1.35, 0.7, { back: false, bottom: true });
    }
    b.pop();
  }

  // Arched fins, their blue long faded, with a pale bracket at the shoulder; at the back they end square, over their lattice columns
  const outer = auditoriumProfile(AUD.finBottomY, 0);
  const inner = auditoriumProfile(AUD.finBottomY, AUD.finDepth);
  const t = AUD.finThickness / 2;
  for (const x of finXs) {
    b.mat(SURF.PAINT, FIN_BLUE);
    skin(b, outer, x - t, x + t, 1);
    skin(b, inner, x - t, x + t, -1);
    for (let i = 0; i < outer.length - 1; i++) {
      const [oa, ob, ia, ib] = [outer[i], outer[i + 1], inner[i], inner[i + 1]];
      b.quad([x + t, ia.y, ia.z], [x + t, ib.y, ib.z], [x + t, ob.y, ob.z], [x + t, oa.y, oa.z]);
      b.quad([x - t, oa.y, oa.z], [x - t, ob.y, ob.z], [x - t, ib.y, ib.z], [x - t, ia.y, ia.z]);
    }
    for (const side of [1, -1]) {
      const o = outer[side > 0 ? 0 : outer.length - 1];
      const n = inner[side > 0 ? 0 : inner.length - 1];
      if (side > 0) b.quad([x - t, n.y, n.z], [x + t, n.y, n.z], [x + t, o.y, o.z], [x - t, o.y, o.z]);
      else b.quad([x + t, n.y, n.z], [x - t, n.y, n.z], [x - t, o.y, o.z], [x + t, o.y, o.z]);
    }
    const by = outer[1].y - 0.06;
    b.mat(SURF.PAINT, '#d5dade').box(x, by, audLegZ(by) - 0.28, AUD.finThickness + 0.1, 0.14, 0.74, { bottom: true, back: false });
  }

  // Recessed corrugated bays, one run per bay so the weathering seed varies, and the dark rafter soffit
  const sheet = auditoriumProfile(AUD.sheetBottomY, AUD.sheetInset);
  bays.forEach((x, i) => {
    b.mat(SURF.RIBBED, ['#eaeddd', '#e3e8d2', '#eef0e4'][i % 3], i);
    skin(b, sheet, x - pitch / 2 + t, x + pitch / 2 - t, 1);
    // the eave: a gutter along the end of the sheets
    const e = sheet[sheet.length - 1];
    b.mat(SURF.PAINT, '#8b9094').box(x, e.y - 0.2, e.z + 0.02, pitch - 2 * t, 0.24, 0.2, { bottom: true, left: false, right: false });
  });
  // Seen from the corridor: bare metal sheet on long purlins
  const soffit = auditoriumProfile(AUD.sheetBottomY, AUD.soffitInset);
  b.mat(SURF.RIBBED, '#9a958a');
  skin(b, soffit, -roofHalf, roofHalf, -1);
  b.mat(SURF.PAINT, '#5d636a');
  for (const p of [soffit[2], soffit[4], soffit[6], ...[3.4, -0.4, -4.2, -6.9].map((z) => ({ z, y: slopeY(z, AUD.soffitInset), nz: -Math.sin(AUD.slope), ny: Math.cos(AUD.slope) }))]) {
    const [y, z] = [p.y - p.ny * 0.05, p.z - p.nz * 0.05];
    b.bar([-roofHalf, y, z], [roofHalf, y, z], 0.11, 3);
  }

  // Four-chord lattice trusses on tan plinths, leaning out along the avenue; plain upright lattice columns under the slope at the back
  const panels = 6;
  const hw = AUD.trussWidth / 2 - 0.05;
  const at = (x: number, side: number, u: number, depth: number): P3 => {
    const y = AUD.baseY + (AUD.finBottomY + 0.12 - AUD.baseY) * u;
    return [x, y + depth * Math.sin(AUD.lean), side * (audLegZ(y) - depth * Math.cos(AUD.lean))];
  };
  const [dOut, dIn] = [0.07, AUD.finDepth - 0.07];
  for (const x of finXs) {
    b.mat(SURF.GLOSS, '#5c656e');
    for (const w of [-hw, hw]) {
      b.bar(at(x + w, 1, -0.03, dOut), at(x + w, 1, 1, dOut), 0.13, 4);
      b.bar(at(x + w, 1, -0.1, dIn), at(x + w, 1, 1, dIn), 0.13, 4);
      for (let k = 0; k < panels; k++) {
        const [d0, d1] = k % 2 === 0 ? [dOut, dIn] : [dIn, dOut];
        b.bar(at(x + w, 1, k / panels, d0), at(x + w, 1, (k + 1) / panels, d1), 0.07, 3);
      }
    }
    const legTop = AUD.rearLeg.map((z) => slopeY(z, AUD.finDepth - 0.05));
    const up = (i: number, u: number): P3 => [x, AUD.baseY + (legTop[i] - AUD.baseY) * u, AUD.rearLeg[i]];
    for (const i of [0, 1]) b.bar(up(i, -0.05), up(i, 1), 0.13, 4);
    for (let k = 0; k < panels; k++) b.bar(up(k % 2, k / panels), up((k + 1) % 2, (k + 1) / panels), 0.07, 3);
  }
  b.mat(SURF.GLOSS, '#a2a8ad');
  const tieY = AUD.finBottomY - 0.16;
  b.bar([-roofHalf - 0.15, tieY, audLegZ(tieY) + 0.04], [roofHalf + 0.15, tieY, audLegZ(tieY) + 0.04], 0.14, 4);

  // Clipped hedges behind the hall
  bays.forEach((x, i) => b.mat(SURF.LEAF, i % 2 ? '#3f6b2a' : '#4a7430').box(x, 0, 0.62 - AUD.hedgeOuterZ, 2.9, 0.85, 1.2));
  b.pop();

  const C = ctx.colliders;
  const s = scale;
  /** collider box given in the cross-section's own metres */
  const solid = (set: typeof C, tag: 'auditorium' | 'low' | 'prop', x: number, z: number, w: number, d: number, y0: number, y1: number) =>
    set.box(tag, ax + x * s, az + z * s, w * s, d * s, y0 * s, y1 * s);
  // the hall itself, under its roof: high at the front, lower where it slopes away
  solid(C, 'auditorium', 0, V.wallZ / 2, hall * 2, V.wallZ, 0, 8.4);
  solid(C, 'auditorium', 0, -wallZ / 2, hall * 2, wallZ, 0, 7.9);
  solid(C, 'low', 0, (wz + V.floorZ) / 2, hall * 2, V.floorZ - wz, 0, V.floorY);
  for (const i of V.stepBays) for (let k = 1; k < V.steps; k++) solid(C, 'low', bays[i], V.floorZ + V.tread * (k - 0.5), V.stepWidth, V.tread, 0, (V.floorY * (V.steps - k)) / V.steps);
  for (let k = 1; k < V.steps; k++) solid(C, 'low', -hall - V.tread * (k - 0.5), V.endSteps.z, V.tread, V.endSteps.width, 0, (V.floorY * (V.steps - k)) / V.steps);
  solid(C, 'auditorium', -hall - 0.3, midZ - (depth / 2 + 2.1 + 0.95) / 2, 0.6, depth / 2 + 2.1 - 0.95, 0, 7); // the blue annexe
  solid(C, 'auditorium', (dx0 + hall) / 2, (wz + DINING.z1) / 2, hall - dx0, DINING.z1 - wz, 0, DINING.h + 1.2);
  for (const x of finXs) {
    solid(C, 'auditorium', x, -6.3, 0.7, 2.4, 0, 4.6);
    solid(C, 'auditorium', x, 5.82, 0.8, 1.5, 0, AUD.baseY);
    solid(ctx.thin, 'prop', x, 6.2, 0.5, 2.1, 0, 2.6); // the leaning legs
  }
  bays.forEach((x, i) => {
    solid(C, 'auditorium', x, 0.62 - AUD.hedgeOuterZ, 2.9, 1.2, 0, 0.9);
    if (!V.stepBays.includes(i)) solid(C, 'auditorium', x, 7.25, 2.9, 1.15, 0, 0.9);
  });
  // The roof overhang stops the follow camera from clipping into the shoulder
  C.box('auditorium', ax, az + 4.3 * s, roofHalf * 2 * s + 0.5, 8.6 * s, 5.2 * s, 9 * s);
  C.box('auditorium', ax, az - 4.3 * s, roofHalf * 2 * s + 0.5, 8.6 * s, 5.2 * s, 7.9 * s);
  ctx.shade.skirt([[ax - hall * s, az - 8.2 * s], [ax - hall * s, az + 5.3 * s], [ax + hall * s, az + 5.3 * s], [ax + hall * s, az - 8.2 * s]], 3.0, 0.6, 0.06);
}
