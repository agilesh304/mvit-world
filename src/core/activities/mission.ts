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
