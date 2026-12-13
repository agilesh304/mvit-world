import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { StaticCollider } from 'bvhecctrl';
import { sfx } from '../../core/audio/sfx';
import { livePlayer } from '../../core/controller/livePlayer';
import { useCopy } from '../../core/copy/VibeContext';
import { DetailZone, detailView, tagZone, type ZoneSpec } from '../../core/perf/detailZones';
import { SHADOW_LAYER, requestShadowRedraw } from '../../core/scene/shadowCasters';
import type { CampusAnchors } from '../../core/world/anchors';
import { createSurfaceMaterial, sharedUniforms } from '../../core/world/materials';
import type { SeasonPlugin } from '../types';
import { createDecorGeometry } from './decor';
import { createFairyLights, fairyBulbs } from './lights';
import { LANTERNS, TREE, TREE_TAP_DISTANCE } from './site';

/**
 * Decor and lights are campus-wide, so they are drawn whenever the campus core is in reach, and always from the drone: the festive
 * glow is the point of an aerial picture (perf/detailZones.ts). Two draw calls in view, one in the shadow pass (the tree)
 */
export const CHRISTMAS_ZONE: ZoneSpec = { x: 12, y: 6, z: -4, radius: 45, reach: [150, 105], skyline: true };
/** Around the tree: its name, the passing chime and the tap */
const TREE_ZONE: ZoneSpec = { x: TREE.x, y: 3, z: TREE.z, radius: 2, reach: 14 };
/** A tap keeps every bulb on for this long, by day too */
const BOOST_SECONDS = 9;
const WISH_SECONDS = 4.2;

export function createChristmasMeshes(anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>): { decor: THREE.Mesh; lights: THREE.InstancedMesh } {
  const decor = new THREE.Mesh(createDecorGeometry(), createSurfaceMaterial(false));
  decor.name = 'christmas-decor';
  decor.matrixAutoUpdate = false;
  decor.castShadow = true;
  decor.receiveShadow = true;
  decor.layers.enable(SHADOW_LAYER); // the tree casts on the plaza: the one extra call of the shadow pass
  const lights = createFairyLights(fairyBulbs(anchors));
  lights.matrixAutoUpdate = false;
  return { decor: tagZone(decor, CHRISTMAS_ZONE), lights: tagZone(lights, CHRISTMAS_ZONE) };
}

const ChristmasCampus: React.FC<{ anchors: CampusAnchors }> = ({ anchors }) => {
  const copy = useCopy();
  const { decor, lights } = useMemo(() => createChristmasMeshes(anchors), [anchors]);
  const campus = useMemo(() => new DetailZone(CHRISTMAS_ZONE), []);
  const tree = useMemo(() => new DetailZone(TREE_ZONE), []);
  const [near, setNear] = useState(false);
  const [wish, setWish] = useState<number | null>(null);
  const state = useRef({ near: false, chimed: false, boost: 0, wishes: 0, wishUntil: 0 });
  const uniforms = (lights.material as THREE.ShaderMaterial).uniforms;

  useEffect(() => {
    requestShadowRedraw(); // the cached map has no tree yet
    return () => {
      decor.geometry.dispose();
      (decor.material as THREE.Material).dispose();
      lights.geometry.dispose();
      (lights.material as THREE.Material).dispose();
      lights.dispose();
      requestShadowRedraw();
    };
  }, [decor, lights]);

  useFrame((_, delta) => {
    const s = state.current;
    decor.visible = lights.visible = campus.update().drawn;
    // the tap's boost fades out over its last two seconds
    s.boost = Math.max(0, s.boost - delta);
    uniforms.uBoost.value = Math.min(1, s.boost / 2);
    if (s.wishUntil && sharedUniforms.uTime.value > s.wishUntil) {
      s.wishUntil = 0;
      setWish(null);
    }
    // the name over the tree, and one soft bell as you walk up after dark
    const now = tree.update().drawn && !detailView.drone; // no name tag over the aerial picture
    if (now !== s.near) {
      s.near = now;
      setNear(now);
    }
    const toTree = Math.hypot(livePlayer.x - TREE.x, livePlayer.z - TREE.z);
    if (toTree > 16) s.chimed = false;
    else if (!s.chimed && toTree < 9 && sharedUniforms.uNight.value > 0.3) {
      s.chimed = true;
      sfx.chime(1);
    }
  });

  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TREE_TAP_DISTANCE) return; // a drag, or a tap from too far
    e.stopPropagation();
    const s = state.current;
    uniforms.uWave.value = sharedUniforms.uTime.value;
    (uniforms.uWaveAt.value as THREE.Vector3).copy(e.point);
    s.boost = BOOST_SECONDS;
    sfx.chime(5);
    sfx.buzz(18);
    s.wishUntil = sharedUniforms.uTime.value + WISH_SECONDS;
    setWish(s.wishes++ % copy.festive.wishes.length);
  };

  const courtyard = LANTERNS.find((l) => l.id === 'courtyard')!;
  const { collider: C } = TREE;
  return (
    <group>
      <primitive object={decor} onClick={tap} />
      <primitive object={lights} />
      <StaticCollider bvhName="christmas-tree">
        <mesh visible={false} position={[TREE.x, (C.y0 + C.y1) / 2, TREE.z]}>
          <cylinderGeometry args={[C.r, C.r, C.y1 - C.y0, 10]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      <StaticCollider bvhName="christmas-courtyard-star">
        <mesh visible={false} position={[courtyard.at[0], 1, courtyard.at[2]]} rotation={[0, courtyard.rotationY, 0]}>
          <boxGeometry args={[1.3, 2, 0.6]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      {(near || wish !== null) && (
        <Html center position={[TREE.x, TREE.starY + 0.9, TREE.z]} zIndexRange={[9, 0]} pointerEvents="none">
          <span className="name-plate">{wish !== null ? copy.festive.wishes[wish] : `${copy.festive.tree} · ${copy.festive.treeHint}`}</span>
        </Html>
      )}
    </group>
  );
};

export const christmasSeason: SeasonPlugin = {
  id: 'christmas',
  label: 'Pondicherry Christmas',
  PropsLayer: ChristmasCampus,
};
