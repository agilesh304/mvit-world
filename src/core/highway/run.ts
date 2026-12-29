import type { MountNews } from '../world/bicycle';
import { loadHighwayBest, saveHighwayBest, type RunState } from './outside';
import { LEGS, PER_METRE, PLACES, ROAD, TOTAL, along, placeOnWay, wayAt, type PlaceId } from './route';

/** One time out, from the moment the wheels are past the gate: the clock to Thiruvandarkoil, what comes next, what was passed. Pure but for the best, which stays on the device */
export interface Run {
  seconds: number;
  /** which way the road goes, in RunState's degrees */
  turn: number;
  /** units from the gate, and the furthest yet */
  at: number;
  far: number;
  told: number;
  near: number;
  top: number;
  done: RunState['done'];
  /** seconds the card has been up */
  shown: number;
  best: number;
  /** it began at the gate, not somewhere along the road (a test link): only such a ride can be a best */
  fair: boolean | null;
}
/** How long the card at the finish stays */
export const CARD = 11;
export const startRun = (): Run => ({ turn: 0, seconds: 0, at: 0, far: 0, told: 0, near: 0, top: 0, done: null, shown: 0, best: loadHighwayBest(), fair: null });

const _ahead = { x: 0, z: 0 };
export function stepRun(r: Run, me: { x: number; z: number; speed: number; yaw?: number }, dt: number, news: MountNews[]): void {
  r.at = wayAt(me.x, me.z);
  // a good second ahead: the arrow says it while there is still time to brake
  // on the highway straight on from where one is, whichever of its sides that is
  const beside = r.at > LEGS.service + 20 ? along(me.x, me.z).d : undefined;
  const p = placeOnWay(Math.min(TOTAL, r.at + 13 + Math.abs(me.speed) * 0.9), _ahead, beside && Math.max(-ROAD.town, Math.min(ROAD.town, beside)));
  const left = Math.atan2(p.x - me.x, p.z - me.z) - (me.yaw ?? 0);
  r.turn = Math.round((-Math.atan2(Math.sin(left), Math.cos(left)) * 180) / Math.PI / 5) * 5 + 0;
  // the hairpin onto the highway: said early, and as the sharp left it is, till the nose has come round
  const off = LEGS.service - r.at;
  if (off > 0 && off < 26 + Math.abs(me.speed) * 1.5 && Math.cos(me.yaw ?? 0) < 0.3) r.turn = -135;
  r.fair ??= r.at < 80;
  r.far = Math.max(r.far, r.at);
  r.top = Math.max(r.top, Math.abs(me.speed));
  if (r.done) {
    r.shown += dt;
    return;
  }
  r.seconds += dt;
  // each place is said once, as one comes to it (the last is the finish)
  while (r.told < PLACES.length && r.at >= PLACES[r.told].at - (r.told < PLACES.length - 1 ? 0 : 0.5)) {
    const { id } = PLACES[r.told++];
    if (r.told < PLACES.length) news.push({ kind: 'place', id });
    else {
      const seconds = Math.round(r.seconds * 10) / 10;
      r.done = { seconds, newBest: r.fair && saveHighwayBest(seconds), near: r.near, top: r.top };
      r.best = loadHighwayBest() || seconds;
      news.push({ kind: 'finish' });
    }
  }
}
/** What the HUD says of it */
export function runState(r: Run, chain: number, holds: number, slip: boolean): RunState {
  const next: PlaceId | null = r.done ? null : PLACES[Math.min(r.told, PLACES.length - 1)].id;
  const to = next ? PLACES.find((p) => p.id === next)!.at : 0;
  return {
    next, turn: r.turn, metres: Math.max(0, Math.round(Math.abs(to - r.at) / PER_METRE / 10) * 10), time: r.done ? NaN : Math.floor(r.seconds), best: r.best, chain, holds: Math.round(holds * 20) / 20, slip,
    done: r.done && r.shown < CARD ? r.done : null,
  };
}
