import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { livePlayer } from '../controller/livePlayer';
import { crowd } from '../presence/campusNet';
import { BIKE, BIKE_RETURN, BIKE_STAND, RIDER, bikeLive, paintOf, standBike } from './bicycle';
import { BIKE_MAX, createBikeMesh, placeBike } from './bikeMesh';

interface BikeLayerProps {
  /** Full detail's rounder wheels */
  high: boolean;
  /** the player's cycle went back to the stand (left far behind): App says so */
  onBack: () => void;
}

/**
 * Every cycle on the campus (world/bicycle.ts), in one instanced mesh (bikeMesh.ts), one draw call: the West Parking stand's (less the one
 * the player took), the player's own (under them, or where they left it), and the other students' (under them while they ride, or where
 * they got off). Placed every frame
 */
export const BikeLayer: React.FC<BikeLayerProps> = ({ high, onBack }) => {
  const bikes = useMemo(() => createBikeMesh(high), [high]);
  useEffect(
    () => () => {
      bikes.mesh.geometry.dispose();
      (bikes.mesh.material as THREE.Material).dispose();
    },
    [bikes]
  );
  const cb = React.useRef(onBack);
  cb.current = onBack;

  useFrame(() => {
    let n = 0;
    const lean = BIKE.parkedLean;
    // the stand: three side by side, leaning on their side stands
    for (let i = 0; i < BIKE_STAND.count; i++) {
      if (i === bikeLive.bike) continue;
      const s = standBike(i);
      placeBike(bikes, n++, s.x, 0, s.z, s.yaw, lean, 0, 0, 0, 1, i);
    }
    // the player's own: ridden (Player writes its pose), or left standing; left too far behind, it is back on the stand
    if (bikeLive.bike >= 0) {
      const p = bikeLive.pose;
      if (!bikeLive.on && Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) > BIKE_RETURN) {
        bikeLive.bike = -1;
        cb.current();
      } else {
        const r = bikeLive.ride;
        placeBike(bikes, n++, p.x, p.y, p.z, p.yaw, bikeLive.on ? bikeLive.roll : lean, r.steer, r.wheel, r.crank, bikeLive.on ? 0 : 1, bikeLive.bike);
      }
    }
    // the others: under them while they ride (a bike's length ahead of the hips), or where they got off
    for (const p of crowd.people.values()) {
      if (n >= BIKE_MAX) break;
      if (!p.placed || p.away) continue;
      if (p.ride) {
        const r = p.rideParts;
        placeBike(bikes, n++, p.x + Math.sin(p.yaw) * RIDER.back, p.y, p.z + Math.cos(p.yaw) * RIDER.back, p.yaw, 0, r.steer, r.wheel, r.crank, 0, paintOf(p.id));
      } else if (p.parked) placeBike(bikes, n++, p.parked.x, p.y, p.parked.z, p.parked.yaw, lean, 0, 0, 0, 1, paintOf(p.id));
    }
    bikes.mesh.count = n;
    bikes.mesh.instanceMatrix.needsUpdate = true;
    bikes.ride.needsUpdate = true;
    bikes.paint.needsUpdate = true;
  });

  return <primitive object={bikes.mesh} />;
};
