import { useEffect, useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { ActivitySceneProps } from '../activities/types';
import { sfx } from '../audio/sfx';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { createGroundShadeMaterial } from '../world/materials';
import { RIDE_VEHICLES, TRAFFIC, createRide, goalOf, multOf, pilot, rankOf, stepRide, type RideInput, type RideState, type RideVehicleId } from './rideRules';
import { beside, newRoutePoint, pointAt, throughGate } from './route';
import { PAINTS, SHIRTS, clearTraffic, createTraffic, disposeTraffic, placeVehicle, showTraffic } from './trafficMesh';
import { OWN_PAINT } from './paint';
import { createCockpit, placeCockpit, setCockpit } from './cockpitMesh';
import { createGoalMark } from './rideFx';
import { createRideSound } from './rideSound';
import { RIDE_IDLE, callOut, dialOf, kmh, loadRideBest, loadRidePrefs, releaseRide, rideActs, rideCalls, rideHud, rideInput, rideLive, rideReady, saveRideBest, saveRidePrefs, type RideHudState, type RideNews, type RideView } from './rideLive';
import type { RideOptions } from './campusRide';

/** The eye over the bars and how much it sees, upright and across; the chase lens behind the vehicle */
const EYE: Record<RideVehicleId, number> = { scooter: 1.5, auto: 1.46 };
const LENS = { land: 62, tall: 80, boost: 10, chase: { back: 3.7, up: 1.95, fov: 52, tallFov: 70 } } as const;
/** What a ride of three goals or more pays, once a day (App hands it out on leaving) */
const PASS_GOALS = 3;

interface Run {
  ride: RideState;
  /** the traffic's own frame time, for the countdown and the parked look before the start */
  burst: number;
  passed: { x: number; z: number; yaw: number; half: number } | null;
}

const _p = newRoutePoint();
const _q = newRoutePoint();
const _g = newRoutePoint();
const _look = new THREE.Matrix4();
const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _roll = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, 1);
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * The Campus Ride in the scene: the rules (rideRules.ts) stepped once a frame before everything else, then what they say put in the picture:
 * the traffic, the gate of the next goal, the rider's own bars and hands or, from behind, their own vehicle; the camera; the sounds; the
 * HUD's numbers ten times a second. The campus round it is the real one, awake in its morning light with its people away (`hibernate: 'campus'`)
 */
const RideScene: FC<ActivitySceneProps> = ({ session, paused }) => {
  const options = session.memory.options as RideOptions;
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const traffic = useMemo(() => createTraffic(createGroundShadeMaterial(true), options.shadows), [options.shadows]);
  const cockpit = useMemo(() => createCockpit(options.shadows), [options.shadows]);
  const mark = useMemo(() => createGoalMark(), []);
  const sound = useRef<ReturnType<typeof createRideSound> | null>(null);
  const run = useRef<Run | null>((session.memory.run as Run | undefined) ?? null);
  const view = useRef<RideView>('first');
  const feel = useRef({ lean: 0, swing: 0, swingV: 0, nod: 0, nodV: 0, fov: 0, yaw: NaN, way: 0, hud: 0, time: 0, wasV: 0, chase: 0, shakeAt: 0 });
  const paint = useMemo(() => ({ skin: new THREE.Color(options.skin), sleeve: new THREE.Color(options.shirt) }), [options.skin, options.shirt]);

  /** A new ride, the traffic already on the road behind the choice of vehicle */
  const fresh = (vehicle: RideVehicleId): Run => {
    const next: Run = { ride: createRide({ vehicle, seed: options.seed ?? Math.floor(Math.random() * 1e9), slots: 16, ...(options.bell ? { bell: options.bell } : {}) }), burst: 0, passed: null };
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
    releaseRide();
    const begin = (vehicle: RideVehicleId) => {
      const r = fresh(vehicle);
      saveRidePrefs({ vehicle, view: view.current });
      releaseRide();
      rideInput.horn = r.ride.hornSeen;
      rideCalls.set([]);
      rideHud.set({ ...RIDE_IDLE, stage: 'ready', vehicle, view: view.current, left: r.ride.left, boost: r.ride.boost, best: loadRideBest() });
    };
    rideActs.start = begin;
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
    },
    [traffic, cockpit, mark]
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
    const me = RIDE_VEHICLES[r.vehicle];
    const moving = !paused && (hud.stage === 'ready' || hud.stage === 'ride');
    f.time += dt;
    f.shakeAt = Math.max(0, f.shakeAt - dt);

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
          if (!calm) f.lean -= e.side * 0.012;
          if (tier === 2) sfx.buzz(12);
        } else if (e.kind === 'mult') {
          call = { kind: 'mult', mult: e.mult };
          sfx.streak(e.mult);
        } else if (e.kind === 'goal') {
          call = { kind: 'goal', station: e.station, errand: e.errand, seconds: e.seconds, points: e.points };
          s?.goal(multOf(r.chain));
          sfx.buzz(24);
        } else if (e.kind === 'bump') {
          call = { kind: 'bump', vehicle: e.vehicle };
          s?.bump();
          sfx.buzz(60);
          f.shakeAt = 0.4;
          f.nodV -= 5;
        } else if (e.kind === 'boost') s?.boost();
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
    pointAt(r.route, r.s, _p);
    const goal = goalOf(r);

    // ---- the goal: its gate stands across the road; the one just ridden through opens out first
    if (goal) {
      const g = now.passed;
      if (hud.goals !== r.stats.goals && hud.stage === 'ride') {
        const was = r.goals[r.goalIndex - 1];
        pointAt(r.route, was.s, _g);
        now.passed = { x: _g.x, z: _g.z, yaw: _g.yaw, half: _g.side + 0.75 };
        now.burst = 0.001;
      }
      if (now.burst > 0 && now.burst < 1) now.burst = Math.min(1, now.burst + dt / 0.35);
      if (g && now.burst > 0 && now.burst < 1) mark.place(g.x, g.z, g.yaw, g.half);
      else {
        pointAt(r.route, goal.s, _g);
        mark.place(_g.x, _g.z, _g.yaw, _g.side + 0.75);
        now.burst = 0;
      }
      mark.step(f.time, goal.s - r.s, now.burst);
    }
    mark.mesh.visible = goal !== null && hud.stage !== 'over';

    // ---- the lens
    const tall = size.width < size.height;
    const first = view.current === 'first' && hud.stage !== 'pick';
    const k = (rate: number) => 1 - Math.exp(-rate * dt);
    pointAt(r.route, r.s + 5 + r.v * 0.32, _q);
    const yaw = Number.isFinite(f.yaw) ? f.yaw + turnTo(f.yaw, _q.yaw) * k(first ? 7.5 : 5) : _q.yaw;
    f.yaw = yaw;
    const leanTo = -r.steer * (r.vehicle === 'auto' ? 0.03 : 0.075) * Math.min(1, r.v / me.cruise) + _p.bend * r.v * 0.02;
    f.lean += (leanTo - f.lean) * k(8);
    // what hangs in front of you: a weight on a string, pushed about by bends, bumps and the brake
    const push = -r.slide * 0.9 + _p.bend * r.v * r.v * 0.35;
    f.swingV += (push * 0.35 - f.swing * 42 - f.swingV * 2.6) * dt;
    f.swing = Math.max(-0.9, Math.min(0.9, f.swing + f.swingV * dt));
    f.nodV += ((r.v - f.wasV) * -6 - f.nod * 60 - f.nodV * 4) * dt;
    f.nod = Math.max(-0.6, Math.min(0.6, f.nod + f.nodV * dt));
    f.wasV = r.v;
    f.fov += ((r.boosting ? 1 : 0) - f.fov) * k(r.boosting ? 6 : 3);
    f.way += r.v * dt;
    const s = shot.current;
    if (hud.stage === 'pick') {
      // parked before the gate, the lens walking slowly round the vehicle
      const a = _p.yaw + Math.PI + 0.75 + Math.sin(f.time * 0.18) * 0.5;
      const [x, z] = beside(_p, r.off);
      const d = tall ? 6.2 : 4.6;
      s.position.set(x + Math.sin(a) * d, tall ? 2.3 : 1.7, z + Math.cos(a) * d);
      _look.lookAt(s.position, _at.set(x, tall ? -0.25 : 0.7, z), _up);
      // across, the sheet has the right of the picture: the vehicle stands in what is left of it
      s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_up, tall ? 0 : -0.26));
      s.fov = tall ? 56 : 42;
    } else if (first) {
      const [x, z] = beside(_p, r.off);
      const jolt = calm ? 0 : Math.sin(f.time * 47) * 0.05 * (f.shakeAt / 0.4) + Math.sin(f.time * 31) * 0.0022 * Math.min(1, r.v / me.cruise) + Math.sin(f.way * 0.9) * 0.006 * Math.min(1, r.v / me.cruise);
      s.position.set(x, EYE[r.vehicle] + jolt, z);
      // where the road goes, a little towards the side you steer to, the eyes just under the horizon
      const gaze = yaw - r.steer * 0.05;
      _eye.copy(s.position);
      _at.set(_eye.x + Math.sin(gaze), _eye.y - (tall ? 0.16 : 0.12) + f.nod * 0.06, _eye.z + Math.cos(gaze));
      _look.lookAt(_eye, _at, _up);
      s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_z, calm ? 0 : f.lean));
      s.fov = (tall ? LENS.tall : LENS.land) + (calm ? 0 : LENS.boost * f.fov);
    } else {
      const c = LENS.chase;
      // an upright phone sees a narrow slice: the lens stays right behind, and turns into a bend less
      pointAt(r.route, Math.max(0.5, r.s - c.back - (tall ? 0.7 : 0) - f.fov * 0.9), _q);
      const [bx, bz] = beside(_q, r.off * (tall ? 0.95 : 0.78));
      pointAt(r.route, r.s + (tall ? 2.6 : 5.5), _q);
      const [ax, az] = beside(_q, r.off * (tall ? 0.85 : 0.55));
      s.position.set(bx, c.up + (calm ? 0 : Math.sin(f.time * 47) * 0.05 * (f.shakeAt / 0.4)), bz);
      _look.lookAt(s.position, _at.set(ax, 0.95, az), _up);
      s.quaternion.setFromRotationMatrix(_look).multiply(_roll.setFromAxisAngle(_z, calm ? 0 : f.lean * 0.4));
      s.fov = (tall ? c.tallFov : c.fov) + (calm ? 0 : LENS.boost * f.fov);
    }
    cameraShot.current = s;
    sway.current.bob = calm ? 0 : Math.sin(f.time * 47) * 0.012 * (f.shakeAt / 0.4) + Math.sin(f.time * 38) * 0.0008 * Math.min(1, r.v / me.cruise);
    sway.current.roll = calm ? 0 : -f.lean * 0.35;
    cockpit.visible = first;
    if (first) setCockpit(cockpit, { vehicle: r.vehicle, steer: r.steer, speed: dialOf(r.vehicle, r.v), boost: r.boost, way: f.way, swing: f.swing, nod: f.nod, skin: paint.skin, sleeve: paint.sleeve });

    // ---- everyone on the road
    clearTraffic(traffic);
    if (!first) {
      const [x, z] = beside(_p, r.off);
      placeVehicle(traffic, r.vehicle, x, 0, z, _p.yaw - r.slide * 0.045, -f.lean * 1.6, 0, 1, OWN_PAINT[r.vehicle], options.shirt, me.width, me.length);
    }
    for (const t of r.traffic) {
      const spec = TRAFFIC[t.kind];
      // grown in out of the distance; the oncoming at the turn leave (and come in) by the Arch Gate, straight on
      const grown = Math.min(1, t.age / 0.7);
      const gate = t.dir < 0 ? throughGate(r.route, t.s) : null;
      let x: number;
      let z: number;
      let yawT: number;
      if (gate) {
        pointAt(r.route, gate.edge, _q);
        const out = gate.edge > t.s ? 1 : -1; // past the turn's middle it rides out of that edge against the route's way, before it in along it
        [x, z] = beside(_q, t.off);
        x -= Math.sin(_q.yaw) * gate.beyond * out;
        z -= Math.cos(_q.yaw) * gate.beyond * out;
        yawT = _q.yaw + Math.PI;
      } else {
        pointAt(r.route, t.s, _q);
        [x, z] = beside(_q, t.off);
        yawT = _q.yaw + (t.dir < 0 ? Math.PI : 0);
      }
      const shaken = t.shaken < 0.6 ? Math.sin(t.shaken * 40) * 0.1 * (1 - t.shaken / 0.6) : 0;
      const two = t.kind === 'scooter' || t.kind === 'bike' || t.kind === 'cycle';
      const wobble = Math.sin(r.time * 1.7 + t.phase) * (two ? 0.05 : 0.008);
      placeVehicle(traffic, t.kind, x, 0, z, yawT + (two ? Math.cos(r.time * 1.2 + t.phase) * 0.05 : 0), wobble + shaken, 0, grown, PAINTS[t.kind][t.paint], SHIRTS[t.shirt], spec.width, spec.length);
    }
    showTraffic(traffic);

    // ---- the body waits under the ride, so the campus's detail, shade and signs follow it
    rideLive.x = _p.x;
    rideLive.z = _p.z;
    rideLive.yaw = yaw;
    sound.current?.run(r.vehicle, r.v, r.boosting, moving && hud.stage === 'ride');

    // ---- the HUD, ten times a second, and at once when something changed
    f.hud += dt;
    const stage = hud.stage === 'pick' || hud.stage === 'over' ? hud.stage : r.phase === 'ready' ? 'ready' : r.phase === 'ride' ? 'ride' : 'over';
    if (moving && (f.hud >= 0.1 || stage !== hud.stage || r.stats.goals !== hud.goals || multOf(r.chain) !== hud.mult)) {
      f.hud = 0;
      const next: RideHudState = {
        ...hud, stage, vehicle: r.vehicle, view: view.current, left: Math.round(r.left * 10) / 10,
        goal: goal ? { station: goal.station, errand: goal.errand, metres: Math.max(0, Math.round(goal.s - r.s)) } : null,
        mult: multOf(r.chain), chain: r.chain, holds: r.chain > 0 ? Math.max(0, Math.min(1, r.chainLeft / 4.4)) : 0,
        boost: Math.round(r.boost * 50) / 50, boosting: r.boosting, score: Math.round(r.score / 5) * 5, goals: r.stats.goals, speed: kmh(r.v),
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
      <primitive object={mark.mesh} />
      <primitive object={cockpit} />
    </>
  );
};
export default RideScene;
