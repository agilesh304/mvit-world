import { SURF, type P2, type P3 } from '../../geo';
import {
  COLUMNS, DOORWAY, GROUND_GLASS, HALO_METRES, LAYOUT, MURAL, ROOF_Y, TOWER_FRONT, TOWER_TURN, canopyAt, dist, frontBay, fromTower, lerp2, lobbyInTower, offsetLine, toCampus, toTower, units,
} from './footprint';
import { GRANITE, PAINT, WEATHER, sheet, shelf, type BlockKit } from './kit';
import { EYE } from './mainBlockOverrides';
import { HEIGHTS, outsideGlass } from './lobbyPlan';

const T = LAYOUT.tower;
const E = LAYOUT.lobby;
const G = T.glassRangesY;
const FLOOR = LAYOUT.levels.plinthY;
const SOFFIT = T.canopy.undersideY;
/** Glass sits this far behind the maroon bands */
const INSET = 0.28;
/** Metal panels are jointed about every 0.6 m (`bandsBetweenGlass`) */
const JOINT = 0.6;
/** The levels above the canopy: glass from y0 to y1; the bay is flush and curved on 1 and 2, folded into a V-shaped zigzag on 3 to 5 */
export const LEVELS = [
  { l: 1, y: G.L1, fold: false }, { l: 2, y: G.L2, fold: false }, { l: 3, y: G.L3, fold: true }, { l: 4, y: G.L4, fold: true }, { l: 5, y: G.L5, fold: true },
] as const;
export const TOWER_LEVELS = T.levels.length;
const LANTERN = G.L6;
const DISC_Y = LAYOUT.levels.towerDiscTopY - T.discThickness;

/** The V-fold: four panes that zigzag behind the bands, 1 to 1.6 m back */
const FOLDS: P2[] = [[-2.45, 3.7], [-1.22, 4.45], [0, 3.55], [1.22, 4.45], [2.45, 3.7]];
const round = (cx: number, cz: number, r: number, a0: number, a1: number, seg: number): P2[] =>
  Array.from({ length: seg + 1 }, (_, i): P2 => { const a = a0 + ((a1 - a0) * i) / seg; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; });
const DEG = Math.PI / 180;

/** The canopy's rim: a flat crescent 19 m from end to end, left to right (from A's wall to the recess beside C) */
const CANOPY = { rx: T.canopy.width / 2, rz: T.canopy.outerRadiusFromCentre - EYE.canopy.z, seg: 30 };
export const canopyRim = (grow = 0, seg = CANOPY.seg): P2[] => Array.from({ length: seg + 1 }, (_, i): P2 => canopyAt(EYE.canopy.from + ((EYE.canopy.to - EYE.canopy.from) * i) / seg, grow));

/** The porch: the lobby floor's edge and the lower step's edge are measured; the tread between them halves the rest of the climb */
const EDGE = [E.porch.topEdgeArc, E.porch.stepEdgeArc].map((a) => ({ z: lobbyInTower(a.centre as unknown as P2)[1], r: a.radius }));
/** Courtyard paving, in metres over the plan's datum */
const PAVING = 0.12;
const RISE = (FLOOR - PAVING) / 3;
export const PORCH = [
  { z: EDGE[1].z, r: EDGE[1].r, y: PAVING + RISE },
  { z: (EDGE[0].z + EDGE[1].z) / 2, r: (EDGE[0].r + EDGE[1].r) / 2, y: PAVING + RISE * 2 },
  { z: EDGE[0].z, r: EDGE[0].r, y: FLOOR },
] as const;
const stepLine = (p: { z: number; r: number }, seg = 22): P2[] => round(0, p.z, p.r, 200 * DEG, -8 * DEG, seg);

function buildLevels(k: BlockKit): void {
  const { core: b } = k;
  const bay = frontBay();
  const bayGlass = frontBay(T.drumRadius - INSET);
  const facets = [TOWER_FRONT.left, TOWER_FRONT.right];
  const inner = facets.map((f) => offsetLine(f, -INSET));
  const [left, right] = inner;
  const line = [...TOWER_FRONT.left.slice(0, 2), ...bay, ...TOWER_FRONT.right.slice(1)];
  const lineIn = [...left.slice(0, 2), ...bayGlass, ...right.slice(1)];
  // the maroon bands: under each level's glass and over the last
  const cuts = [SOFFIT, ...LEVELS.flatMap((v) => [...v.y]), LANTERN[0]];
  for (let i = 0; i < cuts.length; i += 2) {
    const [y0, y1] = [cuts[i], cuts[i + 1]];
    b.mat(SURF.PANEL, PAINT.maroon, JOINT);
    const u = sheet(b, TOWER_FRONT.left, y0, y1);
    const v = sheet(b, bay, y0, y1, { centre: [0, 0], u0: u });
    sheet(b, TOWER_FRONT.right, y0, y1, { u0: v });
    b.mat(SURF.PAINT, PAINT.maroon);
    if (i > 0) shelf(b, lineIn, line, y0, false);
    if (i < cuts.length - 2) shelf(b, lineIn, line, y1, true);
  }
  // where the glass meets the wings its recess is closed, or you would look past the pane into the hollow tower
  b.mat(SURF.PAINT, '#5f1826');
  for (const [p, q] of [[TOWER_FRONT.left[0], left[0]], [right[right.length - 1], TOWER_FRONT.right[TOWER_FRONT.right.length - 1]]]) {
    sheet(b, [p, q], SOFFIT, LANTERN[0]);
    sheet(b, [q, p], SOFFIT, LANTERN[0]);
  }
  // each level's glass runs 3 cm in behind the bands, so no daylight shows along the joint
  LEVELS.forEach(({ l, y: [bottom, top], fold }) => {
    const [y0, y1] = [bottom - 0.03, top + 0.03];
    const v = [0, 2.74] as const; // one tall pane with its transom to a level
    b.mat(SURF.CURTAIN, PAINT.glassDark, l);
    sheet(b, left, y0, y1, { v, pitch: 0.92 });
    b.mat(SURF.CURTAIN, PAINT.glassReflective, l + 10);
    sheet(b, right, y0, y1, { v, pitch: 0.92 });
    if (!fold) {
      b.mat(SURF.CURTAIN, PAINT.glassDark, l + 20);
      sheet(b, bayGlass, y0, y1, { v, pitch: 0.92, centre: [0, 0] });
      return;
    }
    // the zigzag, the floor in front of it and the ceiling over it
    FOLDS.slice(1).forEach((p, i) => {
      b.mat(SURF.CURTAIN, i % 2 ? '#3b4d5e' : PAINT.glassDark, l + 30 + i);
      sheet(b, [FOLDS[i], p], y0, y1, { v, pitch: 0.92 });
    });
    const pocket = [...bayGlass, ...[...FOLDS].reverse()];
    b.mat(SURF.PAINT, '#c9c6c4').poly(pocket, bottom);
    b.mat(SURF.PAINT, '#8d8a88').poly(pocket, top, [], true);
    b.mat(SURF.PAINT, '#5f1826');
    sheet(b, [bayGlass[0], FOLDS[0]], y0, y1);
    sheet(b, [FOLDS[4], bayGlass[bayGlass.length - 1]], y0, y1);
  });
  // Level 5 looks over C's roof: its glass runs on, back to the lift room
  const r2 = TOWER_FRONT.right[2];
  const far = toTower([-1.0, -9.0]);
  b.mat(SURF.CURTAIN, PAINT.glassReflective, 15);
  sheet(b, [r2, far], G.L5[0], G.L5[1], { v: [0, 2.74], pitch: 0.92 });
  b.mat(SURF.PANEL, PAINT.maroon, JOINT);
  sheet(b, [r2, far], ROOF_Y, G.L5[0]);
  sheet(b, [r2, far], G.L5[1], LANTERN[0]);

  // The white steel balcony rail in front of level 3's folds: bars on slim posts, curved with the bay
  const rail = frontBay(T.drumRadius + 0.02, 6);
  const y0 = G.L3[0];
  for (let i = 0; i < rail.length - 1; i++) {
    const [p, q] = [rail[i], rail[i + 1]];
    [0.3, 0.55, 0.8].forEach((h) => k.bar(2, PAINT.pergola, [p[0], y0 + h, p[1]], [q[0], y0 + h, q[1]], 0.04));
    k.bar(1, PAINT.pergola, [p[0], y0 + 1.05, p[1]], [q[0], y0 + 1.05, q[1]], 0.07);
    if (i) k.box(2, PAINT.pergola, p[0], y0, p[1], 0.05, 1.05, 0.05);
  }
}

/** Where the drum rises out of the roofs, white at the back, with the lift room's white box behind it on C's side */
function buildTop(k: BlockKit): void {
  const { core: b, fine } = k;
  const top = LANTERN[0];
  const back = [...([[-1.0, -9.0], [-3.5, -6.4], [-3.5, 6.6]] as P2[]).map(toTower), TOWER_FRONT.left[0]];
  const body = [...TOWER_FRONT.left.slice(0, 2), ...frontBay(), ...TOWER_FRONT.right.slice(1), ...back.slice(0, 3)];
  b.mat(SURF.PLASTER, PAINT.white, WEATHER.plain);
  sheet(b, back, ROOF_Y, top);
  b.mat(SURF.CONCRETE, '#b9aca6').poly(body, top);
  // lift room (`tower` in the spec: a white box behind, on the C side)
  const lift: P2[] = ([[-1.0, -9.4], [-5.0, -9.4], [-5.0, -5.4], [-1.0, -5.4]] as P2[]).map(toTower);
  b.mat(SURF.PLASTER, PAINT.white, WEATHER.plain);
  sheet(b, [...lift, lift[0]], ROOF_Y, 27.0);
  b.poly(lift, 27.0);

  // the clear round lantern, set back under the disc
  const r = 4.9;
  b.mat(SURF.CURTAIN, '#6d93ab', 77);
  sheet(b, round(0, 0, r, Math.PI, -Math.PI, 26), top, DISC_Y, { centre: [0, 0], v: [0.99, 2.74], pitch: 0.92 });
  // two full-height round maroon columns frame the bay, from the porch to the disc
  COLUMNS.forEach(([x, z]) => {
    b.mat(SURF.PANEL, PAINT.maroon).cyl(x, 0, z, T.columnRadius, T.columnRadius, DISC_Y, 14, { top: false });
    for (const h of E.entranceColumns.jointsAtHeight) fine.mat(SURF.PAINT, '#5a1220').cyl(x, FLOOR + h, z, T.columnRadius + 0.006, T.columnRadius + 0.006, 0.03, 14, { top: false });
    k.solid('prop', round(x, z, T.columnRadius + 0.04, 0, 2 * Math.PI * 0.875, 7), 0, SOFFIT + 0.3);
  });

  // the thin disc: a maroon edge with a pale top
  const R = T.discRadius;
  const yTop = LAYOUT.levels.towerDiscTopY;
  b.mat(SURF.PANEL, PAINT.maroon);
  b.lathe(0, 0, [[r - 0.2, DISC_Y], [R - 0.35, DISC_Y + 0.02], [R - 0.06, DISC_Y + 0.2], [R, DISC_Y + 0.45], [R - 0.05, yTop - 0.12], [R - 0.3, yTop]], 32);
  b.mat(SURF.CONCRETE, '#d9d4cd').ring(0, 0, 0, R - 0.28, yTop - 0.005, 32);
  // the light steel pipe ring round it, on brackets
  const H = T.haloRingRadius;
  const pipe = (radius: number, y: number, thick: number, seg: number, sides: number, g = b) => {
    for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) {
      const p = (a: number, t: number): P3 => [Math.cos(a) * (radius + Math.cos(t) * thick), y + Math.sin(t) * thick, Math.sin(a) * (radius + Math.cos(t) * thick)];
      const n = (a: number, t: number): P3 => [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)];
      const [a0, a1] = [(i / seg) * 2 * Math.PI, ((i + 1) / seg) * 2 * Math.PI];
      const [t0, t1] = [(j / sides) * 2 * Math.PI, ((j + 1) / sides) * 2 * Math.PI];
      g.quad(p(a1, t0), p(a0, t0), p(a0, t1), p(a1, t1), undefined, [n(a1, t0), n(a0, t0), n(a0, t1), n(a1, t1)]);
    }
  };
  b.mat(SURF.GLOSS, PAINT.steel);
  pipe(H, HALO_METRES, 0.075, 40, 4);
  fine.mat(SURF.GLOSS, PAINT.steel);
  pipe(H - 0.4, HALO_METRES, 0.045, 40, 3, fine);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    k.bar(1, PAINT.steel, [Math.cos(a) * (R - 0.1), HALO_METRES - 0.12, Math.sin(a) * (R - 0.1)], [Math.cos(a) * H, HALO_METRES, Math.sin(a) * H], 0.07);
  }
  // the lobby is open up to level 3: the tower's body stands over that
  k.solid('building', body, FLOOR + HEIGHTS.top, top);
  k.solid('building', round(0, 0, R, 0, 2 * Math.PI * 0.9375, 15), top, yTop);
  k.solid('building', lift, ROOF_Y, 27.0);
}

/** The wide, thin maroon crescent over the porch: a rounded front edge, panels with radiating joints underneath */
function buildCanopy(k: BlockKit): void {
  const { core: b, fine } = k;
  const { undersideY: y0, topY: y1 } = T.canopy;
  const h = y1 - y0;
  const seg = CANOPY.seg;
  const profile: P2[] = [[-0.42, 0], [-0.13, 0.05 * h], [0, 0.27 * h], [0, 0.66 * h], [-0.13, 0.92 * h], [-0.42, h]];
  const out = profile.map((_, j): P2 => {
    const [p, q] = [profile[Math.max(0, j - 1)], profile[Math.min(profile.length - 1, j + 1)]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
  });
  const rims = profile.map(([d]) => canopyRim(d));
  const normal = (i: number, j: number): P3 => {
    const [x, z] = rims[2][i];
    const [nx, nz] = [(x - EYE.canopy.x) / CANOPY.rx ** 2, (z - EYE.canopy.z) / CANOPY.rz ** 2];
    const l = Math.hypot(nx, nz);
    return [(nx / l) * out[j][0], out[j][1], (nz / l) * out[j][0]];
  };
  b.mat(SURF.PAINT, PAINT.canopy);
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < seg; i++) {
    const p = (a: number, c: number): P3 => [rims[c][a][0], y0 + profile[c][1], rims[c][a][1]];
    b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), undefined, [normal(i, j), normal(i + 1, j), normal(i + 1, j + 1), normal(i, j + 1)]);
  }
  // the top, dusty and ribbed; and the soffit, closed over the open corners beside the lobby's glass as well
  const top = rims[profile.length - 1];
  b.mat(SURF.RIBBED, '#96404f').poly([...top, [9.0, -0.3], [-6.6, 0.8]], y1);
  const under = rims[0];
  // up to the glass, not over it: behind it the lobby is open three storeys up
  const glass = [...[...GROUND_GLASS.right].reverse(), ...[...GROUND_GLASS.left].reverse()];
  b.mat(SURF.PAINT, '#7d2536').poly([...under, [9.4, -0.6], MURAL.e, ...glass, [-6.7, 0.8]], y0, [], true);
  fine.mat(SURF.PAINT, '#54121f');
  for (let i = 3; i < seg - 1; i += 2) {
    const [x, z] = under[i];
    const l = Math.hypot(x, z);
    const [dx, dz] = [x / l, z / l];
    const [s, w] = [5.7 / l, 0.02];
    fine.quad([x * s - dz * w, y0 - 0.006, z * s + dx * w], [x * s + dz * w, y0 - 0.006, z * s - dx * w], [x + dz * w, y0 - 0.006, z - dx * w], [x - dz * w, y0 - 0.006, z + dx * w]);
  }
  k.solid('building', [...canopyRim(0, 12), ...glass], y0, y1);
}

/** The two planters beside the steps, in the tower's frame: their front edges' line, how high and how deep they are */
const PLANTER = { lines: [[[5.9, 3.62], [8.95, 2.1]], [[-7.6, 3.1], [-6.35, 3.35]]] as ReadonlyArray<readonly [P2, P2]>, top: 0.84, deep: 0.8 } as const;
/** Where the bushes in them stand, and how high, in the game's units: every 0.62 m, a round one between two smaller */
export const PORCH_SHRUBS: ReadonlyArray<{ x: number; y: number; z: number; big: boolean }> = PLANTER.lines.flatMap(([a, e]) => {
  const len = dist(a, e);
  const n = Math.round((len - 0.3) / 0.62);
  return Array.from({ length: n }, (_, i) => {
    const [x, z] = toCampus(fromTower(lerp2(a, e, (0.15 + ((i + 0.5) / n) * (len - 0.3)) / len)));
    return { x, y: units(PLANTER.top + 0.02), z, big: i % 2 === 0 };
  });
});

/** Curved black granite steps, the frameless glass wall with its two doors standing open, and the plants beside them */
function buildEntrance(k: BlockKit): void {
  const { core: b, fine } = k;
  const HEAD = FLOOR + E.heights.doorHead;
  // ---- Steps and floor
  const nookRight: P2[] = [GROUND_GLASS.right[1], [4.66, 3.88], TOWER_FRONT.right[1], TOWER_FRONT.right[2], GROUND_GLASS.right[2]];
  const nookLeft: P2[] = [GROUND_GLASS.left[1], GROUND_GLASS.left[0], TOWER_FRONT.left[0], TOWER_FRONT.left[1], [-4.66, 4.2]];
  PORCH.forEach((p, i) => {
    const line = stepLine(p);
    const under = i ? PORCH[i - 1].y : 0;
    b.mat(SURF.GLOSS, '#24272b', GRANITE);
    sheet(b, line, under, p.y, { centre: [0, p.z] });
    b.mat(SURF.GLOSS, i === 2 ? '#33363b' : '#3a3e43', GRANITE).poly(i === 2 ? outsideGlass(line) : [...line, [0, 1]], p.y);
    k.solid('ground', [...line.filter((_, j) => j % 2 === 0), [0, 1]], 0, p.y);
    // small white lights set in each riser, about every 2 m
    const n = Math.floor((p.r * 150 * DEG) / 2);
    for (let j = 0; j < n; j++) {
      const a = (15 + (150 * (j + 0.5)) / n) * DEG;
      const [x, z] = [Math.cos(a) * (p.r + 0.012), p.z + Math.sin(a) * (p.r + 0.012)];
      const [tx, tz] = [Math.sin(a) * 0.045, -Math.cos(a) * 0.045];
      const y = under === 0 ? PAVING + 0.05 : under + 0.05;
      fine.mat(SURF.LAMP, '#f4f7f8').quad([x - tx, y, z - tz], [x + tx, y, z + tz], [x + tx, y + 0.08, z + tz], [x - tx, y + 0.08, z - tz]);
    }
  });
  b.mat(SURF.GLOSS, '#33363b', GRANITE).poly(nookRight, FLOOR).poly(nookLeft, FLOOR);
  k.solid('ground', nookRight, 0, FLOOR);
  k.solid('ground', nookLeft, 0, FLOOR);
  const mat = (E.porch.mat as unknown as P2[]).map(lobbyInTower);
  fine.mat(SURF.PAINT, '#3a3030').poly(mat, FLOOR + 0.012);

  // ---- Glass: the panes themselves are blended quads with the printed signs (lobbySigns.ts); here is their steel
  const z = GROUND_GLASS.right[0][1];
  const D = DOORWAY;
  // A's wall ends a little short of the glass: a white return closes the corner behind the outer column
  b.mat(SURF.PLASTER, PAINT.white, WEATHER.plain);
  sheet(b, [TOWER_FRONT.left[0], GROUND_GLASS.left[0]], 0, SOFFIT);
  // slim steel: the transom at door height, the frame of the opening, the edges of the glass
  b.mat(SURF.GLOSS, '#8b9298').box(0, HEAD, z, 4.9, 0.07, 0.07, { bottom: true });
  fine.mat(SURF.GLOSS, '#8b9298');
  for (const l of [GROUND_GLASS.left, GROUND_GLASS.right]) for (let i = 0; i < 2; i++) {
    const [p, q] = [l[i], l[i + 1]];
    fine.bar([p[0], FLOOR + 0.02, p[1]], [q[0], FLOOR + 0.02, q[1]], 0.05).bar([p[0], SOFFIT - 0.03, p[1]], [q[0], SOFFIT - 0.03, q[1]], 0.05);
    fine.bar([q[0], FLOOR, q[1]], [q[0], SOFFIT, q[1]], 0.045);
  }
  for (const s of [-1, 1]) {
    fine.mat(SURF.GLOSS, '#8b9298').box(s * D.half, FLOOR, z, 0.05, HEAD - FLOOR, 0.05, { top: false });
    // ---- A frameless leaf, open outwards at a right angle, with its handle and the round sticker (a plain seal: no crest is copied)
    const x = s * (D.half + 0.04);
    const [z0, z1] = [z + 0.04, z + 1.0];
    fine.mat(SURF.GLOSS, '#8b9298').box(x, FLOOR + 0.01, (z0 + z1) / 2, 0.045, 0.07, z1 - z0, { bottom: true }).box(x, HEAD - 0.07, (z0 + z1) / 2, 0.045, 0.05, z1 - z0, { bottom: true });
    for (const o of [-0.075, 0.075]) fine.mat(SURF.GLOSS, PAINT.steel).bar([x + o, FLOOR + 0.75, z1 - 0.14], [x + o, FLOOR + 1.55, z1 - 0.14], 0.045, 6);
    for (const f of [-1, 1]) for (const [r, colour, off] of [[0.14, PAINT.maroon, 0.026], [0.095, '#f2efe6', 0.03], [0.05, PAINT.yellow, 0.034]] as const) {
      const at = (j: number): P3 => [x + f * off, FLOOR + 1.5 + Math.sin((j / 12) * 2 * Math.PI) * r, (z0 + z1) / 2 - f * Math.cos((j / 12) * 2 * Math.PI) * r];
      fine.mat(SURF.PAINT, colour);
      for (let j = 0; j < 12; j += 2) fine.quad([x + f * off, FLOOR + 1.5, (z0 + z1) / 2], at(j), at(j + 1), at((j + 2) % 12));
    }
    k.solidBox('prop', x, (z0 + z1) / 2, 0.09, z1 - z0, 0, HEAD, true);
  }

  // ---- The outer canopy column on A's side (its twin on C's side stands behind the dark panel)
  const outer = lobbyInTower(E.outerColumns.centres[0] as unknown as P2);
  b.mat(SURF.PANEL, PAINT.maroon).cyl(outer[0], 0, outer[1], E.outerColumns.diameter / 2, E.outerColumns.diameter / 2, SOFFIT, 12, { top: false });
  k.solid('prop', round(outer[0], outer[1], E.outerColumns.diameter / 2 + 0.03, 0, 2 * Math.PI * 0.875, 7), 0, SOFFIT);

  // ---- The dark mural panel on C's side. The real one shows people: ours is only shapes
  k.onWall(MURAL.a, MURAL.e, (len) => {
    b.mat(SURF.PAINT, '#1c2026').quad([0, FLOOR, 0], [len, FLOOR, 0], [len, SOFFIT, 0], [0, SOFFIT, 0]);
    const shapes: Array<[number, number, number, number, string]> = [
      [0.1, 0.35, 0.34, 0.75, '#b04a3a'], [0.3, 0.2, 0.56, 0.62, '#d9a441'], [0.5, 0.42, 0.72, 0.9, '#3f7a86'], [0.66, 0.16, 0.92, 0.5, '#7d3f57'], [0.2, 0.7, 0.46, 0.93, '#5d7f56'],
    ];
    const h = SOFFIT - FLOOR;
    shapes.forEach(([x0, y0, x1, y1, colour], i) => fine.mat(SURF.PAINT, colour).quad([x0 * len, FLOOR + y0 * h, 0.012 + i * 0.004], [x1 * len, FLOOR + (y0 + 0.08) * h, 0.012 + i * 0.004], [(x1 - 0.06) * len, FLOOR + y1 * h, 0.012 + i * 0.004], [(x0 + 0.05) * len, FLOOR + (y1 - 0.1) * h, 0.012 + i * 0.004]));
  });

  // ---- Planters at both ends of the steps, and the white notice stand on A's side
  const planter = (a: P2, e: P2) => k.onWall(a, e, (len) => {
    b.mat(SURF.STONE, '#8d9398').box(len / 2, 0, 0, len, PLANTER.top, PLANTER.deep, { top: false });
    b.mat(SURF.CONCRETE, '#a9adb0').box(len / 2, PLANTER.top, 0, len + 0.06, 0.05, PLANTER.deep + 0.06, { bottom: true });
    // a low clipped hedge with its edges taken off; the leafy bushes that stand in it are planted with the campus's shrubs (foliage.ts)
    b.mat(SURF.LEAF, '#456f2d');
    const [y0, y1, d0, d1] = [PLANTER.top + 0.04, PLANTER.top + 0.24, PLANTER.deep / 2 - 0.06, PLANTER.deep / 2 - 0.18];
    const [x0, x1] = [0.08, len - 0.08];
    const loop = (x: number, d: number, y: number): P3[] => [[x, y, d], [len - x, y, d], [len - x, y, -d], [x, y, -d]];
    const [low, high] = [loop(x0, d0, y0), loop(x0 + 0.1, d1, y1)];
    for (let i = 0; i < 4; i++) b.quad(low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]);
    b.quad([x0 + 0.1, y1, d1], [x1 - 0.1, y1, d1], [x1 - 0.1, y1, -d1], [x0 + 0.1, y1, -d1]);
    k.solidBox('prop', len / 2, 0, len + 0.1, 0.9, 0, 1.3);
  });
  for (const [a, e] of PLANTER.lines) planter(a, e);
  b.mat(SURF.PAINT, '#f1f2f0').box(-4.2, FLOOR, 4.75, 0.75, 1.25, 0.06, { bottom: true });
  fine.mat(SURF.PAINT, '#54606a').quad([-4.47, FLOOR + 0.3, 4.786], [-3.93, FLOOR + 0.3, 4.786], [-3.93, FLOOR + 1.1, 4.786], [-4.47, FLOOR + 1.1, 4.786]);
  k.solidBox('prop', -4.2, 4.75, 0.8, 0.2, 0, FLOOR + 1.3, true);
}

export function buildTower(k: BlockKit): void {
  k.at(0, 0, 0, TOWER_TURN, () => {
    buildLevels(k);
    buildTop(k);
    buildCanopy(k);
    buildEntrance(k);
  });
}
