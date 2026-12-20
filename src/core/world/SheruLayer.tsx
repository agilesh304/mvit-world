import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { livePlayer } from '../controller/livePlayer';
import { duckMusic } from '../audio/musicDuck';
import { MUSIC_DUCKS } from '../audio/musicManifest';
import { DetailZone, tagZone } from '../perf/detailZones';
import { useCopy } from '../copy/VibeContext';
import { selfieRig } from '../selfie/selfie';
import { JOINT, armMatrices, type ArmPose } from './pattaniRig';
import { requestedSeason } from '../../seasons/calendar';
import { BODYGUARD_SCALE, SHERU_HANDS, SHERU_HIP, SHERU_JAW, SHERU_POSES, SHERU_SCALE, SHERU_SEATED, SPART, createSheruMesh, sheruGestures, sheruZone, type SheruGesture } from './sheruRig';
import { RAIN, SHERU_LINE_SECONDS, rainProgress, sheruClock, sheruState } from './sheru';
import { createRainMesh, pieceSeed } from './rainMesh';
import { LOUNGE_FLOOR, LOUNGE_MIDDLE, SHERU_AT, SHERU_SELFIE_RANGE, VIP_GUARDS, VIP_SHERU, loungeYaw, vipGroundAt } from './vipCorner';

/** Sheru lounges on the VIP sofa: his hips this high, his body leaned back from them, his legs out towards the carpet (sheruRig.ts) */
const [SX, SZ] = SHERU_AT;
const HIP_Y = LOUNGE_FLOOR + SHERU_SEATED.hipLift;
/** Him, the sofa, both bodyguards and the rain under the dome */
const BOUNDS = new THREE.Sphere(new THREE.Vector3(LOUNGE_MIDDLE[0], 1.4, LOUNGE_MIDDLE[1]), 4.4);
/** The rain stays under the dome's ceiling (3.16 inside the cornice) */
const CEILING = 3.05;
/** The lamp's warmth on the three of them after dark (rig shader: the night warmth times 1 + this) */
const LAMP_WARMTH = 0.45;
/** Where his lines show: within this of him, and not while the selfie camera is out (it is HTML: never in the photo) */
const SAY_REACH = 9;
/** He notices you this close (a wave as you come up), and the bodyguards watch you */
const NOTICE = 7;

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const _root = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3(1, 0, 0);
const _legs = new THREE.Matrix4();
const _lean = new THREE.Quaternion();

/**
 * Sheru's body frame, seated: the hip joint on the cushion, turned `turn` from the sofa's facing, leaned back `SHERU_SEATED.lean` about
 * the hips, his feet-origin frame (as the rig is built) below them
 */
function torsoRoot(out: THREE.Matrix4, turn: number, breath: number): THREE.Matrix4 {
  _q.setFromAxisAngle(_up, loungeYaw(VIP_SHERU.face) + turn).multiply(_lean.setFromAxisAngle(_x, -SHERU_SEATED.lean));
  out.compose(_v.set(SX, HIP_Y + breath, SZ), _q, _s.setScalar(SHERU_SCALE));
  return out.multiply(_m.makeTranslation(0, -SHERU_HIP[1], 0));
}

interface Live {
  turn: number;
  head: { yaw: number; pitch: number };
  arms: [ArmPose, ArmPose];
  jaw: number;
  brow: number;
  glint: number;
  guards: Array<{ yaw: number; pitch: number }>;
  shots: number;
  pose: number;
  /** waved at you on this approach */
  greeted: boolean;
  waveUntil: number;
  shadesAt: number;
  rains: number;
  rainFrom: THREE.Vector3;
  lineAt: number;
  line: number;
  /** a selfie line to say when the camera comes down (-1 none), and the one being said */
  selfieNext: number;
  selfieSaid: number;
}

interface SheruLayerProps {
  /** Full or Smooth (Smooth: the lighter build) */
  high: boolean;
}

/**
 * Sheru Bhai and his two bodyguards in the gazebo's VIP lounge (vipCorner.ts), one draw call (sheruRig.ts), and Make It Rain, one more while
 * it plays (rainMesh.ts). Within reach and on screen he lounges on the sofa, his right arm round the open seat beside him, waves as you
 * come up, adjusts his aviators now and then, says his lines by turns, and turns to a selfie lens near him and strikes a pose at each
 * shutter (`selfieRig.shots`); the bodyguards' heads follow you. App starts the rain (`askRain`, sheru.ts): for show only
 */
export const SheruLayer: React.FC<SheruLayerProps> = ({ high }) => {
  const copy = useCopy().sheru;
  const rig = useMemo(() => {
    const r = createSheruMesh(high, BOUNDS, requestedSeason() === 'christmas'); // his Santa hat at Christmas, in the same mesh
    r.uniforms.uWarm.value = LAMP_WARMTH;
    tagZone(r.mesh, sheruZone(...LOUNGE_MIDDLE));
    return r;
  }, [high]);
  const rain = useMemo(() => tagZone(createRainMesh(), sheruZone(...LOUNGE_MIDDLE)), []);
  const zone = useMemo(() => new DetailZone(sheruZone(...LOUNGE_MIDDLE)), []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const live = useRef<Live>({
    turn: 0,
    head: { yaw: 0, pitch: 0 },
    arms: [{ ...sheruGestures().lounge[0] }, { ...sheruGestures().lounge[1] }],
    jaw: 0,
    brow: 0,
    glint: 0.12,
    guards: VIP_GUARDS.map(() => ({ yaw: 0, pitch: 0 })),
    shots: selfieRig.shots,
    pose: 0,
    greeted: false,
    waveUntil: 0,
    shadesAt: 6,
    rains: sheruState.rains,
    rainFrom: new THREE.Vector3(SX, HIP_Y + 1.2, SZ),
    lineAt: 0,
    line: 0,
    selfieNext: -1,
    selfieSaid: -1,
  });
  const [say, setSay] = useState<{ text: string; key: number } | null>(null);
  const shown = useRef<string>('');

  useEffect(
    () => () => {
      rig.mesh.geometry.dispose();
      (rig.mesh.material as THREE.Material).dispose();
      rain.geometry.dispose();
      (rain.material as THREE.Material).dispose();
      rain.dispose();
    },
    [rig, rain]
  );

  useFrame(({ camera, clock }, delta) => {
    const frameDt = Math.min(delta, 0.05);
    const now = sheruClock();
    const time = clock.elapsedTime;
    const s = live.current;
    const P = livePlayer;
    const away = Math.hypot(P.x - SX, P.z - SZ);
    const selfie = selfieRig.shown > 0.5 && away < SHERU_SELFIE_RANGE;

    // ---- His lines, by turns, while you are near (HTML: hidden while the selfie camera is out)
    const sayNow = away < SAY_REACH && selfieRig.shown === 0;
    const rainT = rainProgress(now);
    if (sheruState.rains !== s.rains) {
      s.rains = sheruState.rains;
      s.glint = 1.6;
      s.lineAt = time; // the rain's own line now
      // the pieces leave where his right paw goes up to
      torsoRoot(_root, s.turn, 0);
      s.rainFrom.set(...SHERU_HANDS.rain[1]).applyMatrix4(_root);
    }
    if (selfieRig.shots !== s.shots) {
      s.shots = selfieRig.shots;
      if (selfie) {
        s.pose = (s.pose + 1) % SHERU_POSES.length;
        s.glint = 1.6;
        s.jaw = 0.5;
        s.selfieNext = (Math.max(s.selfieSaid, s.selfieNext) + 1) % copy.selfie.length;
      }
    }
    let text = '';
    if (sayNow) {
      if (rainT >= 0) text = copy.rain[s.rains % copy.rain.length];
      else {
        if (time - s.lineAt > SHERU_LINE_SECONDS) {
          s.lineAt = time;
          if (s.selfieNext >= 0) [s.selfieSaid, s.selfieNext] = [s.selfieNext, -1];
          else {
            s.selfieSaid = -1;
            s.line = (s.line + 1) % copy.lines.length;
          }
        }
        text = s.selfieSaid >= 0 ? copy.selfie[s.selfieSaid] : copy.lines[s.line];
      }
    } else s.lineAt = time - SHERU_LINE_SECONDS; // a fresh line as soon as you come back
    if (text !== shown.current) {
      shown.current = text;
      setSay(text ? { text, key: time } : null);
      if (text) duckMusic(MUSIC_DUCKS.sheru.depth, MUSIC_DUCKS.sheru.seconds); // the music steps back for his line
    }

    // ---- Drawn?
    const drawn = zone.update().drawn;
    rig.mesh.visible = drawn;
    const dt = drawn ? zone.tick(frameDt) : 0;

    // ---- The rain: every piece from his paw, up under the dome, out over the carpet, then fluttering down to lie on the floor and fade
    rain.visible = drawn && rainT >= 0;
    if (rain.visible) {
      // with reduced motion the passes are simply there on the floor, and fade
      const t = still ? 10 : rainT * RAIN.seconds;
      const yaw0 = loungeYaw(0);
      for (let i = 0; i < RAIN.count; i++) {
        const r = (k: number) => pieceSeed(i, k);
        const a = yaw0 + (r(1) - 0.5) * 2.6; // fanned round the way he faces
        const out = 0.45 + 1.15 * r(2);
        // thrown up towards the ceiling, then fluttering down at about paper's pace: all on the floor before the fade
        const up = 0.5 + 0.9 * r(3);
        const tau = 0.34;
        const fall = 1.1 + 0.5 * r(4);
        const k = 1 - Math.exp(-t / tau);
        const sway = 0.22 * Math.sin(t * (2.2 + 1.6 * r(5)) + r(6) * 6.28) * Math.min(1, t);
        const x = s.rainFrom.x + Math.sin(a) * out * k * 1.2 + Math.cos(a) * sway;
        const z = s.rainFrom.z + Math.cos(a) * out * k * 1.2 - Math.sin(a) * sway;
        const floor = vipGroundAt(x, z) + 0.012 + 0.002 * (i % 5);
        let y = Math.min(CEILING, s.rainFrom.y + (up + fall) * tau * k - fall * t);
        const landed = y <= floor;
        if (landed) y = floor;
        if (landed) _q.setFromEuler(_e.set(-Math.PI / 2, 0, r(7) * 6.28));
        else _q.setFromEuler(_e.set(t * (3 + 5 * r(8)) + r(9) * 6.28, t * (2 + 3 * r(10)), t * (4 + 4 * r(11))));
        // pops in, fades away on the ground at the end
        const grow = Math.min(1, t / 0.12) * (1 - THREE.MathUtils.smoothstep(rainT, 0.82, 1));
        rain.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s.setScalar(Math.max(0.001, grow))));
      }
      rain.instanceMatrix.needsUpdate = true;
    }
    if (!dt) return;

    // ---- What he does: the selfie's pose, the rain's fling, a wave as you come up, the aviators now and then, else the boss's stance
    if (away < NOTICE && !s.greeted) {
      s.greeted = true;
      s.waveUntil = time + 1.8;
    } else if (away > NOTICE + 5) s.greeted = false;
    if (time > s.shadesAt + 1.6) s.shadesAt = time + 7 + Math.random() * 6;
    const raining = rainT >= 0 && rainT * RAIN.seconds < 1.3;
    const gesture: SheruGesture = selfie ? SHERU_POSES[s.pose] : raining ? 'rain' : time < s.waveUntil ? 'wave' : time > s.shadesAt ? 'shades' : 'lounge';
    const G = sheruGestures()[gesture];
    const k = still ? 30 : 9;
    for (const side of [0, 1] as const) {
      const arm = s.arms[side];
      const target = G[side];
      const wag = side === 1 && gesture === 'wave' && !still ? 0.35 * Math.sin(time * 9) : 0;
      arm.swing = damp(arm.swing, target.swing + wag, k, dt);
      arm.fwd = damp(arm.fwd, target.fwd, k, dt);
      arm.out = damp(arm.out, target.out, k, dt);
      arm.bend = damp(arm.bend, target.bend, k, dt);
    }
    // looks at the lens for a selfie, at you when you are near, else round the gazebo; seated, the body turns a little and the head the rest
    const base = loungeYaw(VIP_SHERU.face);
    const look = selfie ? camera.position : away < SAY_REACH ? _v.set(P.x, P.y + 0.6, P.z) : null;
    const rel = look ? wrap(Math.atan2(look.x - SX, look.z - SZ) - base) : 0.4 * Math.sin(time * 0.35);
    const want = THREE.MathUtils.clamp(rel * (selfie ? 0.4 : 0.25), -0.35, 0.35);
    s.turn = damp(s.turn, want, 3.5, dt);
    s.head.yaw = damp(s.head.yaw, THREE.MathUtils.clamp(rel - want, -1.0, 1.0), 6, dt);
    const headY = HIP_Y + (JOINT.neck[1] - SHERU_HIP[1]) * SHERU_SCALE + 0.15;
    const pitchTo = look ? -Math.atan2(look.y - headY, Math.max(0.5, Math.hypot(look.x - SX, look.z - SZ))) : 0;
    s.head.pitch = damp(s.head.pitch, THREE.MathUtils.clamp(pitchTo * 0.8 - (selfie ? 0.08 : 0), -0.45, 0.35), 5, dt);
    // the jaw: a laugh in the rain, a grin at the shutter, words while a line is new
    const talking = sayNow && time - s.lineAt < 1.4 && !still ? 0.12 * Math.max(0, Math.sin(time * 14)) : 0;
    s.jaw = damp(s.jaw, raining ? 0.45 : talking, s.jaw > 0.3 ? 4 : 18, dt);
    s.brow = damp(s.brow, selfie || raining ? 1 : 0, 8, dt);
    s.glint = damp(s.glint, selfie ? 0.5 + 0.3 * Math.sin(time * 5) : 0.12, 2.5, dt);
    rig.uniforms.uGlint.value = still ? 0.12 : s.glint;

    // ---- Matrices: Sheru, his body leaned back from the hips, his legs out from them
    const M = rig.uniforms.uParts.value;
    const breath = still ? 0 : Math.sin(time * 1.7) * 0.004;
    torsoRoot(_root, s.turn, breath);
    M[SPART.BODY].copy(_root);
    const head = M[SPART.HEAD].copy(_root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationY(s.head.yaw)).multiply(_m.makeRotationX(s.head.pitch));
    const lift = 0.012 * s.brow;
    M[SPART.BROW_L].copy(head).multiply(_m.makeTranslation(JOINT.browL[0] + 0.004, JOINT.browL[1] + 0.012 + lift, JOINT.browL[2] + 0.02)).multiply(_m.makeRotationZ(0.1 * s.brow));
    M[SPART.BROW_R].copy(head).multiply(_m.makeTranslation(JOINT.browR[0] - 0.004, JOINT.browR[1] + 0.012 + lift, JOINT.browR[2] + 0.02)).multiply(_m.makeRotationZ(-0.1 * s.brow));
    M[SPART.JAW].copy(head).multiply(_m.makeTranslation(...SHERU_JAW)).multiply(_m.makeRotationX(s.jaw));
    armMatrices(_root, 1, s.arms[0], M[SPART.UPPER_L], M[SPART.FORE_L]);
    armMatrices(_root, -1, s.arms[1], M[SPART.UPPER_R], M[SPART.FORE_R]);
    _legs.compose(_v.set(SX, HIP_Y, SZ), _q.setFromAxisAngle(_up, base), _s.setScalar(SHERU_SCALE));
    const [legL, legR] = SHERU_SEATED.legs;
    M[SPART.LEG_L].copy(_legs).multiply(_m.makeTranslation(SHERU_HIP[0], 0, 0)).multiply(_m.makeRotationZ(SHERU_SEATED.spread)).multiply(_m.makeRotationX(-legL));
    M[SPART.LEG_R].copy(_legs).multiply(_m.makeTranslation(-SHERU_HIP[0], 0, 0)).multiply(_m.makeRotationZ(-SHERU_SEATED.spread)).multiply(_m.makeRotationX(-legR));

    // ---- The bodyguards: still as posts, their heads on you (or the lens), else scanning the garden
    VIP_GUARDS.forEach((g, i) => {
      const [gx, gz] = [g.x, g.z];
      const gBase = g.yaw;
      const gs = s.guards[i];
      const target = selfie ? camera.position : away < NOTICE ? _v.set(P.x, P.y + 0.6, P.z) : null;
      const yaw = target ? THREE.MathUtils.clamp(wrap(Math.atan2(target.x - gx, target.z - gz) - gBase), -1.1, 1.1) : 0.6 * Math.sin(time * 0.28 + i * 2.1);
      gs.yaw = damp(gs.yaw, yaw, 3, dt);
      gs.pitch = damp(gs.pitch, target ? 0.08 : 0, 3, dt);
      const root = _root.compose(_v.set(gx, g.y, gz), _q.setFromAxisAngle(_up, gBase), _s.setScalar(BODYGUARD_SCALE));
      const [body, headPart] = i === 0 ? [SPART.GUARD_A, SPART.GUARD_A_HEAD] : [SPART.GUARD_B, SPART.GUARD_B_HEAD];
      M[body].copy(root);
      M[headPart].copy(root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationY(gs.yaw)).multiply(_m.makeRotationX(gs.pitch));
    });
  });

  /**
   * Just over his mane (its top and the ears are 0.42 above the neck joint): the card hangs up from here by its bottom edge (`.sheru-say`
   * translates itself up by its own height), so it never covers his face or aviators, near or far
   */
  const sayY = HIP_Y + (JOINT.neck[1] - SHERU_HIP[1] + 0.5) * SHERU_SCALE;
  return (
    <>
      <primitive object={rig.mesh} />
      <primitive object={rain} />
      {say && (
        <group position={[SX, sayY, SZ]}>
          <Html zIndexRange={[8, 0]} pointerEvents="none">
            <span key={say.key} className="sheru-say">
              <b>{copy.name}</b>
              {say.text}
            </span>
          </Html>
        </group>
      )}
    </>
  );
};
