import * as THREE from 'three';
import { createStore } from '../activities/store';
import { CARD, STAND_VIEW, cardAspect, cardRig, cardView, inCardWay, snapMode, standView, type CardFormat } from './postcard';

/**
 * Selfie Mode: the lens is the phone in the hero's stretched hand, the hero low in one corner, the place behind them. Works anywhere on the open campus (App says where it may
 * start). The rig is plain numbers shared by the HUD (outside the Canvas) and Player (inside it); `selfieLens()` is the framing, pure, so verify
 * can test it. The capture itself is capture.ts. The camera button's other mode, the campus postcard (the lens a few steps away, the whole
 * avatar in the picture), shares all of this: `snapMode` in postcard.ts says which one is on.
 */
export type SelfiePose = 'chill' | 'wave' | 'flex';
export const SELFIE_POSES: readonly SelfiePose[] = ['chill', 'wave', 'flex'];
export type SelfieReach = 'arm' | 'stick';

/** On (the HUD's camera chip, P on a keyboard) */
export const selfieOn = createStore<boolean>(false);
export const selfiePose = createStore<SelfiePose>('chill');
export const selfieReach = createStore<SelfieReach>('arm');

export const SELFIE = {
  /** lens to face, units (1 unit is about 1.2 m): the phone in a stretched hand (the lens is the phone: nothing of it in the picture), or a
   *  short stick a little further back for a group or a landmark */
  reach: { arm: 0.74, stick: 1.08 } as Record<SelfieReach, number>,
  /** the face, above the capsule centre (the eyes are at 0.525) */
  head: 0.48,
  /** the lens sits this far round to the hero's left, radians: the P hand (the carrying arm) holds the phone */
  side: 0.4,
  /** up over the face, radians: a phone is held a little high */
  pitch: { start: 0.3, min: 0.02, max: 0.6 },
  /** vertical field of view, degrees: a phone's wide front lens */
  fov: { landscape: 64, portrait: 78 },
  /** where the face sits in the picture (-1..1 from the centre, x right, y up): low and to one side, the place filling the rest */
  place: { landscape: [-0.5, -0.36], portrait: [-0.3, -0.42] } as Record<'landscape' | 'portrait', readonly [number, number]>,
  /** the phone hand aims at a point this far past the picture's bottom edge (-1), at the shoulder's x plus `exitX`: the arm runs down out
   *  of the corner, as from a phone held in that hand. Further down if the arm cannot reach */
  exit: { x: 0.3, y: [-1.14, -1.45, -1.9, -2.6] },
  /** seconds to raise the phone, and to put it away */
  blend: 0.45,
  /** the lens keeps this far off a wall, and never comes closer to the face than `minReach` */
  wallGap: 0.22,
  minReach: 0.4,
  /** radians per pixel of a drag (a finger has less room than a mouse) */
  drag: { touch: 0.0095, mouse: 0.0065 },
} as const;

/**
 * The rig while it is on. `yaw`: the lens's bearing from the face (world radians, the follow camera's yaw convention: the lens stands at
 * (sin yaw, cos yaw) from the face); `pitch` up over the face; `reach` the goal distance (Player eases to it); `shown` 0..1 how far the
 * camera has come into the selfie, and `lens` / `quat` / `aspect` (Player writes them); `shots` counts shutter presses (Sheru Bhai and
 * others can react)
 */
export const selfieRig = {
  yaw: 0,
  pitch: SELFIE.pitch.start as number,
  reach: SELFIE.reach.arm as number,
  shown: 0,
  shots: 0,
  /** the lens where it is going (walls and leaves allowed for), world space, and the picture's shape: the hero's phone arm aims by it */
  lens: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  aspect: 1,
  lensOk: false,
  /** the face, and the lens's distance after walls: the postcard's two shapes are framed from them at the shutter (capture.ts) */
  head: new THREE.Vector3(),
  reachNow: SELFIE.reach.arm as number,
};

/** The game's own marks in the world (guards' vision cones, Oru Kal's ring and chevron, an errand's beacon, the papers' flags) step aside
 *  while the selfie camera is out: they are not part of the place, and would be in the photo */
export const selfieHidesOverlays = (): boolean => selfieRig.shown > 0;
/** A campus student who would stand in the postcard's way (postcard.ts) */
export function outOfPicture(x: number, z: number): boolean {
  // a standoff (presence/emotes.ts): nobody of the campus stands among them, or between them and the lens
  if (standView.k > 0.25 && (Math.hypot(x - standView.x, z - standView.z) < STAND_VIEW.clear || Math.hypot(x - standView.lens.x, z - standView.lens.z) < STAND_VIEW.lensClear || inCardWay(standView.lens, standView, x, z))) return true;
  return selfieRig.shown > 0.4 && selfieRig.lensOk && snapMode.get() === 'card' && inCardWay(selfieRig.lens, selfieRig.head, x, z);
}

export function setSelfieReach(reach: SelfieReach): void {
  selfieReach.set(reach);
  selfieRig.reach = SELFIE.reach[reach];
}

/** A drag on the picture: sideways walks the lens round the hero (who turns with it), up and down raises and lowers it */
export function selfieDrag(dx: number, dy: number, touch: boolean): void {
  const k = touch ? SELFIE.drag.touch : SELFIE.drag.mouse;
  if (Number.isFinite(dx)) selfieRig.yaw -= dx * k;
  const tilt = snapMode.get() === 'card' ? CARD.pitch : SELFIE.pitch;
  if (Number.isFinite(dy)) selfieRig.pitch = THREE.MathUtils.clamp(selfieRig.pitch + dy * k * 0.7, tilt.min, tilt.max);
}

/** The mouse wheel: anywhere between the arm and the stick; a postcard's lens steps back and forth */
export function selfieZoom(delta: number): void {
  if (!Number.isFinite(delta)) return;
  if (snapMode.get() === 'card') {
    cardRig.reach = THREE.MathUtils.clamp(cardRig.reach + delta * 3, CARD.reach.min, CARD.reach.max);
    return;
  }
  selfieRig.reach = THREE.MathUtils.clamp(selfieRig.reach + delta, SELFIE.reach.arm, SELFIE.reach.stick);
}

/** Which way the hero faces (the model's yaw: forward is (sin, cos)) for a lens at bearing `yaw`: the lens over the left hand (a postcard:
 *  turned a little into the picture) */
export const selfieFacing = (yaw: number, side: number = SELFIE.side): number => yaw - side;

const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qx = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);
const _x = new THREE.Vector3(1, 0, 0);
const tanHalf = (fovDeg: number): number => Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
export const selfiePlace = (aspect: number): readonly [number, number] => (aspect < 1 ? SELFIE.place.portrait : SELFIE.place.landscape);
/** What a lens sees with, and where the face goes in its picture; the selfie's own by the picture's shape, unless a postcard gives its own */
export interface LensView {
  fov: number;
  place: readonly [number, number];
}

/**
 * The lens: `pos` at `reach` from the face at `head`, bearing `yaw`, `pitch` above it; `look` a point straight ahead of the lens. The view
 * is turned (yaw, then pitch, no roll) so the face lands on `place` in the picture: low and to the side, whatever the lens's height or the
 * screen's shape. `quat` (optional) is that turn, as a camera's quaternion; `view` (optional) another field of view and place than the selfie's
 */
export function selfieLens(pos: THREE.Vector3, look: THREE.Vector3, head: THREE.Vector3, yaw: number, pitch: number, reach: number, aspect: number, quat?: THREE.Quaternion, view?: LensView): void {
  const c = Math.cos(pitch);
  pos.set(head.x + Math.sin(yaw) * c * reach, head.y + Math.sin(pitch) * reach, head.z + Math.cos(yaw) * c * reach);
  const tv = tanHalf(view ? view.fov : selfieFov(aspect));
  const [fx, fy] = view ? view.place : selfiePlace(aspect);
  // the face's direction in the camera (looking down -Z) and in the world: pitch the one to the other's height, then yaw it round
  _c.set(fx * tv * aspect, fy * tv, -1).normalize();
  _d.subVectors(head, pos).normalize();
  const A = _c.y;
  const B = -_c.z;
  const r = Math.hypot(A, B);
  const ph = Math.asin(THREE.MathUtils.clamp(_d.y / r, -1, 1)) - Math.atan2(A, B);
  // the camera-space ray after the pitch (about X): its bearing on the ground, against the face's
  const cx = _c.x;
  const cz = _c.y * Math.sin(ph) + _c.z * Math.cos(ph);
  const th = Math.atan2(_d.x, _d.z) - Math.atan2(cx, cz);
  _q.setFromAxisAngle(_y, th).multiply(_qx.setFromAxisAngle(_x, ph));
  if (quat) quat.copy(_q);
  look.set(0, 0, -1).applyQuaternion(_q).add(pos);
}

/** The postcard's lens for one of its shapes: the finished picture's own frame, whatever the screen it is lined up on */
export function cardLens(pos: THREE.Vector3, look: THREE.Vector3, head: THREE.Vector3, yaw: number, pitch: number, reach: number, format: CardFormat, quat?: THREE.Quaternion): void {
  selfieLens(pos, look, head, yaw, pitch, reach, cardAspect(format), quat, cardView(format));
}

const _l = new THREE.Vector3();
const _u = new THREE.Vector3();
const _iq = new THREE.Quaternion();
/**
 * Where the phone hand aims, all in the hero's own frame: the lens at `lens` turned by `quat`, the P shoulder at `shoulder`, an arm of
 * `armLength`. A point the stretched arm reaches, just past the picture's bottom edge below the shoulder's side: the arm runs from the
 * shoulder out of the bottom of the picture, towards the phone that is the lens. Not reachable: the nearest the ray comes
 */
export function selfieArmTarget(out: THREE.Vector3, lens: THREE.Vector3, quat: THREE.Quaternion, aspect: number, shoulder: THREE.Vector3, armLength: number): THREE.Vector3 {
  const tv = tanHalf(selfieFov(aspect));
  const th = tv * aspect;
  // the shoulder's place across the picture
  _iq.copy(quat).invert();
  _c.subVectors(shoulder, lens).applyQuaternion(_iq);
  const sx = _c.z < -1e-3 ? _c.x / -_c.z / th : 0;
  const x = THREE.MathUtils.clamp(sx + SELFIE.exit.x, -0.95, 0.95);
  _l.subVectors(lens, shoulder);
  let lambda = 0;
  for (const y of SELFIE.exit.y) {
    _u.set(x * th, y * tv, -1).normalize().applyQuaternion(quat);
    const b = _u.dot(_l);
    const disc = b * b - (_l.lengthSq() - armLength * armLength);
    if (disc >= 0) {
      const near = -b - Math.sqrt(disc);
      lambda = near > 0 ? near : -b + Math.sqrt(disc);
      if (lambda > 0) break;
    }
    lambda = Math.max(0, -b);
  }
  return out.copy(lens).addScaledVector(_u, lambda);
}

export const selfieFov = (aspect: number): number => (aspect < 1 ? SELFIE.fov.portrait : SELFIE.fov.landscape);

/** The shutter (capture.ts registers it inside the Canvas): the picture as drawn, and where the face is in it (0..1 from the top left) */
export interface SelfieShot {
  canvas: HTMLCanvasElement;
  face: { x: number; y: number };
}
/** A postcard's shutter: the same moment in both shapes, so the preview can switch between them */
export type CardShot = Record<CardFormat, HTMLCanvasElement>;
export const selfieCamera: { capture: (() => SelfieShot | null) | null; card: (() => CardShot | null) | null } = { capture: null, card: null };
