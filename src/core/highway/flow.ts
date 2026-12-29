import { DRIVE_SPECS, boxesMeet, knock, topple, type Box, type Drive, type DriveEvent, type MountId } from '../ride/drive';
import type { Wall } from '../ride/rideGround';
import { RIDE, TRAFFIC, heavy, multOf, rideRandom, type TrafficKind } from '../ride/rideRules';
import { turnTo } from '../ride/roads';
import type { MountNews } from '../world/bicycle';
import { ENDS, LINK, ROAD, along, at, offRoad, railOff, roadAt, type Along, type Off, type Spot } from './route';

/**
 * Everybody else on the highway and on the service road beside it. Each keeps left, has a pace of its own, brakes for whoever is before it (you too), goes
 * round when the other lane is free and comes back; the horn asks the one before you to move over. Passing close fills the boost, one after another more of
 * it; so does the calm air behind a bus or a lorry. They are solid, and most of them far heavier than you. On the road's own numbers (route.ts), pure:
 * the page and verify drive the same flow
 */
export interface Goer {
  id: number;
  kind: TrafficKind;
  /** the highway, or the road to it */
  road: 'highway' | 'link';
  /** with the road's own numbers, or against them */
  way: 1 | -1;
  s: number;
  /** beside the middle of its carriageway, + to its own left */
  off: number;
  /** 0 the slow lane, 1 the fast one */
  lane: 0 | 1;
  v: number;
  pace: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** nose up or down the climb */
  pitch: number;
  age: number;
  /** seconds held up, till it may change lanes again, since a bump shook it, since you ran into it, still over to the side for you */
  waits: number;
  cool: number;
  shaken: number;
  hit: number;
  aside: number;
  /** how far ahead of you it was last frame */
  ahead: number;
  phase: number;
  paint: number;
  shirt: number;
  /** 0..1, small at the barricades where the road is shut for you and not for them */
  scale: number;
}
export interface Flow {
  goers: Goer[];
  random: () => number;
  nextId: number;
  time: number;
  /** how many at most on the highway your way, coming the other way, and on the road to it */
  slots: readonly [number, number, number];
  /** which way along it you go */
  dir: 1 | -1;
  look: number;
  toot: number;
  grace: number;
  chain: number;
  chainLeft: number;
  near: number;
  /** 0..1 in the calm behind something big, and since when that is news */
  slip: number;
}

/** What they do on an open road, units a second (13 is a bus's sixty), and how often each comes, there and on the service road */
export const GO: Record<TrafficKind, { pace: number; highway: number; link: number }> = {
  car: { pace: 16.5, highway: 0.29, link: 0.04 },
  bike: { pace: 12.6, highway: 0.17, link: 0.3 },
  lorry: { pace: 10.4, highway: 0.17, link: 0 },
  bus: { pace: 13, highway: 0.15, link: 0 },
  scooter: { pace: 9.8, highway: 0.11, link: 0.3 },
  auto: { pace: 7.8, highway: 0.08, link: 0.2 },
  cycle: { pace: 4.2, highway: 0.03, link: 0.16 },
};
const KINDS = Object.keys(GO) as TrafficKind[];
/** From how far off to how far they are kept, ahead of you and behind; on the road to the highway nearer */
export const REACH = { near: 46, far: 330, gone: 352, behind: 95, lost: 120, link: 130 } as const;
const LANES = [ROAD.lane, -ROAD.lane] as const;
/** The calm behind something big: from its tail so far, so far to either side of its middle */
export const SLIP_STREAM = { near: 0.6, far: 13, wide: 1.05, pace: 8, fill: 0.34 } as const;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const createFlow = (seed: number, slots: readonly [number, number, number] = [9, 5, 3]): Flow => ({
  goers: [], random: rideRandom(seed), nextId: 1, time: 0, slots, dir: 1, look: 0, toot: 0, grace: 0, chain: 0, chainLeft: 0, near: 0, slip: 0,
});

const _s: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
const _t: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
function place(g: Goer, drift = 0): void {
  if (g.road === 'highway') {
    const gap = at(g.s, 0, _s).gap;
    at(g.s, g.way * (gap + g.off), _s);
    const ahead = at(g.s + g.way * 2, 0, _t).y;
    g.y = _s.y;
    g.pitch = -Math.atan2(ahead - _s.y, 2);
    g.x = _s.x;
    g.z = _s.z;
    g.yaw = _s.yaw + (g.way < 0 ? Math.PI : 0) + drift;
    g.scale = clamp(Math.min(g.s - ENDS.from, ENDS.to - g.s) / 24, 0, 1);
    return;
  }
  roadAt(LINK, g.s, _s);
  const yaw = _s.yaw + (g.way < 0 ? Math.PI : 0);
  g.x = _s.x + Math.cos(yaw) * g.off;
  g.z = _s.z - Math.sin(yaw) * g.off;
  g.y = g.pitch = 0;
  g.yaw = yaw + drift;
  g.scale = clamp(Math.min(g.s, LINK.length - g.s) / 16, 0, 1);
}

/** Where you are on those numbers */
export interface Here {
  road: 'highway' | 'link' | null;
  s: number;
  /** highway: beside its middle; the road to it: beside its own */
  d: number;
  gap: number;
  /** the highway's own numbers wherever you are, for who is to be seen on it */
  hs: number;
  hd: number;
  /** along the road to it, and how far off that one is */
  ls: number;
  ld: number;
}
const _a: Along = { s: 0, d: 0 };
const _o: Off = { off: 0, x: 0, z: 0, at: 0 };
export const newHere = (): Here => ({ road: null, s: 0, d: 0, gap: 0, hs: 0, hd: 0, ls: 0, ld: 0 });
export function hereAt(x: number, z: number, out: Here): Here {
  along(x, z, _a);
  out.hs = _a.s;
  out.hd = _a.d;
  out.gap = at(_a.s, 0, _s).gap;
  if (z < 330) {
    offRoad(LINK, x, z, _o);
    out.ls = _o.at;
    roadAt(LINK, _o.at, _t);
    out.ld = (x - _o.x) * Math.cos(_t.yaw) - (z - _o.z) * Math.sin(_t.yaw);
  } else out.ld = 999;
  out.road = Math.abs(out.hd) < railOff(out.gap) + 0.8 ? 'highway' : Math.abs(out.ld) < 7 ? 'link' : Math.abs(out.hd) < ROAD.limit + 1 ? 'highway' : null;
  out.s = out.road === 'link' ? out.ls : out.hs;
  out.d = out.road === 'link' ? out.ld : out.hd;
  return out;
}
const _here = newHere();
/** Beside the middle of the carriageway of somebody going `way`, + to their left */
const offIn = (h: Here, way: 1 | -1): number => (h.road === 'highway' ? way * h.d - h.gap : way * h.d);

function someone(f: Flow, road: Goer['road'], way: 1 | -1, s: number): Goer | null {
  let pick = f.random() * KINDS.reduce((n, k) => n + GO[k][road], 0);
  const kind = KINDS.find((k) => (pick -= GO[k][road]) <= 0) ?? 'car';
  const spec = TRAFFIC[kind];
  const lane = road === 'highway' && (kind === 'car' ? f.random() < 0.55 : (kind === 'bus' || kind === 'lorry') && f.random() < 0.22) ? 1 : 0;
  for (const o of f.goers) if (o.road === road && o.way === way && (o.lane === lane || road === 'link') && Math.abs(o.s - s) < 9 + (TRAFFIC[o.kind].length + spec.length) / 2) return null;
  const g: Goer = {
    id: f.nextId++, kind, road, way, s, lane, off: 0, v: 0, pace: GO[kind].pace * (0.88 + f.random() * 0.26) * (road === 'link' ? 0.72 : 1), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, age: 0, waits: 0, cool: 1 + f.random() * 4, shaken: 9, hit: 9, aside: 0,
    ahead: 999, phase: f.random() * 6.28, paint: Math.floor(f.random() * 6), shirt: Math.floor(f.random() * 6), scale: 1,
  };
  g.v = g.pace;
  g.off = homeOf(g);
  place(g);
  return g;
}
/** Where in its carriageway it likes to be: the small ones by the edge */
function homeOf(g: Goer): number {
  if (g.road === 'link') return g.kind === 'cycle' ? 1.75 : 1.2;
  return LANES[g.lane] + (g.lane ? 0 : g.kind === 'cycle' ? 0.95 : g.kind === 'scooter' || g.kind === 'bike' ? 0.45 : g.kind === 'auto' ? 0.3 : 0);
}
/** Nobody of `road` going `way` beside `s` in that lane: from so far behind to so far ahead of it */
function free(f: Flow, g: Goer, lane: 0 | 1, h: Here, me: Drive, mine: number): boolean {
  const mid = LANES[lane];
  const clear = (off: number, s: number, v: number, half: number, long: number): boolean => {
    if (Math.abs(off - mid) > half + TRAFFIC[g.kind].width / 2 + 0.35) return true;
    const ds = (s - g.s) * g.way;
    const room = (long + TRAFFIC[g.kind].length) / 2;
    return ds > 0 ? ds > room + 7 + Math.max(0, g.pace - v) * 1.2 : -ds > room + 3 + Math.max(0, v - g.v) * 1.6;
  };
  for (const o of f.goers) if (o !== g && o.road === 'highway' && o.way === g.way && !clear(o.off, o.s, o.v, TRAFFIC[o.kind].width / 2, TRAFFIC[o.kind].length)) return false;
  return h.road !== 'highway' || clear(offIn(h, g.way), h.s, me.vx * Math.sin(g.yaw) + me.vz * Math.cos(g.yaw), 0.4, mine);
}

/** They come and go out of sight, more of them your way than against you */
function people(f: Flow, h: Here): void {
  const gone = (g: Goer): boolean => {
    if (g.road === 'link') return Math.abs(g.s - h.ls) > REACH.link + 30 || h.ld === 999 || g.s < 3 || g.s > LINK.length - 3;
    const ahead = (g.s - h.hs) * f.dir;
    return Math.abs(h.hd) > 95 || ahead > REACH.gone || ahead < -REACH.lost || g.s < ENDS.from + 1 || g.s > ENDS.to - 1;
  };
  for (let i = f.goers.length - 1; i >= 0; i--) if (gone(f.goers[i])) f.goers.splice(i, 1);
  const count = (road: Goer['road'], way?: 1 | -1) => f.goers.filter((g) => g.road === road && (way === undefined || g.way === way)).length;
  if (Math.abs(h.hd) < 85) for (const [way, most] of [[f.dir, f.slots[0]], [-f.dir as 1 | -1, f.slots[1]]] as const) {
    const have = count('highway', way);
    if (have >= most) continue;
    // an empty road is filled at once, a running one from its far end; those faster than you come from behind
    const fresh = have < most / 2 && f.time < 2;
    const behind = way === f.dir && !fresh && f.random() < 0.22;
    const s = h.hs + f.dir * (fresh ? REACH.near + f.random() * (REACH.far - REACH.near) : behind ? -REACH.behind + f.random() * 8 : REACH.far - 70 + f.random() * 70);
    if (s < ENDS.from + 26 || s > ENDS.to - 26) continue;
    const g = someone(f, 'highway', way, s);
    if (g) f.goers.push(g);
  }
  if (h.ld !== 999 && Math.abs(h.ld) < 60 && count('link') < f.slots[2]) {
    const s = h.ls + (f.random() < 0.7 ? 1 : -1) * (60 + f.random() * (REACH.link - 60));
    if (s > 18 && s < LINK.length - 18) {
      const g = someone(f, 'link', f.random() < 0.5 ? 1 : -1, s);
      if (g) f.goers.push(g);
    }
  }
}

function drive(f: Flow, g: Goer, h: Here, me: Drive, mine: { width: number; length: number }, dt: number, news: MountNews[]): void {
  const spec = TRAFFIC[g.kind];
  g.age += dt;
  g.shaken += dt;
  g.hit += dt;
  g.cool -= dt;
  g.aside = Math.max(0, g.aside - dt);
  let want = g.pace;
  let byYou = false;
  const mind = (s: number, off: number, v: number, half: number, long: number, you: boolean) => {
    const ds = (s - g.s) * g.way;
    if (ds <= 0 || ds > 60 || Math.abs(off - g.off) > half + spec.width / 2 + 0.3) return;
    const clear = ds - (long + spec.length) / 2;
    const to = Math.max(0, v + (clear - 2.2 - g.v * 0.22) * 0.75);
    if (to < want) {
      want = to;
      byYou = you;
    }
  };
  for (const o of f.goers) if (o !== g && o.road === g.road && o.way === g.way) mind(o.s, o.off, o.v, TRAFFIC[o.kind].width / 2, TRAFFIC[o.kind].length, false);
  let against = false;
  if (h.road === g.road) {
    const off = offIn(h, g.way);
    const v = me.vx * Math.sin(g.yaw) + me.vz * Math.cos(g.yaw);
    mind(h.s, off, v, mine.width / 2, mine.length, true);
    const ds = (h.s - g.s) * g.way;
    // you, coming at it: it brakes, hugs its edge, and has something to say about it
    against = v < -2.5 && ds > 0 && ds < 34 && Math.abs(off - g.off) < 2.2;
    if (against) {
      want = Math.min(want, 3);
      g.aside = Math.max(g.aside, 1.2);
    }
    if ((against || (byYou && g.waits > 1.1)) && f.toot <= 0 && ds < 26) {
      f.toot = 2.8;
      news.push({ kind: 'toot', vehicle: g.kind, side: clamp(-turnTo(me.yaw, Math.atan2(g.x - me.x, g.z - me.z)), -1, 1) });
    }
  }
  if (g.shaken < 1) want *= 0.35;
  const held = want < g.pace - 1.2;
  g.waits = held ? g.waits + dt : Math.max(0, g.waits - dt * 2);
  if (g.road === 'highway' && g.cool <= 0 && g.kind !== 'cycle' && g.kind !== 'auto') {
    // round whoever holds it up; and back to the left when there is nobody there
    const to: 0 | 1 | null = held && g.waits > 0.7 ? (g.lane ? 0 : 1) : !held && g.lane === 1 && f.random() < dt * 0.5 ? 0 : null;
    if (to !== null && free(f, g, to, h, me, mine.length)) {
      g.lane = to;
      g.cool = 3 + f.random() * 3;
    }
  }
  g.v += clamp(want - g.v, -13 * dt, 2.8 * dt);
  g.s += g.v * g.way * dt;
  const sway = Math.sin(f.time * (0.5 + (g.id % 5) * 0.09) + g.phase) * spec.wander * 0.6;
  const edge = ROAD.half - spec.width / 2 - 0.05;
  const over = (g.road === 'link' ? ROAD.service : ROAD.half) - spec.width / 2 - 0.05;
  const goal = clamp(homeOf(g) + sway + (g.aside > 0 ? 0.6 : 0), -edge, over);
  const step = clamp((goal - g.off) * 1.6, -1.7, 1.7) * Math.min(1, g.v / 5) * dt;
  g.off += step;
  place(g, dt > 0 ? Math.atan2(step / dt, Math.max(4, g.v)) : 0);
}

const _mine: Box = { x: 0, z: 0, yaw: 0, half: 0, long: 0 };
const _their: Box = { x: 0, z: 0, yaw: 0, half: 0, long: 0 };
const _w: Wall = { nx: 0, nz: 0, depth: 0 };
const _d: DriveEvent[] = [];
/** You and them: apart again, each by the other's weight; and who was passed, how close. Returns what the boost is given */
function meet(f: Flow, me: Drive, kind: MountId, news: MountNews[]): number {
  const spec = DRIVE_SPECS[kind];
  let gain = 0;
  for (const g of f.goers) {
    const them = TRAFFIC[g.kind];
    if (Math.abs(g.x - me.x) > 14 || Math.abs(g.z - me.z) > 14) {
      g.ahead = (g.x - me.x) * Math.sin(me.yaw) + (g.z - me.z) * Math.cos(me.yaw);
      continue;
    }
    const [fx, fz] = [Math.sin(me.yaw), Math.cos(me.yaw)];
    Object.assign(_mine, { x: me.x, z: me.z, yaw: me.yaw, half: spec.width / 2, long: spec.length / 2 });
    Object.assign(_their, { x: g.x, z: g.z, yaw: g.yaw, half: them.width / 2, long: them.length / 2 });
    if (g.scale > 0.6 && boxesMeet(_mine, _their, _w)) {
      const stands = heavy(g.kind, kind);
      const share = stands ? 1 : them.mass / (them.mass + spec.mass);
      const { nx, nz, depth } = _w;
      const [ux, uz] = [Math.sin(g.yaw), Math.cos(g.yaw)];
      me.x += nx * depth * share;
      me.z += nz * depth * share;
      // the rest of the way is theirs
      g.off = clamp(g.off + (nx * -uz + nz * ux) * depth * (1 - share), -ROAD.half + 0.3, ROAD.half - 0.3);
      g.s -= (nx * ux + nz * uz) * depth * (1 - share) * g.way;
      const into = -((me.vx - ux * g.v) * nx + (me.vz - uz * g.v) * nz);
      if (into > 0) {
        const arm = clamp((g.x - me.x) * fx + (g.z - me.z) * fz, -spec.length / 2, spec.length / 2);
        knock(me, spec, nx, nz, into * 1.25, arm * 0.6, share);
        g.v = Math.max(0, g.v - into * 1.25 * (1 - share) * (nx * ux + nz * uz));
        const again = g.shaken < RIDE.bump.again || g.hit < RIDE.bump.again;
        if (into > 0.9) g.hit = 0;
        if (into > (again ? RIDE.bump.anew : RIDE.bump.hard) && f.grace <= 0) {
          f.grace = RIDE.bump.grace;
          f.chain = f.chainLeft = 0;
          if (spec.leans && into * share > RIDE.heavy.off) topple(me, 'knock', -(nx * fz - nz * fx) < 0 ? -1 : 1, _d);
          if (!stands) g.shaken = 0;
          news.push({ kind: 'bump', vehicle: g.kind }, ..._d);
          _d.length = 0;
        } else if (into > 0.9) news.push({ kind: 'wall', hard: into, side: nx * fz - nz * fx < 0 ? 1 : -1 });
      }
      place(g);
    }
    const [dx, dz] = [g.x - me.x, g.z - me.z];
    const ahead = dx * fx + dz * fz;
    const was = g.ahead;
    g.ahead = ahead;
    // abreast in between: that was the pass, whichever of the two was quicker
    if (was * ahead > 0 || was === 0 || Math.abs(was) > 8 || f.grace > 0 || Math.abs(me.speed) < RIDE.pace || g.age < 0.3 || me.fall > 0 || g.hit < 1.5) continue;
    const side = -dx * fz + dz * fx;
    const d = turnTo(me.yaw, g.yaw);
    const gap = Math.abs(side) - spec.width / 2 - (Math.abs(Math.sin(d)) * them.length + Math.abs(Math.cos(d)) * them.width) / 2;
    const tier = RIDE.near.findIndex((n) => gap <= n.gap);
    if (tier < 0) continue;
    f.chain++;
    f.near++;
    f.chainLeft = RIDE.chain.holds;
    const mult = multOf(f.chain);
    gain += 0.13 + 0.03 * mult;
    news.push({ kind: 'near', points: RIDE.near[tier].points * mult, side: side > 0 ? 1 : -1, oncoming: Math.cos(d) < -0.5, mult, tier: tier as 0 | 1 | 2 });
  }
  return gain;
}

/** One frame of them all round you. `horn`: you have just honked. What happened to you goes into `news`; returned: what the boost is given */
export function stepFlow(f: Flow, me: Drive, kind: MountId, horn: boolean, dt: number, news: MountNews[]): number {
  if (!(dt > 0)) return 0;
  const h = hereAt(me.x, me.z, _here);
  const spec = DRIVE_SPECS[kind];
  f.time += dt;
  f.toot -= dt;
  f.grace -= dt;
  f.look -= dt;
  if (h.road === 'highway' && Math.abs(me.speed) > 3) f.dir = Math.cos(turnTo(at(h.hs, 0, _s).yaw, me.yaw)) * me.speed < 0 ? -1 : 1;
  if (f.look <= 0) {
    f.look = f.time < 2 ? 0 : 0.2;
    people(f, h);
  }
  if (horn) for (const g of f.goers) {
    if (g.road !== h.road) continue;
    const ds = (h.s - g.s) * g.way;
    // the one just before you, going your way
    if (ds > 0 || ds < -26 || Math.abs(offIn(h, g.way) - g.off) > 1.8 || Math.cos(turnTo(me.yaw, g.yaw)) < 0.5) continue;
    g.aside = 3;
    if (g.lane === 1 && free(f, g, 0, { ...h, road: null }, me, 0)) {
      g.lane = 0;
      g.cool = 5;
    }
  }
  for (const g of f.goers) drive(f, g, h, me, spec, dt, news);
  let gain = meet(f, me, kind, news);
  // the calm behind something big
  let calm = false;
  if (h.road === 'highway' && me.speed > SLIP_STREAM.pace && me.fall <= 0) for (const g of f.goers) {
    if (g.road !== 'highway' || (g.kind !== 'bus' && g.kind !== 'lorry') || Math.cos(turnTo(me.yaw, g.yaw)) < 0.9) continue;
    const back = (g.s - h.s) * g.way - (TRAFFIC[g.kind].length + spec.length) / 2;
    if (back > SLIP_STREAM.near && back < SLIP_STREAM.far && Math.abs(offIn(h, g.way) - g.off) < SLIP_STREAM.wide) calm = true;
  }
  f.slip = clamp(f.slip + (calm ? dt * 2.5 : -dt * 3), 0, 1);
  gain += f.slip > 0.4 ? SLIP_STREAM.fill * dt : 0;
  if (f.chainLeft > 0) f.chainLeft -= dt;
  else f.chain = 0;
  if (me.fall > 0) f.chain = 0;
  return gain;
}
