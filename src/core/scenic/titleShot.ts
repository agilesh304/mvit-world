import * as THREE from 'three';
import { PLAYER_SPAWN } from '../world/layout';
import type { CameraShot } from '../controller/cameraShot';

/**
 * The live title screen: the player's own avatar on the brick apron outside the Main Gate, facing the lens, the gate, the rotunda and the
 * name board behind. Sideways the avatar stands in the right third with the menu on the left; upright it stands right of the middle under
 * the logo, the menu below. Player turns the body to `TITLE_POSE.yaw` while `titleStage.on`
 */
export const TITLE_POSE = { yaw: -0.38 } as const;
export const titleStage = { on: false };

const _pos = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

export function titleShot(aspect: number): CameraShot {
  const [x, y, z] = PLAYER_SPAWN.position;
  const feet = y - 0.825;
  const upright = aspect < 1;
  if (upright) {
    _pos.set(x - 0.75, feet + 0.95, z + 4.6);
    _aim.set(x - 0.35, feet + 2.7, z - 8);
  } else {
    _pos.set(x - 1.75, feet + 1.2, z + 3.7);
    _aim.set(x - 0.9, feet + 2.05, z - 8);
  }
  _m.lookAt(_pos, _aim, _up);
  return { position: _pos.clone(), quaternion: new THREE.Quaternion().setFromRotationMatrix(_m), fov: upright ? 62 : 46, showsPlayer: true, cut: true };
}
