import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { characterStatus, useEcctrlStore } from 'bvhecctrl';
import { livePlayer } from '../controller/livePlayer';
import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { holding } from '../canteen/carry';
import { sfx } from '../audio/sfx';
import { DetailZone } from '../perf/detailZones';
import { DOG_REACH, type DogBrain, type DogEvent } from './dog';
import { DOG_ZONE_REACH, createDogMesh, poseDog, restingAnim } from './dogRig';
import { loadDogModel, poseDogModel, type DogModel } from './dogModel';
import { requestedSeason } from '../../seasons/calendar';

/**
 * The model of Biscuit (dogModel.ts; its loader and decoder come in a chunk of their own), loaded once and kept for the visit: a remount
 * (back from Ground League) takes the same one. Until it is in, and if it never comes (offline, an old browser), the built rig of dogRig.ts
 * stands in: one draw call either way
 */
let dogModel: Promise<DogModel> | null = null;
function loadBiscuit(): Promise<DogModel> {
  dogModel ??= loadDogModel(undefined, { hat: requestedSeason() === 'christmas' }); // a Santa hat at Christmas, in the same mesh
  dogModel.catch(() => {
    dogModel = null; // tried again on the next visit
  });
  return dogModel;
}

const TAP_DISTANCE = 16;
/** Sounds carry this far from the camera; panting only close by */
const HEARD = 22;
const PANT_HEARD = 9;

export type DogNews = Extract<DogEvent, { type: 'noticed' | 'followed' | 'winded' | 'lost' | 'back' | 'home' }>['type'];

interface DogLayerProps {
  brain: DogBrain;
  /** the player walks (no window, match or cut-scene): read every frame */
  roaming: React.MutableRefObject<boolean>;
  /** next to it and it can be fed or patted: App turns the action button into Feed or Pat */
  onNear: (near: boolean) => void;
  /** what App says in a toast */
  onNews: (news: DogNews) => void;
  onTap: () => void;
}

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const _roomRay = new THREE.Raycaster();
const _roomFrom = new THREE.Vector3();
const _roomDir = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Biscuit, the canteen dog (dog.ts): one draw call within reach of the camera, posed every frame near and on screen, less often otherwise
 * (perf/detailZones.ts). Its brain runs every frame wherever it is, so it keeps up with you even while it is off screen
 */
export const DogLayer: React.FC<DogLayerProps> = ({ brain, roaming, onNear, onNews, onTap }) => {
  const rig = useMemo(createDogMesh, []);
  const [model, setModel] = useState<DogModel | null>(null);
  useEffect(() => {
    let live = true;
    loadBiscuit().then(
      (m) => live && setModel(m),
      () => {} // the built rig stays
    );
    return () => {
      live = false;
    };
  }, []);
  const modelRef = useRef<DogModel | null>(null);
  modelRef.current = model;
  const zone = useMemo(() => new DetailZone({ x: brain.pose.x, y: 0.4, z: brain.pose.z, radius: 0.8, reach: DOG_ZONE_REACH }), [brain]);
  const anim = useMemo(restingAnim, []);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const tapRef = useRef<THREE.Mesh>(null);
  const near = useRef(false);
  const last = useRef({ x: livePlayer.x, z: livePlayer.z, dogX: brain.pose.x, dogZ: brain.pose.z });
  const speed = useRef(0);
  const wagNow = useRef(0);
  const cb = useRef({ onNear, onNews });
  cb.current = { onNear, onNews };

  useEffect(
    () => () => {
      (rig.mesh.material as THREE.Material).dispose();
    },
    [rig]
  );

  // At heel it walks a step to your right: a ray at its shoulder height against every collider (walls, posts, trunks) says how far it may
  useEffect(() => {
    brain.room = (x, z, dx, dz, far) => {
      const colliders = useEcctrlStore.getState().colliderMeshesArray;
      if (!colliders.length) return 0;
      _roomRay.set(_roomFrom.set(x, brain.pose.y + 0.35, z), _roomDir.set(dx, 0, dz));
      _roomRay.far = far;
      return _roomRay.intersectObjects(colliders, false)[0]?.distance ?? far;
    };
    return () => {
      brain.room = null;
    };
  }, [brain]);

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const P = livePlayer;
    const moved = Math.hypot(P.x - last.current.x, P.z - last.current.z);
    last.current.x = P.x;
    last.current.z = P.z;
    speed.current = damp(speed.current, moved < 3 ? moved / Math.max(dt, 1e-3) : 0, 12, dt);
    const d = brain.pose;
    const camDist = Math.hypot(camera.position.x - d.x, camera.position.z - d.z);
    zone.spec.x = d.x;
    zone.spec.y = d.y + 0.4;
    zone.spec.z = d.z;
    zone.update();

    const events = brain.tick({
      dt,
      px: P.x,
      py: P.y - PLAYER_REST_HEIGHT,
      pz: P.z,
      speed: speed.current,
      grounded: characterStatus.isOnGround !== false,
      holding: roaming.current && holding(),
      unseen: !zone.onScreen || camDist > 24,
    });
    for (const e of events) {
      switch (e.type) {
        case 'bark':
          if (camDist < HEARD) sfx.bark(true);
          break;
        case 'yip':
          if (camDist < HEARD) sfx.yip();
          break;
        case 'munch':
          if (camDist < HEARD) sfx.munch();
          break;
        case 'pant':
          if (camDist < PANT_HEARD) sfx.pant();
          break;
        default:
          cb.current.onNews(e.type);
      }
    }

    // Feed or pat it: offered right next to it
    const close = roaming.current && brain.approachable && brain.distanceTo(P.x, P.z) < DOG_REACH;
    if (close !== near.current) {
      near.current = close;
      cb.current.onNear(close);
    }

    const shown = zone.drawn && zone.onScreen;
    const m = modelRef.current;
    rig.mesh.visible = shown && !m;
    if (m) m.root.visible = shown;
    if (tapRef.current) tapRef.current.position.set(d.x, d.y + 0.35, d.z);
    if (!shown) return;
    const step = zone.tick(dt);
    if (!step) return;

    // ---- How it moves, from the mode and the act
    const t = clock.elapsedTime;
    const dogMoved = Math.hypot(d.x - last.current.dogX, d.z - last.current.dogZ);
    last.current.dogX = d.x;
    last.current.dogZ = d.z;
    anim.gait += Math.min(dogMoved, 2) * 6.2;
    const going = Math.min(1, d.speed / 1.2);
    anim.stride = damp(anim.stride, going, 10, step);
    anim.run = damp(anim.run, Math.min(1, Math.max(0, (d.speed - 4) / 5)), 6, step);
    const toLook = wrap(Math.atan2(d.lookX - d.x, d.lookZ - d.z) - d.yaw);
    const pDist = brain.distanceTo(P.x, P.z);

    let wagAmp = 0;
    let wagRate = 6;
    let tuck = 0;
    let ears = 0.1;
    let jaw = 0;
    let pitch = pDist < 2.6 && d.speed < 0.5 ? -0.3 : 0;
    let tilt = 0;
    let crouch = 0;
    let hop = 0;
    switch (brain.mode) {
      case 'lounge':
        wagAmp = pDist < 5 ? 0.15 : 0;
        wagRate = 5;
        ears = pDist < 5 ? 0.05 : 0.3;
        pitch = pDist < 5 ? -0.15 : 0.25;
        break;
      case 'beg':
        wagAmp = 0.55;
        wagRate = 13;
        jaw = 0.14;
        tilt = Math.sin(t * 0.9) > 0.55 ? 0.32 : 0; // the head tilt
        break;
      case 'eat':
        wagAmp = 0.4;
        wagRate = 11;
        pitch = 0.95;
        jaw = 0.3 * Math.max(0, Math.sin(t * 13));
        break;
      case 'follow':
        wagAmp = 0.32;
        wagRate = 9;
        jaw = 0.1 + 0.28 * anim.run; // tongue out at a run
        ears = 0.1 + 0.45 * anim.run;
        break;
      case 'winded':
        wagAmp = 0.05;
        jaw = 0.42 + 0.07 * Math.sin(t * 13);
        ears = 0.55;
        pitch = 0.1;
        break;
      case 'home':
        wagAmp = 0.08;
        tuck = 0.25;
        ears = 0.4;
        break;
    }
    switch (brain.act) {
      case 'hop':
        hop = Math.sin(Math.min(1, brain.actT / 0.45) * Math.PI) * 0.16;
        wagAmp = 0.7;
        wagRate = 16;
        break;
      case 'bark': {
        pitch = -0.35;
        const k = brain.actT;
        jaw = (k > 0.1 && k < 0.28) || (k > 0.55 && k < 0.73) ? 0.55 : 0.05;
        ears = 0;
        wagAmp = 0.3;
        break;
      }
      case 'cower':
        ears = 1;
        tuck = 0.9;
        crouch = 1;
        pitch = 0.3;
        wagAmp = 0;
        break;
      case 'wiggle':
        wagAmp = 0.8;
        wagRate = 18;
        tilt = Math.sin(brain.actT * 9) * 0.2;
        jaw = 0.18;
        break;
      case 'yawn': {
        const k = brain.actT / 1.6;
        jaw = Math.sin(Math.min(1, k) * Math.PI) * 0.75;
        pitch = -0.45 * Math.sin(Math.min(1, k) * Math.PI);
        break;
      }
    }
    if (still) {
      wagRate *= 0.4;
      hop *= 0.3;
    }
    wagNow.current = damp(wagNow.current, wagAmp, 8, step);
    anim.wag = Math.sin(t * wagRate) * wagNow.current;
    anim.tuck = damp(anim.tuck, tuck, 6, step);
    anim.ears = damp(anim.ears, ears, 10, step);
    anim.jaw = damp(anim.jaw, jaw, 18, step);
    anim.headYaw = damp(anim.headYaw, Math.max(-1.1, Math.min(1.1, toLook)) * (d.lie > 0.5 ? 0.6 : 1), 6, step);
    anim.headPitch = damp(anim.headPitch, pitch, 8, step);
    anim.headTilt = damp(anim.headTilt, tilt, 7, step);
    anim.crouch = damp(anim.crouch, crouch, 8, step);
    anim.hop = hop;
    anim.heart = brain.heart;
    anim.faceYaw = Math.atan2(camera.position.x - d.x, camera.position.z - d.z);
    if (m) poseDogModel(m, d, anim, dogMoved, step);
    else poseDog(rig.uniforms.uParts.value, d, anim);
  });

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return;
    e.stopPropagation();
    onTap();
  };

  return (
    <>
      <primitive object={rig.mesh} />
      {model && <primitive object={model.root} />}
      <mesh ref={tapRef} visible={false} position={[brain.pose.x, 0.35, brain.pose.z]} onClick={tap}>
        <boxGeometry args={[0.5, 0.7, 0.8]} />
      </mesh>
    </>
  );
};
