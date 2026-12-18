import { createStore } from '../store';
import { newRun, newStone, type Stone, type StoneRun } from './rules';

/**
 * The one stone on campus and the run it is in, shared like `livePlayer`: StoneLayer moves it, OruKalScene scores it. Module state, so
 * an Android tab resume (the Canvas remounts) keeps a run where it was.
 */
export const stoneGame: { stone: Stone; run: StoneRun | null; startedAt: number } = { stone: newStone(), run: null, startedAt: 0 };

/** A run begins: `kicks` already made (the first kick off the cross starts it) */
export function beginRun(kicks: number): void {
  stoneGame.run = newRun(kicks);
  stoneGame.startedAt = performance.now();
}

/** The player is by the stone or in a run: the Kick button shows on a phone, the K hint on a keyboard */
export const stoneNear = createStore(false);
