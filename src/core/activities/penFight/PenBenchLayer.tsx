import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { DetailZone, tagZone } from '../../perf/detailZones';
import { PEN_BENCH } from '../../world/penBench';
import { createRestingPens, penMaterial } from './penMesh';

const TAP_DISTANCE = 16;
/** A pen is a few pixels long from here */
const SEE_DISTANCE = 24;

export function createRestingPenMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(createRestingPens(), penMaterial());
  mesh.name = 'resting-pens';
  mesh.position.set(PEN_BENCH.x, PEN_BENCH.y, PEN_BENCH.z);
  mesh.rotation.y = PEN_BENCH.rotationY;
  return tagZone(mesh, { x: PEN_BENCH.x, y: PEN_BENCH.y, z: PEN_BENCH.z, radius: 0.6, reach: SEE_DISTANCE });
}

/** Between matches: pens left lying on the bench, and a target to tap. The bench itself belongs to the static campus (build/apj.ts) */
export const PenBenchLayer: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const pens = useMemo(createRestingPenMesh, []);
  const zone = useMemo(() => new DetailZone(pens.userData.zone), [pens]);
  useEffect(() => () => pens.geometry.dispose(), [pens]);
  useFrame(() => {
    pens.visible = zone.update().drawn;
  });
  const press = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.distance > TAP_DISTANCE) return; // a camera drag, or a tap from across the lawn
    e.stopPropagation();
    onOpen();
  };
  return (
    <>
      <primitive object={pens} />
      <mesh visible={false} position={[PEN_BENCH.x, PEN_BENCH.ground + 0.4, PEN_BENCH.z]} rotation={[0, PEN_BENCH.rotationY, 0]} onClick={press}>
        <boxGeometry args={[PEN_BENCH.width, 0.8, PEN_BENCH.depth]} />
      </mesh>
    </>
  );
};
