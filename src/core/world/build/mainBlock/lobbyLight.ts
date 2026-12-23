import { pointInPolygon, type P2 } from '../../geo';
import { LAYOUT, dist, lerp2, toCampus, units } from './footprint';
import {
  BENCHES, BOARD, DESK_BACK, DESK_FRONT, GLASS_LINES, INNER_COLUMNS, LAMPS, LOBBY_LIGHT, ROOM, ROOM_WALLS, SLATS, balconyEdge, voidEdge,
} from './lobbyPlan';

/**
 * The lobby's light, worked out once on the CPU from its plan and kept as one small picture seen from above (surfaces.ts `getLobbyMap`): soft contact
 * shade, the pools under the lamps, how much daylight finds its way in. The indoor shader (materials.ts `shadeIndoor`) reads it for every pixel
 * in there, on Smooth as well, so the room has depth with no lamp object, no shadow map and no lightmap to unwrap.
 *
 * Two squares one over the other, RGBA, 0..1:
 * - lower: R open floor (dark under and beside whatever stands on it), G distance to the walls (dark in the corners), B metres to the nearest lamp
 *   over `LAMP_REACH`, A how close a yellow wall is (it tints what is beside it)
 * - upper: R the warm light under the reception desk, G 1 in the open middle and 0 under the balcony, B daylight from the glass, round the columns
 *   and the corners, A how close the orange balcony's edge is
 */
export const LOBBY_MAP_SIZE = 256;
export const LAMP_REACH = 3.2;
const EDGE = 0.9;
/** The square of ground the picture covers, in the game's units: its corner and its side */
export const LOBBY_MAP_BOX = ((): { x: number; z: number; side: number } => {
  const { x, z } = LOBBY_LIGHT.room;
  const side = Math.max(x[1] - x[0], z[1] - z[0]) + 2 * units(EDGE);
  return { x: (x[0] + x[1] - side) / 2, z: (z[0] + z[1] - side) / 2, side };
})();

/** Square of the distance from a point to a segment (no Math.hypot in here: it is several times slower, and this runs two million times) */
function toSegment(x: number, z: number, a: P2, e: P2): number {
  const dx = e[0] - a[0];
  const dz = e[1] - a[1];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  const qx = x - a[0] - dx * t;
  const qz = z - a[1] - dz * t;
  return qx * qx + qz * qz;
}
let baked: Uint8Array | null = null;
/** `LOBBY_MAP_SIZE` wide, twice as high */
export function bakeLobby(): Uint8Array {
  if (baked) return baked;
  const n = LOBBY_MAP_SIZE;
  const m = units(1);
  // everything in metres along the game's own axes
  const at = (p: P2): P2 => { const [x, z] = toCampus(p); return [x / m, z / m]; };
  const line = (l: readonly P2[]) => l.map(at);
  const room = line(ROOM);
  const walls = ROOM_WALLS.map((w) => ({ a: at(w.a), e: at(w.e), yellow: w.kind === 'yellow' }));
  const E = LAYOUT.lobby;
  const desk = line([...DESK_FRONT, ...[...DESK_BACK].reverse()]);
  const board = ((): P2[] => {
    const [dx, dz] = [BOARD.e[0] - BOARD.a[0], BOARD.e[1] - BOARD.a[1]];
    const k = BOARD.thick / Math.hypot(dx, dz);
    return line([BOARD.a, BOARD.e, [BOARD.e[0] + dz * k, BOARD.e[1] - dx * k], [BOARD.a[0] + dz * k, BOARD.a[1] - dx * k]]);
  })();
  const round = ([x, z]: P2, r: number, k = 10): P2[] => Array.from({ length: k }, (_, i) => [x + Math.cos((i / k) * 2 * Math.PI) * r, z + Math.sin((i / k) * 2 * Math.PI) * r]);
  const columns = INNER_COLUMNS.map((c) => round(at(c), E.innerColumns.diameter / 2));
  /** What stands on the floor: its outline, how far its shade reaches and how deep it is */
  const things: Array<{ pts: P2[]; reach: number; deep: number }> = [
    { pts: desk, reach: 0.5, deep: 0.62 }, { pts: board, reach: 0.4, deep: 0.55 }, { pts: line(SLATS), reach: 0.28, deep: 0.42 },
    ...BENCHES.map((b) => ({ pts: line(b), reach: 0.32, deep: 0.6 })), ...columns.map((pts) => ({ pts, reach: 0.42, deep: 0.5 })),
  ];
  const lamps = LAMPS.map((l) => at(l.at));
  const middle = line(voidEdge(14));
  const edge = line(balconyEdge(14));
  const front = line(DESK_FRONT);
  // the glass as a row of small windows, and what stands in their way
  const panes: Array<{ p: P2; w: number; n: P2 }> = [];
  for (const l of [[...GLASS_LINES.left, ...GLASS_LINES.right]]) for (let i = 0; i < l.length - 1; i++) {
    const [a, e] = [at(l[i]), at(l[i + 1])];
    const len = dist(a, e);
    const k = Math.max(1, Math.round(len / 1.1));
    for (let j = 0; j < k; j++) panes.push({ p: lerp2(a, e, (j + 0.5) / k), w: len / k, n: [(e[1] - a[1]) / len, -(e[0] - a[0]) / len] });
  }
  const blocks = new Float64Array([...walls.map((w): [P2, P2] => [w.a, w.e]), ...[board, ...columns].flatMap((pts) => pts.map((p, i): [P2, P2] => [p, pts[(i + 1) % pts.length]]))].flatMap(([a, e]) => [...a, ...e]));

  const out = new Uint8Array(n * n * 2 * 4);
  for (let k = 2; k < n * n * 4; k += 4) out[k] = 255; // no lamp anywhere past the walls, or polished stone mirrors a wall of light there
  const inside = new Uint8Array(n * n);
  const side = LOBBY_MAP_BOX.side / m;
  const [ox, oz] = [LOBBY_MAP_BOX.x / m, LOBBY_MAP_BOX.z / m];
  /** How much of the horizon is glass, seen from a point: daylight with every wall, column and the board in its way */
  const daylight = (x: number, z: number): number => {
    let sum = 0;
    let near = 9;
    for (const { p, w, n: [nx, nz] } of panes) {
      const dx = x - p[0];
      const dz = z - p[1];
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-3;
      near = Math.min(near, d);
      // a hair off the glass, so that the corner posts of its own line never count
      const qx = p[0] + (dx / d) * 0.12;
      const qz = p[1] + (dz / d) * 0.12;
      let free = true;
      for (let k = 0; k < blocks.length && free; k += 4) {
        const ax = blocks[k];
        const az = blocks[k + 1];
        const ex = blocks[k + 2];
        const ez = blocks[k + 3];
        if (((ex - ax) * (z - az) - (ez - az) * (x - ax)) * ((ex - ax) * (qz - az) - (ez - az) * (qx - ax)) >= 0) continue;
        free = ((qx - x) * (az - z) - (qz - z) * (ax - x)) * ((qx - x) * (ez - z) - (qz - z) * (ex - x)) >= 0;
      }
      if (free) sum += ((Math.abs(dx * nx + dz * nz) / d) * w) / Math.max(d, 1.2) / (1 + (d / 15) ** 2);
    }
    return Math.min(1, Math.max((sum / Math.PI) ** 0.8 * 1.05, 1.5 - near)); // right behind a pane it is as bright as it gets
  };
  // it changes slowly: every fourth pixel is worked out, the rest lie between them
  const STEP = 4;
  const coarse = new Map<number, number>();
  const dayAt = (i: number, j: number): number => {
    const [i0, j0] = [Math.floor(i / STEP), Math.floor(j / STEP)];
    let [sum, all] = [0, 0];
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const key = (j0 + b) * n + i0 + a;
      const [x, z] = [ox + (((i0 + a) * STEP + 0.5) / n) * side, oz + (((j0 + b) * STEP + 0.5) / n) * side];
      if (!coarse.has(key)) coarse.set(key, pointInPolygon(x, z, room) ? daylight(x, z) : -1);
      const v = coarse.get(key)!;
      if (v < 0) continue; // behind a wall
      const w = (1 - Math.abs(i / STEP - i0 - a)) * (1 - Math.abs(j / STEP - j0 - b)) + 1e-3;
      sum += v * w;
      all += w;
    }
    return all ? sum / all : daylight(ox + ((i + 0.5) / n) * side, oz + ((j + 0.5) / n) * side);
  };
  const put = (k: number, v: readonly number[]) => v.forEach((c, i) => { out[k + i] = Math.round(Math.min(1, Math.max(0, c)) * 255); });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, z] = [ox + ((i + 0.5) / n) * side, oz + ((j + 0.5) / n) * side];
    if (!pointInPolygon(x, z, room)) continue;
    inside[j * n + i] = 1;
    let [open, corner, plain, orange, glow] = [1, 1, 1, 81, 81];
    for (const w of walls) {
      const q = toSegment(x, z, w.a, w.e);
      if (q > 16) continue;
      const d = Math.sqrt(q);
      open *= 1 - 0.34 * Math.exp(-d / 0.3);
      corner *= 1 - 0.42 * Math.exp(-d / 0.55);
      if (w.yellow) plain *= 1 - 0.75 * Math.exp(-d / 1.3);
    }
    for (const { pts, reach, deep } of things) {
      let q = 81;
      for (let k = 0; k < pts.length; k++) q = Math.min(q, toSegment(x, z, pts[k], pts[(k + 1) % pts.length]));
      if (q > 9) continue;
      const d = Math.sqrt(q);
      open *= pts.length > 2 && pointInPolygon(x, z, pts) ? 0.2 : 1 - deep * Math.exp(-d / reach);
    }
    let lamp = 0;
    for (const l of lamps) { const q = (x - l[0]) ** 2 + (z - l[1]) ** 2; if (q < 16) lamp += Math.exp(-q / 0.3); }
    const toLamp = lamp > 0 ? Math.sqrt(Math.max(0, -0.3 * Math.log(lamp))) : LAMP_REACH;
    for (let k = 0; k < edge.length - 1; k++) orange = Math.min(orange, toSegment(x, z, edge[k], edge[k + 1]));
    for (let k = 0; k < front.length - 1; k++) glow = Math.min(glow, toSegment(x, z, front[k], front[k + 1]));
    [orange, glow] = [Math.sqrt(orange), Math.sqrt(glow)];
    const isOpen = pointInPolygon(x, z, middle);
    const mid = 0.5 + (isOpen ? 0.5 : -0.5) * Math.min(1, orange / 0.7);
    const k = (j * n + i) * 4;
    put(k, [open, corner, toLamp / LAMP_REACH, 1 - plain]);
    put(k + n * n * 4, [Math.exp(-glow / 0.4), mid, dayAt(i, j), Math.exp(-orange / 1.1)]);
  }
  // the walls' own pixels take after the floor beside them, so nothing dark bleeds in along a wall
  for (let pass = 0; pass < 4; pass++) {
    const was = inside.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const c = j * n + i;
      if (was[c]) continue;
      const near = [c - 1, c + 1, c - n, c + n, c - n - 1, c - n + 1, c + n - 1, c + n + 1].filter((q) => was[q]);
      if (!near.length) continue;
      inside[c] = 1;
      for (const half of [0, n * n]) for (let ch = 0; ch < 4; ch++) out[(c + half) * 4 + ch] = near.reduce((v, q) => v + out[(q + half) * 4 + ch], 0) / near.length;
    }
  }
  baked = out;
  return out;
}
