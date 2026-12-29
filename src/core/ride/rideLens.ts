import * as THREE from 'three';
import type { CameraShot } from '../controller/cameraShot';
import { DRIVE_SPECS, overAt, type Drive, type DriveEvent, type DriveSpec, type MountId } from './drive';
import type { RideGround } from './rideGround';
import { turnTo } from './roads';
import type { MountView } from './rideLive';

/**
 * How riding feels from the saddle and from behind, for the 8:25 Rush (RideScene.tsx) and for anything ridden about the campus (MountScene.tsx): the bodywork
 * on its springs, so a leap comes down and bounces; the lens that leans into a bend, dives on the brake, shakes against a wall and goes down on its side with
 * you; what hangs from the bars. Numbers in, numbers out, but for the two lenses, which write a `CameraShot`
 */
export interface Feel {
  time: number;
  way: number;
  /** a tip of the head from a pass or a knock; what hangs, sideways and forward */
  tip: number;
  swing: number;
  swingV: number;
  nod: number;
  nodV: number;
  /** the boost's wider lens, 0..1; nose down on the brake; the look into the bend */
  fov: number;
  dive: number;
  gaze: number;
  /** the lens's own way round (NaN: put it there), and how far behind it stands */
  yaw: number;
  back: number;
  /** how steep the drone looks down (NaN: put it there) */
  steep: number;
  x: number;
  z: number;
  shakeAt: number;
  shake: number;
  /** the bodywork over the axles, and how fast it moves */
  front: number;
  frontV: number;
  rear: number;
  rearV: number;
  /** a cycle's rock from pedal to pedal, 0..1 */
  tread: number;
  /** how high the road itself goes, a highway's climb and not a kerb: the lens outside goes up with it */
  base: number;
}
export const newFeel = (): Feel => ({
  time: 0, way: 0, tip: 0, swing: 0, swingV: 0, nod: 0, nodV: 0, fov: 0, dive: 0, gaze: 0, yaw: NaN, back: 0, steep: NaN, x: 0, z: 0, shakeAt: 0, shake: 0, front: 0, frontV: 0, rear: 0, rearV: 0, tread: 0, base: 0,
});

/** The eye over the bars, and how much it sees, upright and across; the lens behind the vehicle */
const EYE: Record<MountId, number> = { cycle: 1.42, scooter: 1.5, auto: 1.46, moto: 1.47 };
export const LENS = {
  land: 62, tall: 80, boost: 10,
  /** upright, the lower third is under the thumbs: the lens looks so much further down, and what it follows stands above them */
  lower: { first: 0.13, chase: 0.13 },
  chase: { back: 3.9, up: 1.95, fov: 54, tallFov: 70 },
  /** in front, looking back at whoever rides; an auto from the corner, past its windscreen and in at the open side (`aside`, radians) */
  front: { back: 3.5, up: 1.55, fov: 48, tallFov: 60, aside: { cycle: 0.22, scooter: 0.22, auto: 0.82, moto: 0.26 } satisfies Record<MountId, number> },
  /** high above: how far off, how steep (it goes steeper where a roof is in the way), and how lazily it turns with you */
  drone: { away: 30, tallAway: 38, steep: 0.98, steepest: 1.5, turn: 1.5, fov: 46, tallFov: 52 },
} as const;
/** The lens never goes lower than this (over the ground, and over the horizon as seen from the vehicle): a look further up tilts it instead */
const LOW = { y: 0.4, angle: 0.02 } as const;
/** From behind, nearer a cycle; farther from an auto and over its hood, or it is all there is to see */
const BEHIND: Record<MountId, { back: number; up: number; far: number }> = { cycle: { back: -0.55, up: -0.17, far: 0 }, scooter: { back: 0, up: 0, far: 0 }, auto: { back: 1.15, up: 0.62, far: 2.2 }, moto: { back: 0.35, up: 0.02, far: 1.2 } };
/** The springs over the wheels, soft enough to see: how stiff, how damped, and the most they go down (the bump stop) and the wheels show it */
export const SPRING = { stiff: 205, damp: 10.5, stop: 0.17, shown: 0.05 } as const;
/** On its side: how low the eye is, how far over it looks */
const DOWN = { eye: 0.55, roll: 0.92 } as const;
/** Past this much more ground under the wheels in a frame the lens is not carried along but put there */
const JUMP = 3;

const _look = new THREE.Matrix4();
const _at = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _roll = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, 1);
const _x = new THREE.Vector3(1, 0, 0);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function shake(f: Feel, seconds: number, much: number): void {
  f.shake = Math.max(f.shakeAt > 0 ? f.shake : 0, much);
  f.shakeAt = Math.max(f.shakeAt, seconds);
}

/** What just happened to it, felt */
export function feelEvent(f: Feel, e: DriveEvent, calm: boolean): void {
  if (e.kind === 'wall') {
    const hard = clamp(e.hard / 11, 0.08, 1);
    shake(f, 0.12 + 0.3 * hard, hard);
    f.nodV -= 5 * hard;
    if (!calm) f.tip += e.side * 0.05 * hard;
  } else if (e.kind === 'jolt') f.nodV -= 2.4 * Math.min(1.5, e.hard);
  else if (e.kind === 'land') {
    const hard = clamp(e.hard / 5, 0.1, 1);
    f.nodV -= 5 * hard;
    shake(f, 0.12 + 0.12 * hard, 0.5 * hard);
  } else if (e.kind === 'fall') {
    shake(f, 0.45, 0.8);
    f.nodV -= 4;
    f.swingV += e.side * 5;
  } else f.tip = 0;
}

/** One picture's worth of springs. `tread`: how hard a cycle is being pedalled, 0..1 */
export function stepFeel(f: Feel, d: Drive, dt: number, o: { boosting: boolean; calm: boolean; tread?: number }): void {
  const k = (rate: number) => 1 - Math.exp(-rate * dt);
  f.time += dt;
  f.shakeAt = Math.max(0, f.shakeAt - dt);
  if (!Number.isFinite(f.yaw) || Math.hypot(d.x - f.x, d.z - f.z) > JUMP) Object.assign(f, { yaw: d.yaw, back: LENS.chase.back, steep: NaN, front: d.yf, rear: d.yr, frontV: 0, rearV: 0, gaze: 0, dive: 0 });
  f.x = d.x;
  f.z = d.z;
  // the bodywork rides on its springs: a kerb arrives at once under the wheel, and a moment later, softer, at the eye; off the ground they go up
  // together, and down again it sinks into them and comes back
  const follow = d.air > 0 ? 0.92 : 0.3;
  const sprung = (y: number, v: number, to: number, toV: number): [number, number] => {
    v += ((to - y) * SPRING.stiff - (v - toV * follow) * SPRING.damp) * dt;
    y += v * dt;
    return y < to - SPRING.stop ? [to - SPRING.stop, Math.max(0, v)] : [y, v];
  };
  [f.front, f.frontV] = sprung(f.front, f.frontV, d.yf, d.vf);
  [f.rear, f.rearV] = sprung(f.rear, f.rearV, d.yr, d.vr);
  // nose down on the brake, up as it pulls away
  f.dive += (clamp(-d.push * 0.0032, -0.045, 0.06) - f.dive) * k(9);
  f.tip += -f.tip * k(6);
  // what hangs in front of you: a weight on a string, pushed about by bends, bumps and the brake
  f.swingV += (clamp(d.yawRate * d.speed, -14, 14) * 0.35 - f.swing * 42 - f.swingV * 2.6) * dt;
  f.swing = clamp(f.swing + f.swingV * dt, -0.9, 0.9);
  f.nodV += (-d.push * 0.6 - f.nod * 60 - f.nodV * 4) * dt;
  f.nod = clamp(f.nod + f.nodV * dt, -0.6, 0.6);
  f.fov += ((o.boosting ? 1 : 0) - f.fov) * k(o.boosting ? 6 : 3);
  f.gaze += (clamp((d.yawRate + d.spin * 0.3) * 0.12, -0.2, 0.2) - f.gaze) * k(7);
  f.way += d.speed * dt;
  f.tread += ((o.tread ?? 0) - f.tread) * k(5);
}

/** Where the bodywork is over the ground, nose to tail */
export const pitchOf = (f: Feel, spec: DriveSpec): number => Math.atan2(f.rear - f.front, spec.base) + f.dive;
export const heightOf = (f: Feel): number => (f.front + f.rear) / 2;
/** How it is drawn: its wheels never far into the road, and on its side it lies on its side, not in the ground */
export function bodyOf(f: Feel, d: Drive, spec: DriveSpec): { y: number; pitch: number; roll: number } {
  const lying = Math.max(0, Math.abs(d.lean) - 0.5);
  return { y: Math.max(heightOf(f), (d.yf + d.yr) / 2 - SPRING.shown) + (spec.width / 2) * Math.sin(Math.min(1.4, lying * 1.4)), pitch: pitchOf(f, spec), roll: -d.lean };
}
const rattleOf = (f: Feel, calm: boolean): number => (calm ? 0 : Math.sin(f.time * 47) * f.shake * (f.shakeAt / 0.4));

/** What the hands see the bars do on top of the lens: a tremble, the springs, a lean past the eyes, a cycle's rock */
export function barsOf(f: Feel, d: Drive, spec: DriveSpec, calm: boolean, crank = 0): { bob: number; roll: number } {
  if (calm) return { bob: 0, roll: 0 };
  const pace = Math.min(1, Math.abs(d.speed) / spec.cruise);
  return {
    bob: rattleOf(f, calm) * 0.012 + Math.sin(f.time * 38) * 0.0008 * pace + clamp(heightOf(f) - (d.yf + d.yr) / 2, -0.12, 0.08) * 0.34 + Math.sin(crank * 2) * 0.005 * f.tread,
    roll: (spec.leans ? d.lean * 0.3 : -d.lean * 0.3) + Math.sin(crank) * 0.05 * f.tread,
  };
}

/** `look`: the hand's own look about, radians, over whatever the lens does; `zoom` times as far away (rideLive.ts `rideLook`) */
interface LensOptions {
  tall: boolean;
  calm: boolean;
  look?: { yaw: number; pitch: number; zoom?: number };
  crank?: number;
}
/** The road's own height under the vehicle, eased; nothing on the campus is that high */
function baseOf(f: Feel, d: Drive, ground: RideGround, dt: number): number {
  const to = Math.max(0, ground.height(d.x, d.z) - 0.6);
  if (to > 0 || f.base > 0) f.base = Math.abs(to - f.base) > 3 ? to : f.base + (to - f.base) * (1 - Math.exp(-9 * dt));
  if (f.base < 1e-3) f.base = 0;
  return f.base;
}
/** From the saddle: into the bend a little before the vehicle, over to the side it leans to, down with it when it goes over */
export function firstLens(s: CameraShot, f: Feel, d: Drive, kind: MountId, dt: number, { tall, calm, look, crank = 0 }: LensOptions): void {
  const spec = DRIVE_SPECS[kind];
  const pace = Math.min(1, Math.abs(d.speed) / spec.cruise);
  const over = overAt(d.fall);
  const lean = d.fall > 0 ? 0 : d.lean;
  f.yaw += turnTo(f.yaw, d.yaw) * (1 - Math.exp(-26 * dt));
  const rock = calm ? 0 : Math.sin(crank) * f.tread;
  const roll = calm ? 0 : mix(lean * (spec.leans ? 0.62 : 1), d.side * DOWN.roll, over) + f.tip + rock * 0.012;
  const aside = mix(Math.sin(lean) * (spec.leans ? 0.45 : 0.2), d.side * 0.45, over) + rock * 0.018;
  const hum = calm ? 0 : Math.sin(f.time * 31) * 0.0022 * pace + (d.grass ? Math.sin(f.way * 3.1) * 0.014 * pace : 0);
  const height = heightOf(f);
  const eye = mix(EYE[kind] * (spec.leans ? Math.cos(lean) : 1), DOWN.eye, over);
  s.position.set(d.x + Math.cos(d.yaw) * aside, eye + (calm ? height * 0.4 : height) + rattleOf(f, calm) * 0.05 + hum, d.z - Math.sin(d.yaw) * aside);
  const gaze = f.yaw + f.gaze + (look?.yaw ?? 0);
  const down = (tall ? 0.16 + LENS.lower.first : 0.12) + (calm ? 0 : pitchOf(f, spec) * 0.7) - f.nod * 0.05 - Math.tan(clamp(look?.pitch ?? 0, -1.3, 1.3)) - over * 0.1;
  _at.set(s.position.x + Math.sin(gaze), s.position.y - down, s.position.z + Math.cos(gaze));
  _look.lookAt(s.position, _at, _up);
  s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_z, roll));
  s.fov = (tall ? LENS.tall : LENS.land) + (calm ? 0 : LENS.boost * f.fov);
}

/**
 * From behind, on a string: it comes round after the vehicle, so a bend shows its side; nearer when something stands in the way. `front`: from ahead, looking
 * back at whoever rides. The look goes all the way round, up over their head, and down to the road, from where it tilts up to the sky
 */
export function chaseLens(s: CameraShot, f: Feel, d: Drive, kind: MountId, ground: RideGround, dt: number, { tall, calm, look, front = false }: LensOptions & { front?: boolean }): void {
  const spec = DRIVE_SPECS[kind];
  const c = front ? LENS.front : LENS.chase;
  const pace = Math.min(1, Math.abs(d.speed) / spec.cruise);
  const by = BEHIND[kind];
  f.yaw += turnTo(f.yaw, d.yaw) * (1 - Math.exp(-(front ? 7 : tall ? 5.2 : 3.8) * dt)) * (d.fall > 0 ? 0.35 : 1);
  const round = f.yaw + (front ? Math.PI + LENS.front.aside[kind] : 0) + (look?.yaw ?? 0);
  const [bs, bc] = [Math.sin(round), Math.cos(round)];
  const height = heightOf(f);
  const base = baseOf(f, d, ground, dt);
  const aim = base + 0.95 + (height - base) * 0.5;
  // where it stands with nobody's hand on it, turned up or down about what it looks at, and as far off as was asked
  const flat = c.back + by.back + (tall ? 0.7 : 0) + f.fov * 0.9 + (front ? 0 : pace * 0.35);
  const rise = c.up + by.up - 0.95;
  const asked = Math.atan2(rise, flat) - (look?.pitch ?? 0);
  const away = Math.hypot(rise, flat) * (look?.zoom ?? 1);
  const angle = clamp(asked, Math.max(LOW.angle, Math.asin(clamp((LOW.y - 0.95) / away, -1, 1))), 1.5);
  const want = away * Math.cos(angle);
  const y = aim + away * Math.sin(angle);
  let back = Math.min(0.9, want);
  while (back < want && ground.free(d.x - bs * (back + 0.3), d.z - bc * (back + 0.3), 0.28, y - 0.35)) back += 0.3;
  back = Math.min(want, back);
  // in at once, out again gently; nothing in the way and a hand on it, it goes with the hand
  const led = back >= want && look !== undefined && Math.abs((look.zoom ?? 1) - 1) + Math.abs(look.pitch) > 0.02;
  f.back = back < f.back ? back : f.back + (back - f.back) * (1 - Math.exp(-(led ? 14 : 4) * dt));
  s.position.set(d.x - bs * f.back, y + Math.max(0, want - f.back) * 0.22 + rattleOf(f, calm) * 0.06, d.z - bc * f.back);
  const far = front ? 0.15 : ((tall ? 2.4 : 4) + by.far) * Math.cos(angle);
  _look.lookAt(s.position, _at.set(d.x + bs * far, aim, d.z + bc * far), _up);
  s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_z, calm ? 0 : (d.fall > 0 ? 0 : d.lean * (front ? -0.1 : 0.16)) + f.tip * 0.5));
  if (tall && !front) s.quaternion.multiply(_roll.setFromAxisAngle(_x, -LENS.lower.chase));
  if (angle > asked) s.quaternion.multiply(_roll.setFromAxisAngle(_x, Math.min(1.1, angle - asked)));
  s.fov = (tall ? c.tallFov : c.fov) + (calm ? 0 : LENS.boost * f.fov);
}

/** High above, the campus like a map with you in the middle of it: heading up the picture, but turning lazily; steeper where a roof would hide you */
export function droneLens(s: CameraShot, f: Feel, d: Drive, ground: RideGround, dt: number, { tall, look }: LensOptions): void {
  const c = LENS.drone;
  f.yaw += turnTo(f.yaw, d.yaw) * (1 - Math.exp(-c.turn * dt));
  const round = f.yaw + (look?.yaw ?? 0);
  const [bs, bc] = [Math.sin(round), Math.cos(round)];
  const away = (tall ? c.tallAway : c.away) * (look?.zoom ?? 1);
  let angle = clamp(c.steep - (look?.pitch ?? 0), 0.45, c.steepest);
  // from the vehicle up to the lens: nothing on that line may stand higher than it
  const seen = (a: number): boolean => {
    for (let r = 2; r < away; r += 1.5) {
      const [flat, y] = [r * Math.cos(a), 0.8 + r * Math.sin(a)];
      if (y > 40) return true;
      if (!ground.free(d.x - bs * flat, d.z - bc * flat, 0.05, y)) return false;
    }
    return true;
  };
  while (angle < c.steepest && !seen(angle)) angle = Math.min(c.steepest, angle + 0.09);
  f.steep = Number.isFinite(f.steep) ? f.steep + (angle - f.steep) * (1 - Math.exp(-3.2 * dt)) : angle;
  const flat = away * Math.cos(f.steep);
  const base = baseOf(f, d, ground, dt);
  s.position.set(d.x - bs * flat, base + 0.8 + away * Math.sin(f.steep), d.z - bc * flat);
  const ahead = Math.min(4, away * 0.12);
  _look.lookAt(s.position, _at.set(d.x + bs * ahead, base + 0.8, d.z + bc * ahead), _up);
  s.quaternion.setFromRotationMatrix(_look);
  s.fov = tall ? c.tallFov : c.fov;
}

/** Whichever view the free ride is in */
export function mountLens(view: MountView, s: CameraShot, f: Feel, d: Drive, kind: MountId, ground: RideGround, dt: number, o: LensOptions): void {
  if (view === 'first') firstLens(s, f, d, kind, dt, o);
  else if (view === 'drone') droneLens(s, f, d, ground, dt, o);
  else chaseLens(s, f, d, kind, ground, dt, { ...o, front: view === 'front' });
}
