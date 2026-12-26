import { SURF, type GeoBuilder, type P2, type P3 } from '../geo';

/** Shapes the hospital, the college and the Arch Gate share (build/south*.ts), all drawn into a mesh that is there already */

/** An upright sheet facing +z between a lower and an upper line, in `n` strips: arches, pediments, curved gables */
export function arcSheet(b: GeoBuilder, x0: number, x1: number, low: (x: number) => number, high: (x: number) => number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [a, e] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
    const [la, le, ha, he] = [low(a), low(e), high(a), high(e)];
    if (ha - la < 1e-3 && he - le < 1e-3) continue;
    b.quad([a, la, z], [e, le, z], [e, he, z], [a, ha, z], [[a, la], [e, le], [e, he], [a, ha]]);
  }
}

/** A strip `depth` deep over a line of points [x, y], left to right, seen from above (a curved roof) or, with `under`, from below (a vault) */
export function arcRoof(b: GeoBuilder, line: readonly P2[], z0: number, z1: number, under = false): void {
  let s = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const [[ax, ay], [ex, ey]] = [line[i], line[i + 1]];
    const l = Math.hypot(ex - ax, ey - ay);
    const uv: [P2, P2, P2, P2] = [[s, z1], [s + l, z1], [s + l, z0], [s, z0]];
    if (under) b.quad([ex, ey, z1], [ax, ay, z1], [ax, ay, z0], [ex, ey, z0], uv);
    else b.quad([ax, ay, z1], [ex, ey, z1], [ex, ey, z0], [ax, ay, z0], uv);
    s += l;
  }
}
/** Points of a round arch over the middle x, from its left foot to its right one */
export const arch = (x: number, y: number, r: number, n: number, flat = 1): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r * flat] as const; });

/** A flat pane facing +z */
export const pane = (b: GeoBuilder, x: number, y: number, w: number, h: number, z: number): GeoBuilder => b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]]);

const LEAFY = ['#d9a32c', '#b23a2c', '#7f9a35', '#c9662d'];
/** A terracotta pot (`pot`: its colour) with a croton in it, yellow, red or green */
export function potted(b: GeoBuilder, x: number, z: number, i: number, y = 0, pot = '#b4573a'): void {
  b.mat(SURF.PAINT, pot).cyl(x, y, z, 0.15, 0.24, 0.36, 7);
  b.mat(SURF.LEAF, LEAFY[i % LEAFY.length]).lathe(x, z, [[0.06, y + 0.36], [0.27, y + 0.62], [0.2, y + 0.95 + (i % 3) * 0.1], [0, y + 1.16 + (i % 3) * 0.1]], 5);
}

/** The tall dark pine by the gate (an araucaria): whorls of flat branches, smaller and smaller, in solid tiers */
export function araucaria(b: GeoBuilder, x: number, z: number, h: number): void {
  b.mat(SURF.PAINT, '#5c4a3a').bar([x, 0, z], [x, h * 0.9, z], 0.3, 4);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const r = (1 - t) * h * 0.2 + 0.25;
    b.mat(SURF.LEAF, i % 2 ? '#2f4a2f' : '#38563a').cyl(x, h * (0.18 + 0.8 * t), z, r, r * 0.22, h * 0.085, 7, { top: false, bottom: true, phase: i * 0.45 });
  }
}

/** A see-through band of upright bars is one quad of the railing texture (context.ts); these are the plain steel rails of the hospital's deck */
export function rails(b: GeoBuilder, a: P3, e: P3, heights: readonly number[], size = 0.05): void {
  for (const y of heights) b.bar([a[0], a[1] + y, a[2]], [e[0], e[1] + y, e[2]], size, 4);
  const top = heights[heights.length - 1];
  for (const p of [a, e]) b.bar(p, [p[0], p[1] + top, p[2]], size * 1.3, 4);
}
