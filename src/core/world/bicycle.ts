/**
 * The West Parking cycles (world/bikeMesh.ts builds one, world/BikeLayer.tsx draws them all, the controller rides one): where the stand is,
 * the bike's measurements, how it steers and rolls, and the player's ride. No three.js. Units are the campus's (1 unit = 1.2 m); a bike's
 * own frame faces +Z with the middle of its wheelbase on the ground at the origin, its left at +X (as a body's). verify checks the stand,
 * the geometry, the ride and the rider's pose.
 */

/** The cycle stand at the West Parking entrance, beside the first row of motorbikes: three bikes side by side, noses to the south */
export const BIKE_STAND = { x: -41.0, z: -23.7, yaw: Math.PI, count: 3, pitch: 0.72 } as const;
/** Close enough to a bike (on the stand, or the one the player left) to get on it */
export const BIKE_REACH = 1.6;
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
  /** cruising, and with the run held, units a second (about 23 and 31 km/h) */
  speed: 5.4,
  sprint: 7.2,
  /** pedalling up to speed, coasting and braking, units a second a second */
  pedal: 5.5,
  coast: 1.1,
  brake: 9,
  /** the tightest turn (radius, units) and the slowest turn (radians a second, so a bike at walking pace can still be turned) */
  radius: 2.2,
  minTurn: 1.5,
  maxTurn: 3.1,
  /** the stick pointed further round than this from the way the bike faces is a brake, then a turn about */
  brakeAngle: 2.1,
  /** how far the bars turn for a turn of the bike, and the most they turn */
  steer: 0.16,
  maxSteer: 0.45,
  /** pedal turns per wheel turn (a city bike's gearing): the crank's speed follows the wheel's */
  gearing: 1 / 2.4,
  /** the lean of a cycle on its side stand */
  parkedLean: 0.11,
} as const;

/**
 * The rider: the hips this much higher than standing (on the saddle) and this far behind the bike's origin (the hero's feet are at the
 * origin of its own frame, so the bike stands this far ahead of the body), and the upper body's lean to the bars
 */
export const RIDER = { lift: 0.105, back: 0.2, lean: 0.42 } as const;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where stand bike `i` stands, and which way it faces */
export function standBike(i: number): { x: number; z: number; yaw: number } {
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

/** How the stick moves a bike this frame: the heading turned towards it, the speed up, held, coasting or braking */
export interface BikeDrive {
  heading: number;
  speed: number;
  /** radians a second the heading turned */
  turn: number;
  pedalling: boolean;
}

/**
 * One step of a ride. `want` is the way the stick points (world yaw, forward = (sin, cos)), `push` 0..1 how far, `sprint` the run held.
 * The heading turns towards the stick no faster than a bike can at its speed (never on the spot), the speed eases up to the cruise or the
 * sprint while pushed, coasts down when let go, and brakes when the stick points back past `BIKE.brakeAngle` (then turns about, slowly)
 */
export function driveBike(d: BikeDrive, dt: number, want: number, push: number, sprint: boolean): BikeDrive {
  if (!(dt > 0)) return d;
  const pushed = Number.isFinite(push) && push > 0.15 && Number.isFinite(want);
  const diff = pushed ? wrap(want - d.heading) : 0;
  const back = pushed && Math.abs(diff) > BIKE.brakeAngle;
  const top = (sprint ? BIKE.sprint : BIKE.speed) * Math.min(1, Math.max(0, (push - 0.15) / 0.6 + 0.4));
  // pushed off to one side, a rider slows into the turn
  const goal = pushed && !back ? top * (0.6 + 0.4 * Math.max(0, Math.cos(diff))) : 0;
  const rateOf = back ? BIKE.brake : goal > d.speed ? BIKE.pedal : pushed ? BIKE.brake * 0.5 : BIKE.coast;
  const was = d.speed;
  d.speed = goal > d.speed ? Math.min(goal, d.speed + rateOf * dt) : Math.max(goal, d.speed - rateOf * dt);
  d.pedalling = pushed && !back && goal >= d.speed - 0.05;
  // a bike turns by rolling: the tightest circle at the speed it moves on this step, eased in as the bars come round
  const rate = Math.min(BIKE.maxTurn, Math.max(BIKE.minTurn, d.speed / BIKE.radius));
  const step = back && was > 0.6 ? 0 : Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
  d.heading = wrap(d.heading + step);
  d.turn = step / dt;
  return d;
}

/** Riding is not allowed indoors, in a match, on a seat, in Selfie Mode or across a trip by the map: the cycle is left standing there */
export type RideStop = 'indoors' | 'league' | 'seat' | 'selfie' | 'travel' | 'off';

/**
 * The player's own cycle, shared by App (getting on and off), Player (the ride), AvatarKit (the rider's pose) and BikeLayer (the bike):
 * `on` while riding; `bike` the stand bike taken (its paint), -1 none (all three on the stand); `pose` where that bike is (under the rider,
 * or where it was left: Player keeps it while riding), `roll` its lean into a turn
 */
export const bikeLive = {
  on: false,
  bike: -1,
  pose: { x: 0, y: 0, z: 0, yaw: 0 },
  roll: 0,
  drive: { heading: 0, speed: 0, turn: 0, pedalling: false } as BikeDrive,
  ride: newRide(),
  /** 0..1 of the rider on the bike, eased (AvatarKit) */
  amount: 0,
};

/** Into a turn a cycle leans (radians, to its left for a left turn): the turn's pull at this speed, capped */
export const bikeRoll = (turn: number, speed: number): number => Math.max(-0.16, Math.min(0.16, turn * speed * 0.03));

/** The nearest bike the player can get on from (x, z): their own parked one, or one of the stand's still there. Null if none in reach */
export function bikeNear(x: number, z: number): { x: number; z: number; yaw: number; bike: number } | null {
  let best: { x: number; z: number; yaw: number; bike: number } | null = null;
  let bestD = BIKE_REACH;
  const own = bikeLive.pose;
  if (bikeLive.bike >= 0 && !bikeLive.on) {
    const d = Math.hypot(own.x - x, own.z - z);
    if (d < bestD) {
      bestD = d;
      best = { x: own.x, z: own.z, yaw: own.yaw, bike: bikeLive.bike };
    }
  }
  for (let i = 0; i < BIKE_STAND.count; i++) {
    if (i === bikeLive.bike) continue; // taken: out with the player, or left somewhere
    const s = standBike(i);
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) {
      bestD = d;
      best = { ...s, bike: i };
    }
  }
  return best;
}
