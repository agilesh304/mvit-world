import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { StaticCollider } from 'bvhecctrl';
import { useCopy } from '../../core/copy/VibeContext';
import { BVH_OPTIONS } from '../../core/world/bvhOptions';
import { standSolids } from '../../core/world/extraSolids';
import { createSurfaceMaterial } from '../../core/world/materials';
import { seasonModes } from '../calendar';
import { STAR_SITE, createStarGeometry, isStarUp } from './star';

const LABEL_DISTANCE = 11;

/** A hint of the Christmas season: one prop, one draw call, no change to the courtyard itself */
const CourtyardStar: React.FC<{ highDetail: boolean }> = ({ highDetail }) => {
  const copy = useCopy();
  const geometry = useMemo(createStarGeometry, []);
  const material = useMemo(() => createSurfaceMaterial(highDetail), [highDetail]); // the campus's tier: one compiled building shader
  const [near, setNear] = useState(false);
  const wasNear = useRef(false);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useFrame(({ camera }) => {
    const now = Math.hypot(camera.position.x - STAR_SITE.x, camera.position.z - STAR_SITE.z) < LABEL_DISTANCE;
    if (now !== wasNear.current) {
      wasNear.current = now;
      setNear(now);
    }
  });
  // whatever drives about the campus stops at it too
  useEffect(() => {
    const [c, s] = [Math.cos(STAR_SITE.rotationY) * 0.4, Math.sin(STAR_SITE.rotationY) * 0.4];
    return standSolids([{ x: STAR_SITE.x + c, z: STAR_SITE.z - s, r: 0.35 }, { x: STAR_SITE.x - c, z: STAR_SITE.z + s, r: 0.35 }]);
  }, []);

  return (
    <group>
      <mesh name="courtyard-star" geometry={geometry} material={material} />
      <StaticCollider BVHOptions={BVH_OPTIONS} bvhName="courtyard-star">
        <mesh visible={false} position={[STAR_SITE.x, 1, STAR_SITE.z]} rotation={[0, STAR_SITE.rotationY, 0]}>
          <boxGeometry args={[1.3, 2, 0.6]} />
          <meshBasicMaterial />
        </mesh>
      </StaticCollider>
      {near && (
        <Html center position={[STAR_SITE.x, 2.35, STAR_SITE.z]} zIndexRange={[9, 0]} pointerEvents="none">
          <span className="name-plate">{copy.festive.star}</span>
        </Html>
      )}
    </group>
  );
};

export const SeasonTeaser: React.FC<{ highDetail?: boolean }> = ({ highDetail = false }) => 
  isStarUp() && seasonModes.get().christmas !== 'off' ? <CourtyardStar highDetail={highDetail} /> : null;
