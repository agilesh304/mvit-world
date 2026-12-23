import { SURF, pointInPolygon, type P2, type P3 } from '../../geo';
import { A_WALLS, LAYOUT, OUTLINE, ROOF_ROOM_OUTLINES, ROOF_Y, TURRETS, WALL_LINE, WALL_TOP, dist, offsetLine } from './footprint';
import { PAINT, sheet, shelf, type BlockKit } from './kit';

const DEG = Math.PI / 180;
const SUN = LAYOUT.solar;
const PARAPET = 0.25;

/** Every photovoltaic row lies along this line (world metres), whatever its wing's angle */
export const ROW_DIR: P2 = [Math.sin(SUN.rowBearing * DEG), -Math.cos(SUN.rowBearing * DEG)];
/** ...and leans to the south, across it */
const ACROSS: P2 = [-ROW_DIR[1], ROW_DIR[0]];
export interface SolarRow { a: P2; e: P2 }

const near = (p: P2, a: P2, e: P2, reach: number): boolean => {
  const l = dist(a, e);
  const [dx, dz] = [(e[0] - a[0]) / l, (e[1] - a[1]) / l];
  const [x, z] = [p[0] - a[0], p[1] - a[1]];
  const s = x * dx + z * dz;
  return s > -reach && s < l + reach && Math.abs(x * dz - z * dx) < reach;
};

/** Rows of the spec's depth and pitch, cut to the roofs: clear of the parapet, the pergola, the roof rooms, the turrets and the tower */
export function solarRows(): SolarRow[] {
  const half = SUN.rowDepth / 2;
  const free = (c: P2): boolean => {
    for (const [s, t] of [[-0.4, -1], [0.4, -1], [0.4, 1], [-0.4, 1]]) {
      const q: P2 = [c[0] + ROW_DIR[0] * s + ACROSS[0] * t * (half + 0.75), c[1] + ROW_DIR[1] * s + ACROSS[1] * t * (half + 0.75)];
      if (!pointInPolygon(q[0], q[1], OUTLINE)) return false;
      if (ROOF_ROOM_OUTLINES.some((r) => pointInPolygon(q[0], q[1], r.pts) || r.pts.some((p, i) => near(q, p, r.pts[(i + 1) % r.pts.length], 0.5)))) return false;
    }
    const pergola = LAYOUT.pergolaA.depth + half + 0.3;
    if (near(c, A_WALLS.outer.a, A_WALLS.outer.e, pergola) || near(c, A_WALLS.end.a, A_WALLS.end.e, pergola)) return false;
    if (Math.hypot(c[0], c[1]) < 11 || near(c, [-3, 9], [2, 7], 3.5)) return false;
    return !TURRETS.some((t) => dist(c, t.p) < t.r + half + 0.6);
  };
  const rows: SolarRow[] = [];
  const at = (t: number, s: number): P2 => [ROW_DIR[0] * s + ACROSS[0] * t, ROW_DIR[1] * s + ACROSS[1] * t];
  for (let t = -80; t < 60; t += SUN.rowPitch) {
    let start: number | null = null;
    for (let s = -70; s <= 60; s += 0.5) {
      const ok = s < 60 && free(at(t, s));
      if (ok && start === null) start = s;
      if (!ok && start !== null) {
        if (s - 0.5 - start >= 4) rows.push({ a: at(t, start), e: at(t, s - 0.5) });
        start = null;
      }
    }
  }
  return rows;
}

export function solarPanel(row: SolarRow): [P3, P3, P3, P3] {
  const h = SUN.rowDepth / 2;
  const [run, rise] = [h * Math.cos(SUN.tiltDeg * DEG), h * Math.sin(SUN.tiltDeg * DEG)];
  const y = ROOF_Y + 0.75;
  const c = (p: P2, k: number): P3 => [p[0] + ACROSS[0] * run * k, y - rise * k, p[1] + ACROSS[1] * run * k];
  return [c(row.a, 1), c(row.e, 1), c(row.e, -1), c(row.a, -1)];
}

export function buildRoof(k: BlockKit): void {
  const { core: b } = k;
  // Brick-red screed inside a white parapet
  b.mat(SURF.ROOF, PAINT.screed).poly(OUTLINE, ROOF_Y);
  const inner = offsetLine(WALL_LINE, -PARAPET);
  b.mat(SURF.PLASTER, PAINT.white);
  shelf(b, inner, WALL_LINE, WALL_TOP, true);
  sheet(b, [...inner].reverse(), ROOF_Y, WALL_TOP);

  for (const row of solarRows()) {
    const [a, c, d, e] = solarPanel(row);
    const len = dist(row.a, row.e);
    b.mat(SURF.SOLAR, '#ffffff', row.a[0]).quad(a, c, d, e, [[0, 0], [len, 0], [len, 1], [0, 1]]);
    // its back, seen from the north, and slim legs
    const low = ROOF_Y + 0.45;
    b.mat(SURF.PAINT, '#646a70').quad([d[0], low, d[2]], [e[0], low, e[2]], e, d);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) {
      const t = 0.03 + (0.94 * i) / n;
      const at = (p: P3, q: P3): [number, number] => [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t];
      const [hx, hz] = at(e, d);
      k.box(2, '#9aa0a6', hx, ROOF_Y, hz, 0.09, e[1] - ROOF_Y - 0.02, 0.09);
    }
  }

  for (const { pts, h } of ROOF_ROOM_OUTLINES) {
    const y = ROOF_Y + h;
    b.mat(SURF.PLASTER, PAINT.white).walls(pts, ROOF_Y, y).poly(pts, y);
    const eave = [...pts, pts[0]].map(([x, z]): P2 => { const c = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2]; return [c[0] + (x - c[0]) * 1.07, c[1] + (z - c[1]) * 1.07]; });
    b.mat(SURF.PLASTER, PAINT.white).walls(eave.slice(0, -1), y - 0.18, y + 0.05).poly(eave.slice(0, -1), y + 0.05).poly(eave.slice(0, -1), y - 0.18, [], true);
    // a door, and the few air-conditioning units that stand beside it
    k.onWall(pts[1], pts[2], (len) => b.mat(SURF.PAINT, '#5c666e').quad([len / 2 - 0.5, ROOF_Y, 0.02], [len / 2 + 0.5, ROOF_Y, 0.02], [len / 2 + 0.5, ROOF_Y + 2.1, 0.02], [len / 2 - 0.5, ROOF_Y + 2.1, 0.02]));
    k.onWall(pts[2], pts[3], (len) => { for (const x of [0.3, 0.52, 0.74]) k.box(1, '#d5d8da', len * x, ROOF_Y + 0.15, 0.65, 0.95, 0.75, 0.4); });
  }
}
