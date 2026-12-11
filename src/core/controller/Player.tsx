import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import BVHEcctrl, {
  characterStatus,
  useEcctrlStore,
  type BVHEcctrlApi,
} from 'bvhecctrl';
import { StudentAvatar } from '../characters/AvatarKit';
import { mobileControlState } from './MobileControls';
import { PLAYER_SPAWN, WORLD_BOUNDS } from '../world/layout';
import { liveCanopies } from '../world/foliage';
import { MIN_CAMERA_DISTANCE, clampToCanopies, duckBelowCanopies } from './canopyCamera';
import type { CampusNPC } from '../npcs/mockRoster';

export interface TeleportCommand {
  position: [number, number, number];
  yaw: number;
  nonce: number;
}

interface PlayerProps {
  accentColor: string;
  spawned: boolean;
  teleportCmd: TeleportCommand | null;
  /** Last known position: the player resumes here if the Canvas has to be remounted */
  resumePositionRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  onNearestNpcChange: (npc: CampusNPC | null) => void;
  onPlayerMove?: (x: number, y: number, z: number, headingDeg: number) => void;
}

/** Far enough back on arrival to take in the gate, the sign and the rotunda */
const SPAWN_CAMERA_DISTANCE = 10.5;
const TELEPORT_CAMERA_DISTANCE = 8.5;

const _desiredCamPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _camRaycaster = new THREE.Raycaster();
const _overRay = new THREE.Vector3();
const _overOrigin = new THREE.Vector3();

const isFiniteVec3 = (v: THREE.Vector3) =>
  Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

export const Player: React.FC<PlayerProps> = ({
  accentColor,
  spawned,
  teleportCmd,
  resumePositionRef,
  liveNpcPositionsRef,
  onNearestNpcChange,
  onPlayerMove,
}) => {
  const hasColliders = useEcctrlStore((s) => s.colliderMeshesArray.length > 0);
  const ecctrlRef = useRef<BVHEcctrlApi | null>(null);
  const isMovingRef = useRef(false);
  const isRunningRef = useRef(false);

  const { camera, gl } = useThree();
  const camYaw = useRef<number>(PLAYER_SPAWN.yaw);
  const camPitch = useRef<number>(0.14);
  const camDist = useRef<number>(SPAWN_CAMERA_DISTANCE);
  const startPosition = useRef<[number, number, number]>([
    resumePositionRef.current.x,
    resumePositionRef.current.y,
    resumePositionRef.current.z,
  ]);
  const smoothTarget = useRef(new THREE.Vector3(...startPosition.current));
  const lookY = useRef(2.75);
  const isDragging = useRef(false);
  const cameraPointerIdRef = useRef<number | null>(null);
  const lastPointer = useRef({ x: 0, y: 0 });
  const lastNearestId = useRef<string | null>(null);
  const uiTickAccum = useRef(0);

  // Pointer orbit & scroll zoom on WebGL canvas (strict pointerId isolation from mobile UI controls)
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-control="true"], button, input')) return;
      if (cameraPointerIdRef.current !== null) return;
      cameraPointerIdRef.current = e.pointerId;
      isDragging.current = true;
      lastPointer.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging.current || e.pointerId !== cameraPointerIdRef.current) return;
      const dx = e.clientX - lastPointer.current.x;
      const dy = e.clientY - lastPointer.current.y;
      lastPointer.current = { x: e.clientX, y: e.clientY };
      camYaw.current -= dx * 0.0065;
      camPitch.current = THREE.MathUtils.clamp(camPitch.current + dy * 0.005, 0.1, 1.34);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== cameraPointerIdRef.current) return;
      cameraPointerIdRef.current = null;
      isDragging.current = false;
    };
    const onWheel = (e: WheelEvent) => {
      camDist.current = THREE.MathUtils.clamp(camDist.current + e.deltaY * 0.02, 5.2, 115.0);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl.domElement]);

  // Arrive with your back to the camera, looking at the campus
  useEffect(() => {
    ecctrlRef.current?.model?.rotation.set(0, PLAYER_SPAWN.yaw + Math.PI, 0);
  }, [hasColliders]);

  // Instant travel from the campus map
  useEffect(() => {
    if (!teleportCmd || !ecctrlRef.current?.group) return;
    ecctrlRef.current.group.position.set(...teleportCmd.position);
    ecctrlRef.current.resetLinVel();
    smoothTarget.current.set(...teleportCmd.position);
    camYaw.current = teleportCmd.yaw;
    ecctrlRef.current.model?.rotation.set(0, teleportCmd.yaw + Math.PI, 0); // back to the camera
    camPitch.current = 0.16;
    camDist.current = TELEPORT_CAMERA_DISTANCE;
  }, [teleportCmd]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const group = ecctrlRef.current?.group;
    const pos = group ? group.position : smoothTarget.current;

    // Soft safety clamp within campus perimeter
    if (group) {
      if (
        pos.x < WORLD_BOUNDS.minX + 1.2 ||
        pos.x > WORLD_BOUNDS.maxX - 1.2 ||
        pos.z < WORLD_BOUNDS.minZ + 1.2 ||
        pos.z > WORLD_BOUNDS.maxZ - 1.2 ||
        pos.y < -3
      ) {
        pos.x = THREE.MathUtils.clamp(pos.x, WORLD_BOUNDS.minX + 1.5, WORLD_BOUNDS.maxX - 1.5);
        pos.z = THREE.MathUtils.clamp(pos.z, WORLD_BOUNDS.minZ + 1.5, WORLD_BOUNDS.maxZ - 1.5);
        if (pos.y < -3) {
          pos.set(...PLAYER_SPAWN.position);
          ecctrlRef.current?.resetLinVel();
        }
      }
    }

    // Smooth third-person follow camera with BVH wall collision when in street-level range
    // (one NaN would otherwise stick in these lerped values forever and blank the view)
    if (!Number.isFinite(camDist.current)) camDist.current = SPAWN_CAMERA_DISTANCE;
    if (isFiniteVec3(pos)) smoothTarget.current.lerp(pos, 1 - Math.exp(-12 * dt));
    if (!isFiniteVec3(smoothTarget.current)) smoothTarget.current.set(...PLAYER_SPAWN.position);
    const horizDist = Math.cos(camPitch.current) * camDist.current;
    const vertDist = Math.sin(camPitch.current) * camDist.current + 1.5;

    _desiredCamPos.set(
      smoothTarget.current.x + Math.sin(camYaw.current) * horizDist,
      smoothTarget.current.y + vertDist,
      smoothTarget.current.z + Math.cos(camYaw.current) * horizDist
    );

    _rayOrigin.set(smoothTarget.current.x, smoothTarget.current.y + 1.15, smoothTarget.current.z);
    _rayDir.subVectors(_desiredCamPos, _rayOrigin);
    const targetLen = _rayDir.length();
    let pulledIn = false;
    let ducked = false;
    if (targetLen > 0.1) {
      _rayDir.divideScalar(targetLen);
      const streetLevel = camDist.current < 28 && _desiredCamPos.y < 18;
      let clampedDist = targetLen;
      let hitDist = Infinity;

      // 1. BVH wall & gate beam collision pullback (0.55m safety standoff)
      if (streetLevel) {
        _camRaycaster.set(_rayOrigin, _rayDir);
        _camRaycaster.far = targetLen;
        const colliders = useEcctrlStore.getState().colliderMeshesArray;
        const hits = _camRaycaster.intersectObjects(colliders, false);
        if (hits.length > 0) hitDist = hits[0].distance;
        if (hitDist < clampedDist) {
          clampedDist = Math.max(MIN_CAMERA_DISTANCE, hits[0].distance - 0.55);
        }
      }

      // 1b. Something overhead (the gate lintel) hides the view although the player is visible: look in from under it
      if (streetLevel && hitDist === Infinity) {
        _overOrigin.copy(_rayOrigin);
        _overOrigin.y += 1.0;
        _overRay.copy(_desiredCamPos).sub(_overOrigin);
        _overRay.y += 1.0;
        const len = _overRay.length();
        _camRaycaster.set(_overOrigin, _overRay.divideScalar(len));
        _camRaycaster.far = len;
        ducked = _camRaycaster.intersectObjects(useEcctrlStore.getState().colliderMeshesArray, false).length > 0;
      }

      // 2. Tree canopies & trunks (containment is checked at every zoom level)
      clampedDist = clampToCanopies(_rayOrigin, _rayDir, clampedDist, liveCanopies, streetLevel);

      if (Number.isFinite(clampedDist) && clampedDist < targetLen) {
        pulledIn = true;
        _desiredCamPos.copy(_rayOrigin).addScaledVector(_rayDir, clampedDist);
        _desiredCamPos.y = duckBelowCanopies(_desiredCamPos, liveCanopies, smoothTarget.current.y + 0.3);
      }
    }

    if (ducked) _desiredCamPos.y = Math.min(_desiredCamPos.y, _rayOrigin.y + 0.35);

    if (isFiniteVec3(_desiredCamPos)) {
      if (isFiniteVec3(camera.position)) {
        // Move in quickly when something blocks the view, ease out gently afterwards
        camera.position.lerp(_desiredCamPos, 1 - Math.exp(-(pulledIn ? 26 : 14) * dt));
        // The smoothed position can still sweep through leaves on its way: never render a frame from in there
        for (const c of liveCanopies) {
          if (Math.hypot(camera.position.x - c.x, camera.position.y - c.y, camera.position.z - c.z) < c.r) {
            camera.position.copy(_desiredCamPos);
            break;
          }
        }
      } else {
        camera.position.copy(_desiredCamPos);
      }
    }
    // Aim above the head for a wide view of the buildings, but level out when something has pushed the camera close in
    const reach = Math.hypot(_desiredCamPos.x - smoothTarget.current.x, _desiredCamPos.z - smoothTarget.current.z);
    const lookGoal = ducked || camDist.current > 24 ? 1.05 : THREE.MathUtils.lerp(1.05, 2.75, THREE.MathUtils.smoothstep(reach, 2.5, 7));
    lookY.current += (lookGoal - lookY.current) * (1 - Math.exp(-6 * dt));
    _lookTarget.set(smoothTarget.current.x, smoothTarget.current.y + lookY.current, smoothTarget.current.z);
    camera.lookAt(_lookTarget);

    // Drive BVHEcctrl from custom pointer-captured mobile joystick & jump button
    ecctrlRef.current?.setMovement({
      joystick: { x: mobileControlState.joyX, y: mobileControlState.joyY },
      run: mobileControlState.run,
      jump: mobileControlState.jump,
    });

    // Subtle walk/run leg & arm stride animation state
    const status = characterStatus.animationStatus;
    isMovingRef.current = status === 'WALK' || status === 'RUN';
    isRunningRef.current = status === 'RUN';

    // Throttled UI state sync (~10 Hz) for HUD district, compass, and nearest NPC
    uiTickAccum.current += dt;
    if (uiTickAccum.current >= 0.1) {
      uiTickAccum.current = 0;

      const headingDeg = ((THREE.MathUtils.radToDeg(camYaw.current) % 360) + 360) % 360;
      onPlayerMove?.(pos.x, pos.y, pos.z, headingDeg);

      let nearest: CampusNPC | null = null;
      let nearestDist = 4.6;
      for (const item of liveNpcPositionsRef.current) {
        const d = Math.hypot(item.x - pos.x, item.z - pos.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = item.npc;
        }
      }
      const nextId = nearest?.id ?? null;
      if (nextId !== lastNearestId.current) {
        lastNearestId.current = nextId;
        onNearestNpcChange(nearest);
      }
    }
  });

  if (!hasColliders) return null;

  return (
    <BVHEcctrl
      ref={ecctrlRef}
      position={startPosition.current}
      paused={!spawned}
      delay={0.1}
      colliderCapsuleArgs={[0.32, 0.65, 4, 8]}
      floatHeight={0.18}
      maxWalkSpeed={5.6}
      maxRunSpeed={10.2}
      jumpVel={5.4}
      turnSpeed={14}
    >
      <StudentAvatar
        accentColor={accentColor}
        isMovingRef={isMovingRef}
        isRunningRef={isRunningRef}
      />
    </BVHEcctrl>
  );
};
