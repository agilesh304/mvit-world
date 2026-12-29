import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { livePlayer } from '../controller/livePlayer';
import { crowd } from '../presence/campusNet';
import { overAt, type MountId } from '../ride/drive';
import { HEAD_ON_MOTO } from '../ride/helmet';
import { mountGround, stepMount } from '../ride/mount';
import { BIKE, BIKE_RETURN, MOUNTS, SEATS, bikeLive, kindOf, ownKind, paintOf, standBike } from './bicycle';
import { BIKE_MAX, createBikeMesh, placeBike } from './bikeMesh';
import { MOUNT_MAX, MOUNT_SEEN, SHADE_MAX, createMountMesh, createMountShade, placeMount, placeShade, type MountKind } from './mountMesh';

interface BikeLayerProps {
  /** Full detail's rounder wheels */
  high: boolean;
  shadows: boolean;
  /** what the player rode went back to its stand (left far behind): App says so */
  onBack: (kind: MountId) => void;
}
/** Past this the oval under one is too small to see */
const SHADE_SEEN = 55;
/** On its side: how far over, and lifted by half its width so it lies on the road, not in it */
const LIES = { over: 1.34, up: { cycle: 0.12, scooter: 0.24, auto: 0.5, moto: 0.27 } } as const;

/**
 * Every cycle on the campus (world/bicycle.ts), in one instanced mesh (bikeMesh.ts), one draw call: the West Parking stand's (less the one
 * the player took), the player's own (under them, or where they left it), and the other students' (under them while they ride, or where
 * they got off); and every scooter and auto the same way in another (mountMesh.ts), drawn only near one, as is the oval of shade under each. Placed every frame, after the player's own has
 * been driven (ride/mount.ts), which is done here first thing in the frame: everything that draws, sits on it or follows it sees the same place
 */
export const BikeLayer: React.FC<BikeLayerProps> = ({ high, shadows, onBack }) => {
  const bikes = useMemo(() => createBikeMesh(high), [high]);
  // on Full the motorbikes, richer, are a call of their own; on Fast a call is dearer than the few corners it would save
  const both = useMemo(() => (high ? [createMountMesh(shadows, true, ['scooter', 'auto', 'helmet']), createMountMesh(shadows, true, ['moto'])] : [createMountMesh(shadows, false)]), [shadows, high]);
  useEffect(
    () => () => {
      bikes.mesh.geometry.dispose();
      (bikes.mesh.material as THREE.Material).dispose();
    },
    [bikes]
  );
  useEffect(
    () => () => {
      for (const { mesh } of both) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
    [both]
  );
  const shade = useMemo(() => createMountShade(), []);
  useEffect(
    () => () => {
      shade.geometry.dispose();
      (shade.material as THREE.Material).dispose();
      shade.dispose();
    },
    [shade]
  );
  const cb = React.useRef(onBack);
  cb.current = onBack;

  useFrame((_, delta) => {
    if (!bikeLive.on) return;
    stepMount(Math.min(Number.isFinite(delta) ? delta : 0, 0.05));
    // how it is drawn, until the ride's own scene (its springs) says better
    const { me, body } = bikeLive;
    Object.assign(body, { y: (me.yf + me.yr) / 2, pitch: Math.atan2(me.yr - me.yf, 1.1), roll: -me.lean });
  }, -2);

  useFrame(({ camera }) => {
    let n = 0;
    const m = [0, 0];
    let o = 0;
    const lean = BIKE.parkedLean;
    const under = (kind: MountId, x: number, y: number, z: number, yaw: number, over = 0) => {
      if (o < SHADE_MAX && Math.hypot(x - camera.position.x, z - camera.position.z) < SHADE_SEEN) placeShade(shade, o++, kind, x, y, z, yaw, over);
    };
    const put = (kind: MountKind, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, steer: number, wheel = 0, parked = false) => {
      const w = high && kind === 'moto' ? 1 : 0;
      if (m[w] < MOUNT_MAX && Math.hypot(x - camera.position.x, z - camera.position.z) < MOUNT_SEEN) placeMount(both[w], m[w]++, kind, x, y, z, yaw, pitch, roll, steer, wheel, parked);
    };
    // the stands: three cycles side by side, leaning on their side stands; the scooter and the auto by the gate
    for (let i = 0; i < MOUNTS; i++) {
      if (i === bikeLive.bike) continue;
      const s = standBike(i);
      const kind = kindOf(i);
      under(kind, s.x, 0, s.z, s.yaw);
      if (kind === 'cycle') placeBike(bikes, n++, s.x, 0, s.z, s.yaw, lean, 0, 0, 0, 1, i);
      else put(kind, s.x, 0, s.z, s.yaw, 0, kind === 'auto' ? 0 : -0.09, kind === 'auto' ? 0.12 : 0.35, 0, true);
    }
    // the player's own: ridden (ride/mount.ts keeps its pose), or left standing; left too far behind, it is back on the stand
    if (bikeLive.bike >= 0) {
      const p = bikeLive.pose;
      const kind = ownKind();
      if (!bikeLive.on && Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) > BIKE_RETURN) {
        bikeLive.bike = -1;
        cb.current(kind);
      } else if (!(bikeLive.on && bikeLive.inside)) {
        const r = bikeLive.ride;
        const { y, pitch, roll } = bikeLive.on ? bikeLive.body : { y: 0, pitch: 0, roll: kind === 'auto' ? 0 : -lean };
        if (kind === 'cycle') placeBike(bikes, n++, p.x, y, p.z, p.yaw, -roll, r.steer, r.wheel, r.crank, bikeLive.on ? 0 : 1, bikeLive.bike, pitch);
        else put(kind, p.x, y, p.z, p.yaw, pitch, roll, bikeLive.on ? r.steer : 0.3, r.wheel, !bikeLive.on);
        // off the ground its shade stays on it
        under(kind, p.x, bikeLive.on && bikeLive.me.air > 0 ? mountGround().height(p.x, p.z) : p.y, p.z, p.yaw, bikeLive.on ? overAt(bikeLive.me.fall) : 0);
      }
    }
    // the others: under them while they ride (a bike's length ahead of the hips), or where they got off
    for (const p of crowd.people.values()) {
      if (!p.placed || p.away) continue;
      const kind = p.ride ? p.mount : p.parked?.kind;
      if (!kind) continue;
      const over = p.ride && p.down > 0 ? overAt(p.down) : 0;
      const up = over * LIES.up[kind];
      const at = p.ride ? { x: p.x + Math.sin(p.yaw) * SEATS[kind].back, z: p.z + Math.cos(p.yaw) * SEATS[kind].back, yaw: p.yaw } : p.parked!;
      const steer = p.ride ? p.rideParts.steer : 0;
      under(kind, at.x, p.y, at.z, at.yaw, over);
      // (over they go, helmet and all: it is not drawn for the second they lie there)
      if (kind === 'moto' && p.ride && over < 0.05) {
        const head = HEAD_ON_MOTO[p.card.style === 'boy' ? 'og' : 'figure'];
        put('helmet', at.x + Math.sin(at.yaw) * head.z, p.y + head.y, at.z + Math.cos(at.yaw) * head.z, at.yaw, 0, 0, 0);
      }
      if (kind !== 'cycle') put(kind, at.x, p.y + up, at.z, at.yaw, 0, -(over * LIES.over || (p.ride || kind === 'auto' ? 0 : lean)), steer, p.ride ? p.rideParts.wheel : 0, !p.ride);
      else if (n < BIKE_MAX) placeBike(bikes, n++, at.x, p.y + up, at.z, at.yaw, p.ride ? over * LIES.over : lean, steer, p.ride ? p.rideParts.wheel : 0, p.ride ? p.rideParts.crank : 0, p.ride ? 0 : 1, paintOf(p.id));
    }
    bikes.mesh.count = n;
    bikes.mesh.instanceMatrix.needsUpdate = true;
    bikes.ride.needsUpdate = true;
    bikes.paint.needsUpdate = true;
    shade.count = o;
    shade.visible = o > 0;
    if (o > 0) shade.instanceMatrix.needsUpdate = true;
    both.forEach((mounts, w) => {
      mounts.mesh.count = m[w];
      mounts.mesh.visible = m[w] > 0;
      if (!m[w]) return;
      mounts.mesh.instanceMatrix.needsUpdate = true;
      mounts.mount.needsUpdate = true;
      mounts.paint.needsUpdate = true;
    });
  });

  return (
    <>
      <primitive object={bikes.mesh} />
      {both.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={shade} />
    </>
  );
};
