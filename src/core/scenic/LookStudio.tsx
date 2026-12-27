import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useEcctrlStore } from 'bvhecctrl';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { clampToCanopies } from '../controller/canopyCamera';
import { liveBody } from '../presence/flair';
import { livePlayer } from '../controller/livePlayer';
import { liveCanopies } from '../world/foliage';
import { BODY_AIM, CLOSE_UP, STUDIO_NEAREST, lookStage, studioFrame } from './lookStage';

const TURN = { touch: 0.011, mouse: 0.008 };
/** The bearings tried round the player for one with room for the lens */
const TRIES = 16;
const GAP = 0.3;

const _ray = new THREE.Raycaster();
const _from = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);
const _q = new THREE.Quaternion();

/** How far the lens can stand from the player's chest along a bearing, short of walls and leaves */
function room(yaw: number, want: number): number {
  _from.set(livePlayer.x, livePlayer.y + 0.25, livePlayer.z);
  _dir.set(Math.sin(yaw), 0.06, Math.cos(yaw)).normalize();
  _ray.set(_from, _dir);
  _ray.far = want + GAP;
  const wall = _ray.intersectObjects(useEcctrlStore.getState().colliderMeshesArray, false)[0]?.distance ?? Infinity;
  return Math.max(0, clampToCanopies(_from, _dir, Math.min(want, wall - GAP), liveCanopies, true));
}

/**
 * The look editor's camera: it stands in front of the player where there is room, the body turned to it, and a finger that drags the picture
 * walks it round them. No canvas and no copy of the character: what is dressed is the player on campus
 */
export const LookStudio: React.FC = () => {
  const { gl } = useThree();
  const s = useRef({ turn: 0, shown: 0, free: 0, close: 0 });
  const shot = useMemo<CameraShot>(() => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 40, showsPlayer: true }), []);

  useEffect(() => {
    // the way the player faces if the lens fits there, else the bearing nearest to it that has the room
    const want = 3.6;
    let best = liveBody.yaw;
    let most = -1;
    for (let i = 0; i < TRIES; i++) {
      const yaw = liveBody.yaw + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2) / TRIES;
      const free = room(yaw, want);
      if (free > most + 0.25) {
        most = free;
        best = yaw;
      }
      if (most >= want - 0.05) break;
    }
    lookStage.yaw = Number.isFinite(best) ? best : 0;
    lookStage.on = true;
    s.current = { turn: 0, shown: 0, free: Math.max(STUDIO_NEAREST, most), close: 0 };
    return () => {
      lookStage.on = false;
      cameraShot.current = null;
    };
  }, []);

  useEffect(() => {
    const dom = gl.domElement;
    let finger: number | null = null;
    let x = 0;
    const down = (e: PointerEvent) => {
      if (finger !== null) return;
      finger = e.pointerId;
      x = e.clientX;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      s.current.turn -= (e.clientX - x) * (e.pointerType === 'touch' ? TURN.touch : TURN.mouse);
      x = e.clientX;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === finger) finger = null;
    };
    dom.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      dom.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [gl]);

  useFrame(({ size }, delta) => {
    const dt = Math.min(0.05, Number.isFinite(delta) ? delta : 0);
    const st = s.current;
    const aspect = size.width / Math.max(1, size.height);
    const f = studioFrame(aspect);
    st.shown += (st.turn - st.shown) * (1 - Math.exp(-12 * dt));
    const yaw = lookStage.yaw + st.shown;
    const free = Math.max(STUDIO_NEAREST, room(yaw, f.distance));
    st.free += (free - st.free) * (1 - Math.exp(-(free < st.free ? 14 : 4) * dt));
    // nearer than it would like to be, the lens is wider, so the body keeps its size in the picture
    st.close += ((lookStage.close ? 1 : 0) - st.close) * (1 - Math.exp(-7 * dt));
    const half = Math.min(1.05, Math.tan((f.fov * Math.PI) / 360) * (f.distance / st.free)) * (1 - (1 - CLOSE_UP.zoom) * st.close);
    const lift = (CLOSE_UP.aim - BODY_AIM) * st.close;
    const feet = livePlayer.y - 0.825;
    shot.position.set(livePlayer.x + Math.sin(yaw) * st.free, feet + 0.98 + lift, livePlayer.z + Math.cos(yaw) * st.free);
    _from.set(livePlayer.x, feet + BODY_AIM + lift, livePlayer.z);
    _m.lookAt(shot.position, _from, _up);
    shot.quaternion.setFromRotationMatrix(_m);
    // the body aside of the middle, off the sheet: the lens turns the other way
    shot.quaternion.multiply(_q.setFromAxisAngle(_up, Math.atan(f.right * half * aspect))).multiply(_q.setFromAxisAngle(_right, -Math.atan(f.up * half)));
    shot.fov = (Math.atan(half) * 360) / Math.PI;
    cameraShot.current = shot;
  });
  return null;
};
export default LookStudio;
