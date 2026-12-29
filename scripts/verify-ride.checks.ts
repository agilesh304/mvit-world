/**
 * The Campus Ride (core/ride), the feel of a Ground League match (core/league/combatFeel.ts) and the player's own look (core/data/look.ts),
 * played by `npm run verify` (scripts/verify-world.checks.tsx calls this): the very rules, meshes and numbers the page uses, no browser.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { COPY } from '../src/core/copy/dictionary';
import { BAGS, CUTS, HAIRS, OG, PRESETS, PRESET_IDS, SHIRTS, TROUSERS, WEAVES, isOg, packLook, presetOf, readLook, surpriseLook, type HeroLook, type LookPart } from '../src/core/data/look';
import { createHeroMaterial, dressHero } from '../src/core/characters/heroRig';
import { wearLook } from '../src/core/characters/heroLook';
import { playerLook } from '../src/core/characters/AvatarKit';
import { readCard, sameCard } from '../src/core/presence/crowd';
import { studioFrame, STUDIO_NEAREST } from '../src/core/scenic/lookStage';
import { DASH, KICKS, POPS, STREAK, addPop, handPose, kickHands, newDash, newHandFeel, newPops, newStreak, soakCall, soakPop, startDash, stepDash, stepHands, stepPops, streakLost } from '../src/core/league/combatFeel';
import { DRIVE, DRIVE_SPECS, newDrive, overAt, stepDrive, type Drive, type DriveEvent, type DriveInput, type MountId } from '../src/core/ride/drive';
import { HUMP, breakers, createGround, type RideGround, type Wall } from '../src/core/ride/rideGround';
import { ERRANDS, RIDE, TRAFFIC, createRide, heavy, pilot, rankOf, stationOf, stepRide, type RideEvent, type RideInput, type RideState, type RideVehicleId, type TrafficKind } from '../src/core/ride/rideRules';
import { STATIONS, STATION_IDS, beside, campusRoads, circuits, cueOf, nearestRoad, newSpot, newTrack, spotAt, trackOf, turnTo, wayTo, type CueKind, type StationId } from '../src/core/ride/roads';
import { RIDE_VEHICLES_MAX, TRAFFIC_KINDS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, showTraffic, trafficGeometry } from '../src/core/ride/trafficMesh';
import { CLOCK, COCKPIT, REVS, revsAt, cockpitGeometry, createCockpit, placeCockpit, setCockpit } from '../src/core/ride/cockpitMesh';
import { createGoalMark } from '../src/core/ride/rideFx';
import { drawBreakers } from '../src/core/ride/breakerMesh';
import { MARKS, createMarks } from '../src/core/ride/rideMarks';
import { newTumble, tumbleAt } from '../src/core/ride/tumble';
import { WAY, makeWay, newAside } from '../src/core/ride/makeWay';
import { MOUNT, mountGround, mountUp, parkedRounds, stepMount, stepOffMount } from '../src/core/ride/mount';
import { dialOf, kmh, rideInput, releaseRide } from '../src/core/ride/rideLive';
import { helmet } from '../src/core/ride/helmet';
import { drawMoto } from '../src/core/ride/motoMesh';
import { createFigureRig, figureMark, poseFigure } from '../src/core/avatar/rig';
import { BONE } from '../src/core/avatar/skeleton';
import { LENS, newFeel, pitchOf, feelEvent, stepFeel, heightOf } from '../src/core/ride/rideLens';
import { ENGINES, SHUT, SYNTH_RATE, dustSound, engineLoop, engineStart, engineStop, freewheelLoop, hornSound, landSound, spillSound, squealLoop } from '../src/core/ride/rideSynth';
import { GeoBuilder } from '../src/core/world/geo';
import { MOUNTS, MOUNT_STAND, SEATS, bikeLive, bikeNear, kindOf, reachOf, standBike } from '../src/core/world/bicycle';
import { MOUNT_MAX, SHADE_MAX, createMountMesh, createMountShade, placeMount, placeShade } from '../src/core/world/mountMesh';
import { HERO_BONE, createHeroRig, heroGreetHand, heroJoints, poseHero, rideFoot, rideGrip, rideLeg, type HeroPose } from '../src/core/characters/heroRig';
import { MAX_LIVE, RIDE as RIDING, RIDE_DOWN, packPose, readMount, readPose } from '../src/core/presence/crowd';
import { inWalkable } from '../src/core/world/layout';
import { RIDE_ARRIVAL, RIDE_SHADOW, RIDE_STAND } from '../src/core/ride/stand';
import { campusRide } from '../src/core/ride/campusRide';
import { SPOTS, spotNear } from '../src/core/world/spots';
import { buildCampus } from '../src/core/world/build';
import { buildFoliagePlan, canopiesOf } from '../src/core/world/foliage';

type Check = (name: string, ok: boolean, detail?: string) => void;
type HitAt = (x: number, z: number, r: number) => string | null;
const voices = Object.entries(COPY);
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const IDLE: RideInput = { steer: 0, gas: 0, brake: 0, boost: false, horn: 0, reset: 0 };
const VEHICLES = ['scooter', 'auto'] as const;
const ENGINED = ['scooter', 'auto', 'moto'] as const;
const MACHINES: readonly MountId[] = ['cycle', 'scooter', 'auto', 'moto'];

/** How deep the bodywork stands in something solid: nothing, or the hair's breadth the next step pushes it out of */
const _walls: Wall[] = [];
function stuckIn(ground: RideGround, vehicle: MountId, d: Drive): number {
  const { width, length } = DRIVE_SPECS[vehicle];
  let deep = 0;
  for (const arm of [length / 2 - width / 2, 0, width / 2 - length / 2]) {
    const n = ground.walls(d.x + Math.sin(d.yaw) * arm, d.z + Math.cos(d.yaw) * arm, width / 2, _walls);
    for (let i = 0; i < n; i++) deep = Math.max(deep, _walls[i].depth);
  }
  return deep;
}

/** One whole ride: how it went, and every rule it broke on the way */
function play(ground: RideGround, vehicle: RideVehicleId, seed: number, dt: number, drive: (r: RideState) => RideInput, bell?: number) {
  const r = createRide({ vehicle, seed, ground, ...(bell ? { bell } : {}) });
  const n: Partial<Record<RideEvent['kind'], number>> = {};
  const faults = new Set<string>();
  let steps = 0;
  let left = r.left;
  while (r.phase !== 'over' && steps++ < 700 / dt) {
    const from = [r.me.x, r.me.z];
    stepRide(r, dt, drive(r));
    const { me } = r;
    if (![me.x, me.z, me.yaw, me.speed, me.lean, me.yf, me.yr, r.left, r.score, r.boost].every(Number.isFinite)) faults.add('a number that is none');
    if (stuckIn(ground, vehicle, me) > 0.16) faults.add(`inside something at ${me.x.toFixed(1)}, ${me.z.toFixed(1)}`);
    if (Math.hypot(me.x - from[0], me.z - from[1]) > 26 * dt + 1.2 && !r.events.some((e) => e.kind === 'reset')) faults.add('it jumped');
    if ((me.fall <= 0 && Math.abs(me.lean) > 0.86) || Math.abs(me.lean) > 1.4 || me.yf < -0.01 || me.yf > 1.6) faults.add('fell over without a word, or flew off');
    if (r.left > RIDE.most + 1e-6) faults.add('more than a minute to the bell');
    if (r.boost < -1e-6 || r.boost > 1 + 1e-6) faults.add('the boost out of its meter');
    if (r.traffic.length > r.slots) faults.add('too much traffic');
    for (const e of r.events) {
      n[e.kind] = (n[e.kind] ?? 0) + 1;
      if (e.kind === 'goal' && !(r.left > left)) faults.add('a stop gave no time');
      if ((e.kind === 'bump' || e.kind === 'fall') && r.chain !== 0) faults.add(`a ${e.kind} kept the chain`);
    }
    r.events.length = 0;
    left = r.left;
  }
  if (r.phase !== 'over') faults.add('it never ended');
  return { r, n, faults: [...faults] };
}

export function rideChecks(check: Check, hitAt: HitAt): void {
  // the very ground the page rides on: the campus's own solids, kerbs and paving, and its trees at their thickest
  const campus = buildCampus();
  const ground = createGround({
    solids: campus.solids, paved: campus.context.paved, trunks: canopiesOf(buildFoliagePlan(campus.context, 1)).map((c) => ({ x: c.foot?.[0] ?? c.x, z: c.foot?.[1] ?? c.z, trunkR: c.trunkR })),
  });
  const net = campusRoads();
  const at = newSpot();

  // ---- the roads
  {
    const faults: string[] = [];
    let far = 0;
    for (const road of net.roads)
      for (let s = 0; s <= road.length; s += 0.5) {
        spotAt(road, s, at);
        for (const k of [-1, 0, 1]) {
          const [x, z] = beside(at, k * (road.half - 0.55));
          if (!ground.free(x, z, 0.34)) faults.push(`road ${road.id} blocked at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
    for (const c of circuits()) for (let i = 0; i < c.xs.length; i += 2) if (!ground.free(c.xs[i], c.zs[i], 0.5)) faults.push(`the traffic's round blocked at ${c.xs[i].toFixed(1)}, ${c.zs[i].toFixed(1)}`);
    for (const a of STATION_IDS) {
      const from = net.stations[a];
      if (!ground.free(from.x, from.z, 0.6)) faults.push(`no room at ${a}`);
      for (const b of STATION_IDS) {
        const { length } = wayTo(net, from, net.stations[b], null);
        if (!Number.isFinite(length)) faults.push(`no way from ${a} to ${b}`);
        far = Math.max(far, length);
      }
    }
    // each speed breaker square across the middle of its road, as high in the wheels as it is drawn, clear to either side of it
    const b0 = breakers();
    for (const b of b0) {
      const on = nearestRoad(net, b.x, b.z);
      const name = `the speed breaker at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`;
      if (Math.abs(ground.height(b.x, b.z) - HUMP.high) > 0.03) faults.push(`${name} is none`);
      if (on.off > 0.6) faults.push(`${name} is ${on.off.toFixed(1)} off its road`);
      spotAt(net.roads[on.road], on.s, at);
      if (Math.abs(Math.sin(at.yaw - b.yaw)) > 0.12) faults.push(`${name} lies crooked`);
      if (b.half < net.roads[on.road].half - 0.4) faults.push(`${name} can be ridden round`);
      for (const k of [-6, 6]) if (!ground.free(b.x + Math.sin(b.yaw) * k, b.z + Math.cos(b.yaw) * k, 0.6)) faults.push(`no way up to ${name}`);
    }
    check('the Campus Ride\'s roads: nothing solid on them or on the traffic\'s rounds, a way from every stop to every other, and the speed breakers lie across them',
      faults.length === 0, faults.slice(0, 4).join('; ') || `${net.roads.length} roads, ${STATION_IDS.length} stops at most ${far.toFixed(0)} units apart, ${b0.length} speed breakers`);
  }

  // ---- the driving: on a floor of its own, and against the campus's walls
  {
    const faults: string[] = [];
    const said: string[] = [];
    const floor: RideGround = { walls: () => 0, height: () => 0, paved: () => true, free: () => true };
    const run = (vehicle: MountId, g: RideGround, d: Drive, input: Partial<DriveInput>, seconds: number, dt: number, events: DriveEvent[] = []) => {
      for (let t = 0; t < seconds - 1e-9; t += dt) stepDrive(d, vehicle, { steer: 0, gas: 0, brake: 0, boost: false, ...input }, g, dt, events);
      return d;
    };
    for (const vehicle of MACHINES) {
      const spec = DRIVE_SPECS[vehicle];
      const seen = [1 / 120, 1 / 60, 1 / 20].map((dt) => {
        const d = newDrive(0, 0, 0);
        let up = 0;
        while (d.speed < spec.cruise * 0.8 && up < 9) up += (run(vehicle, floor, d, { gas: 1 }, dt, dt), dt);
        run(vehicle, floor, d, { gas: 1 }, 6, dt);
        const top = d.speed;
        if (Math.abs(d.x) > 1e-6 || Math.abs(d.yaw) > 1e-6) faults.push(`${vehicle}: it steers by itself`);
        const z = d.z;
        while (d.speed > 0.1) run(vehicle, floor, d, { brake: 1 }, dt, dt);
        const stop = d.z - z;
        run(vehicle, floor, d, { brake: 1 }, 1.5, dt);
        const back = d.speed;
        // round to the left, bars right over, as fast as is safe: how tight, which way it leans, and it stays up for good
        const c = newDrive(0, 0, 0);
        c.vz = c.speed = spec.safe * 0.9;
        const seenUp: DriveEvent[] = [];
        for (let t = 0; t < 4; t += dt) run(vehicle, floor, c, { gas: c.speed < spec.safe * 0.9 ? 1 : 0, steer: -1 }, dt, dt, seenUp);
        const radius = c.speed / Math.abs(c.yawRate);
        if (!(c.yaw > 0.5) || (spec.leans ? !(c.lean > 0.3) : !(c.lean < -0.05))) faults.push(`${vehicle}: turns ${c.yaw.toFixed(2)}, leans ${c.lean.toFixed(2)}`);
        if (seenUp.some((e) => e.kind === 'fall')) faults.push(`${vehicle}: falls at a pace that is safe`);
        const roll = run(vehicle, floor, newDrive(0, 0, 0), { gas: 1 }, 2, dt);
        run(vehicle, floor, roll, {}, 14, dt);
        if (Math.abs(roll.speed) > 0.05) faults.push(`${vehicle}: never rolls out`);
        return { up, top, stop, back, radius };
      });
      for (const o of seen) {
        if (!(o.up > 0.7 && o.up < 3) || Math.abs(o.top - spec.cruise) > 0.6 || !(o.stop > 1.8 && o.stop < (vehicle === 'moto' ? 14 : 9)) || !(o.back < -1.2 && o.back > -4) || !(o.radius > 3 && o.radius < (vehicle === 'moto' ? 13 : 9))) faults.push(`${vehicle}: ${JSON.stringify(o)}`);
        if (Math.abs(o.stop - seen[0].stop) > 0.9 || Math.abs(o.up - seen[0].up) > 0.12 || Math.abs(o.radius - seen[0].radius) > 0.6) faults.push(`${vehicle}: rides differently at 20 pictures a second`);
      }
      said.push(`${vehicle}: quick in ${seen[0].up.toFixed(1)} s, stops in ${seen[0].stop.toFixed(1)} units, turns in ${seen[0].radius.toFixed(1)}`);
      // broken input is no input
      const d = run(vehicle, floor, newDrive(0, 0, 0), { steer: NaN, gas: Infinity, brake: NaN }, 1, 1 / 60);
      if (![d.x, d.z, d.yaw, d.speed].every(Number.isFinite)) faults.push(`${vehicle}: a broken number got through`);
    }
    // flat out with the bars anywhere from all over the campus, in the coarsest frames there are: never through a wall
    let seed = 41;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let hits = 0;
    for (let i = 0; i < 60; i++) {
      const vehicle = MACHINES[i % MACHINES.length];
      const road = net.roads[Math.floor(random() * net.roads.length)];
      spotAt(road, random() * road.length, at);
      const d = newDrive(at.x, at.z, random() * 6.28);
      for (let k = 0; k < 90; k++) {
        const events: DriveEvent[] = [];
        stepDrive(d, vehicle, { steer: Math.sin(i + k * 0.13), gas: 1, brake: 0, boost: true }, ground, 1 / 20, events);
        hits += events.filter((e) => e.kind === 'wall').length;
        if (stuckIn(ground, vehicle, d) > 0.3) faults.push(`through a wall at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`);
        if (Math.abs(d.x) > 130 || d.z < -110 || d.z > 186) faults.push(`off the campus at ${d.x.toFixed(0)}, ${d.z.toFixed(0)}`);
      }
    }
    check('the driving is the player\'s alone and rides the same at 120, 60 and 20 pictures a second: throttle, brake, reverse, a cycle and a scooter that lean in and an auto that rolls out, safe bends that stay safe, and no wall ever driven through',
      faults.length === 0 && hits > 40, [...new Set(faults)].slice(0, 4).join('; ') || `${said.join('; ')}; ${hits} walls met`);
  }

  // ---- what makes them come alive: speed breakers that throw, bends that throw you off, and weights
  {
    const faults: string[] = [];
    const said: string[] = [];
    const flat: RideGround = { walls: () => 0, height: () => 0, paved: () => true, free: () => true };
    const hump: RideGround = { ...flat, height: (_x, z) => (Math.abs(z - 10) < HUMP.long / 2 ? HUMP.high * 0.5 * (1 + Math.cos(((z - 10) / HUMP.long) * 2 * Math.PI)) : 0) };
    /** At `pace` over a hump: how high its middle goes, for how long it flies, and what the springs do about it */
    const leap = (kind: MountId, pace: number, dt: number) => {
      const d = newDrive(0, 0, 0);
      d.vz = d.speed = pace;
      const feel = newFeel();
      const events: DriveEvent[] = [];
      let [up, nose, sag, rest, air] = [0, 0, 0, 0, 0];
      for (let t = 0; t < 3; t += dt) {
        stepDrive(d, kind, { steer: 0, gas: d.speed < pace ? 1 : 0, brake: 0, boost: pace > DRIVE_SPECS[kind].cruise }, hump, dt, events);
        for (const e of events.splice(0)) {
          feelEvent(feel, e, false);
          if (e.kind === 'land') air = Math.max(air, e.seconds);
          if (e.kind === 'fall') faults.push(`${kind}: a speed breaker taken straight throws it over`);
        }
        stepFeel(feel, d, dt, { boosting: false, calm: false });
        up = Math.max(up, (d.yf + d.yr) / 2);
        nose = Math.max(nose, Math.abs(pitchOf(feel, DRIVE_SPECS[kind])));
        if (up > 0.05 && d.air === 0) sag = Math.min(sag, heightOf(feel));
        rest = Math.abs(heightOf(feel));
      }
      return { up, nose, sag, rest, air };
    };
    for (const kind of MACHINES) {
      const { cruise, boost } = DRIVE_SPECS[kind];
      const [slow, quick, flatOut] = [2, cruise, boost].map((pace) => leap(kind, pace, 1 / 60));
      const coarse = leap(kind, boost, 1 / 20);
      said.push(`${kind} ${quick.up.toFixed(2)}/${flatOut.up.toFixed(2)}`);
      if (slow.air > 0.1 || slow.up > HUMP.high + 0.06) faults.push(`${kind}: at a crawl it leaps ${slow.up.toFixed(2)}`);
      if (!(quick.air > 0.17 && quick.up > HUMP.high * (kind === 'cycle' ? 1.2 : 1.8) && flatOut.up > quick.up * (kind === 'moto' ? 1 : 1.25) && flatOut.up < 1.2 && flatOut.air < 0.8)) faults.push(`${kind}: over a speed breaker ${quick.up.toFixed(2)} for ${quick.air.toFixed(2)} s, flat out ${flatOut.up.toFixed(2)} for ${flatOut.air.toFixed(2)} s`);
      // down again its springs give and come back, and are at rest within three seconds
      if (!(flatOut.sag < -0.03) || flatOut.rest > 0.02) faults.push(`${kind}: the springs give ${flatOut.sag.toFixed(3)} and rest at ${flatOut.rest.toFixed(3)}`);
      if (Math.abs(coarse.up - flatOut.up) > 0.14) faults.push(`${kind}: leaps ${coarse.up.toFixed(2)} at 20 pictures a second, ${flatOut.up.toFixed(2)} at 60`);
    }
    // the campus's own: ridden over flat out, every one of them throws
    for (const b of breakers()) {
      const d = newDrive(b.x - Math.sin(b.yaw) * 5, b.z - Math.cos(b.yaw) * 5, b.yaw);
      Object.assign(d, { vx: Math.sin(b.yaw) * 12, vz: Math.cos(b.yaw) * 12, speed: 12, yf: ground.height(b.x - Math.sin(b.yaw) * 5, b.z - Math.cos(b.yaw) * 5) });
      const got: DriveEvent[] = [];
      for (let t = 0; t < 1; t += 1 / 60) stepDrive(d, 'scooter', { steer: 0, gas: 1, brake: 0, boost: false }, ground, 1 / 60, got);
      if (!got.some((e) => e.kind === 'land' && e.seconds > 0.25)) faults.push(`nothing leaps at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`);
    }
    check('a speed breaker taken at speed throws a cycle, a scooter and an auto clear of the road, higher the faster, and their springs give under the landing; at a crawl it is only a bump',
      faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `up at the cruise and flat out: ${said.join(', ')} units, a hump ${HUMP.high}`);

    // over it goes: bars right over and flat out. Before that a shake and a squeal; after it, up again by itself
    const bends: string[] = [];
    const told: string[] = [];
    const whip = (kind: MountId, pace: number, dt: number, steer = 1, seconds = 6) => {
      const d = newDrive(0, 0, 0);
      d.vz = d.speed = pace;
      const events: DriveEvent[] = [];
      let [at, up, skid, over, slid] = [0, 0, 0, 0, 0];
      let from: [number, number] = [0, 0];
      let turned = 0;
      for (let t = dt; t < seconds && !up; t += dt) {
        stepDrive(d, kind, { steer: t < 3 || at ? steer : 0, gas: d.speed < pace ? 1 : 0.2, brake: 0, boost: pace > DRIVE_SPECS[kind].cruise }, flat, dt, events);
        if (![d.x, d.z, d.yaw, d.lean].every(Number.isFinite)) bends.push(`${kind}: a number that is none`);
        for (const e of events.splice(0)) {
          if (e.kind === 'fall') {
            at = t;
            from = [d.x, d.z];
            turned = Math.abs(d.yaw);
            if (e.why !== 'bend' || (DRIVE_SPECS[kind].leans ? Math.sign(e.side) !== -Math.sign(steer) : Math.sign(e.side) !== Math.sign(steer))) bends.push(`${kind}: falls to the ${e.side > 0 ? 'left' : 'right'} for ${e.why}`);
          }
          if (e.kind === 'up') up = t;
        }
        if (!at) skid = Math.max(skid, d.skid);
        else if (!up) {
          over = Math.max(over, Math.abs(d.lean));
          slid = Math.hypot(d.x - from[0], d.z - from[1]);
        }
      }
      return { at, up, skid, over, slid, turned, d };
    };
    for (const kind of MACHINES) {
      const { cruise, boost, safe } = DRIVE_SPECS[kind];
      for (const pace of [safe * 0.7, safe]) if (whip(kind, pace, 1 / 60).at) bends.push(`${kind}: full bars at ${pace.toFixed(1)} throw it over`);
      const [fast, wild] = [whip(kind, cruise, 1 / 60), whip(kind, boost, 1 / 60)];
      const coarse = whip(kind, boost, 1 / 20);
      told.push(`${kind} ${fast.at ? `${fast.at.toFixed(1)} s at ${cruise}` : `never at ${cruise}`}, ${wild.at.toFixed(1)} s at ${boost}`);
      // a cycle has to be pedalled hard to come to grief; the other two do at their cruise, after a good second of shaking
      if (kind === 'cycle' ? fast.at > 0 : !(fast.at > 0.7 && fast.at < 1.7)) bends.push(`${kind}: at its cruise over after ${fast.at.toFixed(2)} s`);
      if (!(wild.at > 0.35 && wild.at < 1.1) || (fast.at > 0 && wild.at >= fast.at) || Math.abs(coarse.at - wild.at) > 0.16) bends.push(`${kind}: flat out over after ${wild.at.toFixed(2)} s, ${coarse.at.toFixed(2)} at 20 pictures a second`);
      if (wild.skid < 0.5) bends.push(`${kind}: no squeal before it (${wild.skid.toFixed(2)})`);
      if (!(wild.over > 1.15 && wild.slid > 2 && wild.slid < (kind === 'moto' ? 28 : 14))) bends.push(`${kind}: down to ${wild.over.toFixed(2)}, slides ${wild.slid.toFixed(1)}`);
      if (Math.abs(wild.up - wild.at - DRIVE.fall.up) > 0.05 || Math.abs(wild.d.lean) > 0.01 || Math.abs(wild.d.speed) > 1) bends.push(`${kind}: up again after ${(wild.up - wild.at).toFixed(2)} s`);
      // a flick of the bars round something is not a bend
      const d = newDrive(0, 0, 0);
      d.vz = d.speed = cruise;
      const events: DriveEvent[] = [];
      for (let t = 0; t < 2; t += 1 / 60) stepDrive(d, kind, { steer: t < 0.35 ? 1 : t < 0.7 ? -1 : 0, gas: 1, brake: 0, boost: false }, flat, 1 / 60, events);
      if (events.some((e) => e.kind === 'fall')) bends.push(`${kind}: a flick round something throws it over`);
    }
    if (overAt(0) !== 0 || overAt(1) < 0.99 || overAt(DRIVE.fall.up) > 0.01) bends.push('it does not lie down and stand up');
    // the rider beside it: off the seat, on their knees, laughing, back on it, and never a jump between two pictures
    const t0 = newTumble();
    for (const kind of MACHINES) {
      let last = { x: 0, z: 0 };
      let [knees, laugh] = [0, 0];
      for (let t = 0; t <= DRIVE.fall.up; t += 1 / 60) {
        tumbleAt(t, 1, kind, t0);
        if (Math.hypot(t0.x - last.x, t0.z - last.z) > 0.16) bends.push(`${kind}: the rider jumps`);
        last = { x: t0.x, z: t0.z };
        knees = Math.max(knees, t0.crouch);
        laugh = Math.max(laugh, t0.laugh);
      }
      if (knees < 0.9 || laugh < 0.9 || !tumbleAt(0, 1, kind, t0).seat || tumbleAt(1, 1, kind, t0).seat || !tumbleAt(DRIVE.fall.up, 1, kind, t0).seat || t0.off > 0.01) bends.push(`${kind}: the rider's two seconds`);
    }
    check('a bend taken too fast throws you off: a squeal first, then over to the inside (an auto to the outside), a slide, a laugh, and up again by itself; within the safe pace full bars never do, nor a quick flick round something',
      bends.length === 0, [...new Set(bends)].slice(0, 4).join('; ') || told.join('; '));
  }

  // ---- the arrow
  {
    const faults: string[] = [];
    const seen = new Set<CueKind>();
    const track = newTrack();
    for (const a of STATION_IDS)
      for (const b of STATION_IDS) {
        if (a === b) continue;
        const from = net.stations[a];
        const way = wayTo(net, from, net.stations[b], null);
        trackOf(net, way, track);
        // (from the Main Gate the walks begin with a hairpin, two units off: turning round is the word for it)
        if (Math.abs(turnTo(track.yaws[0], track.yaws[Math.min(track.n - 1, 3)])) > 1) continue;
        // set down on it facing along it: ahead, a turn or there, never back
        const cue = cueOf(track, track.xs[0], track.zs[0], track.yaws[0], 0);
        seen.add(cue.kind);
        if (cue.kind === 'back' || cue.kind === 'road' || !Number.isFinite(cue.metres)) faults.push(`${a} to ${b} starts with ${cue.kind}`);
        const wrong = cueOf(track, track.xs[0], track.zs[0], track.yaws[2] + Math.PI, 0);
        if (way.length > 20 && wrong.kind !== 'back') faults.push(`${a} to ${b} the wrong way round says ${wrong.kind}`);
        const off = cueOf(track, track.xs[0] + 9, track.zs[0], 0, 9);
        if (off.kind !== 'road' || Math.sign(off.angle) !== Math.sign(turnTo(0, Math.atan2(track.xs[Math.min(track.n - 1, 5)] - track.xs[0] - 9, track.zs[Math.min(track.n - 1, 5)] - track.zs[0])))) faults.push('off the road it does not point back');
      }
    // a turn to the left is a left on the sign: a road made up on the spot
    for (const side of [1, -1]) {
      for (let i = 0; i <= 60; i++) {
        track.xs[i] = i < 25 ? 0 : side * (i - 25);
        track.zs[i] = Math.min(i, 25);
        track.yaws[i] = i < 25 ? 0 : (side * Math.PI) / 2;
      }
      Object.assign(track, { n: 61, length: 60 });
      const cue = cueOf(track, 0, 0, 0, 0);
      if (cue.kind !== (side > 0 ? 'left' : 'right') || Math.abs(cue.metres - 24) > 3) faults.push(`a ${side > 0 ? 'left' : 'right'} in 25 says ${cue.kind} in ${cue.metres}`);
      seen.add(cue.kind);
    }
    for (const kind of ['left', 'right', 'straight'] as const) if (!seen.has(kind)) faults.push(`never ${kind}`);
    check('the direction sign: a left is a left and a right a right, as far off as they are; the wrong way round it says turn around, off the road it points back to it', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; '));
  }

  // ---- the rules
  {
    const faults: string[] = [];
    const goals: string[] = [];
    let least = Infinity;
    let sum = 0;
    for (const [vehicle, seed, dt] of [['scooter', 8, 1 / 60], ['auto', 22, 1 / 30], ['scooter', 22, 1 / 20], ['auto', 8, 1 / 60]] as const) {
      const g = play(ground, vehicle, seed, dt, (r) => pilot(r), 30);
      faults.push(...g.faults.map((f) => `${vehicle} ${seed}: ${f}`));
      goals.push(`${vehicle} ${g.r.stats.goals}`);
      least = Math.min(least, g.r.stats.goals);
      sum += g.r.stats.goals;
      if (!g.n.near || !g.n.mult || !g.n.over) faults.push(`${vehicle} ${seed}: no close pass, chain or bell`);
    }
    // hands off it stays where it is and still ends; the same seed is the same ride
    const idle = play(ground, 'scooter', 5, 1 / 30, () => IDLE, 20);
    faults.push(...idle.faults);
    if (idle.r.stats.goals || idle.r.stats.near) faults.push('it rides by itself');
    const [a, b] = [0, 1].map(() => play(ground, 'scooter', 9, 1 / 30, (r) => pilot(r), 14));
    if (a.r.score !== b.r.score || a.r.time !== b.r.time) faults.push('two rides from one seed differ');
    // wedged far off the road: one press and it stands on the road again, facing the way the arrow goes, nobody on top of it
    const r = createRide({ vehicle: 'auto', seed: 3, ground });
    while (r.phase !== 'ride') stepRide(r, 1 / 30, IDLE);
    Object.assign(r.me, newDrive(20, 60, 1));
    stepRide(r, 1 / 60, { ...IDLE, reset: 1 });
    const on = nearestRoad(net, r.me.x, r.me.z);
    if (on.off > net.roads[on.road].half || r.me.speed > 0.5 || stuckIn(ground, 'auto', r.me) > 0.05 || r.cue.kind === 'back' || r.cue.kind === 'road') faults.push(`back on the road it is ${on.off.toFixed(1)} off it and told ${r.cue.kind}`);
    if (r.traffic.some((t) => Math.hypot(t.x - r.me.x, t.z - r.me.z) < 3)) faults.push('set back on top of someone');
    check('the Campus Ride plays through at 60, 30 and 20 pictures a second: driven by the arrow it reaches stop after stop and always ends at the bell, never inside a wall; hands off, it goes nowhere; and there is a way back to the road',
      faults.length === 0 && sum >= 8 && least >= 1 && rankOf(0) === 'absent' && rankOf(99) === 'full' && stationOf(r).half > 1, [...new Set(faults)].slice(0, 4).join('; ') || `stops: ${goals.join(', ')}`);
  }
  {
    // one car standing on the avenue: past it is a close pass with the tier of its gap, into it is a bump, and into it again is not another
    const c = circuits()[0];
    let s = 0;
    for (let i = 0; i < c.xs.length; i++) if (Math.hypot(c.xs[i] + 26.2, c.zs[i] - 89) < 1 && Math.cos(c.yaws[i]) < 0) s = (i / (c.xs.length - 1)) * c.length;
    const meet = (clear: number) => {
      const r = createRide({ vehicle: 'scooter', seed: 4, ground });
      while (r.phase !== 'ride') stepRide(r, 1 / 60, IDLE);
      const t = { ...r.traffic[0], id: 999, kind: 'car' as const, circuit: 0, s, dir: 1 as const, off: -1.3, lane: -1.3, v: 0, pace: 0, moved: 0, waits: 0, age: 5, shaken: 9, phase: 0 };
      r.traffic = [t];
      r.slots = 1;
      spotAt(c, s, at);
      const [x, z] = beside(at, -1.3 + clear + (DRIVE_SPECS.scooter.width + TRAFFIC.car.width) / 2);
      Object.assign(r.me, newDrive(x - Math.sin(at.yaw) * 7, z - Math.cos(at.yaw) * 7, at.yaw), { vx: Math.sin(at.yaw) * 9, vz: Math.cos(at.yaw) * 9 });
      Object.assign(t, { x: at.x, z: at.z, yaw: at.yaw, ahead: 7 });
      const got: RideEvent[] = [];
      for (let i = 0; i < 120; i++) {
        stepRide(r, 1 / 60, { ...IDLE, gas: 1 });
        got.push(...r.events);
        r.events.length = 0;
      }
      return { got, r };
    };
    const tiers = RIDE.near.map((t) => ({ want: t.points, gap: t.gap - 0.12, ...meet(t.gap - 0.12) }));
    const wide = meet(1.5);
    const into = meet(-0.9);
    const near = (g: { got: RideEvent[] }) => g.got.find((e) => e.kind === 'near') as Extract<RideEvent, { kind: 'near' }> | undefined;
    const faults: string[] = [];
    for (const t of tiers) if (near(t)?.points !== t.want) faults.push(`a gap of ${t.gap.toFixed(2)} scored ${near(t)?.points ?? 'nothing'}, not ${t.want}`);
    if (near(wide)) faults.push('a wide pass scored');
    if (into.got.filter((e) => e.kind === 'bump').length !== 1) faults.push(`riding into it was ${into.got.filter((e) => e.kind === 'bump').length} bumps`);
    check('close passes score 125, 100 and 75 by the gap, a wide one nothing, and riding into a car is a bump, once', faults.length === 0, faults.join('; '));
  }

  {
    // everyone weighs what they weigh: into a bus nose first, from the side and from behind, it stands and you do not get through it
    const faults: string[] = [];
    const said: string[] = [];
    const c = circuits()[0];
    let s = 0;
    for (let i = 0; i < c.xs.length; i++) if (Math.hypot(c.xs[i] + 26.2, c.zs[i] - 89) < 1 && Math.cos(c.yaws[i]) < 0) s = (i / (c.xs.length - 1)) * c.length;
    const into = (vehicle: RideVehicleId, kind: TrafficKind, from: number, pace: number) => {
      const r = createRide({ vehicle, seed: 4, ground });
      while (r.phase !== 'ride') stepRide(r, 1 / 60, IDLE);
      r.events.length = 0;
      const t = { ...r.traffic[0], id: 999, kind, circuit: 0, s, dir: 1 as const, off: -1.3, lane: -1.3, v: 0, pace: 0, moved: 0, waits: 0, age: 5, shaken: 9, hit: 9, phase: 0 };
      r.traffic = [t];
      r.slots = 1;
      stepRide(r, 1 / 60, IDLE);
      const [x0, z0] = [t.x, t.z];
      const h = t.yaw + from;
      const back = (Math.abs(Math.cos(from)) > 0.5 ? TRAFFIC[kind].length : TRAFFIC[kind].width) / 2 + DRIVE_SPECS[vehicle].length / 2 + 2.5;
      Object.assign(r.me, newDrive(t.x - Math.sin(h) * back, t.z - Math.cos(h) * back, h), { vx: Math.sin(h) * pace, vz: Math.cos(h) * pace, speed: pace });
      let [moved, through, off] = [0, -Infinity, false];
      let after = pace;
      for (let i = 0; i < 90; i++) {
        stepRide(r, 1 / 60, { ...IDLE, gas: 1 });
        for (const e of r.events) if (e.kind === 'fall') off = true;
        r.events.length = 0;
        moved = Math.max(moved, Math.hypot(t.x - x0, t.z - z0));
        // how far the nose has got past the middle of it, along the way it was going
        if (i < 30) through = Math.max(through, (r.me.x - x0) * Math.sin(h) + (r.me.z - z0) * Math.cos(h));
        if (i < 45) after = Math.min(after, r.me.vx * Math.sin(h) + r.me.vz * Math.cos(h));
      }
      return { moved, through, off, after };
    };
    for (const vehicle of VEHICLES)
      for (const from of [Math.PI, Math.PI / 2, 0]) {
        const bus = into(vehicle, 'bus', from, 11);
        if (bus.moved > 0.08) faults.push(`a ${vehicle} moves a bus ${bus.moved.toFixed(2)}`);
        if (bus.through > 0) faults.push(`a ${vehicle} gets through a bus`);
        if (bus.after > 0.5) faults.push(`a ${vehicle} does not stop at a bus: ${bus.after.toFixed(1)}`);
        if (bus.off !== (vehicle === 'scooter')) faults.push(`a ${vehicle} at 11 into a bus ${bus.off ? 'falls' : 'stays up'}`);
      }
    const [cycle, auto, car] = (['cycle', 'auto', 'car'] as const).map((kind) => into('auto', kind, 0, 9).moved);
    said.push(`an auto at 9 moves a cycle ${cycle.toFixed(1)}, another auto ${auto.toFixed(1)}, a car ${car.toFixed(1)}, a bus not`);
    if (!(cycle > auto && auto > car)) faults.push(`knocked away: a cycle ${cycle.toFixed(2)}, an auto ${auto.toFixed(2)}, a car ${car.toFixed(2)}`);
    const w = DRIVE_SPECS;
    if (!(w.cycle.mass < w.scooter.mass && w.scooter.mass < w.auto.mass && w.auto.mass * 10 < TRAFFIC.bus.mass) || w.cycle.mass !== TRAFFIC.cycle.mass || w.scooter.mass !== TRAFFIC.scooter.mass || w.auto.mass !== TRAFFIC.auto.mass) faults.push('the weights are not in their order');
    if (!heavy('bus', 'auto') || heavy('auto', 'scooter') || heavy('cycle', 'scooter')) faults.push('who budges and who does not');
    check('everyone weighs what they weigh, a cycle less than a scooter less than an auto far less than a bus: ridden into flat out from any side a college bus does not budge, a scooter is off its wheels and an auto stops dead; lighter things are knocked away, the lighter the further',
      faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || said.join('; '));
  }

  soundChecks(check);
  mountChecks(check, hitAt, ground);

  // ---- what is drawn
  {
    const faults: string[] = [];
    const t = createTraffic(new THREE.MeshBasicMaterial(), false);
    let calls = 0;
    // (no lorry comes onto the campus: what is not there is not drawn)
    t.group.traverse((o) => void ((o as THREE.Mesh).isMesh && o !== t.kinds.lorry.mesh && calls++));
    if (TRAFFIC.lorry.share !== 0) faults.push('a lorry on the campus');
    let most = 0;
    for (const kind of TRAFFIC_KINDS) {
      const g = trafficGeometry(kind);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const spec = TRAFFIC[kind];
      most = Math.max(most, tris(g));
      if (!(g.attributes.position.array as Float32Array).every(Number.isFinite)) faults.push(`${kind}: broken`);
      // what it looks like is what it is bumped at: never more than a hand wider or longer
      if (b.max.x - b.min.x > spec.width + 0.42 || b.max.z - b.min.z > spec.length + 0.4 || b.min.y < -0.05) faults.push(`${kind}: ${(b.max.x - b.min.x).toFixed(2)} x ${(b.max.z - b.min.z).toFixed(2)} drawn, ${spec.width} x ${spec.length} in the rules`);
    }
    clearTraffic(t);
    for (let i = 0; i < 40; i++) placeVehicle(t, TRAFFIC_KINDS[i % TRAFFIC_KINDS.length], i, 0, 0, 0, 0, 0, 1, '#ffffff', '#ffffff', 1, 2);
    showTraffic(t);
    if (t.placed !== RIDE_VEHICLES_MAX) faults.push('more placed than there is room for');
    const mark = createGoalMark();
    // the speed breakers are part of the campus's own mesh: no draw call, and as high as the wheels feel them
    const drawn = new GeoBuilder();
    drawBreakers(drawn);
    const humps = drawn.build();
    humps.computeBoundingBox();
    if (Math.abs(humps.boundingBox!.max.y - HUMP.high - 0.012) > 0.01 || tris(humps) > 900) faults.push('the speed breakers are not as the wheels feel them');
    const cockpit = createCockpit(false);
    // the bars, from every lens a phone or a laptop has: both ends in the picture, the road over them free
    const lens = new THREE.PerspectiveCamera();
    const v = new THREE.Vector3();
    const pos = cockpitGeometry().attributes.position;
    // x: whose it is (0 the scooter's, 1 the auto's, 2 everyone's, 3 a cycle's, 4 the motorbike's); y: 1 turns with the bars; z: 2 skin
    const whose = cockpitGeometry().attributes.cockpit;
    const span = cockpitGeometry().attributes.cockpitSpan;
    const shares: string[] = [];
    for (const [k, kind] of [[3, 'cycle'], [0, 'scooter'], [1, 'auto'], [4, 'moto']] as const) for (const [fov, aspect] of [[LENS.land, 16 / 9], [LENS.land + LENS.boost, 16 / 9], [LENS.land, 844 / 390], [LENS.tall, 390 / 844], [LENS.tall + LENS.boost, 390 / 844]]) {
      Object.assign(lens, { fov, aspect });
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld(true);
      setCockpit(cockpit, { vehicle: kind, steer: 0, speed: 0.5, boost: 0.5, way: 0, swing: 0, nod: 0 });
      placeCockpit(cockpit, lens, 0, 0);
      let top = -1;
      const hands = [Infinity, -Infinity];
      for (let i = 0; i < pos.count; i++) {
        // the auto's pillars and hood go with the picture's edges
        // (the motorbike's rider has hands of his own, in gloves)
        if ((whose.getX(i) !== k && (whose.getX(i) !== 2 || k === 4)) || span.getX(i) || span.getY(i)) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(cockpit.matrixWorld).applyMatrix4(lens.projectionMatrix);
        if (Math.abs(v.x) < 0.12) top = Math.max(top, v.y);
        if (whose.getY(i) === 1 && (whose.getZ(i) === 2 || k === 4) && Math.abs(pos.getZ(i)) < 0.045) for (const [e, edge] of [[0, Math.min], [1, Math.max]] as const) hands[e] = edge(hands[e], v.x);
      }
      if (aspect === 16 / 9 && fov === LENS.land) shares.push(`${kind} ${top.toFixed(2)}`);
      if (!(top > -0.75 && top < 0.12)) faults.push(`${kind}: the middle of the bars at ${top.toFixed(2)} of the picture (${fov}, ${aspect.toFixed(2)})`);
      if (!(hands[0] > -1.02 && hands[0] < -0.2 && hands[1] > 0.2 && hands[1] < 1.02)) faults.push(`${kind}: the hands at ${hands.map((h) => h.toFixed(2)).join(' and ')} (${fov}, ${aspect.toFixed(2)})`);
    }
    // what a ride leaves behind it: one mesh, rubber where a wheel slides, dust, and nothing once it has faded
    const marks = createMarks();
    marks.step(1 / 60);
    const before = marks.mesh.visible;
    for (let i = 0; i < 40; i++) marks.slide(0, 0, 0, i * 0.3, 0.8, false);
    marks.puff(0, 0, 0, 0.5, 0.5, 0.3);
    marks.step(1 / 60);
    const during = marks.mesh.visible;
    marks.step(MARKS.rubber + 1);
    if (before || !during || marks.mesh.visible || !(marks.mesh.geometry.attributes.position.array as Float32Array).every(Number.isFinite)) faults.push('the marks do not come and go');
    marks.mesh.geometry.dispose();
    marks.mesh.material.dispose();
    // a wheel's tread looks outwards on every one of them (it was once inside out: a scooter on two thin discs)
    for (const [kind, x, z, r] of [['scooter', 0, 0.62, 0.235], ['auto', 0, 0.98, 0.25], ['bus', 0.85, 2.3, 0.42]] as const) {
      const g = trafficGeometry(kind).toNonIndexed();
      const p = g.attributes.position;
      let [out, inside] = [0, 0];
      const [a, bb, cc] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i);
        bb.fromBufferAttribute(p, i + 1);
        cc.fromBufferAttribute(p, i + 2);
        if (![a, bb, cc].every((q) => Math.abs(q.x - x) < 0.16 && Math.abs(Math.hypot(q.y - r, q.z - z) - r) < 0.012)) continue;
        const mid = a.clone().add(bb).add(cc).divideScalar(3);
        const n = bb.sub(a).cross(cc.sub(a));
        if (n.length() < 1e-7 || Math.abs(n.x) > n.length() * 0.5) continue;
        if (n.y * (mid.y - r) + n.z * (mid.z - z) > 0) out++;
        else inside++;
      }
      if (inside || out < 14) faults.push(`${kind}: a wheel with ${out} of ${out + inside} pieces of its tread the right way out`);
    }
    const extra = calls + 3; // the goal's gate, the marks on the road and the bars
    check(`the Campus Ride draws in ${extra} calls more than the campus with its people away; every vehicle is as big as the rules bump it, its wheels the right way out; a cycle's, a scooter's and an auto's bars and both hands stand in every lens with the road over them`,
      faults.length === 0 && extra <= 10 && COCKPIT.depth > 0.3, faults.slice(0, 4).join('; ') || `traffic up to ${most} triangles each, bars ${tris(cockpitGeometry())}, their middle up to ${shares.join(', ')}`);
    mark.mesh.geometry.dispose();
    mark.mesh.material.dispose();
    humps.dispose();
    disposeTraffic(t);
  }

  // ---- where it starts, and its words
  {
    const faults: string[] = [];
    if (spotNear(RIDE_STAND.x, RIDE_STAND.z) !== 'rush') faults.push(`the stand answers with ${spotNear(RIDE_STAND.x, RIDE_STAND.z)}`);
    if (spotNear(RIDE_ARRIVAL[0], RIDE_ARRIVAL[2]) !== 'rush') faults.push('the map sets you down out of its reach');
    if (hitAt(RIDE_STAND.x, RIDE_STAND.z + 1, 0.32) || hitAt(RIDE_ARRIVAL[0], RIDE_ARRIVAL[2], 0.6)) faults.push('no room to stand there');
    // the pinned shadow square holds the whole road
    for (const [x, z] of Object.values(STATIONS)) if (Math.max(Math.abs(x - RIDE_SHADOW.x), Math.abs(z - RIDE_SHADOW.z)) > RIDE_SHADOW.half) faults.push(`no shadow at ${x}, ${z}`);
    if (campusRide.hibernate !== 'campus' || !campusRide.immersive || !campusRide.reward) faults.push('the plugin');
    for (const [name, t] of voices) {
      const r = t.ride;
      for (const id of Object.keys(STATIONS) as StationId[]) if (!r.stations[id] || r.errands[id].length !== ERRANDS || r.done[id].length !== ERRANDS || [...r.errands[id], ...r.done[id]].some((line) => !line.trim())) faults.push(`${name}: ${id}`);
      for (const kind of TRAFFIC_KINDS) if (!r.calls.bump[kind]) faults.push(`${name}: no word for a ${kind}`);
      for (const kind of ['straight', 'left', 'right', 'bear-left', 'bear-right', 'back', 'road', 'here', 'now'] as const) if (!r.cues[kind] || r.cues[kind].length > 18) faults.push(`${name}: the sign's ${kind}`);
      if (new Set(Object.values(r.cues)).size !== 9) faults.push(`${name}: two arrows with one word`);
      // gone over: a line for whatever did it, short enough for the plate, more than one so it is not always the same
      for (const why of ['bend', 'edge', 'wall', 'knock'] as const) if ((r.calls.fall[why]?.length ?? 0) < 2 || r.calls.fall[why].some((line) => !line.trim() || line.length > 42)) faults.push(`${name}: nothing to say about a ${why}`);
      if (r.calls.up.length < 3 || r.calls.up.some((line) => !line.trim() || line.length > 42)) faults.push(`${name}: nothing to say getting up`);
      const free = r.free;
      if (![free.title, free.sub, free.start, free.bell, free.off, free.parked, free.back, free.air(0.5), r.pick.mode, r.pick.title].every((line) => line.trim())) faults.push(`${name}: the free ride`);
      for (const id of VEHICLES) if (![free.on[id].body, free.touchOn[id].body, r.pick.vehicles[id].free, t.person.honk[id], t.hud.spots[`ride-${id}`]].every(Boolean) || /\b(key|press|[WASDEV])\b/.test(free.touchOn[id].body)) faults.push(`${name}: the free ${id}`);
      if (![r.calls.wall, r.calls.air, r.hud.gas, r.hud.reverse, r.hud.reset].every(Boolean)) faults.push(`${name}: the pedals`);
      if (r.calls.near.length !== RIDE.near.length || r.calls.near.some((w) => !w)) faults.push(`${name}: the close calls`);
      const long = Object.values(r.errands).flat().filter((line) => line.length > 34);
      if (long.length) faults.push(`${name}: too long for the card: ${long[0]}`);
    }
    if (voices[0][1].ride.pick.sub === voices[1][1].ride.pick.sub || voices[0][1].ride.free.sub === voices[1][1].ride.free.sub || voices[0][1].ride.calls.up[0] === voices[1][1].ride.calls.up[0]) faults.push('one voice for both');
    check('the ride\'s stand answers by the Main Gate with room to stand, the shadow square holds the whole road, and every stop has three errands and three thanks in both voices', faults.length === 0, faults.slice(0, 5).join('; '));
  }
}

/** What the machines sound like, measured on the very samples the page plays (rideSynth.ts): nobody listens in a build, but numbers can be held to something */
function soundChecks(check: Check): void {
  const faults: string[] = [];
  const said: string[] = [];
  const rms = (x: Float32Array, a = 0, b = x.length) => {
    let s = 0;
    for (let i = a; i < b; i++) s += x[i] * x[i];
    return Math.sqrt(s / Math.max(1, b - a));
  };
  /** how strong it is at every 1.5 Hz, over its first two thirds of a second or so: a plain radix-2 transform */
  const SIZE = 16384;
  const spectrum = (x: Float32Array): Float64Array => {
    const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)];
    const n = Math.min(SIZE, x.length);
    for (let i = 0; i < n; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
    for (let i = 1, j = 0; i < SIZE; i++) {
      let bit = SIZE >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= SIZE; len <<= 1)
      for (let k = 0; k < len / 2; k++) {
        const [c, s] = [Math.cos((-2 * Math.PI * k) / len), Math.sin((-2 * Math.PI * k) / len)];
        for (let i = k; i < SIZE; i += len) {
          const j = i + len / 2;
          const [a, b] = [re[j] * c - im[j] * s, re[j] * s + im[j] * c];
          [re[j], im[j]] = [re[i] - a, im[i] - b];
          re[i] += a;
          im[i] += b;
        }
      }
    return re.slice(0, SIZE / 2).map((v, i) => v * v + im[i] * im[i]);
  };
  const hzOf = (i: number) => (i * SYNTH_RATE) / SIZE;
  /** the middle of it, Hz, and the share of it a phone's small speaker plays (over 300 Hz) */
  const colour = (x: Float32Array) => {
    let [sum, at, high] = [0, 0, 0];
    spectrum(x).forEach((e, i) => {
      if (hzOf(i) < 40) return;
      sum += e;
      at += e * Math.log(hzOf(i));
      if (hzOf(i) > 300) high += e;
    });
    return { middle: Math.exp(at / sum), high: high / sum };
  };
  /** bursts in it: how often its loudness comes up past half way and goes down again */
  const bursts = (x: Float32Array, ms: number, share = 0.5) => {
    const n = Math.round((ms / 1000) * SYNTH_RATE);
    const env: number[] = [];
    for (let i = 0; i + n <= x.length; i += n) env.push(rms(x, i, i + n));
    const most = Math.max(...env);
    let [count, up] = [0, false];
    for (const e of env) {
      if (!up && e > most * share) {
        count++;
        up = true;
      } else if (up && e < most * share * 0.6) up = false;
    }
    return count;
  };
  const well = (name: string, x: Float32Array, loop: boolean) => {
    let [peak, step] = [0, 0];
    for (let i = 0; i < x.length; i++) {
      if (!Number.isFinite(x[i])) return void faults.push(`${name}: broken`);
      peak = Math.max(peak, Math.abs(x[i]));
      if (i) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
    }
    const level = rms(x);
    if (peak > 0.96 || level < 0.04 || level > 0.3) faults.push(`${name}: level ${level.toFixed(2)}, peak ${peak.toFixed(2)}`);
    if (loop ? Math.abs(x[0] - x[x.length - 1]) > step * 1.2 : Math.abs(x[0]) + Math.abs(x[x.length - 1]) > 0.02) faults.push(`${name}: ${loop ? 'a click at the seam' : 'it starts or ends in a click'}`);
  };
  for (const id of ENGINED) {
    const v = ENGINES[id];
    for (const rate of v.loops) well(`${id} at ${rate}`, engineLoop(id, rate), true);
    well(`${id} shut`, engineLoop(id, SHUT[id], true), true);
    well(`${id} started`, engineStart(id), false);
    well(`${id} stopped`, engineStop(id), false);
    well(`${id} spill`, spillSound(id), false);
    well(`${id} landing`, landSound(id), false);
    if (v.loops.some((r, i) => i > 0 && !(r > v.loops[i - 1] * 1.3 && r < v.loops[i - 1] * 2.6)) || v.top > v.loops[v.loops.length - 1] || v.boost <= v.top) faults.push(`${id}: its gears`);
  }
  for (const id of ['scooter', 'auto', 'moto', 'car', 'bus'] as const) well(`${id} horn`, hornSound(id), false);
  for (const [name, x, loop] of [['the squeal', squealLoop(), true], ['the freewheel', freewheelLoop(), true], ['the dust', dustSound(), false], ['a cycle\'s spill', spillSound('cycle'), false], ['a cycle\'s landing', landSound('cycle'), false]] as const) well(name, x, loop);
  if (JSON.stringify([...engineLoop('scooter', 31).slice(0, 400)]) !== JSON.stringify([...engineLoop('scooter', 31).slice(0, 400)])) faults.push('not the same twice');
  // standing still: a putt at a time, six a second on the scooter; the auto gallops
  const idle = { scooter: engineLoop('scooter', ENGINES.scooter.loops[0]), auto: engineLoop('auto', ENGINES.auto.loops[0]) };
  const putts = (bursts(idle.scooter, 8) / idle.scooter.length) * SYNTH_RATE;
  if (Math.abs(putts - ENGINES.scooter.loops[0]) > 1.6) faults.push(`the scooter's idle putts ${putts.toFixed(1)} times a second`);
  const [scooter, auto] = VEHICLES.map((id) => colour(engineLoop(id, ENGINES[id].loops[ENGINES[id].loops.length - 1])));
  if (!(scooter.middle > auto.middle * 1.25)) faults.push(`flat out the scooter sings at ${scooter.middle.toFixed(0)} Hz, the auto at ${auto.middle.toFixed(0)}`);
  for (const [id, c] of [['scooter', scooter], ['auto', auto], ['idle scooter', colour(idle.scooter)], ['idle auto', colour(idle.auto)]] as const) if (c.high < 0.05) faults.push(`${id}: ${(c.high * 100).toFixed(0)}% of it over 300 Hz: a phone would not play it`);
  // the horns: peep-peep, two short ones two octaves up; pom-pooom, low and long
  const horns = { scooter: hornSound('scooter'), auto: hornSound('auto') };
  const strongest = (x: Float32Array) => {
    const all = spectrum(x);
    return Math.round(hzOf(all.indexOf(Math.max(...all))));
  };
  const [peep, pom] = [strongest(horns.scooter), strongest(horns.auto)];
  const long = [horns.scooter, horns.auto].map((x) => x.length / SYNTH_RATE);
  if (bursts(horns.scooter, 6) !== 2 || bursts(horns.auto, 6, 0.4) !== 2) faults.push(`the horns blow ${bursts(horns.scooter, 6)} and ${bursts(horns.auto, 6, 0.4)} times, not twice`);
  if (!(peep > 1700 && peep < 2700 && pom > 180 && pom < 900 && long[0] < 0.55 && long[1] > long[0] * 1.4)) faults.push(`the horns: ${peep} Hz for ${long[0].toFixed(2)} s, ${pom} Hz for ${long[1].toFixed(2)} s`);
  said.push(`idle ${putts.toFixed(1)} putts a second, flat out ${scooter.middle.toFixed(0)} Hz against the auto's ${auto.middle.toFixed(0)}`, `horns ${peep} and ${pom} Hz`);
  check('the machines\' voices, measured: every engine loop joins without a click and none is too loud; the scooter putts six times a second standing and sings well over the auto flat out; its horn goes peep-peep, the auto\'s pom-pooom', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || said.join('; '));
}

/** The free ride: the scooter and the auto parked by the Main Gate, getting on, about and off, who gets out of the way, and how one sits on each */
function mountChecks(check: Check, hitAt: HitAt, ground: RideGround): void {
  const net = campusRoads();
  {
    const faults: string[] = [];
    for (const bike of [3, 4, 5, 6]) {
      const kind = kindOf(bike);
      const at = standBike(bike);
      const { width, length } = DRIVE_SPECS[kind];
      const [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
      for (const along of [length / 2, 0, -length / 2]) for (const across of [width / 2, 0, -width / 2]) {
        const [x, z] = [at.x + s * along + c * across, at.z + c * along - s * across];
        const hit = hitAt(x, z, 0.08);
        if (hit || !inWalkable(x, z)) faults.push(`the ${kind} stands in ${hit ?? 'nowhere'}`);
      }
      // off the road, so nobody has to ride round it, and nothing else asks for the same button there
      const on = nearestRoad(net, at.x, at.z);
      if (on.off < net.roads[on.road].half + width / 2 - 0.2 && on.off < 2.2) faults.push(`the ${kind} stands on the road (${on.off.toFixed(1)} off its middle)`);
      for (const p of SPOTS) if (Math.hypot(p.x - at.x, p.z - at.z) < p.reach + 0.9) faults.push(`the ${kind} is under the ${p.action} spot`);
      // someone can walk up to it and is offered it, not its neighbour
      let sides = 0;
      for (let a = 0; a < 16; a++) {
        const r = reachOf(kind) * 0.8;
        const [x, z] = [at.x + Math.sin((a * Math.PI) / 8) * r, at.z + Math.cos((a * Math.PI) / 8) * r];
        if (!hitAt(x, z, 0.32) && bikeNear(x, z)?.bike === bike) sides++;
      }
      if (sides < 7) faults.push(`the ${kind} is offered from ${sides} sides of 16`);
      // and out of there, straight ahead
      if (!ground.free(at.x + s * 5, at.z + c * 5, 0.7)) faults.push(`the ${kind} has no way out`);
    }
    const gap = Math.hypot(MOUNT_STAND.scooter.x - MOUNT_STAND.auto.x, MOUNT_STAND.scooter.z - MOUNT_STAND.auto.z);
    if (gap < (DRIVE_SPECS.scooter.width + DRIVE_SPECS.auto.width) / 2 + 0.6) faults.push('no room between them');
    const seen = Math.hypot(MOUNT_STAND.auto.x, MOUNT_STAND.auto.z - 15);
    const [near, out] = [standBike(5), standBike(6)];
    if (MOUNTS !== 7 || [3, 4, 5, 6].map(kindOf).join() !== 'scooter,auto,moto,moto' || seen > 12 || Math.hypot(near.x, near.z - 15) > 12) faults.push('too far from the Main Gate to be found');
    if (Math.hypot(near.x - MOUNT_STAND.auto.x, near.z - MOUNT_STAND.auto.z) < (DRIVE_SPECS.moto.width + DRIVE_SPECS.auto.width) / 2 + 0.6) faults.push('the motorbike has no room beside the auto');
    if (!(out.z > 170 && out.z < 184)) faults.push('no motorbike stands at the way out');
    check('a scooter, an auto and a motorbike stand by the Main Gate for anyone to take, and one more motorbike just inside the arch: on free ground off the road, each offered from all round and nothing else on the same button, with a way out ahead', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `${gap.toFixed(1)} units apart, ${seen.toFixed(0)} from the gate`);
  }

  const reset = () => {
    releaseRide();
    Object.assign(bikeLive, { on: false, gliding: false, bike: -1, boost: 1, boosting: false, inside: false });
    bikeLive.news.length = 0;
  };
  {
    const faults: string[] = [];
    const said: string[] = [];
    const rounds: Array<{ x: number; z: number; r: number }> = [];
    reset();
    const all = parkedRounds(rounds);
    for (let bike = 0; bike < MOUNTS; bike++) {
      reset();
      const kind = kindOf(bike);
      const spec = DRIVE_SPECS[kind];
      Object.assign(bikeLive, { bike, on: true });
      Object.assign(bikeLive.pose, { ...standBike(bike), y: 0 });
      mountUp();
      if (parkedRounds(rounds) !== all - (kind === 'auto' ? 3 : 2)) faults.push(`${kind} ${bike}: still solid under you`);
      const from = { ...bikeLive.pose };
      // on the way up nothing the thumbs do counts
      bikeLive.gliding = true;
      rideInput.gas = 1;
      for (let i = 0; i < 20; i++) stepMount(1 / 60);
      if (Math.hypot(bikeLive.pose.x - from.x, bikeLive.pose.z - from.z) > 0.02) faults.push(`${kind}: off before the rider is on it`);
      bikeLive.gliding = false;
      // out, about for twenty seconds with the bars going from side to side, never inside anything, one honk to a press
      let [honks, top, bad, lost] = [0, 0, 0, 0];
      rideInput.boost = true;
      for (let i = 0; i < 1200; i++) {
        rideInput.steer = Math.sin(i * 0.013) * 0.55;
        if (i === 300 || i === 301 || i === 400) rideInput.horn++;
        if (i === 240) rideInput.boost = false;
        const was = [bikeLive.me.x, bikeLive.me.z];
        stepMount(i % 3 ? 1 / 60 : 1 / 24);
        const { me, pose } = bikeLive;
        top = Math.max(top, me.speed);
        if (stuckIn(mountGround(), kind, me) > 0.3) bad++;
        if (!inWalkable(me.x, me.z, 0.4) || !Number.isFinite(me.x + me.z + me.yaw + me.yf) || Math.hypot(me.x - was[0], me.z - was[1]) > 1.2) lost++;
        if (Math.hypot(pose.x - me.x, pose.z - me.z) > 1e-9) faults.push(`${kind}: the machine is not where it is ridden`);
        honks += bikeLive.news.splice(0).filter((e) => e.kind === 'horn').length;
      }
      if (bad || lost) faults.push(`${kind}: ${bad} pictures inside a wall, ${lost} out of the campus`);
      // (two presses a picture apart are one honk)
      if (honks !== 2) faults.push(`${kind}: ${honks} honks`);
      // (the campus has no road long enough for all a motorbike has)
      if (top < Math.min(13, spec.cruise * 0.9)) faults.push(`${kind}: only ${top.toFixed(1)} in twenty seconds`);
      // the boost ran and came back by itself
      if (bikeLive.boosting || bikeLive.boost < 0.9) faults.push(`${kind}: the boost is at ${bikeLive.boost.toFixed(2)} twelve seconds later`);
      said.push(`${kind} ${top.toFixed(0)}`);
      // off it: a foot on free ground beside it, and it is offered again right there while its stand is empty
      releaseRide();
      rideInput.brake = 0;
      const off = stepOffMount({ x: 0, z: 0 });
      const { pose } = bikeLive;
      if (!ground.free(off.x, off.z, 0.28) || !inWalkable(off.x, off.z)) faults.push(`${kind}: stepped off into something`);
      bikeLive.on = false;
      if (bikeNear(off.x, off.z)?.bike !== bike) faults.push(`${kind}: not offered again where it was left`);
      const stand = standBike(bike);
      if (Math.hypot(stand.x - pose.x, stand.z - pose.z) > 6 && bikeNear(stand.x, stand.z)?.bike === bike) faults.push(`${kind}: in two places`);
      if (parkedRounds(rounds) !== all) faults.push(`${kind}: not solid where it was left`);
    }
    reset();
    releaseRide();
    check('a free ride on every one of them: it waits till you are on it, goes where you steer and never into a wall or off the campus, honks once to a press, its boost comes back by itself, and it stands where you got off, offered again', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `fastest: ${said.join(', ')}`);
  }

  {
    // whoever stands in the way steps aside in time, and back again; whoever does not stays where they are
    const faults: string[] = [];
    let closest = Infinity;
    for (const [bike, pace] of [[0, 6], [3, 12], [3, 17], [4, 11], [5, 14], [5, 20]] as const)
      for (const beside0 of [-0.3, 0.05, 0.4]) {
        reset();
        Object.assign(bikeLive, { bike, on: true });
        const half = DRIVE_SPECS[kindOf(bike)].width / 2;
        const me = Object.assign(bikeLive.me, newDrive(0, -20, 0), { vz: pace, speed: pace });
        const [near, far] = [newAside(), newAside()];
        for (let i = 0; i < 60 * 8; i++) {
          me.z += pace / 60;
          makeWay(near, beside0, 0, 1 / 60);
          makeWay(far, 3, 0, 1 / 60);
          if (Math.abs(me.z) < DRIVE_SPECS[kindOf(bike)].length / 2) closest = Math.min(closest, Math.abs(beside0 + near.x) - half);
          if (far.x || far.z) faults.push('someone well clear steps aside');
          if (Math.hypot(near.x, near.z) > WAY.most + 0.01) faults.push('a step too far');
        }
        if (Math.hypot(near.x, near.z) > 0.02) faults.push('nobody comes back');
      }
    reset();
    const still = makeWay(newAside(), 0, 0, 1 / 60);
    if (closest < 0.24) faults.push(`passed with ${closest.toFixed(2)} to spare`);
    if (still.x || still.z) faults.push('they step aside for nobody');
    if (!(MOUNT.heard > 4)) faults.push('nobody hears the horn');
    check('students and guards step aside for whatever you ride in time and back again when it has passed; those well clear stay where they are', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `${closest.toFixed(2)} units to spare at the least`);
  }

  {
    // the motorbike, as its owner found it on his phone and wanted it mended: how one sits astride it, what is before the face, what is round and what is closed
    const faults: string[] = [];
    const v = new THREE.Vector3();
    const { x: pegX, y: pegY, z: pegZ } = SEATS.moto.feet as { x: number; y: number; z: number };
    const back = SEATS.moto.back;
    const hero = createHeroRig();
    const figure = createFigureRig();
    const pose: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: true, ride: 1, rideCrank: 0, rideSteer: 0, rideKind: 'moto' };
    poseHero(hero, pose);
    poseFigure(figure, pose);
    const J = heroJoints();
    for (const [who, rig, bones] of [
      ['the OG', hero, { knees: [HERO_BONE.shinP, HERO_BONE.shinN], elbows: [HERO_BONE.foreP, HERO_BONE.foreN] }],
      ['the girl', figure, { knees: [BONE.shinP, BONE.shinN], elbows: [BONE.foreP, BONE.foreN] }],
    ] as const) {
      rig.mesh.updateMatrixWorld(true);
      const at = (i: number): THREE.Vector3 => rig.bones[i].getWorldPosition(new THREE.Vector3());
      const [kneeP, kneeN, elbowP, elbowN] = [...bones.knees, ...bones.elbows].map(at);
      if (Math.min(kneeP.x, -kneeN.x) < 0.15) faults.push(`${who}: a knee in the tank`);
      for (const [p, n, what] of [[kneeP, kneeN, 'knees'], [elbowP, elbowN, 'elbows']] as const) if (Math.hypot(p.x + n.x, p.y - n.y, p.z - n.z) > 0.012) faults.push(`${who}: ${what} not alike`);
      if (elbowP.x < 0.24) faults.push(`${who}: the elbows in the ribs`);
    }
    for (const [bone, s] of [[HERO_BONE.shinP, 1], [HERO_BONE.shinN, -1]] as const) {
      const knee = J.pos[HERO_BONE.shinP];
      v.set(0, -knee.y, 0.06 - knee.z);
      hero.bones[bone].localToWorld(v);
      if (Math.hypot(v.x - s * pegX, v.y - pegY - 0.012, v.z - back - pegZ) > 0.02) faults.push(`a sole ${v.toArray().map((n) => n.toFixed(2)).join()} off its peg`);
    }
    for (const [mark, s] of [['ballP', 1], ['ballN', -1]] as const) {
      figureMark(figure, mark, v);
      if (Math.abs(v.x - s * pegX) > 0.03 || Math.abs(v.y - pegY - 0.012) > 0.02 || Math.abs(v.z - back - pegZ) > 0.04) faults.push(`the girl's sole at ${v.toArray().map((n) => n.toFixed(2)).join()}`);
    }
    hero.dispose();
    figure.dispose();
    // nothing solid of the helmet before the face, chin to brow
    const shell = new GeoBuilder();
    helmet(shell);
    for (let i = 0; i < shell.vertexCount; i++) {
      const [x, y, z] = shell.at(i);
      if (z > 0.07 && Math.abs(x) < 0.07 && y < 0.19) faults.push(`the helmet crosses the face at ${y.toFixed(2)}`);
    }
    for (const rich of [true, false]) {
      let folds = 0;
      let round = 0;
      let mirrors = 0;
      drawMoto((_t, _hex, draw, _turns, spins, away) => {
        const b = new GeoBuilder();
        b.mat(0, '#ffffff');
        draw(b);
        if (away) folds++;
        const g = b.build();
        const p = g.attributes.position;
        if (spins) {
          const spots = new Set<string>();
          for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0 && Math.abs(Math.hypot(p.getY(i) - 0.315, p.getZ(i) - 0.7) - 0.315) < 0.002) spots.add(Math.atan2(p.getY(i) - 0.315, p.getZ(i) - 0.7).toFixed(2));
          round = Math.max(round, spots.size);
        } else {
          // the outside mirrors show their backs to whoever stands ahead
          const [a, e, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
          for (let i = 0; i < g.index!.count; i += 3) {
            a.fromBufferAttribute(p, g.index!.getX(i));
            if (Math.abs(a.x) < 0.27 || a.y < 1.165) continue;
            e.fromBufferAttribute(p, g.index!.getX(i + 1)).sub(a);
            c.fromBufferAttribute(p, g.index!.getX(i + 2)).sub(a);
            if (e.cross(c).z > 1e-6) mirrors += Math.sign(a.x) > 0 ? 1 : 1000;
          }
        }
        g.dispose();
      }, { none: 0, paint: 1, lamp: 2, chrome: 3 }, rich);
      if (folds !== 1) faults.push('no stand that folds');
      if (round < (rich ? 32 : 20)) faults.push(`a wheel of ${round} corners`);
      if (mirrors % 1000 < 8 || Math.floor(mirrors / 1000) < 8) faults.push('a mirror one looks through from ahead');
    }
    const layer = readFileSync('src/core/world/BikeLayer.tsx', 'utf8');
    if (!layer.includes('r.wheel, !bikeLive.on)') || !readFileSync('src/core/world/mountMesh.ts', 'utf8').includes('if (fract(aMount.x) < 0.1)')) faults.push('the stand is down under a rider');
    // over the bars: a clock with numbers, mirrors that hold no painted road, and the speed on the screen in every view
    const bars = cockpitGeometry().attributes.cockpit;
    const kinds = new Set(Array.from({ length: bars.count }, (_, i) => (bars.getX(i) === 4 ? bars.getW(i) : -1)));
    if (kinds.has(1) || kinds.has(2) || !kinds.has(5) || !kinds.has(6) || !kinds.has(7)) faults.push('the old clock or the painted mirrors');
    // the revs beside it: they tick over at a standstill, never leave their clock, and fall back at every change of gear
    const rev = Array.from({ length: 101 }, (_, i) => revsAt(i / 100));
    if (!(rev[0] > 0.05 && rev[0] < 0.2) || rev.some((r) => !(r > 0 && r <= REVS.red / REVS.top)) || rev.filter((r, i) => i && r < rev[i - 1] - 0.1).length < 3) faults.push('the revs');
    // the tank runs on under the eyes until the picture ends, upright and across
    const [cock, eye, corner] = [createCockpit(false), new THREE.PerspectiveCamera(), new THREE.Vector3()];
    for (const [fov, aspect] of [[LENS.land, 844 / 390], [LENS.land, 16 / 9], [LENS.tall, 390 / 844]]) {
      Object.assign(eye, { fov, aspect });
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld(true);
      setCockpit(cock, { vehicle: 'moto', steer: 0, speed: 0.5, boost: 0.5, way: 0, swing: 0, nod: 0 });
      placeCockpit(cock, eye, 0, 0);
      let [hi, lo] = [-9, 9];
      const at = cockpitGeometry().attributes.position;
      for (let i = 0; i < at.count; i++) if (bars.getX(i) === 4 && bars.getY(i) === 0 && bars.getZ(i) === 1 && Math.abs(at.getX(i)) < 0.02 && at.getY(i) > -0.16) {
        corner.fromBufferAttribute(at, i).applyMatrix4(cock.matrixWorld).applyMatrix4(eye.projectionMatrix);
        [hi, lo] = [Math.max(hi, corner.y), Math.min(lo, corner.y)];
      }
      if (!(hi > -0.78 && hi < -0.4 && lo < -1)) faults.push(`the tank from ${hi.toFixed(2)} to ${lo.toFixed(2)} of the picture (${aspect.toFixed(2)})`);
    }
    if (/view !== 'first'/.test(readFileSync('src/ui/ride/MountHUD.tsx', 'utf8'))) faults.push('no speed over the bars');
    if (Math.abs(kmh(DRIVE_SPECS.moto.boost, 'moto') - (dialOf('moto', DRIVE_SPECS.moto.boost) * DRIVE_SPECS.moto.boost * 1.12 * 4.66)) > 1 || CLOCK.top < kmh(DRIVE_SPECS.moto.boost, 'moto')) faults.push('the needle and the number do not agree');
    check('the motorbike: knees either side of the tank, soles on the pegs, elbows alike; nothing of the helmet over the face; round wheels, whole mirrors, a stand that folds under a rider; a clock with numbers and the speed on the screen in every view',
      faults.length === 0, [...new Set(faults)].slice(0, 6).join('; '));
  }

  {
    // how one sits: both palms on the grips as the bars turn, the feet where they rest with knees that can bend that far
    const faults: string[] = [];
    const rig = createHeroRig();
    const [palm, grip] = [new THREE.Vector3(), new THREE.Vector3()];
    const J = heroJoints();
    const said: string[] = [];
    for (const kind of ENGINED) {
      const seat = SEATS[kind];
      let miss = 0;
      for (const steer of [-0.4, 0, 0.4]) {
        const pose: HeroPose = { phase: 0, amount: 0, speed: 0, sit: 0, seat: 0, arm: 0, wave: 0, lean: 0, hip: 0, kick: 0, time: 0, idle: 0, steady: false, ride: 1, rideCrank: 0, rideSteer: steer, rideKind: kind };
        poseHero(rig, pose);
        rig.mesh.updateMatrixWorld(true);
        rig.bones[HERO_BONE.palmP].getWorldPosition(palm);
        miss = Math.max(miss, palm.distanceTo(rideGrip(1, steer, grip, kind)));
        heroGreetHand(rig, palm);
        miss = Math.max(miss, palm.distanceTo(rideGrip(-1, steer, grip, kind)));
      }
      const hips = J.pos[HERO_BONE.hips].y + seat.lift;
      const [ty, tz] = [seat.feet!.y + 0.012, seat.feet!.z + seat.back];
      const [thigh, knee] = rideLeg(hips, ty, tz);
      const foot = rideFoot(hips, thigh, knee);
      const slip = Math.hypot(foot.y - ty, foot.z - tz);
      if (miss > 0.05) faults.push(`${kind}: the hands ${(miss * 100).toFixed(0)} cm off the grips`);
      if (slip > 0.02) faults.push(`${kind}: the feet ${(slip * 100).toFixed(0)} cm off the floor`);
      if (hips < seat.top - 0.05 || hips > seat.top + 0.16) faults.push(`${kind}: the hips at ${hips.toFixed(2)}, the seat at ${seat.top}`);
      said.push(`${kind}: hands ${(miss * 1000).toFixed(0)} mm, feet ${(slip * 1000).toFixed(0)} mm off`);
    }
    rig.dispose();
    // the others see what you ride, and see it go over; clients and hubs from before pass it on as they always did
    for (const kind of MACHINES) for (const down of [false, true]) {
      const row = readPose(packPose(3, 0, 4, 0.5, true, false, null, null, true, false, -1, false, null, kind, down));
      if (!row || !(row[4] & RIDING) || readMount(row[4]) !== kind || Boolean(row[4] & RIDE_DOWN) !== down || !(row[4] & 1)) faults.push(`${kind}${down ? ', down,' : ''} does not reach the others`);
    }
    if (readMount(packPose(0, 0, 0, 0, false, false, null, null, true)[4]) !== 'cycle') faults.push('an old client\'s ride is no cycle');
    // one mesh for all of them, one for the shade under them, room for a full channel
    const mounts = createMountMesh(false);
    const shade = createMountShade();
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    (mounts.mesh.material as THREE.Material).onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    if (!['mountTint < 1.5 ? aPaint', 'vec3 transformed = mountPos;', 'mountPart.x - floor(aMount.x'].every((t) => shader.vertexShader.includes(t)) || !shader.fragmentShader.includes('uNight')) faults.push('the mounts\' shader did not take');
    if (MOUNT_MAX < 3 + MAX_LIVE || SHADE_MAX < MOUNTS + 1 + MAX_LIVE) faults.push(`room for ${MOUNT_MAX} and ${SHADE_MAX}`);
    placeMount(mounts, 0, 'auto', 1, 0, 2, 0, 0, 0, 0);
    placeMount(mounts, MOUNT_MAX, 'auto', 1, 0, 2, 0, 0, 0, 0);
    placeShade(shade, SHADE_MAX, 'auto', 0, 0, 0, 0);
    if (mounts.mesh.count || shade.count || mounts.mesh.castShadow || shade.castShadow || mounts.mount.getX(0) !== 1) faults.push('the mounts are drawn before anyone is there');
    // the origin is under the middle of the wheels, the wheels on the ground, as big as the rules have it
    const pos = mounts.mesh.geometry.attributes.position;
    const part = mounts.mesh.geometry.attributes.mountPart;
    ENGINED.forEach((kind, k) => {
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) if (part.getX(i) === k) box.expandByPoint(v.fromBufferAttribute(pos, i));
      if (Math.abs(box.min.y) > 0.02 || box.max.z - box.min.z > DRIVE_SPECS[kind].length + 0.45 || box.max.x - box.min.x > DRIVE_SPECS[kind].width + 0.45) faults.push(`${kind}: drawn ${(box.max.x - box.min.x).toFixed(2)} x ${(box.max.z - box.min.z).toFixed(2)} from ${box.min.y.toFixed(2)}`);
    });
    const size = tris(mounts.mesh.geometry);
    const lean = createMountMesh(false, false).mesh.geometry;
    // (the motorbike is drawn by itself, so a scooter does not carry its spokes: BikeLayer.tsx)
    if (size > 13000 || tris(lean) > 5700) faults.push(`${size} triangles for the three and the helmet, ${tris(lean)} on Fast`);
    lean.dispose();
    if (tris(createMountMesh(false, true, ['scooter', 'auto', 'helmet']).mesh.geometry) > 1900) faults.push('a scooter carries the motorbike');
    mounts.mesh.geometry.dispose();
    (mounts.mesh.material as THREE.Material).dispose();
    shade.geometry.dispose();
    (shade.material as THREE.Material).dispose();
    check('on the scooter and in the auto the rider holds both grips as the bars turn and the feet rest where they should; the others see which of them you ride and see it go over; all of them are one mesh and their shade another', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; ') || `${said.join(', ')}; ${size} triangles for the two`);
  }
}

/** The feel of a match: hands that settle, a dash that cannot pass a wall, numbers that add up, calls in their order */
export function combatFeelChecks(check: Check, capsule: number): void {
  const faults: string[] = [];
  const still = { yaw: 0, pitch: 0, ahead: 0, right: 0, onGround: true, vy: 0, running: false };
  for (const dt of [1 / 60, 1 / 30, 1 / 15])
    for (const gear of ['paper', 'bottle', 'balloon'] as const) {
      const s = newHandFeel();
      s.gear = gear;
      let up = 0;
      kickHands(s, gear);
      for (let t = 0; t < 1.2; t += dt) {
        stepHands(s, { ...still, dt, gear });
        up = Math.max(up, s.up);
        const p = handPose(s);
        if (!Object.values(p).every(Number.isFinite)) faults.push('a hand that is nowhere');
        if (t > 0.6 && Math.abs(s.up) + Math.abs(s.back) + Math.abs(s.roll) > 0.02) faults.push(`${gear} still shakes after ${t.toFixed(1)} s`);
      }
      if (up < KICKS[gear].up * 0.45 || up > KICKS[gear].up * 1.7) faults.push(`${gear} kicks ${up.toFixed(2)} at ${Math.round(1 / dt)} fps, not ${KICKS[gear].up}`);
    }
  // forty shots of the bottle never run away
  const s = newHandFeel();
  let worst = 0;
  for (let i = 0; i < 200; i++) {
    if (i % 5 === 0) kickHands(s, 'bottle');
    stepHands(s, { ...still, dt: 1 / 60, gear: 'bottle' });
    worst = Math.max(worst, Math.abs(s.up), Math.abs(s.back));
  }
  if (worst > 0.35) faults.push(`the bottle climbs to ${worst.toFixed(2)}`);
  check('match feel: every splash kicks the hands by about its own amount at 60, 30 and 15 pictures a second, they settle within 0.6 s and a held bottle never climbs', faults.length === 0, [...new Set(faults)].slice(0, 4).join('; '));

  const dashFaults: string[] = [];
  const d = newDash();
  let far = 0;
  if (!startDash(d, 0, 0, 0) || Math.abs(d.z + 1) > 1e-6) dashFaults.push('at rest it does not go ahead');
  if (startDash(d, 1, 0, 0)) dashFaults.push('it starts twice');
  for (let i = 0; i < 60; i++) far += stepDash(d, 1 / 60) / 60;
  if (startDash(d, 1, 0, 0)) dashFaults.push('it is back too soon');
  for (let i = 0; i < 60 * DASH.cool; i++) stepDash(d, 1 / 60);
  if (!startDash(d, 1, 0, 0)) dashFaults.push('it never comes back');
  // the longest frame a match steps with (1/20 s) moves less than the body is wide: a wall is never jumped
  if (DASH.speed / 20 > capsule * 2.2) dashFaults.push('a frame of it is longer than the body');
  check(`match feel: a dash goes where you point (ahead at rest), covers ${far.toFixed(1)} units, waits ${DASH.cool} s and never moves further in a frame than the body is wide`, dashFaults.length === 0 && far > 1.6 && far < 3.2, dashFaults.join('; '));

  const popFaults: string[] = [];
  const pops = newPops();
  for (let i = 0; i < 5; i++) addPop(pops, 1, 6, 0, 0, 0, i * 0.1);
  if (pops.list.length !== 1 || pops.list[0].amount !== 30 || pops.list[0].hits !== 5) popFaults.push('quick hits do not run together');
  soakPop(pops, 1, 0, 0, 0, 0.6);
  addPop(pops, 1, 9, 0, 0, 0, 0.7);
  if (pops.list.length !== 2 || !pops.list[0].soaked) popFaults.push('a soak does not end its number');
  for (let i = 0; i < 20; i++) addPop(pops, 10 + i, 1, 0, 0, 0, 0.8);
  if (pops.list.length > POPS.max) popFaults.push('more numbers than labels');
  stepPops(pops, 9);
  if (pops.list.length) popFaults.push('they stay for good');
  const streak = newStreak();
  const calls = [0, 2, 4, 6].map((t) => soakCall(streak, t));
  calls.push(soakCall(streak, 6 + STREAK.chain + 1));
  streakLost(streak);
  calls.push(soakCall(streak, 30));
  if (calls.join() !== [null, 'double', 'triple', 'monsoon', 'roll', null].join()) popFaults.push(`the calls came as ${calls.join()}`);
  for (const [name, t] of voices) for (const id of ['double', 'triple', 'monsoon', 'roll', 'spotless'] as const) if (!JSON.stringify(t.league).includes(`"${id}"`)) popFaults.push(`${name} has no word for ${id}`);
  check('match feel: hits on one student add up to one number, a soak ends it, there are never more than the labels, and the streak calls come in their order in both voices', popFaults.length === 0, popFaults.join('; '));
}

/** The player's own look: the original is untouched, a number holds any look, strangers' numbers are read safely, both voices name everything */
export function lookChecks(check: Check): void {
  const faults: string[] = [];
  const counts: Record<LookPart, number> = { shirt: SHIRTS.length, weave: WEAVES.length, trim: SHIRTS.length, trousers: TROUSERS.length, hair: HAIRS.length, cut: CUTS.length, bag: BAGS.length, cap: BAGS.length };
  // the original: every channel of the hero's material exactly as a hero that never heard of a look
  const plain = createHeroMaterial().userData.hero;
  const worn = createHeroMaterial().userData.hero;
  dressHero(plain, 3, false, '#123456');
  dressHero(worn, 3, false, '#123456');
  wearLook(worn, OG, '#123456', false);
  for (const id of ['uTint', 'uTrouserMix', 'uWeave', 'uHairMix', 'uCut', 'uHat', 'uGoldOn'] as const) if (worn[id].value !== plain[id].value) faults.push(`the original has ${id} ${worn[id].value}`);
  for (const id of ['uCap', 'uPack', 'uSkinTone'] as const) if (!worn[id].value.equals(plain[id].value)) faults.push(`the original has another ${id}`);
  // and back to it from anything
  wearLook(worn, PRESETS.night, '#123456', false);
  if (worn.uTint.value !== 1 || worn.uHairMix.value !== 1 || worn.uCut.value !== 1) faults.push('a look changes nothing');
  wearLook(worn, PRESETS.night, '#123456', true);
  if (worn.uCut.value !== 0) faults.push('big hair through a cap');
  wearLook(worn, OG, '#123456', false);
  if (worn.uTint.value || worn.uHairMix.value || worn.uCut.value || worn.uWeave.value || worn.uTrouserMix.value || !worn.uPack.value.equals(plain.uPack.value)) faults.push('the original does not come back');
  const [drawn, was] = [playerLook('#2d6a9f', true, false, OG), playerLook('#2d6a9f', true, false)];
  if (JSON.stringify(drawn) !== JSON.stringify(was) || was.shirt !== '#2d6a9f') faults.push('the drawn body changed');
  const shader = readFileSync('src/core/characters/heroRig.ts', 'utf8');
  for (const guard of ['if (uWeave > 0.5', 'if (uHairMix > 0.0', 'if (uTrouserMix > 0.0', 'if (uCut > 0.5']) if (!shader.includes(guard)) faults.push(`the shader has no ${guard}`);
  check('Your Look: the original character is untouched, every channel off in the shader and one tap away again from any look; hair lies flat under a cap', faults.length === 0, faults.slice(0, 4).join('; '));

  const packFaults: string[] = [];
  let kept = 0;
  let seed = 77;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const look = surpriseLook(random);
    for (const part of Object.keys(counts) as LookPart[]) if (!Number.isInteger(look[part]) || look[part] < 0 || look[part] >= counts[part]) packFaults.push(`${part} ${look[part]}`);
    if (JSON.stringify(readLook(packLook(look))) !== JSON.stringify(look)) packFaults.push('a look changed on its way');
    if (isOg(look) || (look.weave > 0 && look.trim === look.shirt)) packFaults.push('a surprise that is none');
    kept++;
  }
  for (const bad of [null, undefined, -1, 1.5, NaN, Infinity, 2 ** 25, 1e12, '7', {}, [3]]) if (!isOg(readLook(bad))) packFaults.push(`${String(bad)} is a look`);
  // every number a stranger could send is a look with every part on its list
  for (let i = 0; i < 3000; i++) {
    const look: HeroLook = readLook(Math.floor(random() * 2 ** 25));
    for (const part of Object.keys(counts) as LookPart[]) if (!(look[part] >= 0 && look[part] < counts[part])) packFaults.push(`read ${part} ${look[part]}`);
  }
  const card = { name: 'Divya', dept: 'CSE', colour: '#2d6a9f', style: 'boy', skin: 0, wear: 0 };
  const [bare, own] = [readCard(card), readCard({ ...card, look: packLook(PRESETS.match) })];
  if ('look' in bare || 'look' in readCard({ ...card, look: 'x' }) || 'look' in readCard({ ...card, look: 0 })) packFaults.push('a card without a look has one');
  if (own.look !== packLook(PRESETS.match) || sameCard(bare, own) || !sameCard(own, { ...own })) packFaults.push('the card loses the look');
  check('Your Look: one small number holds any look and gives it back; a stranger\'s broken number is the original; the campus card carries it, and a card without one is as it was', packFaults.length === 0, [...new Set(packFaults)].slice(0, 4).join('; ') || `${kept} looks, ${packLook({ shirt: 15, weave: 6, trim: 15, trousers: 7, hair: 7, cut: 3, bag: 7, cap: 7 })} the largest`);

  const wordFaults: string[] = [];
  if (new Set(PRESET_IDS.map((id) => packLook(PRESETS[id]))).size !== PRESET_IDS.length || presetOf(OG) !== 'og' || PRESET_IDS[0] !== 'og') wordFaults.push('the sets');
  for (const [name, t] of voices) {
    const l = t.look;
    for (const id of PRESET_IDS) if (!l.presets[id]) wordFaults.push(`${name}: ${id}`);
    for (const w of WEAVES) if (!l.weaves[w]) wordFaults.push(`${name}: ${w}`);
    for (const c of CUTS) if (!l.cuts[c]) wordFaults.push(`${name}: ${c}`);
    if (l.colours.shirts.length !== SHIRTS.length || l.colours.trousers.length !== TROUSERS.length || l.colours.hairs.length !== HAIRS.length || l.colours.bags.length !== BAGS.length) wordFaults.push(`${name}: a colour without a name`);
  }
  // the lens: the body stands clear of the sheet, whole, on a laptop and a phone either way up
  for (const aspect of [16 / 9, 844 / 390, 390 / 844]) {
    const f = studioFrame(aspect);
    const half = Math.tan((f.fov * Math.PI) / 360) * f.distance;
    const tall = 0.8 / half; // of half the picture, the body's half height
    if (Math.abs(f.up) + tall > 1.02) wordFaults.push(`cut off at ${aspect.toFixed(2)}`);
    if (aspect < 1 ? f.up - tall < -0.06 : f.right + 0.35 / (half * aspect) > 0.05) wordFaults.push(`under the sheet at ${aspect.toFixed(2)}`);
    if (f.distance < STUDIO_NEAREST) wordFaults.push('nearer than the nearest');
  }
  check('Your Look: every set, pattern, cut and colour has its name in both voices, and the editor\'s lens shows the whole body clear of the sheet', wordFaults.length === 0, wordFaults.slice(0, 4).join('; '));
}
