import { SURF, pointInPolygon, type GeoBuilder, type P2, type P3 } from '../geo';
import {
  FLOOR_H, LEFT_FRONT, LEFT_FRONT_BAYS, LEFT_NOSE, MAIN_BLOCK_OUTLINE, PARAPET_H, RIGHT_FRONT, RIGHT_FRONT_SEGMENTS,
  ROOF_ROOMS, ROTUNDA_LOBBY, ROTUNDA_SPEC, STAIR_TOWERS, WING_FLOORS, WING_ROOF_Y, type Bay,
} from '../layout';
import type { CampusContext } from './context';

const WHITE = '#f4f1ea';
const PIER = '#dfe0df';
const YELLOW = '#f0c51c';
/** The real campus's magenta-crimson (the drone clip): the rotunda's bands, piers, canopy and columns, and the wings' crimson */
const CRIMSON = '#a8174f';
/** The canopy's gloss edge: a shade deeper than the paint, so the noon sky's sheen on it does not run hot pink */
const CANOPY_EDGE = '#94133f';
/** The canopy's underside, lit by the courtyard's bounce in the clip */
const CANOPY_UNDER = '#c23d72';
const STEEL = '#c9ced3';
const DARK = '#15181b';
const GLASS_DEPTH = 0.42;
const SILL = 0.95;
const HEAD = 2.34;

/** Runs `draw` in a wall frame: local +X from a to b, +Z out of the wall, origin at a */
function onWall(b: GeoBuilder, a: P2, e: P2, draw: (length: number) => void): void {
  const dx = e[0] - a[0];
  const dz = e[1] - a[1];
  b.push(a[0], 0, a[1], Math.atan2(-dz, dx));
  draw(Math.hypot(dx, dz));
  b.pop();
}

/** Window bay with real depth: recessed sliders, sloping light on the sill, soffit and a thin sunshade per storey */
function windowBay(b: GeoBuilder, x0: number, x1: number, floors: number, seed: number, firstFloor = 0): void {
  const d = -GLASS_DEPTH;
  const panes = Math.max(2, Math.round((x1 - x0) / 0.66));
  for (let f = firstFloor; f < floors; f++) {
    const y = f * FLOOR_H;
    b.mat(SURF.WINDOW, '#ffffff', seed + f * 7.31);
    b.quad([x0, y + SILL, d], [x1, y + SILL, d], [x1, y + HEAD, d], [x0, y + HEAD, d], [[0, 0], [panes * 0.66, 0], [panes * 0.66, 1], [0, 1]]);
    b.mat(SURF.PLASTER, WHITE);
    b.quad([x0, y + SILL, 0], [x1, y + SILL, 0], [x1, y + SILL, d], [x0, y + SILL, d]);
    b.quad([x0, y + HEAD, d], [x1, y + HEAD, d], [x1, y + HEAD, 0], [x0, y + HEAD, 0]);
    // sunshade fin
    b.quad([x0, y + HEAD - 0.06, 0.34], [x1, y + HEAD - 0.06, 0.34], [x1, y + HEAD + 0.03, 0.34], [x0, y + HEAD + 0.03, 0.34]);
    b.quad([x0, y + HEAD + 0.03, 0.34], [x1, y + HEAD + 0.03, 0.34], [x1, y + HEAD + 0.06, 0], [x0, y + HEAD + 0.06, 0]);
    b.quad([x0, y + HEAD - 0.06, 0], [x1, y + HEAD - 0.06, 0], [x1, y + HEAD - 0.06, 0.34], [x0, y + HEAD - 0.06, 0.34]);
    // spandrel up to the next sill (or the parapet base)
    const top = f === floors - 1 ? floors * FLOOR_H : y + FLOOR_H + SILL;
    b.quad([x0, y + HEAD, 0], [x1, y + HEAD, 0], [x1, top, 0], [x0, top, 0], [[x0, y + HEAD], [x1, y + HEAD], [x1, top], [x0, top]]);
  }
  const y0 = firstFloor * FLOOR_H;
  b.mat(SURF.PLASTER, WHITE).quad([x0, y0, 0], [x1, y0, 0], [x1, y0 + SILL, 0], [x0, y0 + SILL, 0]);
}

/** Flat wall with small punched windows */
function punchedBay(b: GeoBuilder, x0: number, x1: number, floors: number, seed: number, w: number, h: number, withVent: boolean): void {
  b.mat(SURF.PLASTER, WHITE).quad([x0, 0, 0], [x1, 0, 0], [x1, floors * FLOOR_H, 0], [x0, floors * FLOOR_H, 0], [[x0, 0], [x1, 0], [x1, floors * FLOOR_H], [x0, floors * FLOOR_H]]);
  const c = (x0 + x1) / 2;
  for (let f = 0; f < floors; f++) {
    const y = f * FLOOR_H + 1.0;
    b.mat(SURF.WINDOW, '#ffffff', seed + f * 3.7);
    b.quad([c - w / 2, y, 0.03], [c + w / 2, y, 0.03], [c + w / 2, y + h, 0.03], [c - w / 2, y + h, 0.03], [[0, 0], [w, 0], [w, 0.66], [0, 0.66]]);
    b.mat(SURF.PLASTER, PIER).box((x0 + x1) / 2, f * FLOOR_H + HEAD + 0.1, 0.11, x1 - x0, 0.1, 0.22, { back: false, left: false, right: false, bottom: true });
    if (withVent) b.mat(SURF.PAINT, '#4a4238').quad([x0 + 0.15, y + h + 0.08, 0.03], [x0 + 0.6, y + h + 0.08, 0.03], [x0 + 0.6, y + h + 0.36, 0.03], [x0 + 0.15, y + h + 0.36, 0.03]);
  }
}

/** Canary pilaster with its column of slit windows, rising past the parapet */
function pilaster(b: GeoBuilder, x0: number, x1: number, proud = 0.42): void {
  const top = WING_ROOF_Y + PARAPET_H + 0.25;
  b.mat(SURF.PLASTER, YELLOW).box((x0 + x1) / 2, 0, (proud - GLASS_DEPTH) / 2, x1 - x0, top, proud + GLASS_DEPTH);
  const c = (x0 + x1) / 2 + (x1 - x0) * 0.2;
  b.mat(SURF.PAINT, '#3a3524');
  for (let f = 0; f < WING_FLOORS; f++) {
    const y = f * FLOOR_H + 1.25;
    b.quad([c - 0.12, y, proud + 0.015], [c + 0.12, y, proud + 0.015], [c + 0.12, y + 0.75, proud + 0.015], [c - 0.12, y + 0.75, proud + 0.015]);
  }
}

function pier(b: GeoBuilder, x0: number, x1: number, colour = PIER, proud = 0.2): void {
  b.mat(SURF.PLASTER, colour).box((x0 + x1) / 2, 0, (proud - GLASS_DEPTH) / 2, x1 - x0, WING_ROOF_Y + 0.3, proud + GLASS_DEPTH);
}

/** Rear and side walls: punched windows under continuous sunshade ledges */
function plainWall(b: GeoBuilder, a: P2, e: P2, seed: number): void {
  onWall(b, a, e, (len) => {
    b.mat(SURF.PLASTER, WHITE).quad([0, 0, 0], [len, 0, 0], [len, WING_ROOF_Y, 0], [0, WING_ROOF_Y, 0]);
    const n = Math.floor((len - 0.8) / 3.7);
    for (let f = 0; f < WING_FLOORS && len > 2; f++) {
      b.mat(SURF.PLASTER, PIER).box(len / 2, f * FLOOR_H + HEAD, 0.17, len - 0.3, 0.09, 0.34, { back: false, left: false, right: false, bottom: true });
      for (let i = 0; i < n; i++) {
        const c = len / 2 + (i - (n - 1) / 2) * 3.7;
        b.mat(SURF.WINDOW, '#ffffff', seed + i * 5.3 + f * 2.9);
        b.quad([c - 1.32, f * FLOOR_H + SILL, 0.03], [c + 1.32, f * FLOOR_H + SILL, 0.03], [c + 1.32, f * FLOOR_H + HEAD, 0.03], [c - 1.32, f * FLOOR_H + HEAD, 0.03], [[0, 0], [2.64, 0], [2.64, 1], [0, 1]]);
      }
    }
  });
}

function bayRow(b: GeoBuilder, bays: Bay[]): Array<{ bay: Bay; x0: number; x1: number }> {
  let x = 0;
  return bays.map((bay, i) => {
    const x0 = x;
    x += bay.width;
    const seed = i * 13.7 + 2;
    if (bay.kind === 'window') windowBay(b, x0, x, WING_FLOORS, seed);
    else if (bay.kind === 'narrow') punchedBay(b, x0, x, WING_FLOORS, seed, 1.7, 0.95, false);
    else if (bay.kind === 'slot') punchedBay(b, x0, x, WING_FLOORS, seed, 0.8, 1.15, true);
    else if (bay.kind === 'pilaster' || bay.kind === 'endPilaster') pilaster(b, x0, x);
    else if (bay.kind === 'pier') pier(b, x0, x);
    else pier(b, x0, x, '#e9eaea', 0.08);
    return { bay, x0, x1: x };
  });
}

/**
 * The rotunda's outline at radius `r` (the drum is `ROTUNDA_SPEC.radius`; glass and lobby are inset), left to right as seen from the courtyard:
 * the straight left flank, the round nose from the left round to `slantFrom`, then the flat slanted face to `slantTo` (moved in parallel by
 * the inset, so every shell stays the same distance inside the drum) and the straight right flank back into the wing. Every radius has the
 * same number of points, so `lip()` can join any two
 */
function rotundaPath(r: number, seg: number): P2[] {
  const R = ROTUNDA_SPEC;
  const [cx, , cz] = R.position;
  const front = Array.from({ length: seg + 1 }, (_, i): P2 => {
    const a = Math.PI - ((Math.PI - R.slantFrom) * i) / seg;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });
  // the slanted face: from the drum's own end of the arc to slantTo, then moved inwards by the inset along its normal
  const a0: P2 = [cx + Math.cos(R.slantFrom) * R.radius, cz + Math.sin(R.slantFrom) * R.radius];
  const [dx, dz] = [R.slantTo[0] - a0[0], R.slantTo[1] - a0[1]];
  const l = Math.hypot(dx, dz);
  const inset = R.radius - r;
  const end: P2 = [R.slantTo[0] - (-dz / l) * inset, R.slantTo[1] - (dx / l) * inset];
  return [[cx - r, R.backZ], ...front, end, [end[0], R.backZ]];
}

/** True where the outline is flat: the left flank, the slanted face and the right flank; the rest is the round nose */
const flatSeg = (i: number, n: number) => i === 0 || i >= n - 3;

function shell(b: GeoBuilder, path: readonly P2[], y0: number, y1: number): void {
  const [cx, , cz] = ROTUNDA_SPEC.position;
  let s = 0;
  // on the round nose the normal at each point is the radius through it, so the glass shades as one smooth drum; flat faces keep their own
  const radial = (p: P2): P3 => {
    const l = Math.hypot(p[0] - cx, p[1] - cz);
    return [(p[0] - cx) / l, 0, (p[1] - cz) / l];
  };
  for (let i = 0; i < path.length - 1; i++) {
    const [a, c] = [path[i], path[i + 1]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const face: P3 = [-(c[1] - a[1]) / l, 0, (c[0] - a[0]) / l];
    const [na, nc] = flatSeg(i, path.length) ? [face, face] : [radial(a), radial(c)];
    b.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], [[s, y0], [s + l, y0], [s + l, y1], [s, y1]], [na, nc, nc, na]);
    s += l;
  }
}

/** Horizontal strip between two parallel paths */
function lip(b: GeoBuilder, inner: readonly P2[], outer: readonly P2[], y: number, up: boolean): void {
  for (let i = 0; i < inner.length - 1; i++) {
    const [a, c, d, e] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
    if (up) b.quad([e[0], y, e[1]], [d[0], y, d[1]], [c[0], y, c[1]], [a[0], y, a[1]]);
    else b.quad([a[0], y, a[1]], [c[0], y, c[1]], [d[0], y, d[1]], [e[0], y, e[1]]);
  }
}

function buildRotunda(b: GeoBuilder, ctx: CampusContext): void {
  const R = ROTUNDA_SPEC;
  const [cx, , cz] = R.position;
  const SEG = 14;
  const outer = rotundaPath(R.radius, SEG);
  const glass = rotundaPath(R.radius - 0.2, SEG);
  const BAND = 0.95;

  // Ground floor: the lobby seen through frameless glass all round (interior mapping, `SURF.LOBBY`)
  b.mat(SURF.LOBBY, '#ffffff', 2);
  shell(b, rotundaPath(R.radius - 0.55, SEG), 0.2, FLOOR_H);
  // ...and the entrance: a flat glass front between the columns, its sides running back into the drum, the closed double doors drawn on it
  const E = ROTUNDA_LOBBY.entrance;
  const top = R.canopyY;
  const back = cz + Math.sqrt((R.radius - 0.55) ** 2 - E.half ** 2) - 0.15;
  b.mat(SURF.LOBBY, '#ffffff', 1).quad([-E.half, 0.2, E.z], [E.half, 0.2, E.z], [E.half, top, E.z], [-E.half, top, E.z], [[-E.half, 0.2], [E.half, 0.2], [E.half, top], [-E.half, top]]);
  b.mat(SURF.LOBBY, '#ffffff', 2);
  b.quad([E.half, 0.2, E.z], [E.half, 0.2, back], [E.half, top, back], [E.half, top, E.z]);
  b.quad([-E.half, 0.2, back], [-E.half, 0.2, E.z], [-E.half, top, E.z], [-E.half, top, back]);
  ctx.colliders.box('building', 0, (E.z + back) / 2, E.half * 2, E.z - back, 0, top);
  // tall silver pull handles either side of the doors' seam, on stand-offs
  b.mat(SURF.GLOSS, STEEL);
  for (const x of [-0.11, 0.11]) {
    b.bar([x, 0.82, E.z + 0.065], [x, 1.78, E.z + 0.065], 0.03, 6);
    for (const y of [0.92, 1.68]) b.bar([x, y, E.z], [x, y, E.z + 0.07], 0.022, 4);
  }
  // Storeys 1-5 above the canopy
  for (let f = 1; f < 6; f++) {
    const y = f * FLOOR_H;
    b.mat(SURF.CURTAIN, '#ffffff', f);
    shell(b, glass, y + BAND, y + FLOOR_H);
    b.mat(SURF.PAINT, CRIMSON);
    shell(b, outer, y, y + BAND);
    lip(b, glass, outer, y + BAND, true);
    if (f > 1) lip(b, glass, outer, y, false);
  }
  const roofY = R.mainTopY;
  b.mat(SURF.PAINT, CRIMSON);
  shell(b, outer, roofY, roofY + 0.55);
  b.mat(SURF.CONCRETE, '#b9a9a0').poly(outer, roofY + 0.5);

  // Two full-height crimson piers frame the middle bay
  const pierAngle = 0.56;
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 - s * pierAngle;
    b.push(cx + Math.cos(a) * (R.radius + 0.02), 0, cz + Math.sin(a) * (R.radius + 0.02), Math.PI / 2 - a);
    b.mat(SURF.PAINT, CRIMSON).box(0, FLOOR_H, 0, 0.62, R.lanternTopY - FLOOR_H, 0.5);
    b.pop();
  }
  // Third-floor balcony rail in the middle bay
  const rail: P2[] = Array.from({ length: 5 }, (_, i) => {
    const a = Math.PI / 2 + pierAngle * 0.86 - (pierAngle * 1.72 * i) / 4;
    return [cx + Math.cos(a) * (R.radius + 0.32), cz + Math.sin(a) * (R.radius + 0.32)];
  });
  ctx.rails.mat(0, STEEL);
  ctx.railing(rail, 3 * FLOOR_H + BAND, 0.7);

  // Lantern, flat roof disc and the open steel halo
  b.mat(SURF.CURTAIN, '#ffffff', 77).cyl(cx, roofY + 0.5, cz, R.radius - 0.5, R.radius - 0.5, R.lanternTopY - roofY - 0.5, 18, { top: false, vBase: 1.0 });
  b.mat(SURF.PAINT, CRIMSON);
  b.lathe(cx, cz, [[R.radius - 0.6, R.lanternTopY - 0.02], [R.radius + 0.35, R.lanternTopY], [R.radius + 0.62, R.lanternTopY + 0.2], [R.radius + 0.42, R.lanternTopY + 0.46], [R.radius - 0.5, R.lanternTopY + 0.5]], 24);
  b.mat(SURF.CONCRETE, '#b5a198').ring(cx, cz, 0, R.radius - 0.5, R.lanternTopY + 0.5, 18);
  const hy = R.lanternTopY + 0.28;
  b.mat(SURF.GLOSS, STEEL);
  for (const [r, w] of [[R.haloRadius, 0.14], [R.haloRadius - 0.55, 0.08]] as const) {
    b.cyl(cx, hy, cz, r, r, w, 28, { top: false });
    b.cyl(cx, hy, cz, r - w, r - w, w, 28, { top: false, inside: true });
    b.ring(cx, cz, r - w, r, hy + w, 28);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    b.bar([cx + Math.cos(a) * (R.radius + 0.4), hy - 0.02, cz + Math.sin(a) * (R.radius + 0.4)], [cx + Math.cos(a) * R.haloRadius, hy + 0.06, cz + Math.sin(a) * R.haloRadius], 0.09, 3);
  }

  // Sweeping entrance canopy with a rounded crimson edge
  const a0 = 0.16;
  const CSEG = 28;
  const angle = (i: number) => Math.PI - a0 - ((Math.PI - 2 * a0) * i) / CSEG;
  const arc = (r: number): P2[] => Array.from({ length: CSEG + 1 }, (_, i): P2 => [cx + Math.cos(angle(i)) * r * 1.06, cz + Math.sin(angle(i)) * r]);
  const cy = R.canopyY;
  const prof: Array<[number, number]> = [[-0.1, 0], [0.16, 0.1], [0.22, 0.26], [0.1, 0.42], [-0.12, 0.48]];
  // the rounded edge in gloss, smooth as the clip's: normals round the arc and down the profile (flat facets caught the noon sky in stripes)
  const profN = prof.map((_, j) => {
    const [p0, p1] = [prof[Math.max(0, j - 1)], prof[Math.min(prof.length - 1, j + 1)]];
    const [dr, dy] = [p1[0] - p0[0], p1[1] - p0[1]];
    const l = Math.hypot(dr, dy);
    return [dy / l, -dr / l] as const;
  });
  const edgeN = (i: number, j: number): P3 => {
    const a = angle(i);
    const [rx, rz] = [Math.cos(a) / 1.06, Math.sin(a)];
    const rl = Math.hypot(rx, rz);
    return [(rx / rl) * profN[j][0], profN[j][1], (rz / rl) * profN[j][0]];
  };
  b.mat(SURF.GLOSS, CANOPY_EDGE);
  for (let k = 0; k < prof.length - 1; k++) {
    const lo = arc(R.canopyRadius + prof[k][0]);
    const hi = arc(R.canopyRadius + prof[k + 1][0]);
    for (let i = 0; i < CSEG; i++)
      b.quad([lo[i][0], cy + prof[k][1], lo[i][1]], [lo[i + 1][0], cy + prof[k][1], lo[i + 1][1]], [hi[i + 1][0], cy + prof[k + 1][1], hi[i + 1][1]], [hi[i][0], cy + prof[k + 1][1], hi[i][1]],
        undefined, [edgeN(i, k), edgeN(i + 1, k), edgeN(i + 1, k + 1), edgeN(i, k + 1)]);
  }
  const rim = arc(R.canopyRadius - 0.12);
  const root = arc(R.radius - 0.1);
  b.mat(SURF.RIBBED, '#b0285f');
  for (let i = 0; i < CSEG; i++)
    b.quad([rim[i][0], cy + 0.48, rim[i][1]], [rim[i + 1][0], cy + 0.48, rim[i + 1][1]], [root[i + 1][0], cy + 0.86, root[i + 1][1]], [root[i][0], cy + 0.86, root[i][1]], [[i * 0.9, 0], [i * 0.9 + 0.9, 0], [i * 0.9 + 0.9, 2], [i * 0.9, 2]]);
  b.mat(SURF.PAINT, CANOPY_UNDER);
  lip(b, root, arc(R.canopyRadius - 0.1), cy, false);

  // Two round glossy columns, tucked in to the clip's spacing, and dark granite steps
  b.mat(SURF.GLOSS, CRIMSON);
  for (const x of [-R.columnX, R.columnX]) {
    b.cyl(cx + x, 0, R.columnZ, 0.4, 0.4, cy, 10, { top: false });
    ctx.colliders.cyl('prop', cx + x, R.columnZ, 0.42, 0, cy + 0.4, 8);
  }
  // Low granite planters at the ends of the steps, each with a leafy clump
  for (const s of [-1, 1]) {
    const px = cx + s * 3.75;
    const pz = -12.9;
    b.mat(SURF.STONE, '#3d4045').box(px, 0, pz, 1.25, 0.45, 0.8);
    b.mat(SURF.LEAF, '#3f7d35').lathe(px - s * 0.12, pz, [[0.52, 0.42], [0.6, 0.6], [0.48, 0.86], [0.22, 1.02], [0, 1.06]], 7, 1, 0.75);
    b.mat(SURF.LEAF, '#548f3e').lathe(px + s * 0.32, pz + 0.05, [[0.3, 0.42], [0.34, 0.62], [0.22, 0.8], [0, 0.86]], 6, 1, 0.8);
    ctx.colliders.box('prop', px, pz, 1.3, 0.85, 0, 0.9);
  }
  b.mat(SURF.CONCRETE, '#4b4d52');
  for (const [r, h] of [[6.1, 0.1], [5.5, 0.2]] as const) b.cyl(cx, 0, cz, r, r, h, 20, { a0: 0.1, a1: Math.PI - 0.1 });

  ctx.colliders.prism('building', rotundaPath(R.radius, 10), 0, R.height);
  ctx.shade.skirt(rotundaPath(R.canopyRadius * 0.96, 10), 1.1, 0.5, 0.105, false);
}

/** Photovoltaic rows run north-south across both wings, exactly as in the top-down drone footage */
export function solarRows(): Array<{ x: number; z0: number; z1: number }> {
  const rows: Array<{ x: number; z0: number; z1: number }> = [];
  const [cx, , cz] = ROTUNDA_SPEC.position;
  const free = (x: number, z: number) => {
    for (const [dx, dz] of [[-1.7, -1.2], [1.7, -1.2], [1.7, 1.2], [-1.7, 1.2]]) if (!pointInPolygon(x + dx, z + dz, MAIN_BLOCK_OUTLINE)) return false;
    if (Math.hypot(x - cx, z - cz) < 9 || (Math.abs(x - cx) < 6.6 && z > ROTUNDA_SPEC.backZ - 3 && z < cz)) return false;
    if (Math.abs(x - 15.9) < 1.5 && z > -36) return false; // white service duct across the right wing
    if (ROOF_ROOMS.some(([rx, rz, w, d]) => Math.hypot(x - rx, z - rz) < Math.hypot(w, d) / 2 + 1.1)) return false;
    return !STAIR_TOWERS.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + 1.2);
  };
  for (let x = -33; x < 48; x += 2.45) {
    let start: number | null = null;
    for (let z = -51; z <= 8; z += 0.5) {
      const ok = z < 7.9 && free(x, z);
      if (ok && start === null) start = z;
      if (!ok && start !== null) {
        if (z - 0.5 - start > 3.2) rows.push({ x, z0: start, z1: z - 0.5 });
        start = null;
      }
    }
  }
  return rows;
}

function buildRoof(b: GeoBuilder, ctx: CampusContext): void {
  const y = WING_ROOF_Y;
  b.mat(SURF.ROOF, '#b87766').poly(MAIN_BLOCK_OUTLINE, y);
  // Parapet with a pale coping; open behind the rotunda
  const loop = [...MAIN_BLOCK_OUTLINE.slice(0, -2)];
  b.mat(SURF.PLASTER, WHITE).wallAlong([...loop].reverse(), 0.34, y, PARAPET_H);

  for (const { x, z0, z1 } of solarRows()) {
    const w = 0.92;
    b.mat(SURF.SOLAR, '#ffffff', x);
    b.quad([x - w, y + 0.35, z1], [x + w, y + 1.0, z1], [x + w, y + 1.0, z0], [x - w, y + 0.35, z0], [[0, 0], [0, 1], [z1 - z0, 1], [z1 - z0, 0]]);
    b.mat(SURF.PAINT, '#5c6166');
    b.quad([x + w, y + 0.2, z1], [x + w, y + 0.2, z0], [x + w, y + 1.0, z0], [x + w, y + 1.0, z1]);
    for (const z of [z0, z1]) b.quad([x - w, y, z], [x + w, y, z], [x + w, y + 1.0, z], [x - w, y + 0.35, z]);
  }

  ROOF_ROOMS.forEach(([x, z, w, d, h, rot, tiled]) => {
    b.push(x, y, z, rot);
    b.mat(SURF.PLASTER, WHITE).box(0, 0, 0, w, h, d, { top: !tiled });
    b.mat(SURF.PLASTER, PIER).box(0, h, 0, w + 0.5, 0.18, d + 0.5, { top: !tiled, bottom: true });
    if (tiled) b.mat(SURF.ROOF, '#b87766').hipRoof(0, h + 0.18, 0, w + 0.4, d + 0.4, 0.55);
    else b.mat(SURF.PAINT, DARK).quad([-0.5, 0, d / 2 + 0.02], [0.5, 0, d / 2 + 0.02], [0.5, 1.9, d / 2 + 0.02], [-0.5, 1.9, d / 2 + 0.02]);
    b.pop();
  });
  // White service duct, water tanks
  b.mat(SURF.PLASTER, WHITE).box(15.9, y, -26.0, 0.9, 0.9, 17.0);
  b.mat(SURF.PAINT, '#24282c');
  for (const [x, z] of [[20.6, -33.6], [22.4, -34.2], [-13.6, -35.6], [46.4, -26.6]]) b.cyl(x, y, z, 0.62, 0.6, 1.3, 8);

  for (const t of STAIR_TOWERS) {
    b.mat(SURF.PLASTER, WHITE).cyl(t.x, 0, t.z, t.r, t.r, t.h, 14);
    b.mat(SURF.PLASTER, PIER).cyl(t.x, t.h, t.z, t.r + 0.25, t.r + 0.25, 0.25, 14, { bottom: true });
    // Open landings: dark bands facing away from the block
    const out = Math.atan2(t.z - -20, t.x - 4);
    b.mat(SURF.PAINT, '#33383b');
    for (let f = 0; f <= WING_FLOORS; f++) b.cyl(t.x, f * FLOOR_H + 1.1, t.z, t.r + 0.03, t.r + 0.03, 1.1, 5, { top: false, a0: out - 0.75, a1: out + 0.75 });
    ctx.colliders.cyl('building', t.x, t.z, t.r, 0, t.h, 10);
    ctx.shade.blob(t.x, t.z, t.r + 1.5, 0.5, 0.07, 10);
  }
}

function buildLeftFront(b: GeoBuilder, ctx: CampusContext): void {
  const bays = [...LEFT_FRONT_BAYS].reverse(); // traversed from the nose to the rotunda, so the wall faces the courtyard
  onWall(b, LEFT_NOSE, LEFT_FRONT.start, (len) => {
    const placed = bayRow(b, bays);
    // Crimson plinth wrapping the outer bays
    const plinthEnd = placed[2].x1 + 0.2;
    b.mat(SURF.PLASTER, CRIMSON).box(plinthEnd / 2 - 0.4, 0, 0.35, plinthEnd + 0.8, 2.5, 1.5, { back: false });
    b.mat(SURF.PAINT, DARK);
    for (const [x, w] of [[1.0, 1.5], [3.6, 2.6]]) b.quad([x - w / 2 + 0.5, 0.5, 1.12], [x + w / 2 + 0.5, 0.5, 1.12], [x + w / 2 + 0.5, 1.9, 1.12], [x - w / 2 + 0.5, 1.9, 1.12]);
    // Rooftop pergola over the outer two thirds
    const y = WING_ROOF_Y + PARAPET_H;
    b.mat(SURF.PLASTER, WHITE);
    const pEnd = placed[7].x1;
    for (let x = 0.6; x <= pEnd; x += (pEnd - 0.6) / 5) {
      b.box(x, y, 0.1, 0.34, 1.35, 0.34, { top: false });
      b.box(x, y - PARAPET_H, -2.9, 0.34, 1.35 + PARAPET_H, 0.34, { top: false });
    }
    b.box(pEnd / 2 + 0.2, y + 1.35, 0.1, pEnd + 0.4, 0.34, 0.4, { bottom: true });
    b.box(pEnd / 2 + 0.2, y + 1.35, -2.9, pEnd + 0.4, 0.34, 0.4, { bottom: true });
    for (let x = 0.4; x <= pEnd + 0.1; x += 1.25) b.box(x, y + 1.6, -1.4, 0.16, 0.22, 4.4, { bottom: true });
    void len;
  });
  // Plinth collider (it stands proud of the wall)
  const d = LEFT_FRONT.dir;
  const n: P2 = [0.744, 0.668];
  const q = (s: number, o: number): P2 => [LEFT_NOSE[0] - d[0] * s + n[0] * o, LEFT_NOSE[1] - d[1] * s + n[1] * o];
  ctx.colliders.prism('building', [q(-0.8, 1.1), q(9.2, 1.1), q(9.2, -0.5), q(-0.8, -0.5)], 0, 2.6);
}

function buildRightFront(b: GeoBuilder, ctx: CampusContext): void {
  const { white, bays, end } = RIGHT_FRONT_SEGMENTS;
  onWall(b, white.a, white.b, (len) => {
    pier(b, 0, 2.0);
    const w = (len - 2.0 - 0.5) / 2;
    windowBay(b, 2.0, 2.0 + w, WING_FLOORS, 101);
    pier(b, 2.0 + w, 2.5 + w, WHITE, 0.06);
    windowBay(b, 2.5 + w, len, WING_FLOORS, 107);
  });
  bays.forEach((s, i) => {
    onWall(b, s.a, s.b, (len) => {
      windowBay(b, 0.5, len, WING_FLOORS, 200 + i * 11);
      pilaster(b, -0.5, 0.5);
    });
  });
  onWall(b, end.a, end.b, (len) => {
    pilaster(b, -0.5, 0.5);
    pier(b, 0.5, len, WHITE, 0.0);
  });

  // Open crimson stair against pilaster 3, with the white hoop on the roof above it
  const s = bays[RIGHT_FRONT.stairBay];
  onWall(b, s.a, s.b, () => {
    const cx = 1.85;
    const W = 2.5;
    // The tower hangs clear of the ground and widens as it rises, so its front leans out over the terrace
    const depth = (y: number) => 1.15 + (y / WING_ROOF_Y) * 1.15;
    b.mat(SURF.PAINT, CRIMSON);
    for (const x of [cx - W / 2 + 0.19, cx + W / 2 - 0.19]) b.bar([x, 2.4, depth(2.4) - 0.12], [x, WING_ROOF_Y + 0.5, depth(WING_ROOF_Y + 0.5) - 0.12], 0.38, 4);
    for (let f = 1; f <= WING_FLOORS; f++) {
      const y = f * FLOOR_H - 0.35;
      const h = f === WING_FLOORS ? 0.9 : 1.2;
      const d = depth(y + h / 2) + 0.12;
      b.box(cx, y, d / 2, W, h, d, { bottom: true, back: false });
    }
    // People walk in underneath: a lit wall with a grey steel door, or close up it would fill the screen with black
    b.mat(SURF.PLASTER, WHITE).quad([cx - W / 2, 0, 0.05], [cx + W / 2, 0, 0.05], [cx + W / 2, 2.5, 0.05], [cx - W / 2, 2.5, 0.05]);
    b.mat(SURF.PAINT, '#7d8b94').quad([cx - 0.5, 0, 0.08], [cx + 0.5, 0, 0.08], [cx + 0.5, 1.95, 0.08], [cx - 0.5, 1.95, 0.08]);
    b.mat(SURF.PAINT, '#4a0d18').quad([cx - W / 2, 2.5, 0.05], [cx + W / 2, 2.5, 0.05], [cx + W / 2, WING_ROOF_Y, 0.05], [cx - W / 2, WING_ROOF_Y, 0.05]);
    b.mat(SURF.GLOSS, WHITE);
    const y0 = WING_ROOF_Y + PARAPET_H + 0.9;
    const hoop: P3[] = [[cx - 0.75, y0 - 1.4, 0.1]];
    for (let i = 0; i <= 8; i++) hoop.push([cx - Math.cos((i / 8) * Math.PI) * 0.75, y0 + Math.sin((i / 8) * Math.PI) * 0.8, 0.1]);
    hoop.push([cx + 0.75, y0 - 1.4, 0.1]);
    for (let i = 0; i < hoop.length - 1; i++) b.bar(hoop[i], hoop[i + 1], 0.34, 4);
  });
  const dx = (s.b[0] - s.a[0]) / RIGHT_FRONT.bayWidth;
  const dz = (s.b[1] - s.a[1]) / RIGHT_FRONT.bayWidth;
  ctx.colliders.box('building', s.a[0] + dx * 1.85 - dz * 1.05, s.a[1] + dz * 1.85 + dx * 1.05, 2.5, 2.1, 2.35, WING_ROOF_Y, Math.atan2(-dz, dx));

  // Roof-edge pergola: a slim beam on posts following the sweep
  const y = WING_ROOF_Y + PARAPET_H;
  b.mat(SURF.PLASTER, WHITE);
  bays.forEach((seg) => onWall(b, seg.a, seg.b, (len) => {
    b.box(0, y, 0, 0.3, 1.45, 0.3, { top: false });
    b.box(len / 2, y + 1.45, 0, len + 0.1, 0.36, 0.36, { bottom: true });
  }));
  onWall(b, end.a, end.b, () => b.box(0, y, 0, 0.3, 1.45, 0.3, { top: false }));
}

export function buildMainBlock(ctx: CampusContext): void {
  const b = ctx.chunks.mainBlock;
  buildLeftFront(b, ctx);
  buildRightFront(b, ctx);

  // Every other edge of the outline is a plain wall. Reversed order keeps the outside on the right of travel
  const pts = [...MAIN_BLOCK_OUTLINE].reverse();
  const isFront = (a: P2, e: P2) =>
    (a === LEFT_NOSE && e === LEFT_FRONT.start) ||
    [RIGHT_FRONT_SEGMENTS.white, RIGHT_FRONT_SEGMENTS.end, ...RIGHT_FRONT_SEGMENTS.bays].some((s) => s.b === e && s.a === a);
  pts.forEach((a, i) => {
    const e = pts[(i + 1) % pts.length];
    if (!isFront(a, e)) plainWall(b, a, e, 300 + i * 17);
  });

  buildRoof(b, ctx);
  buildRotunda(b, ctx);
  ctx.colliders.prism('building', MAIN_BLOCK_OUTLINE, 0, WING_ROOF_Y + PARAPET_H);
  ctx.shade.skirt(MAIN_BLOCK_OUTLINE, 2.4, 0.62, 0.085);
}
