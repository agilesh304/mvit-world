import { ELBOW_STRAIGHT } from '../avatar/skeleton';
import { emoteKind, type EmoteKind } from '../presence/emotes';

/**
 * The quick reactions as poses (presence/emotes.ts says who is in which, and how far in), in plain numbers. heroRig.ts lays them over the
 * hero's own pose by their weight; the old body, which has one arm and a lean, gets `oldEmote()`. The point is the meme's: a lunge, the arm
 * shot out level like a punch, a fist on the hip, small jabs with every accusation.
 *
 * An arm is [shoulder swing (negative forward), twist about the upright, out to the side (+ is out for the left arm, P; - for the right, N),
 * elbow bend (negative), forearm out], as Selfie Mode's (heroRig.ts).
 */
export type ArmPose = [number, number, number, number, number];
export interface EmotePose {
  /** the back: bent forward, and turned about the upright (+ brings the right shoulder forward) */
  lean: number;
  twist: number;
  /** the hips under their standing height, and the whole body off the ground, units */
  drop: number;
  hop: number;
  /** the head on the back: nod (+ down), turn (+ to its left), tilt */
  nod: number;
  turn: number;
  tilt: number;
  /** the right (N) and the left (P) arm */
  right: ArmPose;
  left: ArmPose;
  /** the feet stand here (the ball of the foot ahead of the body, units), and the legs apart (radians each) */
  feet: { right: number; left: number } | null;
  spread: number;
  /** running on the spot: the stride's phase, amount and pace */
  run: { phase: number; amount: number; speed: number } | null;
}
export const newEmotePose = (): EmotePose => ({ lean: 0, twist: 0, drop: 0, hop: 0, nod: 0, turn: 0, tilt: 0, right: [0, 0, 0, 0, 0], left: [0, 0, 0, 0, 0], feet: null, spread: 0, run: null });

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const ease = (v: number): number => {
  const s = clamp(v);
  return s * s * (3 - 2 * s);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixArm = (out: ArmPose, a: ArmPose, b: ArmPose, t: number): void => {
  for (let i = 0; i < 5; i++) out[i] = mix(a[i], b[i], t);
};

/** A fist on the hip, the elbow out: the free hand of a point (Selfie Mode's chill, on the left) */
const ON_HIP: ArmPose = [0.12, 0, 0.5, -0.1, -1.85];
/** Cocked back by the ribs, before the arm shoots out */
const COCKED: ArmPose = [0.75, 0, -0.18, -2.0, 0];

/** When the arm of a point is out: the comic punch lands here, seconds */
export const POINT_LANDS = 0.24;
/** The jabs of a point after it has landed: one every so often, 0..1 */
export function pointJab(t: number): number {
  const u = (t - 0.95) % 1.35;
  return t > 0.95 && u < 0.3 ? Math.sin((Math.PI * u) / 0.3) : 0;
}

const POSES: Record<EmoteKind, (t: number, o: EmotePose) => void> = {
  point: (t, o) => {
    const wind = ease(t / 0.1);
    const shot = clamp((t - 0.1) / (POINT_LANDS - 0.1));
    // past the level and back, once: the punch
    const over = t > POINT_LANDS ? Math.exp(-(t - POINT_LANDS) * 9) * Math.cos((t - POINT_LANDS) * 22) : 0;
    const jab = pointJab(t);
    const out = shot * shot * (3 - 2 * shot);
    o.lean = mix(-0.1 * wind, 0.25, out) + 0.05 * over + 0.06 * jab;
    o.twist = mix(-0.25 * wind, 0.3, out) + 0.05 * jab;
    o.drop = 0.075 * out + 0.012 * jab;
    // the arm is level whatever the back does: a quarter turn, less the lean; straight ahead, whatever the shoulders do; and dead straight itself
    const level: ArmPose = [-1.56 - o.lean, 0.1 - o.twist, 0, ELBOW_STRAIGHT - 0.03 - 0.42 * jab * (1 - jab), 0];
    mixArm(o.right, COCKED, level, out);
    o.left = [...ON_HIP];
    // the eyes stay on whoever did it, the chin stuck out
    o.nod = -0.62 * o.lean + 0.07 * jab;
    o.turn = -o.twist;
    o.tilt = 0.07;
    o.feet = { right: 0.25 * out, left: -0.2 * out };
    o.spread = 0.07;
  },
  // the hand is the wave's own (HeroPose.wave); the body only opens up to it
  wave: (t, o) => {
    o.lean = -0.04;
    o.tilt = 0.1 * Math.sin(t * 4.5);
    o.right = [0.12, 0, -0.5, -0.1, 1.85];
  },
  laugh: (t, o) => {
    // doubled over, holding the belly; up for air with the head back; down again
    const up = ease((t - 1.15) / 0.35) * (1 - ease((t - 2.05) / 0.35));
    const shake = Math.sin(t * 27) * (0.55 + 0.45 * Math.sin(t * 5));
    o.lean = mix(0.62, -0.16, up) + 0.035 * shake;
    o.drop = mix(0.05, 0.015, up);
    o.hop = 0.006 * Math.max(0, shake);
    o.nod = mix(0.12, -0.42, up) + 0.05 * shake;
    o.turn = 0.12 * Math.sin(t * 3.1);
    o.tilt = 0.06 * Math.sin(t * 3.7);
    o.right = [-0.5 + 0.03 * shake, 0.55, -0.12, -1.42, 0];
    o.left = [-0.42 - 0.03 * shake, -0.55, 0.12, -1.52, 0];
    o.feet = { right: 0.05, left: -0.03 };
    o.spread = 0.09;
  },
  hype: (t, o) => {
    // both fists up, a hop on every beat
    const beat = t * 2.4;
    const u = beat % 1;
    const up = Math.sin(Math.PI * Math.min(1, u / 0.62));
    o.hop = 0.13 * Math.max(0, up) * (u < 0.62 ? 1 : 0);
    const pump = u < 0.62 ? up : 0;
    o.drop = u < 0.62 ? 0 : 0.05 * Math.sin((Math.PI * (u - 0.62)) / 0.38);
    o.lean = -0.07 + 0.05 * pump;
    o.nod = -0.2;
    o.turn = 0.18 * Math.sin(Math.PI * Math.floor(beat) + Math.PI / 2);
    o.right = [-2.55 - 0.3 * pump, 0, -0.16, -0.95 + 0.85 * pump, 0];
    o.left = [-2.55 - 0.3 * pump, 0, 0.16, -0.95 + 0.85 * pump, 0];
    o.spread = 0.08;
  },
  pt: (t, o) => {
    // flat out on the spot, looking back for him
    o.run = { phase: t * 15.5, amount: 1.2, speed: 8 };
    const back = ease((t - 0.35) / 0.2) * (1 - ease((t - 1.35) / 0.2)) - ease((t - 1.75) / 0.2) * (1 - ease((t - 2.7) / 0.25));
    o.turn = 1.15 * back;
    o.twist = 0.18 * back;
    o.nod = -0.08;
    o.lean = 0.05;
  },
  duel: (t, o) => {
    // a wide stance, the chin up, and the hand: vaa, vaa
    const beckon = t > 0.35 && t < 2.35 ? Math.max(0, Math.sin((t - 0.35) * 7.5)) : 0;
    const guard = ease((t - 2.35) / 0.2);
    const bounce = Math.abs(Math.sin(t * 6.2));
    o.drop = 0.085 + 0.018 * bounce;
    o.lean = 0.1 + 0.05 * guard;
    o.twist = 0.32;
    o.nod = mix(-0.2, 0.02, guard);
    o.turn = -0.32;
    o.right = [mix(-1.3, -0.95, guard) - 0.1, mix(-0.12, 0.05, guard), 0, mix(-0.16 - 1.15 * beckon, -1.75, guard), 0];
    o.left = [-0.62, -0.25, 0.1, -1.95, 0];
    o.feet = { right: 0.2, left: -0.17 };
    o.spread = 0.13;
  },
  pongal: (t, o) => {
    // both hands up to the pot boiling over, swaying, a small hop on the shout
    const sway = Math.sin(t * 6.4);
    const u = (t * 1.6) % 1;
    o.hop = u < 0.5 ? 0.08 * Math.sin((Math.PI * u) / 0.5) : 0;
    o.lean = -0.08;
    o.tilt = 0.12 * sway;
    o.nod = -0.22;
    o.right = [-2.75, 0, -0.3 + 0.14 * sway, -0.18, 0];
    o.left = [-2.75, 0, 0.3 + 0.14 * sway, -0.18, 0];
    o.spread = 0.06;
  },
};

/** The pose of emote `code`, `t` seconds in, into `out`; null for none */
export function emotePose(code: number, t: number, out: EmotePose): EmotePose | null {
  const kind = emoteKind(code);
  if (!kind || !Number.isFinite(t)) return null;
  Object.assign(out, newEmotePose());
  POSES[kind](Math.max(0, t), out);
  return out;
}

/**
 * The old body's share (characters/avatarMesh.ts): `carry` its one arm held out (4.5 level), or `wave` that hand up and waving; the back's
 * lean, a hop, and a stride on the spot
 */
export interface OldEmote {
  carry: number;
  wave: number;
  lean: number;
  hop: number;
  stride: { phase: number; amount: number } | null;
}
const _pose = newEmotePose();
export function oldEmote(code: number, t: number, w: number, out: OldEmote): OldEmote | null {
  const kind = emoteKind(code);
  const p = w > 0 ? emotePose(code, t, _pose) : null;
  if (!p || !kind) return null;
  // its one arm bends with its back: a point stays nearly upright, or it would be at the ground
  out.lean = (kind === 'point' ? 0.07 : p.lean) * w;
  out.hop = p.hop * w;
  out.carry = kind === 'point' ? 4.5 * w - 0.35 * pointJab(t) : kind === 'duel' ? (3.1 + 1.2 * Math.max(0, Math.sin(t * 7.5))) * w : kind === 'laugh' ? w : 0;
  out.wave = kind === 'wave' || kind === 'hype' || kind === 'pongal' ? w : 0;
  out.stride = p.run ? { phase: p.run.phase, amount: p.run.amount * w } : null;
  return out;
}
export const newOldEmote = (): OldEmote => ({ carry: 0, wave: 0, lean: 0, hop: 0, stride: null });
