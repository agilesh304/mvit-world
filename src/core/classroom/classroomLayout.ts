/**
 * The classroom in the Main Block (Last Bench Dodge and the Digital Board), measured from the user's clip (`tmp_refs/Mvit_classroomV.mp4`):
 * pale warm cream walls under a tall ceiling, a low concrete podium along the front, the grey-green chalkboard with a tube light over it,
 * the whiteboard and the navy notice board to its right, the Digital Board on the clean stretch of front wall to its left, the teacher's
 * open metal-frame table; the black-framed half-glass door near the front of the left wall, the poster further back and the projector on
 * the ceiling; the right wall one long bank of metal-grilled windows with ventilators over them and gathered denim-navy curtains, broken
 * only by a pillar; three columns of slim steel-framed desks with separate benches, the back row 1.5 m off the back wall (room to stand behind it).
 *
 * One local frame, in metres: x across the room (the door wall at -w/2, the window wall at +w/2), y up from the floor, z from the front
 * wall (the chalkboard, z 0) to the back wall (z d). Students face -z. The room stands in the world at `CLASS_ORIGIN`, axis-aligned: the
 * campus sleeps with nothing kept (`hibernate: 'indoor'`) while it is drawn, so its place only has to keep the floor at world y 0 (the
 * surface shader darkens paint below 0.9 m of world height: the scuffed skirting).
 */

export type V3 = readonly [number, number, number];

export const ROOM = { w: 8.0, d: 10.0, h: 3.75 } as const;
const HW = ROOM.w / 2;

/** Where the room's local origin (the middle of the front wall, on the floor) stands in the world: inside the Main Block, behind the rotunda */
export const CLASS_ORIGIN: V3 = [0, 0, -40];
export const toWorld = ([x, y, z]: V3): [number, number, number] => [x + CLASS_ORIGIN[0], y + CLASS_ORIGIN[1], z + CLASS_ORIGIN[2]];

/** The raised strip along the front: the lecturers walk here */
export const PODIUM = { z1: 2.0, h: 0.18 } as const;

/** The green chalkboard on the front wall (x centre and width, y from the floor) */
export const CHALKBOARD = { x: -0.15, w: 3.6, y0: 1.05, y1: 2.25 } as const;
export const WHITEBOARD = { x: 2.28, w: 0.62, y0: 1.62, y1: 2.22 } as const;
export const NOTICE_BOARD = { x: 3.06, w: 0.55, y0: 1.66, y1: 2.18 } as const;
/** The tube light over the chalkboard */
export const BOARD_TUBE = { x: CHALKBOARD.x, y: 2.78, len: 1.22 } as const;
/** The teacher's metal-frame table, on the podium to the right of the board */
export const TEACHER_DESK = { x: 1.7, z: 1.25, w: 1.1, d: 0.6, h: 0.76 } as const;
/** The pillars: the front-right corner and the one that breaks the window bank (x0..x1, z0..z1) */
export const PILLARS = [
  { x0: HW - 0.28, x1: HW, z0: 0, z1: 0.45 },
  { x0: HW - 0.22, x1: HW, z0: 4.55, z1: 4.95 },
] as const;

/** The half-glass door near the front of the left wall: centre along z, width, height; the glass from `glass` up */
export const DOOR = { z: 1.55, w: 0.95, h: 2.15, glass: 1.15 } as const;
/** The poster on the left wall behind the door, at a reading height where the hub and the bench views both see it whole (4:5) */
export const POSTER = { z: 3.95, w: 0.9, y0: 1.42, y1: 2.545 } as const;
/** The switchboard by the door */
export const SWITCHBOARD = { z: 2.45, y: 1.38, w: 0.34, h: 0.12 } as const;
/** The projector, hung from the ceiling over the left column, lens to the board */
export const PROJECTOR = { x: -0.6, z: 4.2, drop: 0.5 } as const;

/**
 * The right wall's bank of grilled windows (z0..z1), either side of the pillar: the sill, the transom between the tall lower lights and the
 * row of ventilators over them, and the opening's head near the ceiling
 */
export const WINDOWS = [
  { z0: 0.75, z1: 4.45 },
  { z0: 5.05, z1: 9.35 },
] as const;
export const WINDOW_SILL = 0.9;
export const WINDOW_TRANSOM = 2.62;
export const WINDOW_HEAD = 3.22;

/**
 * The Digital Board ("Concept of the Day"): a smart screen on the front wall's clean stretch between the door's corner and the chalkboard,
 * well clear of the window wall and its curtains. Centre x and y, size (16:9), depth off the wall
 */
export const DIGITAL_BOARD = { x: -3.0, y: 1.68, w: 1.3, h: 0.74, depth: 0.06 } as const;
/** Its screen's centre; it faces into the room (+z) */
export const BOARD_SCREEN: V3 = [DIGITAL_BOARD.x, DIGITAL_BOARD.y, DIGITAL_BOARD.depth];

/** Ceiling fans (centres) */
export const FANS: readonly V3[] = [
  [-2.0, ROOM.h - 0.62, 3.4],
  [2.0, ROOM.h - 0.62, 3.4],
  [-2.0, ROOM.h - 0.62, 7.2],
  [2.0, ROOM.h - 0.62, 7.2],
];

/**
 * Desks and benches: three columns of three-seaters, six rows. A desk (a light laminate top and a book tray on a slim charcoal tube frame,
 * open underneath) and, behind it, a bench (a plank seat, a slim backrest board on two posts: off-white, a few muted terracotta). The back
 * row's bench is the player's: its middle seat
 */
export const BENCH = {
  columns: [-2.45, 0, 2.45],
  rows: 6,
  /** the first desk's centre (z) and the step from row to row */
  z0: 2.65,
  pitch: 1.03,
  width: 1.5,
  desk: { d: 0.45, top: 0.76, thick: 0.03 },
  /** the seat behind the desk: its centre this far behind the desk's, its top and depth; the backrest's panel */
  seat: { back: 0.5, top: 0.45, d: 0.34 },
  rest: { y0: 0.66, y1: 0.88 },
} as const;
export const deskZ = (row: number): number => BENCH.z0 + row * BENCH.pitch;
export const seatZ = (row: number): number => deskZ(row) + BENCH.seat.back;
export const BACK_ROW = BENCH.rows - 1;

/**
 * The floor under the player's bench (the back row's middle), x0..x1 by z0..z1: a patch of the floor print of its own, so the bench's shadow
 * can go when it tumbles and come back fallen (Last Bench Dodge's knockout). From behind the desk's own shadow to near the back wall
 */
export const OWN_FLOOR = {
  x0: BENCH.columns[1] - BENCH.width / 2 - 0.35,
  x1: BENCH.columns[1] + BENCH.width / 2 + 0.3,
  z0: deskZ(BACK_ROW) + BENCH.desk.d / 2 + 0.09,
  z1: ROOM.d - 0.25,
} as const;
/** The bench fallen on its back: where it lies on the floor (the backrest and posts behind the seat) */
export const TUMBLE = {
  /** the back legs' foot, the pivot it tips over on (z, from the seat's centre) */
  pivot: BENCH.seat.d / 2 - 0.007,
  /** how far over it goes, radians, and the seconds it takes (in the game's slowed time) */
  angle: 1.52,
  seconds: 0.55,
} as const;
/** How far the fallen bench's shadow fades out past OWN_FALLEN, metres (and it leans this much toward the door, as every shadow in the room) */
export const FALLEN_SOFT = { edge: 0.2, lean: -0.07 } as const;
export const OWN_FALLEN = {
  x0: BENCH.columns[1] - BENCH.width / 2,
  x1: BENCH.columns[1] + BENCH.width / 2,
  z0: seatZ(BACK_ROW) + TUMBLE.pivot - 0.05,
  z1: seatZ(BACK_ROW) + TUMBLE.pivot + BENCH.rest.y1 + 0.05,
} as const;

/**
 * Last Bench Dodge's poses, as the head's centre: sitting up, leaning out to either side, and ducked onto the desk. `rules.ts` keeps these
 * four; the camera and the throws are framed round them
 */
export type Pose = 'up' | 'left' | 'right' | 'duck';
export const POSES: readonly Pose[] = ['up', 'left', 'right', 'duck'];
const SEAT = { x: BENCH.columns[1], z: seatZ(BACK_ROW) };
export const HEAD: Record<Pose, V3> = {
  up: [SEAT.x, 1.2, SEAT.z + 0.04],
  left: [SEAT.x - 0.38, 1.1, SEAT.z + 0.04],
  right: [SEAT.x + 0.38, 1.1, SEAT.z + 0.04],
  duck: [SEAT.x, BENCH.desk.top + 0.16, deskZ(BACK_ROW) + 0.1],
};
export const HEAD_RADIUS = 0.11;

/** The lecturers' beat: along the podium in front of the board, from x0 to x1 at depth z; feet on the podium, the head this high */
export const LECTURER_WALK = { x0: -1.9, x1: 1.6, z: 0.95, head: PODIUM.h + 1.66 } as const;

/**
 * Things a camera or a tap must not be inside: the furniture as boxes (x0, y0, z0, x1, y1, z1). Verify keeps every framing's lens out of them
 */
export function furnitureBoxes(): Array<[number, number, number, number, number, number]> {
  const out: Array<[number, number, number, number, number, number]> = [];
  const half = BENCH.width / 2;
  for (const x of BENCH.columns)
    for (let r = 0; r < BENCH.rows; r++) {
      out.push([x - half, 0, deskZ(r) - BENCH.desk.d / 2, x + half, BENCH.desk.top, deskZ(r) + BENCH.desk.d / 2]);
      out.push([x - half, 0, seatZ(r) - BENCH.seat.d / 2, x + half, BENCH.rest.y1, seatZ(r) + BENCH.seat.d / 2 + 0.05]);
    }
  const t = TEACHER_DESK;
  out.push([t.x - t.w / 2, 0, t.z - t.d / 2, t.x + t.w / 2, PODIUM.h + t.h, t.z + t.d / 2]);
  for (const p of PILLARS) out.push([p.x0, 0, p.z0, p.x1, ROOM.h, p.z1]);
  for (const [x, y, z] of FANS) out.push([x - 0.7, y - 0.12, z - 0.7, x + 0.7, ROOM.h, z + 0.7]);
  out.push([PROJECTOR.x - 0.2, ROOM.h - PROJECTOR.drop - 0.1, PROJECTOR.z - 0.2, PROJECTOR.x + 0.2, ROOM.h, PROJECTOR.z + 0.2]);
  return out;
}

/** Inside the room's walls, with `margin` to spare */
export const inRoom = ([x, y, z]: V3, margin = 0): boolean =>
  x > -HW + margin && x < HW - margin && z > margin && z < ROOM.d - margin && y > margin && y < ROOM.h - margin;

/** The door spot on campus: on the porch's top step, before the tower's open glass doors, under the canopy (the Main Block's entrance) */
export const CLASS_DOOR_SPOT = { x: 0.2, z: -13.5, reach: 1.8 } as const;
