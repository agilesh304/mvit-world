import { RIVAL_SPOT, RIVAL_YAW } from '../world/penBench';

/** The friend at the Pen Fight Arena sees people from here: the plaza, the deck and the arrival point of APJ Space are inside */
export const GREET_REACH = 17;
/** The gate road runs behind the compound wall. Nobody is called over through it */
const WALL_Z = 12.4;
const WAVE = { on: 2.4, off: 1.5 };

/** Should the friend at the bench call out to someone who stands here? */
export const isGreeted = (x: number, z: number): boolean => z < WALL_Z && Math.hypot(x - RIVAL_SPOT[0], z - RIVAL_SPOT[2]) < GREET_REACH;

const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Turns the friend at the bench towards whoever comes near and has them wave every few seconds. No three.js: driven once a frame */
export class Greeter {
  yaw = RIVAL_YAW;
  /** 0 arm down .. 1 waving */
  wave = 0;
  private clock = 0;

  update(dt: number, player: { x: number; z: number } | null, calm = false): void {
    const step = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
    const near = player !== null && isGreeted(player.x, player.z);
    this.clock = near ? this.clock + step : 0;
    const beckon = near && (calm || this.clock % (WAVE.on + WAVE.off) < WAVE.on);
    this.wave += ((beckon ? 1 : 0) - this.wave) * (1 - Math.exp(-7 * step));
    const goal = near ? Math.atan2(player.x - RIVAL_SPOT[0], player.z - RIVAL_SPOT[2]) : RIVAL_YAW;
    this.yaw += turnTo(this.yaw, goal) * (1 - Math.exp(-5 * step));
  }
}
