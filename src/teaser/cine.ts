import * as THREE from 'three';
import { cameraShot } from '../core/controller/cameraShot';
import { livePlayer } from '../core/controller/livePlayer';

/**
 * `?cine=1`: the trailer recorder's hold on the app (`scripts/trailer.mjs`). The resolution stays put (no AdaptiveResolution: a stepped clock
 * would read as a slow machine), and `window.__cine` lets the recorder place the camera every frame through `cameraShot` (a cut, so the
 * player's own camera never glides in between). Nothing else in the game changes.
 */
export const CINE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('cine') === '1';

type Vec = readonly [number, number, number];
export interface CineHooks {
  /** looks from `from` at `at` with this vertical field of view; `player` keeps the player's body in the picture */
  cam(from: Vec, at: Vec, fov: number, player?: boolean): void;
  /** gives the camera back to the game */
  release(): void;
  /** the middle of the player's body this frame */
  player(): [number, number, number];
}

const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

export function installCine(): void {
  if (!CINE) return;
  const hooks: CineHooks = {
    cam(from, at, fov, player) {
      const position = new THREE.Vector3(...from);
      if (![...from, ...at, fov].every(Number.isFinite)) return;
      _m.lookAt(position, new THREE.Vector3(...at), _up);
      const quaternion = new THREE.Quaternion().setFromRotationMatrix(_m);
      cameraShot.current = { position, quaternion, fov, showsPlayer: !!player, cut: true };
    },
    release() {
      cameraShot.current = null;
    },
    player: () => [livePlayer.x, livePlayer.y, livePlayer.z],
  };
  (window as unknown as { __cine?: CineHooks }).__cine = hooks;
}
