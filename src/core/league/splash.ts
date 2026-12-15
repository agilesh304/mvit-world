import type { Solid } from '../world/geo';

/**
 * Where a splash flies and what stops it, without three.js (the match, the bots and `npm run verify` share it). Every collider of the arena
 * is an upright prism on a convex footprint (geo.ts), so a segment against one is a clip against its half-planes and its floor and ceiling.
 */
export interface Prism {
  s: Solid;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** outward normals and offsets: inside is nx * x + nz * z <= d for all of them */
  planes: Float64Array;
}

export function toPrism(s: Solid): Prism {
  const xs = s.pts.map((p) => p[0]);
  const zs = s.pts.map((p) => p[1]);
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const cz = zs.reduce((a, b) => a + b, 0) / zs.length;
  const planes = new Float64Array(s.pts.length * 3);
  s.pts.forEach((p, i) => {
    const q = s.pts[(i + 1) % s.pts.length];
    let nx = -(q[1] - p[1]);
    let nz = q[0] - p[0];
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (nx * (cx - p[0]) + nz * (cz - p[1]) > 0) {
      nx = -nx;
      nz = -nz;
    }
    planes.set([nx, nz, nx * p[0] + nz * p[1]], i * 3);
  });
  return { s, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), planes };
}

/** Parameter in [0, 1] where a -> b first touches the prism, or Infinity */
export function clip(p: Prism, ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  let t0 = 0;
  let t1 = 1;
  const dy = by - ay;
  // floor and ceiling
  if (Math.abs(dy) < 1e-9) {
    if (ay < p.s.y0 || ay > p.s.y1) return Infinity;
  } else {
    let ta = (p.s.y0 - ay) / dy;
    let tb = (p.s.y1 - ay) / dy;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  const dx = bx - ax;
  const dz = bz - az;
  const pl = p.planes;
  for (let i = 0; i < pl.length; i += 3) {
    const num = pl[i + 2] - (pl[i] * ax + pl[i + 1] * az);
    const den = pl[i] * dx + pl[i + 1] * dz;
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return Infinity;
      continue;
    }
    const t = num / den;
    if (den < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** The outward normal of the face of `p` nearest to a point on it */
export function faceNormal(p: Prism, x: number, y: number, z: number): [number, number, number] {
  let best = Math.abs(p.s.y1 - y);
  let n: [number, number, number] = [0, 1, 0];
  if (Math.abs(y - p.s.y0) < best) {
    best = Math.abs(y - p.s.y0);
    n = [0, -1, 0];
  }
  for (let i = 0; i < p.planes.length; i += 3) {
    const d = Math.abs(p.planes[i + 2] - p.planes[i] * x - p.planes[i + 1] * z);
    if (d < best) {
      best = d;
      n = [p.planes[i], 0, p.planes[i + 1]];
    }
  }
  return n;
}

/** The arena's cover, ready for segment tests */
export class CoverIndex {
  private readonly prisms: Prism[];

  constructor(solids: readonly Solid[]) {
    this.prisms = solids.filter((s) => s.tag !== 'ground' && s.y1 > s.y0).map(toPrism);
  }

  get size(): number {
    return this.prisms.length;
  }

  /** The first touch along a -> b, as a share of the way (Infinity when nothing is in the way), and what was touched */
  hit(ax: number, ay: number, az: number, bx: number, by: number, bz: number): { t: number; solid: Solid | null; prism: Prism | null } {
    const [mx0, mx1] = ax < bx ? [ax, bx] : [bx, ax];
    const [mz0, mz1] = az < bz ? [az, bz] : [bz, az];
    let best = Infinity;
    let prism: Prism | null = null;
    for (const p of this.prisms) {
      if (p.x1 < mx0 || p.x0 > mx1 || p.z1 < mz0 || p.z0 > mz1) continue;
      const t = clip(p, ax, ay, az, bx, by, bz);
      if (t < best) {
        best = t;
        prism = p;
      }
    }
    return { t: best, solid: prism ? prism.s : null, prism };
  }

  /** Nothing between the two points */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    return this.hit(ax, ay, az, bx, by, bz).t > 1;
  }

  /** The highest top at (x, z) that feet at `from` can step onto (0, the ground, when there is none) */
  floor(x: number, z: number, from: number, rise: number): number {
    let y = 0;
    for (const p of this.prisms) {
      if (p.s.y1 <= y || p.s.y1 > from + rise || x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue;
      const mid = (p.s.y0 + p.s.y1) / 2;
      if (clip(p, x, mid, z, x, mid, z) === 0) y = p.s.y1;
    }
    return y;
  }

  /** A point inside some cover (a desk must not open into a wall) */
  inside(x: number, y: number, z: number): boolean {
    return this.prisms.some((p) => x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && y > p.s.y0 && y < p.s.y1 && clip(p, x, y, z, x, y, z) === 0);
  }
}

/**
 * First touch of a -> b with an upright body: a cylinder of radius `r` round (cx, cz) from `y0` to `y1`. Share of the way or Infinity
 */
export function hitBody(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cz: number, r: number, y0: number, y1: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const fx = ax - cx;
  const fz = az - cz;
  const a = dx * dx + dz * dz;
  const c = fx * fx + fz * fz - r * r;
  const yAt = (t: number) => ay + (by - ay) * t;
  if (c <= 0) return yAt(0) >= y0 && yAt(0) <= y1 ? 0 : capHit();
  if (a < 1e-12) return capHit();
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (t >= 0 && t <= 1) {
    const y = yAt(t);
    if (y >= y0 && y <= y1) return t;
  }
  return capHit();
  /** dropping onto the head or shoulders from above */
  function capHit(): number {
    const dy = by - ay;
    if (Math.abs(dy) < 1e-9) return Infinity;
    const t = (y1 - ay) / dy;
    if (t < 0 || t > 1) return Infinity;
    return Math.hypot(ax + dx * t - cx, az + dz * t - cz) <= r ? t : Infinity;
  }
}
