import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { cameraShot, type CameraShot } from '../controller/cameraShot';
import { seatShot, type Seat } from '../world/seats';
import { selfieOn } from '../selfie/selfie';

/** How far you can look around from the curated view, in radians */
const ROOM = { yaw: 0.5, pitch: 0.22 };
const LOOK = { touch: 0.0042, mouse: 0.0028 };
/** The picture breathes a little, so that it never looks like a photograph */
const DRIFT = { yaw: 0.012, pitch: 0.006 };

const _yaw = new THREE.Quaternion();
const _pitch = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

/** The camera of a bench: glides to the view chosen for it, then drifts, and follows a finger that wants to look around */
export const SeatScene: React.FC<{ seat: Seat }> = ({ seat }) => {
  const { gl, size } = useThree();
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const base = useMemo(() => seatShot(seat, size.width / Math.max(1, size.height)), [seat, size.width, size.height]);
  const live = useMemo<CameraShot>(() => ({ ...base, position: base.position.clone(), quaternion: base.quaternion.clone() }), [base]);
  const look = useRef({ yaw: 0, pitch: 0, time: 0 });

  useEffect(() => {
    look.current.yaw = look.current.pitch = look.current.time = 0;
    return () => {
      cameraShot.current = null;
    };
  }, [seat]);

  useEffect(() => {
    const dom = gl.domElement;
    let finger: number | null = null;
    let [x, y] = [0, 0];
    const onDown = (e: PointerEvent) => {
      if (finger !== null) return;
      finger = e.pointerId;
      [x, y] = [e.clientX, e.clientY];
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== finger) return;
      const k = e.pointerType === 'touch' ? LOOK.touch : LOOK.mouse;
      const l = look.current;
      l.yaw = THREE.MathUtils.clamp(l.yaw - (e.clientX - x) * k, -ROOM.yaw, ROOM.yaw);
      l.pitch = THREE.MathUtils.clamp(l.pitch - (e.clientY - y) * k * 0.77, -ROOM.pitch, ROOM.pitch);
      [x, y] = [e.clientX, e.clientY];
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === finger) finger = null;
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const l = look.current;
    if (!still) l.time += Math.min(0.05, Number.isFinite(delta) ? delta : 0);
    _yaw.setFromAxisAngle(UP, l.yaw + Math.sin(l.time * 0.23) * DRIFT.yaw);
    _pitch.setFromAxisAngle(RIGHT, l.pitch + Math.sin(l.time * 0.31) * DRIFT.pitch);
    live.quaternion.copy(base.quaternion).premultiply(_yaw).multiply(_pitch);
    // a selfie from the seat (Sheru Bhai's sofa) has the camera while the phone is out; the bench's picture comes back after
    cameraShot.current = selfieOn.get() ? null : live;
  });

  return null;
};
