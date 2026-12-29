import { createStore } from '../activities/store';
import type { RideGround } from '../ride/rideGround';
import type { PlaceId } from './route';

/**
 * Past the gate, as much of it as the campus has to know: the road's ground once its chunk is loaded (HighwayLayer.tsx puts it here; until then the gate is
 * shut, for riders too), whether the player is out on it, and what the HUD says out there. In the main chunk and next to nothing; the road itself never is
 */
export interface OutGround extends RideGround {
  /** how far inside the edge of the ridden country a place is; less than nothing: outside it */
  room(x: number, z: number): number;
}
export const outside: {
  ground: OutGround | null;
  /** the player's wheels are past the gate */
  out: boolean;
} = { ground: null, out: false };

export interface RunState {
  /** the next place on the way and how far off it is, metres; past the finish: null, and the way back */
  next: PlaceId | null;
  metres: number;
  /** where the road goes from here, degrees as a dial has them: 0 straight on, 90 to the right */
  turn: number;
  /** seconds since the gate, tenths; NaN on the way back or once it is told */
  time: number;
  best: number;
  /** close passes one after another, and for how long they still count, 0..1 */
  chain: number;
  holds: number;
  /** in the calm behind something big */
  slip: boolean;
  /** the finish: how long it took, and whether that is the best yet */
  done: { seconds: number; newBest: boolean; near: number; top: number } | null;
}
/** What the HUD shows while out; null inside the gate */
export const runHud = createStore<RunState | null>(null);
/** The roads out there as the minimap draws them (SVG paths on the campus's own plan), and the finish; there while the road is laid */
export const outPlan = createStore<{ highway: string; lanes: string; finish: readonly [number, number] } | null>(null);
/** Whether the player is out: 1 past the gate, 2 so far that nothing of the campus is to be seen. App lets it rest */
export const outNow = createStore<0 | 1 | 2>(0);

const BEST = 'mvit_world_highway_best';
export function loadHighwayBest(): number {
  try {
    const n = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(BEST) : 0);
    return Number.isFinite(n) && n > 20 && n < 36000 ? n : 0;
  } catch {
    return 0;
  }
}
export function saveHighwayBest(seconds: number): boolean {
  const was = loadHighwayBest();
  if (!(seconds > 20) || (was && seconds >= was)) return false;
  try {
    localStorage.setItem(BEST, String(Math.round(seconds * 10) / 10));
  } catch {
    // private mode: it was still the best
  }
  return true;
}
