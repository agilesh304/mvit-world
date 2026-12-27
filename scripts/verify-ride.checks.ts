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
import { DRIVE_SPECS, newDrive, stepDrive, type Drive, type DriveEvent, type DriveInput } from '../src/core/ride/drive';
import { HUMP, breakers, createGround, type RideGround, type Wall } from '../src/core/ride/rideGround';
import { ERRANDS, RIDE, TRAFFIC, createRide, pilot, rankOf, stationOf, stepRide, type RideEvent, type RideInput, type RideState, type RideVehicleId } from '../src/core/ride/rideRules';
import { STATIONS, STATION_IDS, beside, campusRoads, circuits, cueOf, nearestRoad, newSpot, newTrack, spotAt, trackOf, turnTo, wayTo, type CueKind, type StationId } from '../src/core/ride/roads';
import { RIDE_VEHICLES_MAX, TRAFFIC_KINDS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, showTraffic, trafficGeometry } from '../src/core/ride/trafficMesh';
import { COCKPIT, cockpitGeometry, createCockpit, placeCockpit, setCockpit } from '../src/core/ride/cockpitMesh';
import { createBreakers, createGoalMark } from '../src/core/ride/rideFx';
import { RIDE_ARRIVAL, RIDE_SHADOW, RIDE_STAND } from '../src/core/ride/stand';
import { campusRide } from '../src/core/ride/campusRide';
import { spotNear } from '../src/core/world/spots';
import { buildCampus } from '../src/core/world/build';
import { buildFoliagePlan, canopiesOf } from '../src/core/world/foliage';

type Check = (name: string, ok: boolean, detail?: string) => void;
type HitAt = (x: number, z: number, r: number) => string | null;
const voices = Object.entries(COPY);
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const IDLE: RideInput = { steer: 0, gas: 0, brake: 0, boost: false, horn: 0, reset: 0 };
const VEHICLES = ['scooter', 'auto'] as const;

/** How deep the bodywork stands in something solid: nothing, or the hair's breadth the next step pushes it out of */
const _walls: Wall[] = [];
function stuckIn(ground: RideGround, vehicle: RideVehicleId, d: Drive): number {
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
    if (Math.abs(me.lean) > 0.86 || me.yf < -0.01 || me.yf > 1.4) faults.add('fell over or flew off');
    if (r.left > RIDE.most + 1e-6) faults.add('more than a minute to the bell');
    if (r.boost < -1e-6 || r.boost > 1 + 1e-6) faults.add('the boost out of its meter');
    if (r.traffic.length > r.slots) faults.add('too much traffic');
    for (const e of r.events) {
      n[e.kind] = (n[e.kind] ?? 0) + 1;
      if (e.kind === 'goal' && !(r.left > left)) faults.add('a stop gave no time');
      if (e.kind === 'bump' && r.chain !== 0) faults.add('a bump kept the chain');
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
    const b0 = breakers();
    for (const b of b0.slice(1)) if (Math.abs(ground.height(b.x, b.z) - HUMP.high) > 0.03) faults.push('a speed breaker that is none');
    check('the Campus Ride\'s roads: nothing solid on them or on the traffic\'s rounds, a way from every stop to every other, and the speed breakers lie across them',
      faults.length === 0, faults.slice(0, 4).join('; ') || `${net.roads.length} roads, ${STATION_IDS.length} stops at most ${far.toFixed(0)} units apart, ${b0.length} speed breakers`);
  }

  // ---- the driving: on a floor of its own, and against the campus's walls
  {
    const faults: string[] = [];
    const said: string[] = [];
    const floor: RideGround = { walls: () => 0, height: () => 0, paved: () => true, free: () => true };
    const run = (vehicle: RideVehicleId, g: RideGround, d: Drive, input: Partial<DriveInput>, seconds: number, dt: number, events: DriveEvent[] = []) => {
      for (let t = 0; t < seconds - 1e-9; t += dt) stepDrive(d, vehicle, { steer: 0, gas: 0, brake: 0, boost: false, ...input }, g, dt, events);
      return d;
    };
    for (const vehicle of VEHICLES) {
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
        // round to the left, bars over, at speed: how tight, and which way it leans
        const c = run(vehicle, floor, newDrive(0, 0, 0), { gas: 1 }, 4, dt);
        run(vehicle, floor, c, { gas: 1, steer: -1 }, 1.4, dt);
        const radius = c.speed / Math.abs(c.yawRate);
        if (!(c.yaw > 0.5) || (spec.leans ? !(c.lean > 0.3) : !(c.lean < -0.05))) faults.push(`${vehicle}: turns ${c.yaw.toFixed(2)}, leans ${c.lean.toFixed(2)}`);
        const roll = run(vehicle, floor, newDrive(0, 0, 0), { gas: 1 }, 2, dt);
        run(vehicle, floor, roll, {}, 14, dt);
        if (Math.abs(roll.speed) > 0.05) faults.push(`${vehicle}: never rolls out`);
        return { up, top, stop, back, radius };
      });
      for (const o of seen) {
        if (!(o.up > 0.7 && o.up < 3) || Math.abs(o.top - spec.cruise) > 0.6 || !(o.stop > 2 && o.stop < 9) || !(o.back < -1.2 && o.back > -4) || !(o.radius > 5 && o.radius < 16)) faults.push(`${vehicle}: ${JSON.stringify(o)}`);
        if (Math.abs(o.stop - seen[0].stop) > 0.9 || Math.abs(o.up - seen[0].up) > 0.12 || Math.abs(o.radius - seen[0].radius) > 0.6) faults.push(`${vehicle}: rides differently at 20 pictures a second`);
      }
      said.push(`${vehicle}: quick in ${seen[0].up.toFixed(1)} s, stops in ${seen[0].stop.toFixed(1)} units, turns in ${seen[0].radius.toFixed(1)}`);
      // over a speed breaker the wheels leave the ground at speed, and land
      const jolts: DriveEvent[] = [];
      const b = breakers()[2];
      const over = newDrive(b.x - Math.sin(b.yaw) * 9, b.z - Math.cos(b.yaw) * 9, b.yaw);
      Object.assign(over, { vx: Math.sin(b.yaw) * 11, vz: Math.cos(b.yaw) * 11 });
      run(vehicle, ground, over, { gas: 1 }, 1.4, 1 / 60, jolts);
      if (!jolts.some((e) => e.kind === 'jolt')) faults.push(`${vehicle}: a speed breaker is not felt`);
      // broken input is no input
      const d = run(vehicle, floor, newDrive(0, 0, 0), { steer: NaN, gas: Infinity, brake: NaN }, 1, 1 / 60);
      if (![d.x, d.z, d.yaw, d.speed].every(Number.isFinite)) faults.push(`${vehicle}: a broken number got through`);
    }
    // flat out with the bars anywhere from all over the campus, in the coarsest frames there are: never through a wall
    let seed = 41;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let hits = 0;
    for (let i = 0; i < 60; i++) {
      const vehicle = VEHICLES[i % 2];
      const road = net.roads[Math.floor(random() * net.roads.length)];
      spotAt(road, random() * road.length, at);
      const d = newDrive(at.x, at.z, random() * 6.28);
      for (let k = 0; k < 90; k++) {
        const events: DriveEvent[] = [];
        stepDrive(d, vehicle, { steer: Math.sin(i + k * 0.13), gas: 1, brake: 0, boost: true }, ground, 1 / 20, events);
        hits += events.filter((e) => e.kind === 'wall').length;
        if (stuckIn(ground, vehicle, d) > 0.3) faults.push(`through a wall at ${d.x.toFixed(1)}, ${d.z.toFixed(1)}`);
        if (Math.abs(d.x) > 130 || d.z < -110 || d.z > 175) faults.push(`off the campus at ${d.x.toFixed(0)}, ${d.z.toFixed(0)}`);
      }
    }
    check('the driving is the player\'s alone and rides the same at 120, 60 and 20 pictures a second: throttle, brake, reverse, a scooter that leans in and an auto that rolls out, a speed breaker felt, and no wall ever driven through',
      faults.length === 0 && hits > 40, [...new Set(faults)].slice(0, 4).join('; ') || `${said.join('; ')}; ${hits} walls met`);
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

  // ---- what is drawn
  {
    const faults: string[] = [];
    const t = createTraffic(new THREE.MeshBasicMaterial(), false);
    let calls = 0;
    t.group.traverse((o) => void ((o as THREE.Mesh).isMesh && calls++));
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
    for (let i = 0; i < 40; i++) placeVehicle(t, TRAFFIC_KINDS[i % 6], i, 0, 0, 0, 0, 0, 1, '#ffffff', '#ffffff', 1, 2);
    showTraffic(t);
    if (t.placed !== RIDE_VEHICLES_MAX) faults.push('more placed than there is room for');
    const mark = createGoalMark();
    const humps = createBreakers(false);
    humps.geometry.computeBoundingBox();
    if (humps.geometry.boundingBox!.max.y > HUMP.high + 0.03 || tris(humps.geometry) > 900) faults.push('the speed breakers are not as the wheels feel them');
    const cockpit = createCockpit(false);
    // the bars, from every lens a phone or a laptop has: both ends in the picture, the road over them free
    const lens = new THREE.PerspectiveCamera();
    const v = new THREE.Vector3();
    const pos = cockpitGeometry().attributes.position;
    const shares: string[] = [];
    for (const [fov, aspect] of [[62, 16 / 9], [72, 16 / 9], [62, 844 / 390], [80, 390 / 844], [90, 390 / 844]]) {
      Object.assign(lens, { fov, aspect });
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld(true);
      setCockpit(cockpit, { vehicle: 'scooter', steer: 0, speed: 0.5, boost: 0.5, way: 0, swing: 0, nod: 0 });
      placeCockpit(cockpit, lens, 0, 0);
      let top = -1;
      let wide = 0;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(cockpit.matrixWorld).applyMatrix4(lens.projectionMatrix);
        if (Math.abs(v.x) < 0.12) top = Math.max(top, Math.min(1, v.y));
        wide = Math.max(wide, Math.abs(v.x));
      }
      shares.push(top.toFixed(2));
      if (!Number.isFinite(top + wide)) faults.push('the bars are nowhere');
    }
    const extra = calls + 3; // the goal's gate, the speed breakers and the bars
    check(`the Campus Ride draws in ${extra} calls more than the campus with its people away; every vehicle is as big as the rules bump it; the bars stand in every lens`,
      faults.length === 0 && extra <= 10 && COCKPIT.depth > 0.3, faults.slice(0, 4).join('; ') || `traffic up to ${most} triangles each, bars ${tris(cockpitGeometry())}, top of the bars at ${shares.join('/')}`);
    mark.mesh.geometry.dispose();
    mark.mesh.material.dispose();
    humps.geometry.dispose();
    humps.material.dispose();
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
      if (![r.calls.wall, r.calls.air, r.hud.gas, r.hud.reverse, r.hud.reset].every(Boolean)) faults.push(`${name}: the pedals`);
      if (r.calls.near.length !== RIDE.near.length || r.calls.near.some((w) => !w)) faults.push(`${name}: the close calls`);
      const long = Object.values(r.errands).flat().filter((line) => line.length > 34);
      if (long.length) faults.push(`${name}: too long for the card: ${long[0]}`);
    }
    if (voices[0][1].ride.pick.sub === voices[1][1].ride.pick.sub) faults.push('one voice for both');
    check('the ride\'s stand answers by the Main Gate with room to stand, the shadow square holds the whole road, and every stop has three errands and three thanks in both voices', faults.length === 0, faults.slice(0, 5).join('; '));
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
  const [drawn, was] = [playerLook('#2d6a9f', 'girl', true, false, OG), playerLook('#2d6a9f', 'girl', true, false)];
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
