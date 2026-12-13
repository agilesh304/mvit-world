import type { SnackId } from './snacks';

/**
 * The snack in the player's hand, from the counter until it is eaten or given to Biscuit. One shared object, like livePlayer: App changes
 * it with the functions below (inside a tap or a key), the avatar and the dog read it every frame. `stepCarry` is pure, so verify plays it.
 *
 * - taking: reaching over the counter and bringing it in (TAKE_SECONDS), then holding
 * - eating: up to the mouth, gone at the top, the arm comes down (EAT_SECONDS)
 * - giving: down and forward to the dog, let go halfway (GIVE_SECONDS)
 */
export type CarryPhase = 'empty' | 'taking' | 'holding' | 'eating' | 'giving';

export interface CarryState {
  id: SnackId | null;
  phase: CarryPhase;
  /** seconds into the phase */
  t: number;
  /** bumped on every change, so a layer can tell a new snack from the old one */
  nonce: number;
}

export const TAKE_SECONDS = 0.6;
export const EAT_SECONDS = 0.95;
export const GIVE_SECONDS = 0.8;
/** Share of the phase at which the snack leaves the hand */
export const EAT_GONE = 0.5;
export const GIVE_GONE = 0.55;

export const carry: CarryState = { id: null, phase: 'empty', t: 0, nonce: 0 };

const set = (c: CarryState, id: SnackId | null, phase: CarryPhase) => Object.assign(c, { id, phase, t: 0, nonce: c.nonce + 1 });

/** A fresh snack from the counter. Whatever was in the hand before is replaced (App eats it first) */
export const takeSnack = (id: SnackId, c: CarryState = carry): void => void set(c, id, 'taking');
/** Starts eating what is held; false with empty hands or while the hand is busy */
export function eatHeld(c: CarryState = carry): boolean {
  if (!c.id || (c.phase !== 'holding' && c.phase !== 'taking')) return false;
  set(c, c.id, 'eating');
  return true;
}
export function giveHeld(c: CarryState = carry): boolean {
  if (!c.id || (c.phase !== 'holding' && c.phase !== 'taking')) return false;
  set(c, c.id, 'giving');
  return true;
}
/** Hands empty at once (a reload, a test) */
export const dropHeld = (c: CarryState = carry): void => void set(c, null, 'empty');

/** True while something is in the hand and free to be eaten or given */
export const holding = (c: CarryState = carry): boolean => c.id !== null && (c.phase === 'holding' || c.phase === 'taking');

/** Moves the hand on; returns the snack the moment it leaves the hand ('eaten' or 'given'), once */
export function stepCarry(c: CarryState, dt: number): { done: 'eaten' | 'given'; id: SnackId } | null {
  if (!(dt > 0) || c.phase === 'empty' || c.phase === 'holding') return null;
  const before = c.t;
  c.t += Math.min(dt, 0.25);
  if (c.phase === 'taking') {
    if (c.t >= TAKE_SECONDS) Object.assign(c, { phase: 'holding', t: 0 });
    return null;
  }
  const total = c.phase === 'eating' ? EAT_SECONDS : GIVE_SECONDS;
  const gone = total * (c.phase === 'eating' ? EAT_GONE : GIVE_GONE);
  const id = c.id;
  const done = c.phase === 'eating' ? 'eaten' : 'given';
  if (c.t >= total) Object.assign(c, { id: null, phase: 'empty', t: 0 });
  return before < gone && c.t >= gone && id ? { done, id } : null;
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * Where the right arm is, as one number the avatar shader reads (avatarMesh.ts, `carryArm`): 0 = the arm swings as usual, 1 = forearm up,
 * holding; 1..2 = on the way to the mouth (2 = at the mouth); 2.5..3.5 = held out low in front (3.5 = offered). And whether the snack shows.
 */
export function carryPose(c: CarryState): { arm: number; shown: boolean } {
  switch (c.phase) {
    case 'empty':
      return { arm: 0, shown: false };
    case 'holding':
      return { arm: 1, shown: true };
    case 'taking': {
      // out over the counter first, then in to the chest
      const k = c.t / TAKE_SECONDS;
      return k < 0.45 ? { arm: 2.5 + smooth(k / 0.45), shown: k > 0.25 } : { arm: 2.5 + 1 - smooth((k - 0.45) / 0.55), shown: true };
    }
    case 'eating': {
      const k = c.t / EAT_SECONDS;
      if (k < EAT_GONE) return { arm: 1 + smooth(k / EAT_GONE), shown: true };
      return { arm: Math.max(0, 2 - 2 * smooth((k - EAT_GONE) / (1 - EAT_GONE))), shown: false };
    }
    case 'giving': {
      const k = c.t / GIVE_SECONDS;
      if (k < GIVE_GONE) return { arm: 2.5 + smooth(k / GIVE_GONE), shown: true };
      // back to holding height (3.5 to 2.5), then down from 1 to 0: never through the mouth segment
      const back = (k - GIVE_GONE) / (1 - GIVE_GONE);
      return { arm: back < 0.5 ? 3.5 - smooth(back * 2) : 1 - smooth(back * 2 - 1), shown: false };
    }
  }
}
