import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useEcctrlStore } from 'bvhecctrl';
import { livePlayer } from '../controller/livePlayer';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { DetailZone, detailView, zoneOnScreen } from '../perf/detailZones';
import type { Store } from '../activities/store';
import { HAND_DROP, JOINT, armMatrices, type ArmPose } from './pattaniRig';
import { CUT_BEATS, LAP_GATES, LAP_START, PT_DISPATCH, advanceCut, cutBeat, cutBlack, type CutRun, type PtChase, type PtEvent, type PtFreedom } from './ptSir';
import { PTPART, PT_HIP, PT_SCALE, createPtMesh, ptGestures, ptZone, type PtGesture } from './ptRig';
import { inWalkable } from './layout';
import { ptSight, ptSightState, type PtSightEvent } from './ptSight';

/** What App tells the layer, read every frame */
export interface PtLayerInput {
  freedom: PtFreedom;
  eligible: boolean;
  /** the zero-honour alert (ptSir.ts ptAlert) */
  alert: boolean;
  /** Night Duty, after his hours (ptSir.ts ptNightDuty) */
  night: boolean;
  /** the cut-scene, while it runs */
  cut: CutRun | null;
  /** Skip was asked for */
  skip: boolean;
  /** shots only: hold the cut-scene in the middle of this beat */
  hold: number | null;
  /** shots only: do not move him on, keep the pose he was staged in */
  freeze: boolean;
  /** the lap is running: he times it */
  lapOn: boolean;
  /** a reaction for a few seconds: the lap finished, failed or bailed, or a blast of the whistle. `at` in performance.now() seconds */
  mood: { act: 'cheer' | 'shake' | 'blow' | null; at: number };
}

/** What the cut-scene overlay shows: the beat, and whether the screen is black */
export interface CutView {
  beat: number;
  black: boolean;
}

interface PtSirLayerProps {
  brain: PtChase;
  input: React.MutableRefObject<PtLayerInput>;
  onEvents: (events: PtEvent[]) => void;
  /** he sees the player, lost sight of them, or just missed them (ptSight.ts) */
  onSight: (events: PtSightEvent[]) => void;
  onCut: (what: 'move' | 'end') => void;
  cutView: Store<CutView | null>;
}

interface Face {
  browL: [number, number];
  browR: [number, number];
  lids: number;
}
const FACES = {
  calm: { browL: [0, 0], browR: [0, 0], lids: 0.16 },
  stern: { browL: [-0.006, -0.32], browR: [-0.006, 0.32], lids: 0.36 },
  keen: { browL: [0.016, 0.08], browR: [0.016, -0.08], lids: 0.05 },
  proud: { browL: [0.012, 0.12], browR: [0.012, -0.12], lids: 0.4 },
  tired: { browL: [0.01, 0.18], browR: [0.01, -0.18], lids: 0.5 },
} as const satisfies Record<string, Face>;

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const MOOD_SECONDS = { cheer: 3.2, shake: 2.6, blow: 0.9 } as const;

const _root = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _ray = new THREE.Raycaster();
const _from = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _look = new THREE.Matrix4();
const _eye = new THREE.Vector3();
const _at = new THREE.Vector3();

/** Free distance from `from` towards `to` against the colliders, up to their distance */
function freeTowards(from: THREE.Vector3, to: THREE.Vector3): number {
  const far = from.distanceTo(to);
  const colliders = useEcctrlStore.getState().colliderMeshesArray;
  if (!colliders.length || far < 1e-3) return far;
  _ray.set(from, _dir.subVectors(to, from).normalize());
  _ray.far = far;
  return _ray.intersectObjects(colliders, false)[0]?.distance ?? far;
}

/** A framing from `eye` to `target`, pulled in front of any wall between `target` and `eye` */
function frame(shot: CameraShot, eye: THREE.Vector3, target: THREE.Vector3, fov: number, cut: boolean): void {
  const free = freeTowards(target, eye);
  const want = target.distanceTo(eye);
  if (free < want) eye.sub(target).multiplyScalar(Math.max(0.7, free - 0.3) / want).add(target);
  shot.position.copy(eye);
  shot.quaternion.setFromRotationMatrix(_look.lookAt(eye, target, _up));
  shot.fov = fov;
  shot.cut = cut;
}

/**
 * PT Sir (ptSir.ts): one draw call within reach of the camera, posed every frame near and on screen and less often otherwise
 * (perf/detailZones.ts). Runs the chase every frame, and the cut-scene's three camera beats; App hears what happened
 */
export const PtSirLayer: React.FC<PtSirLayerProps> = ({ brain, input, onEvents, onSight, onCut, cutView }) => {
  const rig = useMemo(createPtMesh, []);
  const zone = useMemo(() => new DetailZone(ptZone(0, 0)), []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const shot = useMemo<CameraShot>(() => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 40, showsPlayer: true }), []);
  const cb = useRef({ onEvents, onSight, onCut });
  cb.current = { onEvents, onSight, onCut };
  const sinceSight = useRef(0);
  const live = useRef({
    turn: 0,
    head: { yaw: 0, pitch: 0 },
    face: { browL: [0, 0], browR: [0, 0], lids: 0.16 } as Face,
    arms: [{ ...ptGestures().hips[0]! }, { ...ptGestures().hips[1]! }] as [ArmPose, ArmPose],
    stride: 0,
    lean: 0,
    markPop: 0,
    shownMark: false,
    blinkAt: 2,
    lastBeat: -1,
  });

  // Line of sight for his last lunge, at waist height; and "out of sight" for appearing and leaving: off screen, or far
  useEffect(() => {
    brain.clear = (ax, az, bx, bz) => {
      const y = livePlayer.y;
      return freeTowards(_from.set(ax, y, az), _w.set(bx, y, bz)) >= Math.hypot(bx - ax, bz - az) - 1e-3;
    };
    brain.unseen = (x, y, z) => {
      const spec = ptZone(x, z);
      spec.y = y + 1.1;
      return !zoneOnScreen(spec, detailView.frustum) || Math.hypot(x - detailView.camera.x, z - detailView.camera.z) > 60;
    };
    // Sent for (PT_DISPATCH): a ring of points round the player, nearest first; open at knee and waist height so his straight way in
    // crosses no wall or hedge, on a floor within a step of the player's, out of sight if any such point is
    brain.dispatch = (x, y, z) => {
      const RINGS = [PT_DISPATCH.near + 2, PT_DISPATCH.near + 6, PT_DISPATCH.far - 2, PT_DISPATCH.near];
      const SPOKES = 16;
      let fallback: { x: number; y: number; z: number } | null = null;
      for (const r of RINGS) {
        for (let k = 0; k < SPOKES; k++) {
          const a = (k / SPOKES) * Math.PI * 2 + r * 0.37;
          const px = x + Math.sin(a) * r;
          const pz = z + Math.cos(a) * r;
          if (!inWalkable(px, pz, 1)) continue;
          if (freeTowards(_from.set(x, y + 0.4, z), _w.set(px, y + 0.4, pz)) < r - 0.05) continue;
          if (freeTowards(_from.set(x, y + 1.0, z), _w.set(px, y + 1.0, pz)) < r - 0.05) continue;
          // the floor under the point: a step up or down at most
          const drop = freeTowards(_from.set(px, y + 1.5, pz), _w.set(px, y - 1.5, pz));
          const floor = drop < 3 ? y + 1.5 - drop : y;
          if (Math.abs(floor - y) > 0.6) continue;
          const at = { x: px, y: floor, z: pz };
          if (!brain.unseen || brain.unseen(px, floor, pz)) return at;
          fallback ??= at;
        }
      }
      return fallback;
    };
    return () => {
      brain.clear = null;
      brain.unseen = null;
      brain.dispatch = null;
    };
  }, [brain]);

  useEffect(
    () => () => {
      rig.mesh.geometry.dispose();
      (rig.mesh.material as THREE.Material).dispose();
    },
    [rig]
  );

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const inp = input.current;
    const P = livePlayer;
    const feetY = P.y - PLAYER_REST_HEIGHT;
    if (!inp.freeze) {
      const events = brain.tick({ dt, x: P.x, y: feetY, z: P.z, freedom: inp.freedom, eligible: inp.eligible, alert: inp.alert, night: inp.night });
      if (events.length) cb.current.onEvents(events);
    }

    // ---- What he sees, ten times a second (one ray): the mark on the screen and the callouts
    sinceSight.current += dt;
    if (sinceSight.current >= 0.1 || (!brain.chasing && ptSight.state !== 'off')) {
      const seen = ptSight.tick({ dt: sinceSight.current, chasing: brain.chasing, px: brain.pose.x, pz: brain.pose.z, yaw: brain.pose.yaw, x: P.x, z: P.z, clear: () => brain.clear?.(brain.pose.x, brain.pose.z, P.x, P.z) ?? true });
      sinceSight.current = 0;
      ptSightState.set(ptSight.state);
      if (seen.length) cb.current.onSight(seen);
    }

    // ---- The cut-scene: three beats of camera, then the lap
    const cut = inp.cut;
    let beat = -1;
    if (cut) {
      const holdAt = inp.hold === null ? null : (CUT_BEATS[inp.hold].until + (inp.hold ? CUT_BEATS[inp.hold - 1].until : 0)) / 2;
      const step = holdAt !== null && !inp.skip ? Math.max(0, Math.min(dt, holdAt - cut.t)) : dt;
      const happened = advanceCut(cut, step, inp.skip);
      inp.skip = false;
      beat = cutBeat(cut.t);
      const view: CutView = { beat, black: cutBlack(cut.t) };
      const was = cutView.get();
      if (!was || was.beat !== view.beat || was.black !== view.black) cutView.set(view);
      for (const what of happened) {
        if (what === 'end') {
          cameraShot.current = null;
          cutView.set(null);
        }
        cb.current.onCut(what);
      }
      if (!cut.ended) {
        const p = brain.pose;
        if (beat === 0 || beat === 1) {
          // between him and the player: u from him to the player, `side` across
          let ux = P.x - p.x;
          let uz = P.z - p.z;
          const d = Math.hypot(ux, uz) || 1;
          ux /= d;
          uz /= d;
          const [sx, sz] = [uz, -ux];
          if (beat === 0) {
            // over the player's shoulder, close on his face and the whistle
            _eye.set(p.x + ux * 2.0 + sx * 0.7, p.y + 1.45, p.z + uz * 2.0 + sz * 0.7);
            _at.set(p.x, p.y + 1.5, p.z);
            frame(shot, _eye, _at, 34, false);
          } else {
            // side on to the pair, wider
            const mx = (p.x + P.x) / 2;
            const mz = (p.z + P.z) / 2;
            _at.set(mx, p.y + 1.15, mz);
            const k = (cut.t - CUT_BEATS[0].until) / (CUT_BEATS[1].until - CUT_BEATS[0].until);
            const reach = 4.4 - 0.6 * k;
            const left = freeTowards(_from.copy(_at), _w.set(mx + sx * reach, p.y + 1.6, mz + sz * reach));
            const right = freeTowards(_from.copy(_at), _w.set(mx - sx * reach, p.y + 1.6, mz - sz * reach));
            const s = left >= right ? 1 : -1;
            _eye.set(mx + sx * reach * s, p.y + 1.6, mz + sz * reach * s);
            frame(shot, _eye, _at, 44, false);
          }
        } else {
          // wide over the ground from behind the pair at the start line, pushing in slowly, him pointing down the lane. A portrait screen is
          // narrow: the camera stands further back there, so both stay in the picture
          const k = Math.min(1, (cut.t - CUT_BEATS[1].until) / (CUT_BEATS[2].until - CUT_BEATS[1].until));
          const aspect = (camera as THREE.PerspectiveCamera).aspect || 1.6;
          const back = aspect < 1 ? 9.2 : 6.2;
          const mx = (LAP_START.x + p.x) / 2;
          const mz = (LAP_START.z + p.z) / 2;
          _eye.set(mx - 0.9, 1.8 + 0.25 * (1 - k), mz + back - 1.4 * k);
          _at.set(mx + 0.6, 1.0, mz - 6);
          frame(shot, _eye, _at, 52, live.current.lastBeat !== 2);
        }
        live.current.lastBeat = beat;
        cameraShot.current = shot;
      }
    }

    // ---- Drawn?
    const pose = brain.pose;
    zone.spec.x = pose.x;
    zone.spec.y = pose.y + 1.1;
    zone.spec.z = pose.z;
    const drawn = brain.shown && zone.update().drawn;
    rig.mesh.visible = drawn;
    if (!drawn) return;
    const t = zone.tick(dt);
    if (!t) return;
    const s = live.current;
    const time = clock.elapsedTime;

    // ---- What he does
    const moodLeft = inp.mood.act ? MOOD_SECONDS[inp.mood.act] - (performance.now() / 1000 - inp.mood.at) : 0;
    const mood = moodLeft > 0 ? inp.mood.act : null;
    let act: PtGesture = 'hips';
    let face: Face = FACES.calm;
    let shake = 0;
    let yaw = pose.yaw;
    let watch = false;
    switch (brain.phase) {
      case 'whistle':
        act = 'whistle';
        face = FACES.stern;
        break;
      case 'chase':
        act = mood === 'blow' ? 'whistle' : 'run';
        face = FACES.stern;
        watch = true;
        break;
      case 'caught':
        act = beat === 0 ? 'whistle' : beat === 2 ? 'point' : 'wag';
        face = beat === 2 ? FACES.keen : FACES.stern;
        break;
      case 'winded':
        act = 'knees';
        face = FACES.tired;
        watch = true;
        break;
      case 'coach':
        if (beat === 2) {
          // pointing down the lane, to the first gate
          act = 'point';
          face = FACES.keen;
          yaw = Math.atan2(LAP_GATES[0][0] - pose.x, LAP_GATES[0][1] - pose.z) - 0.35;
        } else if (mood === 'cheer') {
          act = 'thumbs';
          face = FACES.proud;
        } else if (mood === 'shake') {
          act = 'wag';
          face = FACES.stern;
          shake = still ? 0 : Math.sin(time * 14) * 0.3 * Math.min(1, moodLeft);
        } else if (mood === 'blow') act = 'whistle';
        else {
          act = inp.lapOn ? 'stopwatch' : 'hips';
          watch = inp.lapOn;
        }
        break;
      default:
        break;
    }
    const G = ptGestures();
    const running = brain.phase === 'chase' ? Math.min(1, pose.speed / 6) : 0;
    s.stride += t * (2 + pose.speed * 1.05);
    const swing = still ? 0 : Math.sin(s.stride) * (0.75 * running);
    const k = still ? 30 : 10;
    for (const side of [0, 1] as const) {
      const target = G[act][side];
      if (!target) continue;
      const arm = s.arms[side];
      const pump = act === 'run' ? (side ? swing : -swing) : 0;
      const wag = side === 1 && act === 'wag' && !still ? Math.sin(time * 12) * 0.35 : 0;
      arm.swing = damp(arm.swing, target.swing + wag, k, t);
      arm.fwd = damp(arm.fwd, target.fwd + pump, k, t);
      arm.out = damp(arm.out, target.out, k, t);
      arm.bend = damp(arm.bend, target.bend, k, t);
    }
    const toPlayer = Math.atan2(P.x - pose.x, P.z - pose.z);
    const headYaw = brain.phase === 'chase' ? 0 : THREE.MathUtils.clamp(wrap(toPlayer - yaw), -0.9, 0.9);
    s.head.yaw = damp(s.head.yaw, headYaw + shake, shake ? 30 : 6, t);
    s.head.pitch = damp(s.head.pitch, act === 'stopwatch' ? 0.25 : act === 'knees' ? -0.35 : 0, 6, t);
    for (const i of [0, 1] as const) {
      s.face.browL[i] = damp(s.face.browL[i], face.browL[i], 14, t);
      s.face.browR[i] = damp(s.face.browR[i], face.browR[i], 14, t);
    }
    if (time > s.blinkAt) s.blinkAt = time + 2.4 + Math.random() * 2.4;
    const blink = s.blinkAt - time > 0 && s.blinkAt - time < 0.12 ? 1 : 0;
    s.face.lids = damp(s.face.lids, Math.max(face.lids, blink), blink ? 40 : 14, t);
    s.lean = damp(s.lean, act === 'knees' ? 0.4 : 0.2 * running, 8, t);
    s.turn = yaw;
    const bob = still ? 0 : Math.abs(Math.sin(s.stride)) * 0.06 * running + (act === 'knees' ? Math.sin(time * 5) * 0.012 : 0);

    // ---- Matrices
    const M = rig.uniforms.uParts.value;
    _root.compose(_v.set(pose.x, pose.y + bob, pose.z), _q.setFromAxisAngle(_up, s.turn), _s.setScalar(PT_SCALE)).multiply(_m.makeRotationX(s.lean));
    M[PTPART.BODY].copy(_root);
    const head = M[PTPART.HEAD].copy(_root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationY(s.head.yaw)).multiply(_m.makeRotationX(s.head.pitch));
    M[PTPART.BROW_L].copy(head).multiply(_m.makeTranslation(JOINT.browL[0], JOINT.browL[1] - 0.005 + s.face.browL[0], JOINT.browL[2])).multiply(_m.makeRotationZ(s.face.browL[1]));
    M[PTPART.BROW_R].copy(head).multiply(_m.makeTranslation(JOINT.browR[0], JOINT.browR[1] - 0.005 + s.face.browR[0], JOINT.browR[2])).multiply(_m.makeRotationZ(s.face.browR[1]));
    M[PTPART.LIDS].copy(head).multiply(_m.makeTranslation(JOINT.lids[0], JOINT.lids[1] - 0.005, JOINT.lids[2])).multiply(_m.makeScale(1, Math.max(0.02, s.face.lids), 1));
    armMatrices(_root, 1, s.arms[0], M[PTPART.UPPER_L], M[PTPART.FORE_L]);
    armMatrices(_root, -1, s.arms[1], M[PTPART.UPPER_R], M[PTPART.FORE_R]);
    const legSwing = act === 'knees' ? -0.25 : swing * 1.1;
    M[PTPART.LEG_L].copy(_root).multiply(_m.makeTranslation(PT_HIP[0], PT_HIP[1], 0)).multiply(_m.makeRotationX(act === 'knees' ? -0.4 : legSwing));
    M[PTPART.LEG_R].copy(_root).multiply(_m.makeTranslation(-PT_HIP[0], PT_HIP[1], 0)).multiply(_m.makeRotationX(act === 'knees' ? -0.4 : -legSwing));
    // The whistle: at his lips while he blows it, otherwise on its cord over the towel
    if (act === 'whistle') M[PTPART.WHISTLE].copy(M[PTPART.FORE_L]).multiply(_m.makeTranslation(0, -HAND_DROP + 0.02, 0.05)).multiply(_m.makeRotationX(Math.PI / 2));
    else M[PTPART.WHISTLE].copy(_root).multiply(_m.makeTranslation(-0.05, 1.1, 0.14)).multiply(_m.makeRotationX(-Math.PI / 2));
    // The stopwatch: in his right hand, face up and out so the camera reads it
    if (watch || act === 'stopwatch') {
      _w.set(0, -HAND_DROP + 0.02, 0.03).applyMatrix4(M[PTPART.FORE_R]);
      M[PTPART.WATCH].compose(_w, _q.setFromAxisAngle(_up, s.turn), _s.setScalar(PT_SCALE)).multiply(_m.makeRotationX(-0.7));
    } else M[PTPART.WATCH].makeScale(0, 0, 0);
    // The "!" over his head while he whistles and sets off
    const markOn = brain.phase === 'whistle' || (brain.phase === 'chase' && brain.t < 1.2);
    if (markOn !== s.shownMark) {
      s.shownMark = markOn;
      s.markPop = 0;
    }
    s.markPop = Math.min(1, s.markPop + t * 5);
    if (markOn) {
      const pop = s.markPop < 1 ? 1 + Math.sin(s.markPop * Math.PI) * 0.45 : 1;
      const markAt = _v.set(pose.x, pose.y + 2.05 + (still ? 0 : Math.sin(time * 3.2) * 0.04), pose.z);
      M[PTPART.MARK].compose(markAt, _q.setFromAxisAngle(_up, Math.atan2(camera.position.x - pose.x, camera.position.z - pose.z)), _s.setScalar(1.1 * pop));
    } else M[PTPART.MARK].makeScale(0, 0, 0);
    // The shadow stays on the ground under him
    M[PTPART.SHADOW].compose(_v.set(pose.x, pose.y + 0.012, pose.z), _q.setFromAxisAngle(_up, s.turn), _s.set(1, 1, 1 + 0.25 * running));
  });

  return <primitive object={rig.mesh} visible={false} />;
};
