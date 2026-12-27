import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { CINE } from '../../teaser/cine';
import type { ConductTier } from '../data/conduct';
import { livePlayer } from '../controller/livePlayer';
import { makeWay, newAside, type Aside } from '../ride/makeWay';
import { DetailZone, type ZoneSpec } from '../perf/detailZones';
import { sharedUniforms } from './materials';
import { GUARDS, type GuardId, type GuardSpec } from './guards';
import { CONE_TINT, GPART, GUARD_SCALE, HIP, createConeMesh, createGuardMesh, guardGestures, type GuardGesture, type GuardRig } from './guardRig';
import { GuardWatch, type GuardAct, type GuardState, type WatchEvent } from './guardWatch';
import { HAND_DROP, JOINT, armMatrices, type ArmPose } from './pattaniRig';
import { selfieHidesOverlays } from '../selfie/selfie';

/** Beyond this a guard is too small to read and is not drawn (Full, Fast); the cones go when every guard is this far */
const GUARD_REACH = [70, 55] as const;
const TAP_DISTANCE = 16;

export interface GuardInput {
  idWorn: boolean;
  tier: ConductTier;
  hour: number;
  roaming: boolean;
}

interface GuardLayerProps {
  watch: GuardWatch;
  /** read every frame */
  input: React.MutableRefObject<GuardInput>;
  onEvents: (events: WatchEvent[]) => void;
  /** a guard was tapped */
  onTap: (guard: GuardId) => void;
}

interface Face {
  browL: [number, number];
  browR: [number, number];
  lids: number;
}
const FACES = {
  calm: { browL: [0, 0], browR: [0, 0], lids: 0.16 },
  keen: { browL: [0.016, 0.08], browR: [0.016, -0.08], lids: 0.05 },
  squint: { browL: [-0.007, -0.28], browR: [-0.007, 0.28], lids: 0.55 },
  stern: { browL: [-0.006, -0.32], browR: [-0.006, 0.32], lids: 0.38 },
  proud: { browL: [0.01, 0.1], browR: [0.01, -0.1], lids: 0.42 },
  skeptical: { browL: [0.022, 0.12], browR: [-0.004, 0.1], lids: 0.3 },
} as const satisfies Record<string, Face>;

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** What the arms, face and head do in each act */
function actPose(g: GuardState, t: number, night: boolean): { arms: [GuardGesture, GuardGesture]; face: Face; nod: number; shake: number; wag: number; whistle: boolean; hop: number } {
  const walking = g.pose.walk > 0.5;
  const idle: [GuardGesture, GuardGesture] = walking ? ['swing', g.spec.look.torch && night ? 'torch' : 'swing'] : g.spec.id === 'parking' ? ['belt', 'belt'] : ['rest', g.spec.look.torch && night ? 'torch' : 'rest'];
  const out = { arms: idle, face: FACES.calm as Face, nod: 0, shake: 0, wag: 0, whistle: false, hop: 0 };
  const act: GuardAct = g.act;
  switch (act) {
    case 'whistle':
    case 'alert':
      out.arms = ['whistle', 'point'];
      out.face = FACES.stern;
      out.whistle = true;
      break;
    case 'point':
      out.arms = ['belt', 'point'];
      out.face = FACES.keen;
      out.nod = Math.sin(t * 2.2) * 0.04;
      break;
    case 'dig':
      out.arms = ['watch', 'watch'];
      out.face = FACES.skeptical;
      out.nod = 0.28;
      out.hop = Math.max(0, Math.sin(t * 9)) * 0.015; // taps his foot
      break;
    case 'thumbs':
      out.arms = ['belt', 'thumbs'];
      out.face = FACES.proud;
      out.nod = t < 0.9 ? Math.max(0, Math.sin(t * 10)) * 0.22 : 0;
      break;
    case 'salute':
      out.arms = ['rest', 'salute'];
      out.face = FACES.proud;
      out.hop = t < 0.25 ? Math.sin((t / 0.25) * Math.PI) * 0.03 : 0;
      break;
    case 'nod':
      out.nod = t < 0.9 ? Math.max(0, Math.sin(t * 8)) * 0.2 : 0;
      out.face = FACES.calm;
      break;
    case 'squint':
      out.arms = ['cross', 'cross'];
      out.face = FACES.squint;
      break;
    case 'shake':
      out.arms = ['belt', 'wag'];
      out.face = FACES.stern;
      out.shake = t < 1.4 ? Math.sin(t * 14) * 0.3 : 0;
      out.wag = Math.sin(t * 12) * 0.35;
      break;
    case 'track':
      out.arms = walking ? idle : ['belt', 'belt'];
      out.face = FACES.squint;
      break;
    case 'catch':
      out.arms = t < 0.9 ? ['whistle', 'point'] : ['belt', 'wag'];
      out.whistle = t < 0.9;
      out.face = FACES.stern;
      out.wag = t > 0.9 ? Math.sin(t * 12) * 0.35 : 0;
      out.hop = t < 0.3 ? Math.sin((t / 0.3) * Math.PI) * 0.05 : 0;
      break;
    default:
      if (g.suspicion > 0.05) out.face = FACES.squint;
  }
  return out;
}

const _root = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _cam = new THREE.Vector3();

interface Live {
  turn: number;
  head: { yaw: number; pitch: number };
  face: Face;
  arms: [ArmPose, ArmPose];
  stride: number;
  markPop: number;
  mark: 'none' | 'q' | 'x';
  blinkAt: number;
}

/** Bounds for frustum culling: his post, or his whole patrol */
function boundsOf(g: GuardSpec): THREE.Sphere {
  const pts = g.patrol ?? [[g.x, g.z] as const];
  const box = new THREE.Box3();
  for (const [x, z] of pts) box.expandByPoint(_v.set(x, 1, z));
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  sphere.radius += 2.2;
  return sphere;
}

/** Spheres the guard meshes are culled by, for `npm run verify` */
export const GUARD_BOUNDS = GUARDS.map(boundsOf);
/** The zone verify counts a guard by: his whole post or patrol (perf/detailZones.ts) */
export const guardZone = (i: number): ZoneSpec => {
  const { center: c, radius } = GUARD_BOUNDS[i];
  return { x: c.x, y: c.y, z: c.z, radius, reach: GUARD_REACH };
};

/**
 * The three campus guards and their vision cones: four draw calls at most, usually two (only one post is ever near you). Ticks the
 * GuardWatch every frame, poses each guard from its act, and reports what happened to App
 */
export const GuardLayer: React.FC<GuardLayerProps> = ({ watch, input, onEvents, onTap }) => {
  const rigs = useMemo<GuardRig[]>(() => GUARDS.map((g, i) => createGuardMesh(g.look, GUARD_BOUNDS[i])), []);
  // One zone per guard, following him: drawn within reach, posed every frame near and on screen, less often otherwise
  const zones = useMemo(() => GUARDS.map(() => new DetailZone({ x: 0, y: 1.2, z: 0, radius: 1.2, reach: GUARD_REACH })), []);
  const cones = useMemo(() => {
    const mesh = createConeMesh(GUARDS.length);
    const clip = mesh.geometry.attributes.iClip as THREE.InstancedBufferAttribute;
    GUARDS.forEach((g, i) => clip.setX(i, g.clipZ ?? -1e4));
    return mesh;
  }, []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const live = useRef<Live[]>(
    GUARDS.map((_, i) => ({
      turn: 0,
      head: { yaw: 0, pitch: 0 },
      face: { browL: [0, 0], browR: [0, 0], lids: 0.16 },
      arms: [{ ...guardGestures().rest[0]! }, { ...guardGestures().rest[1]! }],
      stride: 0,
      markPop: 0,
      mark: 'none',
      blinkAt: 2 + i * 1.3,
    }))
  );
  const emit = useRef(onEvents);
  emit.current = onEvents;
  const tapRefs = useRef<Array<THREE.Mesh | null>>([]);

  useEffect(
    () => () => {
      for (const r of rigs) {
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
      }
      cones.geometry.dispose();
      (cones.material as THREE.Material).dispose();
      cones.dispose();
    },
    [rigs, cones]
  );

  const asides = useRef<Aside[]>([]);
  useFrame(({ camera, clock }, delta) => {
    const frameDt = Math.min(delta, 0.05);
    const P = livePlayer;
    const inp = input.current;
    const events = watch.tick({ dt: frameDt, x: P.x, z: P.z, idWorn: inp.idWorn, tier: inp.tier, hour: inp.hour, roaming: inp.roaming });
    if (events.length) emit.current(events);
    const night = sharedUniforms.uNight.value > 0.35;
    const time = clock.elapsedTime;
    _cam.copy(camera.position);
    let anyNear = false;
    const G = guardGestures();
    const iCone = cones.geometry.attributes.iCone as THREE.InstancedBufferAttribute;
    const iTint = cones.geometry.attributes.iTint as THREE.InstancedBufferAttribute;

    watch.guards.forEach((g, i) => {
      const rig = rigs[i];
      const s = live.current[i];
      const { pose } = g;
      // out of the way of what the player rides, like everyone
      const aside = makeWay((asides.current[i] ??= newAside()), pose.x, pose.z, frameDt);
      const [px, pz] = [pose.x + aside.x, pose.z + aside.z];
      const zone = zones[i];
      zone.spec.x = pose.x;
      zone.spec.z = pose.z;
      const near = zone.update().drawn;
      rig.mesh.visible = near;
      anyNear ||= near;
      const tap = tapRefs.current[i];
      if (tap) tap.position.set(px, 0.8, pz);

      // ---- The cone, and the shadow at his feet
      const tint = g.alert ? CONE_TINT.alert : g.hunting ? CONE_TINT.watching : CONE_TINT.relaxed;
      iCone.setXYZW(i, g.range, g.half, g.suspicion, g.alert || g.mark === 'x' ? 1 : 0);
      iTint.setXYZW(i, tint.colour.r, tint.colour.g, tint.colour.b, near ? tint.strength : 0);
      cones.setMatrixAt(i, _m.compose(_v.set(px, 0.06, pz), _q.setFromAxisAngle(_up, pose.look), _s.set(1, 1, 1)));
      if (!near) return;
      // posing is the dear part: skipped frames hand their time to the next pose
      const dt = zone.tick(frameDt);
      if (!dt) return;

      // ---- What he does
      const a = actPose(g, g.actT, night);
      let want = 0;
      let headYaw = a.shake;
      const toPlayer = Math.atan2(P.x - px, P.z - pz);
      if (g.focus) {
        const rel = wrap(toPlayer - pose.yaw);
        want = THREE.MathUtils.clamp(rel * (g.act === 'whistle' || g.act === 'point' || g.act === 'catch' || g.act === 'shake' || g.act === 'salute' || g.act === 'thumbs' ? 0.85 : 0.4), -1.4, 1.4);
        headYaw += THREE.MathUtils.clamp(rel - want, -1.0, 1.0);
      } else {
        // the cone sweeps: his head leads it
        headYaw += THREE.MathUtils.clamp(wrap(pose.look - pose.yaw), -1.0, 1.0);
      }
      s.turn = damp(s.turn, want, 4, dt);
      s.head.yaw = damp(s.head.yaw, headYaw, a.shake ? 30 : 7, dt);
      s.head.pitch = damp(s.head.pitch, a.nod, a.nod ? 20 : 6, dt);
      for (const k of [0, 1] as const) {
        s.face.browL[k] = damp(s.face.browL[k], a.face.browL[k], 14, dt);
        s.face.browR[k] = damp(s.face.browR[k], a.face.browR[k], 14, dt);
      }
      if (time > s.blinkAt) s.blinkAt = time + 2.6 + Math.random() * 2.4;
      const blink = s.blinkAt - time > 0 && s.blinkAt - time < 0.12 ? 1 : 0;
      s.face.lids = damp(s.face.lids, Math.max(a.face.lids, blink), blink ? 40 : 14, dt);
      s.stride += dt * 7.2 * pose.walk;
      const swing = still ? 0 : Math.sin(s.stride) * 0.42 * pose.walk;
      const k = still ? 30 : 9;
      for (const side of [0, 1] as const) {
        const target = G[a.arms[side]][side];
        if (!target) continue;
        const arm = s.arms[side];
        const sw = a.arms[side] === 'swing' ? (side ? swing : -swing) : 0;
        const wag = side === 1 && a.arms[1] === 'wag' && !still ? a.wag : 0;
        arm.swing = damp(arm.swing, target.swing + wag, k, dt);
        arm.fwd = damp(arm.fwd, target.fwd + sw, k, dt);
        arm.out = damp(arm.out, target.out, k, dt);
        arm.bend = damp(arm.bend, target.bend, k, dt);
      }

      // ---- Matrices
      const M = rig.uniforms.uParts.value;
      _root
        .compose(_v.set(px, still ? 0 : a.hop, pz), _q.setFromAxisAngle(_up, pose.yaw + s.turn), _s.setScalar(GUARD_SCALE))
        .multiply(_m.makeRotationX(g.act === 'track' ? 0.05 : 0));
      M[GPART.BODY].copy(_root);
      const head = M[GPART.HEAD].copy(_root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationY(s.head.yaw)).multiply(_m.makeRotationX(s.head.pitch));
      M[GPART.BROW_L].copy(head).multiply(_m.makeTranslation(JOINT.browL[0], JOINT.browL[1] - 0.005 + s.face.browL[0], JOINT.browL[2])).multiply(_m.makeRotationZ(s.face.browL[1]));
      M[GPART.BROW_R].copy(head).multiply(_m.makeTranslation(JOINT.browR[0], JOINT.browR[1] - 0.005 + s.face.browR[0], JOINT.browR[2])).multiply(_m.makeRotationZ(s.face.browR[1]));
      M[GPART.LIDS].copy(head).multiply(_m.makeTranslation(JOINT.lids[0], JOINT.lids[1] - 0.005, JOINT.lids[2])).multiply(_m.makeScale(1, Math.max(0.02, s.face.lids), 1));
      armMatrices(_root, 1, s.arms[0], M[GPART.UPPER_L], M[GPART.FORE_L]);
      armMatrices(_root, -1, s.arms[1], M[GPART.UPPER_R], M[GPART.FORE_R]);
      M[GPART.LEG_L].copy(_root).multiply(_m.makeTranslation(HIP[0], HIP[1], 0)).multiply(_m.makeRotationX(swing));
      M[GPART.LEG_R].copy(_root).multiply(_m.makeTranslation(-HIP[0], HIP[1], 0)).multiply(_m.makeRotationX(-swing));
      // The whistle: at his lips while he blows it, otherwise on its cord at the breast pocket
      if (a.whistle) M[GPART.WHISTLE].copy(M[GPART.FORE_L]).multiply(_m.makeTranslation(0, -HAND_DROP + 0.02, 0.05)).multiply(_m.makeRotationX(Math.PI / 2));
      else M[GPART.WHISTLE].copy(_root).multiply(_m.makeTranslation(0.105, 1.135, 0.132)).multiply(_m.makeRotationX(-Math.PI / 2));
      // The torch, after dark, in his right hand
      const torch = g.spec.look.torch && night && a.arms[1] === 'torch';
      if (torch) M[GPART.TORCH].copy(M[GPART.FORE_R]).multiply(_m.makeTranslation(0, -HAND_DROP, 0.02)).multiply(_m.makeRotationX(Math.PI / 2));
      else M[GPART.TORCH].makeScale(0, 0, 0);
      rig.uniforms.uFlash.value = torch ? 1 : 0;

      // ---- The mark over his head: pops in, bobs, always faces the camera
      if (g.mark !== s.mark) {
        s.mark = g.mark;
        s.markPop = 0;
      }
      s.markPop = Math.min(1, s.markPop + dt * 5);
      const pop = s.markPop < 1 ? 1 + Math.sin(s.markPop * Math.PI) * 0.45 : 1;
      const size = (g.mark === 'q' && g.spec.id !== 'gate' ? 0.75 + 0.5 * g.suspicion : 1.05) * pop;
      const markAt = _v.set(px, 1.98 + (still ? 0 : Math.sin(time * 3.2) * 0.04), pz);
      const face = Math.atan2(_cam.x - px, _cam.z - pz);
      for (const [part, shown] of [[GPART.MARK_Q, g.mark === 'q'], [GPART.MARK_X, g.mark === 'x']] as const) {
        if (shown && !selfieHidesOverlays()) M[part].compose(markAt, _q.setFromAxisAngle(_up, face), _s.setScalar(size));
        else M[part].makeScale(0, 0, 0);
      }
    });
    iCone.needsUpdate = true;
    iTint.needsUpdate = true;
    cones.instanceMatrix.needsUpdate = true;
    cones.visible = anyNear && !selfieHidesOverlays() && !CINE;
  });

  const tap = (e: ThreeEvent<MouseEvent>, id: GuardId) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return;
    e.stopPropagation();
    onTap(id);
  };

  return (
    <>
      {rigs.map((r, i) => (
        <primitive key={GUARDS[i].id} object={r.mesh} />
      ))}
      <primitive object={cones} />
      {GUARDS.map((g, i) => (
        <mesh
          key={g.id}
          ref={(m: THREE.Mesh | null) => {
            tapRefs.current[i] = m;
          }}
          position={[g.x, 0.8, g.z]}
          visible={false}
          onClick={(e) => tap(e, g.id)}
        >
          <cylinderGeometry args={[0.4, 0.4, 1.6, 8]} />
        </mesh>
      ))}
    </>
  );
};
