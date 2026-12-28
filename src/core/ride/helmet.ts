import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';

/**
 * The helmet that goes with the motorbike: nobody rides it without one. Made round a head whose neck is at the origin and whose face looks to +Z: a white
 * shell with a blue band over it, a chin guard, the visor up. On the player it hangs from the head's own bone (AvatarKit.tsx); on the other students it is
 * one more thing of the mounts' mesh (world/mountMesh.ts), so it costs no draw call
 */
const C = { y: 0.142, z: 0.008, w: 0.126, h: 0.146, d: 0.148 } as const;
/** Where the head's bone is on the machine, in its frame, the OG's and the figures' (measured off their own poses, verify-highway.checks.ts) */
export const HEAD_ON_MOTO = { og: { y: 1.371, z: 0.07 }, figure: { y: 1.39, z: 0.016 } } as const;

/** `paint(1, hex)`: the next pieces in the rider's own colour */
export function helmet(b: GeoBuilder): void {
  const [N, M] = [16, 9];
  const at = (i: number, j: number, k = 1): P3 => {
    // from under the jaw up over the crown
    const a = -0.95 + ((Math.PI / 2 + 0.95) * i) / M;
    const t = (j / N) * Math.PI * 2;
    const r = Math.cos(a);
    // the chin guard comes forward
    const jaw = a < -0.1 ? 0.018 * Math.max(0, Math.cos(t)) : 0;
    return [Math.sin(t) * C.w * r * k, C.y + Math.sin(a) * C.h * k, C.z + Math.cos(t) * (C.d * r + jaw) * k];
  };
  const nor = (p: P3): P3 => [p[0] / C.w ** 2, (p[1] - C.y) / C.h ** 2, (p[2] - C.z) / C.d ** 2];
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) {
    const front = j < 3 || j >= N - 3;
    // the window: where the face is
    if (front && i >= 3 && i < 6) continue;
    const top = i === M - 1;
    const q: [P3, P3, P3, P3] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
    const band = i > 5 && (j === 0 || j === N - 1 || j === N / 2 || j === N / 2 - 1);
    b.mat(0, band ? '#1e479c' : i === 0 ? '#2a2d31' : '#f0eee7');
    b.quad(...q, undefined, [nor(q[0]), nor(q[1]), nor(q[2]), nor(q[3])]);
    // its lining, seen through the window
    if (!front && i >= 2 && !top) b.mat(0, '#25272b').quad(at(i, j + 1, 0.95), at(i, j, 0.95), at(i + 1, j, 0.95), at(i + 1, j + 1, 0.95));
  }
  // the visor, up over the brow
  b.mat(0, '#23303c');
  for (let j = -3; j < 3; j++) {
    const lift = (i: number, k: number): P3 => {
      const [x, y, z] = at(6 + i * 0.95, (k + N) % N, 1.05);
      return [x, y, z + 0.004];
    };
    b.quad(lift(0, j), lift(0, j + 1), lift(1, j + 1), lift(1, j)).quad(lift(0, j + 1), lift(0, j), lift(1, j), lift(1, j + 1));
  }
}

let made: THREE.BufferGeometry | null = null;
export function helmetMesh(): THREE.Mesh {
  if (!made) {
    const b = new GeoBuilder();
    helmet(b);
    made = b.build();
    made.deleteAttribute('uv');
    made.deleteAttribute('surf');
  }
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0 });
  // the sky's bounce, as on the machine under it
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.1;');
  };
  material.customProgramCacheKey = () => 'helmet';
  const mesh = new THREE.Mesh(made, material);
  mesh.name = 'player-helmet';
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}
