import * as THREE from 'three';
import { GeoBuilder, SURF, type P3 } from '../world/geo';
import { CLASS_ATLAS } from '../world/textures';
import {
  BACK_ROW,
  BENCH,
  BOARD_TUBE,
  CHALKBOARD,
  DIGITAL_BOARD,
  DOOR,
  FANS,
  NOTICE_BOARD,
  PILLARS,
  PODIUM,
  POSTER,
  PROJECTOR,
  ROOM,
  SWITCHBOARD,
  TEACHER_DESK,
  WHITEBOARD,
  WINDOWS,
  WINDOW_HEAD,
  WINDOW_SILL,
  deskZ,
  seatZ,
} from './classroomLayout';

/**
 * The classroom's geometry in its own frame (classroomLayout.ts), built with GeoBuilder like the campus and the arena and cached per tier.
 * Four meshes, four draw calls, no new program for the solid one:
 *   solid  everything lit by the campus surface shader: the shell, the boards' frames, the door, the windows' frames and grilles, the
 *          curtains, pillars, fans, projector, the teacher's table and the 17 static desks and benches
 *   print  the chalkboard's slate, the poster, the notice board, the whiteboard, the timetable and the door's glass (one atlas, lit)
 *   glow   what gives light: the tube lights, the daylight outside the windows, the Digital Board's screen (the same atlas, unlit)
 *   own    the player's own bench at the back (Last Bench Dodge tumbles it): its own mesh, in its own frame, the seat's middle at the origin
 * Fast keeps every piece and drops the fine work: the grilles' thin bars, the curtains' folds, the desks' rails and shelves' lips.
 */
export interface ClassroomGeometry {
  solid: THREE.BufferGeometry;
  print: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  own: THREE.BufferGeometry;
  /** where the own bench stands in the room (its frame's origin) */
  ownAt: P3;
  triangles: { solid: number; print: number; glow: number; own: number };
}

const HW = ROOM.w / 2;
const T = 0.2; // the walls' thickness, for the openings' reveals
const NO_SIDES = { front: false, back: false, left: false, right: false };

/** The room's colours, from the clip */
export const ROOM_COLOURS = {
  wall: '#f6d9c3',
  ceiling: '#f6f2ea',
  floor: '#b8b9b4',
  podium: '#a7a8a3',
  skirting: '#7d7a74',
  metal: '#34383c',
  frame: '#c9cdd0',
  wood: '#d3a470',
  woodOld: '#8f5f3a',
  white: '#ece9e2',
  orange: '#d9742f',
  curtain: '#33498e',
  grille: '#f1f1ec',
  fan: '#e9e6df',
} as const;

type Rect = readonly [number, number, number, number];
type Wall = 'front' | 'back' | 'left' | 'right';

class RoomKit {
  readonly solid = new GeoBuilder();
  readonly print = new GeoBuilder();
  readonly glow = new GeoBuilder();
  readonly own = new GeoBuilder();
  private seed = 4111;
  constructor(readonly hi: boolean) {}

  rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }

  /**
   * A flat quad on a wall, facing into the room, `off` metres off it (negative: behind it, as the daylight beyond the windows). `a0..a1`
   * runs along the wall (x on the front and back walls, z on the side walls), `y0..y1` up it. With `rect`, its atlas picture, upright
   */
  onWall(b: GeoBuilder, wall: Wall, a0: number, a1: number, y0: number, y1: number, off: number, rect?: Rect): void {
    const uv = rect ? ([[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]] as const) : undefined;
    if (wall === 'front') b.quad([a0, y0, off], [a1, y0, off], [a1, y1, off], [a0, y1, off], uv);
    else if (wall === 'back') b.quad([a1, y0, ROOM.d - off], [a0, y0, ROOM.d - off], [a0, y1, ROOM.d - off], [a1, y1, ROOM.d - off], uv);
    else if (wall === 'left') b.quad([-HW + off, y0, a1], [-HW + off, y0, a0], [-HW + off, y1, a0], [-HW + off, y1, a1], uv);
    else b.quad([HW - off, y0, a0], [HW - off, y0, a1], [HW - off, y1, a1], [HW - off, y1, a0], uv);
  }
}

/** The shell: floor, ceiling, the four walls with the door and the windows cut out, their reveals, the skirting and the podium */
function shell(k: RoomKit): void {
  const s = k.solid;
  const { w, d, h } = ROOM;
  s.mat(SURF.PAINT, ROOM_COLOURS.floor, 3).box(0, -0.1, d / 2, w, 0.1, d, NO_SIDES);
  s.mat(SURF.PAINT, ROOM_COLOURS.ceiling, 4).box(0, h, d / 2, w, 0.1, d, { ...NO_SIDES, top: false, bottom: true });
  s.mat(SURF.PAINT, ROOM_COLOURS.wall, 5);
  s.box(0, 0, -T / 2, w, h, T, { ...NO_SIDES, front: true, top: false });
  s.box(0, 0, d + T / 2, w, h, T, { ...NO_SIDES, back: true, top: false });
  const left = (z0: number, z1: number, y0: number, y1: number) => s.box(-HW - T / 2, y0, (z0 + z1) / 2, T, y1 - y0, z1 - z0, { ...NO_SIDES, right: true, top: false });
  const right = (z0: number, z1: number, y0: number, y1: number) => s.box(HW + T / 2, y0, (z0 + z1) / 2, T, y1 - y0, z1 - z0, { ...NO_SIDES, left: true, top: false });
  const dz0 = DOOR.z - DOOR.w / 2;
  const dz1 = DOOR.z + DOOR.w / 2;
  left(0, dz0, 0, h);
  left(dz1, d, 0, h);
  left(dz0, dz1, DOOR.h, h);
  let z = 0;
  for (const win of WINDOWS) {
    right(z, win.z0, 0, h);
    right(win.z0, win.z1, 0, WINDOW_SILL);
    right(win.z0, win.z1, WINDOW_HEAD, h);
    z = win.z1;
  }
  right(z, d, 0, h);
  // the reveals: the wall's thickness round each opening
  for (const win of WINDOWS) {
    const cz = (win.z0 + win.z1) / 2;
    const len = win.z1 - win.z0;
    s.box(HW + T / 2, WINDOW_SILL - 0.04, cz, T, 0.04, len, { ...NO_SIDES, top: true });
    s.box(HW + T / 2, WINDOW_HEAD, cz, T, 0.04, len, { ...NO_SIDES, top: false, bottom: true });
    s.box(HW + T / 2, WINDOW_SILL, win.z0 - 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { ...NO_SIDES, front: true, top: false });
    s.box(HW + T / 2, WINDOW_SILL, win.z1 + 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { ...NO_SIDES, back: true, top: false });
  }
  s.box(-HW - T / 2, DOOR.h, DOOR.z, T, 0.04, DOOR.w, { ...NO_SIDES, top: false, bottom: true });
  s.box(-HW - T / 2, 0, dz0 - 0.02, T, DOOR.h, 0.04, { ...NO_SIDES, front: true, top: false });
  s.box(-HW - T / 2, 0, dz1 + 0.02, T, DOOR.h, 0.04, { ...NO_SIDES, back: true, top: false });
  // the pillars: the front-right corner and between the windows
  for (const p of PILLARS) s.box((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2, p.x1 - p.x0, h, p.z1 - p.z0, { top: false });
  // a dark skirting round the floor (not across the door)
  s.mat(SURF.PAINT, ROOM_COLOURS.skirting, 7);
  const sk = 0.09;
  s.box(0, 0, 0.006, w, sk, 0.012, { top: true, front: true, back: false, left: false, right: false });
  s.box(0, 0, d - 0.006, w, sk, 0.012, { top: true, back: true, front: false, left: false, right: false });
  s.box(-HW + 0.006, 0, dz0 / 2, 0.012, sk, dz0, { top: true, right: true, front: false, back: false, left: false });
  s.box(-HW + 0.006, 0, (dz1 + d) / 2, 0.012, sk, d - dz1, { top: true, right: true, front: false, back: false, left: false });
  s.box(HW - 0.006, 0, d / 2, 0.012, sk, d, { top: true, left: true, front: false, back: false, right: false });
  // the podium: a low step along the front
  s.mat(SURF.PAINT, ROOM_COLOURS.podium, 6).box(0, 0, PODIUM.z1 / 2, w, PODIUM.h, PODIUM.z1, { back: false, left: false, right: false });
}

/** A frame of four bars round a rectangle on a wall (`off` from it), `bar` wide and `depth` proud */
function wallFrame(k: RoomKit, wall: Wall, a0: number, a1: number, y0: number, y1: number, bar: number, depth: number): void {
  const s = k.solid;
  const along = (a: number, y: number, len: number, height: number) => {
    if (wall === 'front') s.box(a, y, depth / 2, len, height, depth, { back: false });
    else if (wall === 'back') s.box(a, y, ROOM.d - depth / 2, len, height, depth, { front: false });
    else if (wall === 'left') s.box(-HW + depth / 2, y, a, depth, height, len, { left: false });
    else s.box(HW - depth / 2, y, a, depth, height, len, { right: false });
  };
  along((a0 + a1) / 2, y0 - bar, a1 - a0 + 2 * bar, bar);
  along((a0 + a1) / 2, y1, a1 - a0 + 2 * bar, bar);
  along(a0 - bar / 2, y0, bar, y1 - y0);
  along(a1 + bar / 2, y0, bar, y1 - y0);
}

/** The front wall: the chalkboard and its tray, the tube light over it, the whiteboard and the navy notice board */
function frontWall(k: RoomKit): void {
  const c = CHALKBOARD;
  const x0 = c.x - c.w / 2;
  const x1 = c.x + c.w / 2;
  k.onWall(k.print, 'front', x0, x1, c.y0, c.y1, 0.012, CLASS_ATLAS.chalk);
  k.solid.mat(SURF.GLOSS, ROOM_COLOURS.frame, 8);
  wallFrame(k, 'front', x0, x1, c.y0, c.y1, 0.04, 0.03);
  k.solid.box(c.x, c.y0 - 0.06, 0.05, c.w, 0.025, 0.1); // the chalk tray
  for (const b of [WHITEBOARD, NOTICE_BOARD]) wallFrame(k, 'front', b.x - b.w / 2, b.x + b.w / 2, b.y0, b.y1, 0.025, 0.025);
  k.onWall(k.print, 'front', WHITEBOARD.x - WHITEBOARD.w / 2, WHITEBOARD.x + WHITEBOARD.w / 2, WHITEBOARD.y0, WHITEBOARD.y1, 0.01, CLASS_ATLAS.white);
  k.onWall(k.print, 'front', NOTICE_BOARD.x - NOTICE_BOARD.w / 2, NOTICE_BOARD.x + NOTICE_BOARD.w / 2, NOTICE_BOARD.y0, NOTICE_BOARD.y1, 0.01, CLASS_ATLAS.notice);
  tube(k, 'front', BOARD_TUBE.x, BOARD_TUBE.y);
}

/** A tube light on a wall: a white batten and the lit tube under it */
function tube(k: RoomKit, wall: Wall, a: number, y: number): void {
  const len = BOARD_TUBE.len;
  k.solid.mat(SURF.GLOSS, '#f4f4f2', 9);
  if (wall === 'front') k.solid.box(a, y, 0.04, len + 0.06, 0.05, 0.08, { back: false, bottom: true });
  else if (wall === 'back') k.solid.box(a, y, ROOM.d - 0.04, len + 0.06, 0.05, 0.08, { front: false, bottom: true });
  else if (wall === 'left') k.solid.box(-HW + 0.04, y, a, 0.08, 0.05, len + 0.06, { left: false, bottom: true });
  else k.solid.box(HW - 0.04, y, a, 0.08, 0.05, len + 0.06, { right: false, bottom: true });
  k.onWall(k.glow, wall, a - len / 2, a + len / 2, y - 0.035, y, 0.085, CLASS_ATLAS.tube);
}

/** The left wall: the half-glass door (closed), the switchboard, the poster, two tube lights */
function leftWall(k: RoomKit): void {
  const s = k.solid;
  const x = -HW - 0.1; // the door stands in the wall's middle
  const z0 = DOOR.z - DOOR.w / 2;
  const z1 = DOOR.z + DOOR.w / 2;
  // the dark frame inside the opening, the white leaf, the glass above, a handle
  s.mat(SURF.GLOSS, '#2f3134', 10);
  s.box(x + 0.06, 0, z0 + 0.03, 0.08, DOOR.h, 0.06, { left: false });
  s.box(x + 0.06, 0, z1 - 0.03, 0.08, DOOR.h, 0.06, { left: false });
  s.box(x + 0.06, DOOR.h - 0.06, DOOR.z, 0.08, 0.06, DOOR.w, { left: false, bottom: true });
  s.mat(SURF.PAINT, '#ebe8e1', 11);
  s.box(x, 0, DOOR.z, 0.04, DOOR.glass, DOOR.w - 0.12, { left: false });
  s.box(x, DOOR.glass + 0.82, DOOR.z, 0.04, DOOR.h - 0.06 - DOOR.glass - 0.82, DOOR.w - 0.12, { left: false });
  s.mat(SURF.GLOSS, '#2f3134', 12);
  s.box(x + 0.02, DOOR.glass, z0 + 0.09, 0.05, 0.82, 0.05, { left: false });
  s.box(x + 0.02, DOOR.glass, z1 - 0.09, 0.05, 0.82, 0.05, { left: false });
  s.box(x + 0.04, 1.0, z1 - 0.16, 0.06, 0.03, 0.12, { left: false, bottom: true });
  k.print.quad([x + 0.02, DOOR.glass, z1 - 0.115], [x + 0.02, DOOR.glass, z0 + 0.115], [x + 0.02, DOOR.glass + 0.82, z0 + 0.115], [x + 0.02, DOOR.glass + 0.82, z1 - 0.115],
    [[CLASS_ATLAS.doorGlass[0], CLASS_ATLAS.doorGlass[1]], [CLASS_ATLAS.doorGlass[2], CLASS_ATLAS.doorGlass[1]], [CLASS_ATLAS.doorGlass[2], CLASS_ATLAS.doorGlass[3]], [CLASS_ATLAS.doorGlass[0], CLASS_ATLAS.doorGlass[3]]]);
  // the switchboard by the door
  s.mat(SURF.GLOSS, '#f2f1ec', 13).box(-HW + 0.015, SWITCHBOARD.y, SWITCHBOARD.z, 0.03, SWITCHBOARD.h, SWITCHBOARD.w, { left: false });
  // the poster, framed
  k.solid.mat(SURF.GLOSS, '#1b1f26', 14);
  wallFrame(k, 'left', POSTER.z - POSTER.w / 2, POSTER.z + POSTER.w / 2, POSTER.y0, POSTER.y1, 0.018, 0.02);
  k.onWall(k.print, 'left', POSTER.z - POSTER.w / 2, POSTER.z + POSTER.w / 2, POSTER.y0, POSTER.y1, 0.01, CLASS_ATLAS.poster);
  tube(k, 'left', 3.0, 2.7);
  tube(k, 'left', 7.4, 2.7);
}

/** The right wall: the grilled windows with the daylight beyond, their curtains on a rod, the Digital Board on the plain stretch */
function rightWall(k: RoomKit): void {
  const s = k.solid;
  const gx = HW + 0.14; // the grille's plane, inside the reveal
  for (const win of WINDOWS) {
    const len = win.z1 - win.z0;
    // the daylight beyond, a little larger than the opening
    k.onWall(k.glow, 'right', win.z0 - 0.2, win.z1 + 0.2, WINDOW_SILL - 0.2, WINDOW_HEAD + 0.25, -0.45, CLASS_ATLAS.outside);
    // the frame, a transom and the mullions
    s.mat(SURF.GLOSS, ROOM_COLOURS.grille, 15);
    const bar = (z: number, y0: number, y1: number, size: number) => s.box(gx, y0, z, size, y1 - y0, size, { right: false });
    const rail = (y: number, size: number) => s.box(gx, y, (win.z0 + win.z1) / 2, size, size, len, { right: false, bottom: true });
    rail(WINDOW_SILL, 0.05);
    rail(WINDOW_HEAD - 0.05, 0.05);
    rail(2.28, 0.04);
    bar(win.z0 + 0.025, WINDOW_SILL, WINDOW_HEAD, 0.05);
    bar(win.z1 - 0.025, WINDOW_SILL, WINDOW_HEAD, 0.05);
    const panes = Math.round(len / 0.78);
    for (let i = 1; i < panes; i++) bar(win.z0 + (len * i) / panes, WINDOW_SILL, WINDOW_HEAD, 0.04);
    // the grille's thin bars (every 12 cm on Full, 24 on Fast) and, on Full, its diamonds
    const step = k.hi ? 0.12 : 0.24;
    const n = Math.floor(len / step);
    for (let i = 1; i < n; i++) bar(win.z0 + (len * i) / n, WINDOW_SILL + 0.05, 2.28, 0.016);
    if (k.hi)
      for (let i = 0; i < panes; i++) {
        const a = win.z0 + (len * i) / panes;
        const b = win.z0 + (len * (i + 1)) / panes;
        const m = (a + b) / 2;
        const y0 = WINDOW_SILL + 0.1;
        const y1 = 2.2;
        const ym = (y0 + y1) / 2;
        for (const [p, q] of [[[gx, ym, a + 0.04], [gx, y1, m]], [[gx, y1, m], [gx, ym, b - 0.04]], [[gx, ym, b - 0.04], [gx, y0, m]], [[gx, y0, m], [gx, ym, a + 0.04]]] as Array<[P3, P3]>)
          s.bar(p, q, 0.016);
      }
    // the curtain rod and the navy curtains, gathered at both ends (folded on Full, flat on Fast)
    s.mat(SURF.GLOSS, '#8b8f93', 16).box(HW - 0.09, 2.92, (win.z0 + win.z1) / 2, 0.025, 0.025, len + 0.5, { bottom: true });
    curtain(k, win.z0 - 0.18, win.z0 + 0.42);
    curtain(k, win.z1 - 0.42, win.z1 + 0.18);
  }
  // the Digital Board: a black bezel and its lit screen
  const b = DIGITAL_BOARD;
  s.mat(SURF.GLOSS, '#111317', 17).box(HW - b.depth / 2, b.y - b.h / 2 - 0.035, b.z, b.depth, b.h + 0.07, b.w + 0.07, { right: false, bottom: true });
  s.mat(SURF.GLOSS, '#2a2d33', 18).box(HW - 0.03, b.y - b.h / 2 - 0.16, b.z, 0.06, 0.07, 0.3, { right: false, bottom: true }); // the camera bar's box below
  k.onWall(k.glow, 'right', b.z - b.w / 2, b.z + b.w / 2, b.y - b.h / 2, b.y + b.h / 2, b.depth + 0.003, CLASS_ATLAS.screen);
  tube(k, 'right', 4.5, 3.05);
}

/** One curtain panel hanging from the rod, gathered in folds across z0..z1 */
function curtain(k: RoomKit, z0: number, z1: number): void {
  const s = k.solid.mat(SURF.PAINT, ROOM_COLOURS.curtain, 19);
  const folds = k.hi ? 10 : 4;
  const x = HW - 0.11;
  const top = 2.9;
  const bottom = 0.98;
  for (let i = 0; i < folds; i++) {
    const za = z0 + ((z1 - z0) * i) / folds;
    const zb = z0 + ((z1 - z0) * (i + 1)) / folds;
    const xa = x - (i % 2 === 0 ? 0 : 0.06);
    const xb = x - (i % 2 === 0 ? 0.06 : 0);
    s.quad([xa, bottom, za], [xb, bottom, zb], [xb, top, zb], [xa, top, za]);
  }
}

/** The back wall: the timetable, a tube light */
function backWall(k: RoomKit): void {
  k.solid.mat(SURF.GLOSS, '#6b4a2f', 20);
  wallFrame(k, 'back', -2.6, -1.4, 1.55, 2.3, 0.025, 0.025);
  k.onWall(k.print, 'back', -2.6, -1.4, 1.55, 2.3, 0.012, CLASS_ATLAS.timetable);
  tube(k, 'back', 1.2, 2.75);
}

/** The ceiling: four fans and the projector on its rod */
function ceiling(k: RoomKit): void {
  const s = k.solid;
  for (const [x, y, z] of FANS) {
    s.mat(SURF.GLOSS, ROOM_COLOURS.fan, 21);
    s.bar([x, ROOM.h, z], [x, y + 0.1, z], 0.03);
    s.cyl(x, y, z, 0.1, 0.09, 0.12, k.hi ? 12 : 6, { bottom: true });
    for (let i = 0; i < 3; i++) {
      s.push(x, y + 0.04, z, (i * Math.PI * 2) / 3 + 0.4);
      s.box(0.42, 0, 0, 0.62, 0.012, 0.12, { bottom: true });
      s.pop();
    }
  }
  const p = PROJECTOR;
  const py = ROOM.h - p.drop;
  s.mat(SURF.GLOSS, '#2b2e33', 22).bar([p.x, ROOM.h, p.z], [p.x, py + 0.12, p.z], 0.04);
  s.mat(SURF.GLOSS, '#f0efea', 23).box(p.x, py, p.z, 0.34, 0.12, 0.28, { bottom: true });
  s.mat(SURF.GLOSS, '#22252a', 24).bar([p.x + 0.08, py + 0.06, p.z - 0.13], [p.x + 0.08, py + 0.06, p.z - 0.2], 0.07, k.hi ? 10 : 6); // the lens, to the board
}

/** The teacher's table on the podium: a light top on a dark metal frame, a modesty panel in front */
function teacherDesk(k: RoomKit): void {
  const t = TEACHER_DESK;
  const y = PODIUM.h;
  const s = k.solid;
  s.mat(SURF.PAINT, ROOM_COLOURS.wood, 25).box(t.x, y + t.h - 0.03, t.z, t.w, 0.03, t.d, { bottom: true });
  s.mat(SURF.GLOSS, ROOM_COLOURS.metal, 26);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(t.x + dx * (t.w / 2 - 0.03), y, t.z + dz * (t.d / 2 - 0.03), 0.035, t.h - 0.03, 0.035, { top: false });
  s.box(t.x, y + 0.28, t.z + t.d / 2 - 0.02, t.w - 0.06, t.h - 0.34, 0.012); // the modesty panel, towards the class
}

/**
 * A desk: a top on a metal frame with a book shelf under it. Full: four legs, side rails and the shelf's lip; Fast: two side frames and the shelf
 */
function desk(k: RoomKit, b: GeoBuilder, x: number, z: number, wood: string): void {
  const { width: w, desk: dk } = BENCH;
  const top = dk.top;
  b.mat(SURF.PAINT, wood, 27).box(x, top - dk.thick, z, w, dk.thick, dk.d, { bottom: true });
  b.mat(SURF.GLOSS, ROOM_COLOURS.metal, 28);
  b.box(x, top - 0.2, z - 0.02, w - 0.08, 0.012, dk.d - 0.08); // the shelf
  if (k.hi) {
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(x + dx * (w / 2 - 0.03), 0, z + dz * (dk.d / 2 - 0.03), 0.032, top - dk.thick, 0.032, { top: false });
    for (const dx of [-1, 1]) b.box(x + dx * (w / 2 - 0.03), 0.12, z, 0.025, 0.025, dk.d - 0.06);
    b.box(x, top - 0.2, z - dk.d / 2 + 0.03, w - 0.08, 0.06, 0.012); // the shelf's lip at the front
  } else for (const dx of [-1, 1]) b.box(x + dx * (w / 2 - 0.03), 0, z, 0.03, top - dk.thick, dk.d - 0.04, { top: false });
}

/** A bench behind its desk: a plank seat, the backrest's laminate panel on two posts, a metal frame */
function bench(k: RoomKit, b: GeoBuilder, x: number, z: number, rest: string, wood: string): void {
  const { width: w, seat, rest: r } = BENCH;
  b.mat(SURF.PAINT, wood, 29).box(x, seat.top - 0.03, z, w, 0.03, seat.d, { bottom: true });
  b.mat(SURF.PAINT, rest, 30).box(x, r.y0, z + seat.d / 2 - 0.01, w - 0.04, r.y1 - r.y0, 0.022, { bottom: true });
  b.mat(SURF.GLOSS, ROOM_COLOURS.metal, 31);
  if (k.hi) {
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) b.box(x + dx * (w / 2 - 0.04), 0, z + dz * (seat.d / 2 - 0.03), 0.03, seat.top - 0.03, 0.03, { top: false });
      b.box(x + dx * (w / 2 - 0.12), seat.top, z + seat.d / 2 - 0.03, 0.028, r.y1 - seat.top - 0.02, 0.022); // the backrest's posts
      b.box(x + dx * (w / 2 - 0.04), 0.1, z, 0.022, 0.022, seat.d - 0.06);
    }
  } else for (const dx of [-1, 1]) b.box(x + dx * (w / 2 - 0.04), 0, z, 0.03, seat.top - 0.03, seat.d - 0.04, { top: false });
}

/** Three columns of six: the static desks and benches, and the player's own bench (the back row's middle) in its own mesh */
function benches(k: RoomKit): P3 {
  const own: P3 = [BENCH.columns[1], 0, seatZ(BACK_ROW)];
  BENCH.columns.forEach((x, c) => {
    for (let r = 0; r < BENCH.rows; r++) {
      // the front rows' desks are the old dark ones, as in the clip; the backrests mix white and orange laminate
      const wood = r < 2 && c !== 2 ? ROOM_COLOURS.woodOld : ROOM_COLOURS.wood;
      desk(k, k.solid, x, deskZ(r), wood);
      const rest = (r + c) % 3 === 1 ? ROOM_COLOURS.orange : ROOM_COLOURS.white;
      if (c === 1 && r === BACK_ROW) {
        k.own.push(-own[0], 0, -own[2]);
        bench(k, k.own, x, seatZ(r), ROOM_COLOURS.orange, ROOM_COLOURS.wood);
        k.own.pop();
      } else bench(k, k.solid, x, seatZ(r), rest, wood);
    }
  });
  return own;
}

const cache = new Map<boolean, ClassroomGeometry>();

/** The whole room for a tier (`hi`: Full), built once and kept: a visit after the first uploads the same buffers again */
export function buildClassroom(hi: boolean): ClassroomGeometry {
  const hit = cache.get(hi);
  if (hit) return hit;
  const k = new RoomKit(hi);
  shell(k);
  frontWall(k);
  leftWall(k);
  rightWall(k);
  backWall(k);
  ceiling(k);
  teacherDesk(k);
  const ownAt = benches(k);
  const out: ClassroomGeometry = {
    solid: k.solid.build(),
    print: k.print.build(),
    glow: k.glow.build(),
    own: k.own.build(),
    ownAt,
    triangles: { solid: k.solid.triangleCount, print: k.print.triangleCount, glow: k.glow.triangleCount, own: k.own.triangleCount },
  };
  cache.set(hi, out);
  return out;
}
