import { PLAYER_MOTION } from './motion';

/** Seconds the camera stays where the player put it, counted from letting go */
export const LOOK_HOLD = 0.85;
/** After that the follow returns over this long, and only while the player steers */
const EASE_BACK = 0.7;
/** Radians per second of swing for each radian the steering points off straight ahead: A or D alone (90 degrees) swings at the top rate */
const GAIN = 1.9;
/** Fastest swing in radians per second, walking and running. At a run a full turn of the stick runs a circle of about 4 units */
const SWING = { walk: 2.0, run: 2.7 };
/** Steering less than this off straight ahead is a thumb that is not quite centred (sine of 7 degrees) */
const DEAD = 0.12;
/** How quickly the swing builds up and dies away. It coasts briefly after a key is let go, so a tap turns the view a little */
const RISE = 7;
const FALL = 6;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export interface Steering {
  /** stick or keys: x right, y forward, length 0..1 */
  x: number;
  y: number;
  /** units per second the body really moves: pushing against a wall turns nothing */
  speed: number;
  /** a finger or the mouse is turning the camera right now */
  looking: boolean;
  /** 0 = off, 1 = third person */
  strength: number;
}

/**
 * Keeps the follow camera behind a player who steers, in the manner of open-world games: A or D (or the stick to a side) turns the view
 * with you, and steering halfway (W with D) turns it half as fast, like steering a bicycle. One thumb is enough to walk round a corner.
 * - straight ahead and straight back turn nothing, so backing away from a wall never whips the camera round
 * - a hand on the camera always wins, and keeps it for LOOK_HOLD seconds; then the follow eases back in
 */
export class TurnFollow {
  private rate = 0;
  private hold = 0;
  private trust = 1;

  /** The player has just turned the camera by hand */
  look(): void {
    this.hold = LOOK_HOLD;
    this.trust = 0;
    this.rate = 0;
  }

  get paused(): boolean {
    return this.hold > 0;
  }

  /** Change of heading for this frame. The heading grows to the left, so steering right gives a negative number */
  update(dt: number, { x, y, speed, looking, strength }: Steering): number {
    if (!(dt > 0) || ![x, y, speed, strength].every(Number.isFinite)) return 0;
    if (looking && this.hold > 0) {
      this.hold = LOOK_HOLD; // still in the hand
      return 0;
    }
    if (this.hold > 0) {
      this.hold = Math.max(0, this.hold - dt);
      return 0;
    }
    const push = Math.hypot(x, y);
    let goal = 0;
    if (push > 0.15 && strength > 0) {
      const side = x / push;
      const ahead = y / push;
      // the angle off straight ahead, up to a right angle; backing up fades it out
      const off = Math.min(Math.PI / 2, Math.abs(Math.atan2(x, y)));
      const steer = Math.sign(side) * smooth(DEAD, DEAD + 0.15, Math.abs(side)) * smooth(-0.9, -0.1, ahead);
      const top = SWING.walk + (SWING.run - SWING.walk) * clamp01((speed - PLAYER_MOTION.walk) / (PLAYER_MOTION.run - PLAYER_MOTION.walk));
      const moving = smooth(0.3, 2.2, speed);
      if (steer) this.trust = Math.min(1, this.trust + dt / EASE_BACK);
      goal = steer * Math.min(top, GAIN * off) * moving * Math.min(1, push * 1.15) * strength * this.trust;
    }
    this.rate += (goal - this.rate) * (1 - Math.exp(-(Math.abs(goal) > Math.abs(this.rate) ? RISE : FALL) * dt));
    if (Math.abs(this.rate) < 1e-4) this.rate = 0;
    return -this.rate * dt;
  }
}
