import * as THREE from 'three';
import type { WorldPalette } from '../world/palette';
import { SHADOW_LAYER } from './shadowCasters';

export const SHADOW_HALF = 52;
/** Distance the player walks before the shadow map is drawn again */
export const SHADOW_STEP = 6;
/**
 * Smooth's step: a redraw costs a phone a frame of 35-45 ms, every 0.6 s at a run with the 6-unit step. The square's centre snaps to
 * the nearest point of an 18-unit grid, so it is never more than 9 units off the player: 43 of the 52-unit half square still lie ahead
 */
export const SHADOW_STEP_SMOOTH = 18;

/** Aims the sun at the player's neighbourhood. The snapped position keeps shadow edges from crawling */
export function aimSun(light: THREE.DirectionalLight, palette: WorldPalette, px: number, pz: number, step = SHADOW_STEP): void {
  const x = Math.round(px / step) * step;
  const z = Math.round(pz / step) * step;
  const dir = new THREE.Vector3(...palette.sunPosition).normalize();
  light.position.set(x, 0, z).addScaledVector(dir, 110);
  light.target.position.set(x, 0, z);
  light.target.updateMatrixWorld();
  light.updateMatrixWorld();
}

/** `half`: half the side of the shadow square, SHADOW_HALF round the player; Ground League pins a tighter one on its pitch */
export function configureSunShadow(light: THREE.DirectionalLight, mapSize: number, half = SHADOW_HALF): void {
  const cam = light.shadow.camera;
  light.shadow.mapSize.set(mapSize, mapSize);
  cam.left = cam.bottom = -half;
  cam.right = cam.top = half;
  cam.near = 10;
  cam.far = 210;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.07;
  cam.updateProjectionMatrix();
  // The shadow pass draws its own casters (shadowCasters.ts), never the visible meshes
  cam.layers.set(SHADOW_LAYER);
  // Sun and campus are static: the map is only redrawn when asked (see Lookdev), not every frame
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
}
