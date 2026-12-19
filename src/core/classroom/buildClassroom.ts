import * as THREE from 'three';
import { GeoBuilder, SURF } from '../world/geo';
import { DOOR, PODIUM, ROOM, WINDOWS, WINDOW_HEAD, WINDOW_SILL } from './classroomLayout';

/**
 * The classroom's geometry in its own frame (classroomLayout.ts), built with GeoBuilder like the campus and the arena and cached per tier:
 *   solid  everything lit by the campus surface shader (walls, floor, podium, furniture): one draw call, no new program
 */
export interface ClassroomGeometry {
  solid: THREE.BufferGeometry;
  /** the solid mesh's triangles, for verify's budget */
  triangles: number;
}

const HW = ROOM.w / 2;
const T = 0.2; // the walls' thickness, for the openings' reveals

/** The room's colours, from the clip */
export const ROOM_COLOURS = {
  wall: '#f0c6a6',
  ceiling: '#f3eee6',
  floor: '#a9aaa5',
  podium: '#9c9c97',
} as const;

class RoomKit {
  readonly solid = new GeoBuilder();
  constructor(readonly hi: boolean) {}
}

/** The shell: floor, ceiling, the four walls with the door and the windows cut out, their reveals, and the podium along the front */
function shell(k: RoomKit): void {
  const s = k.solid;
  const { w, d, h } = ROOM;
  // floor and ceiling: one face each, towards the room
  s.mat(SURF.STONE, ROOM_COLOURS.floor, 3).box(0, -0.1, d / 2, w, 0.1, d, { front: false, back: false, left: false, right: false });
  s.mat(SURF.PAINT, ROOM_COLOURS.ceiling, 4).box(0, h, d / 2, w, 0.1, d, { top: false, bottom: true, front: false, back: false, left: false, right: false });
  s.mat(SURF.PAINT, ROOM_COLOURS.wall, 5);
  // front wall (faces +z) and back wall (faces -z)
  s.box(0, 0, -T / 2, w, h, T, { front: true, back: false, left: false, right: false, top: false });
  s.box(0, 0, d + T / 2, w, h, T, { front: false, back: true, left: false, right: false, top: false });
  // the left wall faces +x, with the door's opening; the right wall faces -x, with the two windows
  const left = (z0: number, z1: number, y0: number, y1: number) =>
    s.box(-HW - T / 2, y0, (z0 + z1) / 2, T, y1 - y0, z1 - z0, { right: true, left: false, front: false, back: false, top: false });
  const right = (z0: number, z1: number, y0: number, y1: number) =>
    s.box(HW + T / 2, y0, (z0 + z1) / 2, T, y1 - y0, z1 - z0, { left: true, right: false, front: false, back: false, top: false });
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
    s.box(HW + T / 2, WINDOW_SILL - 0.04, cz, T, 0.04, len, { top: true, front: false, back: false, left: false, right: false }); // sill
    s.box(HW + T / 2, WINDOW_HEAD, cz, T, 0.04, len, { bottom: true, top: false, front: false, back: false, left: false, right: false });
    s.box(HW + T / 2, WINDOW_SILL, win.z0 - 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { front: true, back: false, left: false, right: false, top: false });
    s.box(HW + T / 2, WINDOW_SILL, win.z1 + 0.02, T, WINDOW_HEAD - WINDOW_SILL, 0.04, { back: true, front: false, left: false, right: false, top: false });
  }
  s.box(-HW - T / 2, DOOR.h, DOOR.z, T, 0.04, DOOR.w, { bottom: true, top: false, front: false, back: false, left: false, right: false });
  s.box(-HW - T / 2, 0, dz0 - 0.02, T, DOOR.h, 0.04, { front: true, back: false, left: false, right: false, top: false });
  s.box(-HW - T / 2, 0, dz1 + 0.02, T, DOOR.h, 0.04, { back: true, front: false, left: false, right: false, top: false });
  // the podium: a low step along the front, its edge a shade darker
  s.mat(SURF.STONE, ROOM_COLOURS.podium, 6).box(0, 0, PODIUM.z1 / 2, w, PODIUM.h, PODIUM.z1, { back: false, left: false, right: false });
}

const cache = new Map<boolean, ClassroomGeometry>();

/** The whole room for a tier (`hi`: Full), built once and kept: a visit after the first uploads the same buffers again */
export function buildClassroom(hi: boolean): ClassroomGeometry {
  const hit = cache.get(hi);
  if (hit) return hit;
  const k = new RoomKit(hi);
  shell(k);
  const solid = k.solid.build();
  const out: ClassroomGeometry = { solid, triangles: k.solid.triangleCount };
  cache.set(hi, out);
  return out;
}
