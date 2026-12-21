import * as THREE from 'three';

/**
 * The MVIT Auditorium inside (real photos: the hall from the back and from the stage's side). Pure numbers, shared by the builder, the
 * framing and verify. The room's own frame: x across (-W/2..W/2), y up, z from the stage wall (0) to the back wall (D). The audience faces
 * -z, towards the stage. It stands in the world at `HALL_ORIGIN`, the real hall's place on the avenue: the campus sleeps with nothing kept
 * while it is up (`hibernate: 'indoor'`), so nothing of the campus shows through
 */
export type V3 = [number, number, number];
export const HALL_ORIGIN: V3 = [26.2, 0, -76.4];
export const toHallWorld = ([x, y, z]: V3): V3 => [x + HALL_ORIGIN[0], y + HALL_ORIGIN[1], z + HALL_ORIGIN[2]];

export const HALL = {
  w: 30,
  d: 40,
  /** the side walls' height, and the pitched ceiling's ridge over the middle */
  wallH: 8.4,
  ridgeH: 10.8,
  /** the lavender band low on the walls, the cream above it */
  band: 2.9,
  /** the raised stage across the front: depth, height, width */
  stage: { d: 7, h: 1.1, w: 26 },
  /** the red carpet apron in front of the stage, from z0 to z1 */
  apron: [7, 9.4] as [number, number],
  /** chair rows: the first row's z, the pitch between rows, how many; two blocks either side of the central aisle */
  rows: { z0: 10.6, pitch: 1.3, count: 17 },
  aisle: 4.4,
  block: 11.6,
  seatPitch: 0.64,
  /** wood columns along each side wall, every `pitch` from z0 */
  columns: { z0: 9, pitch: 5.2, count: 6 },
} as const;

/** The LED screen in the middle of the stage's back wall: centre and size (local) */
export const HALL_SCREEN = { x: 0, y: 4.4, z: 0.22, w: 9.2, h: 4.4 } as const;
/** The podium at the right of the stage (stage right, seen from the hall: +x) */
export const PODIUM: V3 = [9.2, HALL.stage.h, 3.4];

/** Inside the room's walls, with `margin` to spare */
export const inHall = ([x, y, z]: V3, margin = 0): boolean =>
  Math.abs(x) < HALL.w / 2 - margin && y > margin && y < HALL.wallH - margin && z > margin && z < HALL.d - margin;

/** Every chair: x, z (local) */
export function hallChairs(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const perBlock = Math.floor(HALL.block / HALL.seatPitch);
  for (let r = 0; r < HALL.rows.count; r++) {
    const z = HALL.rows.z0 + r * HALL.rows.pitch;
    for (const s of [-1, 1])
      for (let i = 0; i < perBlock; i++) out.push([s * (HALL.aisle / 2 + 0.36 + i * HALL.seatPitch), z]);
  }
  return out;
}

/** Where the camera stands: the back of the hall (the door), on the stage looking out, or in a seat looking at the stage */
export type HallView = 'door' | 'stage' | 'seat';
const SHOTS: Record<HallView, { eye: V3; look: V3; fov: number }> = {
  door: { eye: [0, 6.0, 38.4], look: [0, 3.3, 2], fov: 50 },
  stage: { eye: [1.2, 3.0, 4.2], look: [-0.6, 1.4, 26], fov: 62 },
  seat: { eye: [-2.4, 2.05, 15.6], look: [0, 3.7, 0.6], fov: 56 },
};

/**
 * The lens for a view on this screen. An upright phone stands further back with a wider lens, so the stage (or the crowd) still fits across.
 * Local position; the room has no turn, so the quaternion is the world's
 */
export function hallShot(view: HallView, aspect: number): { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number } {
  const s = SHOTS[view];
  const upright = aspect < 1;
  const eye = new THREE.Vector3(...s.eye);
  const look = new THREE.Vector3(...s.look);
  if (upright) eye.add(eye.clone().sub(look).setY(0).normalize().multiplyScalar(view === 'door' ? 0 : 2.2));
  const m = new THREE.Matrix4().lookAt(eye, look, new THREE.Vector3(0, 1, 0));
  return { position: eye, quaternion: new THREE.Quaternion().setFromRotationMatrix(m), fov: upright ? Math.min(78, s.fov + 16) : s.fov };
}
