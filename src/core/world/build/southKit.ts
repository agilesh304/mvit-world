import { SURF, polygonArea, type GeoBuilder, type P2, type P3 } from '../geo';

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

/** The corners of a piece without a hollow one, in the order a collider wants them */
export const convex = (pts: readonly P2[]): readonly P2[] => (polygonArea(pts) > 0 ? pts : [...pts].reverse());

/** The tall dark pine by the gate (an araucaria): a slim dense cone of drooping whorls, one into the other, widest a quarter of the way up. Its foot is at `y` */
export function araucaria(b: GeoBuilder, x: number, z: number, h: number, y = 0): void {
  b.mat(SURF.PAINT, '#5c4a3a').bar([x, y, z], [x, h * 0.9, z], 0.3, 4);
  const n = 15;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const r = (t < 0.18 ? 0.72 + t * 1.55 : (1 - t) / 0.82) * h * (i % 2 ? 0.155 : 0.135) + 0.14;
    b.mat(SURF.LEAF, i % 3 ? '#2c4a2e' : '#3a5c3a').cyl(x + Math.sin(i * 2.4) * 0.07, y + h * (0.17 + 0.76 * t), z + Math.cos(i * 2.4) * 0.07, r, r * 0.3, h * 0.13, 7, { top: false, bottom: true, phase: i * 0.7 });
  }
}

/** A see-through band of upright bars is one quad of the railing texture (context.ts); these are the plain steel rails of the hospital's deck */
export function rails(b: GeoBuilder, a: P3, e: P3, heights: readonly number[], size = 0.05): void {
  for (const y of heights) b.bar([a[0], a[1] + y, a[2]], [e[0], e[1] + y, e[2]], size, 4);
  const top = heights[heights.length - 1];
  for (const p of [a, e]) b.bar(p, [p[0], p[1] + top, p[2]], size * 1.3, 4);
}

/** A flat ring (or, from 0, a disc) standing upright and facing +z: portholes, an emblem, panes of a fanlight. Angles run anticlockwise from +x */
export function disc(b: GeoBuilder, x: number, y: number, r0: number, r1: number, z: number, seg: number, a0 = 0, a1 = Math.PI * 2): void {
  const n: P3 = [0, 0, 1];
  const p = (a: number, r: number): P3 => [x + Math.cos(a) * r, y + Math.sin(a) * r, z];
  if (r0 === 0) { // a full disc: two of its slices to a quad, none of them without area
    const at = (i: number) => { const a = a0 + ((a1 - a0) * Math.min(i, seg)) / seg; return { p: p(a, r1), u: [Math.cos(a) * r1, Math.sin(a) * r1] as P2 }; };
    for (let i = 0; i < seg; i += 2) { const [q, s, t] = [at(i), at(i + 1), at(i + 2)]; b.quad([x, y, z], q.p, s.p, t.p, [[0, 0], q.u, s.u, t.u], [n, n, n, n]); }
    return;
  }
  for (let i = 0; i < seg; i++) {
    const [s, e] = [a0 + ((a1 - a0) * i) / seg, a0 + ((a1 - a0) * (i + 1)) / seg];
    b.quad(p(s, r0), p(s, r1), p(e, r1), p(e, r0), [[s, r0], [s, r1], [e, r1], [e, r0]], [n, n, n, n]);
  }
}

/** A window of the campus's own kind (sliding panes, lit in the evening) in a wall facing +z */
export const windowIn = (b: GeoBuilder, x: number, y: number, w: number, h: number, z: number, seed: number): GeoBuilder =>
  b.mat(SURF.WINDOW, '#ffffff', seed).quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [[0, 0], [w, 0], [w, 1], [0, 1]]);

/** Arching leaves round a point, solid and seen from both sides: a young palm (`trunk` high), or with a stiff short leaf an agave on the ground */
export function fronds(b: GeoBuilder, x: number, y: number, z: number, o: { trunk: number; reach: number; n: number; lift: number; drop: number; wide: number; colour: string; turn?: number }): void {
  if (o.trunk > 0) b.mat(SURF.PAINT, '#7d6750').cyl(x, y, z, 0.2, 0.15, o.trunk, 6, { top: false });
  const T = [0, 0.3, 0.65, 1];
  const W = [0.35, 1, 0.8, 0.06];
  for (let i = 0; i < o.n; i++) {
    const a = (i / o.n) * Math.PI * 2 + (o.turn ?? 0);
    const up = o.lift * (i % 2 ? 1.25 : 0.75);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (k: number, side: number): P3 => {
      const [t, w] = [T[k], (W[k] * o.wide * side) / 2];
      return [x + c * t * o.reach - s * w, y + o.trunk + up * Math.sin(t * Math.PI * 0.72) - o.drop * t * t, z + s * t * o.reach + c * w];
    };
    b.mat(SURF.LEAF, o.colour);
    for (let k = 0; k < 3; k++) {
      const [p, q, r, t] = [at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1)];
      b.quad(p, t, r, q).quad(p, q, r, t);
    }
  }
}

/** A low bush: one turned shape, its leaves the size a hedge's are (a lathe's would be squeezed four times over on anything this small) */
export function bush(b: GeoBuilder, x: number, y: number, z: number, r: number, h: number, colour: string): void {
  const line = [[0.35, 0, -0.5], [1, 0.42, 0.1], [0.72, 0.8, 0.75], [0, 1, 1]] as const; // how wide, how high, how far its normal looks up
  const n = 6;
  b.mat(SURF.LEAF, colour);
  const at = (j: number, m: number) => {
    const a = (j / n) * Math.PI * 2 + x;
    const [w, t, up] = line[m];
    const out = Math.sqrt(1 - up * up);
    return { p: [x + Math.cos(a) * r * w, y + h * t, z + Math.sin(a) * r * w] as P3, u: [-(j / n) * Math.PI * 2 * r, y + h * t] as P2, n: [Math.cos(a) * out, up, Math.sin(a) * out] as P3 };
  };
  const face = (c: ReadonlyArray<ReturnType<typeof at>>) => b.quad(c[0].p, c[1].p, c[2].p, c[3].p, [c[0].u, c[1].u, c[2].u, c[3].u], [c[0].n, c[1].n, c[2].n, c[3].n]);
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) face([at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]);
  for (let i = 0; i < n; i += 2) face([at(i + 1, 3), at(i + 2, 2), at(i + 1, 2), at(i, 2)]); // its top, two slices to a quad
}

/** A small round-headed tree, clipped, on a slim pale trunk */
export function topiary(b: GeoBuilder, x: number, y: number, z: number, h: number, colour = '#6a9437'): void {
  b.mat(SURF.PAINT, '#c4b79c').bar([x, y, z], [x + 0.04, y + h * 0.62, z], 0.08, 4);
  bush(b, x + 0.04, y + h * 0.48, z, h * 0.3, h * 0.55, colour);
}

/** The plaza's garden lantern: a slim black post, its lamp under a pointed hat */
export function lantern(b: GeoBuilder, x: number, y: number, z: number, h = 0.72): void {
  b.mat(SURF.GLOSS, '#23262a').bar([x, y, z], [x, y + h, z], 0.05, 3).cyl(x, y + h + 0.13, z, 0.17, 0.02, 0.13, 5, { top: false, bottom: true });
  b.mat(SURF.LAMP, '#f6efdc').cyl(x, y + h, z, 0.07, 0.1, 0.13, 5, { top: false });
}

/** A red and white boom down across a side road, from its post at `a` to its rest at `e` (drawn only: its line of colliders is set where it is) */
export function boom(b: GeoBuilder, a: P2, e: P2): void {
  const [dx, dz] = [e[0] - a[0], e[1] - a[1]];
  const len = Math.hypot(dx, dz);
  b.push(a[0], 0, a[1], Math.atan2(-dz, dx));
  b.mat(SURF.CONCRETE, '#b7b3a9').box(0.1, 0, 0, 0.6, 0.12, 0.6);
  b.mat(SURF.GLOSS, '#e9ebea').box(0.1, 0.12, 0, 0.4, 0.98, 0.36).mat(SURF.GLOSS, '#c62f2b').box(0.1, 0.72, 0, 0.42, 0.16, 0.38, { top: false });
  b.mat(SURF.PAINT, '#4a4f52').box(len - 0.12, 0, 0, 0.1, 0.92, 0.1);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const s = 0.3 + ((len - 0.36) * i) / n;
    b.mat(SURF.GLOSS, i % 2 ? '#f1f1ee' : '#cf2f2b').box(s + (len - 0.36) / n / 2, 0.92, 0, (len - 0.36) / n, 0.11, 0.08, { bottom: true, left: i === 0, right: i === n - 1 });
  }
  b.pop();
}
