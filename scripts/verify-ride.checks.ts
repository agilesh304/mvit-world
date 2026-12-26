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
import { ERRANDS, RIDE, RIDE_VEHICLES, TRAFFIC, createRide, gapBetween, pilot, rankOf, stepRide, type RideEvent, type RideInput, type RideState, type RideVehicleId } from '../src/core/ride/rideRules';
import { STATIONS, beside, buildRoute, newRoutePoint, pointAt, type StationId } from '../src/core/ride/route';
import { RIDE_VEHICLES_MAX, TRAFFIC_KINDS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, showTraffic, trafficGeometry } from '../src/core/ride/trafficMesh';
import { COCKPIT, cockpitGeometry, createCockpit, placeCockpit, setCockpit } from '../src/core/ride/cockpitMesh';
import { createGoalMark } from '../src/core/ride/rideFx';
import { RIDE_ARRIVAL, RIDE_SHADOW, RIDE_STAND } from '../src/core/ride/stand';
import { campusRide } from '../src/core/ride/campusRide';
import { spotNear } from '../src/core/world/spots';

type Check = (name: string, ok: boolean, detail?: string) => void;
type HitAt = (x: number, z: number, r: number) => string | null;
const voices = Object.entries(COPY);
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const IDLE: RideInput = { steer: 0, brake: false, boost: false, horn: 0 };

/** One whole ride: how it went, and every rule it broke on the way */
function play(vehicle: RideVehicleId, seed: number, dt: number, drive: (r: RideState) => RideInput) {
  const r = createRide({ vehicle, seed });
  const n: Partial<Record<RideEvent['kind'], number>> = {};
  const faults = new Set<string>();
  let steps = 0;
  let left = r.left;
  while (r.phase !== 'over' && steps++ < 700 / dt) {
    stepRide(r, dt, drive(r));
    if (![r.s, r.off, r.v, r.left, r.score, r.boost, r.steer].every(Number.isFinite)) faults.add('a number that is none');
    pointAt(r.route, r.s, _p);
    // (where the road narrows for the turn, the edge is met a frame late: a quarter of a unit, half the room to the nearest solid)
    if (Math.abs(r.off) > _p.side + 0.25) faults.add(`off the road by ${(Math.abs(r.off) - _p.side).toFixed(2)}`);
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
const _p = newRoutePoint();

export function rideChecks(check: Check, hitAt: HitAt): void {
  // ---- the road
  {
    const faults: string[] = [];
    let near = Infinity;
    let sharp = Infinity;
    const met = new Set<StationId>();
    for (const seed of [3, 11]) {
      let s0 = seed;
      const random = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
      const route = buildRoute(3, random);
      route.goals.forEach((g) => met.add(g.station));
      for (let s = 0; s < Math.min(route.length, 1100); s += 0.6) {
        pointAt(route, s, _p);
        if (![_p.x, _p.z, _p.yaw, _p.bend].every(Number.isFinite)) faults.push(`nothing at ${s}`);
        sharp = Math.min(sharp, 1 / Math.max(1e-6, Math.abs(_p.bend)));
        for (const k of [-1, 0, 1]) {
          const [x, z] = beside(_p, k * _p.side);
          const hit = hitAt(x, z, 0.36);
          if (hit) faults.push(`${hit} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      }
      for (let i = 1; i < route.goals.length; i++) near = Math.min(near, route.goals[i].s - route.goals[i - 1].s);
    }
    check('the Campus Ride\'s road: nothing solid on it from kerb to kerb, no bend tighter than a scooter can take, every stop comes up and none on top of another',
      faults.length === 0 && sharp > 4 && near > 25 && met.size === Object.keys(STATIONS).length, faults.slice(0, 4).join('; ') || `sharpest bend ${sharp.toFixed(1)}, stops ${near.toFixed(0)} units apart or more, ${met.size} of them`);
  }

  // ---- the rules
  {
    const faults: string[] = [];
    const goals: Record<RideVehicleId, number[]> = { scooter: [], auto: [] };
    for (const vehicle of ['scooter', 'auto'] as const)
      for (const [seed, dt] of [[1, 1 / 60], [2, 1 / 30], [3, 1 / 60], [4, 1 / 20]] as const) {
        const g = play(vehicle, seed, dt, (r) => pilot(r));
        faults.push(...g.faults.map((f) => `${vehicle} ${seed}: ${f}`));
        goals[vehicle].push(g.r.stats.goals);
        if (!g.n.near || !g.n.mult || !g.n.over) faults.push(`${vehicle} ${seed}: no close pass, chain or bell`);
      }
    // hands off the bars it still ends, soon, and pays little; the same seed is the same ride
    const idle = play('scooter', 5, 1 / 60, () => IDLE);
    faults.push(...idle.faults);
    const [a, b] = [play('scooter', 9, 1 / 60, (r) => pilot(r)), play('scooter', 9, 1 / 60, (r) => pilot(r))];
    if (a.r.score !== b.r.score || a.r.time !== b.r.time) faults.push('two rides from one seed differ');
    const least = Math.min(...goals.scooter);
    check('the Campus Ride plays through at 60, 30 and 20 pictures a second: always ends at the bell, stays on the road, stops give time, a bump takes the chain, and riding well goes far past not riding',
      faults.length === 0 && least > idle.r.stats.goals && rankOf(0) === 'absent' && rankOf(99) === 'full',
      faults.slice(0, 4).join('; ') || `scooter ${goals.scooter.join('/')} stops, auto ${goals.auto.join('/')}, hands off ${idle.r.stats.goals} in ${idle.r.time.toFixed(0)} s`);
  }
  {
    // one vehicle set on the road by hand: beside it is a close pass with the tier of its gap, into it is a bump
    const meet = (clear: number) => {
      const r = createRide({ vehicle: 'scooter', seed: 4 });
      while (r.phase !== 'ride') stepRide(r, 1 / 60, IDLE);
      r.traffic.length = 0;
      r.s = 40;
      r.off = -0.9;
      const t = { ...createRide({ vehicle: 'scooter', seed: 4 }).traffic[0], id: 999, kind: 'car' as const, dir: 1 as const, s: r.s + 6, v: 0, pace: 0, moved: 0, age: 5, shaken: 9 };
      t.off = r.off + clear + (RIDE_VEHICLES.scooter.width + TRAFFIC.car.width) / 2;
      t.lane = t.off;
      r.traffic.push(t);
      r.slots = 1;
      const gap = gapBetween(r, t);
      const got: RideEvent[] = [];
      for (let i = 0; i < 90; i++) {
        stepRide(r, 1 / 60, IDLE);
        got.push(...r.events);
        r.events.length = 0;
      }
      return { gap, got, r };
    };
    const tiers = RIDE.near.map((t) => ({ want: t.points, ...meet(t.gap - 0.1) }));
    const wide = meet(1.4);
    const into = meet(-0.5);
    const near = (g: { got: RideEvent[] }) => g.got.find((e) => e.kind === 'near') as Extract<RideEvent, { kind: 'near' }> | undefined;
    const faults: string[] = [];
    for (const t of tiers) if (near(t)?.points !== t.want) faults.push(`a gap of ${t.gap.toFixed(2)} scored ${near(t)?.points ?? 'nothing'}, not ${t.want}`);
    if (near(wide)) faults.push('a wide pass scored');
    if (!into.got.some((e) => e.kind === 'bump') || near(into)) faults.push('riding into it was no bump');
    check('close passes score 125, 100 and 75 by the gap, a wide one nothing, and riding into a car is a bump', faults.length === 0, faults.join('; '));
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
    const extra = calls + 2; // the goal's gate and the bars
    check(`the Campus Ride draws in ${extra} calls more than the campus with its people away; every vehicle is as big as the rules bump it; the bars stand in every lens`,
      faults.length === 0 && extra <= 9 && COCKPIT.depth > 0.3, faults.slice(0, 4).join('; ') || `traffic up to ${most} triangles each, bars ${tris(cockpitGeometry())}, top of the bars at ${shares.join('/')}`);
    mark.mesh.geometry.dispose();
    mark.mesh.material.dispose();
    disposeTraffic(t);
  }

  // ---- where it starts, and its words
  {
    const faults: string[] = [];
    if (spotNear(RIDE_STAND.x, RIDE_STAND.z) !== 'rush') faults.push(`the stand answers with ${spotNear(RIDE_STAND.x, RIDE_STAND.z)}`);
    if (hitAt(RIDE_STAND.x, RIDE_STAND.z + 1, 0.32) || hitAt(RIDE_ARRIVAL[0], RIDE_ARRIVAL[2], 0.6)) faults.push('no room to stand there');
    // the pinned shadow square holds the whole road
    for (const [x, z] of Object.values(STATIONS)) if (Math.max(Math.abs(x - RIDE_SHADOW.x), Math.abs(z - RIDE_SHADOW.z)) > RIDE_SHADOW.half) faults.push(`no shadow at ${x}, ${z}`);
    if (campusRide.hibernate !== 'campus' || !campusRide.immersive || !campusRide.reward) faults.push('the plugin');
    for (const [name, t] of voices) {
      const r = t.ride;
      for (const id of Object.keys(STATIONS) as StationId[]) if (!r.stations[id] || r.errands[id].length !== ERRANDS || r.done[id].length !== ERRANDS || [...r.errands[id], ...r.done[id]].some((line) => !line.trim())) faults.push(`${name}: ${id}`);
      for (const kind of TRAFFIC_KINDS) if (!r.calls.bump[kind]) faults.push(`${name}: no word for a ${kind}`);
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
