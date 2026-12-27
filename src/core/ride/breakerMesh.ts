import * as THREE from 'three';
import { SURF, type GeoBuilder } from '../world/geo';
import { HUMP, breakers } from './rideGround';

/**
 * The campus's speed breakers (rideGround.ts `breakers`; the first, by the speed limit sign, is painted by build/frontCampus.ts itself), drawn into the
 * campus's own mesh so they cost no draw call: a low hump across the road in yellow and black, as high as the wheels are thrown by it
 */
export function drawBreakers(b: GeoBuilder): void {
  const [rows, bands] = [4, 9];
  for (const { x, z, yaw, half } of breakers().slice(1)) {
    b.pushMatrix(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
    const at = (i: number): [number, number] => [(i / rows - 0.5) * HUMP.long, 0.012 + HUMP.high * 0.5 * (1 - Math.cos((i / rows) * 2 * Math.PI))];
    for (let k = 0; k < bands; k++) {
      b.mat(SURF.PAINT, k % 2 ? '#1d1f22' : '#e9b51c');
      const [x0, x1] = [-half + (2 * half * k) / bands, -half + (2 * half * (k + 1)) / bands];
      for (let i = 0; i < rows; i++) {
        const [[z0, y0], [z1, y1]] = [at(i), at(i + 1)];
        b.quad([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]);
      }
    }
    b.pop();
  }
}
