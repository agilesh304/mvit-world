import * as THREE from 'three';
import { createStore } from '../activities/store';

/**
 * Selfie Mode: the phone at arm's length in front of the hero, the place behind them. Works anywhere on the open campus (App says where it may
 * start). The rig is plain numbers shared by the HUD (outside the Canvas) and Player (inside it); `selfieLens()` is the framing, pure, so verify
 * can test it. The capture itself is capture.ts.
 */
export type SelfiePose = 'chill' | 'wave' | 'flex';
export const SELFIE_POSES: readonly SelfiePose[] = ['chill', 'wave', 'flex'];
export type SelfieReach = 'arm' | 'stick';

/** On (the HUD's camera chip, P on a keyboard) */
export const selfieOn = createStore<boolean>(false);
export const selfiePose = createStore<SelfiePose>('chill');
export const selfieReach = createStore<SelfieReach>('arm');

export const SELFIE = {
  /** lens to face, units (1 unit is about 1.2 m): a stretched arm, or a short selfie stick for a group or a landmark */
  reach: { arm: 0.95, stick: 1.75 } as Record<SelfieReach, number>,
  /** the face, above the capsule centre (the eyes are at 0.525) */
  head: 0.48,
  /** the lens sits this far round to the hero's left, radians: the P hand (the carrying arm) holds the phone */
  side: 0.4,
  /** up over the face, radians: a selfie is taken a little from above */
  pitch: { start: 0.2, min: -0.1, max: 0.55 },
  /** vertical field of view, degrees */
  fov: { landscape: 60, portrait: 68 },
  /** the picture is turned this far past the face, radians, so the hero stands left of centre and the place fills the rest */
  frame: { landscape: 0.36, portrait: 0.06 },
  /** and tipped down this far, so the face sits in the upper half */
  drop: 0.08,
  /** seconds to raise the phone, and to put it away */
  blend: 0.45,
  /** the lens keeps this far off a wall, and never comes closer to the face than `minReach` */
  wallGap: 0.22,
  minReach: 0.45,
  /** radians per pixel of a drag (a finger has less room than a mouse) */
  drag: { touch: 0.0095, mouse: 0.0065 },
} as const;

/**
 * The rig while it is on. `yaw`: the lens's bearing from the face (world radians, the follow camera's yaw convention: the lens stands at
 * (sin yaw, cos yaw) from the face); `pitch` up over the face; `reach` the goal distance (Player eases to it); `shown` 0..1 how far the
 * camera has come into the selfie (Player writes it); `shots` counts shutter presses (Sheru Bhai and others can react)
 */
export const selfieRig = { yaw: 0, pitch: SELFIE.pitch.start as number, reach: SELFIE.reach.arm, shown: 0, shots: 0 };

export function setSelfieReach(reach: SelfieReach): void {
  selfieReach.set(reach);
  selfieRig.reach = SELFIE.reach[reach];
}

/** A drag on the picture: sideways walks the lens round the hero (who turns with it), up and down raises and lowers it */
export function selfieDrag(dx: number, dy: number, touch: boolean): void {
  const k = touch ? SELFIE.drag.touch : SELFIE.drag.mouse;
  if (Number.isFinite(dx)) selfieRig.yaw -= dx * k;
  if (Number.isFinite(dy)) selfieRig.pitch = THREE.MathUtils.clamp(selfieRig.pitch + dy * k * 0.7, SELFIE.pitch.min, SELFIE.pitch.max);
}

/** The mouse wheel: anywhere between the arm and the stick */
export function selfieZoom(delta: number): void {
  if (!Number.isFinite(delta)) return;
  selfieRig.reach = THREE.MathUtils.clamp(selfieRig.reach + delta, SELFIE.reach.arm, SELFIE.reach.stick);
}

/** Which way the hero faces (the model's yaw: forward is (sin, cos)) for a lens at bearing `yaw`: the lens over the left hand */
export const selfieFacing = (yaw: number): number => yaw - SELFIE.side;

const _f = new THREE.Vector3();
/**
 * The lens: `pos` at `reach` from the face at `head`, bearing `yaw`, `pitch` above it; `look` a point straight ahead of the lens. The view
 * turns `frame` past the face to the lens's right (the hero left of centre, less so on an upright screen) and tips down by `drop`
 */
export function selfieLens(pos: THREE.Vector3, look: THREE.Vector3, head: THREE.Vector3, yaw: number, pitch: number, reach: number, aspect: number): void {
  const c = Math.cos(pitch);
  pos.set(head.x + Math.sin(yaw) * c * reach, head.y + Math.sin(pitch) * reach, head.z + Math.cos(yaw) * c * reach);
  // facing the face: forward (-sin yaw, -cos yaw) on the ground, its right (cos yaw, -sin yaw); turned right by `frame`
  const frame = aspect < 1 ? SELFIE.frame.portrait : SELFIE.frame.landscape;
  const a = yaw - frame;
  const down = pitch + SELFIE.drop;
  _f.set(-Math.sin(a) * Math.cos(down), -Math.sin(down), -Math.cos(a) * Math.cos(down));
  look.copy(pos).add(_f);
}

export const selfieFov = (aspect: number): number => (aspect < 1 ? SELFIE.fov.portrait : SELFIE.fov.landscape);

/** The shutter (capture.ts registers it inside the Canvas): the picture as drawn, and where the face is in it (0..1 from the top left) */
export interface SelfieShot {
  canvas: HTMLCanvasElement;
  face: { x: number; y: number };
}
export const selfieCamera: { capture: (() => SelfieShot | null) | null } = { capture: null };
