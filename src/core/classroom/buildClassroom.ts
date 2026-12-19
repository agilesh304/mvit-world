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
  OWN_FLOOR,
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
  WINDOW_TRANSOM,
  deskZ,
  seatZ,
} from './classroomLayout';

/**
 * The classroom's geometry in its own frame (classroomLayout.ts), built with GeoBuilder like the campus and the arena and cached per tier.
 * Four meshes, four draw calls, no new program for the solid one:
 *   solid  everything lit by the campus surface shader: the walls, ceiling and podium, the boards' frames, the door, the window bank's
 *          frames and grilles, the pillars, fans, projector, the teacher's table and the 17 static desks and benches
 *   print  the polished cement floor (its daylight from the windows painted in), the chalkboard's slate, the poster, the notice board, the
 *          whiteboard, the timetable and the door's glass (one atlas, lit)
 *   glow   what gives or lets in light: the tube lights, the daylight beyond the windows and ventilators, the Digital Board's screen, and
 *          the curtains, which hang against the light and glow through like thin cotton does (the same atlas, unlit)
 *   own    the player's own bench at the back (Last Bench Dodge tumbles it): its own mesh, in its own frame, the seat's middle at the origin
 * Fast keeps every piece and drops the fine work: half the grille's bars and ventilator bars, the curtains' folds, the furniture's floor rails.
 */
export interface ClassroomGeometry {
  solid: THREE.BufferGeometry;
  print: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  own: THREE.BufferGeometry;
  /** where the own bench stands in the room (its frame's origin) */
  ownAt: P3;
  /** the floor patch under the own bench in the print mesh: its first vertex, and its four corners' UVs for each state */
  ownFloor: { first: number; uv: Record<OwnFloor, number[]> };
  triangles: { solid: number; print: number; glow: number; own: number };
}

const HW = ROOM.w / 2;
const T = 0.22; // the walls' thickness, for the openings' reveals
const NO_SIDES = { front: false, back: false, left: false, right: false };
/** A slim upright tube: its four sides only (the ends are never seen) */
const TUBE = { top: false, bottom: false } as const;

/**
 * The room's colours, sampled from the clip's frames (lit, they land near its medians: walls #a9998c-#b3a295, desk tops #af9c87-#bd8b6d,
 * backrests #c2c2c1): dusty peach-beige plaster, cement grey, honey-teak laminate, charcoal steel, soft warm-grey backrests
 */
export const ROOM_COLOURS = {
  wall: '#e8d0c5',
  pillar: '#ecd9cf',
  ceiling: '#ebe3d8',
  podium: '#9d9c98',
  skirting: '#7f7a73',
  steel: '#2b2d30',
  frame: '#a7acb0',
  grille: '#4a4e52',
  tops: ['#c6a07c', '#b6906d', '#cda886'],
  seat: '#c09163',
  rest: '#d4cfc5',
  terracotta: '#c27448',
  fan: '#e2ddd4',
} as const;

/** The few terracotta backrests among the off-white ones, as in the clip: [column, row] */
const TERRACOTTA: ReadonlyArray<readonly [number, number]> = [[0, 1], [1, 3], [2, 2], [0, 4], [2, 4]];

type Rect = readonly [number, number, number, number];
type Wall = 'front' | 'back' | 'left' | 'right';
const uvOf = (r: Rect) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]] as const;

class RoomKit {
  readonly solid = new GeoBuilder();
  readonly print = new GeoBuilder();
  readonly glow = new GeoBuilder();
  readonly own = new GeoBuilder();
  constructor(readonly hi: boolean) {}

  /**
   * A flat quad on a wall, facing into the room, `off` metres off it (negative: behind it, as the daylight beyond the windows). `a0..a1`
   * runs along the wall (x on the front and back walls, z on the side walls), `y0..y1` up it. With `rect`, its atlas picture, upright
   */
  onWall(b: GeoBuilder, wall: Wall, a0: number, a1: number, y0: number, y1: number, off: number, rect?: Rect): void {
    const uv = rect ? uvOf(rect) : undefined;
    if (wall === 'front') b.quad([a0, y0, off], [a1, y0, off], [a1, y1, off], [a0, y1, off], uv);
    else if (wall === 'back') b.quad([a1, y0, ROOM.d - off], [a0, y0, ROOM.d - off], [a0, y1, ROOM.d - off], [a1, y1, ROOM.d - off], uv);
    else if (wall === 'left') b.quad([-HW + off, y0, a1], [-HW + off, y0, a0], [-HW + off, y1, a0], [-HW + off, y1, a1], uv);
    else b.quad([HW - off, y0, a0], [HW - off, y0, a1], [HW - off, y1, a1], [HW - off, y1, a0], uv);
  }
}

/** The shell: the floor, the ceiling, the four walls with the door and the window bank cut out, their reveals, the pillars, the podium */
function shell(k: RoomKit): void {
  const s = k.solid;
  const { w, d, h } = ROOM;
  // the floor is a print: polished cement with the windows' daylight across it
  k.print.quad([-HW, 0, d], [HW, 0, d], [HW, 0, 0], [-HW, 0, 0], uvOf(CLASS_ATLAS.floor));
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
  // the reveals: the wall's thickness round each opening (the sill catches the light)
  for (const win of WINDOWS) {
    const cz = (win.z0 + win.z1) / 2;
    const len = win.z1 - win.z0;
    s.box(HW + T / 2, WINDOW_SILL - 0.03, cz, T, 0.03, len, { ...NO_SIDES, top: true });
    s.box(HW + T / 2, WINDOW_HEAD, cz, T, 0.03, len, { ...NO_SIDES, top: false, bottom: true });
    s.box(HW + T / 2, WINDOW_SILL, win.z0 - 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { ...NO_SIDES, front: true, top: false });
    s.box(HW + T / 2, WINDOW_SILL, win.z1 + 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { ...NO_SIDES, back: true, top: false });
  }
  s.box(-HW - T / 2, DOOR.h, DOOR.z, T, 0.03, DOOR.w, { ...NO_SIDES, top: false, bottom: true });
  // the pillars: the front-right corner and the one breaking the window bank
  s.mat(SURF.PAINT, ROOM_COLOURS.pillar, 6);
  for (const p of PILLARS) s.box((p.x0 + p.x1) / 2, 0, (p.z0 + p.z1) / 2, p.x1 - p.x0, h, p.z1 - p.z0, { top: false });
  // a low grey skirting round the floor (not across the door)
  s.mat(SURF.PAINT, ROOM_COLOURS.skirting, 7);
  const sk = 0.08;
  s.box(0, 0, 0.006, w, sk, 0.012, { top: true, front: true, back: false, left: false, right: false });
  s.box(0, 0, d - 0.006, w, sk, 0.012, { top: true, back: true, front: false, left: false, right: false });
  s.box(-HW + 0.006, 0, dz0 / 2, 0.012, sk, dz0, { top: true, right: true, front: false, back: false, left: false });
  s.box(-HW + 0.006, 0, (dz1 + d) / 2, 0.012, sk, d - dz1, { top: true, right: true, front: false, back: false, left: false });
  s.box(HW - 0.006, 0, d / 2, 0.012, sk, d, { top: true, left: true, front: false, back: false, right: false });
  // the podium: a clean concrete step along the front
  s.mat(SURF.PAINT, ROOM_COLOURS.podium, 8).box(0, 0, PODIUM.z1 / 2, w, PODIUM.h, PODIUM.z1, { back: true, front: false, left: false, right: false });
  // the building round the room: a closed dark box facing out, past the daylight behind the windows. From inside every face is turned away
  // (culled, never drawn); from anywhere outside the room reads as solid, never as a cut-away box in the void (12 triangles)
  s.mat(SURF.PAINT, SKIN, 9).box(0, -SKIN_GAP, d / 2, w + 2 * SKIN_GAP, h + 2 * SKIN_GAP, d + 2 * SKIN_GAP, { bottom: true });
}
/** The outer skin's colour (the room's dark clear colour) and its gap round the walls */
export const SKIN = '#15191c';
const SKIN_GAP = 1.2;

/** A frame of four bars round a rectangle on a wall, `bar` wide and `depth` proud */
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

/**
 * The front wall: the chalkboard in its aluminium frame with the chalk tray, the tube light over it, the whiteboard and the navy notice
 * board to its right, and the Digital Board on the clean stretch to its left
 */
function frontWall(k: RoomKit): void {
  const c = CHALKBOARD;
  const x0 = c.x - c.w / 2;
  const x1 = c.x + c.w / 2;
  k.onWall(k.print, 'front', x0, x1, c.y0, c.y1, 0.012, CLASS_ATLAS.chalk);
  k.solid.mat(SURF.GLOSS, ROOM_COLOURS.frame, 10);
  wallFrame(k, 'front', x0, x1, c.y0, c.y1, 0.02, 0.022);
  k.solid.box(c.x, c.y0 - 0.06, 0.05, c.w, 0.022, 0.09); // the chalk tray
  for (const b of [WHITEBOARD, NOTICE_BOARD]) wallFrame(k, 'front', b.x - b.w / 2, b.x + b.w / 2, b.y0, b.y1, 0.022, 0.024);
  k.onWall(k.print, 'front', WHITEBOARD.x - WHITEBOARD.w / 2, WHITEBOARD.x + WHITEBOARD.w / 2, WHITEBOARD.y0, WHITEBOARD.y1, 0.01, CLASS_ATLAS.white);
  k.onWall(k.print, 'front', NOTICE_BOARD.x - NOTICE_BOARD.w / 2, NOTICE_BOARD.x + NOTICE_BOARD.w / 2, NOTICE_BOARD.y0, NOTICE_BOARD.y1, 0.01, CLASS_ATLAS.notice);
  tube(k, 'front', BOARD_TUBE.x, BOARD_TUBE.y);
  // the Digital Board: a slim black bezel, its lit screen, the camera bar on top
  const b = DIGITAL_BOARD;
  k.solid.mat(SURF.GLOSS, '#121417', 11).box(b.x, b.y - b.h / 2 - 0.03, b.depth / 2, b.w + 0.06, b.h + 0.06, b.depth, { back: false, bottom: true });
  k.solid.mat(SURF.GLOSS, '#22252a', 12).box(b.x, b.y + b.h / 2 + 0.03, 0.03, 0.22, 0.035, 0.05, { back: false });
  k.onWall(k.glow, 'front', b.x - b.w / 2, b.x + b.w / 2, b.y - b.h / 2, b.y + b.h / 2, b.depth + 0.002, CLASS_ATLAS.screen);
}

/** The left wall: the black-framed half-glass door (closed), the switchboard, the poster, two tube lights */
function leftWall(k: RoomKit): void {
  const s = k.solid;
  const x = -HW - 0.08; // the door stands a little inside the wall's middle
  const z0 = DOOR.z - DOOR.w / 2;
  const z1 = DOOR.z + DOOR.w / 2;
  // the black frame round the opening, the white leaf, its black glazing bars, a handle; the glass between them
  s.mat(SURF.GLOSS, '#1c1e21', 13);
  s.box(-HW + 0.02, 0, z0 + 0.035, 0.07, DOOR.h, 0.07, { left: false });
  s.box(-HW + 0.02, 0, z1 - 0.035, 0.07, DOOR.h, 0.07, { left: false });
  s.box(-HW + 0.02, DOOR.h - 0.07, DOOR.z, 0.07, 0.07, DOOR.w, { left: false, bottom: true });
  s.mat(SURF.PAINT, '#eceae4', 14);
  s.box(x, 0, DOOR.z, 0.04, DOOR.glass, DOOR.w - 0.14, { left: false });
  s.box(x, DOOR.glass + 0.82, DOOR.z, 0.04, DOOR.h - 0.07 - DOOR.glass - 0.82, DOOR.w - 0.14, { left: false });
  s.mat(SURF.GLOSS, '#1c1e21', 15);
  s.box(x + 0.02, DOOR.glass, z0 + 0.1, 0.05, 0.82, 0.06, { left: false });
  s.box(x + 0.02, DOOR.glass, z1 - 0.1, 0.05, 0.82, 0.06, { left: false });
  s.box(x + 0.02, DOOR.glass - 0.03, DOOR.z, 0.05, 0.05, DOOR.w - 0.14, { left: false });
  s.box(x + 0.04, 1.0, z1 - 0.17, 0.06, 0.03, 0.12, { left: false, bottom: true });
  const g = CLASS_ATLAS.doorGlass;
  k.print.quad([x + 0.02, DOOR.glass + 0.02, z1 - 0.13], [x + 0.02, DOOR.glass + 0.02, z0 + 0.13], [x + 0.02, DOOR.glass + 0.82, z0 + 0.13], [x + 0.02, DOOR.glass + 0.82, z1 - 0.13], uvOf(g));
  // the switchboard by the door
  s.mat(SURF.GLOSS, '#f2f1ec', 16).box(-HW + 0.015, SWITCHBOARD.y, SWITCHBOARD.z, 0.03, SWITCHBOARD.h, SWITCHBOARD.w, { left: false });
  // the poster, framed
  k.solid.mat(SURF.GLOSS, '#1b1f26', 17);
  wallFrame(k, 'left', POSTER.z - POSTER.w / 2, POSTER.z + POSTER.w / 2, POSTER.y0, POSTER.y1, 0.016, 0.02);
  k.onWall(k.print, 'left', POSTER.z - POSTER.w / 2, POSTER.z + POSTER.w / 2, POSTER.y0, POSTER.y1, 0.01, CLASS_ATLAS.poster);
  tube(k, 'left', 3.2, 2.95);
  tube(k, 'left', 7.4, 2.95);
}

/**
 * The right wall: the long bank of metal-grilled windows, tall lower lights under a transom and a row of ventilators to the head, the soft
 * daylight beyond, and the gathered curtains on their rods
 */
function rightWall(k: RoomKit): void {
  const s = k.solid;
  const gx = HW + 0.1; // the grille's plane, inside the reveal
  const fx = HW + 0.06; // the frame's
  for (const win of WINDOWS) {
    const len = win.z1 - win.z0;
    const cz = (win.z0 + win.z1) / 2;
    // the daylight beyond, a little larger than the opening; the ventilators show the bright sky over the trees
    k.onWall(k.glow, 'right', win.z0 - 0.2, win.z1 + 0.2, WINDOW_SILL - 0.2, WINDOW_TRANSOM + 0.02, -0.4, CLASS_ATLAS.outside);
    k.onWall(k.glow, 'right', win.z0 - 0.2, win.z1 + 0.2, WINDOW_TRANSOM + 0.02, WINDOW_HEAD + 0.2, -0.4, CLASS_ATLAS.sky);
    s.mat(SURF.PAINT, ROOM_COLOURS.grille, 18);
    const post = (z: number, y0: number, y1: number, size: number, x = fx) => s.box(x, y0, z, size, y1 - y0, size, { ...TUBE, right: false });
    const rail = (y: number, size: number, x = fx) => s.box(x, y, cz, size, size, len, { top: true, bottom: true, front: false, back: false, right: false });
    // the frame: sill, transom, head and the two jambs
    rail(WINDOW_SILL, 0.05);
    rail(WINDOW_TRANSOM, 0.06);
    rail(WINDOW_HEAD - 0.05, 0.05);
    post(win.z0 + 0.025, WINDOW_SILL, WINDOW_HEAD, 0.05);
    post(win.z1 - 0.025, WINDOW_SILL, WINDOW_HEAD, 0.05);
    // the lower lights' mullions, about every 0.72 m
    const panes = Math.max(1, Math.round(len / 0.72));
    for (let i = 1; i < panes; i++) post(win.z0 + (len * i) / panes, WINDOW_SILL, WINDOW_TRANSOM, 0.045);
    // the ventilators: narrower panes over the transom (Fast: the lower lights' spacing)
    const vents = k.hi ? panes * 2 : panes;
    for (let i = 1; i < vents; i++) post(win.z0 + (len * i) / vents, WINDOW_TRANSOM, WINDOW_HEAD, 0.03);
    // the grille: slim vertical bars (every 11 cm on Full, 22 on Fast) and two flat cross bars through them
    const n = Math.round(len / (k.hi ? 0.11 : 0.22));
    for (let i = 1; i < n; i++) post(win.z0 + (len * i) / n, WINDOW_SILL + 0.05, WINDOW_TRANSOM, 0.011, gx);
    for (const t of [0.36, 0.7]) rail(WINDOW_SILL + (WINDOW_TRANSOM - WINDOW_SILL) * t, 0.016, gx);
    // the curtain rod, just under the transom
    s.mat(SURF.GLOSS, '#8d9195', 19).box(HW - 0.08, WINDOW_TRANSOM - 0.05, cz, 0.022, 0.022, len + 0.3, { bottom: true });
  }
  // the curtains, gathered narrow at the ends of each window and in its middle, as left after the morning's class
  const [a, b] = WINDOWS;
  const panels: Array<[number, number, number]> = [
    [a.z0 - 0.1, a.z0 + 0.45, 0.02],
    [a.z0 + (a.z1 - a.z0) * 0.5, a.z0 + (a.z1 - a.z0) * 0.5 + 0.58, -0.05],
    [a.z1 - 0.48, a.z1 + 0.08, 0.06],
    [b.z0 - 0.08, b.z0 + 0.5, -0.04],
    [b.z0 + (b.z1 - b.z0) * 0.4, b.z0 + (b.z1 - b.z0) * 0.4 + 0.55, 0.05],
    [b.z0 + (b.z1 - b.z0) * 0.62, b.z0 + (b.z1 - b.z0) * 0.62 + 0.5, -0.03],
    [b.z1 - 0.48, b.z1 + 0.1, 0.04],
  ];
  panels.forEach(([z0, z1, sway], i) => curtain(k, z0, z1, sway, i));
}

/**
 * One curtain panel, gathered in folds across z0..z1 and hanging from the rod to below the sill, its hem swung a little (`sway`). It is in
 * the glow mesh: cotton against the daylight is lit from behind, so the atlas's folds carry its shading
 */
function curtain(k: RoomKit, z0: number, z1: number, sway: number, i: number): void {
  const g = k.glow;
  const folds = k.hi ? 8 : 4;
  const x = HW - 0.11;
  const top = WINDOW_TRANSOM - 0.04;
  const hem = WINDOW_SILL + 0.22 + (i % 3) * 0.06;
  const [u0, v0, u1, v1] = CLASS_ATLAS.curtain;
  // a slice of the folds' picture per panel, so neighbours differ
  const uA = u0 + (u1 - u0) * ((i * 0.37) % 0.5);
  const uB = uA + (u1 - u0) * 0.5;
  for (let f = 0; f < folds; f++) {
    const ta = f / folds;
    const tb = (f + 1) / folds;
    const za = z0 + (z1 - z0) * ta;
    const zb = z0 + (z1 - z0) * tb;
    const depth = k.hi ? 0.05 : 0.025;
    const xa = x - (f % 2 === 0 ? 0 : depth);
    const xb = x - (f % 2 === 0 ? depth : 0);
    const ua = uA + (uB - uA) * ta;
    const ub = uA + (uB - uA) * tb;
    g.quad([xa, hem, za + sway], [xb, hem, zb + sway], [xb, top, zb], [xa, top, za], [[ua, v0], [ub, v0], [ub, v1], [ua, v1]]);
  }
}

/** The back wall: the timetable, a tube light */
function backWall(k: RoomKit): void {
  k.solid.mat(SURF.GLOSS, '#6b4a2f', 20);
  wallFrame(k, 'back', -2.6, -1.4, 1.6, 2.35, 0.022, 0.022);
  k.onWall(k.print, 'back', -2.6, -1.4, 1.6, 2.35, 0.012, CLASS_ATLAS.timetable);
  tube(k, 'back', 1.2, 2.95);
}

/** The ceiling: four fans on their down-rods and the black projector */
function ceiling(k: RoomKit): void {
  const s = k.solid;
  for (const [x, y, z] of FANS) {
    s.mat(SURF.GLOSS, ROOM_COLOURS.fan, 21);
    s.bar([x, ROOM.h, z], [x, y + 0.1, z], 0.028);
    s.cyl(x, y, z, 0.1, 0.085, 0.12, k.hi ? 12 : 6, { bottom: true });
    for (let i = 0; i < 3; i++) {
      s.push(x, y + 0.04, z, (i * Math.PI * 2) / 3 + 0.4);
      s.box(0.44, 0, 0, 0.64, 0.01, 0.11, { bottom: true });
      s.pop();
    }
  }
  const p = PROJECTOR;
  const py = ROOM.h - p.drop;
  s.mat(SURF.GLOSS, '#2b2e33', 22).bar([p.x, ROOM.h, p.z], [p.x, py + 0.12, p.z], 0.04);
  s.mat(SURF.GLOSS, '#1d1f23', 23).box(p.x, py, p.z, 0.34, 0.12, 0.3, { bottom: true });
  s.mat(SURF.GLOSS, '#3a3d42', 24).bar([p.x + 0.08, py + 0.06, p.z - 0.14], [p.x + 0.08, py + 0.06, p.z - 0.2], 0.07, k.hi ? 10 : 6);
}

/** The teacher's table on the podium: a light top on an open charcoal frame, an apron under the top and a rail near the floor */
function teacherDesk(k: RoomKit): void {
  const t = TEACHER_DESK;
  const y = PODIUM.h;
  const s = k.solid;
  s.mat(SURF.PAINT, ROOM_COLOURS.tops[0], 25).box(t.x, y + t.h - 0.03, t.z, t.w, 0.03, t.d, { bottom: true });
  s.mat(SURF.PAINT, ROOM_COLOURS.steel, 26);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) s.box(t.x + dx * (t.w / 2 - 0.02), y, t.z + dz * (t.d / 2 - 0.02), 0.035, t.h - 0.03, 0.035, TUBE);
  s.box(t.x, y + t.h - 0.1, t.z, t.w - 0.04, 0.07, t.d - 0.04, { top: false, bottom: true });
  s.box(t.x, y + 0.14, t.z - t.d / 2 + 0.02, t.w - 0.04, 0.03, 0.03, { top: true, front: true, back: true, left: false, right: false });
  s.box(t.x, y + 0.14, t.z + t.d / 2 - 0.02, t.w - 0.04, 0.03, 0.03, { top: true, front: true, back: true, left: false, right: false });
}

/**
 * A desk: a light laminate top and a charcoal book tray under it (its front panel and floor, open to the student) on four slim tubes, open
 * underneath; Full adds the floor rails between the legs
 */
function desk(k: RoomKit, b: GeoBuilder, x: number, z: number, top: string): void {
  const { width: w, desk: dk } = BENCH;
  const y = dk.top;
  b.mat(SURF.PAINT, top, 27).box(x, y - dk.thick, z, w, dk.thick, dk.d, { bottom: true });
  b.mat(SURF.PAINT, ROOM_COLOURS.steel, 28);
  b.box(x, y - 0.17, z, w - 0.06, 0.012, dk.d - 0.05, { top: true, bottom: true, front: false, back: false, left: false, right: false }); // the tray's floor
  b.box(x, y - 0.17, z - dk.d / 2 + 0.03, w - 0.06, 0.14, 0.012, { top: false, front: true, back: true, left: false, right: false }); // its front panel
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(x + dx * (w / 2 - 0.02), 0, z + dz * (dk.d / 2 - 0.02), 0.028, y - dk.thick, 0.028, TUBE);
  if (k.hi) for (const dx of [-1, 1]) b.box(x + dx * (w / 2 - 0.02), 0.07, z, 0.022, 0.022, dk.d - 0.04, { top: true, bottom: true, front: false, back: false });
}

/**
 * A bench behind its desk: a plank seat on four slim tubes, the back two rising past the seat to carry a slim backrest board (off-white,
 * a few terracotta). Full adds the floor rails
 */
function bench(k: RoomKit, b: GeoBuilder, x: number, z: number, rest: string): void {
  const { width: w, seat, rest: r } = BENCH;
  b.mat(SURF.PAINT, ROOM_COLOURS.seat, 29).box(x, seat.top - 0.025, z, w, 0.025, seat.d, { bottom: true });
  const back = z + seat.d / 2 - 0.02;
  b.mat(SURF.PAINT, rest, 30).box(x, r.y0, back - 0.016, w - 0.06, r.y1 - r.y0, 0.016, { bottom: true });
  b.mat(SURF.PAINT, ROOM_COLOURS.steel, 31);
  for (const dx of [-1, 1]) {
    const lx = x + dx * (w / 2 - 0.05);
    b.box(lx, 0, z - seat.d / 2 + 0.03, 0.026, seat.top - 0.025, 0.026, TUBE); // front leg
    b.box(lx, 0, back + 0.013, 0.026, r.y1 + 0.03, 0.026, { ...TUBE, top: true }); // back leg and backrest post
    if (k.hi) b.box(lx, 0.07, z, 0.02, 0.02, seat.d - 0.06, { top: true, bottom: true, front: false, back: false });
  }
}

/** Three columns of six: the static desks and benches, and the player's own bench (the back row's middle) in its own mesh */
function benches(k: RoomKit): P3 {
  const own: P3 = [BENCH.columns[1], 0, seatZ(BACK_ROW)];
  BENCH.columns.forEach((x, c) => {
    for (let r = 0; r < BENCH.rows; r++) {
      desk(k, k.solid, x, deskZ(r), ROOM_COLOURS.tops[(r * 2 + c) % 3]);
      const rest = TERRACOTTA.some(([tc, tr]) => tc === c && tr === r) ? ROOM_COLOURS.terracotta : ROOM_COLOURS.rest;
      if (c === 1 && r === BACK_ROW) {
        k.own.push(-own[0], 0, -own[2]);
        bench(k, k.own, x, seatZ(r), ROOM_COLOURS.rest);
        k.own.pop();
      } else bench(k, k.solid, x, seatZ(r), rest);
    }
  });
  return own;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The room's light, baked into the vertex colours (no extra pass, no shadow map): bright on the window side, falling off to a warm shade
 * on the door wall and in the front corner; the window wall itself, seen against the light, darker; everything low near the floor dimmer,
 * so the furniture sits in its contact shadows (the floor's own pools are painted in its print). `at` places a mesh with its own frame
 */
function bakeDaylight(g: THREE.BufferGeometry, at: P3 = [0, 0, 0]): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + at[0];
    const y = pos.getY(i) + at[1];
    const z = pos.getZ(i) + at[2];
    let f = 0.76 + 0.32 * smooth(-3.6, 3.7, x);
    f *= 0.92 + 0.08 * smooth(0.3, 3.2, z); // the front wall's corner
    if (nor.getX(i) < -0.6 && x > HW - 0.4) f = 0.72; // the window wall, against the light
    f *= 0.62 + 0.38 * smooth(0, 0.55, y); // the floor's contact: legs, rails, skirting
    // shade is warm (the light in it has bounced off peach plaster and teak)
    const shade = Math.max(0, 1 - f);
    col.setXYZ(i, col.getX(i) * f, col.getY(i) * f * (1 - shade * 0.03), col.getZ(i) * f * (1 - shade * 0.08));
  }
  col.needsUpdate = true;
}

/**
 * The patch of floor under the player's bench, over the floor print (2 mm up): it shows the floor's own picture of that spot (the bench's
 * shadow under it), then bare floor while the bench tumbles, then the fallen bench's shadow. Returns its first vertex in the print mesh
 */
function ownFloor(k: RoomKit): ClassroomGeometry['ownFloor'] {
  const { x0, x1, z0, z1 } = OWN_FLOOR;
  const f = CLASS_ATLAS.floor;
  const u = (x: number) => f[0] + ((x + HW) / ROOM.w) * (f[2] - f[0]);
  const v = (z: number) => f[3] - (z / ROOM.d) * (f[3] - f[1]);
  const first = k.print.vertexCount;
  const up = [u(x0), v(z1), u(x1), v(z1), u(x1), v(z0), u(x0), v(z0)];
  k.print.quad([x0, 0.002, z1], [x1, 0.002, z1], [x1, 0.002, z0], [x0, 0.002, z0], [[up[0], up[1]], [up[2], up[3]], [up[4], up[5]], [up[6], up[7]]]);
  const of = (r: readonly number[]) => uvOf(r as Rect).flat();
  return { first, uv: { up, bare: of(CLASS_ATLAS.benchBare), fallen: of(CLASS_ATLAS.benchFallen) } };
}
export type OwnFloor = 'up' | 'bare' | 'fallen';
/** Shows the floor under the player's bench as it is (upright, bare while it tumbles, fallen): four UVs of the print mesh */
export function setOwnFloor(g: ClassroomGeometry, state: OwnFloor): void {
  const uv = g.print.getAttribute('uv') as THREE.BufferAttribute;
  const src = g.ownFloor.uv[state];
  for (let i = 0; i < 4; i++) uv.setXY(g.ownFloor.first + i, src[i * 2], src[i * 2 + 1]);
  uv.needsUpdate = true;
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
  const floorPatch = ownFloor(k);
  const solid = k.solid.build();
  const own = k.own.build();
  bakeDaylight(solid);
  bakeDaylight(own, ownAt);
  const out: ClassroomGeometry = {
    solid,
    print: k.print.build(),
    glow: k.glow.build(),
    own,
    ownAt,
    ownFloor: floorPatch,
    triangles: { solid: k.solid.triangleCount, print: k.print.triangleCount, glow: k.glow.triangleCount, own: k.own.triangleCount },
  };
  cache.set(hi, out);
  return out;
}
