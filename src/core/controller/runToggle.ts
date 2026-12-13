import { createStore } from '../activities/store';

/**
 * The desktop run switch: R or the Walk / Run pill on the HUD keeps the player running without holding Shift (Shift still runs while held).
 * Shared like `thumbStick`: the HUD flips it, Player.tsx reads it every frame. It lasts for the visit.
 */
export const runLock = createStore<boolean>(false);

export function toggleRun(): void {
  runLock.set(!runLock.get());
}

/** Running this frame: Shift held, or the switch on */
export const runsByKey = (shiftHeld: boolean): boolean => shiftHeld || runLock.get();
