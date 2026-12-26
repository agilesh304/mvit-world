import { SURF, type ColliderTag, type GeoBuilder, type P2 } from '../geo';
import { AVENUE_WALLS, COLLEGE, PLAZA, PLAZA_TREES, SECTION, atCollege, atPlaza, avenueSide } from '../south/avenue';
import type { CampusContext } from './context';
import { arcRoof, arcSheet, arch, bush, convex, disc, fronds, lantern, pane, windowIn } from './southKit';
import { circle } from './terrain';

/**
 * From the user's pictures: the drone over the front and over the plaza (2024), the same at night, and from the ground at the fountain (2014). Taupe panels
 * with pale blue ones between the windows, a tall blue window in a pale round-headed reveal, golden tiles on the two wings, a white portico
 */
const TAUPE = '#c3b5b1';
const ROSE = '#a98a82';
const SPANDREL = '#aebfc8';
const REVEAL = '#bcd3e0';
const BLUE = '#2978b0';
const TILES = '#e0ba74';
const WHITE = '#f3f0e8';
const CORNICE = '#e2d9c8';
const DARK = '#2a2624';
/** the granite of the hospital's steps: a stone of the texture array, not plain gloss */
const GRANITE = 1;

type Solid = (tag: ColliderTag, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => void;
/** Colliders want their corners one way round */

/**
 * The front of SMVMCH, the medical college, over its plaza. You come in from the avenue, go round the pond, up the granite steps to the terrace and in under
 * the portico; the doors are shut. Its name over them and Nandhni Canteen's board are in the signs' mesh (southSigns.ts). In the front's own frame: +x
 * south along it, +z out to the avenue
 */
export function collegeFront(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const solid: Solid = (tag, x0, x1, z0, z1, y0, y1) => {
    const [x, z] = atCollege((x0 + x1) / 2, (z0 + z1) / 2);
    ctx.colliders.box(tag, x, z, x1 - x0, z1 - z0, y0, y1, COLLEGE.rot);
  };
  b.push(COLLEGE.x, 0, COLLEGE.z, COLLEGE.rot);
  middle(b);
  wings(b, solid);
  terrace(b, solid);
  portico(b, solid);
  b.pop();
  plaza(ctx);
}

/** The middle: panels up to a stepped parapet with a round head, the blue window, and behind it the hall's white gable under its barrel roof */
function middle(b: GeoBuilder): void {
  const { recess: R, floor: F } = COLLEGE;
  const [SIDE, MID, r] = [12.4, 13.5, 3.05];
  const round = (x: number, w: number, y: number, k = 1) => y + k * Math.sqrt(Math.max(0, w * w - x * x));
  b.mat(SURF.PANEL, TAUPE, 1.15);
  pane(b, 0, F, R * 2, SIDE - F, 0.12);
  b.box(0, SIDE, -0.15, 12.3, MID - SIDE, 0.54);
  arcSheet(b, -r, r, () => MID, (x) => round(x, r, MID, 0.66), 0.12, 12);
  arcRoof(b, arch(0, MID, r, 12, 0.66), -0.42, 0.12);
  b.mat(SURF.PAINT, '#94857f');
  for (const y of [6.1, 7.72, 8.72, 10.33, 11.34, 12.4]) pane(b, 0, y, R * 2, 0.035, 0.127);
  b.mat(SURF.PLASTER, '#b9b6b2').box(0, 15.2, 0.02, 0.5, 0.55, 0.34);
  b.mat(SURF.PLASTER, REVEAL);
  arcSheet(b, -1.8, 1.8, () => 5.2, (x) => round(x, 1.8, 12.1), 0.15, 12);
  b.mat(SURF.CURTAIN, '#2476b0', 51);
  arcSheet(b, -1.2, 1.2, () => 5.2, (x) => round(x, 1.2, 12.2), 0.19, 10);
  // three windows up on each side of it and two further out, pale blue panels between them; white casings on the portico's roof
  for (const s of [-1, 1]) {
    for (const [x, top] of [[3.95, 3], [6.6, 2]] as const) {
      for (let k = 0; k < top; k++) windowIn(b, s * x, 5.15 + k * 2.6, 1.5, 0.96, 0.17, 700 + k * 3.1 + s * x);
      b.mat(SURF.PANEL, SPANDREL, 0.75);
      for (let k = 0; k < 2; k++) pane(b, s * x, 6.11 + k * 2.6, 1.5, 1.64, 0.15);
    }
    b.mat(SURF.PLASTER, WHITE);
    for (const x of [2.72, 5.27]) b.box(s * x, 5.05, 0.24, 0.9, 1.5, 0.24, { back: false });
  }
  b.mat(SURF.PLASTER, '#eeebe4');
  arcSheet(b, -5.3, 5.3, () => 11.6, (x) => round(x, 5.9, 14, 0.4), -0.9, 14);
  b.box(0, 11, -5, 10.6, 3.5, 8.2, { top: false, front: false });
  b.mat(SURF.RIBBED, '#9b9a82');
  arcRoof(b, arch(0, 14.1, 5.9, 14, 0.4), -9.6, -0.5);
  b.mat(SURF.RIBBED, '#6f6e60');
  arcRoof(b, arch(0, 14.02, 5.9, 14, 0.4), -1.2, -0.5, true);
}

/** The two wings, a little forward, under golden tiles that rise outwards; past a step back each ends in a strip of blue glass under a roof that falls again */
function wings(b: GeoBuilder, solid: Solid): void {
  const { half: L, recess: R, floor: F } = COLLEGE;
  const [w, out, set] = [6.2, 1.7, 0.45];
  const rise = (x: number) => 12 + 2.1 * Math.sin((Math.min(1, Math.max(0, (Math.abs(x) - 7.2) / 7.3)) * Math.PI) / 2);
  const fall = (x: number) => 13.5 - 1.3 * ((Math.abs(x) - 13.9) / 3.8) ** 2;
  /** golden tiles over a white edge, a white underside: over x0..x1, out to z */
  const roof = (x0: number, x1: number, top: (x: number) => number, z: number, n: number) => {
    const line = Array.from({ length: n + 1 }, (_, i): P2 => { const x = x0 + ((x1 - x0) * i) / n; return [x, top(x) + 0.12]; });
    b.mat(SURF.ROOF, TILES);
    arcRoof(b, line, -4.8, z);
    b.mat(SURF.PLASTER, '#efece5');
    arcSheet(b, x0, x1, (x) => top(x) - 0.24, (x) => top(x) + 0.12, z, n);
    arcRoof(b, line.map(([x, y]) => [x, y - 0.36] as const), -0.2, z, true);
    for (const [x, right] of [[x0, false], [x1, true]] as const) b.box(x, top(x) - 0.24, (z - 4.8) / 2, 0.04, 0.36, z + 4.8, { top: false, front: false, back: false, left: !right, right });
  };
  for (const s of [-1, 1]) {
    const m = s * (R + w / 2);
    b.mat(SURF.PANEL, TAUPE, 1.05);
    arcSheet(b, m - w / 2, m + w / 2, () => F, (x) => rise(x) - 0.2, out, 6);
    b.mat(SURF.PAINT, '#94857f');
    for (const y of [3.7, 6.35, 8.7]) pane(b, m, y, w, 0.035, out + 0.007);
    b.mat(SURF.PANEL, ROSE, 1.05).box(m, 0, out / 2, w, 12, out - 0.02, { front: false, back: false, top: false });
    b.box(m + (s * w) / 2 - s * 0.05, 12, out / 2, 0.08, 1.8, out - 0.04, { front: false, back: false, top: false });
    // blue glass under the eave, coming down in the middle; a porthole on each side of it
    b.mat(SURF.CURTAIN, BLUE, 53 + s);
    arcSheet(b, m - w / 2 + 0.4, m + w / 2 - 0.4, () => 10.7, (x) => rise(x) - 0.5, out + 0.04, 6);
    pane(b, m, 8.75, 1.6, 1.95, out + 0.04);
    for (const k of [-2.1, 2.1]) {
      b.mat(SURF.GLOSS, '#1f3a5c');
      disc(b, m + k, 9.75, 0, 0.42, out + 0.05, 10);
      b.mat(SURF.PLASTER, '#cfc6c2');
      disc(b, m + k, 9.75, 0.42, 0.5, out + 0.05, 10);
    }
    for (const y of [7.15, 4.55]) for (const k of [-2.1, 0, 2.1]) windowIn(b, m + k, y, 1.25, 0.95, out + 0.04, 720 + y + m + k);
    b.mat(SURF.PLASTER, '#e2dbd4');
    for (const y of [8.25, 5.65]) b.box(m, y, out + 0.2, 1.95, 0.45, 0.4, { back: false, bottom: true });
    if (s > 0) for (const k of [-2.1, 0, 2.1]) { b.mat(SURF.GLOSS, DARK); pane(b, m + k, F, 1.25, 2.2, out + 0.04); }
    solid('building', m - w / 2, m + w / 2, 0, out, 0, 12);

    const [e0, e1] = [R + w, L];
    const [x0, x1] = [Math.min(s * e0, s * e1), Math.max(s * e0, s * e1)];
    b.mat(SURF.PANEL, ROSE, 1.05);
    arcSheet(b, x0, x1, () => F, (x) => fall(x) - 0.2, set, 4);
    b.box(s * L, 0, set / 2, 0.04, 12.3, set, { front: false, back: false, top: false, left: s < 0, right: s > 0 });
    b.mat(SURF.CURTAIN, '#3c96d2', 57 + s);
    arcSheet(b, s * (e0 + 1.75) - 1.1, s * (e0 + 1.75) + 1.1, () => 2.2, (x) => fall(x) - 0.55, set + 0.05, 4);
    solid('building', x0, x1, 0, set, 0, 12);
    roof(Math.min(s * (e0 - 0.1), s * (L + 0.7)), Math.max(s * (e0 - 0.1), s * (L + 0.7)), fall, set + 0.75, 5);
    roof(Math.min(s * (R - 0.55), s * (e0 + 0.35)), Math.max(s * (R - 0.55), s * (e0 + 0.35)), rise, out + 0.9, 7);
  }

  // ---- Nandhni Canteen in the foot of the north wing (the user's map has it here): a dark open front, a counter, shelves, an awning. Its board: southSigns.ts
  const c = -(R + w / 2);
  b.mat(SURF.GLOSS, '#2b2622');
  pane(b, c, F, 5.2, 2.35, out + 0.03);
  b.mat(SURF.PAINT, '#ffe9b8');
  pane(b, c, F + 2.12, 4.6, 0.1, out + 0.05);
  (['#c0392b', '#e0b030', '#2f7fb5', '#5a9a4a', '#d9772b', '#b7c4cc'] as const).forEach((colour, i) => { b.mat(SURF.PAINT, colour); pane(b, c - 2 + i * 0.8, F + 1.3 + (i % 2) * 0.36, 0.62, 0.3, out + 0.05); });
  b.mat(SURF.PLASTER, '#e9e2d2').box(c, F, out + 0.34, 4.8, 0.92, 0.42, { back: false });
  b.mat(SURF.GLOSS, '#8f9599').box(c, F + 0.92, out + 0.36, 5, 0.06, 0.56, { back: false, bottom: true });
  for (let i = 0; i < 8; i++) {
    const [x0, x1, y0, y1, z1] = [c - 2.8 + i * 0.7, c - 2.1 + i * 0.7, F + 2.15, F + 2.62, out + 1.35];
    b.mat(SURF.PAINT, i % 2 ? '#f1ecdd' : '#2f8a4e').quad([x0, y0, z1], [x1, y0, z1], [x1, y1, out], [x0, y1, out]);
    b.quad([x1, y0 - 0.03, z1], [x0, y0 - 0.03, z1], [x0, y1 - 0.03, out], [x1, y1 - 0.03, out]);
  }
  solid('prop', c - 2.5, c + 2.5, out, out + 0.62, 0, F + 1.1);
}

/** The terrace along the front, a drive of yellow pavers on black granite, with a flight of steps on each side of the portico and hedges past them */
function terrace(b: GeoBuilder, solid: Solid): void {
  const { half: L, porch: P, floor: F, rise, run, steps: [s0, s1] } = COLLEGE;
  const north = -15.8; // the north end stops at the wall along the park road
  b.mat(SURF.PAVER, '#d2bf8c').poly([[north, 0], [L, 0], [L, P], [north, P]], F);
  b.mat(SURF.GLOSS, '#1f2225', GRANITE).quad([-s0, 0, P], [s0, 0, P], [s0, F, P], [-s0, F, P]);
  b.box((north + L) / 2, 0, P / 2, L - north, F, P, { front: false, back: false, top: false });
  b.mat(SURF.GLOSS, '#34383c', GRANITE).box(0, F, P - 0.13, s0 * 2, 0.05, 0.3, { back: false });
  solid('low', north, L, 0, P, 0, F);
  const treads = Math.round(F / rise) - 1;
  for (const s of [-1, 1]) {
    const m = (s * (s0 + s1)) / 2;
    const [a, e] = [m - (s1 - s0) / 2, m + (s1 - s0) / 2];
    for (let j = 0; j <= treads; j++) {
      // j treads up: its riser stands at z, the tread runs back from there
      const z = P + (treads - j) * run;
      b.mat(SURF.GLOSS, '#2b2e32', GRANITE).quad([a, j * rise, z], [e, j * rise, z], [e, (j + 1) * rise, z], [a, (j + 1) * rise, z]);
      if (j === treads) break;
      b.mat(SURF.GLOSS, '#4b4f54', GRANITE).poly([[a, z - run], [e, z - run], [e, z], [a, z]], (j + 1) * rise);
      solid('low', a, e, P - 0.1, z, 0, (j + 1) * rise);
    }
    b.mat(SURF.PLASTER, WHITE);
    for (const x of [a - 0.13, e + 0.13]) b.box(x, 0, P + 0.62, 0.26, 0.72, 1.54);
    for (const x of [a - 0.13, e + 0.13]) solid('low', x - 0.13, x + 0.13, P - 0.15, P + 1.39, 0, 0.72);
    // past the steps: a white edge with a clipped hedge on it
    const [h0, h1] = s > 0 ? [s1 + 0.26, L] : [north, -s1 - 0.26];
    b.mat(SURF.PLASTER, WHITE).box((h0 + h1) / 2, 0, P - 0.1, h1 - h0, F + 0.1, 0.42);
    b.mat(SURF.LEAF, '#6a8f33').box((h0 + h1) / 2, F + 0.1, P - 0.1, h1 - h0 - 0.1, 0.46, 0.36);
    solid('low', h0, h1, P - 0.31, P + 0.11, 0, F + 0.62);
  }
}

/**
 * The white portico: a drive runs through it, striped steps go up from that to the doors. Three bays, over the middle one a fan of dark glass with the
 * college's gold emblem hanging in it, a swept pediment, and its barrel roof back to the building; columns in threes and pairs
 */
function portico(b: GeoBuilder, solid: Solid): void {
  const { porch: P, floor: F } = COLLEGE;
  const [H, HEAD, TOP, r, DOOR] = [7.85, 3.9, 5, 1.8, 1.12];
  // ---- up to the doors: black granite with pale treads, three steps
  b.mat(SURF.GLOSS, '#8b8782', GRANITE).poly([[-6.4, 0], [6.4, 0], [6.4, 2.3], [-6.4, 2.3]], DOOR);
  for (let k = 0; k < 3; k++) {
    const [y, z] = [DOOR - 0.16 * (k + 1), 2.3 + 0.34 * k];
    b.mat(SURF.GLOSS, '#23262a', GRANITE).box(0, y, z - 0.17, 12.8, 0.16, 0.34, { top: false, back: false });
    if (k < 2) b.mat(SURF.GLOSS, '#8b8782', GRANITE).poly([[-6.4, z], [6.4, z], [6.4, z + 0.34], [-6.4, z + 0.34]], y);
    solid('low', -6.4, 6.4, 0, z, 0, y + 0.16);
  }
  // ---- the beams over the side bays, flat dark roofs behind their edge, one white ceiling
  for (const s of [-1, 1]) {
    b.mat(SURF.PLASTER, WHITE).box((s * (r + H)) / 2, HEAD, P / 2, H - r, TOP - HEAD, P, { back: false, top: false });
    b.mat(SURF.PLASTER, CORNICE).box((s * (r + H + 0.2)) / 2, TOP, P / 2, H + 0.2 - r, 0.16, P + 0.36, { back: false, bottom: true });
    b.mat(SURF.CONCRETE, '#6b655d').poly([[s * (r + 0.6), 0.15], [s * (H - 0.35), 0.15], [s * (H - 0.35), P - 0.4], [s * (r + 0.6), P - 0.4]], TOP + 0.18);
  }
  b.mat(SURF.PLASTER, '#eee9de').poly([[-H, 0], [H, 0], [H, P], [-H, P]], HEAD, [], true);
  b.mat(SURF.LAMP, '#f6efdc');
  for (const x of [-5.4, 0, 5.4]) b.box(x, HEAD - 0.04, 3.2, 0.7, 0.04, 0.3, { bottom: true, top: false });
  // ---- the barrel roof, and the swept pediment before it
  b.mat(SURF.PLASTER, '#d9cdba');
  arcRoof(b, arch(0, 4.5, 2.35, 12), 0.1, P - 0.1);
  const swept = (x: number) => 5.6 + 1.5 * Math.cos((Math.min(1, Math.abs(x) / 3.5) * Math.PI) / 2) ** 1.25;
  const mouth = (x: number) => (Math.abs(x) < r ? HEAD + Math.sqrt(r * r - x * x) : TOP);
  b.mat(SURF.PLASTER, WHITE);
  arcSheet(b, -3.5, 3.5, mouth, swept, P + 0.06, 24);
  const top = Array.from({ length: 15 }, (_, i): P2 => { const x = -3.5 + (7 * i) / 14; return [x, swept(x)]; });
  b.mat(SURF.PLASTER, CORNICE);
  arcRoof(b, top, P - 0.5, P + 0.24);
  arcSheet(b, -3.5, 3.5, (x) => swept(x) - 0.15, swept, P + 0.24, 14);
  b.box(0, swept(0) - 0.05, P, 0.5, 0.3, 0.5);
  for (const s of [-1, 1]) b.box(s * 3.45, TOP, P - 0.12, 0.24, 0.72, 0.5, { bottom: true });
  // ---- the fan: dark glass, red and blue panes in two rows, pale bars, the emblem at its foot
  b.mat(SURF.GLOSS, '#231f1e');
  disc(b, 0, HEAD, 0, r, P - 0.1, 14, 0, Math.PI);
  const N = 9;
  for (let i = 0; i < N; i++) for (const [r0, r1, k] of [[0.74, 1.18, 0], [1.26, 1.68, 1]] as const) {
    const [a0, a1] = [(i / N) * Math.PI + 0.05, ((i + 1) / N) * Math.PI - 0.05];
    b.mat(SURF.PAINT, (i + k) % 2 ? '#7a3a34' : '#33496e');
    disc(b, 0, HEAD, r0, r1, P - 0.08, 2, a0, a1);
  }
  b.mat(SURF.PAINT, '#c9c2b4');
  for (let i = 1; i < N; i++) { const a = (i / N) * Math.PI; b.bar([Math.cos(a) * 0.6, HEAD + Math.sin(a) * 0.6, P - 0.04], [Math.cos(a) * r, HEAD + Math.sin(a) * r, P - 0.04], 0.045, 3); }
  b.box(0, HEAD - 0.06, P - 0.04, r * 2, 0.08, 0.1, { bottom: true });
  for (const [r0, r1, z, colour] of [[0.6, 0.7, 0.14, '#5a3b25'], [0.5, 0.6, 0.15, '#d8a23e'], [0.27, 0.5, 0.14, '#8c4a2b'], [0.21, 0.27, 0.15, '#d8a23e'], [0, 0.21, 0.16, '#ea5a24']] as const) {
    b.mat(SURF.PAINT, colour);
    disc(b, 0, HEAD, r0, r1, P + z, 16);
  }
  b.mat(SURF.PAINT, '#5a3b25').box(0, HEAD - 0.5, P + 0.06, 0.9, 1, 0.12, { front: false, back: false });
  solid('building', -H, H, 0, P, HEAD, TOP + 0.2);

  // ---- columns on shared white plinths along the edge, more against the doors' landing
  const column = (x: number, y: number, z: number) => {
    b.mat(SURF.PLASTER, WHITE).box(x, HEAD - 0.26, z, 0.52, 0.26, 0.52, { top: false, bottom: true }).box(x, HEAD - 0.42, z, 0.42, 0.1, 0.42, { bottom: true });
    b.cyl(x, y, z, 0.2, 0.165, HEAD - 0.42 - y, 8, { top: false });
  };
  for (const s of [-1, 1]) {
    for (const xs of [[2.2, 2.85, 3.5], [6.85, 7.5]]) {
      const [x0, x1] = [xs[0] - 0.36, xs[xs.length - 1] + 0.36];
      b.mat(SURF.PLASTER, WHITE).box((s * (x0 + x1)) / 2, F, P - 0.46, x1 - x0, 0.2, 0.78).box((s * (x0 + x1)) / 2, F + 0.2, P - 0.46, x1 - x0 - 0.16, 0.18, 0.62);
      for (const x of xs) column(s * x, F + 0.38, P - 0.46);
      solid('prop', Math.min(s * x0, s * x1), Math.max(s * x0, s * x1), P - 0.85, P - 0.07, 0, HEAD);
    }
    for (const x of [2.3, 5.9]) {
      column(s * x, DOOR, 1.5);
      solid('prop', s * x - 0.22, s * x + 0.22, 1.28, 1.72, 0, HEAD);
    }
  }
  // ---- the doors: dark glass between white panels, dark openings on both sides
  b.mat(SURF.CURTAIN, '#ffffff', 61);
  pane(b, 0, DOOR, 3.4, 2.26, 0.2);
  b.mat(SURF.PLASTER, WHITE);
  for (const s of [-1, 1]) b.box(s * 1.9, DOOR, 0.24, 0.4, HEAD - DOOR, 0.26, { back: false, top: false });
  b.mat(SURF.GLOSS, DARK);
  for (const s of [-1, 1]) for (const x of [3.5, 5.1]) pane(b, s * x, DOOR + 0.05, 0.95, 2.1, 0.16);
  // ---- before it all, on the lawn: the half-round spout of black stone with its ring
  b.mat(SURF.GLOSS, '#23262a', GRANITE);
  disc(b, 0, 0, 0, 0.95, P + 0.34, 12, 0, Math.PI);
  arcRoof(b, arch(0, 0, 0.95, 12), P + 0.02, P + 0.34);
  b.mat(SURF.PLASTER, '#d5d2cb');
  disc(b, 0, 0.42, 0.24, 0.33, P + 0.36, 12);
  solid('low', -0.95, 0.95, P, P + 0.36, 0, 0.95);
}

/** Bright round leaves on dark water inside a pond's edge, white flowers among them: drawn flat, a leaf is six triangles */
function lotus(b: GeoBuilder, edge: readonly P2[], y: number, count: number, seed: number, flowers = true, greens = ['#4b8440', '#3c7435', '#5b9345', '#366a37']): void {
  b.mat(SURF.GLOSS, '#2c4226').poly(edge, y - 0.05);
  const [cx, cz] = [edge.reduce((s, p) => s + p[0], 0) / edge.length, edge.reduce((s, p) => s + p[1], 0) / edge.length];
  const roll = (i: number) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const inside = (x: number, z: number) => { let is = false; for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) { const [[ax, az], [ex, ez]] = [edge[i], edge[j]]; if (az > z !== ez > z && x < ((ex - ax) * (z - az)) / (ez - az) + ax) is = !is; } return is; };
  const reach = Math.max(...edge.map((p) => Math.hypot(p[0] - cx, p[1] - cz)));
  for (let i = 0, placed = 0; placed < count && i < count * 8; i++) {
    const [a, d] = [roll(i) * Math.PI * 2, Math.sqrt(roll(i + 0.37)) * reach];
    const [x, z] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
    // clear of the rim
    if (![0.42, -0.42].every((o) => inside(x + o, z) && inside(x, z + o))) continue;
    placed++;
    const h = y + 0.02 + 0.16 * roll(i + 0.71);
    if (flowers && placed % 9 === 0) { b.mat(SURF.PAINT, placed % 2 ? '#f7f3ea' : '#f2c6d3').cyl(x, h, z, 0.03, 0.13, 0.16, 5); continue; }
    b.mat(SURF.LEAF, greens[placed % greens.length]).ring(x, z, 0, 0.32 + 0.2 * roll(i + 0.13), h, 6);
  }
}

/**
 * The plaza, off the drone's pictures (2024): tan pavers, a floor two steps up round a still pond full of leaves, four lotus ponds with black granite
 * copings about it, black steps down at the four corners between them, crotons and garden lanterns, a palm, a lawn with an agave
 */
function plaza(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursSouth;
  const g = ctx.chunks.ground;
  const { z0, z1, fountain: P, floor: F, core, bays, ponds, beds } = PLAZA;
  const paving = '#d6bd92';
  const front = -COLLEGE.porch;
  const floor: P2[] = [...avenueSide(SECTION.kerb + 0.3, z0, z1, 7), [front, z1], [front, z0]]; // right up to the avenue's kerb
  g.mat(SURF.PAVER, paving).poly(floor, 0.05);
  ctx.pave([...floor.slice(0, -2), [0, z1], [0, z0]]);
  const rim = (path: readonly P2[], y: number, h: number) => {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.28, 0, y, true);
    b.mat(SURF.GLOSS, '#3c4044', GRANITE).wallAlong(path, 0.44, y, h, true);
    ctx.shade.skirt(path, 0.6, 0.4, 0.08);
  };

  // ---- the raised floor: an eight-cornered middle and its two bays
  const outline: P2[] = [[-2.2, -3.55], [-1.05, -4.9], [1.05, -4.9], [2.2, -3.55], [4.85, -1.35], [4.85, 1.35], [2.2, 3.55], [1.05, 4.9], [-1.05, 4.9], [-2.2, 3.55], [-4.85, 1.35], [-4.85, -1.35]].map(([a, v]) => atPlaza(a, v));
  g.mat(SURF.PAVER, paving).poly(outline, F);
  b.mat(SURF.PLASTER, WHITE).walls(outline, 0, F);
  for (const part of [core, ...bays]) ctx.colliders.prism('low', convex(part), 0, F);

  // ---- its four corners: black steps down between two white stubs, a croton on each and a lantern
  const CROTONS = ['#6b2b30', '#8a4a35', '#5d6b2c', '#74323a'];
  let k = 0;
  for (const sa of [-1, 1]) for (const sv of [-1, 1]) {
    const [p, q] = [atPlaza(2.2 * sa, 3.55 * sv), atPlaza(4.85 * sa, 1.35 * sv)];
    const mid: P2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const out = Math.atan2(mid[0] - P.x, mid[1] - P.z);
    // the edge's own normal, on the side away from the pond
    let rot = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    if (Math.cos(rot - out) < 0) rot += Math.PI;
    const at = (x: number, z: number): P2 => [mid[0] + x * Math.cos(rot) + z * Math.sin(rot), mid[1] - x * Math.sin(rot) + z * Math.cos(rot)];
    b.push(mid[0], 0, mid[1], rot);
    b.mat(SURF.GLOSS, '#45494e', GRANITE).box(0, 0, 0.17, 2.2, 0.16, 0.42, { back: false });
    b.mat(SURF.GLOSS, '#33373b', GRANITE).box(0, 0.16, -0.15, 2.2, F - 0.15, 0.3, { back: false });
    for (const s of [-1, 1]) {
      b.mat(SURF.PLASTER, WHITE).box(s * 1.42, 0, 0.05, 0.62, 0.62, 0.72);
      b.mat(SURF.GLOSS, '#3c4044', GRANITE).box(s * 1.42, 0.62, 0.05, 0.7, 0.06, 0.8, { bottom: true });
      bush(b, s * 1.38, 0.66, -0.02, 0.36, 0.62, CROTONS[k++ % 4]);
      lantern(b, s * 1.66, 0.66, 0.34);
    }
    b.pop();
    ctx.colliders.box('low', ...at(0, 0.17), 2.2, 0.42, 0, 0.16, rot);
    for (const s of [-1, 1]) ctx.colliders.box('low', ...at(s * 1.42, 0.05), 0.7, 0.8, 0, 1.35, rot);
  }

  // ---- the round pond in the middle: white outside, a broad black rim with four little lamps, still water under round leaves
  const { x, z, r } = P;
  b.mat(SURF.PLASTER, WHITE).cyl(x, F, z, r, r, 0.42, 20, { top: false });
  b.mat(SURF.GLOSS, '#3c4044', GRANITE).ring(x, z, r - 0.42, r + 0.06, F + 0.48, 20).cyl(x, F + 0.4, z, r + 0.06, r + 0.06, 0.08, 20, { top: false });
  b.mat(SURF.GLOSS, '#2b2f33').cyl(x, F + 0.2, z, r - 0.42, r - 0.42, 0.28, 20, { top: false, inside: true });
  lotus(b, circle(x, z, r - 0.42, 14), F + 0.34, 26, 7, false, ['#6c7a3c', '#5d6d35', '#7a8445', '#546431']);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    lantern(b, x + Math.cos(a) * (r - 0.18), F + 0.48, z + Math.sin(a) * (r - 0.18), 0.12);
  }
  ctx.colliders.cyl('water', x, z, r + 0.06, 0, 1.5, 14);
  ctx.shade.skirt(circle(x, z, r, 16), 0.7, 0.45, F + 0.03);

  // ---- the lotus ponds before the portico and along the avenue
  ponds.forEach(({ edge, parts }, i) => {
    rim(edge, 0.66, 0.08);
    lotus(b, edge, 0.58, 46, i + 1);
    for (const part of parts) ctx.colliders.prism('water', convex(part), 0, 1.5);
    ctx.colliders.path('low', [...edge, edge[0]], 0.4, 0, 1.2);
  });

  // ---- the eight-cornered beds
  for (const [i, o] of beds.entries()) {
    const ring = circle(o.x, o.z, o.r, 8, Math.PI / 8, Math.PI * 2.125);
    if (o.kind === 'lotus') {
      rim(ring, 0.66, 0.08);
      lotus(b, ring, 0.58, 24, i + 11);
    } else if (o.kind === 'agave') {
      b.mat(SURF.PLASTER, WHITE).wallAlong(ring, 0.26, 0, 0.4, true);
      b.mat(SURF.GRASS, '#7f8f42').poly(ring, 0.32);
      fronds(b, o.x, 0.32, o.z, { trunk: 0, reach: 0.95, n: 13, lift: 0.75, drop: 0.35, wide: 0.17, colour: '#86a59a' });
      ctx.shade.skirt(ring, 0.6, 0.4, 0.08);
    } else {
      b.mat(SURF.PLASTER, WHITE).wallAlong(ring, 0.26, 0, 0.5, true);
      b.mat(SURF.EARTH, '#7a5c40').poly(ring, 0.36);
      b.mat(SURF.LEAF, '#5c8236').lathe(o.x, o.z, [[o.r - 0.22, 0.36], [o.r - 0.3, 0.72], [o.r * 0.55, 0.9], [0, 0.95]], 8);
      if (o.kind === 'palm') fronds(b, o.x, 0.5, o.z, { trunk: 2.2, reach: 2.1, n: 13, lift: 0.95, drop: 1.1, wide: 0.42, colour: '#6f9440', turn: i });
      ctx.shade.skirt(ring, 0.6, 0.4, 0.08);
    }
    ctx.colliders.cyl('low', o.x, o.z, o.r + 0.12, 0, 1.4, 8);
    if (o.kind === 'palm') ctx.thin.cyl('prop', o.x, o.z, 0.22, 0, 3, 6);
  }

  // ---- the strip of lawn between the portico and the pond, white kerbs down its slopes, bushes and one more palm
  for (const s of [-1, 1]) {
    const p = (a: number, v: number) => atPlaza(s * a, v - 8.9); // v out from the portico's edge
    const lawn = [p(0, 0.02), p(7.7, 0.02), p(7.5, 1.3), p(4.5, 3.3), p(2.25, 1.0), p(0, 1.0)];
    g.mat(SURF.GRASS, '#7d9a3c').poly(lawn, 0.09);
    b.mat(SURF.PLASTER, WHITE).wallAlong([p(7.6, 0.1), p(7.5, 1.3), p(4.55, 3.3)], 0.2, 0, 0.2);
    for (const [a, v, br, h, c] of [[6.4, 0.6, 0.5, 0.64, '#b9b32f'], [5.2, 0.55, 0.42, 0.6, '#5f8f35'], [3.6, 0.5, 0.3, 0.45, '#c9b83a'], [2.1, 0.5, 0.3, 0.45, '#6f9a3a']] as const) bush(b, ...((q) => [q[0], 0.05, q[1]] as const)(p(a, v)), br, h, c);
  }
  const young = atPlaza(5.1, -7.3);
  fronds(b, young[0], 0.05, young[1], { trunk: 0.9, reach: 1.7, n: 11, lift: 1.5, drop: 1.2, wide: 0.36, colour: '#7f9c48' });
  ctx.colliders.cyl('prop', ...young, 1.3, 0, 2, 8);

  // ---- low white planters on the avenue's side: you come in between them and the pond
  for (const path of [[[-21.9, z0 + 0.3], [-21.9, 74.3]], [[-21.9, 93.5], [-21.9, 98.5]]] as const) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.5, 0, 0.46);
    b.mat(SURF.LEAF, '#7d9a37').wallAlong(path, 0.36, 0.46, 0.36);
    ctx.colliders.path('low', path, 0.5, 0, 0.85);
    ctx.shade.skirt(path, 0.6, 0.35, 0.08, false);
  }
  // the hedges at its two ends
  for (const path of AVENUE_WALLS.hedges) {
    b.mat(SURF.PLASTER, WHITE).wallAlong(path, 0.6, 0, 0.6);
    b.mat(SURF.LEAF, '#587f36').wallAlong(path, 0.46, 0.6, 0.6);
    ctx.colliders.path('low', path, 0.6, 0, 1.2);
    ctx.thin.path('fence', path, 0.6, 0, 4);
    ctx.shade.skirt(path, 0.8, 0.35, 0.08, false);
  }
}

/** Where the plaza's own trees stand in the paving, for their pits (south.ts) */
export const plazaPits = (): P2[] => PLAZA_TREES.filter(([x, z]) => !PLAZA.beds.some((o) => o.x === x && o.z === z)).map(([x, z]) => [x, z] as const);
