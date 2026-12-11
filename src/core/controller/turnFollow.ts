/** Seconds the camera stays where the player put it, counted from letting go */
export const LOOK_HOLD = 1.75;
/** After that the follow returns over this long, and only while the player steers */
const EASE_BACK = 0.8;
/** Fastest swing in radians per second, walking and running. At 10.2 units/s a full turn of the stick runs a circle of about 5 units */
const SWING = { walk: 1.35, run: 2.05 };
const WALK = 5.6;
const RUN = 10.2;
/** Steering less than this off straight ahead is a thumb that is not quite centred (sine of 7 degrees) */
const DEAD = 0.12;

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
 * Swings the camera behind a player who turns while moving, so that one thumb is enough to walk round a corner.
 * - straight ahead and straight back turn nothing, so backing away from a wall never whips the camera round
 * - a hand on the camera always wins, and keeps it for LOOK_HOLD seconds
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
      const steer = Math.sign(side) * smooth(DEAD, 1, Math.abs(side)) * smooth(-0.9, -0.1, ahead);
      const pace = speed < WALK ? SWING.walk * smooth(0.4, WALK * 0.7, speed) : SWING.walk + (SWING.run - SWING.walk) * clamp01((speed - WALK) / (RUN - WALK));
      if (steer) this.trust = Math.min(1, this.trust + dt / EASE_BACK);
      goal = steer * pace * Math.min(1, push * 1.15) * strength * this.trust;
    }
    // Builds up gently, so tapping a key does not swing the view, and lets go quickly
    this.rate += (goal - this.rate) * (1 - Math.exp(-(Math.abs(goal) > Math.abs(this.rate) ? 4.5 : 9) * dt));
    if (Math.abs(this.rate) < 1e-4) this.rate = 0;
    return -this.rate * dt;
  }
}
