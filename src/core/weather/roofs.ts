import * as THREE from 'three';

/**
 * How high the topmost surface stands over every spot of the campus, from above: what rain lands on. Drops stop there (none falls through the
 * canopy or into the lobby), splashes sit on it, and the ground under a roof stays dry. Drawn once from the collision mesh, only when it first
 * rains; out of its square (the highway) there is no roof and the ground is at 0
 */
export const ROOF_MAP = { minX: -112, minZ: -204, cell: 0.75, w: 300, h: 416 } as const;

export function roofHeights(geometry: THREE.BufferGeometry): Float32Array {
  const { minX, minZ, cell, w, h } = ROOF_MAP;
  const out = new Float32Array(w * h);
  const p = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const n = index ? index.count : p.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const [a, b, c] = index ? [index.getX(t), index.getX(t + 1), index.getX(t + 2)] : [t, t + 1, t + 2];
    const [ax, ay, az] = [(p.getX(a) - minX) / cell, p.getY(a), (p.getZ(a) - minZ) / cell];
    const [bx, by, bz] = [(p.getX(b) - minX) / cell, p.getY(b), (p.getZ(b) - minZ) / cell];
    const [cx, cy, cz] = [(p.getX(c) - minX) / cell, p.getY(c), (p.getZ(c) - minZ) / cell];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-4) continue; // upright
    const x0 = Math.max(1, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(w - 2, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const z0 = Math.max(1, Math.ceil(Math.min(az, bz, cz) - 0.5));
    const z1 = Math.min(h - 2, Math.floor(Math.max(az, bz, cz) - 0.5));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const [px, pz] = [x + 0.5, z + 0.5];
        const v = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / area;
        const u = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / area;
        if (v < 0 || u < 0 || u + v > 1) continue;
        const y = ay + v * (by - ay) + u * (cy - ay);
        if (y > out[z * w + x]) out[z * w + x] = y;
      }
    }
  }
  return out;
}

export function roofTexture(heights: Float32Array): THREE.DataTexture {
  const half = new Uint16Array(heights.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(200, heights[i]));
  const t = new THREE.DataTexture(half, ROOF_MAP.w, ROOF_MAP.h, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The map's place for a world xz, for the shaders */
export const ROOF_UV_GLSL = `((WORLD_XZ - vec2(${ROOF_MAP.minX.toFixed(1)}, ${ROOF_MAP.minZ.toFixed(1)})) / vec2(${(ROOF_MAP.w * ROOF_MAP.cell).toFixed(1)}, ${(ROOF_MAP.h * ROOF_MAP.cell).toFixed(1)}))`;
export const roofUv = (xz: string): string => ROOF_UV_GLSL.replace('WORLD_XZ', xz);
