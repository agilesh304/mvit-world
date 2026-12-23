import { clamp, lerp, smooth, table } from './sculpt';

/**
 * How the legs go round, as plain numbers: no three.js, so verify can walk it through a step at a time.
 *
 * One stride (two steps) covers `strideLength(speed)`, and the phase turns by exactly the distance covered, so a planted foot moves back
 * under the body at the ground's own speed: it stays where it was put. Phase 0..2π; the N (right) foot lands at π/2, the P foot half a
 * stride later (the first hero's convention: the N thigh is forward while sin(phase) > 0).
 */

/** [ground speed, stride], units and units a second (1 unit = 1.2 m): a stroll, a jog at the walking pace, a run, a sprint */
const STRIDE: ReadonlyArray<readonly [number, number]> = [[0, 0.72], [0.5, 0.84], [1, 1.02], [2, 1.48], [3.6, 2.1], [5, 2.62], [7, 3.3], [10.2, 4.3], [13, 5]];
/** How far a foot travels under the body while it is down */
const CONTACT: ReadonlyArray<readonly [number, number]> = [[0, 0.42], [0.5, 0.5], [1, 0.57], [2, 0.58], [3.6, 0.56], [7, 0.58], [10.2, 0.6]];

export const strideLength = (speed: number): number => table(STRIDE, Math.max(0, speed), 1);
/** The turn of the phase for a frame at this ground speed */
export const phaseStep = (speed: number, dt: number): number => (Math.PI * 2 * Math.max(0, speed) * dt) / strideLength(speed);
export const contactLength = (speed: number): number => table(CONTACT, Math.max(0, speed), 1);
/** The share of a stride a foot is on the ground: over a half walks, under a half runs (both feet off it in between) */
export const dutyOf = (speed: number): number => contactLength(speed) / strideLength(speed);
/** 0 walking .. 1 running .. , and 0..1 of a flat-out sprint */
export const runOf = (speed: number): number => smooth(1.6, 5.6, speed);
export const sprintOf = (speed: number): number => smooth(7.6, 10.2, speed);

/** Where a foot is in its stride, 0..1 from landing (N at phase π/2) */
export const footCycle = (phase: number, right: boolean): number => {
  const u = (phase - Math.PI / 2) / (Math.PI * 2) + (right ? 0 : 0.5);
  return u - Math.floor(u);
};

/** The foot's own measures: the ankle's height, the ball of the foot ahead of it and the heel behind it */
export const FOOT = { ankle: 0.078, ball: 0.094, heel: 0.052 } as const;

export interface FootStep {
  /** on the ground */
  down: boolean;
  /** the ankle, forward of the hip joint's line and above the ground */
  z: number;
  y: number;
  /** the foot's tilt: + the toes down, - the toes up; and the toes' own bend back to the ground */
  pitch: number;
  toe: number;
  /** what stands still on the ground while the foot is down: the ball (the flat foot's), forward of the hip */
  ball: number;
}
export const newFootStep = (): FootStep => ({ down: true, z: 0, y: FOOT.ankle, pitch: 0, toe: 0, ball: FOOT.ball });

/** The ankle for a foot whose ball (flat) is at `ball`, `lift` off the ground, tilted by `pitch` about the ball, or about the heel when the toes are up */
function ankle(out: FootStep, ball: number, lift: number, pitch: number): void {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  if (pitch >= 0) {
    out.y = lift + FOOT.ankle * c + FOOT.ball * s;
    out.z = ball + FOOT.ankle * s - FOOT.ball * c;
  } else {
    out.y = lift + FOOT.ankle * c - FOOT.heel * s;
    out.z = ball - FOOT.ball - FOOT.heel + FOOT.ankle * s + FOOT.heel * c;
  }
  out.ball = ball;
  out.pitch = pitch;
}

const LIFT: ReadonlyArray<readonly [number, number]> = [[0, 0.03], [1, 0.05], [2, 0.09], [3.6, 0.15], [7, 0.25], [10.2, 0.32]];

/** One foot at `u` of its stride (footCycle) at this ground speed */
export function footStep(u: number, speed: number, out: FootStep): FootStep {
  const run = runOf(speed);
  const sprint = sprintOf(speed);
  const reach = contactLength(speed);
  const duty = reach / strideLength(speed);
  // a walk lands as far ahead as it leaves behind; a run lands nearly under the body
  const ahead = reach * lerp(0.52, 0.36, run);
  const behind = reach - ahead;
  const strike = lerp(-0.34, -0.1, run);
  const off = lerp(0.62, 0.95, run);
  if (u < duty) {
    const k = u / duty;
    out.down = true;
    const pitch = strike * (1 - smooth(0, lerp(0.22, 0.14, run), k)) + off * smooth(lerp(0.56, 0.36, run), 1.04, k) ** 1.35;
    ankle(out, ahead - reach * k + FOOT.ball - 0.028, 0, pitch);
    out.toe = -Math.min(0.95, Math.max(0, pitch));
    return out;
  }
  const s = (u - duty) / (1 - duty);
  out.down = false;
  // back and up behind, through under the hips, then out in front, slowing to meet the ground
  const go = s * s * (3 - 2 * s);
  const z = lerp(-behind, ahead, go) - (0.1 * run + 0.08 * sprint) * Math.sin(Math.PI * Math.min(1, s * 1.5)) * (1 - s) + 0.03 * run * Math.sin(Math.PI * s) * s;
  const h = table(LIFT, speed, 1);
  const lift = h * Math.sin(Math.PI * s ** lerp(0.64, 0.7, run)) ** 1.05 + 0.04 * run * smooth(0.45, 0.75, s) * smooth(1, 0.8, s);
  const trail = off + (0.12 + 0.28 * run) * Math.sin(Math.PI * Math.min(1, s * 2.4));
  const pitch = lerp(trail, strike, smooth(0.12, 0.86, s));
  ankle(out, z + FOOT.ball - 0.028, lift, pitch);
  out.toe = -Math.min(0.95, Math.max(0, off)) * smooth(0.22, 0, s);
  return out;
}

/** The hips' rise and fall about their standing height: a walk goes over the standing leg, a run dips on it and rises between the steps */
export function hipBob(phase: number, speed: number): number {
  const run = runOf(speed);
  const mid = Math.PI / 2 + Math.PI * dutyOf(speed); // the N foot half way through its time on the ground
  const swing = Math.cos(2 * (phase - mid));
  return lerp(0.011, 0, run) * swing - run * (0.026 + 0.008 * sprintOf(speed)) * swing - lerp(0.02, 0.05, run) - 0.008 * sprintOf(speed);
}

/** Damped spring, stepped exactly enough for any frame: `x` follows `to` with `f` turns a second and damping `z` */
export interface Spring {
  x: number;
  v: number;
}
export function spring(s: Spring, to: number, f: number, z: number, dt: number): number {
  const w = Math.PI * 2 * f;
  const n = Math.max(1, Math.ceil(dt / 0.012));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** What the motion asks of the pose, beyond the stride itself */
export interface Motion {
  phase: number;
  /** 0 standing .. 1 striding */
  amount: number;
  speed: number;
  /** forward lean from speeding up and slowing down, and the bank into a turn (+ towards the avatar's left), radians */
  push: number;
  bank: number;
  /** the chest and the hips trail a sharp turn: how far each still points where the body did, radians */
  lagChest: number;
  lagHips: number;
  /** 0..1 stepping round on the spot */
  pivot: number;
  /** 0..1 of the knees giving: a sudden stop, a landing */
  dip: number;
  /** the head: turned (+ left) and tipped (+ down), radians, from the body's heading */
  headYaw: number;
  headPitch: number;
  /** 0..1 off the ground */
  air: number;
  /** the face: which painted eyes and mouth (paint.ts EYES, MOUTH) */
  eyes: number;
  mouth: number;
  /** seconds, for breathing and the weight's shift */
  time: number;
}
export const newMotion = (): Motion => ({ phase: 0, amount: 0, speed: 0, push: 0, bank: 0, lagChest: 0, lagHips: 0, pivot: 0, dip: 0, headYaw: 0, headPitch: 0, air: 0, eyes: 0, mouth: 0, time: 0 });

export type Mood = 'normal' | 'focus' | 'startled' | 'grin';
export interface MotionInput {
  /** ground speed (units a second) and the body's heading (radians; +π/2 faces +X) */
  speed: number;
  yaw: number;
  moving: boolean;
  /** backing off (a match: the body faces the aim): the stride runs the other way round */
  back?: boolean;
  grounded?: boolean;
  /** a point of interest: its bearing from the body's heading and its height angle; null looks ahead */
  look?: { yaw: number; pitch: number } | null;
  mood?: Mood;
}

/**
 * One body's own momentum: takes where it is heading and how fast, and answers with the stride, the lean, the lag of hips and chest behind
 * a turn, the give of the knees and the face. `step()` once a frame; it holds no time of its own beyond what it is given.
 */
export class Locomotion {
  readonly out: Motion = newMotion();
  private yaw: number | null = null;
  private speed = 0;
  private readonly push: Spring = { x: 0, v: 0 };
  private readonly bank: Spring = { x: 0, v: 0 };
  private readonly chest: Spring = { x: 0, v: 0 };
  private readonly hips: Spring = { x: 0, v: 0 };
  private readonly knees: Spring = { x: 0, v: 0 };
  private readonly headYaw: Spring = { x: 0, v: 0 };
  private readonly headPitch: Spring = { x: 0, v: 0 };
  private blink = 2.4;
  private air = 0;
  private startle = 0;
  private lastMood: Mood = 'normal';

  constructor(private readonly seed = 0) {
    this.blink = 1.2 + (seed % 5) * 0.7;
    this.out.phase = seed;
  }

  /** Put somewhere else at once: nothing trails behind a teleport */
  reset(yaw: number): void {
    this.yaw = yaw;
    this.speed = 0;
    for (const s of [this.push, this.bank, this.chest, this.hips, this.knees, this.headYaw, this.headPitch]) s.x = s.v = 0;
  }

  step(dt: number, input: MotionInput): Motion {
    const m = this.out;
    if (!(dt > 0)) return m;
    dt = Math.min(dt, 0.1);
    const speed = Number.isFinite(input.speed) ? clamp(input.speed, 0, 24) : 0;
    const yaw = Number.isFinite(input.yaw) ? input.yaw : (this.yaw ?? 0);
    const turned = this.yaw === null ? 0 : wrapAngle(yaw - this.yaw);
    this.yaw = yaw;
    const turnRate = clamp(turned / dt, -14, 14);
    const was = this.speed;
    this.speed = lerp(speed, this.speed, Math.exp(-dt * 14));
    const accel = clamp((this.speed - was) / dt, -34, 34);

    m.time += dt;
    m.speed = this.speed;
    const want = input.moving && this.speed > 0.15 ? 1 : 0;
    m.amount = lerp(want, m.amount, Math.exp(-dt * (want ? 11 : 8)));

    // a turn: the heading has already gone round; the hips, then the chest, come after it, so the head leads
    this.chest.x = clamp(this.chest.x - turned * 0.62, -0.95, 0.95);
    this.hips.x = clamp(this.hips.x - turned * 0.72, -1.2, 1.2);
    m.lagChest = spring(this.chest, 0, 2.4, 0.92, dt);
    m.lagHips = spring(this.hips, 0, 1.9, 0.95, dt);
    const standing = 1 - m.amount;
    m.pivot = lerp(clamp(Math.abs(turnRate) * 0.3, 0, 1) * standing, m.pivot, Math.exp(-dt * (Math.abs(turnRate) > 0.4 ? 16 : 5)));
    m.phase += phaseStep(this.speed, dt) * (input.back ? -1 : 1) + m.pivot * standing * dt * 9;
    if (Math.abs(m.phase) > 1e4) m.phase -= Math.sign(m.phase) * Math.PI * 2 * 1000;

    // lean: into the push, back against a stop; and into a bend, as far as the speed asks
    m.push = spring(this.push, clamp(accel * 0.011, -0.2, 0.17), 2.6, 0.75, dt);
    m.bank = spring(this.bank, clamp(turnRate * this.speed * 0.0105, -0.3, 0.3), 2.2, 0.85, dt);

    // knees: a stop from speed, and a landing
    const grounded = input.grounded !== false;
    if (!grounded) this.air = Math.min(1.2, this.air + dt);
    else if (this.air > 0) {
      if (this.air > 0.16) this.knees.v += 2.4 + 5 * Math.min(1, this.air);
      this.air = 0;
    }
    if (accel < -13 && this.speed < was) this.knees.v += dt * 13 * smooth(-13, -30, accel);
    m.dip = clamp(spring(this.knees, 0, 2.1, 0.62, dt), -0.12, 1);
    m.air = lerp(grounded ? 0 : smooth(0.05, 0.3, this.air), m.air, Math.exp(-dt * 16));

    // the head goes first into a turn, or to whoever is near
    const steer = clamp(turnRate * 0.085, -0.55, 0.55);
    const idle = standing * (1 - m.pivot) * 0.22 * Math.sin(m.time * 0.45 + this.seed * 3) * smooth(0.2, 0.9, Math.abs(Math.sin(m.time * 0.21 + this.seed)));
    const to = input.look ? clamp(input.look.yaw, -1.15, 1.15) : steer + idle;
    m.headYaw = spring(this.headYaw, to, 1.5, 0.95, dt);
    m.headPitch = spring(this.headPitch, input.look ? clamp(input.look.pitch, -0.4, 0.4) : 0, 1.5, 0.95, dt);

    // the face: a blink every few seconds; what the moment asks for otherwise
    const mood = input.mood ?? 'normal';
    if (mood === 'startled' && this.lastMood !== 'startled') this.startle = 1.5;
    this.lastMood = mood;
    this.startle = Math.max(0, this.startle - dt);
    this.blink -= dt;
    if (this.blink < -0.17) this.blink = 1.9 + 2.6 * Math.abs(Math.sin(m.time * 12.9898 + this.seed * 78.233));
    const lids = this.blink < 0 ? (this.blink < -0.045 && this.blink > -0.12 ? 2 : 1) : 0;
    if (mood === 'grin') {
      m.eyes = 4;
      m.mouth = 1;
    } else if (this.startle > 0) {
      m.eyes = 3;
      m.mouth = 2;
    } else {
      const hard = mood === 'focus' || (mood === 'normal' && sprintOf(this.speed) > 0.55);
      m.eyes = lids || (hard ? 1 : 0);
      m.mouth = hard || mood === 'startled' ? 3 : 0;
    }
    return m;
  }
}
