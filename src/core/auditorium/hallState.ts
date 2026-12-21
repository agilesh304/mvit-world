import { createStore } from '../activities/store';
import type { HallView } from './hallLayout';
import type { ActId, Grade } from './hypeRules';

/** Choices handed to the session (`start(auditorium, options)`), kept in `session.memory` */
export interface HallOptions {
  highDetail: boolean;
  touch: boolean;
  /** the press day: the acts' cues are the same for everyone on it */
  day: string;
}

/** Where the camera is: the back of the hall, on the stage, or in a seat */
export const hallView = createStore<HallView>('door');
/** True once the hall is mounted and the camera stands in it: the curtain opens only then */
export const hallReady = createStore(false);

/**
 * The Hype Stage's HUD, as the scene last left it (on events, never every frame): `menu` (the door's choices), `pick` (the acts), `play`,
 * `card` (the scorecard). `passed` is true once any act this visit passed: leaving then pays the activity's reward (App)
 */
export interface HallHud {
  phase: 'menu' | 'pick' | 'play' | 'card';
  act: ActId | null;
  score: number;
  combo: number;
  hype: number;
  hits: number;
  cues: number;
  letter: 'S' | 'A' | 'B' | 'C' | null;
  /** this act passed, and any act this visit passed */
  won: boolean;
  passed: boolean;
  run: number;
}
export const HALL_IDLE: HallHud = { phase: 'menu', act: null, score: 0, combo: 0, hype: 0, hits: 0, cues: 0, letter: null, won: false, passed: false, run: 0 };
export const hallHud = createStore<HallHud>(HALL_IDLE);

/** The last judgement, for the pop over the lane and the lights: a new `n` every press that met a cue (or a miss) */
export const hallPulse = createStore<{ n: number; grade: Grade | 'stray'; big: boolean }>({ n: 0, grade: 'stray', big: false });

/**
 * The run's clock as the scene last stepped it: the overlay draws the lane from it, and a press between frames is timed from it
 * (`at + (now - stamp)`). Plain module state, written every frame
 */
export const hallClock = { t: 0, stamp: 0, running: false };

/** What the overlay asks of the scene and of App */
export const hallActs: {
  pick: (act: ActId) => void;
  press: () => void;
  encore: () => void;
  view: (v: HallView) => void;
  leave: () => void;
} = { pick: () => {}, press: () => {}, encore: () => {}, view: () => {}, leave: () => {} };
