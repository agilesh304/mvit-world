import { SIDE, buildRoute, newRoutePoint, pointAt, throughGate, type Route, type StationId } from './route';

/**
 * The Campus Ride as numbers: no three.js scene, no React, so the page and `npm run verify` play the very same ride.
 *
 * 8:25 in the morning, the bell at 8:30. You ride a scooter or an auto along the campus roads (route.ts), one goal after the other: attendance at
 * the Main Gate, a run to the canteen, a friend at the Arch Gate. Every goal reached holds the bell back a few seconds. In between is the traffic:
 * passing close scores (75, 100, 125) and builds a chain that multiplies everything, and fills the boost. A bump hurts nobody: it costs
 * seconds, speed and the chain. The bell ends the ride.
 */
export type RideVehicleId = 'scooter' | 'auto';
export interface RideVehicle {
  /** units per second: on its own, and with the boost */
  cruise: number;
  boost: number;
  /** how fast it goes sideways at a full steer, units per second */
  agile: number;
  width: number;
  length: number;
  /** everything it scores is multiplied by this */
  worth: number;
}
export const RIDE_VEHICLES: Record<RideVehicleId, RideVehicle> = {
  scooter: { cruise: 13.2, boost: 19.6, agile: 6.4, width: 0.62, length: 1.8, worth: 1 },
  // three wheels, one meter: it needs a real gap, and pays for it
  auto: { cruise: 12.4, boost: 17.8, agile: 5, width: 1.16, length: 2.5, worth: 1.5 },
};

export const RIDE = {
  /** seconds: the countdown, the bell at the start, and the least and most it may show */
  ready: 2.6,
  bell: 32,
  most: 60,
  /** each goal holds the bell back by its way at this share of the cruise, and a few seconds; both shrink goal by goal, so every ride ends */
  goal: { share: 0.92, tighter: 0.021, leastShare: 0.5, extra: 3.6, less: 0.25 },
  goalPoints: 400,
  /** a close pass: clear space between the two, side by side, and what it scores */
  near: [{ gap: 0.2, points: 125 }, { gap: 0.45, points: 100 }, { gap: 0.85, points: 75 }] as ReadonlyArray<{ gap: number; points: number }>,
  chain: { holds: 4.4, slips: 1.5, per: 2, most: 5 },
  boost: { near: 0.2, goal: 0.35, drain: 0.42, least: 0.18 },
  bump: { seconds: 3, slow: 0.32, grace: 1.7, recover: 1.1 },
  brake: 5.2,
  /** a bend is taken at most this hard (units per second squared) */
  grip: 27,
  horn: { cool: 1.1, from: 3, reach: 20 },
} as const;

export type TrafficKind = 'scooter' | 'auto' | 'car' | 'bus' | 'bike' | 'cycle';
/** Size, the pace it keeps, where in its lane it goes, how often it comes, and how much it wanders */
export const TRAFFIC: Record<TrafficKind, { width: number; length: number; pace: number; lane: number; share: number; wander: number }> = {
  scooter: { width: 0.62, length: 1.8, pace: 7.4, lane: 1.45, share: 0.24, wander: 0.24 },
  auto: { width: 1.16, length: 2.5, pace: 6.2, lane: 1.2, share: 0.26, wander: 0.42 },
  car: { width: 1.5, length: 3.4, pace: 6.8, lane: 1.2, share: 0.16, wander: 0.08 },
  bus: { width: 2.05, length: 7.2, pace: 5.2, lane: 1.12, share: 0.1, wander: 0.04 },
  bike: { width: 0.66, length: 1.9, pace: 8.2, lane: 1.3, share: 0.14, wander: 0.3 },
  cycle: { width: 0.56, length: 1.7, pace: 4, lane: 1.72, share: 0.1, wander: 0.14 },
};
const KINDS = Object.keys(TRAFFIC) as TrafficKind[];

export interface Traffic {
  id: number;
  kind: TrafficKind;
  /** distance along the route, + to the right of the way you ride */
  s: number;
  off: number;
  /** 1 goes your way, -1 comes towards you */
  dir: 1 | -1;
  v: number;
  pace: number;
  /** where it keeps, and the horn's push to its edge (0..1) */
  lane: number;
  moved: number;
  phase: number;
  /** seconds since a bump shook it */
  shaken: number;
  /** seconds on the road: it grows in out of the distance */
  age: number;
  /** its two colours, as indexes */
  paint: number;
  shirt: number;
}

/** What stands behind a goal: a line of its own each time you are sent there (copy: `ride.errands`) */
export interface RideGoal {
  station: StationId;
  s: number;
  /** which of the station's errands */
  errand: number;
}

export type RideEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'near'; points: number; side: 1 | -1; oncoming: boolean; mult: number; vehicle: TrafficKind }
  | { kind: 'mult'; mult: number }
  | { kind: 'bump'; vehicle: TrafficKind }
  | { kind: 'edge' }
  | { kind: 'goal'; station: StationId; errand: number; seconds: number; points: number }
  | { kind: 'boost' }
  | { kind: 'horn'; heard: boolean }
  | { kind: 'low' }
  | { kind: 'over' };

export interface RideStats {
  goals: number;
  near: number;
  bestMult: number;
  distance: number;
  bumps: number;
  topSpeed: number;
}
export interface RideInput {
  /** -1 left .. 1 right */
  steer: number;
  brake: boolean;
  boost: boolean;
  /** counted: every press sounds once */
  horn: number;
}

export interface RideState {
  vehicle: RideVehicleId;
  route: Route;
  random: () => number;
  phase: 'ready' | 'ride' | 'over';
  /** seconds: of the countdown, then on the road */
  clock: number;
  time: number;
  /** seconds to the bell */
  left: number;
  s: number;
  off: number;
  v: number;
  /** sideways speed, and the steer as shown (-1..1) */
  slide: number;
  steer: number;
  traffic: Traffic[];
  slots: number;
  nextId: number;
  goalIndex: number;
  goals: RideGoal[];
  chain: number;
  chainLeft: number;
  boost: number;
  boosting: boolean;
  grace: number;
  slowed: number;
  hornSeen: number;
  hornCool: number;
  edge: number;
  warned: boolean;
  score: number;
  stats: RideStats;
  events: RideEvent[];
}

/** mulberry32: the same ride for the same seed */
export function rideRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many errands each station has in the copy; the goal remembers which one it is */
export const ERRANDS = 3;

export function createRide(o: { vehicle: RideVehicleId; seed: number; slots?: number; laps?: number; bell?: number }): RideState {
  const random = rideRandom(o.seed);
  const route = buildRoute(o.laps ?? 8, random);
  const visits: Partial<Record<StationId, number>> = {};
  const goals = route.goals.map((g) => {
    const n = visits[g.station] ?? 0;
    visits[g.station] = n + 1;
    return { ...g, errand: n % ERRANDS };
  });
  const state: RideState = {
    vehicle: o.vehicle, route, random, phase: 'ready', clock: 0, time: 0, left: o.bell ?? RIDE.bell, s: 9, off: -SIDE.turn * 0.8, v: 0, slide: 0, steer: 0, traffic: [], slots: o.slots ?? 16, nextId: 1,
    goalIndex: 0, goals, chain: 0, chainLeft: 0, boost: 0.35, boosting: false, grace: 0, slowed: 0, hornSeen: 0, hornCool: 0, edge: 0, warned: false, score: 0,
    stats: { goals: 0, near: 0, bestMult: 1, distance: 0, bumps: 0, topSpeed: 0 }, events: [],
  };
  for (let i = 0; i < state.slots; i++) state.traffic.push(newTraffic(state, i % 2 ? -1 : 1, 30 + i * 6 + random() * 5));
  return state;
}

export const multOf = (chain: number): number => Math.min(RIDE.chain.most, 1 + Math.floor(chain / RIDE.chain.per));
export const goalOf = (r: RideState): RideGoal | null => r.goals[r.goalIndex] ?? null;

/** Where the traffic comes and goes round the player, units: far enough that nothing pops into sight, near enough that the road is never empty */
const AHEAD = { from: 62, to: 104 } as const;
const BEHIND = 16;

function newTraffic(r: RideState, dir: 1 | -1, ahead: number): Traffic {
  let pick = r.random();
  let kind: TrafficKind = 'scooter';
  for (const k of KINDS) {
    pick -= TRAFFIC[k].share;
    if (pick <= 0) {
      kind = k;
      break;
    }
  }
  const t = TRAFFIC[kind];
  const lane = (t.lane + (r.random() - 0.5) * 0.24) * -dir;
  const pace = t.pace * (0.88 + r.random() * 0.24);
  return { id: r.nextId++, kind, s: r.s + ahead, off: lane, dir, v: pace, pace, lane, moved: 0, phase: r.random() * 6.28, shaken: 9, age: 0, paint: Math.floor(r.random() * 6), shirt: Math.floor(r.random() * 6) };
}

const _here = newRoutePoint();
const _there = newRoutePoint();
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Clear space between two vehicles side by side (negative: they overlap) */
export const gapBetween = (r: RideState, t: Traffic): number => Math.abs(r.off - t.off) - (RIDE_VEHICLES[r.vehicle].width + TRAFFIC[t.kind].width) / 2;

function moveTraffic(r: RideState, dt: number): void {
  // later in the ride there is more of it, closer together
  const busy = Math.min(1, r.time / 90);
  for (const t of r.traffic) {
    const spec = TRAFFIC[t.kind];
    t.age += dt;
    t.shaken += dt;
    pointAt(r.route, t.s, _there);
    let want = Math.min(t.pace, Math.sqrt(10 / Math.max(0.02, Math.abs(_there.bend))));
    if (t.moved > 0) {
      t.moved = Math.max(0, t.moved - dt / 2.6);
      want *= 1.12;
    }
    // nobody drives into the one before them (going your way; the oncoming keep their spacing by pace)
    for (const o of r.traffic) if (o !== t && o.dir === t.dir) {
      const gap = (o.s - t.s) * t.dir;
      if (gap > 0 && gap < (TRAFFIC[o.kind].length + spec.length) / 2 + 2.2 && Math.abs(o.off - t.off) < (TRAFFIC[o.kind].width + spec.width) / 2) want = Math.min(want, o.v * 0.96);
    }
    if (t.shaken < 0.8) want *= 0.5;
    t.v += (want - t.v) * (1 - Math.exp(-3 * dt));
    t.s += t.v * t.dir * dt;
    const sway = Math.sin(r.time * (0.9 + (t.id % 5) * 0.13) + t.phase) * spec.wander;
    const aside = t.moved > 0 ? Math.sin(Math.min(1, (1 - t.moved) * 5, t.moved * 3) * (Math.PI / 2)) * 0.62 : 0;
    const edge = _there.side + 0.62 - spec.width / 2;
    const off = clamp(t.lane + sway - aside * t.dir, -edge, edge);
    t.off += (off - t.off) * (1 - Math.exp(-4 * dt));
  }
  // off the back, or so far ahead that the player will not see them for a while: round to the front again
  for (let i = 0; i < r.traffic.length; i++) {
    const t = r.traffic[i];
    const rel = t.s - r.s;
    if (rel > -BEHIND && rel < AHEAD.to + 24) continue;
    let far = 0;
    for (const o of r.traffic) if (o !== t && o.dir === t.dir) far = Math.max(far, o.s - r.s);
    const at = Math.max(AHEAD.from + r.random() * 12, far + (t.dir > 0 ? 11 : 13) + r.random() * (15 - 7 * busy));
    if (at < AHEAD.to) r.traffic[i] = newTraffic(r, t.dir, at);
  }
}

/** One frame. `input` is what the hands ask for; what happened is in `r.events`, for the caller to take */
export function stepRide(r: RideState, dt: number, input: RideInput): void {
  if (dt <= 0 || r.phase === 'over') return;
  const me = RIDE_VEHICLES[r.vehicle];
  if (r.phase === 'ready') {
    const before = Math.ceil(RIDE.ready - r.clock);
    r.clock += dt;
    const after = Math.ceil(RIDE.ready - r.clock);
    if (after !== before && after > 0 && after <= 3) r.events.push({ kind: 'count', n: after });
    r.hornSeen = input.horn;
    moveTraffic(r, dt);
    if (r.clock >= RIDE.ready) {
      r.phase = 'ride';
      r.events.push({ kind: 'go' });
    }
    return;
  }
  r.time += dt;
  r.left -= dt;
  if (r.left < 10 && !r.warned) {
    r.warned = true;
    r.events.push({ kind: 'low' });
  } else if (r.left > 13) r.warned = false;
  pointAt(r.route, r.s, _here);
  pointAt(r.route, r.s + 5, _there);

  // ---- pace: on its own up to the cruise; the boost, the brake, a bend and a bump change it
  if (input.boost && !r.boosting && r.boost >= RIDE.boost.least && r.slowed <= 0) {
    r.boosting = true;
    r.events.push({ kind: 'boost' });
  }
  if (r.boosting) {
    r.boost = Math.max(0, r.boost - RIDE.boost.drain * dt);
    if (r.boost <= 0 || input.brake || r.slowed > 0) r.boosting = false;
  }
  const bend = Math.max(Math.abs(_here.bend), Math.abs(_there.bend));
  let want = r.boosting ? me.boost : me.cruise;
  want = Math.min(want, Math.max(6.5, Math.sqrt(RIDE.grip / Math.max(0.02, bend))));
  if (input.brake) want = Math.min(want, RIDE.brake);
  r.slowed = Math.max(0, r.slowed - dt);
  if (r.slowed > 0) want *= RIDE.bump.slow + (1 - RIDE.bump.slow) * (1 - r.slowed / RIDE.bump.recover);
  r.v += (want - r.v) * (1 - Math.exp(-(want < r.v ? (input.brake ? 5.5 : 3.4) : r.boosting ? 4.2 : 1.9) * dt));

  // ---- sideways: the hands, and the bend carrying you out of it
  const steer = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
  r.steer += (steer - r.steer) * (1 - Math.exp(-13 * dt));
  const pace = 0.45 + 0.55 * Math.min(1, r.v / me.cruise);
  r.slide += (steer * me.agile * pace - r.slide) * (1 - Math.exp(-10 * dt));
  r.off += (r.slide + _here.bend * r.v * r.v * 0.045) * dt;
  const room = _here.side + 0.31 - me.width / 2;
  if (Math.abs(r.off) > room) {
    r.off = clamp(r.off, -room, room);
    if (Math.sign(steer) === Math.sign(r.off) && Math.abs(steer) > 0.3) {
      r.v -= r.v * 0.5 * dt;
      if (r.edge <= 0) r.events.push({ kind: 'edge' });
      r.edge = 0.25;
    }
  }
  r.edge -= dt;

  // ---- the horn: whoever is ahead in your way moves over, once they hear it
  r.hornCool -= dt;
  if (input.horn !== r.hornSeen) {
    r.hornSeen = input.horn;
    if (r.hornCool <= 0) {
      r.hornCool = RIDE.horn.cool;
      let heard = false;
      for (const t of r.traffic) {
        const ahead = t.s - r.s;
        if (ahead < RIDE.horn.from || ahead > RIDE.horn.reach + (t.dir < 0 ? 12 : 0) || t.moved > 0 || gapBetween(r, t) > 0.7) continue;
        t.moved = 1;
        heard = true;
      }
      r.events.push({ kind: 'horn', heard });
    }
  }

  // ---- on, with everyone else; who is passed, how close, and who is bumped
  const before = r.traffic.map((t) => t.s - r.s);
  const ds = r.v * dt;
  r.s += ds;
  moveTraffic(r, dt);
  r.stats.distance += ds;
  r.stats.topSpeed = Math.max(r.stats.topSpeed, r.v);
  r.score += ds * multOf(r.chain) * me.worth;
  r.grace = Math.max(0, r.grace - dt);
  for (let i = 0; i < r.traffic.length; i++) {
    const t = r.traffic[i];
    if (t.age <= dt * 1.5) continue; // it has just come round to the front
    const now = t.s - r.s;
    const gap = gapBetween(r, t);
    const along = (me.length + TRAFFIC[t.kind].length) / 2;
    if (Math.abs(now) < along * 0.94 && gap < 0 && r.grace <= 0 && !(t.dir < 0 && throughGate(r.route, t.s))) {
      r.grace = RIDE.bump.grace;
      r.slowed = RIDE.bump.recover;
      r.v *= RIDE.bump.slow;
      r.boosting = false;
      r.left -= RIDE.bump.seconds;
      r.chain = 0;
      r.chainLeft = 0;
      r.stats.bumps++;
      t.shaken = 0;
      // off each other, never through
      r.slide = Math.sign(r.off - t.off || 1) * 3.4;
      r.events.push({ kind: 'bump', vehicle: t.kind });
      continue;
    }
    // side by side for a moment, then behind: that was the pass
    if (before[i] > 0 && now <= 0 && r.grace <= 0 && !(t.dir < 0 && throughGate(r.route, t.s))) {
      const tier = RIDE.near.find((n) => gap <= n.gap);
      if (tier) {
        const was = multOf(r.chain);
        r.chain++;
        r.chainLeft = RIDE.chain.holds;
        const mult = multOf(r.chain);
        r.boost = Math.min(1, r.boost + RIDE.boost.near + 0.02 * mult);
        r.score += tier.points * mult * me.worth;
        r.stats.near++;
        r.stats.bestMult = Math.max(r.stats.bestMult, mult);
        r.events.push({ kind: 'near', points: tier.points, side: t.off > r.off ? 1 : -1, oncoming: t.dir < 0, mult, vehicle: t.kind });
        if (mult > was) r.events.push({ kind: 'mult', mult });
      }
    }
  }
  if (r.chain > 0) {
    r.chainLeft -= dt;
    if (r.chainLeft <= 0) {
      r.chain = Math.max(0, r.chain - RIDE.chain.per);
      r.chainLeft = RIDE.chain.slips;
    }
  }

  // ---- the goal
  const goal = goalOf(r);
  if (goal && r.s >= goal.s) {
    const next = r.goals[r.goalIndex + 1];
    const way = next ? next.s - goal.s : 120;
    const g = RIDE.goal;
    const share = Math.max(g.leastShare, g.share - g.tighter * r.goalIndex);
    const seconds = Math.round(((way / RIDE_VEHICLES[r.vehicle].cruise) * share + Math.max(0, g.extra - g.less * r.goalIndex)) * 10) / 10;
    r.left = Math.min(RIDE.most, r.left + seconds);
    r.goalIndex++;
    r.stats.goals++;
    r.boost = Math.min(1, r.boost + RIDE.boost.goal);
    const points = Math.round(RIDE.goalPoints * multOf(r.chain) * me.worth);
    r.score += points;
    r.events.push({ kind: 'goal', station: goal.station, errand: goal.errand, seconds, points });
  }
  if (r.left <= 0 || r.s > r.route.length - 60) {
    r.left = Math.max(0, r.left);
    r.phase = 'over';
    r.boosting = false;
    r.events.push({ kind: 'over' });
  }
}

/** What the register says at the end, by goals reached */
export type RideRank = 'absent' | 'late' | 'proxy' | 'present' | 'full';
export const rankOf = (goals: number): RideRank => (goals < 1 ? 'absent' : goals < 3 ? 'late' : goals < 5 ? 'proxy' : goals < 8 ? 'present' : 'full');

/**
 * A rider who looks two seconds ahead and picks the widest way past, closest to where it is: the films' own hands, and verify's proof that there
 * always is a way through. `bold` 0..1: how near it cuts
 */
export function pilot(r: RideState, bold = 0.6): RideInput {
  const me = RIDE_VEHICLES[r.vehicle];
  pointAt(r.route, r.s, _here);
  const room = _here.side + 0.2 - me.width / 2;
  let best = 0;
  let most = -Infinity;
  for (let k = -8; k <= 8; k++) {
    const off = (room * k) / 8;
    let score = -Math.abs(off - r.off) * 0.55 - Math.abs(off) * 0.04;
    for (const t of r.traffic) {
      const rel = t.s - r.s;
      const closing = Math.max(1, r.v - t.v * t.dir);
      const along = (me.length + TRAFFIC[t.kind].length) / 2;
      const seconds = (rel - along) / closing;
      if (rel < -along || seconds > 2.1) continue;
      // will it be there by the time we are across?
      const across = Math.abs(off - r.off) / (me.agile * 0.8);
      const gap = Math.abs(off - t.off) - (me.width + TRAFFIC[t.kind].width) / 2;
      const soon = 1.6 / (0.35 + Math.max(0, seconds));
      if (gap < 0.12) score -= (6 + 5 * (0.12 - gap)) * soon;
      else if (gap < 0.8) score += bold * 0.8 * Math.min(1, soon) * (gap > 0.24 ? 1 : 0.3);
      if (seconds < across * 0.7 && (r.off - t.off) * (off - t.off) < 0) score -= 9 * soon;
    }
    if (score > most) {
      most = score;
      best = off;
    }
  }
  const blocked = most < -7;
  const steer = clamp((best - r.off) * 2.6 - r.slide * 0.14, -1, 1);
  const inWay = r.traffic.some((t) => t.dir > 0 && t.s - r.s > 3 && t.s - r.s < 14 && gapBetween(r, t) < 0.2);
  return { steer, brake: blocked && r.v > 7, boost: !blocked && r.boost > 0.7 && Math.abs(_here.bend) < 0.05, horn: r.hornSeen + (inWay && r.hornCool <= 0 && r.phase === 'ride' ? 1 : 0) };
}
