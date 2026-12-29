import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { HeroLook } from '../data/look';
import { wearLook } from './heroLook';
import { PACK_COLOUR, createHeroMaterial, createHeroRig, dressHero, heroArmLength, heroHand, heroShoulderP, poseHero, type HeroPose, type HeroRig } from './heroRig';
import { SELFIE, selfieArmTarget, selfieLens } from '../selfie/selfie';

/**
 * Other people drawn as the hero: remote students on campus, and the other athletes of a Ground League match.
 *
 * - A pool of `size` clones of one cached base rig (`SkeletonUtils.clone`): every clone shares the base's geometry and the atlas, and has
 *   its own bones and its own material (fade, jersey, hat, look preset; one shader program for all). Nothing shared is ever disposed here.
 * - People take a slot by key when they come into reach and give it back when they are not drawn in a frame (join and leave). With the pool
 *   full, `draw` returns null and the caller draws that person as before (the instanced avatar): the pool's size caps the draw calls.
 * - Each visible clone is one draw call; off-screen ones are hidden and not posed; far ones are posed every third frame.
 * - No clone casts into the shadow map: the callers' blob shadows go under them, as under everyone.
 */

/** Looks for remote students, so a lobby is not one face over and over: skin tone, trousers (colour, how much of it) */
export const HERO_LOOKS: ReadonlyArray<{ skin: readonly [number, number, number]; trouser: string; mix: number }> = [
  { skin: [1, 1, 1], trouser: '#1d2330', mix: 0 },
  { skin: [1.12, 1.06, 1.02], trouser: '#2c3d5c', mix: 0.85 },
  { skin: [0.84, 0.82, 0.82], trouser: '#4d4236', mix: 0.8 },
  { skin: [0.95, 0.93, 0.92], trouser: '#3b4049', mix: 0.75 },
  { skin: [1.18, 1.1, 1.05], trouser: '#262626', mix: 0.5 },
  { skin: [0.9, 0.88, 0.88], trouser: '#5a5f6b', mix: 0.8 },
];
/** A stable look for a key (a peer id, an athlete) */
export function heroLookOf(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h % HERO_LOOKS.length;
}

export interface HeroDress {
  /** the shirt's colour and how much of it replaces the picture's cyan (1 a jersey or a remote student's colour) */
  shirt: THREE.ColorRepresentation;
  tint: number;
  /** the ID on (false: the torso without it) */
  id: boolean;
  hat: boolean;
  /** the wardrobe's bits (data/wardrobe.ts); the cap takes the shirt's colour */
  wear: number;
  /** HERO_LOOKS index */
  look: number;
  /** the look they chose themselves (data/look.ts), over the one above; none when left out */
  own?: HeroLook;
  /** Selfie Mode's phone in the hand (1) or not, on the stick (1), and the shutter's flash (0..1); none when left out */
  phone?: number;
  stick?: number;
  shutter?: number;
}

/** Remote students drawn as heroes at once on campus, nearest first (one draw call each; the rest keep the instanced body) */
export const HERO_REMOTES = 7;
/** Beyond this many units from the camera a clone is posed every third frame */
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

let base: HeroRig | null = null;
function baseRig(): HeroRig {
  if (!base) base = createHeroRig(true);
  return base;
}

interface Slot {
  rig: HeroRig;
  key: string | null;
  drawn: boolean;
  tick: number;
}

export class HeroCrowd {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];
  private frame = 0;

  constructor(readonly size: number) {
    this.group.name = 'hero-crowd';
    for (let i = 0; i < size; i++) {
      const mesh = cloneSkinned(baseRig().mesh) as THREE.SkinnedMesh;
      const material = createHeroMaterial();
      mesh.material = material;
      mesh.name = 'hero-remote';
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.visible = false;
      const rig: HeroRig = {
        mesh,
        bones: mesh.skeleton.bones,
        uniforms: material.userData.hero,
        dispose() {
          mesh.skeleton.dispose();
          material.dispose();
        },
      };
      this.group.add(mesh);
      this.slots.push({ rig, key: null, drawn: false, tick: i });
    }
  }

  /** Start a frame: nobody is drawn yet */
  begin(): void {
    this.frame++;
    for (const s of this.slots) s.drawn = false;
  }

  /**
   * Draw one person this frame, at `position` turned `yaw` (or `quaternion`), posed and dressed; `distance` from the camera, `onScreen`
   * if any of them is in the picture. Returns their rig (the hand for a held thing: heroHand), or null with the pool full
   */
  draw(key: string, position: THREE.Vector3, rotation: number | THREE.Quaternion, pose: HeroPose, dress: HeroDress, distance: number, onScreen = true): HeroRig | null {
    let slot = this.slots.find((s) => s.key === key);
    if (!slot) {
      slot = this.slots.find((s) => s.key === null);
      if (!slot) return null;
      slot.key = key;
      slot.tick = this.frame; // pose on arrival
    }
    slot.drawn = true;
    const { rig } = slot;
    rig.mesh.visible = onScreen;
    rig.mesh.position.copy(position);
    if (typeof rotation === 'number') rig.mesh.quaternion.setFromAxisAngle(_up, rotation);
    else rig.mesh.quaternion.copy(rotation);
    const u = rig.uniforms;
    u.uShirt.value.set(dress.shirt);
    u.uTint.value = dress.tint;
    u.uNoId.value = dress.id ? 0 : 1;
    dressHero(u, dress.wear, dress.hat, dress.shirt);
    u.uPhone.value = dress.phone ?? 0;
    u.uStick.value = dress.stick ?? 0;
    u.uShutter.value = dress.shutter ?? 0;
    const look = HERO_LOOKS[((dress.look % HERO_LOOKS.length) + HERO_LOOKS.length) % HERO_LOOKS.length];
    u.uSkinTone.value.setRGB(look.skin[0], look.skin[1], look.skin[2]);
    u.uTrouser.value.set(look.trouser);
    u.uTrouserMix.value = look.mix;
    const own = dress.own;
    if (own) {
      // a shirt they did not choose stays the department's colour, and the trousers this preset's
      wearLook(u, own, dress.shirt, dress.hat || (dress.wear & 1) === 1, dress.tint === 0 || own.shirt > 0 || own.weave > 0);
      if (!own.trousers) {
        u.uTrouser.value.set(look.trouser);
        u.uTrouserMix.value = look.mix;
      }
    } else {
      u.uWeave.value = u.uHairMix.value = u.uCut.value = 0;
      u.uPack.value.set(PACK_COLOUR);
    }
    // off the picture: no pose. Far: every third frame
    if (onScreen && (distance < HERO_FAR || (this.frame - slot.tick) % 3 === 0)) poseHero(rig, pose);
    return rig;
  }

  /** End a frame: whoever was not drawn has left (their slot is free), and unused clones are hidden */
  end(): void {
    for (const s of this.slots)
      if (!s.drawn) {
        s.key = null;
        s.rig.mesh.visible = false;
      }
  }

  /** How many clones are in the picture this frame (each is one draw call) */
  get visibleCount(): number {
    return this.slots.filter((s) => s.rig.mesh.visible).length;
  }

  /** The palm of a drawn rig, in its own frame */
  hand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
    return heroHand(rig, out);
  }

  /** The clones' own bones and materials; the shared geometry and atlas stay */
  dispose(): void {
    for (const s of this.slots) s.rig.dispose();
    this.group.clear();
  }
}

const _up = new THREE.Vector3(0, 1, 0);
