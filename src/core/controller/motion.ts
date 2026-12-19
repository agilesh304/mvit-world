/**
 * Units per second, before snacks (1 unit = 1.2 m). `npm run verify` checks them together with the strongest boosts in canteen/snacks.ts,
 * and walks every Tea Run and Kutty route at `run`. `walk` is a brisk campus stroll (about 4.3 m/s); `run` is the sprint (Shift, or the thumb
 * past the ring), which every errand is timed for. The jump is JUMP's: its launch speed depends on the frame rate (jumpVelFor)
 */
export const PLAYER_MOTION = { radius: 0.32, walk: 3.6, run: 10.2 };

/**
 * The jump: a grounded hop, the same on every screen. bvhecctrl integrates it frame by frame (its own step, `jumpArc` below), so the launch
 * speed is worked out for the frame rate (`jumpVelFor`): a 60 Hz laptop and a 120 Hz phone reach the same height and land as far away.
 * Snacks scale the launch speed (MAX_JUMP_BOOST), as before
 */
export const JUMP = {
  /** the top of a plain hop, soles over the ground, units: 0.75 is 0.9 m */
  height: 0.75,
  /** the pull on the way up, units a second squared, and how many times that on the way down: up quick, down crisp */
  gravity: 16,
  fall: 2.25,
  /** of the speed past a walk, the share a jump takes into the air: a running hop carries on, it is not a long jump */
  carry: 0.55,
  /** steering in the air, of the steering on the ground (bvhecctrl's airDragFactor) */
  airSteer: 0.12,
} as const;

/** bvhecctrl's float spring damping (its default, which Player keeps) and its longest step: a slower frame is slowed down, not stretched */
const FLOAT_DAMPING = 28;
export const JUMP_MAX_STEP = 1 / 45;

/**
 * A jump from rest as bvhecctrl steps it, `dt` a frame, launched at `v`: the first frame on the ground (the float spring's damping takes
 * some of it, the key still held sets it again), one more frame before gravity, then gravity (more of it on the way down) and the move,
 * velocity first. `apex` the top over the ground, `air` the seconds off it
 */
export function jumpArc(dt: number, v: number, gravity: number = JUMP.gravity, fall: number = JUMP.fall): { apex: number; air: number } {
  const h = Math.min(JUMP_MAX_STEP, Math.max(1 / 480, Number.isFinite(dt) ? dt : 1 / 60));
  let y = v * (1 - FLOAT_DAMPING * h) * h;
  y += v * h;
  let vel = v;
  let apex = y;
  let n = 2;
  while (y > 0 && n < 2000) {
    vel -= gravity * (vel < 0 ? fall : 1) * h;
    y += vel * h;
    apex = Math.max(apex, y);
    n++;
  }
  return { apex, air: n * h };
}

/** The launch speed that tops out at `height` with frames of `dt` (bisection on jumpArc) */
export function jumpVelFor(dt: number, height: number = JUMP.height): number {
  let lo = 0;
  let hi = 40;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (jumpArc(dt, mid).apex < height) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The frame rate a jump is worked out for: the measured one to the nearest 5 Hz (60, 75, 90, 120, 165 and 240 exactly), from 45 (bvhecctrl's slowest step) to 240 */
export const jumpRate = (fps: number): number => (Number.isFinite(fps) ? Math.min(240, Math.max(45, Math.round(fps / 5) * 5)) : 60);

/** Ground speed taken into the air from `speed`: all of a walk, `carry` of the rest */
export const jumpKeep = (speed: number, walk: number = PLAYER_MOTION.walk): number => (speed > walk ? walk + (speed - walk) * JUMP.carry : Math.max(0, speed));

/** A jump at a frame rate (`jumpRate`): the launch speed for JUMP.height, and how much to stretch the ground speed taken along so the
 *  hop lands as far away as at 60 Hz (a quicker screen spends a little less time in the air) */
const tuned = new Map<number, { vel: number; stretch: number }>();
export function jumpFor(hz: number): { vel: number; stretch: number } {
  const rate = jumpRate(hz);
  let t = tuned.get(rate);
  if (!t) {
    const vel = jumpVelFor(1 / rate);
    t = { vel, stretch: jumpArc(1 / 60, jumpVelFor(1 / 60)).air / jumpArc(1 / rate, vel).air };
    tuned.set(rate, t);
  }
  return t;
}
