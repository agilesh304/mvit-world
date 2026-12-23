import type { P2 } from '../../geo';
import L from '../../../../../docs/main-block-spec/main_block_layout.json';

/**
 * The main block as measured. `docs/main-block-spec/main_block_layout.json` is the one source of every dimension: this file reads it, turns its
 * frames into one another and joins the wings into one outline. Nothing here builds geometry, so layout.ts, the minimap and verify can use it.
 *
 * Three frames, all in metres: *world* (x east, z south, origin under the entrance tower), each wing's own [u, v] (u outwards along its bearing,
 * v 90 degrees clockwise from it) and the lobby's [r, i]. `toCampus` is the only step from metres to the game.
 */
export { L as LAYOUT };

const DEG = Math.PI / 180;

/**
 * The ONE parent transform: the whole block turns, scales and moves together, and no part is ever resized on its own. 0.71 units to the metre
 * keeps the entrance columns, the canopy, the courtyard's rim, the APJ plaza and the wedge planter where they already met the old model; the turn
 * faces the tower down the campus's hero axis (x = 0) to the Buddha and the gate
 */
export const SITE = { x: 0, z: -18.2, turn: 83 * DEG, scale: 0.71 } as const;
const [SC, SS] = [Math.cos(SITE.turn), Math.sin(SITE.turn)];
/** World metres to campus units */
export const toCampus = ([x, z]: P2): P2 => [SITE.x + SITE.scale * (SC * x - SS * z), SITE.z + SITE.scale * (SS * x + SC * z)];
/** A height or a length in metres, in campus units */
export const units = (metres: number): number => metres * SITE.scale;

// ---------------------------------------------------------------- Frames
export type WingId = 'A' | 'B' | 'C';
/** A wing's [u, v] to world metres */
export function wing(id: WingId, [u, v]: P2): P2 {
  const b = L.wings[id].bearing * DEG;
  return [u * Math.sin(b) + v * Math.cos(b), -u * Math.cos(b) + v * Math.sin(b)];
}
/** The lobby's [r, i] to world metres (`lobby.frame.toWorld`) */
export const lobby = ([r, i]: P2): P2 => [4.88 + 0.087 * r - 0.996 * i, 0.43 - 0.996 * r - 0.087 * i];

const FACE = L.tower.frontBearing * DEG;
/** Turn of the tower's own frame: x to the right as you walk up to it, z out towards you, origin on the tower's axis */
export const TOWER_TURN = Math.PI - FACE;
/** World metres to the tower's frame, and back */
export const toTower = ([x, z]: P2): P2 => [-x * Math.cos(FACE) - z * Math.sin(FACE), x * Math.sin(FACE) - z * Math.cos(FACE)];
export const fromTower = ([x, z]: P2): P2 => [-x * Math.cos(FACE) + z * Math.sin(FACE), -x * Math.sin(FACE) - z * Math.cos(FACE)];
export const lobbyInTower = (p: P2): P2 => toTower(lobby(p));

// ---------------------------------------------------------------- Heights
export const FLOORS = L.levels.wingFloors;
/** Finished floor `f` (0 = ground) */
export const floorY = (f: number): number => L.levels.plinthY + f * L.levels.floorToFloor;
export const ROOF_Y = L.levels.wingRoofSlabY;
export const WALL_TOP = L.levels.wallTopY;
/** Middle of the pipe of the steel halo, level with the disc's edge */
export const HALO_METRES = L.levels.towerDiscTopY - 0.3;

// ---------------------------------------------------------------- Small vector helpers
export const dist = (a: P2, b: P2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** `d` out of a wall that runs from a to e, left to right seen from outside, `s` metres along it */
export function offWall(a: P2, e: P2, s: number, d: number): P2 {
  const l = dist(a, e) || 1;
  const [dx, dz] = [(e[0] - a[0]) / l, (e[1] - a[1]) / l];
  return [a[0] + dx * s - dz * d, a[1] + dz * s + dx * d];
}
/** An open line moved sideways by `d` (positive to the left of travel's outside, the same side as `offWall`), mitred at its corners */
export function offsetLine(pts: readonly P2[], d: number): P2[] {
  return pts.map((p, i) => {
    const n = (a: P2, b: P2): P2 => { const l = dist(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    const n0 = n(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]);
    const n1 = n(pts[Math.min(pts.length - 2, i)], pts[Math.min(pts.length - 1, i + 1)]);
    const m: P2 = [n0[0] + n1[0], n0[1] + n1[1]];
    const q = m[0] * m[0] + m[1] * m[1];
    const k = Math.min(1.7, 2 / Math.max(q, 0.6));
    return [p[0] + m[0] * k * d, p[1] + m[1] * k * d];
  });
}

// ---------------------------------------------------------------- C wing: the curve
type Raw = ReadonlyArray<ReadonlyArray<number | string>>;
const points = (raw: Raw): Array<P2 | null> => raw.map((p) => (typeof p[0] === 'number' ? ([p[0], p[1]] as unknown as P2) : null));
const A = (points(L.wings.A.footprint_uv) as P2[]).map((p) => wing('A', p));
const B = (points(L.wings.B.footprint_uv) as P2[]).map((p) => wing('B', p));
const cRaw = points(L.wings.C.footprint_uv);
/** ["arc", R] stands between two corners of C's footprint */
const cArc = cRaw.indexOf(null);
const C = cRaw.map((p) => (p ? wing('C', p) : ([0, 0] as P2)));
const HUB = points(L.hub.footprint_xz) as P2[];

const CURVE = ((): { centre: P2; from: P2; length: number; turn: 1 | -1 } => {
  const R = L.facades.C_curved_east.arcRadius;
  const [p0, p1] = [C[cArc + 1], C[cArc - 1]]; // s runs from the tower's side (Y1) to the north
  const chord = dist(p0, p1);
  const h = Math.sqrt(R * R - (chord / 2) ** 2);
  // the centre lies out over the courtyard: the arc bows into the building
  const out = offWall(p0, p1, chord / 2, h);
  const cross = (p0[0] - out[0]) * (p1[1] - out[1]) - (p0[1] - out[1]) * (p1[0] - out[0]);
  return { centre: out, from: p0, length: 2 * R * Math.asin(chord / 2 / R), turn: cross > 0 ? 1 : -1 };
})();
/** A point of the yellow curve `s` metres from Y1's centre (`s_centres`) */
export function curveAt(s: number): P2 {
  const { centre, from, turn } = CURVE;
  const a = (turn * s) / L.facades.C_curved_east.arcRadius;
  const [x, z] = [from[0] - centre[0], from[1] - centre[1]];
  return [centre[0] + x * Math.cos(a) - z * Math.sin(a), centre[1] + x * Math.sin(a) + z * Math.cos(a)];
}

const S = L.facades.C_curved_east.s_centres;
/** Y1..Y7 on the curve; Y8 stands 5.0 m past Y7, after the fold (`after_Y7`: about 30 degrees, a 3.8 m bay between them) */
export const YELLOW_S = [S.Y1, S.Y2, S.Y3, S.Y4, S.Y5, S.Y6, S.Y7] as const;
export const FOLD = { deg: 30, step: 5.0 } as const;
export const STACK_S = S.MAROON;
const CURVE_END = curveAt(CURVE.length);
export const Y8: P2 = ((): P2 => {
  const y7 = curveAt(S.Y7);
  const back = curveAt(S.Y7 - 0.01);
  const next = C[cArc - 2];
  const t: P2 = [(y7[0] - back[0]) / 0.01, (y7[1] - back[1]) / 0.01];
  const away = Math.sign(t[0] * (next[1] - y7[1]) - t[1] * (next[0] - y7[0])) * FOLD.deg * DEG;
  return [y7[0] + (t[0] * Math.cos(away) - t[1] * Math.sin(away)) * FOLD.step, y7[1] + (t[0] * Math.sin(away) + t[1] * Math.cos(away)) * FOLD.step];
})();

// ---------------------------------------------------------------- Façade lines, left to right as you look at them
export interface Wall { a: P2; e: P2 }
/** C from the tower: the recess, the white section, the grey return to Y1, then the pilasters' own stations, the gable past Y8 */
export const C_WALLS = {
  recess: { a: HUB[2], e: C[C.length - 1] },
  white: { a: C[C.length - 1], e: C[C.length - 2] },
  greyReturn: { a: C[C.length - 2], e: C[C.length - 3] },
  gable: { a: Y8, e: C[cArc - 2] },
} as const;
/** A from its outer corner to the tower: the front plane, the step back, the inner plane; and the end face from the stair turret to the corner */
export const A_WALLS = {
  outer: { a: A[6], e: A[7] },
  step: { a: A[7], e: A[8] },
  inner: { a: A[8], e: A[9] },
  end: { a: wing('A', [L.wings.A.footprint_uv[6][0], 13]), e: A[6] },
} as const;

// ---------------------------------------------------------------- The tower's plan
/** The entrance columns carry the front bay (tower frame) */
export const COLUMNS: readonly P2[] = L.lobby.entranceColumns.centres.map((p) => lobbyInTower(p as unknown as P2));
const DRUM = L.tower.drumRadius;
const half = Math.atan2(COLUMNS[1][0], COLUMNS[1][1]);
/** The curved front bay between the columns, left to right (tower frame) */
export const frontBay = (r = DRUM, seg = 8): P2[] => Array.from({ length: seg + 1 }, (_, i): P2 => {
  const a = -half + (2 * half * i) / seg;
  return [Math.sin(a) * r, Math.cos(a) * r];
});
/** The whole front of the tower above the canopy: the left facets that join A, the bay, the flat reflective facet back to C (tower frame) */
export const TOWER_FRONT = {
  left: [toTower(A[9]), toTower(HUB[6]), COLUMNS[0]] as P2[],
  right: [COLUMNS[1], toTower(HUB[3]), toTower(HUB[2])] as P2[],
} as const;
export const towerFront = (seg = 8): P2[] => [...TOWER_FRONT.left.slice(0, 2), ...frontBay(DRUM, seg), ...TOWER_FRONT.right.slice(1)];

// ---------------------------------------------------------------- Outlines
/** Where A's back edge (v = 27) runs into B's near side (v = -5.5): the two wings are at right angles, so one's u is the other's v */
const AB_CORNER = wing('B', [L.wings.A.footprint_uv[0][1], L.wings.B.footprint_uv[0][1]]);
/** Stations of the curve kept as corners of the outline: at 6 m apart the chord stands 5 cm off the 95 m arc */
const curveLine = (cuts: readonly number[]): P2[] => cuts.map(curveAt);
const back = (from: P2): P2[] => [
  A[8], A[7], A[6], A[5], A[4], A[3], A[2], A[1], AB_CORNER,
  B[1], B[2], B[3], B[4], HUB[0],
  C[0], C[1], C[2], C[3], C[4], C[5], C[6], from, Y8,
];
const REAR = back(C[cArc - 2]);

/** One outline round the three wings, the hub and the tower's front (world metres): the roof's edge and the wall above the canopy */
export const OUTLINE: P2[] = [
  A[9], ...REAR, CURVE_END,
  ...curveLine([S.Y6, S.Y5, S.Y4, S.MAROON, S.Y3, S.Y2, S.Y1]),
  C[C.length - 2], C[C.length - 1], HUB[2],
  ...[...towerFront(6)].reverse().slice(1, -1).map(fromTower),
];

/** The same without the tower: the line that carries a parapet, from the recess beside C round to A's inner end, left to right from outside */
export const WALL_LINE: P2[] = OUTLINE.slice(0, OUTLINE.indexOf(HUB[2]) + 1).reverse();

/** The doorway under the maroon stack: this wide, this deep into the wall (the JSON gives the dark doorway, not its depth) */
export const STACK_DOOR = { half: 1.2, depth: 1.5, head: 2.9 } as const;
const stackDoor = (): P2[] => {
  const [a, e] = [curveAt(STACK_S - STACK_DOOR.half), curveAt(STACK_S + STACK_DOOR.half)];
  const w = dist(a, e);
  return [e, offWall(a, e, w, -STACK_DOOR.depth), offWall(a, e, 0, -STACK_DOOR.depth), a];
};
/** The doorway between the open glass doors: walkable up to the lobby (which PASS 2 builds) */
export const DOORWAY = { half: L.lobby.entranceGlass.doorOpening[1][0], depth: 1.5 } as const;
const T = L.lobby.entranceGlass;
/** The glass of the ground floor, left to right (tower frame): the side that angles back to A, the front with its doorway, the side to C */
export const GROUND_GLASS = {
  left: [lobbyInTower(T.sideGlassLeft[1] as unknown as P2), lobbyInTower(T.sideGlassLeft[0] as unknown as P2), lobbyInTower(T.line[0] as unknown as P2)] as P2[],
  right: [lobbyInTower(T.line[1] as unknown as P2), lobbyInTower(T.sideGlassRight[0] as unknown as P2), lobbyInTower(T.sideGlassRight[1] as unknown as P2)] as P2[],
} as const;
/** The dark panel that closes the undercroft on the C side (tower frame), left to right */
export const MURAL: Wall = { a: GROUND_GLASS.right[2], e: toTower(HUB[2]) };
/** The same outline at ground level, under the canopy: the lobby's glass, both doorways cut in, and the open corners under the tower's facets */
export const GROUND_OUTLINE: P2[] = [
  A[9], ...REAR, CURVE_END,
  ...curveLine([S.Y6, S.Y5, S.Y4]), ...stackDoor(), ...curveLine([S.Y3, S.Y2, S.Y1]),
  C[C.length - 2], C[C.length - 1], HUB[2],
  ...([
    ...[...GROUND_GLASS.right].reverse(),
    [DOORWAY.half, GROUND_GLASS.right[0][1]], [DOORWAY.half, GROUND_GLASS.right[0][1] - DOORWAY.depth],
    [-DOORWAY.half, GROUND_GLASS.right[0][1] - DOORWAY.depth], [-DOORWAY.half, GROUND_GLASS.right[0][1]],
    ...[...GROUND_GLASS.left].reverse(),
  ] as P2[]).map(fromTower),
];

/** The plain edges nobody has photographed: B's three sides, the back and the ends of C, the back of A. Left to right from outside */
export const PLAIN_WALLS: Array<Wall & { wing: WingId }> = (() => {
  const run = (id: WingId, pts: P2[]) => pts.slice(1).map((e, i) => ({ a: e, e: pts[i], wing: id }));
  return [
    ...run('A', [A[5], A[4], A[3], A[2], A[1], AB_CORNER]),
    ...run('B', [AB_CORNER, B[1], B[2], B[3], B[4], HUB[0]]),
    ...run('C', [HUB[0], C[0], C[1], C[2], C[3], C[4], C[5], C[6], C[cArc - 2]]),
  ];
})();

export const TURRETS = (['A', 'B', 'C'] as const).map((id) => {
  const t = L.wings[id].stairTurret;
  return { wing: id, p: wing(id, [t.u, t.v]), r: t.r, top: t.topY };
});
export const PROW: P2[] = (points(L.maroonProw.footprint_uv) as P2[]).map((p) => wing('A', p));
export const ROOF_ROOM_OUTLINES = [
  { pts: (points(L.wings.B.roofRoom_uv) as P2[]).map((p) => wing('B', p)), h: L.wings.B.roofRoomH },
  { pts: (points(L.wings.C.roofRoom_uv) as P2[]).map((p) => wing('C', p)), h: L.wings.C.roofRoomH },
];
