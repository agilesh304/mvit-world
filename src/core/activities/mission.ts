import type { TwoVoices } from '../data/types';
import type { LossReason } from './types';

/** Rules of a timed errand, without React or three.js, so `npm run verify` can play one from start to finish */
export interface MissionStep {
  id: string;
  objective: TwoVoices;
  /** A student, followed wherever they walk, or a fixed spot */
  target: { npcId: string } | { at: [number, number] };
  /** How close counts as there */
  reach?: number;
  /** What happens on arrival */
  arrived?: { title: TwoVoices; body: TwoVoices };
  /** Something to find: no beacon, no arrow and no dot on the map. The objective is the only hint (and whatever the scene draws there) */
  hidden?: boolean;
}

export interface MissionSpec {
  seconds: number;
  steps: MissionStep[];
}

export interface MissionRun {
  step: number;
  elapsed: number;
  phase: 'running' | 'won' | 'lost';
  reason?: LossReason;
}

export const DEFAULT_REACH = 3.2;
/** The controller never simulates more than this per frame. The clock follows it, so a slow phone gets the same distance per second */
export const MAX_FRAME = 1 / 45;

export const newRun = (): MissionRun => ({ step: 0, elapsed: 0, phase: 'running' });

/** One of `count` routes, never the one played last time (`last`, or -1). `r` is a number in 0..1 */
export function nextRoute(count: number, last: number, r: number): number {
  if (count <= 1) return 0;
  const u = Math.max(0, Math.min(0.999999, Number.isFinite(r) ? r : 0));
  if (!(last >= 0 && last < count)) return Math.floor(u * count); // a first run: any of them
  const pick = Math.floor(u * (count - 1));
  return pick >= last ? pick + 1 : pick;
}

const LAST_ROUTE = 'mvit-last-route';
const lastRoutes: Record<string, number> = {};
/** Picks the route of a new run of an errand and remembers it on this device, so the next run goes somewhere else */
export function pickRoute(id: string, count: number): number {
  let last = lastRoutes[id] ?? -1;
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_ROUTE) ?? '{}') as Record<string, unknown>;
    if (last < 0 && typeof saved[id] === 'number') last = saved[id] as number;
  } catch {
    // private browsing: this visit remembers it
  }
  const route = nextRoute(count, last, Math.random());
  lastRoutes[id] = route;
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_ROUTE) ?? '{}') as Record<string, unknown>;
    localStorage.setItem(LAST_ROUTE, JSON.stringify({ ...saved, [id]: route }));
  } catch {
    // as above
  }
  return route;
}

type Spot = { x: number; z: number };

/** Moves the clock and checks the current step. Changes `run` in place and returns the step completed in this frame, if any */
export function advanceRun(spec: MissionSpec, run: MissionRun, delta: number, player: Spot, target: Spot | null): MissionStep | null {
  if (run.phase !== 'running') return null;
  run.elapsed += Math.min(MAX_FRAME, Math.max(0, Number.isFinite(delta) ? delta : 0));
  const step = spec.steps[run.step];
  if (target && Math.hypot(target.x - player.x, target.z - player.z) <= (step.reach ?? DEFAULT_REACH)) {
    run.step++;
    if (run.step >= spec.steps.length) run.phase = 'won';
    return step;
  }
  if (run.elapsed >= spec.seconds) {
    run.phase = 'lost';
    run.reason = 'time';
  }
  return null;
}
