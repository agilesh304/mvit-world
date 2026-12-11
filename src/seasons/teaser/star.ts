import * as THREE from 'three';
import { GeoBuilder, SURF, type P3 } from '../../core/world/geo';

/** Beside the courtyard notice board, turned towards the Buddha */
export const STAR_SITE = { x: -10.5, z: 1.9, rotationY: 1.4 };
const POINTS = 5;
const [R, r] = [0.78, 0.33];
const CENTRE_Y = 1.22;

/**
 * A paper star lantern, the kind that hangs outside homes here in December, caught half-made: bamboo frame on a trestle, two of five
 * points papered, the paper rolls still on the ground. The papered points use the lamp surface, so they glow after dark.
 */
export function createStarGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.push(STAR_SITE.x, 0.06, STAR_SITE.z, STAR_SITE.rotationY);
  const rim = Array.from({ length: POINTS * 2 }, (_, i): P3 => {
    const a = Math.PI / 2 + (i * Math.PI) / POINTS;
    const d = i % 2 ? r : R;
    return [Math.cos(a) * d, CENTRE_Y + Math.sin(a) * d, 0];
  });
  const hub = (s: number): P3 => [0, CENTRE_Y, s * 0.2];
  b.mat(SURF.PAINT, '#c8a05c');
  rim.forEach((p, i) => b.bar(p, rim[(i + 1) % rim.length], 0.035, 3));
  for (let i = 0; i < rim.length; i += 2) for (const s of [-1, 1]) b.bar(rim[i], hub(s), 0.025, 3);
  for (const [point, colour] of [[0, '#c22349'], [4, '#f0c51c']] as const) {
    b.mat(SURF.LAMP, colour);
    const tip = rim[point * 2];
    const before = rim[(point * 2 + rim.length - 1) % rim.length];
    const after = rim[(point * 2 + 1) % rim.length];
    b.quad(hub(1), before, tip, after).quad(hub(-1), after, tip, before);
  }
  // Trestle
  b.mat(SURF.PAINT, '#7b5836');
  for (const s of [-1, 1]) b.bar([s * 0.5, 0, 0.12], [s * 0.1, 1.62, -0.1], 0.06, 3);
  b.bar([0, 0, -0.6], [0, 1.6, -0.12], 0.06, 3).bar([-0.4, 0.52, 0.06], [0.4, 0.52, 0.06], 0.05, 3);
  // Rolls of kite paper
  b.mat(SURF.PAINT, '#c22349').bar([0.5, 0.06, 0.34], [0.98, 0.06, 0.16], 0.11, 5);
  b.mat(SURF.PAINT, '#3f8f7b').bar([0.56, 0.06, 0.5], [1.02, 0.06, 0.36], 0.11, 5);
  b.pop();
  return b.build();
}

/** Up in December until the Christmas plugin takes the courtyard over (it replaces the default season, and this with it) */
export function isStarUp(now: Date = new Date()): boolean {
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  return ist.getUTCMonth() === 11 && ist.getUTCDate() <= 26;
}
