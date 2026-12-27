import { createStore } from '../activities/store';
import { DRIVE_SPECS, type FallWhy, type MountId } from './drive';
import type { RideInput, RideRank, RideVehicleId, TrafficKind } from './rideRules';
import type { Cue, StationId } from './roads';

/** Set once the ride's chunk is loaded and its first picture placed, so App knows when to open the curtain; false again when it is gone */
export const rideReady = createStore(false);

/** Where the ride is, for Player (the body waits under it, so the campus's detail follows) and the season's shadow square */
export const rideLive = { on: false, x: 0, z: 0, yaw: 0 };

export type RideStage = 'pick' | 'ready' | 'ride' | 'over';
export type RideView = 'first' | 'chase';
export interface RideHudState {
  stage: RideStage;
  vehicle: RideVehicleId;
  view: RideView;
  /** seconds to the bell, one decimal */
  left: number;
  goal: { station: StationId; errand: number; metres: number } | null;
  /** what the arrow says: a turn and how far off, the way back to the road, or there */
  cue: Cue;
  /** going nowhere with the throttle open: the way back to the road is offered */
  stuck: boolean;
  mult: number;
  chain: number;
  /** how long the chain still holds, 0..1 */
  holds: number;
  boost: number;
  boosting: boolean;
  score: number;
  goals: number;
  /** km/h, as the dial would say */
  speed: number;
  best: number;
  result: RideResult | null;
}
export interface RideResult {
  score: number;
  goals: number;
  near: number;
  bestMult: number;
  seconds: number;
  rank: RideRank;
  newBest: boolean;
  /** coins this ride earned; 0 once the day's paid ride is done */
  paid: number;
}
export const RIDE_IDLE: RideHudState = { stage: 'pick', vehicle: 'scooter', view: 'first', left: 0, goal: null, cue: { kind: 'straight', metres: 0, angle: 0 }, stuck: false, mult: 1, chain: 0, holds: 0, boost: 0, boosting: false, score: 0, goals: 0, speed: 0, best: 0, result: null };
export const rideHud = createStore<RideHudState>(RIDE_IDLE);

/** What just happened, for the plates over the road; `id` its own, `at` when (performance.now) */
export type RideCall = { id: number; at: number } & RideNews;
export type RideNews =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'near'; points: number; side: 1 | -1; oncoming: boolean; mult: number; tier: 0 | 1 | 2 }
  | { kind: 'mult'; mult: number }
  | { kind: 'goal'; station: StationId; errand: number; seconds: number; points: number }
  | { kind: 'bump'; vehicle: TrafficKind }
  | { kind: 'wall' }
  /** off the ground: what it earned, or (0, nobody counting) how long it lasted */
  | { kind: 'air'; points: number; seconds?: number }
  /** gone over, and back on: `line` picks which of the lines is said */
  | { kind: 'fall'; why: FallWhy; line: number }
  | { kind: 'up'; line: number }
  | { kind: 'low' }
  | { kind: 'over' };
/** The last few, oldest first */
export const rideCalls = createStore<readonly RideCall[]>([]);
let calls = 0;
export function callOut(news: RideNews): void {
  rideCalls.set([...rideCalls.get().slice(-5), { ...news, id: ++calls, at: performance.now() }]);
}

/** The hands: written by the HUD's keys and touches, read by the scene each frame */
export const rideInput: RideInput = { steer: 0, gas: 0, brake: 0, boost: false, horn: 0, reset: 0 };
export function releaseRide(): void {
  rideInput.steer = 0;
  rideInput.gas = 0;
  rideInput.brake = 0;
  rideInput.boost = false;
}

/** The HUD's buttons, answered by the scene; `leave` and `free` (out onto the campus with it, nobody waiting) are App's (the curtain) */
export const rideActs = {
  start: (_vehicle: RideVehicleId) => {},
  /** looked at on the sheet: it stands there */
  choose: (_vehicle: RideVehicleId) => {},
  free: (_vehicle: RideVehicleId) => {},
  again: () => {},
  view: () => {},
  leave: () => {},
};

// ---------------------------------------------------------------- riding about the campus (MountScene.tsx, ui/ride/MountHUD.tsx)
export interface MountHudState {
  kind: MountId;
  view: RideView;
  /** km/h */
  speed: number;
  boost: number;
  boosting: boolean;
}
/** What the free ride's buttons show; null while nobody rides */
export const mountHud = createStore<MountHudState | null>(null);
export const mountActs = { view: () => {} };
/** The thumb's (or the mouse's) own look about while riding, radians: + yaw to the left, + pitch up. It comes back by itself once let go */
export const rideLook = { yaw: 0, pitch: 0, held: false };

/** The dial: a scooter flat out reads 45, its boost some 65 */
export const kmh = (v: number): number => Math.round(Math.abs(v) * 3.75);
export const dialOf = (vehicle: MountId, v: number): number => Math.abs(v) / (DRIVE_SPECS[vehicle].boost * 1.12);

// ---------------------------------------------------------------- kept on the device
const BEST = 'mvit_world_ride_best';
const PREFS = 'mvit_world_ride_prefs';
export function loadRideBest(): number {
  try {
    const n = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(BEST) : 0);
    return Number.isFinite(n) && n > 0 ? Math.min(9999999, Math.floor(n)) : 0;
  } catch {
    return 0;
  }
}
export function saveRideBest(score: number): void {
  try {
    if (Number.isFinite(score) && score > loadRideBest()) localStorage.setItem(BEST, String(Math.floor(score)));
  } catch {
    // private mode: the best lasts the visit
  }
}
export function loadRidePrefs(): { vehicle: RideVehicleId; view: RideView } {
  try {
    const p = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(PREFS)) || '{}') as Record<string, unknown>;
    return { vehicle: p.vehicle === 'auto' ? 'auto' : 'scooter', view: p.view === 'chase' ? 'chase' : 'first' };
  } catch {
    return { vehicle: 'scooter', view: 'first' };
  }
}
export function saveRidePrefs(p: { vehicle: RideVehicleId; view: RideView }): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify(p));
  } catch {
    // private mode: asked again next time
  }
}
