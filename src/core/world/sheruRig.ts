import * as THREE from 'three';
import { RigBuilder, createRigMaterial, reach, type ArmPose, type RigUniforms } from './pattaniRig';
import { GUARD_PART_COUNT } from './guardRig';
import type { ZoneSpec } from '../perf/detailZones';

/**
 * Sheru Bhai (an original character: a white lion in a cream three-piece suit, gold chains and black aviators) and his two bodyguards:
 * ONE mesh and one draw call, posed on the CPU on the guards' skeleton (guardRig.ts, itself Prof. Bora's), so `reach()` and the joints work
 * unchanged. Same material name and part count as the guards ('guard-rig', 15): the same shader program, nothing new to compile.
 * Sheru takes a guard's first eleven parts (the lids become his jaw: his eyes are behind the aviators); a guard's whistle, torch and two
 * marks become the bodyguards (a body and a head each, arms folded). Ground shadows are in the bodies. Built facing +Z, feet at the origin,
 * the left is +X. Smooth gets a lighter build (`high` false): a plainer mane, flat chains, no tail.
 */
export const SPART = {
  BODY: 0, HEAD: 1, BROW_L: 2, BROW_R: 3, JAW: 4, UPPER_L: 5, FORE_L: 6, UPPER_R: 7, FORE_R: 8,
  LEG_L: 9, LEG_R: 10, GUARD_A: 11, GUARD_A_HEAD: 12, GUARD_B: 13, GUARD_B_HEAD: 14,
} as const;
export const SHERU_PART_COUNT = GUARD_PART_COUNT;
/** The hips (as the guards), where the legs swing from */
export const SHERU_HIP: readonly [number, number] = [0.09, 0.84];
/** He is a big lion; the bodyguards are bigger men */
export const SHERU_SCALE = 1.04;
export const BODYGUARD_SCALE = 1.06;
/** Where the jaw hinges, in the head's frame */
export const SHERU_JAW: readonly [number, number, number] = [0, 0.055, 0.085];
/** Beyond this he is too small to read and is not drawn (Full, Fast) */
export const SHERU_REACH = [70, 55] as const;

const CREAM = '#ebe1ca';
const VEST = '#ddcfb2';
const SHIRT = '#faf7ef';
const FUR = '#f1e8d6';
const MANE = '#efe3c8';
const GOLD = '#d4a935';
const BLACK = '#121316';
/** The bodyguards' suits: dark charcoal, not black, so they keep their shape at night */
const SUIT = '#2b2d33';
const GUARD_SKIN = '#5e3b28';

/** A chain of small gold links along a U from (-w, top) down to (0, low) and back, on the chest at depth z */
function chain(b: RigBuilder, w: number, top: number, low: number, z: number, links: number): void {
  const at = (t: number): [number, number] => [-w + 2 * w * t, top - (top - low) * (1 - (2 * t - 1) * (2 * t - 1))];
  for (let i = 0; i < links; i++) {
    const [x0, y0] = at(i / links);
    const [x1, y1] = at((i + 1) / links);
    const len = Math.hypot(x1 - x0, y1 - y0);
    b.box(SPART.BODY, GOLD, (x0 + x1) / 2, (y0 + y1) / 2, z, len + 0.006, 0.016, 0.012, { rz: Math.atan2(y1 - y0, x1 - x0) });
  }
}

function sheru(b: RigBuilder, high: boolean): void {
  const B = SPART.BODY;
  // Trousers' seat, the shirt, the waistcoat with gold buttons, the open jacket (back and sides), shoulders, lapels
  b.box(B, CREAM, 0, 0.82, 0, 0.38, 0.14, 0.24);
  b.box(B, SHIRT, 0, 1.12, 0, 0.36, 0.4, 0.23);
  b.box(B, VEST, 0, 1.04, 0.006, 0.38, 0.32, 0.245);
  for (const y of [0.96, 1.04, 1.12]) b.box(B, GOLD, 0, y, 0.13, 0.022, 0.022, 0.01);
  b.box(B, CREAM, 0, 1.08, -0.07, 0.45, 0.5, 0.13);
  for (const s of [-1, 1]) {
    b.box(B, CREAM, s * 0.17, 1.05, 0.03, 0.11, 0.48, 0.225);
    b.box(B, shadeOf(CREAM, 0.93), s * 0.085, 1.2, 0.128, 0.06, 0.2, 0.012, { rz: s * 0.38 }); // lapels
  }
  b.box(B, CREAM, 0, 0.87, -0.015, 0.46, 0.12, 0.27); // the jacket's skirt
  b.box(B, CREAM, 0, 1.29, 0, 0.52, 0.07, 0.24);
  b.box(B, GOLD, 0.15, 1.2, 0.137, 0.05, 0.03, 0.008); // pocket square
  // Gold chains over the shirt, a medallion on the long one (it glints)
  if (high) {
    chain(b, 0.075, 1.3, 1.17, 0.124, 7);
    chain(b, 0.1, 1.31, 1.05, 0.13, 9);
  } else {
    for (const s of [-1, 1]) {
      b.box(B, GOLD, s * 0.04, 1.235, 0.124, 0.02, 0.15, 0.012, { rz: -s * 0.5 });
      b.box(B, GOLD, s * 0.05, 1.18, 0.13, 0.02, 0.26, 0.012, { rz: -s * 0.36 });
    }
  }
  b.add(new THREE.CylinderGeometry(0.034, 0.034, 0.012, high ? 12 : 8), B, GOLD, 0, 1.04, 0.138, { rx: Math.PI / 2, glow: 2 });
  b.box(B, FUR, 0, 1.36, 0, 0.13, 0.09, 0.13); // the neck's fur
  if (high) {
    // a tail from under the jacket, tufted
    b.box(B, CREAM, 0, 0.7, -0.17, 0.035, 0.3, 0.035, { rx: 0.45 });
    b.box(B, '#d8c7a3', 0, 0.55, -0.24, 0.06, 0.09, 0.06);
  }
  // His ground shadow
  b.add(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), B, '#26211c', 0, 0.004, 0, { scale: [0.34, 1, 0.26] });

  // Head: the face, the muzzle and nose, a big mane framing it from behind, ears, black aviators with a gold frame
  const H = SPART.HEAD;
  b.box(H, FUR, 0, 0.14, 0.02, 0.22, 0.26, 0.22);
  b.box(H, '#f4ede0', 0, 0.12, 0.115, 0.085, 0.09, 0.07); // the bridge of the nose
  b.box(H, '#f7f2e8', 0, 0.075, 0.12, 0.16, 0.08, 0.1); // the muzzle
  b.box(H, '#5b3b37', 0, 0.112, 0.162, 0.066, 0.038, 0.03); // nose
  b.box(H, '#3a2622', 0, 0.072, 0.171, 0.01, 0.04, 0.006);
  if (high) for (const s of [-1, 1]) for (const [y, x] of [[0.085, 0.045], [0.068, 0.058]] as const) b.box(H, '#6a5a50', s * x, y, 0.171, 0.008, 0.008, 0.004);
  const mane = (r: number, x: number, y: number, z: number, scale: readonly [number, number, number], colour: string) =>
    b.add(new THREE.IcosahedronGeometry(r, high ? 1 : 0), H, colour, x, y, z, { scale });
  mane(0.2, 0, 0.15, -0.08, [1.3, 1.32, 0.95], MANE);
  mane(0.18, 0, -0.02, -0.04, [1.35, 0.78, 1.05], shadeOf(MANE, 0.95));
  if (high) {
    mane(0.1, 0, 0.33, -0.02, [1.2, 0.8, 1.1], '#f5eedf');
    for (const s of [-1, 1]) mane(0.1, s * 0.2, 0.08, -0.03, [0.9, 1.4, 1], shadeOf(MANE, 0.97));
  }
  for (const s of [-1, 1]) {
    b.box(H, '#e6dac2', s * 0.16, 0.36, 0.02, 0.065, 0.075, 0.035);
    b.box(H, '#b98e84', s * 0.16, 0.355, 0.039, 0.035, 0.045, 0.004);
    // the aviators: dark lenses tipped like teardrops, a gold rim on top, gold arms to the ears
    b.box(H, BLACK, s * 0.056, 0.152, 0.135, 0.086, 0.062, 0.012, { rz: s * 0.12 });
    b.box(H, GOLD, s * 0.056, 0.186, 0.137, 0.09, 0.008, 0.012);
    b.box(H, GOLD, s * 0.112, 0.168, 0.06, 0.008, 0.008, 0.15);
    b.box(H, '#fffbe8', s * 0.075, 0.168, 0.1425, 0.02, 0.012, 0.002, { glow: 2 }); // the glint
  }
  b.box(H, GOLD, 0, 0.17, 0.139, 0.035, 0.008, 0.01); // the bridge
  // Brows of fur over the glasses; the jaw, hinged at SHERU_JAW
  b.box(SPART.BROW_L, '#d8cbb1', 0, 0, 0, 0.074, 0.022, 0.014);
  b.box(SPART.BROW_R, '#d8cbb1', 0, 0, 0, 0.074, 0.022, 0.014);
  b.box(SPART.JAW, '#f3ece0', 0, -0.035, 0.045, 0.13, 0.045, 0.09);
  b.box(H, '#3a1f1c', 0, 0.04, 0.12, 0.11, 0.03, 0.07); // the dark of the mouth: shows when the jaw drops

  // Sleeves of the jacket, the shirt's cuffs, paws of white fur; a gold watch on the left wrist, a ring on the right
  for (const [upper, fore, s] of [[SPART.UPPER_L, SPART.FORE_L, 1], [SPART.UPPER_R, SPART.FORE_R, -1]] as const) {
    b.box(upper, CREAM, 0, -0.14, 0, 0.125, 0.3, 0.135);
    b.box(fore, CREAM, 0, -0.11, 0, 0.11, 0.24, 0.12);
    b.box(fore, SHIRT, 0, -0.235, 0, 0.1, 0.03, 0.11);
    b.box(fore, FUR, 0, -0.3, 0.004, 0.08, 0.1, 0.065);
    if (s > 0) b.box(fore, GOLD, 0, -0.214, 0, 0.112, 0.026, 0.122);
    else b.box(fore, GOLD, 0.0, -0.34, 0.035, 0.03, 0.02, 0.012);
  }
  // Cream trousers, white shoes with gold buckles
  for (const leg of [SPART.LEG_L, SPART.LEG_R]) {
    b.box(leg, CREAM, 0, 0.455 - SHERU_HIP[1], 0, 0.13, 0.77, 0.15);
    b.box(leg, '#f8f5ee', 0, 0.035 - SHERU_HIP[1], 0.035, 0.112, 0.07, 0.27);
    b.box(leg, GOLD, 0, 0.065 - SHERU_HIP[1], 0.15, 0.05, 0.02, 0.02);
  }
}

/** A bodyguard: black suit, white shirt, black tie, arms folded across the chest; his head apart (shades, an earpiece). `beard` for one */
function bodyguard(b: RigBuilder, body: number, head: number, beard: boolean): void {
  for (const s of [-1, 1]) {
    b.box(body, SUIT, s * 0.1, 0.455, 0, 0.14, 0.77, 0.16); // legs, a wide stance
    b.box(body, '#0a0a0b', s * 0.1, 0.035, 0.035, 0.12, 0.07, 0.28);
  }
  b.box(body, SUIT, 0, 0.82, 0, 0.42, 0.16, 0.26);
  b.box(body, SUIT, 0, 1.08, 0, 0.48, 0.5, 0.28);
  b.box(body, SUIT, 0, 1.31, 0, 0.56, 0.08, 0.27);
  b.box(body, '#f2f2ee', 0, 1.235, 0.141, 0.1, 0.12, 0.006);
  b.box(body, '#07070a', 0, 1.14, 0.145, 0.035, 0.18, 0.008);
  for (const s of [-1, 1]) {
    b.box(body, SUIT, s * 0.28, 1.12, 0.02, 0.13, 0.32, 0.15); // upper arms
    b.box(body, GUARD_SKIN, s * 0.21, 1.03, 0.205, 0.08, 0.08, 0.08); // hands
  }
  b.box(body, SUIT, 0, 1.02, 0.175, 0.46, 0.1, 0.13); // the folded forearms
  b.box(body, GUARD_SKIN, 0, 1.37, 0, 0.1, 0.08, 0.1);
  b.add(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), body, '#26211c', 0, 0.004, 0, { scale: [0.36, 1, 0.27] });
  // Head
  b.box(head, GUARD_SKIN, 0, 0.13, 0.01, 0.215, 0.255, 0.225);
  b.box(head, '#141312', 0, 0.25, 0, 0.22, 0.03, 0.23);
  b.box(head, '#0b0b0d', 0, 0.155, 0.124, 0.205, 0.05, 0.02);
  b.box(head, '#e9ecef', 0.06, 0.168, 0.1345, 0.03, 0.01, 0.002, { glow: 2 });
  b.box(head, '#cfcfcf', 0.112, 0.12, -0.01, 0.016, 0.03, 0.02);
  b.box(head, '#d9d9d9', 0.11, 0.0, -0.045, 0.008, 0.14, 0.008);
  b.box(head, '#4a2a20', 0, 0.045, 0.121, 0.06, 0.008, 0.004);
  if (beard) b.box(head, '#151413', 0, 0.045, 0.11, 0.2, 0.08, 0.03);
}

function shadeOf(hex: string, k: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
}

/** Christmas: a Santa hat over his mane, on the head part (no extra draw call), tipped back */
function santaHat(b: RigBuilder, high: boolean): void {
  const H = SPART.HEAD;
  const tilt = -0.5;
  const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(tilt, 0, 0));
  const base = new THREE.Vector3(0, 0.385, -0.03);
  const along = (d: number) => base.clone().addScaledVector(up, d);
  const segs = high ? 14 : 8;
  b.add(new THREE.CylinderGeometry(0.165, 0.175, 0.06, segs), H, '#f4f1ea', base.x, base.y, base.z, { rx: tilt });
  const cone = along(0.03 + 0.13);
  b.add(new THREE.ConeGeometry(0.15, 0.26, segs), H, '#c8202a', cone.x, cone.y, cone.z, { rx: tilt });
  const tip = along(0.03 + 0.26);
  b.add(new THREE.IcosahedronGeometry(0.048, high ? 1 : 0), H, '#f4f1ea', tip.x, tip.y, tip.z);
}

const cache: Partial<Record<string, THREE.BufferGeometry>> = {};
/** The three of them in one geometry (cached per tier, and with or without his Christmas hat) */
export function buildSheruGeometry(high: boolean, hat = false): THREE.BufferGeometry {
  const key = `${high ? 'high' : 'low'}${hat ? '-hat' : ''}`;
  const hit = cache[key];
  if (hit) return hit;
  const b = new RigBuilder();
  sheru(b, high);
  if (hat) santaHat(b, high);
  bodyguard(b, SPART.GUARD_A, SPART.GUARD_A_HEAD, true);
  bodyguard(b, SPART.GUARD_B, SPART.GUARD_B_HEAD, false);
  const g = b.build();
  cache[key] = g;
  return g;
}

export interface SheruRig {
  mesh: THREE.Mesh;
  uniforms: RigUniforms & { uWarm: { value: number } };
}

/** The mesh: `bounds` holds all three where they stand; `hat`, his Santa hat at Christmas */
export function createSheruMesh(high: boolean, bounds: THREE.Sphere, hat = false): SheruRig {
  const uniforms: SheruRig['uniforms'] = {
    uParts: { value: Array.from({ length: SHERU_PART_COUNT }, () => new THREE.Matrix4()) },
    uFlash: { value: 0 },
    uGlint: { value: 0 },
    uWarm: { value: 0 },
  };
  const g = buildSheruGeometry(high, hat).clone();
  g.boundingSphere = bounds.clone();
  // the guards' material name and part count: their program, not a new one
  const mesh = new THREE.Mesh(g, createRigMaterial('guard-rig', uniforms, SHERU_PART_COUNT));
  mesh.name = 'sheru-bhai';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, uniforms };
}

/** The zone the three are drawn by: verify counts them as the app draws them */
export const sheruZone = (x: number, z: number): ZoneSpec => ({ x, y: 1.2, z, radius: 1.8, reach: SHERU_REACH });

// ---------------------------------------------------------------- Seated, and his gestures
/**
 * He lounges on the VIP sofa (vipCorner.ts): hips on the cushion, the body leaned back `lean` radians about the hips, legs stretched out
 * towards the carpet `legs` radians from straight down (a little apart, `spread`). `hipLift`: the hips above the floor, so the trousers' seat
 * (0.75 to 0.89 in his frame) rests on the cushion
 */
export const SHERU_SEATED = { lean: 0.2, legs: [0.98, 1.08] as const, spread: 0.12, hipLift: 0.52 } as const;

/**
 * Hands for every gesture, in the body frame as it leans back on the sofa: [left, right]. His left paw rests on the sofa's arm; his right is
 * out at shoulder height over the open seat's back cushion (`DRAPE`: an arm round whoever sits there; the bolster itself is out of the arm's
 * reach), unless a gesture needs it
 */
const ARM_REST: readonly [number, number, number] = [0.5, 0.95, 0.04];
const DRAPE: readonly [number, number, number] = [-0.54, 1.36, -0.05];
const HANDS = {
  /** the boss at his ease: left paw on the sofa's arm, right along the backrest behind the open seat */
  lounge: [ARM_REST, DRAPE],
  /** adjusting the aviators */
  shades: [[0.07, 1.6, 0.2], DRAPE],
  /** a thumbs up for the lens, the other arm still round the seat beside him */
  thumbs: [[0.2, 1.3, 0.42], DRAPE],
  /** arms folded, chin up */
  cross: [[-0.08, 1.1, 0.19], [0.08, 1.06, 0.21]],
  /** pointing at the lens: "you, my friend" */
  point: [[0.17, 1.4, 0.6], DRAPE],
  /** Make It Rain: the right paw flung high, the left at the chest */
  rain: [[0.05, 1.15, 0.24], [-0.3, 1.78, 0.32]],
  /** a royal wave */
  wave: [ARM_REST, [-0.46, 1.3, 0.28]],
} as const satisfies Record<string, readonly [readonly [number, number, number], readonly [number, number, number]]>;
export type SheruGesture = keyof typeof HANDS;
export const SHERU_HANDS = HANDS;
/** The poses he strikes for a selfie, in turn */
export const SHERU_POSES: readonly SheruGesture[] = ['thumbs', 'point', 'cross', 'shades'];

let poses: Record<SheruGesture, [ArmPose, ArmPose]> | null = null;
/** Solved once */
export function sheruGestures(): Record<SheruGesture, [ArmPose, ArmPose]> {
  if (poses) return poses;
  poses = {} as Record<SheruGesture, [ArmPose, ArmPose]>;
  for (const [g, [l, r]] of Object.entries(HANDS) as Array<[SheruGesture, (typeof HANDS)[SheruGesture]]>) poses[g] = [reach(1, l), reach(-1, r)];
  return poses;
}
