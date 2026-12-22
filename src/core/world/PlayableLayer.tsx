import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useEcctrlStore } from 'bvhecctrl';
import { livePlayer } from '../controller/livePlayer';
import { selfieHidesOverlays } from '../selfie/selfie';
import { createPlayableMesh } from './playableMesh';
import type { Playable } from './playables';

const _ray = new THREE.Raycaster();
const _from = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);

/** The rings on the ground where something can be played (playables.ts), one draw call. `hidden`: an errand, a match or a film has the campus */
export const PlayableLayer: React.FC<{ list: readonly Playable[]; hidden: boolean }> = ({ list, hidden }) => {
  const rings = useMemo(() => createPlayableMesh(list.length), [list]);
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const laid = useRef<unknown>(null);
  useEffect(() => () => rings.dispose(), [rings]);

  useFrame(({ camera, clock }) => {
    rings.mesh.visible = !hidden && !selfieHidesOverlays();
    if (!rings.mesh.visible) return;
    // once the campus is solid: each ring on the floor under its spot
    if (laid.current !== rings) {
      const colliders = useEcctrlStore.getState().colliderMeshesArray;
      if (!colliders.length) return;
      laid.current = rings;
      list.forEach((p, i) => {
        let y = p.y;
        if (y === null) {
          _ray.set(_from.set(p.x, 2.2, p.z), _down);
          _ray.far = 4;
          y = _ray.intersectObjects(colliders, false)[0]?.point.y ?? 0.06;
        }
        rings.place(i, p, y);
      });
    }
    rings.uniforms.uTime.value = still ? 0.6 : clock.elapsedTime % 3600;
    rings.uniforms.uPlayer.value.set(livePlayer.x, livePlayer.y, livePlayer.z);
    rings.uniforms.uEye.value.copy(camera.position);
  });

  return <primitive object={rings.mesh} />;
};
