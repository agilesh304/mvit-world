import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { NEWS_STANDS, STAND_SIZE } from './newsStands';
import { getNewsTexture } from './textures';

const FLAG_HEIGHT = STAND_SIZE.height + 0.5;
/** Past this the flag is a speck and the stand cannot be tapped by accident */
const FLAG_DISTANCE = 70;
const TAP_DISTANCE = 18;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** One instanced quad per stand: the NEW EDITION flags together are one draw call */
export function createNewsFlags(): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(1.3, 0.325);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.5);
  const material = new THREE.MeshBasicMaterial({ map: getNewsTexture(), transparent: true, alphaTest: 0.5, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geometry, material, NEWS_STANDS.length);
  mesh.name = 'news-flags';
  mesh.frustumCulled = false;
  return mesh;
}

/** Turns the flags to the camera and lets them breathe. `still` is for visitors who prefer less motion */
export function poseNewsFlags(mesh: THREE.InstancedMesh, camera: THREE.Camera, time: number, still: boolean): void {
  NEWS_STANDS.forEach(({ position: [x, y, z] }, i) => {
    const wave = still ? 0 : Math.sin(time * 3 + i * 2);
    _p.set(x, y + FLAG_HEIGHT + wave * 0.05, z);
    const d = camera.position.distanceTo(_p);
    // Grows a little with distance, so it can be read across a plaza
    const size = d > FLAG_DISTANCE ? 0 : THREE.MathUtils.clamp(d / 13, 0.85, 2) * (1 + wave * 0.06);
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
    if (unread) poseNewsFlags(flags, camera, clock.elapsedTime, still);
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
        <mesh key={id} visible={false} position={[x, y + 1.2, z]} rotation={[0, rotationY, 0]} onClick={onClick}>
          <boxGeometry args={[1.2, 2.4, 0.8]} />
        </mesh>
      ))}
    </group>
  );
};
