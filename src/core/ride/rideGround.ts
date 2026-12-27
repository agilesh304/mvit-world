import type { P2, Solid } from '../world/geo';
import { SPEED_BREAKER } from '../world/layout';
import { campusRoads, nearestRoad, newSpot, spotAt } from './roads';

/**
 * What the wheels and the bodywork of the Campus Ride meet, from the campus's own data (build/index.ts: the solids that stop a walker, the paving, the
 * trunks), so the ride never knows a wall of its own: the height under a wheel (kerbs and speed breakers are ridden over), whether it is paved, and which
 * way a wall pushes. Cells of four units, so a frame asks a handful of shapes. Pure: verify rides on the very same ground
 */
export interface Wall {
  /** the way out of it, and how far */
  nx: number;
  nz: number;
  depth: number;
}
export interface Breaker {
  x: number;
  z: number;
  /** the way one rides over it */
  yaw: number;
  /** half its length across the road */
  half: number;
}
export interface RideGround {
  /** what a circle at (x, z) stands in, into `out`; how many */
  walls(x: number, z: number, r: number, out: Wall[]): number;
  height(x: number, z: number): number;
  paved(x: number, z: number): boolean;
  /** nothing solid in that circle; `over`: seen from that height, over anything lower */
  free(x: number, z: number, r: number, over?: number): boolean;
}

/** A kerb this high is ridden over (with a jolt); anything higher is a wall */
export const CLIMB = 0.2;
/** A beam or a branch whose underside is higher than this is ridden under */
const HEAD = 1.75;
export const HUMP = { high: 0.13, long: 1.15 } as const;

/** The campus's own painted speed breaker by the first sign, and the ride's: where the college would put them, on the long straights */
const HUMPS: ReadonlyArray<readonly [number, number]> = [[SPEED_BREAKER.x, SPEED_BREAKER.z], [-26.2, 97], [-28.6, 126], [53.9, -21], [21, -61.4], [-46.4, -13]];
let humps: Breaker[] | null = null;
/** Each square across its road. The first is drawn by the campus itself */
export function breakers(): readonly Breaker[] {
  if (humps) return humps;
  const net = campusRoads();
  const at = newSpot();
  return (humps = HUMPS.map(([x, z]) => {
    const on = nearestRoad(net, x, z);
    spotAt(net.roads[on.road], on.s, at);
    return { ...at, half: 2.6 };
  }));
}

const CELL = 4;
const cellOf = (x: number, z: number) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;

interface Shape {
  pts: readonly P2[];
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: number;
}
const shapeOf = (pts: readonly P2[], top: number): Shape => {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, z] of pts) [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
  return { pts, x0, x1, z0, z1, top };
};
const inside = (x: number, z: number, pts: readonly P2[]): boolean => {
  let is = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if (pts[i][1] > z !== pts[j][1] > z && x < ((pts[j][0] - pts[i][0]) * (z - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) is = !is;
  return is;
};
const grid = <T>(): { put(x0: number, x1: number, z0: number, z1: number, v: T): void; at(x: number, z: number): readonly T[] } => {
  const cells = new Map<number, T[]>();
  return {
    put(x0, x1, z0, z1, v) {
      for (let x = Math.floor(x0 / CELL) * CELL; x <= x1; x += CELL)
        for (let z = Math.floor(z0 / CELL) * CELL; z <= z1; z += CELL) {
          const k = cellOf(x, z);
          const list = cells.get(k);
          if (list) list.push(v);
          else cells.set(k, [v]);
        }
    },
    at: (x, z) => cells.get(cellOf(x, z)) ?? NONE,
  };
};
const NONE: readonly never[] = [];
/** The widest circle ever asked about: shapes are listed in every cell it could reach them from */
const REACH = 0.8;

export function createGround(o: { solids: readonly Solid[]; paved: ReadonlyArray<readonly P2[]>; trunks: ReadonlyArray<{ x: number; z: number; trunkR: number }> }): RideGround {
  const bumps = breakers();
  const walls = grid<Shape>();
  const kerbs = grid<Shape>();
  const paving = grid<Shape>();
  const trunks = grid<{ x: number; z: number; r: number }>();
  for (const s of o.solids) {
    // the ground itself, and everything overhead
    if (s.y1 <= 0.05 || s.y0 > HEAD) continue;
    const shape = shapeOf(s.pts, s.y1);
    const to = s.y1 <= CLIMB ? kerbs : walls;
    const m = to === walls ? REACH : 0;
    to.put(shape.x0 - m, shape.x1 + m, shape.z0 - m, shape.z1 + m, shape);
  }
  for (const pts of o.paved) {
    const s = shapeOf(pts, 0);
    paving.put(s.x0, s.x1, s.z0, s.z1, s);
  }
  for (const t of o.trunks) trunks.put(t.x - t.trunkR - REACH, t.x + t.trunkR + REACH, t.z - t.trunkR - REACH, t.z + t.trunkR + REACH, { x: t.x, z: t.z, r: t.trunkR });

  const against = (x: number, z: number, r: number, out: Wall[] | null, over = 0): number => {
    let n = 0;
    const put = (nx: number, nz: number, depth: number) => {
      if (out) {
        const w = (out[n] ??= { nx: 0, nz: 0, depth: 0 });
        w.nx = nx;
        w.nz = nz;
        w.depth = depth;
      }
      n++;
    };
    for (const s of walls.at(x, z)) {
      if (s.top < over || x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r) continue;
      let least = Infinity;
      let [qx, qz] = [0, 0];
      for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
        const [ax, az] = s.pts[j];
        const [dx, dz] = [s.pts[i][0] - ax, s.pts[i][1] - az];
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const [px, pz] = [ax + dx * t, az + dz * t];
        const d = (px - x) * (px - x) + (pz - z) * (pz - z);
        if (d < least) [least, qx, qz] = [d, px, pz];
      }
      const d = Math.sqrt(least);
      const within = inside(x, z, s.pts);
      if (!within && d >= r) continue;
      // out by the nearest side, whether the middle is still outside or already in
      const k = d > 1e-5 ? (within ? 1 : -1) / d : 0;
      put(k ? (qx - x) * k : 1, k ? (qz - z) * k : 0, within ? r + d : r - d);
    }
    for (const t of trunks.at(x, z)) {
      const d = Math.hypot(x - t.x, z - t.z);
      if (d < r + t.r) put(d > 1e-5 ? (x - t.x) / d : 1, d > 1e-5 ? (z - t.z) / d : 0, r + t.r - d);
    }
    return n;
  };

  return {
    walls: (x, z, r, out) => against(x, z, r, out),
    free: (x, z, r, over) => against(x, z, r, null, over) === 0,
    height(x, z) {
      let y = 0;
      for (const s of kerbs.at(x, z)) if (s.top > y && x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inside(x, z, s.pts)) y = s.top;
      for (const b of bumps) {
        const [dx, dz] = [x - b.x, z - b.z];
        if (dx * dx + dz * dz > 12) continue;
        const along = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
        if (Math.abs(along) > HUMP.long / 2 || Math.abs(dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw)) > b.half) continue;
        y = Math.max(y, HUMP.high * 0.5 * (1 + Math.cos((along / HUMP.long) * 2 * Math.PI)));
      }
      return y;
    },
    paved: (x, z) => paving.at(x, z).some((s) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inside(x, z, s.pts)),
  };
}
