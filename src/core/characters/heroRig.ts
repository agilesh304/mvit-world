import * as THREE from 'three';
import type { AvatarStyle } from './avatarMesh';
import { carryArm, CARRY } from './avatarMesh';
import { BIKE, RIDER, pedalAt } from '../world/bicycle';
import { emotePose, newEmotePose } from './emotePose';
import { emoteKind } from '../presence/emotes';
import { bodyKey, type BodyRequest } from '../avatar/body';
import { AvatarPaint, createHeroMaterial, dropBody, takeBody, type HeroUniforms } from '../avatar/skin';
import { BONE_PARENT, ELBOW_STRAIGHT, HERO_BONE, HERO_HIP_Y, handFrame, heroJoints } from '../avatar/skeleton';
import { FOOT, footCycle, footStep, hipBob, newFootStep, runOf, sprintOf, type Motion } from '../avatar/gait';
import { defaultLook, type AvatarLookSpec } from '../avatar/spec';

export { HERO_BONE, HERO_HIP_Y, heroJoints };
export { PHONE, KIND as PHONE_KINDS, heroForearm } from '../avatar/body';
export type { HeroUniforms };

/**
 * The player's avatar in motion: one skinned mesh on an articulated skeleton (avatar/skeleton.ts), dressed from its look (avatar/body.ts,
 * avatar/paint.ts), one material: one draw call, whatever it wears.
 *
 * `poseHero()` sets every joint for one frame. The legs are solved from where the feet are (avatar/gait.ts): planted feet stay planted, the
 * knees bend to let them. Everything the first hero could do is kept with the same numbers: carrying, waving, seats, the cycle, the kick,
 * greetings, Selfie Mode and the quick reactions. N is the -X side (the avatar's right), P the +X side (the arm that carries and waves).
 */
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const unit = (v: number | undefined): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v as number)) : 0);
const num = (v: number | undefined): number => (Number.isFinite(v) ? (v as number) : 0);

/** The old avatar's hip height: seats place bodies by it (SEATED_LIFT), so a seated hero is lifted by the difference */
const OLD_HIP_Y = 0.71;

/** Everything one avatar wears: its look, and what the campus puts on it (the wardrobe's pieces, the Santa hat, the ID's state) */
export interface HeroDressing {
  look: AvatarLookSpec;
  style: AvatarStyle;
  shirt: string;
  /** the wardrobe's bits (data/wardrobe.ts `wearBits`): cap 1, backpack 2, glasses 4, press badge 8, gold lanyard 16 */
  wear?: number;
  hat?: boolean;
  /** the cap's colour (the department's); the shirt's without one */
  cap?: string;
  /** the ID worn on the chest; the look's own choice when not given */
  id?: boolean;
}

export interface HeroRig {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  uniforms: HeroUniforms;
  /** Dress it; true when something had to be built or painted (the crowd spreads those over frames) */
  dress(d: HeroDressing): boolean;
  /** Would dress() have work to do? */
  needs(d: HeroDressing): boolean;
  dispose(): void;
}

/** The mesh a dressing asks for */
export function heroBody(d: HeroDressing, far: boolean): BodyRequest {
  const wear = d.wear ?? 0;
  const look = { ...d.look };
  if (wear & 4 && !look.glasses) look.glasses = 2;
  if (d.id !== undefined) look.id = d.id ? 1 : 0;
  return { look, style: d.style, hat: d.hat ? 'santa' : wear & 1 ? 'cap' : 'none', cap: d.cap ?? d.shirt, press: !!(wear & 8), gold: !!(wear & 16), pack: !!(wear & 2), far };
}

/** One avatar: the skinned mesh (one draw call) and its bones; pose it with poseHero(). `far` for another player: half the triangles and texture */
export function createHeroRig(far = false): HeroRig {
  const J = heroJoints();
  const bones = J.pos.map(() => new THREE.Bone());
  bones.forEach((bone, i) => {
    const p = BONE_PARENT[i];
    bone.name = Object.keys(HERO_BONE)[i];
    bone.position.copy(J.pos[i]);
    if (p >= 0) {
      bone.position.sub(J.pos[p]);
      bones[p].add(bone);
    }
  });
  const paint = new AvatarPaint(far ? 512 : 1024);
  const material = createHeroMaterial(paint.texture);
  let body = takeBody(heroBody({ look: defaultLook('boy'), style: 'boy', shirt: '#7fb9c6' }, far));
  const mesh = new THREE.SkinnedMesh(body.geometry, material);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.name = 'player-hero';
  mesh.frustumCulled = false;
  mesh.castShadow = false; // the blob under the feet is its shadow, as for every moving body
  mesh.receiveShadow = true;
  const key = (d: HeroDressing) => `${bodyKey(heroBody(d, far))}|${d.shirt}|${Object.values(d.look).join('.')}`;
  let worn = '';
  let kept = true;
  return {
    mesh,
    bones,
    uniforms: material.userData.hero,
    needs: (d) => key(d) !== worn,
    dress(d) {
      const k = key(d);
      if (k === worn) return false;
      worn = k;
      const q = heroBody(d, far);
      if (!kept || bodyKey(q) !== body.key) {
        const next = takeBody(q);
        mesh.geometry = next.geometry;
        if (kept) dropBody(body.key);
        kept = true;
        body = next;
      }
      paint.wear({ look: d.look, style: d.style, shirt: d.shirt }, material.userData.hero);
      return true;
    },
    // (dressed again afterwards it is whole again: React's development double run disposes a rig it goes on to use)
    dispose() {
      if (kept) dropBody(body.key);
      kept = false;
      worn = '';
      paint.dispose();
      mesh.skeleton.dispose();
      material.dispose();
    },
  };
}

/** Everything that poses the avatar for one frame. The stride, carry, wave, sit, lean and hip channels mean what they mean on the old avatar */
export interface HeroPose {
  /** stride phase (radians) and amount (0 standing, 0.85 and up striding) */
  phase: number;
  amount: number;
  /** ground speed, units a second: the stride's own shape (avatar/gait.ts) */
  speed: number;
  /** knees and hips bent: a seat or a crouch (0..1) */
  sit: number;
  /** a bench under the hero (0..1): lifts the body to the old avatar's seat height */
  seat: number;
  /** the carrying arm (carryPose()/raisedArm(): 0 none .. 4.5 aim) */
  arm: number;
  wave: number;
  /** upper body bent forward at the hips (radians) and the legs turned (radians), Ground League */
  lean: number;
  hip: number;
  /** a kick under way: 0 none, then 0..1 through it */
  kick: number;
  /** seconds, for the idle look and breathing */
  time: number;
  /** this hero's idle phase */
  idle: number;
  /** the head stays still (a match: the eyes are on the aim) */
  steady: boolean;
  /** momentum, the lag of a turn, the give of the knees, where the head looks (avatar/gait.ts `Locomotion`); without it the body just strides */
  motion?: Motion | null;
  /** Selfie Mode (core/selfie): 0..1 of the phone raised in the left (P) hand, the right arm's pose (0 chill, 1 wave, 2 flex) and how high
   *  the lens is over the face (radians). Not a channel of the old avatar: it only ever overrides the arms and the head */
  selfie?: number;
  selfiePose?: number;
  selfiePitch?: number;
  /** where the phone hand aims, in the hero's own frame (selfieArmTarget): the arm runs out of the picture's bottom edge to the lens */
  selfieHand?: THREE.Vector3 | null;
  /** the lens is not in the hand (a postcard): the left arm hangs as it would, or flexes with the right; how far the head turns to the lens */
  selfieFree?: boolean;
  selfieTurn?: number;
  /** A greeting (presence/greet.ts): 0..1 of the right (N) hand out, and where its palm goes in the hero's own frame (`GREET_HAND` plus the
   *  move's motion). Selfie Mode's arms win over it */
  greet?: number;
  greetHand?: THREE.Vector3 | null;
  /** On a cycle (world/bicycle.ts): 0..1 of the body on the saddle, the crank's turn and the bars' steer. The hips go up onto the saddle,
   *  the feet stay on the pedals (`rideLeg()`), the hands on the grips and the back leans to the bars; a wave takes the left hand off */
  ride?: number;
  rideCrank?: number;
  rideSteer?: number;
  /** A quick reaction (presence/emotes.ts): its code, how far in the body is (0..1) and the seconds since it began. emotePose.ts has the pose;
   *  Selfie Mode's arms win over it, a stride keeps its legs */
  emote?: number;
  emoteW?: number;
  emoteT?: number;
}

type Arm = readonly [number, number, number, number, number];
/**
 * Selfie Mode's arms, as [shoulder swing (negative forward), twist about the upright, out to the side (+ is out for P, - for N),
 * elbow bend (negative), forearm out]. The phone arm is aimed each frame at `selfieHand` (selfieArm()); this is where it rests without one:
 * forward and a little down, nearly straight
 */
const SELFIE_ELBOW = -0.12;
const SELFIE_PHONE = [-1.15, 0.5, 0, SELFIE_ELBOW, 0] as const;
/** A postcard's left arm at rest: a little out from the body, the elbow loose */
const SELFIE_REST = [0.03, 0, 0.1, -0.16, 0] as const;
/** The other arm: hand on the hip, a wave, a bicep flex with the elbow kept near the body (not out into the people beside). Functions of
 *  the time for the moving ones */
const SELFIE_FREE: ReadonlyArray<(t: number) => Arm> = [
  () => [0.12, 0, -0.5, -0.1, 1.85],
  (t) => [-0.22, 0, -(2.55 + 0.1 * Math.sin(t * 9)), 0, -(0.25 + 0.55 * Math.sin(t * 9))],
  (t) => [-0.62, 0.5, -0.72, -0.2, -2.05 - 0.1 * Math.max(0, Math.sin(t * 3.2))],
];

/** The P (left, carrying) shoulder in the hero's own frame, arms hanging: the phone arm turns about it */
export function heroShoulderP(out: THREE.Vector3): THREE.Vector3 {
  return out.copy(heroJoints().pos[HERO_BONE.armP]);
}

const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
const _w = new THREE.Vector3();
const _e = new THREE.Vector3();
/** Shoulder to palm of the P arm with the elbow bent `elbow` (negative: forward) */
function armReach(elbow: number): THREE.Vector3 {
  const J = heroJoints();
  _e.subVectors(J.pos[HERO_BONE.palmP], J.pos[HERO_BONE.foreP]).applyAxisAngle(X, elbow);
  return _w.subVectors(J.pos[HERO_BONE.foreP], J.pos[HERO_BONE.armP]).add(_e);
}
/** Shoulder to palm with the phone arm's elbow (the reach the arm is aimed with) */
const phoneArm = (): THREE.Vector3 => armReach(SELFIE_ELBOW);
/** The phone arm's length, shoulder to palm */
export const heroArmLength = (): number => phoneArm().length();

const _aim = new THREE.Vector3();
const _mirror = new THREE.Vector3();
/** The phone arm aimed at `target` (the arms' rest frame): aimArm with the phone's nearly straight elbow */
const selfieArm = (target: THREE.Vector3): Arm | null => aimArm(phoneArm(), SELFIE_ELBOW, target);

/**
 * A palm on `target` (the arms' rest frame): the P arm, or with `mirrored` the N arm, which is aimed as the P arm would be at the mirrored
 * point and mirrored back (the twist and the turn out change sign). The elbow bends just enough for the shoulder-to-palm reach to be the
 * target's distance (as straight as the arm goes when it is further). A handshake, a fist bump, a grip
 */
function reachArm(target: THREE.Vector3, mirrored: boolean): Arm | null {
  _mirror.set(mirrored ? -target.x : target.x, target.y, target.z);
  const want = _aim.subVectors(_mirror, heroJoints().pos[HERO_BONE.armP]).length();
  // the reach shrinks as the elbow bends: bisect the bend for the wanted reach
  let lo = -2.3;
  let hi = ELBOW_STRAIGHT - 0.02;
  if (armReach(hi).length() <= want) lo = hi;
  else
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (armReach(mid).length() < want) lo = mid;
      else hi = mid;
    }
  const r = aimArm(armReach(lo), lo, _mirror);
  return r && mirrored ? [r[0], -r[1], -r[2], r[3], -r[4]] : r;
}

/**
 * The P arm, shoulder-to-palm `w` with the elbow at `elbow`, aimed at `target` (the arms' rest frame): the shoulder's swing about X then the
 * twist about the upright (`setRot`'s order, no turn out), in closed form. The swing brings the arm to the target's height, the twist round
 * to its bearing. Null if it cannot be aimed
 */
function aimArm(w: THREE.Vector3, elbow: number, target: THREE.Vector3): Arm | null {
  _aim.subVectors(target, heroJoints().pos[HERO_BONE.armP]);
  const len = _aim.length();
  if (!(len > 1e-4)) return null;
  _aim.divideScalar(len);
  // after the swing s: y = wy cos s - wz sin s, which must be |w| times the aim's height
  const A = w.y;
  const B = -w.z;
  const r = Math.hypot(A, B);
  const k = Math.min(1, Math.max(-1, (w.length() * _aim.y) / r));
  // A cos s + B sin s = r cos(s - atan2(B, A)): the forward (negative) solution
  const base = Math.atan2(B, A);
  const c = Math.acos(k);
  const s1 = base - c;
  const s2 = base + c;
  const swing = Math.abs(wrap(s1 + 1.2)) < Math.abs(wrap(s2 + 1.2)) ? wrap(s1) : wrap(s2);
  const sx = w.x;
  const sz = w.y * Math.sin(swing) + w.z * Math.cos(swing);
  const twist = wrap(Math.atan2(_aim.x, _aim.z) - Math.atan2(sx, sz));
  return Number.isFinite(swing) && Number.isFinite(twist) ? [swing, twist, 0, elbow, 0] : null;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// ---- legs
/** The sole under the ball of the foot, standing flat: forward of the body's middle line, on the ground. It goes on the pedal */
const FOOT_BALL = { y: 0.0, z: 0.06 } as const;
/** The flat foot's ankle from its ball */
const ankleOver = (): { y: number; z: number } => ({ y: FOOT.ankle, z: heroJoints().pos[HERO_BONE.footP].z - FOOT_BALL.z });
/** The longest a leg reaches, hip joint to ankle, with a breath of a bend left in it */
const LEG = (() => {
  const J = heroJoints();
  const [h, k, a] = [J.pos[HERO_BONE.thighP], J.pos[HERO_BONE.shinP], J.pos[HERO_BONE.footP]];
  const [v1y, v1z, v2y, v2z] = [k.y - h.y, k.z - h.z, a.y - k.y, a.z - k.z];
  const L1 = Math.hypot(v1y, v1z);
  const L2 = Math.hypot(v2y, v2z);
  return { v1y, v1z, v2y, v2z, L1, L2, reach: (L1 + L2) * 0.9985, a1: Math.atan2(-v1z, -v1y), a2: Math.atan2(-v2z, -v2y), out: Math.atan2(a.x - h.x, h.y - a.y), z: h.z };
})();
/** Thigh and knee (setRot's angles: the thigh negative forward, the knee positive bent) that bring the ankle `down` under and `ahead` of the hip joint */
function solveLeg(down: number, ahead: number): readonly [number, number] {
  const { L1, L2, a1, a2 } = LEG;
  const d = Math.min(LEG.reach, Math.max(Math.abs(L1 - L2) + 0.03, Math.hypot(down, ahead)));
  const to = Math.atan2(-ahead, down);
  const alpha = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const thighAng = to - alpha;
  const ky = Math.cos(thighAng) * L1;
  const kz = -Math.sin(thighAng) * L1;
  const scale = d / (Math.hypot(down, ahead) || 1);
  const shinAng = Math.atan2(-(ahead * scale - kz), down * scale - ky);
  return [thighAng - a1, wrap(shinAng - a2 - (thighAng - a1))];
}
/** A leg for the ball of its flat foot on `ty, tz` (the hero's frame, y up and z forward), the hip joint `hipY` high: a pedal, a stance */
export function rideLeg(hipY: number, ty: number, tz: number): readonly [number, number] {
  const a = ankleOver();
  return solveLeg(hipY - (ty + a.y), tz + a.z - LEG.z);
}
/** The ball of a flat foot after rideLeg() (the hero's frame): verify holds it on the pedal */
export function rideFoot(hipY: number, thigh: number, knee: number): { y: number; z: number } {
  const turn = (y: number, z: number, a: number): [number, number] => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const [ay, az] = turn(LEG.v1y, LEG.v1z, thigh);
  const [by, bz] = turn(LEG.v2y, LEG.v2z, thigh + knee);
  const a = ankleOver();
  return { y: hipY + ay + by - a.y, z: LEG.z + az + bz - a.z };
}

const _bikeAxis = new THREE.Vector3();
const _bikeHead = new THREE.Vector3();
/**
 * A grip of the bars (side +1 the left, P; -1 the right, N), turned `steer` about the head tube, in the hero's frame (the bike stands
 * RIDER.back ahead of the body)
 */
export function rideGrip(side: 1 | -1, steer: number, out: THREE.Vector3): THREE.Vector3 {
  _bikeHead.set(...BIKE.head.bottom);
  _bikeAxis.set(...BIKE.head.top).sub(_bikeHead).normalize();
  out.set(side * BIKE.grips[0], BIKE.grips[1], BIKE.grips[2]).sub(_bikeHead).applyAxisAngle(_bikeAxis, steer).add(_bikeHead);
  out.z += RIDER.back;
  return out;
}

export const HERO_KICK_SECONDS = 0.62;
/** The kick, as keys over its 0..1: thigh (negative forward), knee (positive bent), lean back, arms flung */
const KICK_KEYS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 0, 0, 0],
  [0.28, 0.55, 1.5, 0.05, 0.35],
  [0.44, -1.35, 0.15, -0.18, 0.7],
  [0.56, -1.45, 0.08, -0.2, 0.7],
  [0.78, -0.4, 0.5, -0.05, 0.3],
  [1, 0, 0, 0, 0],
];
/** Where in its 0..1 the kick's foot is furthest forward: Oru Kal's strike timing (`KICK.contact` in seconds) follows it, verify checks */
export const HERO_KICK_CONTACT = KICK_KEYS[2][0];
function kickAt(k: number): [number, number, number, number] {
  for (let i = 1; i < KICK_KEYS.length; i++) {
    const [t1, ...b] = KICK_KEYS[i];
    const [t0, ...a] = KICK_KEYS[i - 1];
    if (k <= t1) {
      const t = smooth(0, 1, (k - t0) / (t1 - t0));
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
    }
  }
  return [0, 0, 0, 0];
}

const qx = new THREE.Quaternion();
const qy = new THREE.Quaternion();
function setRot(bone: THREE.Bone, x: number, y = 0, z = 0): void {
  // z after y after x, as the old shader turns an arm: swing, then twist, then out to the side
  bone.quaternion.setFromAxisAngle(Z, z).multiply(qy.setFromAxisAngle(Y, y)).multiply(qx.setFromAxisAngle(X, x));
}

/** The sole sits this far over the pedal's axle (the pedal's own thickness) */
const RIDE_SOLE = 0.012;
const _bar = new THREE.Vector3();
const _emote = newEmotePose();
const _foot = newFootStep();
const _chest = new THREE.Matrix4();
const _local = new THREE.Matrix4();
const _hipQ = new THREE.Quaternion();
const _at = new THREE.Vector3();
/** A point of the hero's frame, taken into the arms' rest frame: where it would be if the back were straight. `_chest` is the chest's turn */
const toRest = (p: THREE.Vector3): THREE.Vector3 => _bar.copy(p).applyMatrix4(_chest);
const _grip = new THREE.Vector3();

/** How the fingers curl: [the three, the index finger], radians */
const HAND = { loose: [0.56, 0.44], fist: [1.75, 1.7], grip: [1.25, 1.15], open: [0.04, 0.02], point: [1.8, 0.02] } as const;
type Hand = readonly [number, number];

/** Pose the avatar's bones for one frame */
export function poseHero(rig: HeroRig, p: HeroPose): void {
  const B = rig.bones;
  const J = heroJoints();
  const m = p.motion ?? null;
  const sel = unit(p.selfie);
  const inEmote = unit(p.emoteW) * (1 - sel);
  const em = inEmote > 0 ? emotePose(p.emote ?? 0, p.emoteT ?? 0, _emote) : null;
  const kind = em ? emoteKind(p.emote ?? 0) : null;
  const ew = em ? inEmote * inEmote * (3 - 2 * inEmote) : 0;
  // running on the spot (PT Sir!): the reaction's own stride
  const phase = em?.run ? em.run.phase : num(p.phase);
  const speed = em?.run ? Math.max(num(p.speed), em.run.speed * ew) : num(p.speed);
  const own = Math.min(1, Math.max(0, num(p.amount) / 0.85));
  const go = em?.run ? Math.max(own, ew) : own;
  const still = 1 - go;
  const run = runOf(speed) * go;
  const sprint = sprintOf(speed) * go;
  const walk = go * (1 - runOf(speed));
  const breath = Math.sin(p.time * 1.9 + p.idle);
  const shift = Math.sin(p.time * 0.52 + p.idle * 2);
  const kick = p.kick > 0 && p.kick < 1 ? p.kick : 0;
  const kw = kick ? smooth(0, 0.08, kick) * (1 - smooth(0.88, 1, kick)) : 0;
  const [kThigh, kKnee, kLean, kArms] = kickAt(kick);
  const wave = Math.max(0, p.wave);
  const sit = p.sit;
  const up = 1 - Math.min(1, sit); // off a seat
  const selfiePose = Math.min(SELFIE_FREE.length - 1, Math.max(0, Math.round(p.selfiePose ?? 0)));
  // on a cycle: the hips up on the saddle and the back bent to the bars (the head kept up), legs and arms aimed below
  const rd = unit(p.ride);
  const crank = num(p.rideCrank);
  const steer = num(p.rideSteer);
  const free = 1 - rd;
  const air = m ? m.air * free * up : 0;
  const dip = m ? Math.max(0, m.dip) * free * up : 0;
  const pivot = m ? m.pivot * still * free * up : 0;

  // ---- hips: the stride's bob and sway, the pelvis turning with the leg in front, a turn's lag, the bank
  // the knee is furthest forward well before its foot lands, the more so the faster: the opposite arm goes with the knee, the hips and shoulders between
  const lead = 0.3 * walk + 1.05 * run;
  const st = Math.sin(phase + lead);
  const stHips = Math.sin(phase + lead * 0.5);
  const stChest = Math.sin(phase + lead * 0.7);
  const mid = Math.cos(phase - Math.PI / 2 - Math.PI * 0.32);
  const hipYaw = (0.13 * walk + 0.2 * run + 0.06 * sprint) * stHips + (m ? m.lagHips * 0.55 * (1 - 0.6 * go) * free * up : 0);
  const hipRoll = (-(0.055 * walk + 0.045 * run) * mid + (0.022 * shift * still + 0.05 * Math.sin(phase) * pivot) * (1 - ew) * up) * free;
  const bank = m ? m.bank * free * up : 0;
  const sway = (-0.02 * walk * mid - 0.008 * run * mid + 0.012 * shift * still * (1 - ew) * up) * free;
  const bob = hipBob(phase, speed) * go * free * up;
  let hipsY = J.pos[HERO_BONE.hips].y + bob + (OLD_HIP_Y - HERO_HIP_Y) * p.seat + RIDER.lift * rd - 0.03 * kw - 0.004 * still * up * free - 0.12 * dip + (em ? (em.hop - em.drop) * ew : 0);
  const bankX = -Math.sin(bank) * 0.05;
  const floor = em ? em.hop * ew : 0; // a hop takes the feet along

  const forward = (0.055 * walk + 0.15 * run + 0.13 * sprint) * free + p.lean + kLean * kw + 0.012 * breath * still + RIDER.lean * rd + (em ? em.lean * ew : 0) + (m ? (m.push * (1 - sit) + 0.32 * dip + 0.12 * air) * free : 0);

  // ---- feet, then the hips lowered until both planted ones are in reach
  const planted = em?.feet ? ew * (1 - Math.min(1, own * 1.6)) : 0;
  const feet = [1, -1].map((side) => {
    const right = side > 0;
    footStep(footCycle(phase, right), speed, _foot);
    const lift = Math.max(0, Math.sin(phase) * side) * 0.05 * pivot;
    const spread = 0.004 + (em ? em.spread * 0.55 * ew * still : 0);
    let z = lerp(J.pos[HERO_BONE.footP].z, _foot.z + J.pos[HERO_BONE.footP].z, go);
    let y = lerp(FOOT.ankle + lift, _foot.y, go);
    let pitch = _foot.pitch * go + 0.3 * lift * 10 * still;
    let toe = _foot.toe * go;
    let x = lerp(0.1 + spread, 0.1 - 0.02 * walk - 0.055 * run - 0.012 * sprint, go);
    if (air > 0) {
      // off the ground: one knee up, the other leg trailing, the toes hanging
      z = lerp(z, right ? 0.1 : -0.17, air);
      y = lerp(y, right ? 0.24 : 0.15, air);
      pitch = lerp(pitch, right ? 0.25 : 0.75, air);
      toe *= 1 - air;
    }
    if (em && planted > 0) {
      z = lerp(z, (right ? em.feet!.right : em.feet!.left) + J.pos[HERO_BONE.footP].z, planted);
      y = lerp(y, FOOT.ankle, planted);
      // the back foot of a lunge comes up on its ball
      const back = (right ? em.feet!.right : em.feet!.left) < -0.1 ? 0.42 : 0;
      pitch = lerp(pitch, back, planted);
      if (back) {
        y += (FOOT.ankle * (Math.cos(back) - 1) + FOOT.ball * Math.sin(back)) * planted;
        z += (FOOT.ankle * Math.sin(back) + FOOT.ball * (1 - Math.cos(back))) * planted;
        toe = lerp(toe, -back, planted);
      }
    }
    return { side, right, x: right ? -x : x, y: y + floor, z, pitch, toe, down: go < 0.5 || _foot.down };
  });
  if (rd < 1 && sit < 0.02 && !kw && air < 0.05)
    for (const f of feet) {
      if (!f.down) continue;
      const ahead = f.z - LEG.z;
      const across = Math.abs(f.x - sway) - 0.082;
      const most = f.y + Math.sqrt(Math.max(0.02, LEG.reach * LEG.reach - ahead * ahead - across * across));
      if (hipsY > most) hipsY = lerp(hipsY, most, free * (1 - Math.min(1, sit / 0.02)));
    }

  setRot(B[HERO_BONE.hips], 0, p.hip + hipYaw * up, hipRoll);
  B[HERO_BONE.hips].position.set(sway + bankX, hipsY, 0);
  _hipQ.copy(B[HERO_BONE.hips].quaternion).invert();

  // ---- legs
  for (const f of feet) {
    const { side, right } = f;
    const hipBone = J.pos[right ? HERO_BONE.thighN : HERO_BONE.thighP];
    // the ankle, from the hip joint, in the hips' own frame (the match's hip turn takes the feet along)
    _at.set(f.x, f.y, f.z);
    if (p.hip) _at.applyAxisAngle(Y, p.hip);
    _at.sub(B[HERO_BONE.hips].position).applyQuaternion(_hipQ);
    _at.x -= hipBone.x;
    _at.y -= hipBone.y - HERO_HIP_Y;
    _at.z -= hipBone.z;
    const sideways = Math.hypot(_at.x, _at.y);
    let out = Math.atan2(_at.x, -_at.y) + (right ? LEG.out : -LEG.out);
    let [thigh, knee] = solveLeg(sideways, _at.z);
    let pitch = f.pitch;
    let toe = f.toe;
    if (sit > 0) {
      // a seat, or a crouch: hips and knees bent alike, the feet flat
      thigh = lerp(thigh, thigh * up - 1.36 * sit, Math.min(1, sit * 4));
      knee = lerp(knee, knee * up + 1.36 * sit, Math.min(1, sit * 4));
      out *= up;
      pitch *= up;
      toe *= up;
    }
    if (rd > 0) {
      // the ball of the foot on its pedal: the left (P) leg on the left pedal, the right on the one half a turn on
      const pedal = pedalAt(crank, right ? -1 : 1);
      const [t, k] = rideLeg(hipsY, pedal.y + RIDE_SOLE, pedal.z + RIDER.back);
      thigh = lerp(thigh, t, rd);
      knee = lerp(knee, k, rd);
      out *= free;
      pitch *= free;
      toe *= free;
    }
    if (kw) {
      // the N leg (the hero's right) kicks; the other one bends under the weight
      thigh = lerp(thigh, right ? kThigh : thigh - 0.05, kw);
      knee = lerp(knee, right ? kKnee : knee + 0.08, kw);
      if (right) pitch = lerp(pitch, thigh + knee + 0.35, kw);
    }
    setRot(B[right ? HERO_BONE.thighN : HERO_BONE.thighP], thigh, 0, out);
    setRot(B[right ? HERO_BONE.shinN : HERO_BONE.shinP], knee);
    // the foot keeps its own tilt and heading, whatever the leg over it does
    setRot(B[right ? HERO_BONE.footN : HERO_BONE.footP], pitch - thigh - knee, -hipYaw * up * 0.9, -out - hipRoll);
    setRot(B[right ? HERO_BONE.toeN : HERO_BONE.toeP], toe);
    void side;
  }

  // ---- back: bent between the hips and the chest, the shoulders turning against the hips
  const against = (0.2 * walk + 0.36 * run + 0.1 * sprint) * stChest;
  const lag = m ? (m.lagChest - m.lagHips * 0.55) * (1 - 0.6 * go) * free * up : 0;
  // (on a cycle they turn with the bars: the outer arm reaches for its grip)
  const twist = -p.hip + (em ? em.twist * ew : 0) - against * up + lag * (1 - ew) + 0.72 * steer * rd;
  const spineRoll = -hipRoll * 0.6 - bank * 0.4;
  setRot(B[HERO_BONE.spine], forward * 0.5, twist * 0.4, spineRoll);
  setRot(B[HERO_BONE.chest], forward * 0.5, twist * 0.6, -hipRoll * 0.4 - bank * 0.35);

  // the chest's turn, to take a hand's target into the arms' rest frame
  B[HERO_BONE.hips].updateMatrix();
  B[HERO_BONE.spine].updateMatrix();
  B[HERO_BONE.chest].updateMatrix();
  _chest.multiplyMatrices(B[HERO_BONE.hips].matrix, _local.multiplyMatrices(B[HERO_BONE.spine].matrix, B[HERO_BONE.chest].matrix)).invert();
  _chest.premultiply(_local.makeTranslation(J.pos[HERO_BONE.chest].x, J.pos[HERO_BONE.chest].y, J.pos[HERO_BONE.chest].z));

  // ---- arms: the P arm carries and waves (CARRY in avatarMesh.ts)
  for (const side of [1, -1] as const) {
    const s = st * side;
    const carries = side < 0;
    const a = carryArm(carries ? p.arm : 0);
    let hand: Hand = HAND.loose;
    let curl = 1.1 * run;
    // opposite the leg: a walk's low easy swing from the shoulder, a run's bent pump that closes in front
    const fwd = Math.max(0, -s);
    const back = Math.max(0, s);
    let shoulder = (0.36 * walk + 0.62 * run + 0.2 * sprint) * s - 0.1 * run * fwd + 0.03 * breath * still - 0.26 * sit - 0.35 * air + 0.25 * dip;
    let elbow = -(0.2 * still + (0.14 + 0.14 * fwd) * walk + (1.34 + 0.42 * fwd - 0.34 * back + 0.14 * sprint) * run) - 0.56 * sit - 0.55 * air - 0.35 * dip;
    elbow = lerp(elbow, -a.elbow, a.hold);
    shoulder = lerp(shoulder, a.shoulder + CARRY.swing * s * go - 0.5 * sit, a.hold);
    // the carry twist's sense, mirrored for the N arm; a run's fists come in towards the middle
    let twist = lerp(-side * (0.5 * sit + (0.12 + 0.2 * fwd) * run), a.twist, a.hold);
    let out = -side * (0.035 * still + 0.05 * walk + 0.1 * run + 0.4 * air + 0.2 * dip) * (1 - a.hold);
    let elbowOut = 0;
    if (a.hold > 0.4) hand = HAND.grip;
    if (carries && wave > 0) {
      elbow *= 1 - wave;
      elbowOut = wave * (0.25 + 0.55 * Math.sin(p.time * 9));
      shoulder = shoulder * (1 - wave) - 0.22 * wave;
      out = lerp(out, 2.55 + 0.1 * Math.sin(p.time * 9), wave);
      if (wave > 0.4) hand = HAND.open;
    }
    if (kw) {
      // flung for balance: the kicking side's arm back, the other forward and out, low, a soft bend at the elbow
      const fling = kArms * kw;
      shoulder = lerp(shoulder, side > 0 ? 0.3 : -0.3, fling * (1 - a.hold));
      out += side * -0.34 * fling;
      elbow = lerp(elbow, side > 0 ? -0.42 : -0.5, fling * (1 - a.hold));
    }
    // the shader's twist turns the hand in across the body about the upright: Y by minus the twist
    twist = -twist;
    const to = (arm: Arm | null, k: number, shape: Hand | null = null) => {
      if (!arm || !(k > 0)) return;
      shoulder = lerp(shoulder, arm[0], k);
      twist = lerp(twist, arm[1], k);
      out = lerp(out, arm[2], k);
      elbow = lerp(elbow, arm[3], k);
      elbowOut = lerp(elbowOut, arm[4], k);
      if (shape && k > 0.4) {
        hand = shape;
        curl = 0;
      }
    };
    // the hands on the grips; a wave lets go of the left one
    if (rd > 0) to(reachArm(toRest(rideGrip(side > 0 ? -1 : 1, steer, _grip)), side > 0), rd * (carries ? 1 - Math.min(1, wave) : 1), HAND.grip);
    // a greeting: the right hand out to the partner's
    const gr = side > 0 && p.greetHand ? unit(p.greet) : 0;
    if (gr > 0) to(reachArm(toRest(p.greetHand as THREE.Vector3), true), gr, HAND.open);
    // a quick reaction: both arms are its own (running for it, they are the run's; a wave keeps its hand)
    if (em && !em.run && !(carries && wave > 0)) {
      const shape = kind === 'point' ? (side > 0 ? HAND.point : HAND.fist) : kind === 'hype' || kind === 'duel' ? HAND.fist : kind === 'pongal' ? HAND.open : kind === 'laugh' ? HAND.grip : null;
      to(side > 0 ? em.right : em.left, ew, kind === 'duel' && side > 0 ? HAND.grip : shape);
    }
    if (sel > 0) {
      // Selfie Mode: the phone in the P hand, the N arm in the chosen pose
      // (a postcard: the P arm is free too. It rests at the side, or mirrors the N arm's flex)
      const f = SELFIE_FREE[selfiePose](p.time);
      const arm: Arm = side > 0 ? f : p.selfieFree ? (selfiePose === 2 ? [f[0], -f[1], -f[2], f[3], -f[4]] : SELFIE_REST) : (p.selfieHand && selfieArm(toRest(p.selfieHand))) || SELFIE_PHONE;
      to(arm, sel, side > 0 || p.selfieFree ? (selfiePose === 0 ? HAND.fist : selfiePose === 1 ? HAND.open : HAND.fist) : HAND.grip);
    }
    const [upper, fore, fing, index] = side > 0 ? [HERO_BONE.armN, HERO_BONE.foreN, HERO_BONE.fingN, HERO_BONE.indexN] : [HERO_BONE.armP, HERO_BONE.foreP, HERO_BONE.fingP, HERO_BONE.indexP];
    setRot(B[upper], shoulder, twist, out);
    B[upper].position.y = J.pos[upper].y - J.pos[HERO_BONE.chest].y + 0.0028 * breath * still;
    setRot(B[fore], elbow, 0, elbowOut);
    setRot(B[fing], 0, 0, side * (hand[0] + curl));
    setRot(B[index], 0, 0, side * (hand[1] + curl));
  }

  // ---- head: level through a lean, the eyes ahead of a turn; in a selfie it turns to the lens over the left shoulder and tips up to it
  const look = p.steady ? 0 : m ? m.headYaw * (1 - ew * 0.85) * (1 - kw) : Math.sin(p.time * 0.55 + p.idle * 3) * 0.35 * still * (1 - Math.min(1, wave)) * (1 - kw) * (1 - ew);
  const level = -0.62 * (forward - (em ? em.lean * ew : 0) - RIDER.lean * rd - p.lean) + (m && !p.steady ? m.headPitch : 0);
  const nod = lerp(level, -0.55 * num(p.selfiePitch), sel) - 0.75 * RIDER.lean * rd + (em ? em.nod * ew : 0);
  const turn = lerp(look, p.selfieTurn ?? 0.3, sel) + (em ? em.turn * ew : 0) + against * up * 0.9 * (1 - sel) - (hipYaw * up - lag * 0.4) * 0.8 * (1 - sel);
  const tilt = lerp(bank * 0.55, p.selfieFree ? 0 : 0.06, sel) + (em ? em.tilt * ew : 0);
  setRot(B[HERO_BONE.neck], nod * 0.35, turn * 0.35, tilt * 0.35);
  setRot(B[HERO_BONE.head], nod * 0.65, turn * 0.65, tilt * 0.65);
  // a ponytail streams back with the pace and swings with the steps
  setRot(B[HERO_BONE.tail], 0.5 * run + 0.25 * sprint + 0.1 * Math.sin(phase * 2) * go + forward * 0.5 + 0.015 * breath, 0, 0.22 * Math.sin(phase + 0.7) * go + (m ? m.lagChest * 0.5 : 0));
}

const _m = new THREE.Matrix4();
const _palm = new THREE.Vector3();
/** A bone's matrix in the hero's own frame (soles at 0, facing +Z), after poseHero() */
function boneMatrix(rig: HeroRig, bone: number): THREE.Matrix4 {
  let b: THREE.Object3D | null = rig.bones[bone];
  _m.identity();
  while (b && b !== rig.mesh) {
    b.updateMatrix();
    _m.premultiply(b.matrix);
    b = b.parent;
  }
  return _m;
}
/** The carrying palm in the hero's own frame, after poseHero(): the snack and the gear go here */
export function heroHand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
  return out.setFromMatrixPosition(boneMatrix(rig, HERO_BONE.palmP));
}
/** The right (N) palm in the hero's own frame, after poseHero(): the greeting hand (the P palm mirrored, from the N wrist) */
export function heroGreetHand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
  const J = heroJoints();
  const palm = J.pos[HERO_BONE.palmP];
  _palm.set(-palm.x, palm.y, palm.z).sub(J.pos[HERO_BONE.handN]);
  return out.copy(_palm).applyMatrix4(boneMatrix(rig, HERO_BONE.handN));
}
/** The tip of the right index finger, and the ball and heel of a foot, in the hero's own frame (verify, the point) */
export function heroMark(rig: HeroRig, mark: 'tipN' | 'ballN' | 'ballP' | 'heelN' | 'heelP' | 'ankleN' | 'ankleP', out: THREE.Vector3): THREE.Vector3 {
  if (mark === 'tipN') {
    const { along } = handFrame();
    return out.set(-along.x, along.y, along.z).multiplyScalar(0.08).applyMatrix4(boneMatrix(rig, HERO_BONE.indexN));
  }
  const n = mark.endsWith('N');
  if (mark.startsWith('ankle')) return out.setFromMatrixPosition(boneMatrix(rig, n ? HERO_BONE.footN : HERO_BONE.footP));
  return out.set(0, -FOOT.ankle, mark.startsWith('heel') ? -FOOT.heel : FOOT.ball).applyMatrix4(boneMatrix(rig, n ? HERO_BONE.footN : HERO_BONE.footP));
}

/** The face for this frame: a mood of the motion's, or a grin while a reaction or a selfie is on */
export function heroFace(u: HeroUniforms, m: Motion | null, grin = false): void {
  u.uEyes.value = grin ? 4 : m ? m.eyes : 0;
  u.uMouth.value = grin ? 1 : m ? m.mouth : 0;
}

/** Triangles in one hero's draw call as it is dressed now */
export function heroTriangles(rig: HeroRig): number {
  const g = rig.mesh.geometry;
  return (g.index ? g.index.count : g.attributes.position.count) / 3;
}

/** The new avatar is drawn unless switched off: `?hero=0` (kept on the device; `?hero=1` turns it back on) */
export const HERO_KEY = 'mvit_world_hero';
export function heroEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const q = new URLSearchParams(window.location.search).get('hero');
    if (q === '0' || q === '1') window.localStorage.setItem(HERO_KEY, q);
    return window.localStorage.getItem(HERO_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Ask the player's hero for a kick (K on a keyboard, the Kick button on a phone; Oru Kal's stone listens to the same count). Picked up on the next frame */
export const heroActions = { kick: 0 };
export function heroKick(): void {
  heroActions.kick++;
}
/** For shots: `?kick=0.5` holds the kick at that point of its 0..1 */
export function heldKick(): number | null {
  if (typeof window === 'undefined') return null;
  const v = Number(new URLSearchParams(window.location.search).get('kick'));
  return new URLSearchParams(window.location.search).has('kick') && Number.isFinite(v) ? Math.min(0.999, Math.max(0.001, v)) : null;
}
