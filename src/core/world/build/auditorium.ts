import * as THREE from 'three';
import { SURF, type GeoBuilder, type P3 } from '../geo';
import { AUDITORIUM_SPEC } from '../layout';
import type { CampusContext } from './context';

/**
 * Cross-section measured from reference/1000129016.jpg (perspective-rectified) and frames/1000129008_0012.png, in metres
 * before AUDITORIUM_SPEC.scale. Each truss leans OUTWARD as it rises, so the round shoulder overhangs the walkway and is
 * the widest point of the building. See docs/VERIFIED_PATTERNS.md, Pattern 5.
 */
export const AUD = {
  finThickness: 0.42,
  finDepth: 0.75,
  sheetInset: 0.58,
  soffitInset: 0.67,
  lean: THREE.MathUtils.degToRad(24.5),
  baseZ: 5.95,
  baseY: 1.0,
  finBottomY: 4.4,
  sheetBottomY: 4.65,
  shoulderR: 1.85,
  shoulderY: 7.1,
  wallZ: 5.0,
  wallTopY: 6.05,
  hedgeOuterZ: 9.1,
};
const TAN = Math.tan(AUD.lean);
/** |z| of the leaning outer line (truss chord + straight fin edge) at height y */
export const audLegZ = (y: number) => AUD.baseZ + (y - AUD.baseY) * TAN;

export interface ProfilePoint {
  z: number;
  y: number;
  nz: number;
  ny: number;
  s: number;
}

/** Roof outline from the +Z lower edge, over the round shoulder and flat crown, to -Z, inset along its true normals */
export function auditoriumProfile(bottomY: number, inset: number, arcSegs = 8): ProfilePoint[] {
  const R = AUD.shoulderR;
  const tangentY = AUD.shoulderY - R * Math.sin(AUD.lean);
  const centerZ = audLegZ(tangentY) - R * Math.cos(AUD.lean);
  const half: Array<[number, number, number, number]> = [[audLegZ(bottomY), bottomY, Math.cos(AUD.lean), -Math.sin(AUD.lean)]];
  const arcEnd = THREE.MathUtils.degToRad(87.5);
  for (let i = 0; i <= arcSegs; i++) {
    const a = -AUD.lean + (arcEnd + AUD.lean) * (i / arcSegs);
    half.push([centerZ + R * Math.cos(a), AUD.shoulderY + R * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  // Nearly flat crown: a shallow parabola that leaves the shoulder arc without a kink
  const [endZ, endY] = half[half.length - 1];
  const k = 1 / Math.tan(arcEnd) / (2 * endZ);
  const mid = endZ * 0.5;
  const ml = Math.hypot(2 * k * mid, 1);
  half.push([mid, endY + k * (endZ * endZ - mid * mid), (2 * k * mid) / ml, 1 / ml]);
  const crown: [number, number, number, number] = [0, endY + k * endZ * endZ, 0, 1];
  const all = [...half, crown, ...half.slice().reverse().map(([z, y, nz, ny]): [number, number, number, number] => [-z, y, -nz, ny])];
  let s = 0;
  return all.map(([z, y, nz, ny], i) => {
    if (i > 0) s += Math.hypot(z - all[i - 1][0], y - all[i - 1][1]);
    return { z: z - nz * inset, y: y - ny * inset, nz, ny, s };
  });
}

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
  const hall = roofHalf - 0.55;
  const { wallZ, wallTopY } = AUD;
  const OLIVE = '#86a13b';

  b.push(ax, 0, az, 0, scale);
  // Hall: cream walls, pale plinth, dark set-back infill under the roof
  b.mat(SURF.PLASTER, '#e6dfc2').box(0, 0, 0, hall * 2, wallTopY, wallZ * 2, { top: false });
  b.mat(SURF.CONCRETE, '#cfd4cf').box(0, 0, 0, hall * 2 + 0.1, 0.9, wallZ * 2 + 0.1);
  b.mat(SURF.PAINT, '#3c3d3b').box(0, wallTopY, 0, hall * 2 - 0.8, 2.2, wallZ * 2 - 0.4, { top: false });
  b.mat(SURF.PLASTER, '#d8d0b2').box(0, wallTopY - 0.02, 0, hall * 2 + 0.2, 0.14, wallZ * 2 + 0.2, { bottom: true });

  for (const side of [1, -1] as const) {
    b.push(0, 0, 0, side > 0 ? 0 : Math.PI);
    for (const x of finXs) {
      const cx = THREE.MathUtils.clamp(x, 0.25 - hall, hall - 0.25);
      b.mat(SURF.PLASTER, OLIVE).box(cx, 0, wallZ + 0.1, 0.5, wallTopY, 0.24, { back: false, top: false });
      b.box(x, 0, 5.62, 0.62, AUD.baseY, 1.0);
    }
    b.mat(SURF.PLASTER, '#cfc7a8').box(0, 2.6, wallZ + 0.28, hall * 2, 0.12, 0.6, { back: false, bottom: true });
    bays.forEach((x, i) => {
      const door = i === 2 || i === 6;
      if (door) {
        b.mat(SURF.PAINT, '#4b3a30').quad([x - 0.75, 0.2, wallZ + 0.07], [x + 0.75, 0.2, wallZ + 0.07], [x + 0.75, 2.5, wallZ + 0.07], [x - 0.75, 2.5, wallZ + 0.07]);
        b.mat(SURF.CONCRETE, '#c8c3b8').box(x, 0, wallZ + 0.5, 1.9, 0.18, 0.9, { back: false });
      } else {
        b.mat(SURF.WINDOW, '#ffffff', 500 + i);
        b.quad([x - 1.32, 0.95, wallZ + 0.06], [x + 1.32, 0.95, wallZ + 0.06], [x + 1.32, 2.45, wallZ + 0.06], [x - 1.32, 2.45, wallZ + 0.06], [[0, 0], [2.64, 0], [2.64, 0.68], [0, 0.68]]);
      }
      b.mat(SURF.PAINT, '#2a2e31').quad([x - 1.5, 2.85, wallZ + 0.03], [x + 1.5, 2.85, wallZ + 0.03], [x + 1.5, 3.35, wallZ + 0.03], [x - 1.5, 3.35, wallZ + 0.03]);
    });
    b.pop();
  }
  for (const end of [1, -1] as const) {
    b.push(end * hall, 0, 0, end * (Math.PI / 2));
    b.mat(SURF.PLASTER, OLIVE);
    for (const z of [-4.7, -1.7, 1.7, 4.7]) b.box(z, 0, 0.1, 0.5, wallTopY, 0.22, { back: false, top: false });
    b.mat(SURF.PAINT, '#3b3029').quad([-1.3, 0.1, 0.07], [1.3, 0.1, 0.07], [1.3, 2.7, 0.07], [-1.3, 2.7, 0.07]);
    b.mat(SURF.PLASTER, '#cfc7a8').box(0, 2.9, 0.7, 3.4, 0.2, 1.5, { back: false, bottom: true });
    b.pop();
  }

  // Deep slate-blue arched fins with a pale bracket at the shoulder
  const outer = auditoriumProfile(AUD.finBottomY, 0);
  const inner = auditoriumProfile(AUD.finBottomY, AUD.finDepth);
  const t = AUD.finThickness / 2;
  for (const x of finXs) {
    b.mat(SURF.PAINT, '#31566e');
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
      const by = outer[1].y - 0.06;
      b.push(x, 0, 0, side > 0 ? 0 : Math.PI);
      b.mat(SURF.PAINT, '#d5dade').box(0, by, audLegZ(by) - 0.28, AUD.finThickness + 0.1, 0.14, 0.74, { bottom: true, back: false });
      b.pop();
      b.mat(SURF.PAINT, '#31566e');
    }
  }

  // Recessed corrugated bays, one run per bay so the weathering seed varies, and the dark rafter soffit
  const sheet = auditoriumProfile(AUD.sheetBottomY, AUD.sheetInset);
  bays.forEach((x, i) => {
    b.mat(SURF.RIBBED, ['#eae6d6', '#e4dfc8', '#eeeadd'][i % 3], i);
    skin(b, sheet, x - pitch / 2 + t, x + pitch / 2 - t, 1);
  });
  b.mat(SURF.RIBBED, '#5d6167');
  skin(b, auditoriumProfile(AUD.sheetBottomY, AUD.soffitInset), -roofHalf, roofHalf, -1);

  // Four-chord lattice trusses on olive pedestals
  const panels = 6;
  const hw = t - 0.05;
  const at = (x: number, side: number, u: number, depth: number): P3 => {
    const y = AUD.baseY + (AUD.finBottomY + 0.12 - AUD.baseY) * u;
    return [x, y + depth * Math.sin(AUD.lean), side * (audLegZ(y) - depth * Math.cos(AUD.lean))];
  };
  const [dOut, dIn] = [0.07, AUD.finDepth - 0.07];
  for (const x of finXs) for (const side of [1, -1]) {
    b.mat(SURF.GLOSS, '#5c656e');
    for (const w of side > 0 ? [-hw, hw] : [0]) {
      b.bar(at(x + w, side, -0.03, dOut), at(x + w, side, 1, dOut), 0.13, 4);
      b.bar(at(x + w, side, -0.1, dIn), at(x + w, side, 1, dIn), 0.13, 4);
      for (let k = 0; k < panels; k++) {
        const [d0, d1] = k % 2 === 0 ? [dOut, dIn] : [dIn, dOut];
        b.bar(at(x + w, side, k / panels, d0), at(x + w, side, (k + 1) / panels, d1), 0.07, 3);
      }
    }
  }
  b.mat(SURF.GLOSS, '#a2a8ad');
  for (const side of [1, -1]) {
    const y = AUD.finBottomY - 0.16;
    b.bar([-roofHalf - 0.15, y, side * (audLegZ(y) + 0.04)], [roofHalf + 0.15, y, side * (audLegZ(y) + 0.04)], 0.14, 4);
  }

  // One clipped hedge per bay under the overhang
  bays.forEach((x, i) => b.mat(SURF.LEAF, i % 2 ? '#4f7a2e' : '#587f33').box(x, 0, AUD.hedgeOuterZ - 0.62, 2.9, 0.85, 1.2));
  b.pop();

  const C = ctx.colliders;
  const s = scale;
  C.box('auditorium', ax, az, hall * 2 * s, wallZ * 2 * s, 0, 10.2);
  for (const x of finXs) for (const side of [1, -1]) C.box('auditorium', ax + x * s, az + side * 6.3 * s, 0.7 * s, 2.4 * s, 0, 4.6 * s);
  bays.forEach((x) => C.box('auditorium', ax + x * s, az + (AUD.hedgeOuterZ - 0.62) * s, 2.9 * s, 1.2 * s, 0, 1.0));
  // The roof overhang stops the follow camera from clipping into the shoulder
  C.box('auditorium', ax, az, roofHalf * 2 * s + 0.5, 8.6 * 2 * s, 5.2 * s, 9 * s);
  ctx.shade.skirt([[ax - hall * s, az - 8.2 * s], [ax - hall * s, az + 8.2 * s], [ax + hall * s, az + 8.2 * s], [ax + hall * s, az - 8.2 * s]], 2.4, 0.6, 0.06);
}
