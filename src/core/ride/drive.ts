import type { RideGround, Wall } from './rideGround';

/**
 * A scooter or an auto as a thing with weight, driven by nobody but the player: throttle and brake, handlebars, tyres that hold only so much, a
 * scooter that turns because it leans and an auto that rolls the other way, axles that a speed breaker taken at speed throws clear of the road, and
 * bodywork that glances off a wall and swings round. Ask for more than the tyres have and they let go: a squeal and a shake first, then over it goes, a
 * slide, a moment on the ground, and up again. Nothing here knows the road. Pure numbers, stepped at `STEP` or finer, so it rides the same at 20 and
 * at 120 pictures a second (the page and `npm run verify` step the very same thing). Units are the campus's (1.2 m), + is to the left for every angle
 */
export type RideVehicleId = 'scooter' | 'auto';
/** Everything on the campus with a saddle or a driver's seat: the cycles of the West Parking ride on the same rules, and so do the motorbikes (which are made for
 *  the highway, core/highway, and take no part in the 8:25 Rush) */
export type MountId = 'cycle' | RideVehicleId | 'moto';
export interface DriveSpec {
  /** units per second: flat out, and with the boost */
  cruise: number;
  boost: number;
  accel: number;
  brake: number;
  /** what it loses with the throttle shut, and how fast it backs up */
  coast: number;
  reverse: number;
  /** the most the tyres give sideways, units per second squared */
  grip: number;
  /** the tightest circle at full lock, as 1 / radius */
  lock: number;
  /** how quickly it answers the bars, and leans or rolls (a spring: how stiff, how damped) */
  answer: number;
  spring: number;
  damp: number;
  /** axle to axle, and the body */
  base: number;
  width: number;
  length: number;
  /** its weight against everyone else's: how much of a knock it takes itself (rideRules.ts TRAFFIC has the others') */
  mass: number;
  leans: boolean;
  /** up to this pace full bars never ask for more than the tyres have; flat out with the boost they ask for this much more */
  safe: number;
  wild: number;
  /** how much of a hump's slope it is thrown up by, and the most, units per second */
  hop: number;
  leap: number;
  /** into something solid harder than this, whoever sits on it does not stay on it */
  thrown: number;
}
export const DRIVE_SPECS: Record<MountId, DriveSpec> = {
  cycle: { cruise: 6.2, boost: 8.8, accel: 4.6, brake: 9.5, coast: 0.7, reverse: 1.4, grip: 10.5, lock: 0.52, answer: 10, spring: 80, damp: 13, base: 0.94, width: 0.5, length: 1.7, mass: 0.6, leans: true, safe: 6.3, wild: 0.36, hop: 1.5, leap: 4.6, thrown: 7.4 },
  scooter: { cruise: 12, boost: 17, accel: 9.4, brake: 15.5, coast: 1.7, reverse: 2.4, grip: 14, lock: 0.52, answer: 11, spring: 92, damp: 14.5, base: 1.15, width: 0.62, length: 1.8, mass: 1, leans: true, safe: 8.6, wild: 0.48, hop: 0.92, leap: 5, thrown: 10.2 },
  // three wheels and a hood: slower to get going, slower to stop, and it leans out of a bend until a wheel comes up
  auto: { cruise: 11.2, boost: 15.6, accel: 7.2, brake: 12.5, coast: 1.5, reverse: 2.6, grip: 11, lock: 0.46, answer: 7.5, spring: 46, damp: 7.6, base: 1.6, width: 1.16, length: 2.5, mass: 2.6, leans: false, safe: 7.8, wild: 0.46, hop: 0.76, leap: 4.2, thrown: Infinity },
  // a hundred on an open road (a unit a second is 4.66 km/h, true to size), a hundred and thirty flat out: heavy, long, planted, and it takes its time to lie down
  moto: { cruise: 21.5, boost: 28, accel: 12, brake: 18.5, coast: 1.35, reverse: 1.8, grip: 16.5, lock: 0.42, answer: 11.5, spring: 88, damp: 14.8, base: 1.32, width: 0.66, length: 2.05, mass: 1.45, leans: true, safe: 15, wild: 0.34, hop: 0.8, leap: 4.6, thrown: 11 },
};

export const DRIVE = {
  /** the longest step, seconds */
  step: 1 / 120,
  /** how fast the bars go over and come back, full locks a second; the faster it goes the calmer they are (a key is all or nothing) */
  steer: { over: 5.6, back: 8.5, calm: 0.9 },
  /** off the paving: how much of the grip and of the pace is left */
  grass: { grip: 0.62, pace: 0.56 },
  /** full bars ask for this much of what the tyres have, up to the pace that is safe; past it more and more (`wild`) */
  bold: 0.94,
  /** asked for more than they have, the tyres let go: how fast per hundredth over, how fast they take hold again, what the brake, the grass, an edge and a
   *  crooked landing add. At 1 it goes over */
  risk: { rate: 11, back: 1.5, brake: 0.12, grass: 1.3, edge: 0.4, crooked: 0.3 },
  /** over: until when it slides, lies there, and stands again; the drag along the road; and for so long after it nothing can go wrong */
  fall: { lie: 1.35, up: 2.35, drag: 12, sure: 1.4 },
  /** what a scooter's lean is worth: the tangent of it times this is the bend it holds */
  leanG: 20,
  gravity: 16,
  /** the most a kerb throws the axle up, units per second */
  kerb: 2,
  /** off a wall: how much comes back, and what the rub along it costs */
  bounce: 0.22,
  rub: 0.3,
} as const;

/** What the hands ask for */
export interface DriveInput {
  /** -1 left .. 1 right */
  steer: number;
  gas: number;
  brake: number;
  boost: boolean;
}

export interface Drive {
  x: number;
  z: number;
  yaw: number;
  /** over the ground, world axes */
  vx: number;
  vz: number;
  /** from the bars, and what a knock added */
  yawRate: number;
  spin: number;
  /** as the bars stand, -1 left .. 1 right; the throttle as it has come up */
  steer: number;
  gas: number;
  /** a scooter's lean, an auto's roll, radians, + to the left */
  lean: number;
  leanV: number;
  /** the axles over the ground's zero, front and rear, and how fast they rise */
  yf: number;
  yr: number;
  vf: number;
  vr: number;
  /** seconds both wheels have been off the ground */
  air: number;
  /** the brake held at a standstill, before it backs up */
  held: number;
  /** seconds until the next jolt is news */
  quiet: number;
  /** what the picture and the sound read: forward and sideways pace, the slide 0..1, how hard it speeds up, grass under it */
  speed: number;
  slip: number;
  skid: number;
  push: number;
  grass: boolean;
  /** what the bars ask of the tyres, 1 = all they have; how near they are to letting go, 1 = gone */
  load: number;
  risk: number;
  /** seconds since it went over (0: it is up), onto which side (+1 left), and the seconds left in which it cannot again */
  fall: number;
  side: 1 | -1;
  sure: number;
}

/** What sent it over: a bend, an edge in a bend, something solid, someone heavier */
export type FallWhy = 'bend' | 'edge' | 'wall' | 'knock';
export type DriveEvent =
  /** against something solid, this hard (units per second into it), on which side (+1 left) */
  | { kind: 'wall'; hard: number; side: 1 | -1 }
  /** a kerb or a hump under the wheels */
  | { kind: 'jolt'; hard: number }
  /** down again after so long in the air */
  | { kind: 'land'; seconds: number; hard: number }
  /** over it goes, that fast; and up again, ready */
  | { kind: 'fall'; why: FallWhy; side: 1 | -1; pace: number }
  | { kind: 'up' };

export const newDrive = (x: number, z: number, yaw: number): Drive => ({
  x, z, yaw, vx: 0, vz: 0, yawRate: 0, spin: 0, steer: 0, gas: 0, lean: 0, leanV: 0, yf: 0, yr: 0, vf: 0, vr: 0, air: 0, held: 0, quiet: 0, speed: 0, slip: 0, skid: 0, push: 0, grass: false,
  load: 0, risk: 0, fall: 0, side: 1, sure: 0,
});

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const num = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? clamp(v, lo, hi) : 0);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const _walls: Wall[] = [];
const NO_HANDS: DriveInput = { steer: 0, gas: 0, brake: 0, boost: false };

/** A push at `arm` units ahead of the middle, along (nx, nz): what a wall and another vehicle both do */
export function knock(d: Drive, spec: DriveSpec, nx: number, nz: number, into: number, arm: number, share = 1): void {
  const turn = arm * (Math.cos(d.yaw) * nx - Math.sin(d.yaw) * nz);
  const inertia = (spec.length * spec.length) / 5;
  const j = (into * share) / (1 + (turn * turn) / inertia);
  d.vx += nx * j;
  d.vz += nz * j;
  d.spin = clamp(d.spin + ((turn * j) / inertia) * 0.62, -3.4, 3.4);
}

/** The bend full bars ask for at that pace, as 1 / radius: the lock's when slow, then what the tyres have, and past the safe pace more than that */
export const bendOf = (spec: DriveSpec, pace: number, hold = 1): number => Math.min(spec.lock, (spec.grip * hold * askOf(spec, pace)) / Math.max(0.01, pace * pace));
/** What full bars ask of the tyres at that pace, 1 = all they have */
export const askOf = (spec: DriveSpec, pace: number): number => DRIVE.bold + spec.wild * Math.max(0, Math.min(1.1, (pace - spec.safe) / (spec.boost - spec.safe)));

/** Over it goes. Nothing the hands do counts until it stands again */
export function topple(d: Drive, why: FallWhy, side: 1 | -1, events: DriveEvent[]): void {
  if (d.fall > 0 || d.sure > 0) return;
  d.fall = 1e-4;
  d.side = side;
  d.risk = 0;
  d.spin = clamp(d.spin + d.yawRate * 0.8 + side * 0.5, -3, 3);
  events.push({ kind: 'fall', why, side, pace: Math.hypot(d.vx, d.vz) });
}
/** How far over it lies, 0 up .. 1 on its side */
export const overAt = (fall: number): number => (fall <= 0 ? 0 : smooth(0, 0.34, fall) * (1 - smooth(DRIVE.fall.lie, DRIVE.fall.up - 0.25, fall)));

function one(d: Drive, spec: DriveSpec, i: DriveInput, ground: RideGround, h: number, events: DriveEvent[]): void {
  const fallen = d.fall > 0;
  if (fallen) i = NO_HANDS;
  const [s0, c0] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  let u = d.vx * s0 + d.vz * c0;
  let w = d.vx * c0 - d.vz * s0;
  const half = spec.base / 2;
  const [hf, hr] = [ground.height(d.x + s0 * half, d.z + c0 * half), ground.height(d.x - s0 * half, d.z - c0 * half)];
  const down = d.yf <= hf + 0.035 || d.yr <= hr + 0.035;
  d.grass = !ground.paved(d.x, d.z);
  const hold = d.grass ? DRIVE.grass.grip : 1;

  // ---- the bars: over at one pace, back at a quicker one
  const over = Math.abs(i.steer) > Math.abs(d.steer) && i.steer * d.steer >= 0;
  const rate = (over ? DRIVE.steer.over / (1 + (DRIVE.steer.calm * Math.abs(u)) / spec.cruise) : DRIVE.steer.back) * h;
  d.steer += clamp(i.steer - d.steer, -rate, rate);
  d.gas += (i.gas - d.gas) * (1 - Math.exp(-(i.gas > d.gas ? 9 : 14) * h));

  // ---- along: the engine up to its top, the brake, and backing up once it has stood
  const was = u;
  if (fallen) {
    // on its side it only slides, any way it was going, till the road has stopped it
    // (at a highway's pace the leathers hold on harder: it has come to rest by the time it stands up)
    const pace = Math.hypot(u, w);
    const slide = Math.max(0, 1 - ((DRIVE.fall.drag + Math.max(0, pace - 18)) * h) / Math.max(1e-3, pace));
    u *= slide;
    w *= slide;
  } else if (down) {
    const top = (i.boost ? spec.boost : spec.cruise) * (d.grass ? DRIVE.grass.pace : 1);
    let a = 0;
    if (i.brake > 0.03) {
      if (u > 0.2) a = -spec.brake * i.brake * (0.55 + 0.45 * hold);
      else {
        d.held += h;
        a = d.held > 0.14 ? -spec.accel * 0.6 * i.brake * Math.max(0, 1 + u / spec.reverse) : -u / h / 4;
      }
    } else {
      d.held = 0;
      const pull = spec.accel * (i.boost ? 1.45 : 1);
      if (d.gas > 0.01) a = u < 0 ? spec.brake * 0.7 * d.gas : pull * d.gas * Math.max(0, 1 - Math.pow(u / top, 3));
      a -= Math.sign(u) * (1 - d.gas) * (spec.coast + 0.09 * Math.abs(u));
    }
    if (u > top) a -= (u - top) * (d.grass ? 3.2 : 1.6);
    const next = u + a * h;
    // rolling out never rolls back
    u = i.gas < 0.02 && i.brake < 0.03 && next * u < 0 ? 0 : next;
  }

  // ---- round: a scooter follows its lean, an auto its front wheel
  const pace = Math.abs(u);
  const bend = -d.steer * bendOf(spec, pace, hold);
  const { risk } = DRIVE;
  d.sure = Math.max(0, d.sure - h);
  d.load = Math.abs(d.steer) * (pace * pace * spec.lock < spec.grip * hold * DRIVE.bold ? (pace * pace * spec.lock) / (spec.grip * hold) : askOf(spec, pace));
  if (down && !fallen) {
    const asked = d.load * (pace > spec.safe ? 1 + risk.brake * i.brake : 1);
    d.risk = asked > 1 && d.sure <= 0 ? d.risk + (asked - 1) * risk.rate * (d.grass ? risk.grass : 1) * h : Math.max(0, d.risk - risk.back * h);
  }
  // past half of the way there it shakes in the hands
  const shiver = d.risk > 0.4 ? Math.sin((d.x + d.z) * 9) * (d.risk - 0.4) * 0.11 : 0;
  if (fallen) {
    d.leanV = 0;
    d.lean += (d.side * overAt(d.fall) * (spec.leans ? 1.36 : 1.3) - d.lean) * (1 - Math.exp(-(d.fall < DRIVE.fall.lie ? 15 : 9) * h));
  } else if (spec.leans) {
    const to = clamp(Math.atan((bend * u * u) / DRIVE.leanG), -0.76, 0.76) + shiver;
    d.leanV += ((to - d.lean) * spec.spring - d.leanV * spec.damp) * h;
  } else {
    // out of the bend; past nine tenths of what it holds the inner wheel comes up
    const g = clamp((bend * u * u) / spec.grip, -1.2, 1.2);
    const to = -g * 0.095 - Math.sign(g) * (Math.max(0, Math.abs(g) - 0.86) * 0.62 + Math.min(1, d.risk) * 0.3) + shiver;
    d.leanV += ((to - d.lean) * spec.spring - d.leanV * spec.damp) * h;
  }
  if (!fallen) d.lean = clamp(d.lean + d.leanV * h, -0.85, 0.85);
  if (d.risk >= 1) topple(d, 'bend', d.lean < 0 ? -1 : 1, events);
  if (fallen) {
    d.yawRate *= Math.exp(-9 * h);
    d.fall += h;
    if (d.fall >= DRIVE.fall.up) {
      Object.assign(d, { fall: 0, risk: 0, lean: 0, leanV: 0, vx: 0, vz: 0, spin: 0, yawRate: 0, steer: 0, gas: 0, speed: 0, slip: 0, held: 0, sure: DRIVE.fall.sure });
      events.push({ kind: 'up' });
      return;
    }
  } else if (down) {
    const byLean = spec.leans ? smooth(2.6, 7, pace) : 0;
    const want = bend * u * (1 - byLean) + (byLean > 0 ? ((DRIVE.leanG * Math.tan(d.lean)) / Math.max(2.6, u)) * byLean : 0);
    // hard on the brake in a bend the tail comes round
    const tail = 1 + 0.32 * i.brake * smooth(5, 10, pace);
    d.yawRate += (want * tail - d.yawRate) * (1 - Math.exp(-spec.answer * h));
  }
  d.spin *= Math.exp(-(fallen ? 2.6 : 5.2) * h);
  d.yaw += (d.yawRate + d.spin) * h;

  // ---- the tyres: what goes sideways is held, up to their grip; a braking tyre has less to give
  const [s1, c1] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  const [vx, vz] = [u * s0 + w * c0, u * c0 - w * s0];
  u = vx * s1 + vz * c1;
  w = vx * c1 - vz * s1;
  if (down && !fallen) {
    const left = spec.grip * hold * Math.sqrt(1 - Math.pow(0.78 * (pace > 2 ? i.brake : 0), 2));
    w += clamp(-w * 16 * h, -left * h, left * h);
  }
  d.vx = u * s1 + w * c1;
  d.vz = u * c1 - w * s1;
  d.x += d.vx * h;
  d.z += d.vz * h;
  d.speed = u;
  d.slip = w;
  d.skid += (clamp(fallen || !down ? 0 : (Math.abs(w) - 0.55) / 2.2 + d.risk * 0.7 + clamp((d.load - 0.93) * 2.2, 0, 0.3) * smooth(5, 8, pace) + (i.brake > 0.7 && u > spec.cruise * 0.5 ? 0.45 : 0), 0, 1) - d.skid) * (1 - Math.exp(-12 * h));
  d.push += ((u - was) / h - d.push) * (1 - Math.exp(-10 * h));

  // ---- bodywork: three circles down its length, each pushed out of whatever it is in
  const r = spec.width / 2;
  const reach = spec.length / 2 - r;
  for (const arm of [reach, 0, -reach]) {
    const n = ground.walls(d.x + s1 * arm, d.z + c1 * arm, r, _walls);
    for (let k = 0; k < n; k++) {
      const { nx, nz, depth } = _walls[k];
      d.x += nx * depth;
      d.z += nz * depth;
      const turn = arm * (c1 * nx - s1 * nz);
      const into = -(d.vx * nx + d.vz * nz + (d.yawRate + d.spin) * turn);
      if (into <= 0) continue;
      knock(d, spec, nx, nz, into * (1 + DRIVE.bounce), arm);
      // along it: a rub, never a stop
      const [tx, tz] = [-nz, nx];
      const along = d.vx * tx + d.vz * tz;
      const rub = clamp(along, -DRIVE.rub * into, DRIVE.rub * into);
      d.vx -= tx * rub;
      d.vz -= tz * rub;
      // round against the bars: the wall wins
      if (d.yawRate * turn < 0) d.yawRate *= 0.6;
      const side = nx * c1 - nz * s1 < 0 ? 1 : -1;
      if (into > 0.8) events.push({ kind: 'wall', hard: into, side });
      if (into > spec.thrown) topple(d, 'wall', side, events);
    }
  }

  // ---- the springs: an axle rides on the ground or flies
  const [gf, gr] = [ground.height(d.x + s1 * half, d.z + c1 * half), ground.height(d.x - s1 * half, d.z - c1 * half)];
  let jolt = 0;
  let hit = Math.max(0, -d.vf, -d.vr);
  const axle = (y: number, v: number, g: number): [number, number] => {
    v -= DRIVE.gravity * h;
    y += v * h;
    if (y > g) return [y, v];
    hit = Math.max(hit, -v);
    const rise = g - (y - v * h);
    // a step under the wheel knocks it up, a slope throws it: the faster, the higher
    const step = rise > 0.045 && rise > 0.55 * pace * h;
    const up = rise > 1e-4 ? (step ? Math.min(DRIVE.kerb * Math.min(1, pace / 6), rise / h) : Math.min(spec.leap, Math.max(v, (rise / h) * spec.hop))) : 0;
    if (step) jolt = Math.max(jolt, rise * 12);
    else if (up > 1.3) jolt = Math.max(jolt, up * 0.42);
    return [g, up];
  };
  [d.yf, d.vf] = axle(d.yf, d.vf, gf);
  [d.yr, d.vr] = axle(d.yr, d.vr, gr);
  const flying = d.yf > gf + 0.05 && d.yr > gr + 0.05;
  if (flying) d.air += h;
  else if (d.air > 0) {
    if (d.air > 0.09) {
      events.push({ kind: 'land', seconds: d.air, hard: hit });
      // down again with the bars over: the tyres have to find the road first
      if (d.air > 0.2 && d.load > 0.6 && d.sure <= 0) d.risk += DRIVE.risk.crooked * d.load;
    }
    d.air = 0;
  }
  d.quiet -= h;
  if (jolt > 0.5 && pace > 1.5 && d.quiet <= 0) {
    // an edge, leaned over and in a hurry
    if (jolt > 0.6 && !fallen && d.sure <= 0 && pace > spec.safe && d.load > 0.55) {
      d.risk += DRIVE.risk.edge * d.load * (pace / spec.cruise);
      if (d.risk >= 1) topple(d, 'edge', d.lean < 0 ? -1 : 1, events);
    }
    events.push({ kind: 'jolt', hard: Math.min(2, jolt) });
    d.quiet = 0.22;
  }
}

/** One frame, however long: cut into steps of `DRIVE.step`. What happened is added to `events` */
export function stepDrive(d: Drive, vehicle: MountId, input: DriveInput, ground: RideGround, dt: number, events: DriveEvent[]): void {
  if (!(dt > 0)) return;
  const spec = DRIVE_SPECS[vehicle];
  const i = { steer: num(input.steer, -1, 1), gas: num(input.gas, 0, 1), brake: num(input.brake, 0, 1), boost: input.boost };
  const n = Math.min(24, Math.ceil(dt / DRIVE.step - 1e-6));
  for (let k = 0; k < n; k++) one(d, spec, i, ground, dt / n, events);
}

/** Two upright boxes seen from above, each a middle, a heading, half its width and half its length: how deep they are in one another, and which way (out of b) */
export interface Box {
  x: number;
  z: number;
  yaw: number;
  half: number;
  long: number;
}
export function boxesMeet(a: Box, b: Box, out: Wall): boolean {
  const [dx, dz] = [a.x - b.x, a.z - b.z];
  if (Math.hypot(dx, dz) > Math.hypot(a.half, a.long) + Math.hypot(b.half, b.long)) return false;
  let least = Infinity;
  for (const yaw of [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2]) {
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    const on = (o: Box) => Math.abs(Math.cos(o.yaw - yaw)) * o.long + Math.abs(Math.sin(o.yaw - yaw)) * o.half;
    const d = dx * nx + dz * nz;
    const deep = on(a) + on(b) - Math.abs(d);
    if (deep <= 0) return false;
    if (deep < least) {
      least = deep;
      const s = d < 0 ? -1 : 1;
      out.nx = nx * s;
      out.nz = nz * s;
      out.depth = deep;
    }
  }
  return true;
}
