import { pointInPolygon, type P2 } from '../../geo';
import {
  DOORWAY, GROUND_GLASS, GROUND_REAR, HUB_CORNER, LAYOUT, OUTLINE, dist, fromTower, lerp2, lobby, offWall, offsetLine, toCampus, toTower, units, wing,
} from './footprint';
import { EST } from './mainBlockOverrides';

/**
 * The ground floor lobby's plan: `lobby` in main_block_layout.json, as tuned in mainBlockOverrides.ts, turned into walls, floors and solids, in world
 * metres unless a name says otherwise. Heights are over the lobby's floor. Numbers only: the geometry is in lobby.ts, the printed signs in lobbySigns.ts
 */
const E = LAYOUT.lobby;
type Pair = readonly number[];
const at = (p: Pair): P2 => lobby([p[0], p[1]]);
const line = (l: ReadonlyArray<Pair>): [P2, P2] => [at(l[0]), at(l[1])];

export { EST };

export const HEIGHTS = {
  floor: LAYOUT.levels.plinthY,
  door: E.heights.doorHead,
  soffit: E.heights.entranceGlassTop_canopySoffit,
  under: E.heights.ceilingUnderBalcony,
  corridor: E.heights.corridorCeiling,
  storey: LAYOUT.levels.floorToFloor,
  /** the lobby is open up to here: the underside of level 3 */
  top: LAYOUT.levels.floorToFloor * 3 - EST.slab,
} as const;

/** How a surface in the lobby answers its light (`seed` of SURF.INDOOR; lobbyShade.ts draws them) */
export const FINISH = {
  matt: 0, terrazzo: 1, granite: 2, light: 3, stone: 4, daylight: 5, tiles: 6, steel: 7, downlight: 8, panel: 9, satin: 10, wood: 11, outdoors: 12, glow: 13, frosted: 14,
} as const;

// ---------------------------------------------------------------- Corners
const A = (u: number, v: number): P2 => wing('A', [u, v]);
const B = (u: number, v: number): P2 => wing('B', [u, v]);
const C = (u: number, v: number): P2 => wing('C', [u, v]);
/** A wing's own [u, v] of a point */
export function along(id: 'A' | 'B' | 'C', [x, z]: P2): P2 {
  const b = (LAYOUT.wings[id].bearing * Math.PI) / 180;
  return [x * Math.sin(b) - z * Math.cos(b), x * Math.cos(b) + z * Math.sin(b)];
}
/** Where two lines meet */
function meet([a, b]: readonly [P2, P2], [c, d]: readonly [P2, P2]): P2 {
  const [rx, rz, sx, sz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / (rx * sz - rz * sx);
  return [a[0] + rx * t, a[1] + rz * t];
}

const [yellowNear, yellowFar] = line(E.yellowWallA.line as unknown as Pair[]);
const [bNear, bFar] = line(E.yellowWallB.line as unknown as Pair[]);
const [doorL, doorR] = line(E.darkDoor.line as unknown as Pair[]);
export const NAME_WALL = line(E.nameWall.line as unknown as Pair[]);
/** The granite round the lifts: it runs up to the corner of B's corridor */
export const LIFT_WALL: [P2, P2] = [B(E.lifts.at_B_uv[0][0], E.lifts.at_B_uv[0][1]), B(E.lifts.at_B_uv[1][0], E.lifts.at_B_uv[1][1])];
const liftU = E.lifts.at_B_uv[0][0];
const [bL] = E.corridors_est.B.v;
const [aL, aR] = E.corridors_est.A.v;
const leftU = along('A', at(EST.leftCorner))[0];
/** Behind the yellow wall of A's corridor: the side of the lift hall */
const backU = along('B', yellowNear)[0] + EST.wall;
/** B's right-hand wall, carried on in its own line to the closed doors */
const bDoors = meet([bNear, bFar], [B(EST.mouthB, 0), B(EST.mouthB, 10)]);

/** The balcony's edge, left to right as you walk in: straight at 45 degrees over the A side, then curved round the floor ring's centre */
const [runA, runB] = line(E.balcony.leftRun as unknown as Pair[]);
export const RING = { centre: at(E.ring.centre), inner: E.ring.innerRadius, outer: E.ring.outerRadius } as const;
/** The straight run goes on past the camera's view, up to the lobby's left wall */
const runEnd = meet([runA, runB], [A(leftU, 0), A(leftU, 10)]);
const arc = (seg: number): P2[] => {
  const { centre, radius, from, to } = E.balcony.arc;
  const a = (p: Pair) => Math.atan2(p[0] - centre[0], centre[1] - p[1]);
  const [a0, a1] = [a(from), a(to)];
  return Array.from({ length: seg + 1 }, (_, i): P2 => {
    const t = a0 + ((a1 - a0) * i) / seg;
    return at([centre[0] + Math.sin(t) * radius, centre[1] - Math.cos(t) * radius]);
  });
};
export const balconyEdge = (seg: number): P2[] => [runEnd, runA, ...arc(seg), NAME_WALL[0]];

// ---------------------------------------------------------------- Walls, clockwise from the left end of the entrance's glass: left to right as seen from inside
export type WallKind = 'white' | 'yellow' | 'granite' | 'end' | 'grey' | 'door' | 'name';
export interface RoomWall {
  a: P2;
  e: P2;
  kind: WallKind;
  /** its top over the floor: the open middle, or the ceiling under the balcony (a corridor's own ceiling hangs lower and hides the rest) */
  top: number;
  /** the closed doors at the end of this wing's corridor */
  end?: 'A' | 'B' | 'C';
  /** no dark stripes: the walls round C's mouth are yellow all over (8:45) */
  plain?: boolean;
  id?: string;
}
const [U, T] = [HEIGHTS.under, HEIGHTS.top];
const cv = EST.corridorC.v;
const cFrom = EST.corridorC.from;
const G = { left: GROUND_GLASS.left.map(fromTower), right: GROUND_GLASS.right.map(fromTower) };
const cBack = offWall(NAME_WALL[0], NAME_WALL[1], 0, -EST.wall);
const corners: Array<[P2, WallKind, number, Partial<RoomWall>?]> = [
  [G.left[0], 'white', T], // up to the outer column
  [at(E.outerColumns.centres[0]), 'white', T],
  [at(EST.leftCorner), 'white', T],
  [runEnd, 'white', U],
  [A(leftU, aL), 'yellow', U],
  [A(EST.mouthA, aL), 'end', U, { end: 'A' }],
  [A(EST.mouthA, aR), 'yellow', U, { id: 'A' }],
  [yellowFar, 'yellow', U, { id: 'notices' }],
  [yellowNear, 'yellow', U],
  [B(backU, along('B', yellowNear)[1]), 'yellow', U],
  [B(backU, E.lifts.at_B_uv[0][1]), 'yellow', U],
  [LIFT_WALL[0], 'granite', U, { id: 'lifts' }],
  [LIFT_WALL[1], 'yellow', U],
  [B(EST.mouthB, bL), 'end', U, { end: 'B' }],
  [bDoors, 'yellow', U, { id: 'B' }],
  [bNear, 'grey', U],
  [doorL, 'door', U, { id: 'door' }],
  [doorR, 'yellow', U, { id: 'office', plain: true }],
  [C(cFrom, cv[0]), 'yellow', U, { plain: true }],
  [C(EST.mouthC, cv[0]), 'end', U, { end: 'C' }],
  [C(EST.mouthC, cv[1]), 'yellow', U, { plain: true }],
  // the wall at C's mouth is angled (00:08:43)
  [C(cFrom + EST.corridorC.angled, cv[1]), 'yellow', U, { plain: true }],
  [C(cFrom - 0.05, cv[1] + EST.corridorC.angled), 'yellow', U, { plain: true }],
  [cBack, 'white', U],
  [NAME_WALL[0], 'name', T, { id: 'name' }],
  [NAME_WALL[1], 'white', T],
];
const lastCorner = G.right[2];
export const ROOM_WALLS: RoomWall[] = corners.map(([a, kind, top, more], i) => ({ a, e: corners[i + 1]?.[0] ?? lastCorner, kind, top, ...more }));

/** The glass between the porch and the lobby, left to right as you walk up to it, with the open doorway between the two halves */
const jamb = (s: 1 | -1): P2 => fromTower([s * DOORWAY.half, GROUND_GLASS.right[0][1]]);
export const GLASS_LINES: { left: P2[]; right: P2[] } = { left: [...G.left, jamb(-1)], right: [jamb(1), ...G.right] };
/** The whole ground floor you can walk: walls, then the glass */
export const ROOM: P2[] = [...corners.map(([p]) => p), ...[...GLASS_LINES.right].reverse(), ...[...GLASS_LINES.left].reverse().slice(0, -1)];
/** The three wings' corridors past their mouths, and the hall in front of the lifts */
export const CORRIDORS: Record<'A' | 'B' | 'C', P2[]> = {
  A: [A(leftU, aL), A(EST.mouthA, aL), A(EST.mouthA, aR), A(leftU, aR)],
  B: [B(liftU, bL), B(EST.mouthB, bL), bDoors, meet([bNear, bFar], [B(liftU, 0), B(liftU, 10)])],
  C: [C(cFrom + EST.corridorC.angled, cv[0]), C(EST.mouthC, cv[0]), C(EST.mouthC, cv[1]), C(cFrom + EST.corridorC.angled, cv[1])],
};
export const LIFT_HALL: P2[] = [B(backU, E.lifts.at_B_uv[0][1]), LIFT_WALL[0], LIFT_WALL[1], B(backU, bL)];
/** The open middle, up to level 3 (dashed in `lobby_plan.png`) */
export const voidEdge = (seg = 10): P2[] => [
  G.left[0], at(E.outerColumns.centres[0]), at(EST.leftCorner), ...balconyEdge(seg), NAME_WALL[1], G.right[2], ...[...GLASS_LINES.right].reverse().slice(1), ...[...GLASS_LINES.left].reverse().slice(0, -1),
];
/** Everything behind the balcony's edge, under its ceiling: the corridors past their mouths have their own, lower one */
export const underBalcony = (seg = 10): P2[] => [
  ...balconyEdge(seg), cBack, C(cFrom - 0.05, cv[1] + EST.corridorC.angled), C(cFrom + EST.corridorC.angled, cv[1]), C(cFrom + EST.corridorC.angled, cv[0]), C(cFrom, cv[0]),
  doorR, doorL, bNear, CORRIDORS.B[3], LIFT_WALL[1], LIFT_WALL[0], B(backU, E.lifts.at_B_uv[0][1]), B(backU, along('B', yellowNear)[1]), yellowNear, yellowFar, A(leftU, aR), A(leftU, aL),
];

// ---------------------------------------------------------------- The lamps
export const TILE = 0.6;
export interface Lamp { at: P2; /** over the floor */ y: number; /** half its width */ half: number; /** a square light panel, else a round recessed downlight */ panel?: boolean }
/** Every lamp set in the ground floor's ceilings: down the middle of each corridor, on a grid under the balcony, four panels in the lift hall. Est from the film */
export const LAMPS: readonly Lamp[] = ((): Lamp[] => {
  const out: Lamp[] = [];
  for (const c of Object.values(CORRIDORS)) {
    const [a, e] = [lerp2(c[0], c[3], 0.5), lerp2(c[1], c[2], 0.5)];
    const n = Math.max(1, Math.round(dist(a, e) / 2));
    for (let i = 0; i < n; i++) out.push({ at: lerp2(a, e, (i + 0.5) / n), y: HEIGHTS.corridor, half: 0.15 });
  }
  const below = underBalcony(14);
  const clear = ([x, z]: P2) => pointInPolygon(x, z, below) && !pointInPolygon(x, z, LIFT_HALL) && !Object.values(CORRIDORS).some((c) => pointInPolygon(x, z, c));
  for (let r = -10; r <= 5; r += 2) for (let i = 13; i <= 31; i += 2) {
    const p = lobby([r, i]);
    if (dist(p, RING.centre) > RING.outer + 0.5 && [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([x, z]) => clear([p[0] + x, p[1] + z]))) out.push({ at: p, y: HEIGHTS.under, half: 0.15 });
  }
  // whole tiles of the 0.6 m grid, which runs with B's walls
  const [[u0, v0], [u1, v1]] = [LIFT_HALL[0], LIFT_HALL[2]].map((p) => along('B', p));
  const tile = (n: number) => (Math.floor(n / TILE) + 0.5) * TILE;
  for (const s of [0.3, 0.74]) for (const t of [0.26, 0.76]) out.push({ at: B(tile(u0 + (u1 - u0) * t), tile(v0 + (v1 - v0) * s)), y: HEIGHTS.under - 0.02, half: 0.27, panel: true });
  return out;
})();

// ---------------------------------------------------------------- What stands in it
export const INNER_COLUMNS: P2[] = E.innerColumns.centres.map(at);
export const BOARD = ((): { a: P2; e: P2; h: number; thick: number } => {
  const [p, q] = line(E.directoryBoard.base as unknown as Pair[]);
  return { a: p, e: q, h: E.directoryBoard.height, thick: E.directoryBoard.thickness };
})();
export const SLATS = line(E.slatScreen.line as unknown as Pair[]);
/** The desk's front, from the board's end round to the glass, and its back */
export const DESK_FRONT: P2[] = E.receptionDesk.front.map(at);
/** Its top over the floor, metres */
export const DESK_TOP = E.receptionDesk.height;
export const DESK_BACK: P2[] = offsetLine(DESK_FRONT, -EST.deskDepth);
export const BENCHES: P2[][] = [...E.benches.blocks.map((k, i) => [...k.visible.map(at), ...EST.benchBacks[i].map(at)]), EST.benchNear.map(at)];
/** The raised step along the back of one of them */
export const BENCH_STEP: P2[] = EST.benchStep.at.map(at);
const SIGN_H: P2 = [EST.sign.top - EST.sign.height, EST.sign.top];
export const SIGNS: Record<'A' | 'B' | 'C', { at: P2; h: readonly number[]; look: P2 }> = {
  // each hangs across its corridor, so it faces whoever walks in
  A: { at: at(E.hangingSigns[0].at), h: SIGN_H, look: A(1, 0) },
  B: { at: at(E.hangingSigns[1].at), h: SIGN_H, look: B(1, 0) },
  C: { at: C(cFrom + 0.5, (cv[0] + cv[1]) / 2), h: SIGN_H, look: C(1, 0) },
};
/** A hanging sign's two ends, left and right as you walk in under it (2.2 to 1, as on the film) */
export function signEnds({ at: p, look }: { at: P2; look: P2 }): [P2, P2] {
  const k = EST.sign.width / 2 / Math.hypot(...look);
  return [[p[0] + look[1] * k, p[1] - look[0] * k], [p[0] - look[1] * k, p[1] + look[0] * k]];
}
export const LIFT_DOORS: P2[] = EST.lifts.v.map((v) => B(liftU, v));

// ---------------------------------------------------------------- Solids
/** The ground floor's outline with the lobby cut out of it: open at the front, where the glass stands on its own */
export const GROUND_OUTLINE: P2[] = [...GROUND_REAR, HUB_CORNER, lastCorner, ...[...corners].reverse().map(([p]) => p)];
/** The storeys round the open middle: the block's outline with the void cut out of it, through a slit in the tower's front bay. Over the canopy
 *  the front of the void stands half a metre in from the glass, behind the tower's own façade */
export const VOID_OUTLINE: P2[] = ((): P2[] => {
  const drum = LAYOUT.tower.drumRadius;
  const bay = fromTower([0, drum]);
  const k = OUTLINE.reduce((best, p, i) => (dist(p, bay) < dist(OUTLINE[best], bay) ? i : best), 0);
  const inward = (p: P2): P2 => { const [x, z] = toTower(p); return fromTower([x, z - 0.5]); };
  const slit = (x: number): P2[] => [fromTower([x, drum]), inward(fromTower([x, GROUND_GLASS.right[0][1]]))];
  const [right, left] = [slit(0.01), slit(-0.01)];
  return [
    ...OUTLINE.slice(0, k), ...right, inward(G.right[0]), inward(G.right[1]), NAME_WALL[1], ...[...balconyEdge(8)].reverse(),
    at(EST.leftCorner), G.left[0], inward(G.left[1]), inward(G.left[2]), ...[...left].reverse(), ...OUTLINE.slice(k + 1),
  ];
})();

// ---------------------------------------------------------------- Where the porch meets the glass
/** An arc of the porch, cut off where it would run into the lobby: its two ends, then along the glass (tower frame) */
export function outsideGlass(arc: readonly P2[]): P2[] {
  const glass = [...GLASS_LINES.left, ...GLASS_LINES.right].map(toTower);
  const room = ROOM.map(toTower);
  const out = arc.filter(([x, z]) => !pointInPolygon(x, z, room));
  const cross = (a: P2, b: P2): { p: P2; i: number } | null => {
    for (let i = 0; i < glass.length - 1; i++) {
      const [c, d] = [glass[i], glass[i + 1]];
      const [rx, rz, sx, sz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
      const den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den;
      const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { p: [a[0] + rx * t, a[1] + rz * t], i };
    }
    return null;
  };
  const first = arc.indexOf(out[0]);
  const last = arc.indexOf(out[out.length - 1]);
  const start = first > 0 ? cross(out[0], arc[first - 1]) : null;
  const end = last < arc.length - 1 ? cross(out[out.length - 1], arc[last + 1]) : null;
  const from = start ? start.i + 1 : 0;
  const to = end ? end.i + 1 : glass.length;
  return [...(start ? [start.p] : []), ...out, ...(end ? [end.p] : []), ...glass.slice(from, to).reverse()];
}

// ---------------------------------------------------------------- In the game's units
const [ox, oz] = toCampus(lobby([0, 0]));
const m = units(1);
const [rx, rz] = ((p: P2): P2 => [(p[0] - ox) / m, (p[1] - oz) / m])(toCampus(lobby([1, 0])));
/** A point of the campus in the lobby's [r, i] metres */
export function toLobby(x: number, z: number): P2 {
  const [dx, dz] = [(x - ox) / m, (z - oz) / m];
  const n = rx * rx + rz * rz;
  // i runs into the building, 90 degrees to the left of r seen from above
  return [(dx * rx + dz * rz) / n, (dx * rz - dz * rx) / n];
}
const ROOM_CAMPUS = ROOM.map(toCampus);
const TOP_CAMPUS = units(HEIGHTS.floor + HEIGHTS.top);
/** Whether a point is in the lobby. `was`: its last answer, which moves the line in the doorway a little so nobody flickers on it */
export function inLobby(x: number, y: number, z: number, was = false): boolean {
  if (!(y < TOP_CAMPUS) || !Number.isFinite(x + z)) return false;
  const [r, i] = toLobby(x, z);
  if (i < 0.6 && Math.abs(r) < DOORWAY.half + 0.3) return i > (was ? -0.35 : 0.35);
  return pointInPolygon(x, z, ROOM_CAMPUS);
}
/** Where you stand to read the board (in front of its face) and to call a lift (between the two doors), with their reach in the game's units */
const spot = (p: P2, reach: number) => { const [x, z] = toCampus(p); return { x, z, reach }; };
export const BOARD_SPOT = spot(offWall(BOARD.a, BOARD.e, dist(BOARD.a, BOARD.e) / 2, 0.8), 1.5);
/** In front of the reception's long side, and where a friend's parcel sets you down there, facing the desk (seasons/christmas/fun.ts) */
export const DESK_SPOT = spot(offWall(DESK_FRONT[2], DESK_FRONT[3], dist(DESK_FRONT[2], DESK_FRONT[3]) / 2, 0.8), 2);
export const DESK_ARRIVAL = ((): { position: [number, number, number]; yaw: number } => {
  const [x, z] = toCampus([(DESK_FRONT[2][0] + DESK_FRONT[3][0]) / 2, (DESK_FRONT[2][1] + DESK_FRONT[3][1]) / 2]);
  return { position: [DESK_SPOT.x, units(HEIGHTS.floor) + 1.2, DESK_SPOT.z], yaw: Math.atan2(DESK_SPOT.x - x, DESK_SPOT.z - z) };
})();
export const LIFT_SPOT = spot(B(liftU - 1.2, (EST.lifts.v[0] + EST.lifts.v[1]) / 2), 2.2);
/** The closed doors at the ends of the corridors, and where you stand in front of them */
export const WING_DOORS = Object.fromEntries(ROOM_WALLS.flatMap((w) => (w.end ? [[w.end, w]] : []))) as Record<'A' | 'B' | 'C', RoomWall>;
export const WING_SPOTS = Object.entries(WING_DOORS).map(([id, { a, e }]) => ({ wing: id as 'A' | 'B' | 'C', ...spot(offWall(a, e, dist(a, e) / 2, 1.2), 2.1) }));
/** The wing whose doors you stand at, if any */
export const wingAt = (x: number, z: number): 'A' | 'B' | 'C' | null => WING_SPOTS.find((s) => Math.hypot(x - s.x, z - s.z) < s.reach)?.wing ?? null;

/** For the shaders' fake reflections and lamp light: floor, ceilings and glass line, the ring light's centre and radius, the box round the room */
export const LOBBY_LIGHT = ((): {
  floor: number; ceiling: number; top: number; glass: number; ring: { x: number; z: number; r: number }; door: { x: number; half: number }; room: { x: P2; z: P2 };
} => {
  const [x, z] = toCampus(RING.centre);
  const span = (k: 0 | 1): P2 => [Math.min(...ROOM_CAMPUS.map((p) => p[k])), Math.max(...ROOM_CAMPUS.map((p) => p[k]))];
  return {
    floor: units(HEIGHTS.floor), ceiling: units(HEIGHTS.floor + HEIGHTS.under), top: TOP_CAMPUS, glass: oz,
    ring: { x, z, r: units((RING.inner + RING.outer) / 2) }, door: { x: ox, half: units(E.entranceGlass.line[1][0]) }, room: { x: span(0), z: span(1) },
  };
})();
