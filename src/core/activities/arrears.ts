import { DESK_SPOT, HEIGHTS } from '../world/build/mainBlock/lobbyPlan';
import { units } from '../world/build/mainBlock/footprint';
import type { LossReason } from './types';

/**
 * Arrear Clearance: five arrear slips lie about the campus, in any order; with all five in hand, the shredder at the Main Block's reception
 * makes the year clean. PT Sir is on his rounds all the while: caught, and he puts the last slip back where it lay. Pure rules, so
 * `npm run verify` can run one from start to finish
 */
export const ARREARS_ID = 'arrear-clearance';
export const ARREARS = { slips: 5, seconds: 300, reach: 2, shredReach: 2.2, /** caught with empty hands: this many seconds of advice */ advice: 10 } as const;

/** What the slips are for: the words are the dictionary's (`arrears.slips`) */
export const SLIP_IDS = ['record', 'lab', 'sign', 'library', 'assignment', 'od', 'xerox', 'viva'] as const;
export type SlipId = (typeof SLIP_IDS)[number];

/** Where they may lie: open ground, each on a way people really walk (verify checks it) */
export const SLIP_PLACES = {
  courtyard: [5.8, 5.6],
  apj: [24.6, -4.6],
  gate: [-3.4, 14.6],
  gazebo: [-23, 11],
  park: [4.6, 30],
  parking: [-41.2, -30],
  avenue: [9, -61.4],
  canteen: [4.6, -70.2],
  pond: [-3.4, -90.6],
  busyard: [22, -104.5],
} as const satisfies Record<string, readonly [number, number]>;
export type SlipPlace = keyof typeof SLIP_PLACES;
/** A run hides them in one of these sets, never the same one twice in a row */
export const SLIP_SETS: ReadonlyArray<readonly SlipPlace[]> = [
  ['courtyard', 'apj', 'gate', 'park', 'gazebo'],
  ['courtyard', 'gazebo', 'parking', 'gate', 'apj'],
  ['apj', 'avenue', 'canteen', 'pond', 'courtyard'],
  ['gate', 'park', 'apj', 'avenue', 'busyard'],
];
export const SHREDDER = { x: DESK_SPOT.x, z: DESK_SPOT.z, y: units(HEIGHTS.floor) } as const;

export interface Slip {
  id: SlipId;
  x: number;
  z: number;
}
export interface ArrearsRun {
  slips: Slip[];
  /** the slips in hand, in the order they were found */
  held: number[];
  elapsed: number;
  phase: 'hunt' | 'shred' | 'won' | 'lost';
  reason?: LossReason;
  caught: number;
}

/** A run over one set of places, the slips dealt at random */
export function newArrears(set: number, random: () => number = Math.random): ArrearsRun {
  const deck: SlipId[] = [...SLIP_IDS];
  const places = SLIP_SETS[((set % SLIP_SETS.length) + SLIP_SETS.length) % SLIP_SETS.length];
  return {
    slips: places.map((p) => ({ id: deck.splice(Math.min(deck.length - 1, Math.floor(random() * deck.length)), 1)[0], x: SLIP_PLACES[p][0], z: SLIP_PLACES[p][1] })),
    held: [],
    elapsed: 0,
    phase: 'hunt',
    caught: 0,
  };
}

type Spot = { x: number; z: number };
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where to go: the nearest slip still lying about, or the shredder */
export function arrearsTarget(run: ArrearsRun, player: Spot): Spot | null {
  if (run.phase === 'shred') return SHREDDER;
  if (run.phase !== 'hunt') return null;
  return run.slips.filter((_, i) => !run.held.includes(i)).reduce<Spot | null>((best, s) => (!best || far(s, player) < far(best, player) ? s : best), null);
}

/** Moves the clock and looks at what the player has reached. Changes `run` in place; a slip's index, or that it is over */
export function advanceArrears(run: ArrearsRun, dt: number, player: Spot): { type: 'slip'; i: number } | { type: 'won' } | { type: 'lost' } | null {
  if (run.phase !== 'hunt' && run.phase !== 'shred') return null;
  run.elapsed += Math.max(0, Number.isFinite(dt) ? dt : 0);
  if (run.phase === 'shred') {
    if (far(SHREDDER, player) <= ARREARS.shredReach) {
      run.phase = 'won';
      return { type: 'won' };
    }
  } else {
    const i = run.slips.findIndex((s, k) => !run.held.includes(k) && far(s, player) <= ARREARS.reach);
    if (i >= 0) {
      run.held.push(i);
      if (run.held.length === run.slips.length) run.phase = 'shred';
      return { type: 'slip', i };
    }
  }
  if (run.elapsed >= ARREARS.seconds) {
    run.phase = 'lost';
    run.reason = 'time';
    return { type: 'lost' };
  }
  return null;
}

/** PT Sir has caught the player: the last slip goes back where it lay (its index); with none in hand, his advice takes a while (null) */
export function arrearsCaught(run: ArrearsRun): number | null {
  if (run.phase !== 'hunt' && run.phase !== 'shred') return null;
  run.caught++;
  const i = run.held.pop();
  if (i === undefined) {
    run.elapsed += ARREARS.advice;
    return null;
  }
  run.phase = 'hunt';
  return i;
}
