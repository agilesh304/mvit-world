import { PLAYER_MOTION } from './motion';

/**
 * How walking feels from the eyes: a small figure-8 of the head driven by the distance walked (not by time), so it keeps step with the feet
 * from a stroll to a sprint and stops when they stop. Plus a dip on landing, breathing when standing, a wider lens at a sprint and a little
 * lean into turns. Plain numbers, no three.js: Player.tsx adds them to the eye camera, `npm run verify` plays it through.
 *
 * Phase `phi` grows by pi per step. Each step the head goes through one low point (the foot lands: a footstep) and the weight shifts to
 * one side and back, so the side sway takes two steps: x = sin(phi), y = sin(2 phi), a figure 8 seen from behind.
 */
export interface FeelInput {
  /** seconds since the last frame */
  dt: number;
  /** horizontal distance walked since the last frame, units */
  moved: number;
  /** vertical speed, units per second (negative when falling) */
  vy: number;
  onGround: boolean;
  /** how fast the view turns, radians per second */
  yawRate: number;
  /** seconds since the page opened, for breathing */
  time: number;
}

export interface FeelOutput {
  /** up, units */
  y: number;
  /** to the right of the view, units */
  side: number;
  /** radians, clockwise as seen from behind */
  roll: number;
  /** radians, positive tips the view down */
  pitch: number;
  /** degrees added to the field of view */
  fov: number;
  /** a foot landed this frame: 0 for none, else how hard (0..1) */
  step: number;
}

/** Steps per second at `speed` units per second: longer, quicker steps the faster you go */
export const cadenceAt = (speed: number): number => 1.4 + 0.16 * Math.max(0, speed);

/** Amplitudes at a walk and at a full sprint, in units and radians. Small on purpose: you should feel it, not see it */
export const FEEL = {
  bob: [0.02, 0.045],
  sway: [0.016, 0.028],
  roll: [0.005, 0.011],
  /** lean into a turn, radians per radian-per-second of turning, and its limit */
  lean: 0.01,
  leanMax: 0.022,
  /** wider lens at a sprint, degrees */
  sprintFov: 5,
  /** breathing when standing still */
  breath: 0.004,
  /** deepest landing dip */
  dipMax: 0.09,
} as const;

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

export class WalkFeel {
  /** radians: pi per step */
  phi = 0;
  /** 0 standing .. 1 walking, eased: starts and stops are soft */
  private go = 0;
  /** 0 walk .. 1 sprint, eased */
  private sprint = 0;
  private speed = 0;
  private dip = 0;
  private dipVel = 0;
  private airborne = 0;
  private fallSpeed = 0;
  private lean = 0;
  /** 0 = no motion at all (prefers-reduced-motion): steps still count, the view stays still */
  constructor(public scale = 1) {}

  update(i: FeelInput): FeelOutput {
    const dt = Number.isFinite(i.dt) ? Math.min(Math.max(i.dt, 0), 0.1) : 0;
    const moved = Number.isFinite(i.moved) ? Math.min(Math.max(i.moved, 0), 2) : 0;
    const out: FeelOutput = { y: 0, side: 0, roll: 0, pitch: 0, fov: 0, step: 0 };
    if (dt <= 0) return out;

    // Speed from the distance, eased a little so one odd frame does not show
    const speedNow = i.onGround ? moved / dt : this.speed;
    this.speed = ease(this.speed, Math.min(speedNow, 20), 14, dt);
    const walking = i.onGround ? smooth(this.speed, 0.25, 1.8) : 0;
    this.go = ease(this.go, walking, walking > this.go ? 5 : 8, dt);
    const sprinting = smooth(this.speed, PLAYER_MOTION.walk * 1.15, PLAYER_MOTION.run * 0.9);
    this.sprint = ease(this.sprint, sprinting * walking, 3, dt);

    // Steps from distance: pi of phase per step. A foot lands each time sin(2 phi) passes its low point
    if (i.onGround && moved > 0) {
      const before = Math.floor((2 * this.phi - 1.5 * Math.PI) / (2 * Math.PI));
      this.phi += (Math.PI * moved * cadenceAt(this.speed)) / Math.max(this.speed, 0.5);
      const after = Math.floor((2 * this.phi - 1.5 * Math.PI) / (2 * Math.PI));
      if (after > before && walking > 0.2) out.step = Math.min(1, 0.35 + 0.65 * this.sprint) * walking;
      if (this.phi > 1e6) this.phi -= 2e5 * Math.PI; // keeps the numbers small on a long walk, at a multiple of 2 pi
    }

    // Landing: a fall that ends on the ground sets off a little spring
    if (!i.onGround) {
      this.airborne += dt;
      this.fallSpeed = Math.max(this.fallSpeed, -i.vy);
    } else {
      if (this.airborne > 0.12 && this.fallSpeed > 1.5) {
        this.dipVel -= Math.min(1.1, this.fallSpeed * 0.12);
        out.step = Math.max(out.step, Math.min(1, this.fallSpeed / 8));
      }
      this.airborne = 0;
      this.fallSpeed = 0;
    }
    const k = 140;
    this.dipVel += (-k * this.dip - 2 * Math.sqrt(k) * 0.7 * this.dipVel) * dt;
    this.dip = Math.max(-FEEL.dipMax, Math.min(0.02, this.dip + this.dipVel * dt));

    // Lean into turns, only when moving
    this.lean = ease(this.lean, Math.max(-FEEL.leanMax, Math.min(FEEL.leanMax, -(Number.isFinite(i.yawRate) ? i.yawRate : 0) * FEEL.lean)) * this.go, 6, dt);

    const s = this.scale;
    const g = this.go;
    const bob = lerp(FEEL.bob[0], FEEL.bob[1], this.sprint) * g;
    const sway = lerp(FEEL.sway[0], FEEL.sway[1], this.sprint) * g;
    const roll = lerp(FEEL.roll[0], FEEL.roll[1], this.sprint) * g;
    const t = Number.isFinite(i.time) ? i.time : 0;
    const still = 1 - g;
    out.y = s * (bob * Math.sin(2 * this.phi) + this.dip + FEEL.breath * still * Math.sin(t * 1.5));
    out.side = s * sway * Math.sin(this.phi);
    out.roll = s * (roll * Math.sin(this.phi) + this.lean);
    out.pitch = s * (0.0025 * still * Math.sin(t * 1.5 + 0.6) - this.dip * 0.25);
    out.fov = s * FEEL.sprintFov * this.sprint;
    return out;
  }

  /** At rest, nothing at all is added: for a teleport or a bench */
  reset(): void {
    this.go = this.sprint = this.speed = this.dip = this.dipVel = this.airborne = this.fallSpeed = this.lean = 0;
  }
}
