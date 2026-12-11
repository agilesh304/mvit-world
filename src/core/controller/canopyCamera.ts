import type * as THREE from 'three';
import type { CanopySphere } from '../world/foliage';

/** Camera never comes closer to the player's head than this */
export const MIN_CAMERA_DISTANCE = 1.35;
/** Air kept between the camera and the leaves */
export const CANOPY_PADDING = 0.45;

const TRUNK_PADDING = 0.45;

/**
 * Longest distance along origin + dir * t (t <= dist) that keeps the camera out of every canopy.
 * - segment test: with `blockSightline`, a canopy or trunk between player and camera pulls the camera in front of it
 * - containment test: a camera that would sit inside a padded canopy sphere always comes out, at any zoom
 */
export function clampToCanopies(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  dist: number,
  canopies: readonly CanopySphere[],
  blockSightline: boolean
): number {
  // Pulling in front of one canopy can land inside a neighbour, so repeat until stable (distance only shrinks)
  for (let pass = 0; pass < 4; pass++) {
    const before = dist;
    for (const c of canopies) {
      const ox = origin.x - c.x;
      const oy = origin.y - c.y;
      const oz = origin.z - c.z;
      const r = c.r + CANOPY_PADDING;
      if (ox * ox + oz * oz > (dist + r) * (dist + r)) continue;

      const b = ox * dir.x + oy * dir.y + oz * dir.z;
      const disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
      if (disc > 0) {
        const root = Math.sqrt(disc);
        const near = -b - root;
        const far = -b + root;
        const contained = dist > near && dist < far;
        const crosses = far > 0 && near < dist;
        if (contained || (blockSightline && crosses)) dist = Math.min(dist, Math.max(MIN_CAMERA_DISTANCE, near));
      }

      if (!blockSightline) continue;
      // Trunk: vertical cylinder in XZ
      const a2 = dir.x * dir.x + dir.z * dir.z;
      if (a2 < 1e-5) continue;
      const tx = c.foot ? origin.x - c.foot[0] : ox;
      const tz = c.foot ? origin.z - c.foot[1] : oz;
      const b2 = tx * dir.x + tz * dir.z;
      const disc2 = b2 * b2 - a2 * (tx * tx + tz * tz - c.trunkR * c.trunkR);
      if (disc2 <= 0) continue;
      const hit = (-b2 - Math.sqrt(disc2)) / a2;
      if (hit > 0.2 && hit < dist && origin.y + dir.y * hit < c.y) {
        dist = Math.min(dist, Math.max(MIN_CAMERA_DISTANCE, hit - TRUNK_PADDING));
      }
    }
    if (dist === before) break;
  }
  return dist;
}

/**
 * Standing right under a tree the head itself can be within the padded sphere, so no distance clears it.
 * Duck the camera just below the leaves instead. Returns the corrected y.
 */
export function duckBelowCanopies(pos: THREE.Vector3, canopies: readonly CanopySphere[], minY: number): number {
  let y = pos.y;
  for (const c of canopies) {
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const r = c.r + 0.25; // clears the 0.25m near plane
    const h2 = r * r - dx * dx - dz * dz;
    if (h2 <= 0) continue;
    const half = Math.sqrt(h2);
    if (y > c.y - half && y < c.y + half) y = Math.max(minY, c.y - half);
  }
  return y;
}
