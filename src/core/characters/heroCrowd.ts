import * as THREE from 'three';
import { createHeroRig, heroArmLength, heroFace, heroHand, heroShoulderP, poseHero, type HeroDressing, type HeroPose, type HeroRig } from './heroRig';
import { Locomotion, type MotionInput } from '../avatar/gait';
import { SELFIE, selfieArmTarget, selfieLens } from '../selfie/selfie';

/**
 * Other people drawn as the articulated avatar: remote students on campus, and the other athletes of a Ground League match.
 *
 * - A pool of `size` rigs (heroRig.ts, `far`: half the triangles and texture of the player's own). Each is one draw call whatever its person
 *   wears: the outfit, hair, beard and glasses are its one mesh, the face and the cloth its one texture.
 * - People take a slot by key when they come into reach and give it back when they are not drawn in a frame (join and leave). With the pool
 *   full, `draw` returns null and the caller draws that person as before (the instanced avatar): the pool's size caps the draw calls.
 * - Dressing somebody builds their mesh and paints their texture: one person a frame, the others wait a frame or two as the instanced body.
 * - Each slot carries its person's own momentum (avatar/gait.ts), so everyone leans, turns, looks round and blinks for themselves.
 * - Off-screen ones are hidden and not posed; far ones are posed every third frame. No rig casts into the shadow map: the callers' blob
 *   shadows go under them, as under everyone.
 */
export interface HeroDress extends HeroDressing {
  /** the shirt's colour right now, over the painted one (a match's jersey taking the other team's colour); none leaves it as painted */
  tint?: THREE.Color | null;
  /** Selfie Mode's phone in the hand (1) or not, on the stick (1), and the shutter's flash (0..1); none when left out */
  phone?: number;
  stick?: number;
  shutter?: number;
}

/** Remote students drawn as heroes at once on campus, nearest first (one draw call each; the rest keep the instanced body) */
export const HERO_REMOTES = 7;
/** Beyond this many units from the camera a rig is posed every third frame */
export const HERO_FAR = 18;

/** The picture shape a remote selfie is framed for (only the arm's aim depends on it): a landscape screen */
const REMOTE_ASPECT = 16 / 9;
const remoteHands = new Map<boolean, THREE.Vector3>();
/**
 * Others see the phone hand this far (0..1) from the owner's own aim (which runs the arm down out of the corner of their picture) towards
 * the lens itself: up at the face, the stick's phone at face height, never low by the hip
 */
export const REMOTE_RAISE = 0.5;
/**
 * Where another player's phone hand aims in Selfie Mode, in the hero's own frame (soles at 0, facing +Z), their face `faceY` over the
 * soles. Their lens is where their own game puts it: over the left hand (`SELFIE.side`, the hero turned to it), at the opening pitch, the
 * arm's or the stick's reach; the arm is aimed as their own hero's is (selfieArmTarget), raised `REMOTE_RAISE` of the way to pointing
 * straight at the lens. Worked out once for each reach
 */
export function remoteSelfieHand(out: THREE.Vector3, stick: boolean, faceY: number): THREE.Vector3 {
  let hand = remoteHands.get(stick);
  if (!hand) {
    const head = new THREE.Vector3(0, faceY, 0);
    const lens = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    selfieLens(lens, new THREE.Vector3(), head, SELFIE.side, SELFIE.pitch.start, stick ? SELFIE.reach.stick : SELFIE.reach.arm, REMOTE_ASPECT, quat);
    const shoulder = heroShoulderP(new THREE.Vector3());
    const atLens = lens.clone().sub(shoulder).setLength(heroArmLength()).add(shoulder);
    hand = selfieArmTarget(new THREE.Vector3(), lens, quat, REMOTE_ASPECT, shoulder, heroArmLength()).lerp(atLens, REMOTE_RAISE);
    remoteHands.set(stick, hand);
  }
  return out.copy(hand);
}

interface Slot {
  rig: HeroRig;
  walk: Locomotion;
  key: string | null;
  /** has been dressed for `key`: only then it is shown */
  ready: boolean;
  drawn: boolean;
  tick: number;
}
/** A number for a key, so no two people breathe or blink together */
const seedOf = (key: string): number => {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return (h % 997) / 60;
};

export class HeroCrowd {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];
  private frame = 0;
  private dressed = false;

  /** `far` false: the player's own full detail (the classroom's bench, seen from right behind) */
  constructor(readonly size: number, far = true) {
    this.group.name = 'hero-crowd';
    for (let i = 0; i < size; i++) {
      const rig = createHeroRig(far);
      rig.mesh.name = 'hero-remote';
      rig.mesh.visible = false;
      this.group.add(rig.mesh);
      this.slots.push({ rig, walk: new Locomotion(i), key: null, ready: false, drawn: false, tick: i });
    }
  }

  /** Start a frame: nobody is drawn yet */
  begin(): void {
    this.frame++;
    this.dressed = false;
    for (const s of this.slots) s.drawn = false;
  }

  /**
   * Draw one person this frame, at `position` turned `yaw` (or `quaternion`), posed and dressed; `distance` from the camera, `onScreen`
   * if any of them is in the picture. `move`: how they go over the ground, for the stride and all that comes with it (without it `pose` has
   * its own phase, amount and speed). Returns their rig (the hand for a held thing: heroHand), or null with the pool full or while they
   * wait to be dressed
   */
  draw(key: string, position: THREE.Vector3, rotation: number | THREE.Quaternion, pose: HeroPose, dress: HeroDress, distance: number, onScreen = true, move: MotionInput | null = null, dt = 1 / 60): HeroRig | null {
    let slot = this.slots.find((s) => s.key === key);
    if (!slot) {
      // back again in the same clothes: nothing to build
      slot = this.slots.find((s) => s.key === null && !s.rig.needs(dress)) ?? this.slots.find((s) => s.key === null);
      if (!slot) return null;
      slot.key = key;
      slot.ready = !slot.rig.needs(dress);
      slot.tick = this.frame; // pose on arrival
      slot.walk = new Locomotion(seedOf(key));
    }
    slot.drawn = true;
    const { rig } = slot;
    if (rig.needs(dress) && !this.dressed) {
      rig.dress(dress);
      this.dressed = true;
      slot.ready = true;
    }
    const motion = move ? slot.walk.step(dt, move) : null;
    rig.mesh.visible = onScreen && slot.ready;
    if (!slot.ready) return null;
    rig.mesh.position.copy(position);
    if (typeof rotation === 'number') rig.mesh.quaternion.setFromAxisAngle(_up, rotation);
    else rig.mesh.quaternion.copy(rotation);
    const u = rig.uniforms;
    u.uTint.value = dress.tint ? 1 : 0;
    if (dress.tint) u.uShirt.value.copy(dress.tint);
    u.uPhone.value = dress.phone ?? 0;
    u.uStick.value = dress.stick ?? 0;
    u.uShutter.value = dress.shutter ?? 0;
    heroFace(u, motion, (pose.emoteW ?? 0) > 0.3 || (pose.selfie ?? 0) > 0.3 || (pose.greet ?? 0) > 0.4);
    // off the picture: no pose. Far: every third frame
    if (onScreen && (distance < HERO_FAR || (this.frame - slot.tick) % 3 === 0)) {
      if (motion) {
        pose.motion = motion;
        pose.phase = motion.phase;
        pose.amount = 0.85 * motion.amount;
        pose.speed = motion.speed;
      } else pose.motion = null;
      poseHero(rig, pose);
    }
    return rig;
  }

  /** End a frame: whoever was not drawn has left (their slot is free), and unused rigs are hidden */
  end(): void {
    for (const s of this.slots)
      if (!s.drawn) {
        s.key = null;
        s.rig.mesh.visible = false;
      }
  }

  /** How many are in the picture this frame (each is one draw call) */
  get visibleCount(): number {
    return this.slots.filter((s) => s.rig.mesh.visible).length;
  }

  /** The palm of a drawn rig, in its own frame */
  hand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
    return heroHand(rig, out);
  }

  dispose(): void {
    for (const s of this.slots) s.rig.dispose();
    this.group.clear();
  }
}

const _up = new THREE.Vector3(0, 1, 0);
