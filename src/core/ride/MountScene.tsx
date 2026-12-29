import { useEffect, useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { sfx } from '../audio/sfx';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { BIKE_PAINT, bikeLive, ownKind } from '../world/bicycle';
import { createCockpit, placeCockpit, setCockpit } from './cockpitMesh';
import { DRIVE_SPECS, type MountId } from './drive';
import { mountGround } from './mount';
import { barsOf, bodyOf, feelEvent, mountLens, newFeel, shake, stepFeel } from './rideLens';
import { callOut, dialOf, kmh, loadRidePrefs, mountActs, mountHud, nextMountView, releaseRide, resetLook, rideCalls, rideLook, saveRidePrefs, stepLook, type MountView } from './rideLive';
import { createMarks, dustOff, leaveMarks } from './rideMarks';
import { createRideSound } from './rideSound';

export interface MountSceneProps {
  shadows: boolean;
  /** the player's own colours, on the arms over the bars */
  shirt: string;
  skin: string;
  /** a view asked for by the address (the pictures, Preview only) */
  view?: MountView;
  /** the horn or the bell was pressed: whoever is near turns round (App) */
  onHorn: (kind: MountId) => void;
}

/** Getting on, the lens glides in over the bars: they come up from below as it arrives, and only then the machine itself goes out of the picture */
const ARRIVE = { from: 0.62, seconds: 0.45 } as const;
/** A leap shorter than this is nothing to shout about */
const LEAP = 0.32;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Riding about the campus as it feels: what `ride/mount.ts` did this frame, put in the picture by the same springs, lenses, handlebars, marks and sounds as the
 * 8:25 Rush. The campus round it stays as it is, with its people on it. Its own chunk; until it is there the follow camera rides along
 */
const MountScene: FC<MountSceneProps> = ({ shadows, shirt, skin, view: asked, onHorn }) => {
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const cockpit = useMemo(() => createCockpit(shadows), [shadows]);
  const marks = useMemo(() => createMarks(), []);
  const colours = useMemo(() => ({ skin: new THREE.Color(skin), sleeve: new THREE.Color(shirt) }), [skin, shirt]);
  const feel = useRef(newFeel());
  const view = useRef<MountView>(asked ?? loadRidePrefs().view);
  const sound = useRef<ReturnType<typeof createRideSound> | null>(null);
  const on = useRef({ t: 0, woken: false, hudAt: 0 });
  const horn = useRef(onHorn);
  horn.current = onHorn;
  const shot = useRef<CameraShot>({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 60, cut: true });
  const sway = useRef({ bob: 0, roll: 0 });
  const lastMult = useRef(1);

  useEffect(() => {
    const s = createRideSound();
    sound.current = s;
    const kind = ownKind();
    rideCalls.set([]);
    resetLook();
    rideLook.held = false;
    mountHud.set({ kind, view: view.current, speed: 0, boost: 1, boosting: false });
    mountActs.view = () => {
      const next = nextMountView(view.current);
      view.current = next;
      feel.current.yaw = NaN;
      resetLook();
      // kept for the next ride; the two that are for a look at yourself are not how anyone sets off
      if (next === 'first' || next === 'chase') saveRidePrefs({ ...loadRidePrefs(), view: next });
      const hud = mountHud.get();
      if (hud) mountHud.set({ ...hud, view: view.current });
    };
    return () => {
      s.still(kind);
      // the engine's last cough is heard out
      window.setTimeout(() => s.stop(), 700);
      sound.current = null;
      mountActs.view = () => {};
      mountHud.set(null);
      rideCalls.set([]);
      releaseRide();
      bikeLive.inside = false;
      if (cameraShot.current === shot.current) cameraShot.current = null; // and the lens glides back out to the player's own view
    };
  }, []);
  useEffect(
    () => () => {
      cockpit.geometry.dispose();
      cockpit.material.dispose();
    },
    [cockpit]
  );
  useEffect(
    () => () => {
      marks.mesh.geometry.dispose();
      marks.mesh.material.dispose();
    },
    [marks]
  );
  useMemo(() => {
    // the bars go where the lens is at the moment they are drawn
    cockpit.onBeforeRender = (_r, _s, cam) => {
      const lens = cam as THREE.PerspectiveCamera;
      if (lens.isPerspectiveCamera) placeCockpit(cockpit, lens, sway.current.bob, sway.current.roll);
    };
    cockpit.visible = false;
  }, [cockpit]);

  // after the machine has been driven (world/BikeLayer.tsx, -2), before Player takes its seat and the camera its place
  useFrame(({ size }, delta) => {
    if (!bikeLive.on) {
      cockpit.visible = false;
      return;
    }
    const dt = Math.min(Number.isFinite(delta) ? delta : 0, 0.05);
    const kind = ownKind();
    const spec = DRIVE_SPECS[kind];
    const { me, news, ride } = bikeLive;
    const f = feel.current;
    const s = sound.current;
    const o = on.current;
    o.t += dt;
    if (!o.woken && s && (sfx.bus()?.ctx.state === 'running' || o.t > 1.5)) {
      o.woken = true;
      s.wake(kind);
    }

    // ---- what just happened
    for (const e of news) {
      if (e.kind === 'wall') {
        s?.thud(clamp(e.hard / 11, 0.08, 1));
        if (e.hard > 2) sfx.buzz(e.hard > 5 ? 50 : 18);
        feelEvent(f, e, calm);
      } else if (e.kind === 'jolt') {
        s?.jolt(clamp(e.hard / 1.6, 0.1, 1));
        if (e.hard > 0.9) sfx.buzz(10);
        feelEvent(f, e, calm);
      } else if (e.kind === 'land') {
        const hard = clamp(e.hard / 5, 0.1, 1);
        s?.land(kind, hard);
        sfx.buzz(12 + Math.round(26 * hard));
        if (hard > 0.55) dustOff(marks, me.x, me.yf, me.z, 5, 0.3, 0.8);
        feelEvent(f, e, calm);
        if (e.seconds > LEAP && me.fall <= 0) callOut({ kind: 'air', points: 0, seconds: e.seconds });
      } else if (e.kind === 'fall') {
        callOut({ kind: 'fall', why: e.why, line: Math.floor(Math.random() * 64) });
        s?.still(kind);
        s?.spill(kind);
        sfx.buzz(90);
        dustOff(marks, me.x, me.yf, me.z, 7, 0.45, 1.1);
        feelEvent(f, e, calm);
      } else if (e.kind === 'up') {
        callOut({ kind: 'up', line: Math.floor(Math.random() * 64) });
        s?.dust();
        s?.wake(kind, true);
        dustOff(marks, me.x, me.yf + 0.6, me.z, 6, 0.28, 0.7);
        feelEvent(f, e, calm);
      } else if (e.kind === 'boost') s?.boost();
      // ---- out on the highway (core/highway)
      else if (e.kind === 'near') {
        s?.pass(e.side, (e.tier + 1) / 3, e.oncoming);
        if (e.tier > 0 || e.oncoming) callOut({ ...e, points: 0 });
        if (!calm) f.tip -= e.side * 0.014;
        if (e.tier === 2) sfx.buzz(12);
        if (e.mult > lastMult.current) sfx.streak(e.mult);
        lastMult.current = e.mult;
      } else if (e.kind === 'bump') {
        if (me.fall <= 0) callOut({ kind: 'bump', vehicle: e.vehicle, free: true });
        s?.bump();
        sfx.buzz(60);
        shake(f, 0.4, 1);
        f.nodV -= 5;
        lastMult.current = 1;
      } else if (e.kind === 'toot') s?.toot(e.vehicle, e.side);
      else if (e.kind === 'place') {
        callOut({ kind: 'place', place: e.id });
        s?.goal(1);
      } else if (e.kind === 'finish') {
        callOut({ kind: 'place', place: 'thiruvandarkoil' });
        s?.goal(4);
        sfx.buzz(40);
      }
      else if (e.kind === 'horn') {
        s?.horn(kind);
        horn.current(kind);
      }
    }
    news.length = 0;

    // ---- how it is drawn: on its springs
    stepFeel(f, me, dt, { boosting: bikeLive.boosting, calm, tread: kind === 'cycle' && ride.pedal ? clamp(0.35 + me.gas * 0.65, 0, 1) : 0 });
    Object.assign(bikeLive.body, bodyOf(f, me, spec));
    leaveMarks(marks, me, kind, dt);
    marks.step(dt);

    // ---- the lens: it looks wherever the hand has turned it
    stepLook(view.current, me.speed, dt);
    const tall = size.width < size.height;
    const first = view.current === 'first';
    const lens = { tall, calm, look: rideLook, crank: ride.crank };
    mountLens(view.current, shot.current, f, me, kind, mountGround(), dt, lens);
    shot.current.showsPlayer = !first;
    cameraShot.current = shot.current;
    // over the bars: they come up into the picture as the lens arrives, and leave it when the eyes turn well away from them
    const arrived = clamp((o.t - ARRIVE.from) / ARRIVE.seconds, 0, 1);
    const inside = first && arrived > 0;
    bikeLive.inside = first && arrived >= 0.35;
    cockpit.visible = inside;
    if (inside) {
      const away = Math.max(0, Math.abs(Math.atan2(Math.sin(rideLook.yaw), Math.cos(rideLook.yaw))) - 0.12);
      const s2 = barsOf(f, me, spec, calm, ride.crank);
      sway.current.bob = s2.bob - 0.42 * (1 - arrived) * (1 - arrived) - Math.min(0.7, away * 0.55) + clamp(rideLook.pitch, -1, 1) * -0.42;
      sway.current.roll = s2.roll;
      const pace = Math.min(1, Math.abs(me.speed) / spec.cruise);
      setCockpit(cockpit, {
        vehicle: kind, steer: me.steer * (1.5 - 0.9 * pace), speed: dialOf(kind, me.speed), boost: bikeLive.boost, way: f.way, swing: f.swing, nod: f.nod, crank: ride.crank,
        ...(kind === 'cycle' ? { paint: BIKE_PAINT[bikeLive.bike % BIKE_PAINT.length] } : {}), skin: colours.skin, sleeve: colours.sleeve,
      });
    }

    s?.run(kind, { speed: me.speed, gas: me.fall > 0 ? 0 : me.gas, skid: me.skid, grass: me.grass, boosting: bikeLive.boosting, air: me.air > 0.05, on: o.woken });

    // ---- the HUD, eight times a second
    o.hudAt += dt;
    const hud = mountHud.get();
    if (hud && o.hudAt > 0.12) {
      o.hudAt = 0;
      const next = { kind, view: view.current, speed: kmh(me.speed, kind), boost: Math.round(bikeLive.boost * 50) / 50, boosting: bikeLive.boosting };
      if (next.speed !== hud.speed || next.boost !== hud.boost || next.boosting !== hud.boosting || next.view !== hud.view || next.kind !== hud.kind) mountHud.set(next);
    }
  }, -1);

  return (
    <>
      <primitive object={marks.mesh} />
      <primitive object={cockpit} />
    </>
  );
};
export default MountScene;
