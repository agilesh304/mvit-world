import { MOUNTS, SEATS, bikeLive, kindOf, ownKind, standBike, turnParts } from '../world/bicycle';
import { clampWalkable, inWalkable } from '../world/layout';
import { BARRICADES } from '../world/south/avenue';
import { outside } from '../highway/outside';
import { campusGround } from './campusGround';
import { DRIVE_SPECS, newDrive, stepDrive, type DriveEvent, type MountId } from './drive';
import type { RideGround, Wall } from './rideGround';
import { rideInput } from './rideLive';

/**
 * Riding about the campus with nobody waiting: a cycle, the scooter or the auto by the same rules as the 8:25 Rush (drive.ts: it leans, slides, leaps and
 * goes over) on the same ground (campusGround.ts), with a boost that fills up again by itself. Player steps it (`stepMount`) and sits the body on it;
 * MountScene.tsx takes what happened (`bikeLive.news`) and makes the picture and the sound of it. In the main chunk: getting on never waits for a download
 */
export const MOUNT = {
  boost: { least: 0.15, drain: 0.26, fill: 0.085 },
  /** seconds between two honks */
  horn: 0.32,
  /** news nobody has taken yet: the last few are enough */
  news: 24,
  /** how far a honk is heard by the people and the dog round about, units */
  heard: 7.5,
} as const;

/** Those left standing about, as circles: another cycle, the scooter, the auto. (x, z, radius), filled every step */
const around: Array<{ x: number; z: number; r: number }> = [];
const CIRCLES: Record<MountId, ReadonlyArray<readonly [number, number]>> = { moto: [[0.6, 0.33], [-0.55, 0.35]], cycle: [[0.35, 0.26], [-0.35, 0.26]], scooter: [[0.5, 0.33], [-0.45, 0.35]], auto: [[0.75, 0.5], [0, 0.58], [-0.7, 0.58]] };
/** Everything parked but the one ridden, for walkers and riders alike to stop at */
export function parkedRounds(out: Array<{ x: number; z: number; r: number }>, only: (kind: MountId) => boolean = () => true): number {
  let n = 0;
  for (let i = 0; i < MOUNTS; i++) {
    const own = i === bikeLive.bike;
    const kind = kindOf(i);
    if ((own && bikeLive.on) || !only(kind)) continue;
    const at = own ? bikeLive.pose : standBike(i);
    for (const [along, r] of CIRCLES[kind]) {
      const c = (out[n] ??= { x: 0, z: 0, r: 0 });
      c.x = at.x + Math.sin(at.yaw) * along;
      c.z = at.z + Math.cos(at.yaw) * along;
      c.r = r;
      n++;
    }
  }
  out.length = n;
  return n;
}

let base: RideGround | null = null;
/** The campus's own shapes are kept in cells that come round again some two thousand units off: past this nothing of it is asked for */
const CAMPUS = 600;
const byCampus = (x: number, z: number): boolean => Math.abs(x) < CAMPUS && Math.abs(z) < CAMPUS;
/** The way out through the barricades: shut until the road behind it is there */
const [G0, G1] = [BARRICADES.gaps[1][0], 1].map((t): readonly [number, number] => [BARRICADES.from[0] + (BARRICADES.to[0] - BARRICADES.from[0]) * t, BARRICADES.from[1] + (BARRICADES.to[1] - BARRICADES.from[1]) * t]);
const _far: Wall[] = [];
/** The campus and what is parked on it, and past its gate the highway (core/highway): one ground, so nobody riding out knows where one ends */
const ground: RideGround = {
  walls(x, z, r, out) {
    let n = byCampus(x, z) ? base!.walls(x, z, r, out) : 0;
    const road = outside.ground;
    const add = (nx: number, nz: number, depth: number) => {
      const w: Wall = (out[n++] ??= { nx: 0, nz: 0, depth: 0 });
      w.nx = nx;
      w.nz = nz;
      w.depth = depth;
    };
    if (road && !inWalkable(x, z)) {
      const m = road.walls(x, z, r, _far);
      for (let i = 0; i < m; i++) add(_far[i].nx, _far[i].nz, _far[i].depth);
    } else if (!road && x > G0[0] - 1 && x < G1[0] + 1) {
      const past = z + r - (G0[1] + ((G1[1] - G0[1]) * (x - G0[0])) / (G1[0] - G0[0]));
      if (past > 0 && past < 3) add(0, -1, past);
    }
    for (const c of around) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d >= r + c.r) continue;
      const w: Wall = (out[n++] ??= { nx: 0, nz: 0, depth: 0 });
      w.nx = d > 1e-5 ? (x - c.x) / d : 1;
      w.nz = d > 1e-5 ? (z - c.z) / d : 0;
      w.depth = r + c.r - d;
    }
    return n;
  },
  height: (x, z) => Math.max(byCampus(x, z) ? base!.height(x, z) : 0, outside.ground?.height(x, z) ?? 0),
  paved: (x, z) => (byCampus(x, z) && base!.paved(x, z)) || (outside.ground?.paved(x, z) ?? false),
  free: (x, z, r, over) => (!byCampus(x, z) || base!.free(x, z, r, over)) && (outside.ground?.free(x, z, r, over) ?? true) && (over !== undefined && over > 1.2 ? true : around.every((c) => Math.hypot(x - c.x, z - c.z) >= r + c.r)),
};
export function mountGround(): RideGround {
  base = campusGround(true);
  parkedRounds(around);
  return ground;
}

let horn = 0;
let hornAt = -9;
let clock = 0;
const _events: DriveEvent[] = [];
/** Up on it: standing still, where it stood */
export function mountUp(): void {
  const { pose, me } = bikeLive;
  pose.kind = ownKind();
  Object.assign(me, newDrive(pose.x, pose.z, pose.yaw));
  me.yf = me.yr = mountGround().height(pose.x, pose.z);
  Object.assign(bikeLive.body, { y: me.yf, pitch: 0, roll: 0 });
  bikeLive.boost = 1;
  bikeLive.boosting = false;
  bikeLive.news.length = 0;
  horn = rideInput.horn;
}

/** One frame of it, before anything draws (world/BikeLayer.tsx) */
export function stepMount(dt: number): void {
  if (!(dt > 0) || !bikeLive.on) return;
  const still = bikeLive.gliding;
  const kind = ownKind();
  const { me, news } = bikeLive;
  const g = mountGround();
  clock += dt;
  const input = still ? { steer: 0, gas: 0, brake: 0, boost: false } : rideInput;
  // ---- the boost: a pull at it empties it, and it fills up again by itself
  if (input.boost && !bikeLive.boosting && bikeLive.boost >= MOUNT.boost.least && input.brake < 0.1 && me.fall <= 0) {
    bikeLive.boosting = true;
    news.push({ kind: 'boost' });
  }
  if (bikeLive.boosting) {
    bikeLive.boost = Math.max(0, bikeLive.boost - MOUNT.boost.drain * dt);
    if (bikeLive.boost <= 0 || !input.boost || input.brake > 0.1 || me.fall > 0) bikeLive.boosting = false;
  } else bikeLive.boost = Math.min(1, bikeLive.boost + MOUNT.boost.fill * dt);

  const [x0, z0] = [me.x, me.z];
  stepDrive(me, kind, { steer: input.steer, gas: input.boost ? 1 : input.gas, brake: input.brake, boost: bikeLive.boosting }, g, dt, _events);
  // the edge of the world is a hedge like any other; past the gate the highway has its own (its walls push back before one is ever this far out)
  if (!inWalkable(me.x, me.z, 0.5) && !(outside.ground && outside.ground.room(me.x, me.z) > -2)) {
    const [x, z] = clampWalkable(me.x, me.z, 0.52);
    const [nx, nz] = [x - me.x, z - me.z];
    const d = Math.hypot(nx, nz) || 1;
    const into = -(me.vx * nx + me.vz * nz) / d;
    me.x = x;
    me.z = z;
    if (into > 0) {
      me.vx += (nx / d) * into * 1.2;
      me.vz += (nz / d) * into * 1.2;
      if (into > 0.8) _events.push({ kind: 'wall', hard: into, side: (nx * Math.cos(me.yaw) - nz * Math.sin(me.yaw)) / d < 0 ? 1 : -1 });
    }
  }
  if (!Number.isFinite(me.x + me.z + me.yaw)) Object.assign(me, newDrive(x0, z0, bikeLive.pose.yaw));
  news.push(..._events);
  _events.length = 0;
  if (rideInput.horn !== horn) {
    horn = rideInput.horn;
    if (clock - hornAt > MOUNT.horn && !still) {
      hornAt = clock;
      news.push({ kind: 'horn' });
    }
  }
  if (news.length > MOUNT.news) news.splice(0, news.length - MOUNT.news);
  Object.assign(bikeLive.pose, { x: me.x, z: me.z, yaw: Math.atan2(Math.sin(me.yaw), Math.cos(me.yaw)), y: (me.yf + me.yr) / 2 });
  turnParts(bikeLive.ride, me, kind, dt);
}

/** Where a foot goes down getting off: to the left, or whichever side is free */
export function stepOffMount(out: { x: number; z: number }): { x: number; z: number } {
  const { pose } = bikeLive;
  const kind = ownKind();
  const spec = DRIVE_SPECS[kind];
  const back = SEATS[kind].back;
  const [s, c] = [Math.sin(pose.yaw), Math.cos(pose.yaw)];
  const side = spec.width / 2 + (kind === 'cycle' ? 0.27 : 0.45);
  const g = campusGround(); // (nobody gets off out on the highway)
  for (const [across, along] of [[side, -back], [-side, -back], [side, -1], [-side, -1], [0, -spec.length / 2 - 0.5], [0, spec.length / 2 + 0.5]]) {
    out.x = pose.x + c * across + s * along;
    out.z = pose.z - s * across + c * along;
    if (g.free(out.x, out.z, 0.3) && inWalkable(out.x, out.z, 0.5)) return out;
  }
  out.x = pose.x - s * back;
  out.z = pose.z - c * back;
  return out;
}
