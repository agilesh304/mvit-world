import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { StaticCollider } from 'bvhecctrl';
import { sfx } from '../../core/audio/sfx';
import { livePlayer } from '../../core/controller/livePlayer';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { selfieOn } from '../../core/selfie/selfie';
import { DetailZone, detailView, tagZone, type ZoneSpec } from '../../core/perf/detailZones';
import { SHADOW_LAYER, requestShadowRedraw } from '../../core/scene/shadowCasters';
import type { CampusAnchors } from '../../core/world/anchors';
import { BVH_OPTIONS } from '../../core/world/bvhOptions';
import { standSolids } from '../../core/world/extraSolids';
import { createSurfaceMaterial, sharedUniforms } from '../../core/world/materials';
import type { SeasonPlugin } from '../types';
import { pongal, pongalPlace } from './bridge';
import { CHEER_SECONDS, pongalLight } from './days';
import { createPongalGeometry } from './decor';
import { AT_POT, BULL, BY_POT, CANE, CANES, NAMED_POT, PLANTAINS, PLANTAIN_R, POT } from './site';
import { BOIL_SECONDS, boilAge, createPongalSteam } from './steam';

/** From the gate's thoranam to the red tower's: drawn from anywhere in the campus's middle, and always from the drone (the kolam is for the sky too) */
export const PONGAL_ZONE: ZoneSpec = { x: 0, y: 2, z: 0, radius: 14.7, reach: [105, 70], skyline: true };

/** After a boil the pot's name stays down this long, seconds: the fortune is read where it would hang */
const FORTUNE_QUIET = 12;

/** Two meshes: everything solid (one call in view, one in the shadow pass) and what moves at the pot (one call, near it only) */
export function createPongalMeshes(highDetail = false): { decor: THREE.Mesh; steam: THREE.InstancedMesh } {
  // the campus's own surface material on the campus's tier: no second building shader to compile
  const decor = new THREE.Mesh(createPongalGeometry(highDetail), createSurfaceMaterial(highDetail));
  decor.name = 'pongal-decor';
  decor.matrixAutoUpdate = false;
  decor.castShadow = true;
  decor.receiveShadow = true;
  decor.layers.enable(SHADOW_LAYER);
  return { decor: tagZone(decor, PONGAL_ZONE), steam: createPongalSteam(highDetail) };
}

const PongalCampus: React.FC<{ anchors: CampusAnchors; highDetail?: boolean }> = ({ highDetail = false }) => {
  const t = useCopy().pongal;
  const { decor, steam } = useMemo(() => createPongalMeshes(highDetail), [highDetail]);
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const campus = useMemo(() => new DetailZone(PONGAL_ZONE), []);
  const pot = useMemo(() => new DetailZone(steam.userData.zone), [steam]);
  const uniforms = (steam.material as THREE.ShaderMaterial).uniforms;
  const boiledAt = useRef(-1e9);
  const [sign, setSign] = useState<'off' | 'name' | 'cheer'>('off');
  const shown = useRef(sign);
  const framing = useStore(selfieOn); // a picture is being framed: no words over it

  useEffect(() => {
    requestShadowRedraw(); // the cached map has none of it yet
    return () => {
      for (const mesh of [decor, steam]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      steam.dispose();
      requestShadowRedraw();
    };
  }, [decor, steam]);
  useEffect(() => {
    uniforms.uCalm.value = calm ? 1 : 0;
  }, [uniforms, calm]);

  useEffect(() => {
    pongal.boil = (quiet = false) => {
      const now = sharedUniforms.uTime.value;
      if (now - boiledAt.current < BOIL_SECONDS * 0.6) return false; // already coming over
      boiledAt.current = now;
      sfx.boil(quiet ? 0.5 : 1);
      if (!quiet) sfx.buzz(24);
      return true;
    };
    return () => {
      pongal.boil = () => false;
      pongalPlace.set('away');
    };
  }, []);

  useFrame(() => {
    decor.visible = campus.update().drawn;
    const near = pot.update().drawn;
    steam.visible = near;
    const age = boilAge(sharedUniforms.uTime.value, boiledAt.current);
    uniforms.uBoil.value = age;
    const quiet = sharedUniforms.uTime.value - boiledAt.current < FORTUNE_QUIET;
    const d = Math.hypot(livePlayer.x - POT.x, livePlayer.z - POT.z);
    pongalPlace.set(livePlayer.y > 3 ? 'away' : d < AT_POT ? 'at' : d < BY_POT ? 'by' : 'away');
    const want = !near || detailView.drone ? 'off' : age >= 0 && age < CHEER_SECONDS ? 'cheer' : d < NAMED_POT && !quiet ? 'name' : 'off';
    if (want !== shown.current) setSign((shown.current = want));
  });
  // whatever drives about the campus stops at them too
  useEffect(() => {
    const [s, c] = [Math.sin(BULL.yaw) * 0.5, Math.cos(BULL.yaw) * 0.5];
    return standSolids([
      { x: POT.x, z: POT.z, r: POT.collider.r },
      ...CANES.map((k) => ({ x: k.x, z: k.z, r: CANE.r + 0.06 })),
      ...PLANTAINS.map(([x, z]) => ({ x, z, r: PLANTAIN_R })),
      { x: BULL.x + s, z: BULL.z + c, r: BULL.half[0] },
      { x: BULL.x - s, z: BULL.z - c, r: BULL.half[0] },
    ]);
  }, []);

  return (
    <group>
      <primitive object={decor} />
      <primitive object={steam} />
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="pongal-pot">
        <mesh visible={false} position={[POT.x, POT.ground + POT.collider.h / 2, POT.z]}>
          <cylinderGeometry args={[POT.collider.r, POT.collider.r, POT.collider.h, 12]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      {CANES.map((c) => (
        <StaticCollider key={c.x} BVHOptions={BVH_OPTIONS} bvhName={`pongal-cane-${c.x < 0 ? 'west' : 'east'}`}>
          <mesh visible={false} position={[c.x, CANE.height / 2, c.z]}>
            <cylinderGeometry args={[CANE.r, CANE.r + 0.06, CANE.height, 8]} />
            <meshBasicMaterial />
          </mesh>
        </StaticCollider>
      ))}
      {PLANTAINS.map(([x, z]) => (
        <StaticCollider key={x} BVHOptions={BVH_OPTIONS} bvhName={`pongal-plantain-${x < 0 ? 'west' : 'east'}`}>
          <mesh visible={false} position={[x, 1.2, z]}>
            <cylinderGeometry args={[PLANTAIN_R, PLANTAIN_R, 2.4, 8]} />
            <meshBasicMaterial />
          </mesh>
        </StaticCollider>
      ))}
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="pongal-bull">
        <mesh visible={false} position={[BULL.x, POT.ground + BULL.h / 2, BULL.z]} rotation={[0, BULL.yaw, 0]}>
          <boxGeometry args={[BULL.half[0] * 2, BULL.h, BULL.half[1] * 2]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      {sign !== 'off' && !framing && (
        <Html center position={[POT.x, POT.ground + (sign === 'cheer' ? 2.35 : 1.95), POT.z]} zIndexRange={[9, 0]} pointerEvents="none">
          <span className={sign === 'cheer' ? 'pongal-cheer' : 'name-plate'}>{sign === 'cheer' ? t.cheer : t.pot}</span>
        </Html>
      )}
    </group>
  );
};

export const pongalSeason: SeasonPlugin = {
  id: 'pongal',
  label: 'Pongal on campus',
  palettePatch: pongalLight,
  PropsLayer: PongalCampus,
};
