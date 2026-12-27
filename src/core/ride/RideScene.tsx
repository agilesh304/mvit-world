import { useEffect, useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { ActivitySceneProps } from '../activities/types';
import { sfx } from '../audio/sfx';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { createGroundShadeMaterial } from '../world/materials';
import { DRIVE_SPECS } from './drive';
import { RIDE, TRAFFIC, createRide, multOf, pilot, rankOf, stationOf, stepRide, type RideInput, type RideState, type RideVehicleId } from './rideRules';
import { campusGround } from './campusGround';
import { barsOf, bodyOf, chaseLens, feelEvent, firstLens, newFeel, shake, stepFeel } from './rideLens';
import { createMarks, dustOff, leaveMarks } from './rideMarks';
import type { Station } from './roads';
import { PAINTS, SHIRTS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, showTraffic } from './trafficMesh';
import { OWN_PAINT } from './paint';
import { createCockpit, placeCockpit, setCockpit } from './cockpitMesh';
import { createGoalMark } from './rideFx';
import { createRideSound } from './rideSound';
import { RIDE_IDLE, callOut, dialOf, kmh, loadRideBest, loadRidePrefs, releaseRide, rideActs, rideCalls, rideHud, rideInput, rideLive, rideReady, saveRideBest, saveRidePrefs, type RideHudState, type RideNews, type RideView } from './rideLive';
import type { RideOptions } from './campusRide';

/** What a ride of three goals or more pays, once a day (App hands it out on leaving) */
const PASS_GOALS = 3;

interface Run {
  ride: RideState;
  /** the gate just ridden through, 0..1 on its way out */
  burst: number;
  passed: Station | null;
}

const _look = new THREE.Matrix4();
const _at = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _roll = new THREE.Quaternion();
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * The Campus Ride in the scene: the rules (rideRules.ts, the driving itself in drive.ts) stepped once a frame before everything else, then what they say put
 * in the picture: the traffic, the gate of the next goal once it is near, the rider's own bars and hands or, from behind, their own vehicle; the camera, which
 * leans, dives and bounces with it; the sounds; the HUD's arrow and numbers ten times a second. The campus round it is the real one, awake in its morning light with its people away (`hibernate: 'campus'`)
 */
const RideScene: FC<ActivitySceneProps> = ({ session, paused }) => {
  const options = session.memory.options as RideOptions;
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const traffic = useMemo(() => createTraffic(createGroundShadeMaterial(true), options.shadows), [options.shadows]);
  const cockpit = useMemo(() => createCockpit(options.shadows), [options.shadows]);
  const mark = useMemo(() => createGoalMark(), []);
  const marks = useMemo(() => createMarks(), []);
  const sound = useRef<ReturnType<typeof createRideSound> | null>(null);
  const run = useRef<Run | null>((session.memory.run as Run | undefined) ?? null);
  const view = useRef<RideView>('first');
  const feel = useRef(newFeel());
  const hudAt = useRef(0);
  const paint = useMemo(() => ({ skin: new THREE.Color(options.skin), sleeve: new THREE.Color(options.shirt) }), [options.skin, options.shirt]);

  /** A new ride, the traffic already on the road behind the choice of vehicle */
  const fresh = (vehicle: RideVehicleId): Run => {
    const next: Run = { ride: createRide({ vehicle, seed: options.seed ?? Math.floor(Math.random() * 1e9), ground: campusGround(), slots: 16, ...(options.bell ? { bell: options.bell } : {}) }), burst: 0, passed: null };
    run.current = next;
    session.memory.run = next;
    feel.current.yaw = NaN;
    return next;
  };

  useEffect(() => {
    const prefs = loadRidePrefs();
    const asked = options.vehicle ?? prefs.vehicle;
    view.current = options.view ?? prefs.view;
    const held = run.current;
    if (!held) fresh(asked);
    const started = held !== null && rideHud.get().stage !== 'pick';
    if (!started) rideHud.set({ ...RIDE_IDLE, vehicle: asked, view: view.current, best: loadRideBest() });
    const s = createRideSound();
    sound.current = s;
    rideInput.horn = 0;
    rideInput.reset = 0;
    releaseRide();
    const begin = (vehicle: RideVehicleId) => {
      const r = fresh(vehicle);
      saveRidePrefs({ vehicle, view: view.current });
      releaseRide();
      s.wake(vehicle);
      rideInput.horn = r.ride.hornSeen;
      rideInput.reset = r.ride.resetSeen;
      rideCalls.set([]);
      rideHud.set({ ...RIDE_IDLE, stage: 'ready', vehicle, view: view.current, left: r.ride.left, boost: r.ride.boost, best: loadRideBest() });
    };
    rideActs.start = begin;
    rideActs.choose = (vehicle) => {
      if (rideHud.get().stage !== 'pick' || run.current?.ride.vehicle === vehicle) return;
      fresh(vehicle);
      rideHud.set({ ...rideHud.get(), vehicle });
    };
    rideActs.again = () => rideHud.set({ ...RIDE_IDLE, stage: 'pick', vehicle: rideHud.get().vehicle, view: view.current, best: loadRideBest() });
    rideActs.view = () => {
      view.current = view.current === 'first' ? 'chase' : 'first';
      feel.current.yaw = NaN;
      saveRidePrefs({ vehicle: rideHud.get().vehicle, view: view.current });
      rideHud.set({ ...rideHud.get(), view: view.current });
    };
    if (options.autostart && !started) begin(asked);
    rideLive.on = true;
    return () => {
      rideLive.on = false;
      rideReady.set(false);
      rideHud.set(RIDE_IDLE);
      rideCalls.set([]);
      releaseRide();
      s.stop();
      sound.current = null;
      cameraShot.current = null;
      cameraShot.cutOut = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  useEffect(
    () => () => {
      disposeTraffic(traffic);
      cockpit.geometry.dispose();
      cockpit.material.dispose();
      mark.mesh.geometry.dispose();
      mark.mesh.material.dispose();
      marks.mesh.geometry.dispose();
      marks.mesh.material.dispose();
    },
    [traffic, cockpit, mark, marks]
  );
  // the bars go where the lens is at the moment they are drawn
  const sway = useRef({ bob: 0, roll: 0 });
  useMemo(() => {
    cockpit.onBeforeRender = (_r, _s, cam) => {
      const lens = cam as THREE.PerspectiveCamera;
      if (lens.isPerspectiveCamera) placeCockpit(cockpit, lens, sway.current.bob, sway.current.roll);
    };
  }, [cockpit]);

  const shot = useRef<CameraShot>({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60, snap: true });

  useFrame(({ size }, delta) => {
    const now = run.current;
    if (!now) return;
    const dt = Math.min(Number.isFinite(delta) ? delta : 0, 0.05);
    const f = feel.current;
    const r = now.ride;
    const hud = rideHud.get();
    const me = r.me;
    const spec = DRIVE_SPECS[r.vehicle];
    const moving = !paused && (hud.stage === 'ready' || hud.stage === 'ride');
    // ---- the rules
    if (moving) {
      const input: RideInput = options.bot ? pilot(r, 0.7) : rideInput;
      stepRide(r, dt, input);
      for (const e of r.events) {
        let call: RideNews | null = null;
        const s = sound.current;
        if (e.kind === 'count') {
          call = { kind: 'count', n: e.n };
          sfx.beep();
        } else if (e.kind === 'go') {
          call = { kind: 'go' };
          sfx.beep(true);
        } else if (e.kind === 'near') {
          const tier = e.points >= 125 ? 2 : e.points >= 100 ? 1 : 0;
          call = { kind: 'near', points: e.points, side: e.side, oncoming: e.oncoming, mult: e.mult, tier };
          s?.pass(e.side, (tier + 1) / 3, e.oncoming);
          if (!calm) f.tip -= e.side * 0.014;
          if (tier === 2) sfx.buzz(12);
        } else if (e.kind === 'mult') {
          call = { kind: 'mult', mult: e.mult };
          sfx.streak(e.mult);
        } else if (e.kind === 'goal') {
          call = { kind: 'goal', station: e.station, errand: e.errand, seconds: e.seconds, points: e.points };
          s?.goal(multOf(r.chain));
          sfx.buzz(24);
          now.passed = r.net.stations[e.station];
          now.burst = 0.001;
        } else if (e.kind === 'bump') {
          call = { kind: 'bump', vehicle: e.vehicle };
          s?.bump();
          sfx.buzz(60);
          shake(f, 0.4, 1);
          f.nodV -= 5;
        } else if (e.kind === 'wall') {
          s?.thud(clamp(e.hard / 11, 0.08, 1));
          if (e.crash && me.fall <= 0) call = { kind: 'wall' };
          if (e.hard > 2) sfx.buzz(e.crash ? 50 : 18);
          feelEvent(f, e, calm);
        } else if (e.kind === 'touch') {
          s?.thud(clamp(e.hard / 9, 0.08, 0.4));
          sfx.buzz(14);
          shake(f, 0.15, 0.3);
        } else if (e.kind === 'jolt') {
          s?.jolt(clamp(e.hard / 1.6, 0.1, 1));
          if (e.hard > 0.9) sfx.buzz(10);
          feelEvent(f, e, calm);
        } else if (e.kind === 'land') {
          const hard = clamp(e.hard / 5, 0.1, 1);
          s?.land(r.vehicle, hard);
          sfx.buzz(12 + Math.round(26 * hard));
          if (hard > 0.55) dustOff(marks, me.x, 0, me.z, 5, 0.3, 0.8);
          feelEvent(f, { ...e, seconds: 0 }, calm);
        } else if (e.kind === 'fall') {
          call = { kind: 'fall', why: e.why, line: Math.floor(Math.random() * 64) };
          s?.still(r.vehicle);
          s?.spill(r.vehicle);
          sfx.buzz(90);
          dustOff(marks, me.x, 0, me.z, 7, 0.45, 1.1);
          feelEvent(f, e, calm);
        } else if (e.kind === 'up') {
          call = { kind: 'up', line: Math.floor(Math.random() * 64) };
          s?.dust();
          s?.wake(r.vehicle, true);
          dustOff(marks, me.x, 0.6, me.z, 6, 0.28, 0.7);
          feelEvent(f, e, calm);
        } else if (e.kind === 'air') call = { kind: 'air', points: e.points };
        else if (e.kind === 'toot') s?.toot(e.vehicle, 0);
        else if (e.kind === 'reset') f.yaw = NaN;
        else if (e.kind === 'boost') s?.boost();
        else if (e.kind === 'horn') s?.horn(r.vehicle);
        else if (e.kind === 'low') {
          call = { kind: 'low' };
          s?.bell();
        } else if (e.kind === 'over') {
          call = { kind: 'over' };
          s?.bell();
        }
        if (call) callOut(call);
      }
      r.events.length = 0;
    }
    const goal = stationOf(r);

    // ---- the goal: its gate stands across the road; the one just ridden through opens out first
    if (now.burst > 0) {
      now.burst += dt / 0.35;
      if (now.burst >= 1) [now.burst, now.passed] = [0, null];
    }
    const gate = now.passed ?? goal;
    mark.place(gate.x, gate.z, gate.yaw, gate.half);
    mark.step(f.time, Math.hypot(gate.x - me.x, gate.z - me.z), now.burst);
    mark.mesh.visible = hud.stage !== 'over' && hud.stage !== 'pick';

    // ---- the lens
    const tall = size.width < size.height;
    const first = view.current === 'first' && hud.stage !== 'pick';
    stepFeel(f, me, dt, { boosting: r.boosting, calm });
    leaveMarks(marks, me, r.vehicle, moving ? dt : 0);
    marks.step(moving ? dt : 0);
    const pace = Math.min(1, Math.abs(me.speed) / spec.cruise);
    const s = shot.current;
    if (hud.stage === 'pick') {
      // parked before the gate, the lens walking slowly round the vehicle
      const a = me.yaw + Math.PI + 0.75 + Math.sin(f.time * 0.18) * 0.5;
      const { x, z } = me;
      const d = tall ? 6.2 : 4.6;
      s.position.set(x + Math.sin(a) * d, tall ? 2.3 : 1.7, z + Math.cos(a) * d);
      _look.lookAt(s.position, _at.set(x, tall ? -0.25 : 0.7, z), _up);
      // across, the sheet has the right of the picture: the vehicle stands in what is left of it
      s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_up, tall ? 0 : -0.26));
      s.fov = tall ? 56 : 42;
    } else if (first) firstLens(s, f, me, r.vehicle, dt, { tall, calm });
    else chaseLens(s, f, me, r.vehicle, r.ground, dt, { tall, calm });
    cameraShot.current = s;
    sway.current = barsOf(f, me, spec, calm);
    cockpit.visible = first;
    if (first) setCockpit(cockpit, { vehicle: r.vehicle, steer: me.steer * (1.5 - 0.9 * pace), speed: dialOf(r.vehicle, me.speed), boost: r.boost, way: f.way, swing: f.swing, nod: f.nod, skin: paint.skin, sleeve: paint.sleeve });

    // ---- everyone on the road
    clearTraffic(traffic);
    if (!first) {
      const body = bodyOf(f, me, spec);
      placeVehicle(traffic, r.vehicle, me.x, body.y, me.z, me.yaw, body.roll, body.pitch, 1, OWN_PAINT[r.vehicle], options.shirt, spec.width, spec.length);
    }
    for (const t of r.traffic) {
      const size = TRAFFIC[t.kind];
      // grown in out of the distance; over a speed breaker front wheels first, like everyone
      const grown = Math.min(1, t.age / 0.7);
      const [fx, fz, axle] = [Math.sin(t.yaw), Math.cos(t.yaw), size.length * 0.32];
      const [yf, yr] = [r.ground.height(t.x + fx * axle, t.z + fz * axle), r.ground.height(t.x - fx * axle, t.z - fz * axle)];
      const shaken = t.shaken < 0.6 ? Math.sin(t.shaken * 40) * 0.1 * (1 - t.shaken / 0.6) : 0;
      const two = t.kind === 'scooter' || t.kind === 'bike' || t.kind === 'cycle';
      const wobble = Math.sin(r.time * 1.7 + t.phase) * (two ? 0.05 : 0.008);
      placeVehicle(traffic, t.kind, t.x, (yf + yr) / 2, t.z, t.yaw + (two ? Math.cos(r.time * 1.2 + t.phase) * 0.05 : 0), wobble + shaken, Math.atan2(yr - yf, axle * 2), grown, PAINTS[t.kind][t.paint], SHIRTS[t.shirt], size.width, size.length);
    }
    showTraffic(traffic);

    // ---- the body waits under the ride, so the campus's detail, shade and signs follow it
    rideLive.x = me.x;
    rideLive.z = me.z;
    rideLive.yaw = f.yaw;
    sound.current?.run(r.vehicle, { speed: me.speed, gas: r.phase === 'ride' ? me.gas : 0, skid: me.skid, grass: me.grass, boosting: r.boosting, air: me.air > 0.05, on: moving && (hud.stage === 'ride' || hud.stage === 'ready') });

    // ---- the HUD, ten times a second, and at once when something changed
    hudAt.current += dt;
    const stage = hud.stage === 'pick' || hud.stage === 'over' ? hud.stage : r.phase === 'ready' ? 'ready' : r.phase === 'ride' ? 'ride' : 'over';
    if (moving && (hudAt.current >= 0.1 || stage !== hud.stage || r.stats.goals !== hud.goals || multOf(r.chain) !== hud.mult)) {
      hudAt.current = 0;
      const next: RideHudState = {
        ...hud, stage, vehicle: r.vehicle, view: view.current, left: Math.round(r.left * 10) / 10,
        goal: { station: r.goal.station, errand: r.goal.errand, metres: Math.max(0, Math.round(r.track.length)) }, cue: r.cue, stuck: r.stuck > RIDE.stuck,
        mult: multOf(r.chain), chain: r.chain, holds: r.chain > 0 ? Math.max(0, Math.min(1, r.chainLeft / RIDE.chain.holds)) : 0,
        boost: Math.round(r.boost * 50) / 50, boosting: r.boosting, score: Math.round(r.score / 5) * 5, goals: r.stats.goals, speed: kmh(me.speed),
      };
      if (stage === 'over') {
        const score = Math.round(r.score / 5) * 5;
        const best = loadRideBest();
        if (!options.bot) saveRideBest(score);
        if (r.stats.goals >= PASS_GOALS && !options.bot) session.memory.passed = true;
        next.best = options.bot ? best : Math.max(best, score);
        next.result = { score, goals: r.stats.goals, near: r.stats.near, bestMult: r.stats.bestMult, seconds: Math.round(r.time), rank: rankOf(r.stats.goals), newBest: score > best && !options.bot, paid: 0 };
        releaseRide();
      }
      rideHud.set(next);
    }
    if (!rideReady.get()) rideReady.set(true);
  }, -1);

  // the first pictures compile behind the curtain
  useEffect(() => {
    camera.updateMatrixWorld();
  }, [camera]);

  return (
    <>
      <primitive object={traffic.group} />
      <primitive object={marks.mesh} />
      <primitive object={mark.mesh} />
      <primitive object={cockpit} />
    </>
  );
};
export default RideScene;
