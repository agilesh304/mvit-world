import * as THREE from 'three';
import {
  BENCH,
  BOARD_SCREEN,
  CHALKBOARD,
  DIGITAL_BOARD,
  HEAD,
  HEAD_RADIUS,
  LECTURER_WALK,
  PODIUM,
  ROOM,
  deskZ,
  seatZ,
  BACK_ROW,
  POSES,
  TUMBLE,
  type Pose,
  type V3,
} from './classroomLayout';

/**
 * The classroom's cameras, solved for the screen they are on (pure, shared with verify). Every shot names its lens's place, a first aim and
 * the points that must be in the picture; `frameShot` turns the lens and picks the vertical field of view so all of them land inside the
 * safe rectangle for that screen and moment, clear of the buttons. Phone upright, phone on its side, laptop: one solver, no orientation lock.
 *
 *   door   the hub, where you stand on coming in: at the back of the class behind the back bench, looking down the room to the front
 *          wall, the back bench below and the Digital Board (front wall, left of the chalkboard) beyond it, nearly in line so both fit
 *          an upright phone; the three buttons below. (The board and the back bench are at opposite ends of the room: no spot by the door
 *          sees both)
 *   board  the Digital Board, square on from the rows: on a wide screen in the middle (the Concept card lies over its screen), upright
 *          in the top part with the card below
 *   bench  Last Bench Dodge, over the player's shoulder at the back bench: the chalkboard, the lecturers' whole beat, the throws' way in,
 *          and the player's own head in each pose (up, left, right, duck); the lens follows the lean part of the way
 */

export type ClassView = 'door' | 'board' | 'bench';
export type ScreenKind = 'portrait' | 'landscape' | 'desktop';

/** A rectangle of the picture in normalised device coordinates (-1..1, y up) */
export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Upright is a phone held up (or a narrow window); wide with touch is a phone on its side; wide without is a laptop */
export const screenKind = (aspect: number, touch: boolean): ScreenKind => (aspect < 0.9 ? 'portrait' : touch ? 'landscape' : 'desktop');

/**
 * Where the picture is free, per screen and view. Portrait: a top strip for the score and a bottom panel for the buttons (door: three in a
 * row; bench: lean, duck, lean and the notebook above). On its side the thumbs hold the bottom corners. The board's rectangle is where the
 * Concept card goes: over the screen on a wide picture, the top band upright
 */
export const SAFE: Record<ScreenKind, Record<ClassView, Rect>> = {
  portrait: {
    door: { x0: -0.9, x1: 0.9, y0: -0.5, y1: 0.8 },
    board: { x0: -0.92, x1: 0.92, y0: 0.24, y1: 0.84 },
    bench: { x0: -0.9, x1: 0.9, y0: -0.48, y1: 0.78 },
  },
  landscape: {
    door: { x0: -0.82, x1: 0.82, y0: -0.56, y1: 0.78 },
    board: { x0: -0.56, x1: 0.56, y0: -0.6, y1: 0.66 },
    bench: { x0: -0.6, x1: 0.6, y0: -0.7, y1: 0.76 },
  },
  desktop: {
    door: { x0: -0.84, x1: 0.84, y0: -0.6, y1: 0.82 },
    board: { x0: -0.56, x1: 0.56, y0: -0.56, y1: 0.68 },
    bench: { x0: -0.8, x1: 0.8, y0: -0.78, y1: 0.8 },
  },
};

/** Vertical field of view, degrees: wide enough upright, never fish-eyed on its side */
export const FOV: Record<ScreenKind, { min: number; max: number }> = {
  portrait: { min: 34, max: 84 },
  landscape: { min: 30, max: 64 },
  desktop: { min: 30, max: 66 },
};
/** Each view's own floor for the vertical field of view, degrees: the door's view is a room you stand in, never a telephoto of two things */
export const VIEW_MIN_FOV: Record<ClassView, Record<ScreenKind, number>> = {
  door: { portrait: 66, landscape: 52, desktop: 54 },
  board: { portrait: 34, landscape: 30, desktop: 30 },
  bench: { portrait: 34, landscape: 30, desktop: 30 },
};
/** The widest the picture may get across, degrees, on any screen */
export const MAX_HFOV = 108;

export interface ShotSpec {
  eye: V3;
  aim: V3;
  points: V3[];
}

export interface Framed {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** vertical, degrees */
  fov: number;
  /** every point inside the rectangle (to 0.02) within the field of view's limits */
  ok: boolean;
  /** how far the worst point lies outside the rectangle, in NDC (0 when all are in) */
  worst: number;
}

const _m = new THREE.Matrix4();
const _inv = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** The lens at `eye` looking along `forward`, level (no roll) */
function lookAlong(eye: THREE.Vector3, forward: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _m.lookAt(eye, _p.copy(eye).add(forward), UP);
  return out.setFromRotationMatrix(_m);
}

/** Each point in the lens's tangent plane (x / depth, y / depth); null when one is behind or level with the lens */
function tangents(eye: THREE.Vector3, q: THREE.Quaternion, points: readonly V3[]): Array<[number, number]> | null {
  _inv.copy(q).invert();
  const out: Array<[number, number]> = [];
  for (const [x, y, z] of points) {
    _p.set(x - eye.x, y - eye.y, z - eye.z).applyQuaternion(_inv);
    const depth = -_p.z;
    if (depth < 0.05) return null;
    out.push([_p.x / depth, _p.y / depth]);
  }
  return out;
}

/**
 * Turns the lens and picks the field of view so `points` fill `rect` as tightly as the limits allow. A few rounds of: measure the points'
 * spread in the tangent plane, size the view to the rectangle, turn so their middle lands on the rectangle's middle
 */
export function frameShot(spec: ShotSpec, rect: Rect, aspect: number, limits: { min: number; max: number }): Framed {
  const eye = new THREE.Vector3(...spec.eye);
  const q = lookAlong(eye, _f.set(spec.aim[0] - eye.x, spec.aim[1] - eye.y, spec.aim[2] - eye.z).normalize(), new THREE.Quaternion());
  const tMin = Math.tan(THREE.MathUtils.degToRad(limits.min) / 2);
  const tMax = Math.tan(THREE.MathUtils.degToRad(limits.max) / 2);
  let t = tMin;
  for (let round = 0; round < 8; round++) {
    const uv = tangents(eye, q, spec.points);
    if (!uv) break;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [u, v] of uv) {
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    t = Math.min(tMax, Math.max(tMin, (u1 - u0) / (aspect * (rect.x1 - rect.x0)), (v1 - v0) / (rect.y1 - rect.y0)));
    // the middle of the spread onto the middle of the rectangle
    const du = (u0 + u1) / 2 - (aspect * t * (rect.x0 + rect.x1)) / 2;
    const dv = (v0 + v1) / 2 - (t * (rect.y0 + rect.y1)) / 2;
    if (Math.abs(du) < 1e-5 && Math.abs(dv) < 1e-5) break;
    lookAlong(eye, _f.set(du, dv, -1).normalize().applyQuaternion(q), q);
  }
  // the last round sized the view before its turn: size it again where the lens now looks, with a hair to spare
  const uv = tangents(eye, q, spec.points);
  let worst = uv ? 0 : Infinity;
  if (uv) {
    let need = tMin;
    for (const [u, v] of uv) {
      // the smallest view that keeps this point on the rectangle's side it is on
      if (u > 0 && rect.x1 > 0) need = Math.max(need, u / (aspect * rect.x1));
      if (u < 0 && rect.x0 < 0) need = Math.max(need, u / (aspect * rect.x0));
      if (v > 0 && rect.y1 > 0) need = Math.max(need, v / rect.y1);
      if (v < 0 && rect.y0 < 0) need = Math.max(need, v / rect.y0);
    }
    t = Math.min(tMax, need * 1.005);
    for (const [u, v] of uv) {
      const x = u / (aspect * t);
      const y = v / t;
      worst = Math.max(worst, rect.x0 - x, x - rect.x1, rect.y0 - y, y - rect.y1);
    }
  }
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(t));
  const hfov = THREE.MathUtils.radToDeg(2 * Math.atan(t * aspect));
  return { position: eye, quaternion: q, fov, ok: worst <= 0.02 && hfov <= MAX_HFOV + 1e-6, worst: Math.max(0, worst) };
}

// ---------------------------------------------------------------- The shots


const boardCorners = (): V3[] => {
  const [x, y, z] = BOARD_SCREEN;
  const hw = DIGITAL_BOARD.w / 2;
  const hh = DIGITAL_BOARD.h / 2;
  return [[x - hw, y - hh, z], [x + hw, y - hh, z], [x - hw, y + hh, z], [x + hw, y + hh, z]];
};
/** The player's seat on the back bench: the backrest's top either side of it, the seat, and the desk in front */
const backBench = (): V3[] => {
  const x = BENCH.columns[1];
  const z = seatZ(BACK_ROW);
  return [[x - 0.25, BENCH.rest.y1, z + BENCH.seat.d / 2], [x + 0.25, BENCH.rest.y1, z + BENCH.seat.d / 2], [x, BENCH.seat.top, z], [x, BENCH.desk.top, deskZ(BACK_ROW)]];
};

/**
 * The hub: standing behind the back bench, a little above eye height, on the line from the Digital Board through the player's seat (so the
 * two stay close across the picture), turned down the room
 */
export const HUB_EYE = { y: 1.85, back: 0.08 } as const;
export function doorSpec(): ShotSpec {
  const [bx, , bz] = BOARD_SCREEN;
  const sx = BENCH.columns[1];
  const sz = seatZ(BACK_ROW) + BENCH.seat.d / 2;
  const ez = ROOM.d - 0.15 - HUB_EYE.back;
  const ex = sx + ((sx - bx) * (ez - sz)) / (sz - bz);
  return { eye: [ex, HUB_EYE.y, ez], aim: [CHALKBOARD.x, 1.2, 0], points: [...boardCorners(), ...backBench()] };
}

/**
 * Square on to the Digital Board (on the front wall, facing +z), the board's own height, over the left column's desks. The distance is solved so the screen fills the rectangle at a comfortable lens
 * (`lens`, degrees): close on a wide screen, further back upright (the board is wide, the picture narrow)
 */
export function boardSpec(aspect: number, rect: Rect, lens: number): ShotSpec {
  const [bx, by, bz] = BOARD_SCREEN;
  const t = Math.tan(THREE.MathUtils.degToRad(lens) / 2);
  // fit the width and the height of the rectangle (it may sit off-centre: its larger half decides)
  const halfX = Math.min(Math.abs(rect.x0), Math.abs(rect.x1), (rect.x1 - rect.x0) / 2);
  const halfY = (rect.y1 - rect.y0) / 2;
  const d = Math.max(DIGITAL_BOARD.w / 2 / (aspect * t * halfX), DIGITAL_BOARD.h / 2 / (t * halfY)) * 1.04;
  const eye: V3 = [bx, by, Math.min(ROOM.d - 0.6, bz + d)];
  return { eye, aim: [bx, by, bz], points: boardCorners() };
}
/** The board's comfortable lens: upright wider (the card below takes the rest), on a wide screen a gentle tele */
export const BOARD_LENS: Record<ScreenKind, number> = { portrait: 58, landscape: 40, desktop: 40 };

/**
 * Over the shoulder at the back bench, for a pose. The lens stays a little above and behind the head and follows a lean part of the way
 * (`FOLLOW`), so the head never leaves the picture on a narrow screen while the room stays still enough to read the throws
 */
export const FOLLOW = { x: 0.6, y: 0.55 } as const;
export const BENCH_EYE = { up: 0.4, back: 0.78 } as const;
export function benchSpec(pose: Pose): ShotSpec {
  const head = HEAD[pose];
  const up = HEAD.up;
  const eye: V3 = [up[0] + (head[0] - up[0]) * FOLLOW.x, up[1] + BENCH_EYE.up + (head[1] - up[1]) * FOLLOW.y, up[2] + BENCH_EYE.back];
  const w = LECTURER_WALK;
  const points: V3[] = [
    // the chalkboard's corners
    [CHALKBOARD.x - CHALKBOARD.w / 2, CHALKBOARD.y0, 0], [CHALKBOARD.x + CHALKBOARD.w / 2, CHALKBOARD.y0, 0],
    [CHALKBOARD.x - CHALKBOARD.w / 2, CHALKBOARD.y1, 0], [CHALKBOARD.x + CHALKBOARD.w / 2, CHALKBOARD.y1, 0],
    // the lecturers, feet and heads, at both ends of their beat
    [w.x0, PODIUM.h, w.z], [w.x1, PODIUM.h, w.z], [w.x0, w.head + 0.12, w.z], [w.x1, w.head + 0.12, w.z],
    // the player's own head: crown and both sides (the chin may fall below the picture, as over a real shoulder)
    [head[0], head[1] + HEAD_RADIUS, head[2]], [head[0] - HEAD_RADIUS, head[1], head[2]], [head[0] + HEAD_RADIUS, head[1], head[2]],
    // where each pose's throw comes in, half way down the room: the warnings for the other lanes stay in sight
    ...(['up', 'left', 'right', 'duck'] as const).map((p): V3 => [HEAD[p][0], (HEAD[p][1] + w.head) / 2, (HEAD[p][2] + w.z) / 2]),
  ];
  return { eye, aim: [CHALKBOARD.x, 1.5, 0], points };
}

/**
 * A 1v1 duel's dodger at the bench: the same over-the-shoulder shot, but the thrower (the lecturer, the rival) kept below the duel's top
 * HUD block (the bar, the role line, a callout: ui/classroom/DuelDodgeHud.tsx), so no row of it ever sits on the rival's head
 */
export const DUEL_BENCH_SAFE: Record<ScreenKind, Rect> = {
  portrait: { x0: -0.9, x1: 0.9, y0: -0.48, y1: 0.56 },
  landscape: { x0: -0.6, x1: 0.6, y0: -0.7, y1: 0.2 },
  desktop: { x0: -0.8, x1: 0.8, y0: -0.78, y1: 0.56 },
};

/** The shot for a view on this screen: the room's own frame (classroomLayout.ts); the caller moves it into the world. `duel`: a duel's dodger */
export function classShot(view: ClassView, aspect: number, touch: boolean, pose: Pose = 'up', duel = false): Framed {
  const kind = screenKind(aspect, touch);
  const rect = duel && view === 'bench' ? DUEL_BENCH_SAFE[kind] : SAFE[kind][view];
  const limits = { min: Math.max(FOV[kind].min, VIEW_MIN_FOV[view][kind]), max: FOV[kind].max };
  if (view !== 'bench') return frameShot(view === 'door' ? doorSpec() : boardSpec(aspect, rect, BOARD_LENS[kind]), rect, aspect, limits);
  // one lens for every pose on this screen (the widest any of them needs), so a lean turns the view but never zooms it
  const fov = Math.max(...POSES.map((p) => frameShot(benchSpec(p), rect, aspect, limits).fov));
  return frameShot(benchSpec(pose), rect, aspect, { min: fov, max: Math.max(fov, limits.max) });
}

/**
 * Last Bench Dodge's knockout: behind the right-hand pair's back bench, above head height, looking down and across at the player's bench as
 * it goes over backwards (the fall seen from the side and above: upright and fallen both in the picture, the hero's head in it)
 */
export const KNOCK_EYE: V3 = [2.5, 2.2, ROOM.d - 0.4];
/** Where the fall goes on the picture: clear of the scorecard (ui/classroom/DodgeHud.tsx), at the right on a wide screen, along the bottom upright */
export const KNOCK_SAFE: Record<ScreenKind, Rect> = {
  portrait: { x0: -0.9, x1: 0.9, y0: -0.2, y1: 0.8 },
  landscape: { x0: -0.92, x1: 0.08, y0: -0.8, y1: 0.62 },
  desktop: { x0: -0.88, x1: 0.3, y0: -0.82, y1: 0.8 },
};
export function knockoutSpec(): ShotSpec {
  const x = BENCH.columns[1];
  const z = seatZ(BACK_ROW);
  const half = BENCH.width / 2;
  const points: V3[] = [
    [x - half, 0, z - BENCH.seat.d / 2], [x + half, 0, z - BENCH.seat.d / 2], [x - half, BENCH.rest.y1, z], [x + half, BENCH.rest.y1, z],
    [x - half, 0.05, z + BENCH.rest.y1 + 0.2], [x + half, 0.05, z + BENCH.rest.y1 + 0.2], [HEAD.up[0], HEAD.up[1] + HEAD_RADIUS, HEAD.up[2]],
  ];
  // the head where it lands: the seated head turned back over the bench's pivot with the bench
  const pz = z + TUMBLE.pivot;
  const [h, d] = [HEAD.up[1], HEAD.up[2] - pz];
  const [c, s] = [Math.cos(TUMBLE.angle), Math.sin(TUMBLE.angle)];
  points.push([HEAD.up[0], h * c - d * s + HEAD_RADIUS, pz + h * s + d * c + HEAD_RADIUS]);
  // and the hand flung up over it, which lands toward the back wall
  points.push([HEAD.up[0] - 0.3, 0.3, ROOM.d - 0.05]);
  return { eye: KNOCK_EYE, aim: [x, 0.55, z + 0.4], points };
}
export function knockoutShot(aspect: number, touch: boolean): Framed {
  const kind = screenKind(aspect, touch);
  return frameShot(knockoutSpec(), KNOCK_SAFE[kind], aspect, FOV[kind]);
}

/**
 * A 1v1 duel's thrower: the lecturer's side of the room, just behind and above the lecturer's right shoulder over the podium, looking
 * straight down the room at the back bench, so the rival's every lean and duck reads and each throw is seen flying at them. The bench (both
 * leans, the duck, the seat and the desk) goes between the top HUD's rows and the thrower's kit along the bottom
 */
export const THROW_EYE: V3 = [0.4, 2.45, 0.32];
export const THROW_SAFE: Record<ScreenKind, Rect> = {
  portrait: { x0: -0.86, x1: 0.86, y0: -0.3, y1: 0.42 },
  landscape: { x0: -0.5, x1: 0.5, y0: -0.4, y1: 0.16 },
  desktop: { x0: -0.55, x1: 0.55, y0: -0.4, y1: 0.4 },
};
/** The thrower's lens: a gentle tele (the bench is 8 m off), never fish-eyed */
export const THROW_FOV: Record<ScreenKind, { min: number; max: number }> = {
  portrait: { min: 30, max: 70 },
  landscape: { min: 22, max: 50 },
  desktop: { min: 22, max: 50 },
};
export function throwerSpec(): ShotSpec {
  const x = BENCH.columns[1];
  const z = seatZ(BACK_ROW);
  const r = HEAD_RADIUS;
  const points: V3[] = [
    // every head the dodger can hold: crown and both sides
    ...POSES.flatMap((p): V3[] => [[HEAD[p][0], HEAD[p][1] + r * 1.4, HEAD[p][2]], [HEAD[p][0] - r * 1.4, HEAD[p][1], HEAD[p][2]], [HEAD[p][0] + r * 1.4, HEAD[p][1], HEAD[p][2]]]),
    // the bench's seat ends and the desk in front of it (the body leaning out over either end)
    [x - BENCH.width / 2, BENCH.seat.top, z], [x + BENCH.width / 2, BENCH.seat.top, z], [x, BENCH.desk.top, deskZ(BACK_ROW)],
  ];
  return { eye: THROW_EYE, aim: [x, 1.0, z], points };
}
export function throwerShot(aspect: number, touch: boolean): Framed {
  const kind = screenKind(aspect, touch);
  return frameShot(throwerSpec(), THROW_SAFE[kind], aspect, THROW_FOV[kind]);
}

/** Where a point of the room lands on the screen with this shot (NDC), for laying HTML over the 3D (the Concept card on the board) */
export function projectPoint(shot: Framed, aspect: number, p: V3): { x: number; y: number } {
  const cam = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 50);
  cam.position.copy(shot.position);
  cam.quaternion.copy(shot.quaternion);
  cam.updateMatrixWorld();
  const v = new THREE.Vector3(...p).project(cam);
  return { x: v.x, y: v.y };
}

/** The Digital Board's screen on the picture (NDC), for the Concept card */
export function boardOnScreen(shot: Framed, aspect: number): Rect {
  const pts = boardCorners().map((p) => projectPoint(shot, aspect, p));
  return { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
}
