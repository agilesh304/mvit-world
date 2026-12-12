import { ENTRANCE_ARCH_SPEC, PARKING_LOT } from './layout';
import { PATTANI_CAR } from './pattani';

/**
 * Campus security: three guards, each with a vision cone on the ground and a different job, so no two encounters feel the same.
 * - `gate`: the Main Gate, outside the white cabin. Asks for your ID on the way in (the first five seconds of every visit).
 * - `parking`: the West Parking entrance. Sweeps the lot; a spam-honked horn puts him on alert. Parked cars block his view.
 * - `ground`: walks a loop round the Sports Ground. During class hours he is the bunking patrol.
 * Plain data and geometry: `npm run verify` checks every post, cone and step of the patrol, and guardWatch.ts runs the rules on it.
 */
export type GuardId = 'gate' | 'parking' | 'ground';

export interface GuardSpec {
  id: GuardId;
  /** Where he stands (or where the patrol starts) */
  x: number;
  z: number;
  /** Facing when nothing is going on: 0 looks along +Z, PI/2 along +X */
  yaw: number;
  /** Vision cone: reach in units and half the opening angle in radians */
  range: number;
  half: number;
  /** The cone swings this far either side of `yaw`, once every `sweepSeconds` */
  sweep: number;
  sweepSeconds: number;
  /** Seconds a fully visible player at point-blank range takes to be caught (stealth guards); further away takes longer */
  catchSeconds: number;
  /** A closed loop he walks, at `pace` units a second, pausing `pause` seconds at each corner */
  patrol?: ReadonlyArray<readonly [number, number]>;
  pace?: number;
  pause?: number;
  look: GuardLook;
  /** the cone is drawn only on the road side of this z (the gate's cone stops at the arch, as the check does) */
  clipZ?: number;
}

export interface GuardLook {
  headwear: 'cap' | 'beret';
  /** grey at the temples */
  greying: boolean;
  /** a torch, lit after dark */
  torch: boolean;
  /** a tint over the light-blue uniform shirt, so the three are told apart from afar */
  shirt: string;
}

const ARCH_Z = ENTRANCE_ARCH_SPEC.position[2];

/** The gate: inside the cone, outside the arch, without the ID, you are asked for it. Across this line inwards you walked past him */
export const GATE_LINE = {
  /** the outer face of the portal: the check only runs on the road side of it */
  outside: ARCH_Z + 0.4,
  /** past this you are through the arch */
  inside: ARCH_Z - 0.4,
  /** half the opening */
  halfWidth: ENTRANCE_ARCH_SPEC.opening / 2,
};

export const GUARDS: readonly GuardSpec[] = [
  {
    id: 'gate',
    // beside the white cabin's front corner, on the brick apron, a step clear of the portal
    x: -3.9,
    z: 13.65,
    // faces across the mouth of the gate towards the arriving road, so everyone who walks in passes through his cone
    yaw: 1.25,
    range: 7.8,
    half: 0.85,
    sweep: 0.1,
    sweepSeconds: 7,
    catchSeconds: 0,
    look: { headwear: 'cap', greying: false, torch: false, shirt: '#a4c8e8' },
    clipZ: ARCH_Z + 0.65,
  },
  {
    id: 'parking',
    // just inside the entrance from the west road, looking across the lot towards Prof. Bora's car; the lower row of cars is cover
    x: -40.6,
    z: -29.0,
    yaw: 1.85,
    range: 14.5,
    half: 0.46,
    sweep: 0.42,
    sweepSeconds: 9,
    catchSeconds: 2.4,
    look: { headwear: 'beret', greying: false, torch: false, shirt: '#b5cfe6' },
  },
  {
    id: 'ground',
    x: 88.6,
    z: -141,
    yaw: Math.PI,
    range: 10.5,
    half: 0.52,
    sweep: 0.55,
    sweepSeconds: 5.5,
    catchSeconds: 2.0,
    // inside the earth, clear of the goal mouths (z -137.4 and -179) and the bus on the west rim
    patrol: [[88.6, -141], [88.6, -176.4], [116.2, -176.4], [116.2, -141]],
    pace: 1.25,
    pause: 2.2,
    look: { headwear: 'cap', greying: true, torch: true, shirt: '#9fc0de' },
  },
];

export const guardById = (id: GuardId): GuardSpec => GUARDS.find((g) => g.id === id)!;

/** On alert (the horn) a cone reaches further and opens wider; at a low meter guards look a little harder all the time */
export const ALERT_REACH = 1.35;
export const ALERT_OPEN = 1.25;
export const LOW_REACH = 1.2;
export const LOW_OPEN = 1.15;
/** Seconds an alert lasts after the horn */
export const ALERT_SECONDS = 16;

/** Class hours, IST: the ground guard is the bunking patrol between these */
export const CLASS_HOURS: readonly [number, number] = [9, 16.25];
export const inClassHours = (hour: number): boolean => hour >= CLASS_HOURS[0] && hour < CLASS_HOURS[1];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export interface GuardPose {
  x: number;
  z: number;
  /** where the body faces */
  yaw: number;
  /** where the cone points: the body plus the sweep */
  look: number;
  /** walking, 0..1 */
  walk: number;
}

/** Length of the patrol loop */
export function patrolLength(g: GuardSpec): number {
  const p = g.patrol;
  if (!p) return 0;
  let n = 0;
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    n += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return n;
}

/** Seconds for one round, pauses included */
export const patrolSeconds = (g: GuardSpec): number => (g.patrol ? patrolLength(g) / (g.pace ?? 1) + g.patrol.length * (g.pause ?? 0) : 0);

/** Where a guard is `t` seconds into his day, and where his cone looks. Plain function of time: the scene and verify agree */
export function guardPose(g: GuardSpec, t: number, out: GuardPose = { x: 0, z: 0, yaw: 0, look: 0, walk: 0 }): GuardPose {
  const sweep = Math.sin((t / g.sweepSeconds) * Math.PI * 2) * g.sweep;
  if (!g.patrol) {
    out.x = g.x;
    out.z = g.z;
    out.yaw = g.yaw;
    out.look = g.yaw + sweep;
    out.walk = 0;
    return out;
  }
  const p = g.patrol;
  const pace = g.pace ?? 1;
  const pause = g.pause ?? 0;
  let left = ((t % patrolSeconds(g)) + patrolSeconds(g)) % patrolSeconds(g);
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i], p[(i + 1) % p.length]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const heading = Math.atan2(b[0] - a[0], b[1] - a[1]);
    if (left < pause) {
      // At a corner: turns from the last leg to this one, and looks round a little wider while standing
      const [o] = [p[(i + p.length - 1) % p.length]];
      const before = Math.atan2(a[0] - o[0], a[1] - o[1]);
      const k = left / pause;
      const turn = before + wrap(heading - before) * Math.min(1, k * 1.6);
      out.x = a[0];
      out.z = a[1];
      out.yaw = turn;
      out.look = turn + Math.sin(k * Math.PI * 2) * g.sweep * 1.4;
      out.walk = 0;
      return out;
    }
    left -= pause;
    const legTime = len / pace;
    if (left < legTime) {
      const k = left / legTime;
      out.x = a[0] + (b[0] - a[0]) * k;
      out.z = a[1] + (b[1] - a[1]) * k;
      out.yaw = heading;
      out.look = heading + sweep;
      out.walk = 1;
      return out;
    }
    left -= legTime;
  }
  out.x = p[0][0];
  out.z = p[0][1];
  out.yaw = g.yaw;
  out.look = g.yaw;
  out.walk = 0;
  return out;
}

/** Is the point inside a cone from (x, z) looking along `look`? */
export function inCone(x: number, z: number, look: number, range: number, half: number, px: number, pz: number): boolean {
  const dx = px - x;
  const dz = pz - z;
  const d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d < 0.6) return true; // standing on his toes
  return Math.abs(wrap(Math.atan2(dx, dz) - look)) <= half;
}

/** Something a guard cannot see through: a parked car, as a rectangle turned by `rot` (length along its own z) */
export interface Blocker {
  x: number;
  z: number;
  rot: number;
  hw: number;
  hl: number;
}

/** Every parked car in West Parking, Prof. Bora's included */
export const PARKING_BLOCKERS: readonly Blocker[] = [
  ...PARKING_LOT.cars.map(([x, z, rot]): Blocker => ({ x, z, rot, hw: 0.75, hl: 1.68 })),
  { x: PATTANI_CAR.x, z: PATTANI_CAR.z, rot: PATTANI_CAR.rotY, hw: PATTANI_CAR.halfWidth + 0.03, hl: PATTANI_CAR.halfLength + 0.08 },
];

/** Does the segment from (ax, az) to (bx, bz) pass through the rectangle? Slab test in the rectangle's own frame */
export function segmentHits(ax: number, az: number, bx: number, bz: number, r: Blocker): boolean {
  const c = Math.cos(r.rot);
  const s = Math.sin(r.rot);
  // into the car's frame: its +z is (sin rot, cos rot)
  const local = (x: number, z: number): [number, number] => {
    const dx = x - r.x;
    const dz = z - r.z;
    return [dx * c - dz * s, dx * s + dz * c];
  };
  const [x0, z0] = local(ax, az);
  const [x1, z1] = local(bx, bz);
  let t0 = 0;
  let t1 = 1;
  for (const [p, d, h] of [[x0, x1 - x0, r.hw], [z0, z1 - z0, r.hl]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > h) return false;
      continue;
    }
    let ta = (-h - p) / d;
    let tb = (h - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

/** Blocked from the guard's eyes, by any car of his lot. The player stands behind a car: "ducking" */
export function hiddenFrom(g: GuardSpec, gx: number, gz: number, px: number, pz: number): boolean {
  if (g.id !== 'parking') return false;
  return PARKING_BLOCKERS.some((b) => segmentHits(gx, gz, px, pz, b));
}
