import type { PlaceId } from '../highway/route';
import { DRIVE_SPECS, newDrive, type Drive, type DriveEvent, type MountId } from '../ride/drive';
import type { TrafficKind } from '../ride/rideRules';

/**
 * Everything on the campus anyone can get on: the West Parking cycles (world/bikeMesh.ts builds one) and the scooter and the auto left by the Main Gate
 * (world/mountMesh.ts), all drawn by world/BikeLayer.tsx and ridden on the Campus Ride's own rules (ride/drive.ts, stepped by ride/mount.ts): where each
 * stands, how one sits on it, and the player's ride. No three.js. Units are the campus's (1 unit = 1.2 m); each machine's own frame faces +Z with the
 * middle of its wheelbase on the ground at the origin, its left at +X (as a body's). verify checks the stands, the geometry, the ride and the rider's pose.
 */

/** The cycle stand at the West Parking entrance, beside the first row of motorbikes: three bikes side by side, noses to the south */
export const BIKE_STAND = { x: -41.0, z: -23.7, yaw: Math.PI, count: 3, pitch: 0.72 } as const;
/** The scooter and the auto anyone can take, parked left of the Main Gate as you arrive, their noses to the road */
export const MOUNT_STAND: Record<'scooter' | 'auto', { x: number; z: number; yaw: number }> = {
  scooter: { x: -4.7, z: 16.1, yaw: 0.3 },
  auto: { x: -6.6, z: 16.6, yaw: 0.18 },
};
/** The two motorbikes: one beside them, one inside the Arch Gate with its nose to the road out (core/highway) */
export const MOTO_STANDS: ReadonlyArray<{ x: number; z: number; yaw: number }> = [
  { x: -8.5, z: 17.0, yaw: 0.1 },
  { x: -36.6, z: 174.6, yaw: -0.15 },
];
const FIRST_MOTO = 5;
/** Everything that can be got on, by number: the stand's cycles, then the scooter, the auto, and the motorbikes */
export const MOUNTS = FIRST_MOTO + MOTO_STANDS.length;
export const kindOf = (bike: number): MountId => (bike === 3 ? 'scooter' : bike === 4 ? 'auto' : bike >= FIRST_MOTO ? 'moto' : 'cycle');
/** Close enough to a bike (on the stand, or the one the player left) to get on it; the scooter and the auto are bigger */
export const BIKE_REACH = 1.6;
export const reachOf = (kind: MountId): number => (kind === 'cycle' ? BIKE_REACH : kind === 'scooter' ? 1.85 : kind === 'moto' ? 2 : 2.3);
/** A cycle left further than this from its rider (or after a trip by the map) is back on the stand */
export const BIKE_RETURN = 40;

export const BIKE = {
  /** wheel radius (a 28-inch wheel, 0.35 m) and the axles along the frame */
  wheel: 0.29,
  rear: -0.46,
  front: 0.48,
  /** the bottom bracket (the crank's axle) and the crank's length */
  bb: [0, 0.27, -0.05] as const,
  crank: 0.13,
  /** the saddle's top */
  saddle: [0, 0.69, -0.21] as const,
  /** the steering axis: the head tube's bottom and top */
  head: { bottom: [0, 0.52, 0.4] as const, top: [0, 0.76, 0.33] as const },
  /** the grips, either side (the left at +X) */
  grips: [0.23, 0.9, 0.31] as const,
  /** the pedals' half spread from the frame's middle */
  pedalX: 0.12,
  /** how far the bars turn for a turn of the bike (someone else's, drawn from the way they go), and the most they turn */
  steer: 0.16,
  maxSteer: 0.45,
  /** pedal turns per wheel turn (a city bike's gearing): the crank's speed follows the wheel's */
  gearing: 1 / 2.4,
  /** the lean of a cycle on its side stand */
  parkedLean: 0.11,
} as const;

/**
 * How one sits on each: the hips this much higher than standing (on the saddle) and this far behind the machine's origin (the hero's feet are at the origin of
 * its own frame, so the machine stands this far ahead of the body), the upper body's lean to the bars, the grips in the machine's frame (the left at +X), and
 * where the feet rest (none: on the pedals); with an `x` the legs go astride, a foot that far to each side (characters/twoBone.ts)
 */
export interface Seat {
  /** the seat's own top, for the old body, which sits on it as on a bench */
  top: number;
  lift: number;
  back: number;
  lean: number;
  grips: readonly [number, number, number];
  feet: { y: number; z: number; x?: number } | null;
}
export const SEATS: Record<MountId, Seat> = {
  cycle: { top: BIKE.saddle[1], lift: 0.105, back: 0.2, lean: 0.42, grips: BIKE.grips, feet: null },
  scooter: { top: 0.83, lift: 0.215, back: 0.18, lean: 0.34, grips: [0.27, 1.0, 0.31], feet: { y: 0.3, z: 0.12 } },
  // behind the bars under the hood, knees up
  auto: { top: 0.72, lift: 0.06, back: -0.1, lean: 0.2, grips: [0.24, 0.98, 0.44], feet: { y: 0.42, z: 0.42 } },
  // low in the saddle behind the tank, bent to flat bars, the knees either side of the tank and the soles on the pegs under them
  moto: { top: 0.8, lift: 0.2, back: 0.24, lean: 0.5, grips: [0.31, 1.03, 0.3], feet: { y: 0.33, z: 0.05, x: 0.2 } },
};
/** The cycle's, which every saddle here began as */
export const RIDER = SEATS.cycle;

/** Where bike `i` stands when nobody has it, and which way it faces */
export function standBike(i: number): { x: number; z: number; yaw: number } {
  const kind = kindOf(i);
  if (kind === 'moto') return MOTO_STANDS[i - FIRST_MOTO];
  if (kind !== 'cycle') return MOUNT_STAND[kind];
  const { x, z, yaw, count, pitch } = BIKE_STAND;
  const along = (i - (count - 1) / 2) * pitch;
  // side by side across the way they face
  return { x: x + Math.cos(yaw) * along, z: z - Math.sin(yaw) * along, yaw };
}

/** The frame colours, one per stand bike (a rider's bike keeps the colour of the one taken) */
export const BIKE_PAINT = ['#b3262c', '#1f7a80', '#2f5fb8', '#22262b'] as const;
/** Another player's bike: a paint of their own, from their id */
export function paintOf(id: string): number {
  // FNV-1a and a final mix: a plain *31 hash gives every id of one repeated letter the same low bits
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) % BIKE_PAINT.length;
}

/** The ride's moving parts, for one bike: the wheels' turn, the crank's and the bars' */
export interface RideState {
  wheel: number;
  crank: number;
  steer: number;
  /** pedalling in the last step (the crank turns only while pushed; coasting, it stops) */
  pedal: boolean;
}
export const newRide = (): RideState => ({ wheel: 0, crank: 0, steer: 0, pedal: false });

/** The player's own, from the riding rules: the wheels by the ground they cover, the crank while the throttle is open, the bars as they stand */
export function turnParts(r: RideState, me: Drive, kind: MountId, dt: number): RideState {
  if (!(dt > 0)) return r;
  const pace = Math.min(1, Math.abs(me.speed) / DRIVE_SPECS[kind].cruise);
  const steer = -me.steer * BIKE.maxSteer * (1 - 0.62 * pace);
  stepRide(r, dt, me.speed, 0, me.gas > 0.12 && me.fall <= 0);
  r.steer = steer;
  return r;
}

/**
 * One step of the ride's look: the wheels turn by the ground covered (`speed` units a second, forward), the crank with them while the rider
 * pedals, the bars into the turn (`turnRate`, radians a second of the bike's heading), eased
 */
export function stepRide(r: RideState, dt: number, speed: number, turnRate: number, pedalling: boolean): RideState {
  if (!(dt > 0)) return r;
  const v = Number.isFinite(speed) ? speed : 0;
  r.wheel = (r.wheel + (v * dt) / BIKE.wheel) % (Math.PI * 2);
  r.pedal = pedalling && v > 0.2;
  if (r.pedal) r.crank = (r.crank + ((v * dt) / BIKE.wheel) * BIKE.gearing) % (Math.PI * 2);
  const turn = Number.isFinite(turnRate) ? turnRate : 0;
  const goal = Math.max(-BIKE.maxSteer, Math.min(BIKE.maxSteer, turn * BIKE.steer * (v > 0.5 ? 1 : 0.4)));
  r.steer += (goal - r.steer) * (1 - Math.exp(-8 * dt));
  return r;
}

/**
 * A pedal in the bike's frame (y up, z forward), `side` +1 the left (+X) one, -1 the right, half a turn on. A forward turn of the crank
 * carries the upper pedal forward, as the wheels turn: a rotation about +X by `crank`
 */
export function pedalAt(crank: number, side: 1 | -1): { x: number; y: number; z: number } {
  const a = crank + (side > 0 ? 0 : Math.PI);
  return { x: side * BIKE.pedalX, y: BIKE.bb[1] - Math.cos(a) * BIKE.crank, z: BIKE.bb[2] - Math.sin(a) * BIKE.crank };
}

/** Riding is not allowed indoors, in a match, on a seat, in Selfie Mode or across a trip by the map: the cycle is left standing there */
export type RideStop = 'indoors' | 'league' | 'seat' | 'selfie' | 'travel' | 'off';

/** What just happened on it, for whoever draws and sounds it (ride/MountScene.tsx) */
export type MountNews =
  | DriveEvent
  | { kind: 'boost' }
  | { kind: 'horn' }
  | { kind: 'back' }
  /** out on the highway (core/highway): somebody passed close, run into, honking at you; a place reached; the finish */
  | { kind: 'near'; points: number; side: 1 | -1; oncoming: boolean; mult: number; tier: 0 | 1 | 2 }
  | { kind: 'bump'; vehicle: TrafficKind }
  | { kind: 'toot'; vehicle: TrafficKind; side: number }
  | { kind: 'place'; id: PlaceId }
  | { kind: 'finish' };

/**
 * The player's own machine, shared by App (getting on and off), Player (the ride), AvatarKit (the rider's pose) and BikeLayer (the machine):
 * `on` while riding; `bike` which one was taken (its paint, its kind), -1 none (all of them on their stands); `pose` where it is (under the rider,
 * or where it was left: ride/mount.ts keeps it while riding); `me` the machine as the riding rules know it
 */
export const bikeLive = {
  on: false,
  /** the rider is on the way up: it stands still */
  gliding: false,
  bike: -1,
  pose: { x: 0, y: 0, z: 0, yaw: 0, kind: 'cycle' as MountId },
  me: newDrive(0, 0, 0) as Drive,
  ride: newRide(),
  /** the boost's fill 0..1 (it comes back by itself here), and whether it runs */
  boost: 1,
  boosting: false,
  news: [] as MountNews[],
  /** how it is drawn, from its springs: over the ground, nose up or down, over to a side (ride/MountScene.tsx; without it, as it stands) */
  body: { y: 0, pitch: 0, roll: 0 },
  /** the eyes are the rider's: the machine and the body are not in the picture, the bars are */
  inside: false,
  /** 0..1 of the rider on the bike, eased (AvatarKit) */
  amount: 0,
};
export const ownKind = (): MountId => kindOf(bikeLive.bike);

/** The nearest bike the player can get on from (x, z): their own parked one, or one of the stand's still there. Null if none in reach */
export function bikeNear(x: number, z: number): { x: number; z: number; yaw: number; bike: number } | null {
  let best: { x: number; z: number; yaw: number; bike: number } | null = null;
  // the nearest by its own reach: an auto is bigger than a cycle
  let bestD = 1;
  const own = bikeLive.pose;
  if (bikeLive.bike >= 0 && !bikeLive.on) {
    const d = Math.hypot(own.x - x, own.z - z) / reachOf(ownKind());
    if (d < bestD) {
      bestD = d;
      best = { x: own.x, z: own.z, yaw: own.yaw, bike: bikeLive.bike };
    }
  }
  for (let i = 0; i < MOUNTS; i++) {
    if (i === bikeLive.bike) continue; // taken: out with the player, or left somewhere
    const s = standBike(i);
    const d = Math.hypot(s.x - x, s.z - z) / reachOf(kindOf(i));
    if (d < bestD) {
      bestD = d;
      best = { ...s, bike: i };
    }
  }
  return best;
}
