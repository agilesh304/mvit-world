import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { NEWS_STANDS, STAND_POSTER } from './newsStands';
import { NEWS_SHEET, getNewsTexture } from './textures';
import { selfieHidesOverlays } from '../selfie/selfie';

/** clear of the headline board, also at its largest */
const FLAG_HEIGHT = STAND_POSTER.y1 + 0.44;
/** Past this the flag is a speck and the stand cannot be tapped by accident */
const FLAG_DISTANCE = 70;
const TAP_DISTANCE = 18;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

export const FLAG_SIZE: [number, number] = [1.3, 0.325];

/** One instanced quad per stand: the NEW EDITION flags together are one draw call */
export function createNewsFlags(): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(...FLAG_SIZE);
  const uv = geometry.attributes.uv;
  const [u0, v0, u1, v1] = NEWS_SHEET.flag;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  const material = new THREE.MeshBasicMaterial({ map: getNewsTexture(), transparent: true, alphaTest: 0.5, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, NEWS_STANDS.length);
  mesh.name = 'news-flags';
  mesh.frustumCulled = false;
  return mesh;
}

/** Turns the flags to the camera and lets them breathe. `still` is for visitors who prefer less motion */
export function poseNewsFlags(mesh: THREE.InstancedMesh, camera: THREE.Camera, time: number, still: boolean): void {
  _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  NEWS_STANDS.forEach(({ position: [x, y, z], rotationY, wallBehind, flagMax = 2 }, i) => {
    const wave = still ? 0 : Math.sin(time * 3 + i * 2);
    _p.set(x, y + FLAG_HEIGHT + wave * 0.05, z);
    const d = camera.position.distanceTo(_p);
    // Grows a little with distance, so it can be read across a plaza
    const size = d > FLAG_DISTANCE ? 0 : THREE.MathUtils.clamp(d / 13, 0.85, flagMax) * (1 + wave * 0.06);
    if (wallBehind !== undefined) {
      // Seen from along the wall, the flag turns its edge towards it: move it out by as much as it reaches back
      const [nx, nz] = [Math.sin(rotationY), Math.cos(rotationY)];
      const back = (size / 2) * (FLAG_SIZE[0] * Math.abs(_right.x * nx + _right.z * nz) + FLAG_SIZE[1] * Math.abs(_up.x * nx + _up.z * nz));
      const out = Math.max(0, back + 0.06 - wallBehind);
      _p.x += nx * out;
      _p.z += nz * out;
    }
    mesh.setMatrixAt(i, _m.compose(_p, camera.quaternion, _s.setScalar(size)));
  });
  mesh.instanceMatrix.needsUpdate = true;
}

interface NewsStandLayerProps {
  unread: boolean;
  onOpen: () => void;
}

/** The moving part of the stands. The racks themselves belong to the static campus (build/newsStands.ts) */
export const NewsStandLayer: React.FC<NewsStandLayerProps> = ({ unread, onOpen }) => {
  const flags = useMemo(createNewsFlags, []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(
    () => () => {
      flags.geometry.dispose();
      (flags.material as THREE.Material).dispose();
      flags.dispose();
    },
    [flags]
  );

  useFrame(({ clock, camera }) => {
    flags.visible = unread && !selfieHidesOverlays();
    if (flags.visible) poseNewsFlags(flags, camera, clock.elapsedTime, still);
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag that ended here, or a stand across the campus
    e.stopPropagation();
    onOpen();
  };

  return (
    <group>
      <primitive object={flags} visible={unread} />
      {NEWS_STANDS.map(({ id, position: [x, y, z], rotationY }) => (
        // Tap targets: never drawn, a little larger than the rack and tall enough to include the flag
        <mesh key={id} visible={false} position={[x, y + 1.6, z]} rotation={[0, rotationY, 0]} onClick={onClick}>
          <boxGeometry args={[1.3, 3.2, 0.8]} />
        </mesh>
      ))}
    </group>
  );
};
