import { DRIVE_SPECS, bendOf, boxesMeet, knock, newDrive, stepDrive, topple, type Box, type Drive, type DriveEvent, type DriveInput, type DriveSpec, type FallWhy, type MountId, type RideVehicleId } from './drive';
import type { RideGround, Wall } from './rideGround';
import {
  STATION_IDS, bendAt, beside, campusRoads, circuits, cueOf, nearestRoad, newSpot, newTrack, spotAt, trackOf, turnTo, wayTo, type Cue, type RoadNet, type Station, type StationId, type Track,
} from './roads';

export type { RideVehicleId } from './drive';

/**
 * The Campus Ride as numbers: no three.js scene, no React, so the page and `npm run verify` play the very same ride.
 *
 * 8:25 in the morning, the bell at 8:30. You drive a scooter or an auto (drive.ts: throttle, brake and bars are yours alone) anywhere on the campus, from
 * one goal to the next: attendance at the Main Gate, a run to the canteen, a friend at the Arch Gate. Nothing holds you to the road; an arrow says
 * what comes next (roads.ts `cueOf`). Every goal reached holds the bell back. In between is the traffic, which keeps to its own rounds and lanes and
 * minds you: passing close scores (75, 100, 125) and builds a chain that multiplies everything, and fills the boost. A bump hurts nobody: it costs seconds,
 * speed and the chain; and everyone weighs what they weigh, so a bus does not notice a scooter. Too fast into a bend and over you go (drive.ts): that costs
 * the chain, your pride and the time it takes to dust yourself off. The bell ends the ride
 */
export const RIDE_WORTH: Record<RideVehicleId, number> = { scooter: 1, auto: 1.5 };

export const RIDE = {
  /** seconds: the countdown, the bell at the start, and the least and most it may show */
  ready: 2.6,
  bell: 45,
  most: 60,
  /** each goal holds the bell back by its way at this share of the cruise, and a few seconds; both shrink goal by goal, so every ride ends */
  goal: { share: 0.62, tighter: 0.045, most: 1.1, extra: 6.5, less: 0.4 },
  /** how far off the next goal may be, along the roads */
  leg: { from: 48, to: 168 },
  goalPoints: 400,
  /** a close pass: clear space between the two, side by side, and what it scores; slower than `pace` it is only a traffic jam */
  near: [{ gap: 0.28, points: 125 }, { gap: 0.6, points: 100 }, { gap: 1.05, points: 75 }] as ReadonlyArray<{ gap: number; points: number }>,
  pace: 4.5,
  chain: { holds: 6.5, slips: 1.8, per: 2, most: 5 },
  boost: { near: 0.2, goal: 0.4, air: 0.12, drain: 0.36, least: 0.18 },
  /** `hard`: closing at more than this it is a bump, slower only a touch; the same one again within `again` seconds only if it is as hard as `anew` */
  bump: { seconds: 3, hard: 2.6, grace: 1.4, again: 6, anew: 7 },
  /** a wall this hard takes the chain, a leap this long pays */
  wall: 6,
  air: { seconds: 0.34, points: 50 },
  /** this many times your weight and it does not budge, whatever you do to it; into one of those harder than `off` and you are off your seat */
  heavy: { times: 3.4, off: 7.5 },
  horn: { cool: 1.1, reach: 18 },
  /** the throttle open and going nowhere for so long: the way back to the road is offered */
  stuck: 1.5,
} as const;

export type TrafficKind = 'scooter' | 'auto' | 'car' | 'bus' | 'bike' | 'cycle' | 'lorry';
/** Size, the pace it keeps, how far left of the middle it goes, how often it comes, how much it wanders, and its weight: a cycle under a scooter under an auto
 *  under a car, and a college bus many times all of them together */
export const TRAFFIC: Record<TrafficKind, { width: number; length: number; pace: number; lane: number; share: number; wander: number; mass: number }> = {
  scooter: { width: 0.62, length: 1.8, pace: 7, lane: 1.5, share: 0.24, wander: 0.2, mass: 1 },
  auto: { width: 1.16, length: 2.5, pace: 5.9, lane: 1.3, share: 0.26, wander: 0.3, mass: 2.6 },
  car: { width: 1.5, length: 3.4, pace: 6.4, lane: 1.3, share: 0.16, wander: 0.08, mass: 7.5 },
  bus: { width: 2.05, length: 7.2, pace: 5, lane: 1.25, share: 0.1, wander: 0.04, mass: 45 },
  bike: { width: 0.66, length: 1.9, pace: 7.8, lane: 1.4, share: 0.14, wander: 0.24, mass: 1.2 },
  cycle: { width: 0.56, length: 1.7, pace: 3.9, lane: 1.8, share: 0.1, wander: 0.12, mass: 0.6 },
  // never on the campus's roads (no share of them): it is the highway's (core/highway/flow.ts)
  lorry: { width: 2.12, length: 7.5, pace: 5, lane: 1.2, share: 0, wander: 0.03, mass: 60 },
};
const KINDS = Object.keys(TRAFFIC) as TrafficKind[];

export interface Traffic {
  id: number;
  kind: TrafficKind;
  /** which round, how far along it, and which way about */
  circuit: number;
  s: number;
  dir: 1 | -1;
  /** beside the middle of its road, + to its own right (its lane is on the left) */
  off: number;
  lane: number;
  v: number;
  pace: number;
  x: number;
  z: number;
  yaw: number;
  /** the horn's push to its edge, or its own way past someone standing (0..1), and to which side */
  moved: number;
  aside: 1 | -1;
  phase: number;
  /** seconds since a bump shook it, seconds it has been held up, seconds on the road (it grows in out of the distance) */
  shaken: number;
  /** seconds since you ran into it at all */
  hit: number;
  waits: number;
  age: number;
  /** how far ahead of you it was last frame */
  ahead: number;
  /** its two colours, as indexes */
  paint: number;
  shirt: number;
}

/** What stands behind a goal: a line of its own each time you are sent there (copy: `ride.errands`) */
export interface RideGoal {
  station: StationId;
  /** which of the station's errands */
  errand: number;
}

export type RideEvent =
  | { kind: 'count'; n: number }
  | { kind: 'go' }
  | { kind: 'near'; points: number; side: 1 | -1; oncoming: boolean; mult: number; vehicle: TrafficKind }
  | { kind: 'mult'; mult: number }
  | { kind: 'bump'; vehicle: TrafficKind }
  | { kind: 'touch'; hard: number }
  | { kind: 'wall'; hard: number; crash: boolean; side: 1 | -1 }
  | { kind: 'jolt'; hard: number }
  | { kind: 'air'; seconds: number; points: number }
  | { kind: 'goal'; station: StationId; errand: number; seconds: number; points: number }
  | { kind: 'boost' }
  | { kind: 'horn'; heard: boolean }
  | { kind: 'toot'; vehicle: TrafficKind }
  | { kind: 'reset' }
  | { kind: 'land'; hard: number }
  | { kind: 'fall'; why: FallWhy; side: 1 | -1; pace: number }
  | { kind: 'up' }
  | { kind: 'low' }
  | { kind: 'over' };

export interface RideStats {
  goals: number;
  near: number;
  bestMult: number;
  distance: number;
  bumps: number;
  falls: number;
  topSpeed: number;
}
export interface RideInput extends DriveInput {
  /** counted: every press sounds once, and puts you back on the road once */
  horn: number;
  reset: number;
}

export interface RideState {
  vehicle: RideVehicleId;
  ground: RideGround;
  net: RoadNet;
  random: () => number;
  phase: 'ready' | 'ride' | 'over';
  /** seconds: of the countdown, then on the road */
  clock: number;
  time: number;
  /** seconds to the bell */
  left: number;
  me: Drive;
  traffic: Traffic[];
  slots: number;
  nextId: number;
  goal: RideGoal;
  /** the last few, newest first, and how often each was the goal */
  been: StationId[];
  visits: Partial<Record<StationId, number>>;
  /** the way to the goal from here, what the arrow says about it, how far off the road you are; looked up ten times a second */
  road: number;
  off: number;
  track: Track;
  cue: Cue;
  look: number;
  chain: number;
  chainLeft: number;
  boost: number;
  boosting: boolean;
  grace: number;
  hornSeen: number;
  hornCool: number;
  resetSeen: number;
  /** seconds with the throttle open and going nowhere */
  stuck: number;
  tootCool: number;
  warned: boolean;
  score: number;
  stats: RideStats;
  events: RideEvent[];
  /** the bot's own: till when it backs up, and since when it has stood */
  back: number;
  stood: number;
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
/** Off from the forecourt, up the avenue's left side */
const START = { x: -32.4, z: 137.5 } as const;

const _spot = newSpot();
const _walls: Wall[] = [];
const _drive: DriveEvent[] = [];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createRide(o: { vehicle: RideVehicleId; seed: number; ground: RideGround; slots?: number; bell?: number }): RideState {
  const random = rideRandom(o.seed);
  const net = campusRoads();
  const on = nearestRoad(net, START.x, START.z);
  const road = net.roads[on.road];
  spotAt(road, on.s, _spot);
  // the road is drawn down to the gate; the ride goes up it, on its left
  const yaw = _spot.yaw + Math.PI;
  const [x, z] = beside({ ..._spot, yaw }, -road.lane);
  const r: RideState = {
    vehicle: o.vehicle, ground: o.ground, net, random, phase: 'ready', clock: 0, time: 0, left: o.bell ?? RIDE.bell, me: newDrive(x, z, turnTo(0, yaw)), traffic: [], slots: o.slots ?? 16, nextId: 1,
    goal: { station: 'mainGate', errand: 0 }, been: ['mainGate', 'arch'], visits: { mainGate: 1 }, road: on.road, off: 0, track: newTrack(), cue: { kind: 'straight', metres: 0, angle: 0 }, look: 0,
    chain: 0, chainLeft: 0, boost: 0.35, boosting: false, grace: 0, hornSeen: 0, hornCool: 0, resetSeen: 0, stuck: 0, tootCool: 0, warned: false, score: 0,
    stats: { goals: 0, near: 0, bestMult: 1, distance: 0, bumps: 0, falls: 0, topSpeed: 0 }, events: [], back: 0, stood: 0,
  };
  for (let i = 0; i < 400 && r.traffic.length < r.slots; i++) {
    const t = someone(r, 15, FAR.to);
    if (t) r.traffic.push({ ...t, age: 9 });
  }
  look(r);
  return r;
}

export const multOf = (chain: number): number => Math.min(RIDE.chain.most, 1 + Math.floor(chain / RIDE.chain.per));
export const stationOf = (r: RideState): Station => r.net.stations[r.goal.station];

/** Where the way goes from here, and the arrow over it */
function look(r: RideState): void {
  const { me } = r;
  const on = nearestRoad(r.net, me.x, me.z, r.road);
  r.road = on.road;
  r.off = on.off;
  trackOf(r.net, wayTo(r.net, on, stationOf(r), me.yaw), r.track);
  r.cue = cueOf(r.track, me.x, me.z, me.yaw, on.off);
  r.look = 0.1;
}

// ---------------------------------------------------------------- everyone else
/** They come into being out of sight far off (or some way behind you), and are gone when they are further still */
const FAR = { from: 58, to: 104, gone: 114, behind: 34, lost: 50 } as const;
/** Round the turn at the Arch Gate, one behind the other: there is no room for sides */
const lanesAt = (z: number) => 1 - clamp((z - 138) / 7, 0, 1);

function place(t: Traffic): void {
  const c = circuits()[t.circuit];
  spotAt(c, t.s, _spot);
  if (t.dir < 0) _spot.yaw += Math.PI;
  [t.x, t.z] = beside(_spot, t.off);
  t.yaw = _spot.yaw;
}

/** One more on the road, `from`..`to` units off, if the dice find a free place */
function someone(r: RideState, from: number, to: number): Traffic | null {
  const all = circuits();
  const which = r.random();
  const circuit = which < 0.3 ? 0 : which < 0.6 ? 1 : 2;
  let pick = r.random();
  let kind: TrafficKind = 'scooter';
  for (const k of KINDS) if ((pick -= TRAFFIC[k].share) <= 0) {
    kind = k;
    break;
  }
  const spec = TRAFFIC[kind];
  const lane = -(spec.lane + (r.random() - 0.5) * 0.24);
  const pace = spec.pace * (0.88 + r.random() * 0.24);
  const t: Traffic = {
    id: r.nextId, kind, circuit, s: r.random() * all[circuit].length, dir: all[circuit].both && r.random() < 0.5 ? -1 : 1, off: lane, lane, v: pace, pace, x: 0, z: 0, yaw: 0, moved: 0, aside: -1, phase: r.random() * 6.28,
    shaken: 9, hit: 9, waits: 0, age: 0, ahead: 0, paint: Math.floor(r.random() * 6), shirt: Math.floor(r.random() * 6),
  };
  place(t);
  t.off *= lanesAt(t.z);
  place(t);
  const { me } = r;
  const [dx, dz] = [t.x - me.x, t.z - me.z];
  const far = Math.hypot(dx, dz);
  t.ahead = dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw);
  if (far > to || (far < from && !(t.ahead < -8 && far > FAR.behind))) return null;
  for (const o of r.traffic) if (Math.hypot(o.x - t.x, o.z - t.z) < 5.5 + (TRAFFIC[o.kind].length + spec.length) / 2) return null;
  r.nextId++;
  return t;
}

const boxOf = (t: Traffic, out: Box): Box => {
  out.x = t.x;
  out.z = t.z;
  out.yaw = t.yaw;
  out.half = TRAFFIC[t.kind].width / 2;
  out.long = TRAFFIC[t.kind].length / 2;
  return out;
};
const _mine: Box = { x: 0, z: 0, yaw: 0, half: 0, long: 0 };
const _their: Box = { x: 0, z: 0, yaw: 0, half: 0, long: 0 };
const mineOf = (r: RideState): Box => {
  const spec = DRIVE_SPECS[r.vehicle];
  return Object.assign(_mine, { x: r.me.x, z: r.me.z, yaw: r.me.yaw, half: spec.width / 2, long: spec.length / 2 });
};
/** How far something at angle `d` reaches along and across */
const reachOf = (d: number, half: number, long: number): [number, number] => [Math.abs(Math.cos(d)) * long + Math.abs(Math.sin(d)) * half, Math.abs(Math.sin(d)) * long + Math.abs(Math.cos(d)) * half];

/** Out of its lane: a little nearer the kerb, or over the middle */
const asideBy = (to: 1 | -1) => (to > 0 ? 1.9 : -0.66);
const edgeOf = (t: Traffic) => 2.75 - TRAFFIC[t.kind].width / 2;
/** It gives way to someone `side` to its own right: over to whichever side leaves more room between them; already on its way over, only for a good deal more */
function yieldTo(t: Traffic, side: number): void {
  const room = (to: 1 | -1) => Math.abs(clamp(t.lane + asideBy(to), -edgeOf(t), edgeOf(t)) - (t.off + side));
  const over = room(1) - room(-1);
  if (t.moved <= 0) t.aside = over > 0 ? 1 : -1;
  else if (over * t.aside < -0.6) t.aside = over > 0 ? 1 : -1;
  t.moved = Math.max(t.moved, 0.6);
}

/** So much heavier than you that nothing you do moves it */
export const heavy = (kind: TrafficKind, me: MountId): boolean => TRAFFIC[kind].mass >= RIDE.heavy.times * DRIVE_SPECS[me].mass;

function moveTraffic(r: RideState, dt: number): void {
  const all = circuits();
  const spec = DRIVE_SPECS[r.vehicle];
  const { me } = r;
  for (const t of r.traffic) {
    const mine = TRAFFIC[t.kind];
    const c = all[t.circuit];
    t.age += dt;
    t.shaken += dt;
    t.hit += dt;
    const [fx, fz] = [Math.sin(t.yaw), Math.cos(t.yaw)];
    let want = Math.min(t.pace, Math.sqrt(9 / Math.max(0.02, Math.abs(bendAt(c, (t.s + t.dir * 2.5 + c.length) % c.length)))));
    if (t.moved > 0) t.moved = Math.max(0, t.moved - dt / 3);
    // whoever is before it: a gap that shrinks to a car's nose
    let held = false;
    let byYou = false;
    let back = false;
    const mind = (x: number, z: number, vx: number, vz: number, yaw: number, half: number, long: number, you: boolean, id: number) => {
      const [dx, dz] = [x - t.x, z - t.z];
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > 17) return;
      const d = turnTo(t.yaw, yaw);
      const along = Math.cos(d);
      // two of them side by side in their lanes never mind each other; where rounds cross, the later one waits
      if (!you && (along < -0.4 || (along < 0.6 && id > t.id) || t.waits > 3)) return;
      const [l, w] = reachOf(d, half, long);
      const side = Math.abs(-dx * fz + dz * fx);
      if (side > w + mine.width / 2 + (you ? 0.24 : 0.12)) return;
      const gap = ahead - l - mine.length / 2;
      const pace = Math.max(0, vx * fx + vz * fz);
      const to = pace + Math.max(0, gap - 0.8) * (you && along < -0.4 ? 0.5 : 1);
      if (to < want) {
        want = to;
        held = to < 0.8;
        byYou = you;
        // you, coming at it or standing in its way: it makes room, stays aside till it is past, and says so
        if (you && (along < -0.4 ? gap < 11 : t.waits > 1.2)) {
          const asked = t.moved > 0;
          // a bus steers clear while there is room to; close up it only brakes, and leans on its horn: it is not going anywhere for you
          const stands = heavy(t.kind, r.vehicle) && gap < 4.5;
          if (!stands && (!asked || gap < 3)) yieldTo(t, -dx * fz + dz * fx);
          // nose to nose the others back off a little, so there is room to steer round them
          back = !stands && along < 0.4 && gap < 2.4 && t.waits > 0.5 && t.waits < 6;
          if (back || (along < 0.4 && gap < 3 && t.waits < 6)) want = 0;
          if (!asked && r.tootCool <= 0 && gap < 8) {
            r.tootCool = 2.6;
            r.events.push({ kind: 'toot', vehicle: t.kind });
          }
        }
      }
    };
    for (const o of r.traffic) if (o !== t) mind(o.x, o.z, Math.sin(o.yaw) * o.v, Math.cos(o.yaw) * o.v, o.yaw, TRAFFIC[o.kind].width / 2, TRAFFIC[o.kind].length / 2, false, o.id);
    mind(me.x, me.z, me.vx, me.vz, me.yaw, spec.width / 2, spec.length / 2, true, 0);
    t.waits = held ? t.waits + dt : Math.max(0, t.waits - dt * 2);
    // unless someone is right behind it
    if (back && !r.traffic.some((o) => o !== t && Math.hypot(o.x - t.x + fx * 3, o.z - t.z + fz * 3) < (TRAFFIC[o.kind].length + mine.length) / 2)) want = -1.7;
    // and if you stand there for good it noses past, at a walk
    if (byYou && t.waits > 6) want = Math.max(want, 1.3);
    if (t.shaken < 0.8) want *= 0.35;
    t.v += (want - t.v) * (1 - Math.exp(-(want < t.v ? 6 : 1.7) * dt));
    t.s = (t.s + t.v * t.dir * dt + c.length) % c.length;
    const room = lanesAt(t.z);
    const sway = Math.sin(r.time * (0.9 + (t.id % 5) * 0.13) + t.phase) * mine.wander;
    // off to its side, held there, and back into its lane
    const aside = t.moved > 0 ? Math.sin(Math.min(1, (1 - t.moved) * 5, t.moved * 3) * (Math.PI / 2)) * asideBy(t.aside) : 0;
    const edge = edgeOf(t);
    const off = clamp((t.lane + sway + aside) * room, -edge, edge);
    t.off += (off - t.off) * (1 - Math.exp(-3.4 * dt)) * Math.min(1, 0.35 + Math.abs(t.v) / 3);
    place(t);
  }
  // out of reach: someone else, somewhere else
  for (let i = r.traffic.length - 1; i >= 0; i--) {
    const t = r.traffic[i];
    const far = Math.hypot(t.x - me.x, t.z - me.z);
    if (far > FAR.gone || (far > FAR.lost && (t.x - me.x) * Math.sin(me.yaw) + (t.z - me.z) * Math.cos(me.yaw) < -20)) r.traffic.splice(i, 1);
  }
  for (let k = 0; k < 6 && r.traffic.length < r.slots; k++) {
    const t = someone(r, FAR.from, FAR.to);
    if (t) r.traffic.push(t);
  }
}

/** You and them: pushed apart, each by the other's weight; hard enough it is a bump. And who was passed, how close */
function meetTraffic(r: RideState): void {
  const spec = DRIVE_SPECS[r.vehicle];
  const { me } = r;
  const out = (_walls[0] ??= { nx: 0, nz: 0, depth: 0 });
  for (const t of r.traffic) {
    const them = TRAFFIC[t.kind];
    const [fx, fz] = [Math.sin(me.yaw), Math.cos(me.yaw)];
    if (boxesMeet(mineOf(r), boxOf(t, _their), out)) {
      const stands = heavy(t.kind, r.vehicle);
      const share = stands ? 1 : them.mass / (them.mass + spec.mass);
      const { nx, nz, depth } = out;
      const [ux, uz] = [Math.sin(t.yaw), Math.cos(t.yaw)];
      me.x += nx * depth * share;
      me.z += nz * depth * share;
      // the rest of the way is theirs: across their lane, and back along it
      t.off -= (-nx * uz + nz * ux) * depth * (1 - share);
      t.s -= (nx * ux + nz * uz) * depth * (1 - share) * t.dir;
      const into = -((me.vx - ux * t.v) * nx + (me.vz - uz * t.v) * nz);
      if (into > 0) {
        // where they meet, along my own length: the nose takes it, or the tail
        const arm = clamp((t.x - me.x) * fx + (t.z - me.z) * fz, -spec.length / 2, spec.length / 2);
        knock(me, spec, nx, nz, into * (stands ? 1.34 : 1.25), arm * 0.7, share);
        t.v = Math.max(0, t.v - into * 1.25 * (1 - share) * (nx * ux + nz * uz));
        // it did not see that coming either: it stops, however little it felt
        if (stands && into > 2) t.v = Math.min(t.v, 0.8);
        const again = t.shaken < RIDE.bump.again || t.hit < RIDE.bump.again;
        if (into > 0.9) t.hit = 0;
        // they give way, if they are of a size to: nobody stands nose to nose with you for long
        if (into > 0.9 && !stands) yieldTo(t, -(me.x - t.x) * uz + (me.z - t.z) * ux);
        if (into > (again ? RIDE.bump.anew : RIDE.bump.hard) && r.grace <= 0) {
          r.grace = RIDE.bump.grace;
          r.boosting = false;
          const was = me.fall;
          if (spec.leans && into * share > RIDE.heavy.off) topple(me, 'knock', -(nx * fz - nz * fx) < 0 ? -1 : 1, _drive);
          // off your seat the time goes by itself
          if (me.fall === was) r.left -= RIDE.bump.seconds;
          r.chain = 0;
          r.chainLeft = 0;
          r.stats.bumps++;
          if (!stands) t.shaken = 0;
          r.events.push({ kind: 'bump', vehicle: t.kind });
        } else if (into > 0.9) {
          if (!stands) t.shaken = Math.min(t.shaken, 0.4);
          r.events.push({ kind: 'touch', hard: into });
        }
      }
      place(t);
    }
    // ahead a moment ago, behind now, side by side in between: that was the pass
    const [dx, dz] = [t.x - me.x, t.z - me.z];
    const ahead = dx * fx + dz * fz;
    const was = t.ahead;
    t.ahead = ahead;
    if (!(was > 0 && ahead <= 0) || r.grace > 0 || me.speed < RIDE.pace || t.age < 0.3 || me.fall > 0) continue;
    const side = -dx * fz + dz * fx;
    const d = turnTo(me.yaw, t.yaw);
    const gap = Math.abs(side) - spec.width / 2 - reachOf(d, them.width / 2, them.length / 2)[1];
    const tier = Math.abs(side) < 5 ? RIDE.near.find((n) => gap <= n.gap) : undefined;
    if (!tier) continue;
    const oncoming = Math.cos(d) < -0.5;
    link(r);
    const mult = multOf(r.chain);
    r.boost = Math.min(1, r.boost + RIDE.boost.near + 0.02 * mult);
    r.score += tier.points * mult * RIDE_WORTH[r.vehicle];
    r.stats.near++;
    r.events.push({ kind: 'near', points: tier.points, side: side > 0 ? 1 : -1, oncoming, mult, vehicle: t.kind });
  }
}

/** One more in the chain */
function link(r: RideState): void {
  const was = multOf(r.chain);
  r.chain++;
  r.chainLeft = RIDE.chain.holds;
  const mult = multOf(r.chain);
  r.stats.bestMult = Math.max(r.stats.bestMult, mult);
  if (mult > was) r.events.push({ kind: 'mult', mult });
}

/** The next goal: near enough to reach, not where you just were, and rather somewhere new */
function nextGoal(r: RideState): number {
  const on = nearestRoad(r.net, r.me.x, r.me.z, r.road);
  const all = STATION_IDS.filter((id) => !r.been.slice(0, 2).includes(id)).map((id) => ({ id, way: wayTo(r.net, on, r.net.stations[id], r.me.yaw).length }));
  const near = all.filter((s) => s.way >= RIDE.leg.from && s.way <= RIDE.leg.to);
  const from = near.length ? near : all.sort((a, b) => a.way - b.way).slice(0, 2);
  const weight = (s: { id: StationId }) => 1 / (1 + 3 * (r.visits[s.id] ?? 0));
  let pick = r.random() * from.reduce((sum, s) => sum + weight(s), 0);
  const to = from.find((s) => (pick -= weight(s)) <= 0) ?? from[0];
  const n = r.visits[to.id] ?? 0;
  r.visits[to.id] = n + 1;
  r.been = [to.id, ...r.been].slice(0, 3);
  r.goal = { station: to.id, errand: n % ERRANDS };
  return to.way;
}

/** Back onto the nearest road, standing, facing the way the arrow goes */
function setBack(r: RideState): void {
  const { me } = r;
  const on = nearestRoad(r.net, me.x, me.z);
  trackOf(r.net, wayTo(r.net, on, stationOf(r), null), r.track);
  const at = { x: r.track.xs[0], z: r.track.zs[0], yaw: r.track.yaws[Math.min(1, r.track.n - 1)] };
  const [x, z] = beside(at, -r.track.lanes[0]);
  Object.assign(me, newDrive(x, z, turnTo(0, at.yaw)));
  r.road = on.road;
  r.chain = 0;
  r.chainLeft = 0;
  r.boosting = false;
  r.stuck = 0;
  r.grace = RIDE.bump.grace;
  // nobody is stood on
  r.traffic = r.traffic.filter((t) => Math.hypot(t.x - x, t.z - z) > 6);
  r.events.push({ kind: 'reset' });
  look(r);
}

/** A jolt, a fall and getting up again, passed on; down on the road the chain is gone, and everyone waits */
function took(r: RideState, e: DriveEvent): void {
  if (e.kind === 'wall' || e.kind === 'land') return;
  if (e.kind === 'fall') {
    r.chain = 0;
    r.chainLeft = 0;
    r.boosting = false;
    r.stats.falls++;
  } else if (e.kind === 'up') r.grace = Math.max(r.grace, RIDE.bump.grace);
  r.events.push(e);
}

/** One frame. `input` is what the hands ask for; what happened is in `r.events`, for the caller to take */
export function stepRide(r: RideState, dt: number, input: RideInput): void {
  if (dt <= 0 || r.phase === 'over') return;
  const { me } = r;
  const worth = RIDE_WORTH[r.vehicle];
  if (r.phase === 'ready') {
    const before = Math.ceil(RIDE.ready - r.clock);
    r.clock += dt;
    const after = Math.ceil(RIDE.ready - r.clock);
    if (after !== before && after > 0 && after <= 3) r.events.push({ kind: 'count', n: after });
    r.hornSeen = input.horn;
    r.resetSeen = input.reset;
    moveTraffic(r, dt);
    // the bars and the lean answer while it stands: a hand is on them already
    stepDrive(me, r.vehicle, { steer: input.steer, gas: 0, brake: 0, boost: false }, r.ground, dt, _drive);
    _drive.length = 0;
    if (r.clock >= RIDE.ready) {
      r.phase = 'ride';
      r.events.push({ kind: 'go' });
    }
    return;
  }
  r.time += dt;
  r.left -= dt;
  r.tootCool -= dt;
  r.grace = Math.max(0, r.grace - dt);
  if (r.left < 10 && !r.warned) {
    r.warned = true;
    r.events.push({ kind: 'low' });
  } else if (r.left > 13) r.warned = false;
  if (input.reset !== r.resetSeen) {
    r.resetSeen = input.reset;
    setBack(r);
  }

  // ---- the boost: held, it is the throttle as well
  if (input.boost && !r.boosting && r.boost >= RIDE.boost.least && input.brake < 0.1 && me.fall <= 0) {
    r.boosting = true;
    r.events.push({ kind: 'boost' });
  }
  if (r.boosting) {
    r.boost = Math.max(0, r.boost - RIDE.boost.drain * dt);
    if (r.boost <= 0 || !input.boost || input.brake > 0.1) r.boosting = false;
  }
  const gas = input.boost ? Math.max(1, input.gas) : input.gas;

  // ---- the vehicle, and what it ran into
  const [x0, z0] = [me.x, me.z];
  stepDrive(me, r.vehicle, { steer: input.steer, gas, brake: input.brake, boost: r.boosting }, r.ground, dt, _drive);
  let wall: { hard: number; side: 1 | -1 } | null = null;
  for (const e of _drive) {
    if (e.kind === 'wall') wall = !wall || e.hard > wall.hard ? e : wall;
    else if (e.kind === 'land') {
      r.events.push({ kind: 'land', hard: e.hard });
      if (e.seconds >= RIDE.air.seconds && me.fall <= 0) {
        link(r);
        const points = Math.round(RIDE.air.points * multOf(r.chain) * worth);
        r.score += points;
        r.boost = Math.min(1, r.boost + RIDE.boost.air);
        r.events.push({ kind: 'air', seconds: e.seconds, points });
      }
    } else took(r, e);
  }
  _drive.length = 0;
  if (wall) {
    const crash = wall.hard > RIDE.wall && r.grace <= 0;
    if (crash) {
      r.chain = 0;
      r.chainLeft = 0;
      r.boosting = false;
      r.grace = 0.8;
    }
    r.events.push({ kind: 'wall', hard: wall.hard, crash, side: wall.side });
  }
  r.stuck = (gas > 0.5 || input.brake > 0.5) && Math.abs(me.speed) < 0.7 && me.fall <= 0 ? r.stuck + dt : Math.max(0, r.stuck - dt * 1.5);

  // ---- the horn: whoever is ahead in your way moves over, once they hear it
  r.hornCool -= dt;
  if (input.horn !== r.hornSeen) {
    r.hornSeen = input.horn;
    if (r.hornCool <= 0) {
      r.hornCool = RIDE.horn.cool;
      let heard = false;
      for (const t of r.traffic) {
        const [dx, dz] = [t.x - me.x, t.z - me.z];
        const ahead = dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw);
        const oncoming = Math.cos(turnTo(me.yaw, t.yaw)) < 0;
        if (ahead < 1.5 || ahead > RIDE.horn.reach + (oncoming ? 12 : 0) || Math.abs(-dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw)) > 2.2 || t.moved > 0) continue;
        t.moved = 1;
        t.aside = -1;
        heard = true;
      }
      r.events.push({ kind: 'horn', heard });
    }
  }

  // ---- everyone else
  moveTraffic(r, dt);
  meetTraffic(r);
  for (const e of _drive) took(r, e);
  _drive.length = 0;
  const gone = Math.hypot(me.x - x0, me.z - z0);
  r.stats.distance += gone;
  r.stats.topSpeed = Math.max(r.stats.topSpeed, me.speed);
  if (me.speed > 1) r.score += gone * multOf(r.chain) * worth;
  if (r.chain > 0) {
    r.chainLeft -= dt;
    if (r.chainLeft <= 0) {
      r.chain = Math.max(0, r.chain - RIDE.chain.per);
      r.chainLeft = RIDE.chain.slips;
    }
  }

  // ---- the goal: through its gate from either side
  const at = stationOf(r);
  const [gx, gz] = [me.x - at.x, me.z - at.z];
  if (Math.abs(gx * Math.sin(at.yaw) + gz * Math.cos(at.yaw)) < 1.6 && Math.abs(gx * Math.cos(at.yaw) - gz * Math.sin(at.yaw)) < at.half + 0.3) {
    const { station, errand } = r.goal;
    const n = r.stats.goals++;
    const way = nextGoal(r);
    const g = RIDE.goal;
    const seconds = Math.round((way / (DRIVE_SPECS[r.vehicle].cruise * Math.min(g.most, g.share + g.tighter * n)) + Math.max(0, g.extra - g.less * n)) * 10) / 10;
    r.left = Math.min(RIDE.most, r.left + seconds);
    r.boost = Math.min(1, r.boost + RIDE.boost.goal);
    const points = Math.round(RIDE.goalPoints * multOf(r.chain) * worth);
    r.score += points;
    r.events.push({ kind: 'goal', station, errand, seconds, points });
    r.look = 0;
  }
  if ((r.look -= dt) <= 0) look(r);
  if (r.left <= 0) {
    r.left = 0;
    r.phase = 'over';
    r.boosting = false;
    r.events.push({ kind: 'over' });
  }
}

/** What the register says at the end, by goals reached */
export type RideRank = 'absent' | 'late' | 'proxy' | 'present' | 'full';
export const rankOf = (goals: number): RideRank => (goals < 1 ? 'absent' : goals < 3 ? 'late' : goals < 5 ? 'proxy' : goals < 8 ? 'present' : 'full');

/**
 * Someone who drives by the same arrow with the same throttle, brake and bars as you: looks along the way, picks the widest line past everyone in it,
 * brakes for the bends. The films' own hands, and verify's proof that every goal can be driven to. `bold` 0..1: how near it cuts
 */
export function pilot(r: RideState, bold = 0.6): RideInput {
  const { me, track: t } = r;
  const spec: DriveSpec = DRIVE_SPECS[r.vehicle];
  const u = Math.max(0, me.speed);
  const out: RideInput = { steer: 0, gas: 0, brake: 0, boost: false, horn: r.hornSeen, reset: r.resetSeen };
  if (t.n < 2) return out;
  let i0 = 0;
  for (let i = 1; i < Math.min(t.n, 9); i++) if (Math.hypot(t.xs[i] - me.x, t.zs[i] - me.z) < Math.hypot(t.xs[i0] - me.x, t.zs[i0] - me.z)) i0 = i;
  // wedged: back out of it with the bars the other way; and if that is no use, back to the road
  if (r.stuck > 4) return { ...out, reset: r.resetSeen + 1 };
  if (me.speed > 0.6 || r.phase !== 'ride') r.stood = r.time;
  if ((r.stuck > 0.9 || r.time - r.stood > 2.2) && r.time > r.back + 1) r.back = r.time + 1.2;
  const wrong = turnTo(me.yaw, t.yaws[Math.min(t.n - 1, i0 + 2)]);
  if (r.time < r.back) return { ...out, brake: 1, steer: wrong > 0 ? 1 : -1 };
  // the wrong way round: slowly, full lock, to the side with more room
  if (Math.abs(wrong) > 1.9) return { ...out, steer: r.off < 1.4 || Math.abs(wrong) < 2.8 ? -Math.sign(wrong) : 1, gas: u < 3 ? 0.7 : 0, brake: u > 4.5 ? 0.8 : 0 };

  // ---- the line: beside the middle of the way, + to the right
  const right = (i: number, x: number, z: number) => -(x - t.xs[i]) * Math.cos(t.yaws[i]) + (z - t.zs[i]) * Math.sin(t.yaws[i]);
  const off = right(i0, me.x, me.z);
  const room = Math.max(0.2, t.halves[i0] - spec.width / 2);
  const others = r.traffic.flatMap((o) => {
    if (Math.hypot(o.x - me.x, o.z - me.z) > 36) return [];
    let k = -1;
    let least = 4.5;
    for (let i = Math.max(0, i0 - 3); i < Math.min(t.n, i0 + 34); i++) {
      const d = Math.hypot(t.xs[i] - o.x, t.zs[i] - o.z);
      if (d < least) [least, k] = [d, i];
    }
    if (k < 0) return [];
    const d = turnTo(t.yaws[k], o.yaw);
    const [long, half] = reachOf(d, TRAFFIC[o.kind].width / 2, TRAFFIC[o.kind].length / 2);
    return [{ rel: k - i0, off: right(k, o.x, o.z), v: Math.cos(d) * o.v, long: long + spec.length / 2, half: half + spec.width / 2 }];
  });
  let best = 0;
  let most = -Infinity;
  for (let k = -8; k <= 8; k++) {
    const to = (room * k) / 8;
    let score = -Math.abs(to - off) * 0.5 - Math.abs(to + t.lanes[i0]) * 0.22;
    for (const o of others) {
      const closing = Math.max(0.8, u - o.v);
      const seconds = (o.rel - o.long) / closing;
      if (o.rel < -o.long || seconds > 2.4) continue;
      const gap = Math.abs(to - o.off) - o.half;
      const soon = 1.6 / (0.35 + Math.max(0, seconds));
      if (gap < 0.2) score -= (6 + 5 * (0.2 - gap)) * soon;
      else if (gap < 1) score += bold * 0.8 * Math.min(1, soon) * (gap > 0.34 ? 1 : 0.3);
      if (seconds < Math.abs(to - off) / 3.4 && (off - o.off) * (to - o.off) < 0) score -= 9 * soon;
    }
    if (score > most) [most, best] = [score, to];
  }
  const blocked = most < -6;

  // ---- the bars: towards a point on that line, further off the faster it goes
  const ahead = Math.min(t.n - 1, i0 + Math.round(2.4 + u * 0.4));
  const held = clamp(best, -Math.max(0.2, t.halves[ahead] - spec.width / 2), Math.max(0.2, t.halves[ahead] - spec.width / 2));
  const [px, pz] = beside({ x: t.xs[ahead], z: t.zs[ahead], yaw: t.yaws[ahead] }, held);
  const angle = turnTo(me.yaw, Math.atan2(px - me.x, pz - me.z));
  const bend = (2 * Math.sin(angle)) / Math.max(1.6, Math.hypot(px - me.x, pz - me.z));
  // never more than nine tenths of what the tyres have: it has places to be
  const sure = Math.min(1, (0.9 * spec.grip) / Math.max(0.01, u * u) / bendOf(spec, u));
  out.steer = clamp(-bend / bendOf(spec, u), -sure, sure);

  // ---- the pace: what the bends ahead allow, given the way there is to brake in
  let pace = 99;
  for (let i = i0; i < Math.min(t.n - 3, i0 + 30); i++) {
    const k = Math.abs(turnTo(t.yaws[i], t.yaws[i + 3])) / 3;
    pace = Math.min(pace, Math.sqrt((spec.grip * 0.62) / Math.max(0.01, k) + 2 * spec.brake * 0.55 * (i - i0)));
  }
  pace = Math.min(pace, Math.abs(wrong) > 0.9 ? 4 : 99);
  if (blocked) {
    const front = others.filter((o) => o.rel > 0 && Math.abs(best - o.off) < o.half + 0.2).sort((a, b) => a.rel - b.rel)[0];
    if (front) pace = Math.min(pace, Math.max(0, front.v) + Math.max(0, front.rel - front.long - 1.2) * 0.9);
  }
  out.gas = u < pace - 0.25 ? 1 : 0;
  out.brake = u > pace + 0.7 ? clamp((u - pace) / 3, 0.25, 1) : 0;
  out.boost = !blocked && r.boost > (r.boosting ? 0.02 : 0.7) && pace > spec.boost && Math.abs(out.steer) < 0.35;
  if (others.some((o) => o.v > 0 && o.rel > 2 && o.rel < 12 && Math.abs(off - o.off) < o.half + 0.2) && r.hornCool <= 0 && r.phase === 'ride') out.horn++;
  return out;
}
