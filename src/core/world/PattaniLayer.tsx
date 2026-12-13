import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { lostElephantState } from '../activities/lostElephant';
import type { ActivitySession } from '../activities/types';
import { livePlayer } from '../controller/livePlayer';
import { DetailZone, type ZoneSpec } from '../perf/detailZones';
import { PATTANI, PATTANI_CAR, fromCar } from './pattani';
import { onPattaniCue, type PattaniCue } from './pattaniCues';
import { JOINT, PART, PARKING_SPHERE, armMatrices, carMatrix, createPattaniMesh, dashPoint, gestures, pointAt, rigUniforms, type ArmPose, type Gesture } from './pattaniRig';

/**
 * West Parking: his act, the car's lamps and Kutty's hiding spots. Drawn within reach of the lot's edge (Full, Fast): about 70 and 56 from
 * him, as before; posed every frame only when near and on screen (perf/detailZones.ts)
 */
export const PARKING_ZONE: ZoneSpec = { x: PARKING_SPHERE.center.x, y: PARKING_SPHERE.center.y, z: PARKING_SPHERE.center.z, radius: PARKING_SPHERE.radius, reach: [48, 34] };
const TAP_DISTANCE = 16;
/** Seconds each act plays for, before he goes back to standing guard */
const ACTS = { startle: 1.3, shush: 2.4, panic: 3.4, remind: 2.0, found: 1.8, thanks: 4.4, busy: 1.6 } as const;
type Act = keyof typeof ACTS | 'idle';
/** A second honk within this many seconds earns a shush */
const SHUSH_WINDOW = 6;

interface Face {
  browL: [number, number];
  browR: [number, number];
  lids: number;
}
const FACES = {
  calm: { browL: [0, 0], browR: [0, 0], lids: 0.14 },
  squint: { browL: [-0.007, -0.28], browR: [-0.007, 0.28], lids: 0.55 },
  shocked: { browL: [0.022, 0], browR: [0.022, 0], lids: 0 },
  worried: { browL: [0.012, 0.3], browR: [0.012, -0.3], lids: 0.1 },
  skeptical: { browL: [0.022, 0.12], browR: [-0.004, 0.1], lids: 0.3 },
  bliss: { browL: [0.01, 0.15], browR: [0.01, -0.15], lids: 0.92 },
  stern: { browL: [-0.006, -0.32], browR: [-0.006, 0.32], lids: 0.4 },
} as const satisfies Record<string, Face>;

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t: number) => t * t * (3 - 2 * t);

const _root = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();

interface PattaniLayerProps {
  session: ActivitySession | null;
  /** Tapped him: the same as walking up and pressing E */
  onTalk: () => void;
  /** Tapped the car */
  onHorn: () => void;
}

/**
 * Prof. Bora in West Parking: stands guard by his car, watches you, squints at anyone near it, jumps at his own horn, shushes the second
 * honk, and acts out the Kutty Is Missing errand. Silent: everything is in the brows, the lids and the arms. One draw call (pattaniRig.ts)
 */
export const PattaniLayer: React.FC<PattaniLayerProps> = ({ session, onTalk, onHorn }) => {
  const mesh = useMemo(createPattaniMesh, []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [thinking, setThinking] = useState(false);
  const live = useRef({
    act: 'idle' as Act,
    t: 0,
    clock: 0,
    lastHorn: -99,
    flash: 0,
    fidget: { at: 4, kind: 0, t: -1 },
    turn: 0,
    head: { yaw: 0, pitch: 0, tilt: 0 },
    face: { browL: [0, 0], browR: [0, 0], lids: 0.14 } as { browL: [number, number]; browR: [number, number]; lids: number },
    hop: 0,
    lean: 0,
    arms: [{ ...gestures().rest[0]! }, { ...gestures().rest[1]! }] as [ArmPose, ArmPose],
    /** Kutty: where it was last seen in the player's hands, for the flight home */
    carried: new THREE.Vector3(),
    wasCarried: false,
    thinking: false,
  });
  const session$ = useRef(session);
  session$.current = session;

  // Pointing at the dashboard: worked out once, from where he stands
  const point = useMemo(() => {
    const dash = dashPoint(new THREE.Vector3());
    const local = dash.sub(_v.set(PATTANI.x, 0, PATTANI.z)).applyAxisAngle(_up, -PATTANI_CAR.rotY);
    return pointAt(1, local);
  }, []);

  useEffect(
    () =>
      onPattaniCue((cue: PattaniCue) => {
        const s = live.current;
        const play = (act: Act) => {
          s.act = act;
          s.t = 0;
        };
        if (cue === 'horn') {
          s.flash = 0.75;
          const again = s.clock - s.lastHorn < SHUSH_WINDOW;
          s.lastHorn = s.clock;
          play(again && s.act !== 'shush' ? 'shush' : 'startle');
        } else play(cue);
      }),
    []
  );

  useEffect(
    () => () => {
      (mesh.material as THREE.Material).dispose(); // the geometry is shared and kept
    },
    [mesh]
  );

  const zone = useMemo(() => new DetailZone(PARKING_ZONE), []);
  useFrame((_, delta) => {
    let dt = Math.min(delta, 0.05);
    const s = live.current;
    s.clock += dt;
    s.t += dt;
    s.flash = Math.max(0, s.flash - dt);
    rigUniforms.uFlash.value = s.flash > 0 ? (Math.sin(s.flash * 26) > -0.2 ? 1 : 0.15) : 0;
    const quest = lostElephantState(session$.current);
    mesh.visible = zone.update().drawn || quest?.step === 1;
    if (s.act !== 'idle' && s.t > ACTS[s.act]) {
      s.act = 'idle';
      s.t = 0;
    }
    // Posing is the dear part. While Kutty is out it rides on your head, so the errand is posed every frame
    if (!quest) {
      dt = zone.tick(dt);
      if (!dt) return;
    }

    // ---- Where he looks, how he stands, which gesture, which face
    const P = livePlayer;
    const toPlayer = Math.hypot(P.x - PATTANI.x, P.z - PATTANI.z);
    const nearCar = Math.hypot(P.x - PATTANI_CAR.x, P.z - PATTANI_CAR.z) < 3.4;
    let look: [number, number] | null = toPlayer < 11 ? [P.x, P.z] : null;
    let gesture: [Gesture | 'point' | null, Gesture | 'point' | null] = ['rest', 'rest'];
    let face: Face = FACES.calm;
    let hop = 0;
    let lean = 0;
    let shake = 0;
    let tilt = 0;
    let pitch = 0;
    const t = s.t;
    const [hornX, hornZ] = fromCar(0, 2.6);
    const [dashX, dashZ] = fromCar(0.3, 0.4);
    switch (s.act) {
      case 'startle':
        hop = t < 0.42 ? Math.sin((t / 0.42) * Math.PI) * 0.2 : 0;
        gesture = t < 0.95 ? ['startle', 'startle'] : ['rest', 'rest'];
        face = FACES.shocked;
        look = [hornX, hornZ];
        pitch = -0.1;
        break;
      case 'shush':
        gesture = [null, 'shush'];
        face = FACES.stern;
        lean = 0.07;
        break;
      case 'panic':
        if (t < 1.5) {
          gesture = ['panic', 'panic'];
          shake = Math.sin(t * 15) * 0.28;
          face = FACES.shocked;
          hop = Math.abs(Math.sin(t * 9)) * 0.04;
        } else {
          gesture = ['point', 'rest'];
          face = FACES.worried;
          look = t < 2.6 ? [dashX, dashZ] : look;
        }
        break;
      case 'remind':
        gesture = ['point', 'wring'];
        face = FACES.worried;
        look = t < 1.1 ? [dashX, dashZ] : look;
        break;
      case 'found':
        gesture = ['gimme', 'gimme'];
        face = FACES.shocked;
        hop = Math.abs(Math.sin(t * 7)) * 0.07;
        break;
      case 'thanks':
        if (t < 0.9) gesture = ['gimme', 'gimme'];
        else if (t < 2.7) {
          gesture = ['hug', 'hug'];
          face = FACES.bliss;
          hop = Math.abs(Math.sin(t * 7)) * 0.05;
          tilt = Math.sin(t * 3) * 0.18;
        } else {
          gesture = ['rest', 'thumbs'];
          face = FACES.calm;
        }
        break;
      case 'busy':
        gesture = ['cross', 'cross'];
        face = FACES.skeptical;
        break;
      default:
        if (quest) {
          // Wringing his hands; while Kutty is still hidden he cannot help glancing at the spot now and then
          gesture = quest.step === 1 && toPlayer < 6 ? ['gimme', 'gimme'] : ['wring', 'wring'];
          face = FACES.worried;
          if (quest.step === 0 && s.clock % 6 > 4.9) look = [quest.spot.x, quest.spot.z];
        } else if (nearCar && toPlayer < 6) {
          face = FACES.squint;
          lean = 0.04;
          gesture = ['cross', 'cross'];
        } else {
          // Standing guard: now and then he checks his watch, fixes his tie or raises a brow at nobody
          const f = s.fidget;
          if (f.t < 0 && s.clock > f.at) {
            f.t = 0;
            f.kind = (f.kind + 1 + Math.floor(Math.random() * 2)) % 3;
          }
          if (f.t >= 0) {
            f.t += dt;
            if (f.kind === 0) {
              gesture = ['watch', 'rest'];
              pitch = 0.4;
              look = null;
            } else if (f.kind === 1) {
              gesture = ['rest', 'tie'];
              pitch = -0.15;
            } else face = FACES.skeptical;
            if (f.t > 1.6) {
              f.t = -1;
              f.at = s.clock + 4 + Math.random() * 4;
            }
          }
        }
    }

    // ---- Ease everything towards it
    const heading = PATTANI_CAR.rotY;
    let want = 0;
    let headYaw = shake;
    if (look) {
      const rel = wrap(Math.atan2(look[0] - PATTANI.x, look[1] - PATTANI.z) - heading);
      want = THREE.MathUtils.clamp(rel * 0.45, -0.9, 0.9);
      headYaw += THREE.MathUtils.clamp(rel - want, -1.1, 1.1);
    }
    const k = still ? 30 : 9;
    s.turn = damp(s.turn, want, 3, dt);
    s.head.yaw = damp(s.head.yaw, headYaw, shake ? 30 : 7, dt);
    s.head.pitch = damp(s.head.pitch, pitch, 6, dt);
    s.head.tilt = damp(s.head.tilt, tilt, 6, dt);
    s.hop = still ? 0 : hop;
    s.lean = damp(s.lean, lean, 6, dt);
    for (const i of [0, 1] as const) {
      s.face.browL[i] = damp(s.face.browL[i], face.browL[i], 14, dt);
      s.face.browR[i] = damp(s.face.browR[i], face.browR[i], 14, dt);
    }
    // A blink every few seconds, unless the eyes are shut already
    const blink = s.clock % 3.7 < 0.12 ? 1 : 0;
    s.face.lids = damp(s.face.lids, Math.max(face.lids, blink), blink ? 40 : 14, dt);
    const G = gestures();
    for (const i of [0, 1] as const) {
      const g = gesture[i];
      const target = g === 'point' ? point : g ? G[g][i] : null;
      if (!target) continue;
      const a = s.arms[i];
      a.swing = damp(a.swing, target.swing, k, dt);
      a.fwd = damp(a.fwd, target.fwd, k, dt);
      a.out = damp(a.out, target.out, k, dt);
      a.bend = damp(a.bend, target.bend, k, dt);
    }

    // ---- Matrices
    const M = rigUniforms.uParts.value;
    _root.compose(_v.set(PATTANI.x, s.hop, PATTANI.z), _q.setFromAxisAngle(_up, heading + s.turn), _s.set(1, 1, 1)).multiply(_m.makeRotationX(s.lean));
    M[PART.BODY].copy(_root);
    const head = M[PART.HEAD].copy(_root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationY(s.head.yaw)).multiply(_m.makeRotationX(s.head.pitch)).multiply(_m.makeRotationZ(s.head.tilt));
    M[PART.BROW_L].copy(head).multiply(_m.makeTranslation(JOINT.browL[0], JOINT.browL[1] + s.face.browL[0], JOINT.browL[2])).multiply(_m.makeRotationZ(s.face.browL[1]));
    M[PART.BROW_R].copy(head).multiply(_m.makeTranslation(JOINT.browR[0], JOINT.browR[1] + s.face.browR[0], JOINT.browR[2])).multiply(_m.makeRotationZ(s.face.browR[1]));
    M[PART.LIDS].copy(head).multiply(_m.makeTranslation(...JOINT.lids)).multiply(_m.makeScale(1, Math.max(0.02, s.face.lids), 1));
    armMatrices(_root, 1, s.arms[0], M[PART.UPPER_L], M[PART.FORE_L]);
    armMatrices(_root, -1, s.arms[1], M[PART.UPPER_R], M[PART.FORE_R]);
    carMatrix(M[PART.LAMPS]);

    // ---- Kutty: on the dashboard, hidden, on your head, or flying home
    let size = 1;
    let spin = PATTANI_CAR.rotY;
    const glint = M[PART.GLINT];
    glint.makeScale(0, 0, 0);
    rigUniforms.uGlint.value = 0;
    mesh.frustumCulled = true;
    if (quest?.step === 0) {
      _v.set(quest.spot.x, 0.02, quest.spot.z);
      size = 1.8;
      spin = s.clock * 0.3;
      // The sparkle: small, slow, but it catches the eye on a phone
      const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(s.clock * 4);
      glint.compose(_from.set(quest.spot.x, 0.85 + (still ? 0 : Math.sin(s.clock * 2) * 0.08), quest.spot.z), _q.setFromAxisAngle(_up, s.clock * 1.6), _s.setScalar(pulse));
      rigUniforms.uGlint.value = pulse;
      s.wasCarried = false;
    } else if (quest?.step === 1) {
      _v.set(P.x, P.y + 1.05 + (still ? 0 : Math.sin(s.clock * 3) * 0.04), P.z);
      size = 1.3;
      spin = s.clock * 1.2;
      s.carried.copy(_v);
      s.wasCarried = true;
      mesh.frustumCulled = false; // it rides out of the parking with you
    } else if (s.act === 'thanks') {
      // From your head into his arms, held, then back onto the dashboard
      const hug = _to.set(0, 1.08, 0.27).applyMatrix4(_root);
      const dash = dashPoint(_from);
      if (t < 0.9) _v.copy(s.wasCarried ? s.carried : dash).lerp(hug, ease(t / 0.9)).setY(_v.y + Math.sin((t / 0.9) * Math.PI) * 0.6);
      else if (t < 2.9) _v.copy(hug);
      else if (t < 3.6) _v.copy(hug).lerp(dash, ease((t - 2.9) / 0.7)).setY(_v.y + Math.sin(((t - 2.9) / 0.7) * Math.PI) * 0.35);
      else _v.copy(dash);
      spin = t < 2.9 ? heading + s.turn + Math.PI : PATTANI_CAR.rotY;
      size = t < 2.9 ? 1.2 : 1;
    } else {
      dashPoint(_v);
      s.wasCarried = false;
    }
    M[PART.PLUSH].compose(_v, _q.setFromAxisAngle(_up, spin), _s.setScalar(size));

    // ---- The thought bubble: while he shows what he lost, and while you look for it nearby
    const thinking = (s.act === 'panic' && t > 0.5) || s.act === 'remind' || (quest?.step === 0 && s.act === 'idle' && toPlayer < 9);
    if (thinking !== s.thinking) {
      s.thinking = thinking;
      setThinking(thinking);
    }
  });

  const tap = (e: ThreeEvent<MouseEvent>, then: () => void) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag that ended here, or from across the campus
    e.stopPropagation();
    then();
  };

  return (
    <>
      <primitive object={mesh} />
      {/* Tap targets: never drawn, only hit */}
      <mesh position={[PATTANI.x, 0.85, PATTANI.z]} visible={false} onClick={(e) => tap(e, onTalk)}>
        <cylinderGeometry args={[0.38, 0.38, 1.7, 8]} />
      </mesh>
      <mesh position={[PATTANI_CAR.x, 0.7, PATTANI_CAR.z]} rotation={[0, PATTANI_CAR.rotY, 0]} visible={false} onClick={(e) => tap(e, onHorn)}>
        <boxGeometry args={[PATTANI_CAR.halfWidth * 2, 1.4, PATTANI_CAR.halfLength * 2 + 0.1]} />
      </mesh>
      {thinking && (
        <group position={[PATTANI.x + 0.25, 2.2, PATTANI.z]}>
          <Html center zIndexRange={[8, 0]}>
            <div className="thought-bubble" aria-hidden="true">
              <KuttySketch />
            </div>
          </Html>
        </group>
      )}
    </>
  );
};

/** Kutty as he pictures it: a small blue elephant with a red scarf, and a question mark */
const KuttySketch: React.FC = () => (
  <svg width="48" height="38" viewBox="0 0 48 38">
    <ellipse cx="20" cy="23" rx="12" ry="9" fill="#93abc6" />
    <circle cx="31" cy="15" r="8" fill="#93abc6" />
    <ellipse cx="26" cy="16" rx="5" ry="7" fill="#7f97b4" />
    <ellipse cx="26.5" cy="16.5" rx="2.6" ry="4.2" fill="#d99fb0" />
    <path d="M37 17 q4 4 2 10" stroke="#93abc6" strokeWidth="4" fill="none" strokeLinecap="round" />
    <rect x="22" y="18" width="12" height="3.5" rx="1.5" fill="#c62f3c" />
    <circle cx="33" cy="13" r="1.3" fill="#141414" />
    <rect x="12" y="29" width="4" height="5" rx="1.5" fill="#93abc6" />
    <rect x="22" y="29" width="4" height="5" rx="1.5" fill="#93abc6" />
    <text x="42" y="11" fontSize="12" fontWeight="800" fill="#c62f3c" fontFamily="system-ui, sans-serif">?</text>
  </svg>
);

/** For `npm run verify`: everything he and Kutty reach while not carried */
export const PATTANI_BOUNDS = PARKING_SPHERE;
