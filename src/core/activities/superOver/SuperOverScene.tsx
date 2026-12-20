import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { ActivitySceneProps } from '../types';
import { cameraShot } from '../../controller/cameraShot';
import { sfx } from '../../audio/sfx';
import { DELIVERY, newOver, stepOver, swing, won, type Outcome, type SuperOver } from './rules';
import { OVER_IDLE, ballScreen, overActs, overHud } from './state';
import { CREASE_Z, RELEASE, STUMPS_NEAR_Z, overShot } from './layout';

/** What the session keeps across a Canvas remount */
interface OverMemory {
  options?: { day?: string };
  over?: SuperOver;
  wonAny?: boolean;
  tries?: number;
}

/** Where each kind pitches, as a share of the way to the crease */
const BOUNCE = { pace: 0.62, medium: 0.68, spin: 0.58, yorker: 0.97 } as const;
const BALL_R = 0.036;
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();

/** The ball's place `t` seconds after its release, on its way down (u past 1: through to the stumps) */
function ballAt(o: SuperOver, t: number, out: THREE.Vector3): THREE.Vector3 {
  const ball = o.balls[o.ball];
  const d = DELIVERY[ball.kind];
  const u = t / d.travel;
  const ub = BOUNCE[ball.kind];
  const z = RELEASE[2] + (CREASE_Z - RELEASE[2]) * u;
  let y: number;
  if (u < ub) y = RELEASE[1] * Math.pow(1 - u / ub, 1.25) + BALL_R;
  else {
    const k = (u - ub) / Math.max(0.03, 1 - ub);
    y = BALL_R + (ball.kind === 'yorker' ? 0.12 : 0.62) * Math.sin(Math.min(1.2, k) * (Math.PI / 2));
  }
  const turn = ball.kind === 'spin' && u > ub ? ball.line * 0.38 * (u - ub) : 0;
  return out.set(RELEASE[0] + ball.line * 0.22 * Math.min(u, 1.2) + turn, y, z);
}

/**
 * Gully Cricket: Super Over, played on the Sports Ground's own strip. No meshes: the stumps are the campus's own (props.ts), the camera
 * stands behind them (`immersive`: the player waits beside the strip), and the ball is drawn by the overlay at the place this projects it
 * to every frame. It runs the over's clock and plays the sounds; the overlay takes the swings
 */
export default function SuperOverScene({ session, paused }: ActivitySceneProps) {
  const mem = session.memory as OverMemory;
  const day = mem.options?.day ?? '2026-01-01';
  const size = useThree((s) => s.size);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  /** the last ball's flight after the bat, for the picture: from where, which way, since when */
  const flight = useRef<{ from: THREE.Vector3; v: THREE.Vector3; t: number } | null>(null);

  const publish = (o: SuperOver) =>
    overHud.set({ phase: o.phase, target: o.target, runs: o.runs, wickets: o.wickets, results: [...o.results], try: mem.tries ?? 1, wonAny: mem.wonAny === true });

  const called = (o: SuperOver, out: Outcome) => {
    if (out.out) sfx.clack(0.8, 1, false);
    else if (out.runs >= 4) {
      sfx.clack(1, 1, false);
      sfx.highFive();
    } else if (out.runs > 0) sfx.clack(0.6, 0.8, false);
    else sfx.whiff();
    publish(o);
  };

  useEffect(() => {
    const begin = () => {
      mem.over = newOver(day);
      mem.tries = (mem.tries ?? 0) + 1;
      flight.current = null;
      publish(mem.over);
    };
    if (!mem.over) begin();
    else publish(mem.over);
    overActs.swing = (shot) => {
      const o = mem.over;
      if (!o || o.phase !== 'bowling' || pausedRef.current) return;
      sfx.unlock();
      const at = o.t;
      const out = swing(o, shot, at);
      if (!out) return;
      // a hit flies off: along the ground or up and away, to the off or leg side by the ball's line
      if (out.runs > 0 || out.label === 'caught') {
        const from = ballAt(o, Math.min(at, DELIVERY[o.balls[o.ball].kind].travel), new THREE.Vector3());
        const side = o.balls[o.ball].line >= 0 ? 1 : -1;
        const v = out.shot === 'loft' ? new THREE.Vector3(side * 6, 13, -22) : new THREE.Vector3(side * 9, 0.6, -20);
        flight.current = { from, v, t: 0 };
      } else flight.current = null;
      called(o, out);
    };
    overActs.again = () => {
      sfx.unlock();
      sfx.tick();
      begin();
    };
    return () => {
      overActs.swing = () => {};
      overActs.again = () => {};
    };
  }, [day, mem]);

  useEffect(
    () => () => {
      cameraShot.cutOut = true;
      cameraShot.current = null;
      ballScreen.on = false;
      overHud.set(OVER_IDLE);
    },
    []
  );

  // the lens behind the stumps (a cut: the player is beside them already)
  useEffect(() => {
    const s = overShot(size.width / Math.max(1, size.height));
    const position = new THREE.Vector3(...s.eye);
    const m = new THREE.Matrix4().lookAt(position, new THREE.Vector3(...s.look), new THREE.Vector3(0, 1, 0));
    cameraShot.current = { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(m), fov: s.fov, showsPlayer: false, cut: true, snap: true };
  }, [size.width, size.height]);

  useFrame(({ camera }, delta) => {
    const o = mem.over;
    if (!o) return;
    const dt = Math.min(0.05, delta);
    if (!pausedRef.current) {
      const before = o.phase;
      const out = stepOver(o, dt);
      if (out) {
        flight.current = null;
        called(o, out);
      } else if (o.phase !== before) {
        if (o.phase === 'done') {
          if (won(o)) mem.wonAny = true;
          sfx.result(won(o));
        }
        if (o.phase === 'bowling') sfx.whiff();
        publish(o);
      }
      if (flight.current) flight.current.t += dt;
    }

    // the ball's place on the screen, for the overlay
    let at: THREE.Vector3 | null = null;
    if (o.phase === 'bowling') at = ballAt(o, o.t, _p);
    else if (o.phase === 'result') {
      const f = flight.current;
      if (f && f.t < 1.1) at = _p.copy(f.from).addScaledVector(f.v, f.t).setY(Math.max(BALL_R, f.from.y + f.v.y * f.t - 4.9 * f.t * f.t));
      else if (!f && o.t < 0.35) {
        // through to the stumps (or past them)
        const ball = o.balls[o.ball];
        const tt = DELIVERY[ball.kind].travel + o.t;
        at = ballAt(o, Math.min(tt, DELIVERY[ball.kind].travel * 1.12), _p);
        if (at.z > STUMPS_NEAR_Z) at = null;
      }
    }
    if (!at) {
      ballScreen.on = false;
      return;
    }
    const cam = camera as THREE.PerspectiveCamera;
    const ndc = _q.copy(at).project(cam);
    if (ndc.z > 1 || Math.abs(ndc.x) > 1.2 || Math.abs(ndc.y) > 1.2) {
      ballScreen.on = false;
      return;
    }
    const depth = at.distanceTo(cam.position);
    const focal = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    ballScreen.on = true;
    ballScreen.x = ((ndc.x + 1) / 2) * size.width;
    ballScreen.y = ((1 - ndc.y) / 2) * size.height;
    ballScreen.r = Math.max(2.5, (BALL_R * focal) / depth);
    const ground = _q.set(at.x, 0, at.z).project(cam);
    ballScreen.shadowY = ((1 - ground.y) / 2) * size.height;
  });

  return null;
}

