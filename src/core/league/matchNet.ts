import type { Team } from './arenaLayout';
import { GEAR, GEAR_ORDER, type GearId } from './leagueRules';
import { deskPrism, type AthleteState, type MatchEvent, type MatchState } from './leagueMatch';

/**
 * A Ground League match as the host sends it to a room's guests, a dozen times a second: small arrays of rounded numbers (JSON over a
 * WebRTC data channel). The guest keeps its own feet (its controller moves it) and takes everything else from here, plus the events since
 * the last snapshot, so its sounds, feed and splash clouds are the host's. Pure, so verify can round-trip one.
 */
export interface MatchSnapshot {
  /** phase 0 countdown, 1 play, 2 over; then countdown, clock, time, blue, orange, winner (0 none, 1 blue, 2 orange, 3 draw) */
  h: [number, number, number, number, number, number, number];
  /** per athlete: x, y, z, heading, speed, clean, state, timer, lifted, gear, crouch, aim, boost, helping, splashedBy, tank, balloons, desks, deskClock, cool, tags, hits, highFives, saves */
  a: number[][];
  /** pieces in the air: kind, team, owner, x, y, z, vx, vy, vz */
  p: number[][];
  /** desks: id, team, owner, x, y, z, heading, hp, life, open, up */
  d: number[][];
  /** drums up (1) or burst (0) */
  r: number[];
  /** crate: ready, seconds to the next */
  c: [number, number];
  e: MatchEvent[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const STATES: readonly AthleteState[] = ['play', 'down', 'out'];
const TEAMS: readonly Team[] = ['blue', 'orange'];
const teamIx = (t: Team) => (t === 'blue' ? 0 : 1);
const WINNERS = [null, 'blue', 'orange', 'draw'] as const;

export function snapshotOf(m: MatchState, events: readonly MatchEvent[]): MatchSnapshot {
  return {
    h: [m.phase === 'countdown' ? 0 : m.phase === 'play' ? 1 : 2, r2(m.countdown), r2(m.clock), r2(m.time), m.score.blue, m.score.orange, WINNERS.indexOf(m.winner as (typeof WINNERS)[number])],
    a: m.athletes.map((a) => [
      r2(a.x), r2(a.y), r2(a.z), r3(a.heading), r2(a.speed), r2(a.clean), STATES.indexOf(a.state), r2(a.timer), r2(a.lifted), GEAR_ORDER.indexOf(a.gear),
      a.crouch ? 1 : 0, r2(a.aim), r2(a.boost), a.helping, teamIx(a.splashedBy), r2(a.tank), a.balloons, a.desks, r2(a.deskClock), r2(a.cool),
      a.stats.tags, a.stats.hits, a.stats.highFives, a.stats.saves,
    ]),
    p: m.pieces.slice(0, 96).map((p) => [GEAR_ORDER.indexOf(p.kind), teamIx(p.team), p.owner, r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz)]),
    d: m.desks.map((d) => [d.id, teamIx(d.team), d.owner, r2(d.x), r2(d.y), r2(d.z), r3(d.heading), r2(d.hp), r2(d.life), r2(d.open), d.up ? 1 : 0]),
    r: m.drums.map((d) => (d.up ? 1 : 0)),
    c: [m.crate.ready ? 1 : 0, r2(m.crate.next)],
    e: events.slice(),
  };
}

/** Where every other athlete should be: the guest eases its picture towards these between snapshots */
export interface NetTargets {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  heading: Float32Array;
}
export const newNetTargets = (n: number): NetTargets => ({ x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), heading: new Float32Array(n) });

/**
 * Take the host's match into the guest's copy. The guest's own athlete (`meId`) keeps its feet and heading (its controller has them);
 * everyone else's position goes into `targets` (the guest eases towards it) unless `snapAll` (the first snapshot). Returns its events.
 */
export function applySnapshot(m: MatchState, s: MatchSnapshot, meId: number, targets: NetTargets, snapAll = false): MatchEvent[] {
  const [phase, countdown, clock, time, blue, orange, winner] = s.h;
  m.phase = phase === 0 ? 'countdown' : phase === 1 ? 'play' : 'over';
  m.countdown = countdown;
  m.clock = clock;
  m.time = time;
  m.score.blue = blue;
  m.score.orange = orange;
  m.winner = WINNERS[winner] ?? null;
  s.a.forEach((row, i) => {
    const a = m.athletes[i];
    if (!a) return;
    const [x, y, z, heading, speed, clean, state, timer, lifted, gear, crouch, aim, boost, helping, splashedBy, tank, balloons, desks, deskClock, cool, tags, hits, highFives, saves] = row;
    if (i !== meId) {
      targets.x[i] = x;
      targets.y[i] = y;
      targets.z[i] = z;
      targets.heading[i] = heading;
      if (snapAll) Object.assign(a, { x, y, z, heading });
      a.crouch = crouch === 1;
      a.gear = (GEAR_ORDER[gear] ?? 'paper') as GearId;
    }
    a.speed = speed;
    a.clean = clean;
    a.state = STATES[state] ?? 'play';
    a.timer = timer;
    a.lifted = lifted;
    a.aim = aim;
    a.boost = boost;
    a.helping = helping;
    a.splashedBy = TEAMS[splashedBy] ?? 'blue';
    a.tank = tank;
    a.balloons = balloons;
    a.desks = desks;
    a.deskClock = deskClock;
    a.cool = cool;
    Object.assign(a.stats, { tags, hits, highFives, saves });
  });
  m.pieces = s.p.map(([kind, team, owner, x, y, z, vx, vy, vz]) => ({ kind: GEAR_ORDER[kind] ?? 'paper', team: TEAMS[team] ?? 'blue', owner, x, y, z, vx, vy, vz, life: 1 }));
  m.desks = s.d.map(([id, team, owner, x, y, z, heading, hp, life, open, up]) => ({ id, team: TEAMS[team] ?? 'blue', owner, x, y, z, heading, hp, life, open, up: up === 1, prism: deskPrism(x, y, z, heading) }));
  s.r.forEach((up, i) => {
    if (m.drums[i]) m.drums[i].up = up === 1;
  });
  m.crate.ready = s.c[0] === 1;
  m.crate.next = s.c[1];
  return s.e;
}

/** Between snapshots: everyone else eases to where the host last had them, the splashes in the air fly on */
export function easeGuest(m: MatchState, meId: number, targets: NetTargets, dt: number): void {
  const k = 1 - Math.exp(-14 * dt);
  for (const a of m.athletes) {
    if (a.id === meId) continue;
    const i = a.id;
    const [px, pz] = [a.x, a.z];
    if (Math.hypot(targets.x[i] - a.x, targets.z[i] - a.z) > 4) {
      // a respawn or a long gap: jump, do not slide across the pitch
      a.x = targets.x[i];
      a.y = targets.y[i];
      a.z = targets.z[i];
    } else {
      a.x += (targets.x[i] - a.x) * k;
      a.y += (targets.y[i] - a.y) * k;
      a.z += (targets.z[i] - a.z) * k;
    }
    // where they go, for the arc's lead
    if (dt > 0 && Math.hypot(a.x - px, a.z - pz) < 1.5) {
      const s = 1 - Math.exp(-10 * dt);
      a.vx += ((a.x - px) / dt - a.vx) * s;
      a.vz += ((a.z - pz) / dt - a.vz) * s;
    } else a.vx = a.vz = 0;
    a.heading += Math.atan2(Math.sin(targets.heading[i] - a.heading), Math.cos(targets.heading[i] - a.heading)) * k;
  }
  for (const p of m.pieces) {
    const g = GEAR[p.kind];
    p.vy -= g.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
  }
}
