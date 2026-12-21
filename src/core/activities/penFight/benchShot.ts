import * as THREE from 'three';
import type { CameraShot } from '../../controller/cameraShot';
import { PEN_BENCH, atBench } from '../../world/penBench';
import type { MatchSetup } from './match';

type Mode = MatchSetup['mode'];

/**
 * How the match is framed, like a carrom board seen by whoever plays it.
 * - solo, upright phone: from behind the player's end, so the bench runs up the screen and the rival stands at the top
 * - duo, upright phone: steeper and even, with the phone flat between two players. Player 1 shoots from the bottom, player 2 from the top,
 *   and the camera never turns
 * - wide screens: from the long side, player 1 on the left
 * `lift` is the angle from the middle of the bench up to the camera, `bottom` where the near edge lies in the picture (-1..1).
 */
const FRAMING = {
  solo: { fov: 74, lift: 65, width: 0.71, side: 0.86, bottom: -0.8, top: 0.5 },
  duo: { fov: 52, lift: 75, width: 0.7, side: 0.84, bottom: -0.62, top: 0.62 },
  wide: { fov: 48, lift: 65, width: 0.8, side: 0.84, bottom: -0.76, top: 0.6 },
};
/** The slab stays inside this part of the picture (-1..1): room to pull back at the sides and below, and for the score above */
export const SAFE = { side: 0.86, bottom: -0.8, top: 0.63 };

const RAD = Math.PI / 180;
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

/** On a screen that is taller than wide the bench runs from the bottom to the top */
export const isUpright = (aspect: number): boolean => aspect < 1;

const shape = (aspect: number) => (Number.isFinite(aspect) && aspect > 0 ? aspect : 1);

/** A camera at (along, height, across) in the axes of the bench that looks at a point in the same axes */
function lookFrom(from: readonly [number, number, number], to: readonly [number, number, number], fov: number): CameraShot {
  const place = ([x, y, z]: readonly [number, number, number]) => {
    const [wx, wz] = atBench(x, z);
    return new THREE.Vector3(wx, PEN_BENCH.y + y, wz);
  };
  const position = place(from);
  return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(_m.lookAt(position, place(to), _up)), fov };
}

/** The match camera for a screen of this shape: as close as the framing allows, and never closer */
export function benchShot(aspect: number, mode: Mode = 'solo'): CameraShot {
  const ratio = shape(aspect);
  const upright = isUpright(ratio);
  // an online duel is framed like a duo: even, both ends of the bench in view
  const F = FRAMING[upright ? (mode === 'online' ? 'duo' : mode) : 'wide'];
  const half = Math.tan((F.fov * RAD) / 2);
  const lift = F.lift * RAD;
  // Half the bench across the picture, and half of it up the picture
  const [across, up] = upright ? [PEN_BENCH.depth / 2, PEN_BENCH.width / 2] : [PEN_BENCH.width / 2, PEN_BENCH.depth / 2];
  let pitch = lift;
  let dist = 1;
  for (; dist < 6; dist += 0.01) {
    const [height, back] = [Math.sin(lift) * dist, Math.cos(lift) * dist];
    // Tilt until the near edge lies on `bottom`
    const near = Math.atan2(height, back - up);
    pitch = near - Math.atan(-F.bottom * half);
    const depthAt = (away: number) => (back + away) * Math.cos(pitch) + height * Math.sin(pitch);
    const far = ((back + up) * Math.sin(pitch) - height * Math.cos(pitch)) / (depthAt(up) * half);
    if (far <= F.top && across / (depthAt(-up) * half * ratio) <= F.side && across / (depthAt(0) * half * ratio) <= F.width) break;
  }
  const [height, back] = [Math.sin(lift) * dist, Math.cos(lift) * dist];
  const ahead = back - Math.cos(pitch);
  return upright ? lookFrom([-back, height, 0], [-ahead, height - Math.sin(pitch), 0], F.fov) : lookFrom([0, height, back], [0, height - Math.sin(pitch), ahead], F.fov);
}

/**
 * The whole arena: bench, rival and the black frames with their lights behind them. Shown for a moment before the first round and again
 * with the result, because from straight above there is nothing to see but stone.
 */
export function arenaShot(aspect: number): CameraShot {
  return isUpright(shape(aspect)) ? lookFrom([-1.5, 1.35, 3.1], [0.42, 0.2, 0], 66) : lookFrom([-1.3, 1.45, 2.6], [-0.1, 0.35, -0.6], 52);
}
