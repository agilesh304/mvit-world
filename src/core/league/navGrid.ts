import { pointInPolygon, type Solid } from '../world/geo';

/**
 * The arena's walking map: every spot a body can stand on, found by walking out from a spawn the way `npm run verify` does (steps of at
 * most `RISE`, a body's width clear of anything taller), on the ground and up on the roofs, the tower, the stage and the bleacher. Bots plan
 * their routes on it with A*. Plain numbers only: verify builds the same map and walks it.
 */
export const NAV = { spacing: 0.3, body: 0.34, rise: 0.3, head: 1.6 } as const;

export interface NavGraph {
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** neighbours of node n: to[start[n] .. start[n + 1]) */
  start: Int32Array;
  to: Int32Array;
  /** grid cell (i, j) -> the nodes stacked on it, lowest first */
  cells: Map<number, number[]>;
}

const cellKey = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);

function distToSolid(x: number, z: number, s: Solid): number {
  if (pointInPolygon(x, z, s.pts)) return 0;
  let best = Infinity;
  for (let i = 0; i < s.pts.length; i++) {
    const a = s.pts[i];
    const b = s.pts[(i + 1) % s.pts.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return best;
}

/**
 * Walk out from `from` over the solids. `inside(x, z)` bounds the map (the arena's barricade). Built once per detail tier and kept
 */
export function buildNav(walls: readonly Solid[], from: readonly [number, number], inside: (x: number, z: number) => boolean): NavGraph {
  const S = NAV.spacing;
  const HASH = 2;
  const hash = new Map<number, Solid[]>();
  for (const s of walls) {
    if (s.tag === 'ground') continue;
    const xs = s.pts.map((p) => p[0]);
    const zs = s.pts.map((p) => p[1]);
    for (let i = Math.floor((Math.min(...xs) - 1) / HASH); i <= Math.floor((Math.max(...xs) + 1) / HASH); i++)
      for (let j = Math.floor((Math.min(...zs) - 1) / HASH); j <= Math.floor((Math.max(...zs) + 1) / HASH); j++) {
        const k = cellKey(i, j);
        const list = hash.get(k);
        if (list) list.push(s);
        else hash.set(k, [s]);
      }
  }
  const near = (x: number, z: number) => hash.get(cellKey(Math.floor(x / HASH), Math.floor(z / HASH))) ?? [];
  const blocked = (x: number, z: number, r: number, feet: number, rise: number) => near(x, z).some((b) => b.y1 > feet + rise && b.y0 < feet + NAV.head && distToSolid(x, z, b) < r);
  const floor = (x: number, z: number, feet: number) => near(x, z).reduce((y, s) => (s.y1 > y && s.y1 <= feet + NAV.rise + 1e-6 && distToSolid(x, z, s) === 0 ? s.y1 : y), 0);
  /** the floor reached stepping from `feet` onto (x, z), or null */
  const step = (x: number, z: number, feet: number): number | null => {
    if (!inside(x, z)) return null;
    if (blocked(x, z, NAV.body, feet, 0.5) || blocked(x, z, 1e-6, feet, NAV.rise + 1e-6)) return null;
    return floor(x, z, feet);
  };

  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const ij: Array<[number, number]> = [];
  const ids = new Map<string, number>();
  const edges: Array<[number, number]> = [];
  const cells = new Map<number, number[]>();
  const add = (i: number, j: number, y: number): number => {
    const key = `${i},${j},${Math.round(y * 12)}`;
    let id = ids.get(key);
    if (id !== undefined) return id;
    id = xs.length;
    ids.set(key, id);
    xs.push(i * S);
    ys.push(y);
    zs.push(j * S);
    ij.push([i, j]);
    const k = cellKey(i, j);
    const list = cells.get(k);
    if (list) list.push(id);
    else cells.set(k, [id]);
    queue.push(id);
    return id;
  };
  const queue: number[] = [];
  const i0 = Math.round(from[0] / S);
  const j0 = Math.round(from[1] / S);
  add(i0, j0, step(i0 * S, j0 * S, 0) ?? 0);
  const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    const [i, j] = ij[n];
    const feet = ys[n];
    const straight: boolean[] = [];
    DIRS.forEach(([di, dj], d) => {
      if (d >= 4) {
        // a diagonal only where both sides of the corner are open at this height
        const a = DIRS.findIndex(([x, y]) => x === di && y === 0);
        const b = DIRS.findIndex(([x, y]) => x === 0 && y === dj);
        if (!straight[a] || !straight[b]) return;
      }
      const y = step((i + di) * S, (j + dj) * S, feet);
      if (d < 4) straight[d] = y !== null && Math.abs(y - feet) <= NAV.rise + 1e-6;
      if (y === null) return;
      edges.push([n, add(i + di, j + dj, y)]);
    });
  }
  const count = xs.length;
  const start = new Int32Array(count + 1);
  for (const [a] of edges) start[a + 1]++;
  for (let n = 0; n < count; n++) start[n + 1] += start[n];
  const fill = start.slice(0, count);
  const to = new Int32Array(edges.length);
  for (const [a, b] of edges) to[fill[a]++] = b;
  for (const list of cells.values()) list.sort((a, b) => ys[a] - ys[b]);
  return { count, x: Float32Array.from(xs), y: Float32Array.from(ys), z: Float32Array.from(zs), start, to, cells };
}

/** The node nearest to a point, preferring its own level (a body on a roof is not under it) */
export function nearestNode(g: NavGraph, x: number, y: number, z: number, reach = 3): number {
  const S = NAV.spacing;
  const ci = Math.round(x / S);
  const cj = Math.round(z / S);
  let best = -1;
  let bestD = Infinity;
  const r = Math.ceil(reach / S);
  for (let ring = 0; ring <= r; ring++) {
    for (let i = ci - ring; i <= ci + ring; i++)
      for (let j = cj - ring; j <= cj + ring; j++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== ring) continue;
        for (const n of g.cells.get(cellKey(i, j)) ?? []) {
          const d = Math.hypot(g.x[n] - x, g.z[n] - z) + Math.abs(g.y[n] - y) * 3;
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
      }
    // the ring after the first hit can still be nearer only by the level term: one more ring and stop
    if (best >= 0 && ring * S > bestD + S) break;
  }
  return best;
}

const scratch = new WeakMap<NavGraph, { cost: Float32Array; prev: Int32Array; closed: Uint8Array }>();

/** A* from node a to node b: the nodes in order, or null */
export function findPath(g: NavGraph, a: number, b: number, maxVisit = 12000): number[] | null {
  if (a < 0 || b < 0) return null;
  if (a === b) return [a];
  let buf = scratch.get(g);
  if (!buf) {
    buf = { cost: new Float32Array(g.count), prev: new Int32Array(g.count), closed: new Uint8Array(g.count) };
    scratch.set(g, buf);
  }
  const { cost, prev, closed } = buf;
  cost.fill(Infinity);
  prev.fill(-1);
  closed.fill(0);
  const h = (n: number) => Math.hypot(g.x[n] - g.x[b], g.z[n] - g.z[b]) + Math.abs(g.y[n] - g.y[b]);
  // binary heap of [f, node]
  const heapF: number[] = [];
  const heapN: number[] = [];
  const push = (f: number, n: number) => {
    let i = heapF.length;
    heapF.push(f);
    heapN.push(n);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      [heapN[p], heapN[i]] = [heapN[i], heapN[p]];
      i = p;
    }
  };
  const pop = (): number => {
    const top = heapN[0];
    const lf = heapF.pop()!;
    const ln = heapN.pop()!;
    if (heapF.length) {
      heapF[0] = lf;
      heapN[0] = ln;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heapF.length && heapF[l] < heapF[m]) m = l;
        if (r < heapF.length && heapF[r] < heapF[m]) m = r;
        if (m === i) break;
        [heapF[m], heapF[i]] = [heapF[i], heapF[m]];
        [heapN[m], heapN[i]] = [heapN[i], heapN[m]];
        i = m;
      }
    }
    return top;
  };
  cost[a] = 0;
  push(h(a), a);
  let visits = 0;
  while (heapF.length && visits++ < maxVisit) {
    const n = pop();
    if (closed[n]) continue;
    closed[n] = 1;
    if (n === b) break;
    for (let e = g.start[n]; e < g.start[n + 1]; e++) {
      const m = g.to[e];
      if (closed[m]) continue;
      const c = cost[n] + Math.hypot(g.x[m] - g.x[n], g.z[m] - g.z[n]) + Math.max(0, g.y[m] - g.y[n]) * 0.6;
      if (c < cost[m]) {
        cost[m] = c;
        prev[m] = n;
        push(c + h(m), m);
      }
    }
  }
  if (prev[b] < 0) return null;
  const out: number[] = [];
  for (let n = b; n >= 0; n = prev[n]) out.push(n);
  return out.reverse();
}
