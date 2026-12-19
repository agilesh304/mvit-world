import * as THREE from 'three';
import type { CameraShot } from '../controller/cameraShot';
import { BENCHES, BLACK_STEPS, STONE_BENCHES, stepsPoint } from './layout';
import { CANTEEN_SEATS } from './newsStands';
import { LOUNGE_FLOOR, LOUNGE_YAW, VIP_FREE_SEAT, VIP_ON, VIP_SOFA, loungeAt } from './vipCorner';

/**
 * Eight places worth sitting down at. What is said and heard there hangs on this name (copy/dictionary.ts, audio/ambience.ts). `vip` is the
 * open seat on Sheru Bhai's sofa in the gazebo (vipCorner.ts): one seat, and the only one a selfie may be taken from (App `selfieAllowed`)
 */
export type Landmark = 'apj' | 'pond' | 'courtyard' | 'canteen' | 'park' | 'ground' | 'steps' | 'vip';
/** The seat beside Sheru Bhai */
export const VIP_SEAT_ID = 'vip-sofa';

/** A point seen from the bench: to the right, up from the floor, forward, in world units */
type FromSeat = readonly [number, number, number];

export interface Seat {
  id: string;
  landmark: Landmark;
  /** Where the hips go */
  x: number;
  z: number;
  /** Top of the bench, and the ground in front of it */
  top: number;
  floor: number;
  /** Looks along (sin, cos) */
  yaw: number;
  /** Where you stand up to, forward of the seat. Negative: behind it */
  step: number;
  /** The picture: where the camera is and what it looks at */
  camera: FromSeat;
  look: FromSeat;
  /**
   * Places side by side on it: 3 (left, middle, right, `spacing` apart along the bench) or 1 (the sofa). A seat in SEATS is the middle one;
   * `seatSlot()` moves to another. The others on the campus channel are told which bench and which place (crowd.ts `SEAT_BENCH`)
   */
  slots: number;
  slot: number;
  spacing: number;
}

export const SIT_REACH = 1.6;
/** Hip to hip on a bench, at most, units (0.67 m): two students side by side, never in each other's lap */
export const SLOT_SPACING = 0.56;

/** `span`: the bench's length, units. Benches have three places, a sofa's free seat one */
const seat = (id: string, landmark: Landmark, [x, z, yaw, floor, height]: readonly [number, number, number, number, number], camera: FromSeat, look: FromSeat, step = 0.95, span = 1.8): Seat => ({
  id, landmark, x, z, yaw, floor, top: floor + height, step, camera, look,
  slots: span > 1.2 ? 3 : 1, slot: span > 1.2 ? 1 : 0, spacing: Math.min(SLOT_SPACING, (span - 0.5) / 2),
});

/** Concrete and teak, with a back rest: seat 0.52 up */
const teak = (i: number): [number, number, number, number, number] => {
  const [x, z, yaw] = BENCHES[i];
  return [x + Math.sin(yaw) * 0.04, z + Math.cos(yaw) * 0.04, yaw, 0.06, 0.46];
};
/** Plain stone slabs on the outer walk of APJ Space, looking over the striped lawn to the black frames and the Main Block */
const stone = (i: number): [number, number, number, number, number] => {
  const [x, z, yaw, floor] = STONE_BENCHES[i];
  return [x, z, yaw, floor, 0.46];
};
/** The curved black steps: on the top tier at this angle, facing the middle of the arc, which is the gazebo entrance across the junction */
const stepSeat = (deg: number): [number, number, number, number, number] => {
  const a = (deg * Math.PI) / 180;
  const [x, z] = stepsPoint(BLACK_STEPS.seatRadius, a);
  const tiers = BLACK_STEPS.tiers;
  const [floor, top] = [tiers[tiers.length - 2][2], tiers[tiers.length - 1][2]];
  return [x, z, Math.atan2(-Math.cos(a), -Math.sin(a)), floor, top - floor];
};
const plank = (i: number, yaw: number, forward = 0): [number, number, number, number, number] => {
  const [x, floor, z] = CANTEEN_SEATS[i];
  return [x + Math.sin(yaw) * forward, z + Math.cos(yaw) * forward, yaw, floor, 0.445];
};

export const SEATS: Seat[] = [
  seat('apj-east', 'apj', stone(0), [1.5, 1.75, -2.4], [-1.4, 1.5, 8], 0.95, 1.6),
  seat('apj-middle', 'apj', stone(1), [1.5, 1.75, -2.4], [-1.4, 1.5, 8], 0.95, 1.6),
  seat('apj-west', 'apj', stone(2), [-1.5, 1.75, -2.4], [1.4, 1.5, 8], 0.95, 1.6),

  seat('courtyard-nw', 'courtyard', teak(0), [1.5, 1.7, -2.5], [-0.6, 1.5, 8]),
  seat('courtyard-sw', 'courtyard', teak(1), [1.5, 1.7, -2.5], [-0.6, 1.5, 8]),
  seat('courtyard-ne', 'courtyard', teak(2), [-1.5, 1.7, -2.5], [0.6, 1.5, 8]),
  seat('courtyard-se', 'courtyard', teak(3), [-1.5, 1.7, -2.5], [0.6, 1.5, 8]),

  seat('pond-east', 'pond', teak(10), [1.5, 1.9, -2.6], [-1.0, 0.6, 8]),
  seat('pond-north', 'pond', teak(11), [1.5, 1.9, -2.6], [-1.0, 0.6, 8]),

  seat('park-west', 'park', teak(6), [1.5, 1.8, -2.6], [-0.8, 1.2, 8]),
  seat('park-east', 'park', teak(7), [1.5, 1.8, -2.6], [-0.8, 1.2, 8]),
  seat('park-south', 'park', teak(8), [1.5, 1.8, -2.6], [-0.8, 1.2, 8]),
  seat('park-path', 'park', teak(9), [1.5, 1.8, -2.6], [-0.8, 1.2, 8]),

  // West rim, beside the footpath: the whole length of the red earth, goals at both ends. East edge, in the shade: the earth, the parked bus and
  // the red-roofed blocks behind it, with the sun going down over them
  seat('ground-west', 'ground', teak(12), [1.6, 2.3, -2.6], [-1.6, 0.2, 13]),
  seat('ground-east', 'ground', teak(13), [-1.6, 2.3, -2.6], [1.2, 0.2, 13]),

  // The black granite steps under the shade trees, across the road from the gazebo: the entrance, the dome and the road in one picture
  seat('steps-west', 'steps', stepSeat(BLACK_STEPS.seatDeg[0]), [1.5, 1.62, -2.4], [-0.5, 1.6, 12]),
  seat('steps-east', 'steps', stepSeat(BLACK_STEPS.seatDeg[1]), [-1.5, 1.62, -2.4], [0.5, 1.6, 12]),

  seat('canteen-shed', 'canteen', plank(0, Math.PI / 2), [1.5, 1.6, 2.5], [-2.4, 1.2, 0.6], 0.95, CANTEEN_SEATS[0][3]),
  seat('canteen-veranda', 'canteen', plank(1, 0, 0.1), [1.3, 1.7, -2.0], [-0.8, 1.1, 6], -0.95, CANTEEN_SEATS[1][3]),
  seat('canteen-hall', 'canteen', plank(2, -Math.PI / 2), [2.6, 1.6, 1.5], [-2.6, 1.2, 0.5], 0.95, CANTEEN_SEATS[2][3]),

  // Sheru Bhai's sofa under the dome: the open seat on his right. The picture from in front and to his side: the two of them, the table,
  // the lamp; standing up steps clear of the table
  ...(VIP_ON ? [seat(VIP_SEAT_ID, 'vip', [...loungeAt(...VIP_FREE_SEAT), LOUNGE_YAW, LOUNGE_FLOOR, VIP_SOFA.seat], [-0.85, 1.45, 2.1], [-0.45, 0.85, 0], 0.95, 0.6)] : []),
];

/** The same bench, at place `slot` (0 left, 1 middle, 2 right, as the sitter sees it): the hips, the picture and the step up move with it */
export function seatSlot(s: Seat, slot: number): Seat {
  const k = Math.min(s.slots - 1, Math.max(0, Math.round(slot)));
  const base = SEATS.find((b) => b.id === s.id) ?? s;
  if (base.slots === 1) return base;
  const [x, , z] = fromSeat(base, [(k - 1) * base.spacing, 0, 0]);
  return { ...base, x, z, slot: k };
}

/**
 * Where to sit on bench `s`, from (x, z), with the places in `taken` used by others: the middle of an empty bench; on a used one the free
 * place nearest, beside them. Null when the bench is full
 */
export function freeSlot(s: Seat, taken: ReadonlySet<number>, x: number, z: number): Seat | null {
  const base = SEATS.find((b) => b.id === s.id) ?? s;
  if (!taken.size) return seatSlot(base, base.slot);
  let best: Seat | null = null;
  let nearest = Infinity;
  for (let k = 0; k < base.slots; k++) {
    if (taken.has(k)) continue;
    const at = seatSlot(base, k);
    const d = Math.hypot(at.x - x, at.z - z);
    if (d < nearest) {
      nearest = d;
      best = at;
    }
  }
  return best;
}

/** Which place on bench `s` a body at (x, z) sits in: for a sitter whose screen did not say (an older client) */
export function slotAt(s: Seat, x: number, z: number): number {
  const base = SEATS.find((b) => b.id === s.id) ?? s;
  let best = base.slot;
  let nearest = Infinity;
  for (let k = 0; k < base.slots; k++) {
    const at = seatSlot(base, k);
    const d = Math.hypot(at.x - x, at.z - z);
    if (d < nearest) {
      nearest = d;
      best = k;
    }
  }
  return best;
}

/** The nearest bench within reach */
export function seatNear(x: number, z: number): Seat | null {
  let best: Seat | null = null;
  let nearest = SIT_REACH;
  for (const s of SEATS) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < nearest) {
      nearest = d;
      best = s;
    }
  }
  return best;
}

/** From the axes of the bench (right, up from the floor, forward) to the campus */
export function fromSeat(s: Seat, [right, up, forward]: FromSeat): [number, number, number] {
  const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  return [s.x - cos * right + sin * forward, s.floor + up, s.z + sin * right + cos * forward];
}

/** Where the feet go on standing up */
export const standSpot = (s: Seat): [number, number, number] => fromSeat(s, [0, 0, s.step]);

const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

/** An upright phone sees little to the sides: a wider lens, and a camera that stands closer behind the player */
const TALL = { fov: 62, side: 0.5 };
/** The player stays this far inside the picture, sideways (0 = middle, 1 = edge) */
const KEEP = 0.56;

/** The curated view of a bench: the place in the middle of the picture, the player to one side of it. From any place on the bench the camera
 *  is the bench's own (its middle's): only the player moves in the picture */
export function seatShot(s: Seat, aspect: number): CameraShot {
  const tall = !(aspect >= 1);
  const fov = tall ? TALL.fov : 46;
  const bench = SEATS.find((b) => b.id === s.id) ?? s;
  const [right, up, forward] = bench.camera;
  const position = new THREE.Vector3(...fromSeat(bench, [tall && forward < 0 ? right * TALL.side : right, up, forward]));
  const target = new THREE.Vector3(...fromSeat(bench, bench.look));
  // Turn towards the player as far as it takes to keep them in the picture
  const [vx, vz] = [target.x - position.x, target.z - position.z];
  const player = Math.atan2(s.x - position.x, s.z - position.z);
  const view = Math.atan2(vx, vz);
  const off = Math.atan2(Math.sin(view - player), Math.cos(view - player));
  const most = Math.atan(KEEP * Math.tan((fov * Math.PI) / 360) * (aspect > 0 ? aspect : 1));
  if (Math.abs(off) > most) {
    const turned = player + Math.sign(off) * most;
    const far = Math.hypot(vx, vz);
    target.set(position.x + Math.sin(turned) * far, target.y, position.z + Math.cos(turned) * far);
  }
  return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(position, target, _up)), fov, showsPlayer: true };
}
