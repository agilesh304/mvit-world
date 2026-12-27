import * as THREE from 'three';
import { HERO_FAR } from '../characters/heroCrowd';
import { createFigureRig, figureFace, poseFigure, type Dressing, type FigurePose, type FigureRig } from './rig';
import { Locomotion, type MotionInput } from './gait';

/**
 * Other people who are the girl or the neutral character: remote students on campus, some athletes of a Ground League match, a rival at the bench.
 * It goes beside the OG's `HeroCrowd` and keeps the same terms:
 *
 * - At most `size` rigs, each one draw call whatever its person wears, and none made before somebody needs it. The caller counts both crowds
 *   together against the one limit (`HERO_REMOTES`), so a campus full of either costs what it cost before.
 * - People take a slot by key and give it back when they are not drawn in a frame. With none free `draw` returns null and the caller draws that
 *   person on the instanced body.
 * - Dressing somebody builds their mesh and paints their texture: one person a frame, the others wait a frame or two as the instanced body.
 * - Each slot carries its person's own momentum (gait.ts), so everyone leans, turns, looks round and blinks for themselves.
 * - Off-screen ones are hidden and not posed; far ones are posed every third frame. No rig casts into the shadow map
 */
export interface FigureDress extends Dressing {
  /** the shirt's colour right now, over the painted one (a match's jersey taking the other team's colour); none leaves it as painted */
  tint?: THREE.Color | null;
  /** Selfie Mode's phone in the hand (1) or not, on the stick (1), and the shutter's flash (0..1); none when left out */
  phone?: number;
  stick?: number;
  shutter?: number;
}

interface Slot {
  rig: FigureRig;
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
const _up = new THREE.Vector3(0, 1, 0);

export class FigureCrowd {
  readonly group = new THREE.Group();
  private readonly slots: Slot[] = [];
  private frame = 0;
  private dressed = false;

  /** `far` false: the player's own full detail (the classroom's bench, seen from right behind) */
  constructor(
    readonly size: number,
    private readonly far = true
  ) {
    this.group.name = 'figure-crowd';
  }

  /** Start a frame: nobody is drawn yet */
  begin(): void {
    this.frame++;
    this.dressed = false;
    for (const s of this.slots) s.drawn = false;
  }

  private free(dress: FigureDress): Slot | null {
    // back again in the same clothes: nothing to build
    const found = this.slots.find((s) => s.key === null && !s.rig.needs(dress)) ?? this.slots.find((s) => s.key === null);
    if (found || this.slots.length >= this.size) return found ?? null;
    const rig = createFigureRig(this.far);
    rig.mesh.name = 'figure-remote';
    rig.mesh.visible = false;
    this.group.add(rig.mesh);
    const slot: Slot = { rig, walk: new Locomotion(), key: null, ready: false, drawn: false, tick: 0 };
    this.slots.push(slot);
    return slot;
  }

  /**
   * Draw one person this frame, at `position` turned `yaw` (or `quaternion`), posed and dressed; `distance` from the camera, `onScreen`
   * if any of them is in the picture. `move`: how they go over the ground, for the stride and all that comes with it (without it `pose` has
   * its own phase, amount and speed). Returns their rig (the hand for a held thing: figureHand), or null with no slot free or while they
   * wait to be dressed
   */
  draw(key: string, position: THREE.Vector3, rotation: number | THREE.Quaternion, pose: FigurePose, dress: FigureDress, distance: number, onScreen = true, move: MotionInput | null = null, dt = 1 / 60): FigureRig | null {
    let slot = this.slots.find((s) => s.key === key) ?? null;
    if (!slot) {
      slot = this.free(dress);
      if (!slot) return null;
      slot.key = key;
      slot.ready = !slot.rig.needs(dress);
      slot.tick = this.frame; // pose on arrival
      slot.walk = new Locomotion(seedOf(key));
    }
    slot.drawn = true;
    const { rig } = slot;
    if (!this.dressed && rig.dress(dress)) {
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
    figureFace(u, motion, (pose.emoteW ?? 0) > 0.3 || (pose.selfie ?? 0) > 0.3 || (pose.greet ?? 0) > 0.4);
    // off the picture: no pose. Far: every third frame
    if (onScreen && (distance < HERO_FAR || (this.frame - slot.tick) % 3 === 0)) {
      if (motion) {
        pose.motion = motion;
        pose.phase = motion.phase;
        pose.amount = 0.85 * motion.amount;
        pose.speed = motion.speed;
      } else pose.motion = null;
      poseFigure(rig, pose);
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

  /** How many are in the picture this frame (each is one draw call), and how many have been made */
  get visibleCount(): number {
    return this.slots.filter((s) => s.rig.mesh.visible).length;
  }
  get made(): number {
    return this.slots.length;
  }

  dispose(): void {
    for (const s of this.slots) s.rig.dispose();
    this.slots.length = 0;
    this.group.clear();
  }
}
