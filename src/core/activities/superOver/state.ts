import { createStore } from '../store';
import type { Outcome, Shot } from './rules';

/** The Super Over's HUD as the scene last left it (on events, never every frame) */
export interface OverHud {
  phase: 'ready' | 'bowling' | 'result' | 'done';
  target: number;
  runs: number;
  wickets: number;
  /** the balls bowled so far, oldest first */
  results: Outcome[];
  /** the over this visit: 1, 2, … */
  try: number;
  /** any over this visit was won: leaving pays the reward once */
  wonAny: boolean;
}
export const OVER_IDLE: OverHud = { phase: 'ready', target: 0, runs: 0, wickets: 0, results: [], try: 0, wonAny: false };
export const overHud = createStore<OverHud>(OVER_IDLE);

/** The ball on screen, projected by the scene every frame for the overlay's canvas: CSS pixels, radius in pixels */
export const ballScreen = { on: false, x: 0, y: 0, r: 0, shadowY: 0 };

/** What the overlay asks of the scene */
export const overActs: { swing: (shot: Shot) => void; again: () => void } = { swing: () => {}, again: () => {} };
