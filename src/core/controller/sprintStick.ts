import { createStore } from '../activities/store';

/** All in CSS pixels from the middle of the ring. The ring itself has a radius of 47 */
export const STICK = {
  /** A resting thumb moves nobody */
  dead: 6,
  /** Full walking speed, just inside the ring */
  walk: 40,
  /** Past the ring and upwards the player runs. It ends a little further in, so a trembling thumb does not flicker */
  runFrom: 52,
  runUntil: 46,
  /** Let go this high above the middle and the run locks */
  lockFrom: 74,
  lockUntil: 67,
  /** Where the lock sign is drawn */
  lockSign: 88,
};
const cosDeg = (d: number) => Math.cos((d * Math.PI) / 180);
/** How far from straight up still counts as "forward", to begin and to go on */
const RUN_CONE = { from: cosDeg(50), until: cosDeg(62) };
const LOCK_CONE = { from: cosDeg(32), until: cosDeg(40) };

/** `armed`: letting go now locks the run */
export type StickPhase = 'idle' | 'walk' | 'run' | 'armed' | 'locked';

/** Thumb stick that walks inside its ring, runs past the upper edge, and keeps running when let go on the lock sign */
export class SprintStick {
  /** x right, y forward, length 0..1 */
  x = 0;
  y = 0;
  /** The finger on the stick */
  pointer: number | null = null;
  readonly phase = createStore<StickPhase>('idle');
  /** The touch that ended a locked run: it has to come back into the ring before it may run again */
  private spent = false;

  get run(): boolean {
    return this.phase.get() !== 'idle' && this.phase.get() !== 'walk';
  }
  get locked(): boolean {
    return this.phase.get() === 'locked';
  }

  /** dx to the right, dy downwards, as on the screen. False when another finger already holds the stick */
  down(pointer: number, dx: number, dy: number): boolean {
    if (this.pointer !== null) return false;
    const ended = this.locked;
    this.release();
    this.spent = ended;
    this.pointer = pointer;
    this.move(pointer, dx, dy);
    return true;
  }

  move(pointer: number, dx: number, dy: number): void {
    if (pointer !== this.pointer || !Number.isFinite(dx + dy)) return;
    const dist = Math.hypot(dx, dy);
    if (dist <= STICK.dead) {
      this.spent = false;
      this.x = this.y = 0;
      this.phase.set('idle');
      return;
    }
    const push = Math.min(1, (dist - STICK.dead) / (STICK.walk - STICK.dead));
    this.x = (dx / dist) * push;
    this.y = (-dy / dist) * push;
    if (dist <= STICK.runUntil) this.spent = false;

    const up = -dy / dist;
    const was = this.phase.get();
    const ran = was === 'run' || was === 'armed';
    const runs = !this.spent && dist >= (ran ? STICK.runUntil : STICK.runFrom) && up >= (ran ? RUN_CONE.until : RUN_CONE.from);
    const armed = runs && -dy >= (was === 'armed' ? STICK.lockUntil : STICK.lockFrom) && up >= (was === 'armed' ? LOCK_CONE.until : LOCK_CONE.from);
    this.phase.set(armed ? 'armed' : runs ? 'run' : 'walk');
  }

  /** The finger is lifted. Only this can lock: a finger the system takes away calls release() */
  up(pointer: number): void {
    if (pointer !== this.pointer) return;
    if (this.phase.get() !== 'armed') return this.release();
    this.pointer = null;
    this.x = 0;
    this.y = 1;
    this.phase.set('locked');
  }

  /** Stand still, whatever the stick was doing. A finger still on it counts for nothing until it touches again */
  release(): void {
    this.pointer = null;
    this.spent = false;
    this.x = this.y = 0;
    this.phase.set('idle');
  }
}

/** The stick on the screen. Anything that takes the player's attention calls `thumbStick.release()` */
export const thumbStick = new SprintStick();

const PACE_STEPS = 10;
/**
 * Share of the full walking speed for a push of 0..1, from a stroll up. The controller only knows directions, so the
 * speed limit follows the thumb, in steps: every change renders the player once
 */
export const walkPace = (push: number): number => (Number.isFinite(push) ? Math.round((0.3 + 0.7 * Math.min(1, Math.max(0, push))) * PACE_STEPS) / PACE_STEPS : 1);
