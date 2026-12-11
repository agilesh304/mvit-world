import * as THREE from 'three';
import type { CameraShot } from '../../controller/cameraShot';
import { PEN_BENCH, atBench } from '../../world/penBench';

/** Looks down on the bench from the outer walk. `sink` moves the bench below the middle of the picture, so the black frames stand above it */
const FRAMING = {
  tall: { fov: 60, lift: 43, sink: 0.3 },
  wide: { fov: 56, lift: 37, sink: 0.42 },
};
/** The slab stays inside this part of the picture (-1..1): room to pull back at the sides and below, and for the score above */
export const SAFE = { side: 0.84, bottom: -0.78, top: 0.5 };

const RAD = Math.PI / 180;
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

/** The match camera for a screen of this shape, close enough to fill the safe part and never closer */
export function benchShot(aspect: number): CameraShot {
  const shape = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const t = THREE.MathUtils.smoothstep(shape, 0.7, 1.3);
  const pick = (k: 'fov' | 'lift' | 'sink') => THREE.MathUtils.lerp(FRAMING.tall[k], FRAMING.wide[k], t);
  const fov = pick('fov');
  const half = Math.tan((fov * RAD) / 2);
  const lift = pick('lift') * RAD;
  const pitch = Math.max(0.05, lift - Math.atan(pick('sink') * half)); // downwards
  const [W, D] = [PEN_BENCH.width / 2, PEN_BENCH.depth / 2];
  let dist = 1;
  for (; dist < 6; dist += 0.02) {
    const [cy, cz] = [Math.sin(lift) * dist, Math.cos(lift) * dist];
    const fits = [-1, 1].every((s) => {
      const [dy, dz] = [-cy, cz - s * D]; // dz: distance in front of the camera, level
      const depth = dz * Math.cos(pitch) - dy * Math.sin(pitch);
      const up = dz * Math.sin(pitch) + dy * Math.cos(pitch);
      if (depth < 0.2) return false;
      const y = up / (depth * half);
      return W / (depth * half * shape) <= SAFE.side && y >= SAFE.bottom && y <= SAFE.top;
    });
    if (fits) break;
  }
  const [px, pz] = atBench(0, Math.cos(lift) * dist);
  const [tx, tz] = atBench(0, Math.cos(lift) * dist - Math.cos(pitch));
  const position = new THREE.Vector3(px, PEN_BENCH.y + Math.sin(lift) * dist, pz);
  const target = new THREE.Vector3(tx, position.y - Math.sin(pitch), tz);
  return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(position, target, _up)), fov };
}
