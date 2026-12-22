import React, { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { DetailZone, tagZone, type ZoneSpec } from '../../core/perf/detailZones';
import type { CampusAnchors } from '../../core/world/anchors';
import { createFairyLights, roofBulbs } from '../christmas/lights';
import type { SeasonPlugin } from '../types';
import { nyMeshYear } from './bridge';
import NewYearLayer from './NewYearLayer';

/** The roof's lights, the year on the Red Tower and the sky over the campus core: Christmas's reach (christmas/index.tsx CHRISTMAS_ZONE) */
const NEW_YEAR_ZONE: ZoneSpec = { x: 12, y: 6, z: -4, radius: 45, reach: [150, 105], skyline: true };

/**
 * The one mesh of the New Year campus (Dec 30 to Jan 2): the string of lights along the Main Block's roof, and in the same draw call the
 * year, the countdown ring, the lanterns, crackers and fireworks. The tree, the paper stars and the sleigh went home with Christmas
 */
export function createNewYearMesh(anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>, highDetail = false, year: number = nyMeshYear()): THREE.InstancedMesh {
  const lights = createFairyLights(roofBulbs(anchors), { fast: !highDetail, year: year || undefined });
  lights.matrixAutoUpdate = false;
  return tagZone(lights, NEW_YEAR_ZONE);
}

const NewYearCampus: React.FC<{ anchors: CampusAnchors; highDetail?: boolean }> = ({ anchors, highDetail = false }) => {
  const lights = useMemo(() => createNewYearMesh(anchors, highDetail), [anchors, highDetail]);
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const campus = useMemo(() => new DetailZone(NEW_YEAR_ZONE), []);
  useEffect(
    () => () => {
      lights.geometry.dispose();
      (lights.material as THREE.Material).dispose();
      lights.dispose();
    },
    [lights]
  );
  useFrame(() => {
    lights.visible = campus.update().drawn;
  });
  return (
    <group>
      <primitive object={lights} />
      <NewYearLayer lights={lights} fast={!highDetail} reducedMotion={calm} />
    </group>
  );
};

export const newYearSeason: SeasonPlugin = {
  id: 'newyear',
  label: 'New Year on campus',
  PropsLayer: NewYearCampus,
};
