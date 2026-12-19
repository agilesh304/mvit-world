import { createStore } from '../activities/store';
import type { Pose } from './classroomLayout';
import type { ClassView } from './framing';

/** Choices handed to the session (`start(classroom, options)`), kept in `session.memory` so a Canvas remount keeps them */
export interface ClassOptions {
  highDetail: boolean;
  /** the touch kit is on (a phone or `?touch=1`): the framing keeps the thumbs' corners free */
  touch: boolean;
  /** the player's shirt colour and ID lanyard: the hero at the back bench is dressed as they are */
  shirt?: string;
  lanyard?: boolean;
  /** the player's department: the Digital Board opens on its Concept of the Day (a Visitor's opens on CSE) */
  dept?: string;
}

/** Where the classroom's camera is: the door (two choices and Leave), the Digital Board, or the back bench */
export const classView = createStore<ClassView>('door');
/** The pose at the back bench (Last Bench Dodge's lean and duck); the bench's camera follows it */
export const classPose = createStore<Pose>('up');
/** True once the room is mounted and the camera stands in it: the curtain opens only then */
export const classReady = createStore(false);
/** The camera has (nearly) arrived at the view's shot: a card over the room fades in only then, never mid-glide */
export const classSettled = createStore(false);

/** What the overlay asks of App: leaving goes through the curtain (set up by App) */
export const classActs: { leave: () => void } = { leave: () => {} };

/**
 * Last Bench Dodge's HUD, as the scene last left it (it changes on an event, never every frame): `idle` before a run (or away from the
 * bench), then `play`, `out` through the knockout and `card` once the scorecard is up
 */
export interface DodgeHud {
  phase: 'idle' | 'play' | 'out' | 'card';
  score: number;
  /** the score's last change came from a near miss (for the pop) */
  close: number;
  wave: number;
  unlocked: boolean;
  charges: number;
  /** the notebook is up */
  cover: boolean;
  blocks: number;
  /** the run's best before this one, and whether this one beat it */
  best: number;
  newBest: boolean;
  /** a run's number: a new run re-keys the HUD's animations */
  run: number;
}
export const DODGE_IDLE: DodgeHud = { phase: 'idle', score: 0, close: 0, wave: 0, unlocked: false, charges: 0, cover: false, blocks: 0, best: 0, newBest: false, run: 0 };
export const dodgeHud = createStore<DodgeHud>(DODGE_IDLE);

/** What the player holds: written by the keys and the touch kit, read by the scene every frame. `cover` counts presses */
export const dodgeInput = { left: false, right: false, duck: false, side: 'left' as 'left' | 'right', cover: 0 };
export function releaseDodgeInput(): void {
  dodgeInput.left = dodgeInput.right = dodgeInput.duck = false;
}
/** The scene's answers to the HUD: a new run (Retry) */
export const dodgeActs: { retry: () => void } = { retry: () => {} };
/** The knockout's camera has the screen (the bench going over) */
export const classKnock = createStore(false);
