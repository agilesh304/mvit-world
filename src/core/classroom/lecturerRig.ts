import * as THREE from 'three';
import { RigBuilder, createRigMaterial, reach, JOINT, HAND_DROP, armMatrices, type ArmPose, type RigUniforms } from '../world/pattaniRig';
import { GPART, GUARD_PART_COUNT, HIP } from '../world/guardRig';
import { CLASS_ORIGIN, ROOM } from './classroomLayout';

/**
 * Last Bench Dodge's lecturers: three original characters, each one mesh and one draw call on the guards' skeleton and program
 * (`guard-rig`, 15 parts: the campus has compiled it already, so the room adds no shader). Posed on the CPU by `poseLecturer`. Built facing
 * +Z, feet at the origin, their left is +X. The guards' part slots: the whistle's holds a stick of chalk, the torch's the board duster, the
 * exclamation mark goes up over the head at a wind-up (the telegraph you see before the arc). The question mark slot is never shown.
 *
 *   0  a senior lecturer: pale blue full-sleeve shirt, charcoal trousers, greying hair, spectacles, a moustache
 *   1  a lecturer in a maroon cotton saree with a gold border, her hair in a bun with jasmine
 *   2  a young lecturer: white shirt with rolled sleeves, navy trousers, a short beard and the staff lanyard
 */
export const LPART = { ...GPART, CHALK: GPART.WHISTLE, DUSTER: GPART.TORCH } as const;
export const LECTURER_SCALE = 0.95;

const BLACK = '#17181b';
type Look = {
  skin: string;
  hair: string;
  shirt: string;
  sleeve: 'full' | 'rolled' | 'blouse';
  trouser: string;
  saree?: { cloth: string; border: string };
  glasses?: boolean;
  moustache?: boolean;
  beard?: boolean;
  bun?: boolean;
  lanyard?: boolean;
};
const LOOKS: readonly Look[] = [
  { skin: '#8a5d40', hair: '#8d8a85', shirt: '#b9cde0', sleeve: 'full', trouser: '#3a3c42', glasses: true, moustache: true },
  { skin: '#9a6a4a', hair: '#1a1715', shirt: '#3b1f2a', sleeve: 'blouse', trouser: '#6e1f30', saree: { cloth: '#7c2234', border: '#d7a63c' }, bun: true },
  { skin: '#7b5238', hair: '#1c1a18', shirt: '#f2f1ec', sleeve: 'rolled', trouser: '#232c44', beard: true, lanyard: true },
];
export const LECTURER_COUNT = LOOKS.length;

const shade = (hex: string, k: number): string => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;

function buildLecturer(look: Look): THREE.BufferGeometry {
  const b = new RigBuilder();
  const B = GPART.BODY;
  const { skin, hair, shirt } = look;
  // the body: shirt or blouse, belt, collar, a pen in the pocket
  if (look.saree) {
    const { cloth, border } = look.saree;
    // the pleated skirt to the floor (the legs only show the feet under it) and the pallu over the left shoulder
    b.box(B, cloth, 0, 0.47, 0, 0.36, 0.86, 0.26);
    b.box(B, shade(cloth, 0.85), 0, 0.42, 0.13, 0.2, 0.76, 0.02); // the pleats' front
    b.box(B, border, 0, 0.07, 0, 0.372, 0.05, 0.272);
    b.box(B, cloth, 0, 0.97, 0, 0.34, 0.18, 0.22);
    b.box(B, look.shirt, 0, 1.17, 0, 0.36, 0.24, 0.21);
    b.box(B, cloth, 0.04, 1.12, 0.004, 0.38, 0.1, 0.225, { rz: 0.5 }); // the pallu across the chest
    b.box(B, cloth, 0.13, 1.08, -0.115, 0.15, 0.5, 0.02, { rz: 0.15 }); // and down the back
    b.box(B, border, 0.15, 0.84, -0.127, 0.16, 0.035, 0.01, { rz: 0.15 });
    b.box(B, border, 0.04, 1.08, 0.119, 0.37, 0.025, 0.006, { rz: 0.5 });
  } else {
    b.box(B, look.trouser, 0, 0.83, 0, 0.34, 0.12, 0.22);
    b.box(B, BLACK, 0, 0.9, 0, 0.352, 0.045, 0.232);
    b.box(B, '#a8a49a', 0, 0.9, 0.117, 0.045, 0.03, 0.006); // the buckle
    b.box(B, shirt, 0, 1.12, 0, 0.36, 0.42, 0.22);
    b.box(B, shirt, 0, 1.29, 0, 0.44, 0.06, 0.21);
    for (const s of [-1, 1]) b.box(B, shade(shirt, 0.9), s * 0.05, 1.3, 0.1, 0.07, 0.05, 0.014, { rz: s * 0.55 }); // collar
    b.box(B, shade(shirt, 0.86), 0, 1.1, 0.111, 0.012, 0.36, 0.004); // the placket
    b.box(B, shade(shirt, 0.9), 0.085, 1.19, 0.112, 0.08, 0.075, 0.004); // the pocket
    b.box(B, '#1f3f8a', 0.07, 1.225, 0.116, 0.008, 0.05, 0.006); // its pen
    if (look.lanyard) {
      b.box(B, '#1d3e8c', -0.06, 1.2, 0.114, 0.014, 0.2, 0.004, { rz: -0.2 });
      b.box(B, '#1d3e8c', 0.06, 1.2, 0.114, 0.014, 0.2, 0.004, { rz: 0.2 });
      b.box(B, '#f4f2ec', 0, 1.05, 0.118, 0.065, 0.085, 0.006);
      b.box(B, '#a3173a', 0, 1.08, 0.122, 0.065, 0.02, 0.002);
    }
  }
  b.box(B, skin, 0, 1.36, 0, 0.08, 0.08, 0.08);
  // the head
  const H = GPART.HEAD;
  b.box(H, skin, 0, 0.13, 0.01, 0.2, 0.25, 0.215);
  b.box(H, hair, 0, 0.215, -0.01, 0.212, 0.08, 0.225); // the crown
  b.box(H, hair, 0, 0.15, -0.1, 0.212, 0.2, 0.04);
  for (const s of [-1, 1]) {
    b.box(H, hair, s * 0.104, 0.18, -0.03, 0.016, 0.09, 0.14);
    b.box(H, skin, s * 0.11, 0.12, 0, 0.022, 0.055, 0.04);
    b.box(H, '#f4f1ea', s * 0.048, 0.15, 0.118, 0.046, 0.032, 0.005);
    b.box(H, '#141414', s * 0.048, 0.147, 0.122, 0.02, 0.024, 0.004);
  }
  b.box(H, shade(skin, 0.86), 0, 0.105, 0.13, 0.042, 0.058, 0.05); // the nose
  b.box(H, '#5a2f2a', 0, 0.045, 0.118, 0.05, 0.01, 0.004); // the mouth
  if (look.glasses)
    for (const s of [-1, 1]) {
      b.box(H, '#2a2622', s * 0.048, 0.15, 0.127, 0.06, 0.006, 0.004);
      b.box(H, '#2a2622', s * 0.048, 0.126, 0.127, 0.06, 0.005, 0.004);
      b.box(H, '#2a2622', s * 0.079, 0.138, 0.127, 0.005, 0.028, 0.004);
      b.box(H, '#2a2622', s * 0.105, 0.15, 0.06, 0.005, 0.006, 0.13);
    }
  if (look.moustache) b.box(H, hair, 0, 0.068, 0.122, 0.11, 0.024, 0.018);
  if (look.beard) {
    b.box(H, hair, 0, 0.03, 0.06, 0.2, 0.09, 0.13);
    b.box(H, hair, 0, 0.07, 0.122, 0.09, 0.02, 0.016);
  }
  if (look.bun) {
    b.add(new THREE.IcosahedronGeometry(0.068, 1), H, hair, 0, 0.17, -0.14, { scale: [1, 0.85, 0.8] });
    for (let i = 0; i < 6; i++) b.box(H, '#f6f3e8', Math.cos(i) * 0.055, 0.2 + Math.sin(i * 1.7) * 0.03, -0.16, 0.022, 0.022, 0.02); // jasmine
    b.box(H, '#c22349', 0, 0.2, 0.123, 0.014, 0.014, 0.004); // a small bindi
  }
  b.box(GPART.BROW_L, hair === '#8d8a85' ? '#5d5a55' : hair, 0, 0, 0, 0.064, 0.018, 0.012);
  b.box(GPART.BROW_R, hair === '#8d8a85' ? '#5d5a55' : hair, 0, 0, 0, 0.064, 0.018, 0.012);
  for (const s of [-1, 1]) b.box(GPART.LIDS, skin, s * 0.048, -0.02, 0.1245, 0.052, 0.04, 0.006);
  // arms: full sleeves with cuffs, rolled sleeves, or the blouse's short ones
  for (const [upper, fore] of [[GPART.UPPER_L, GPART.FORE_L], [GPART.UPPER_R, GPART.FORE_R]] as const) {
    const sleeve = look.sleeve === 'blouse' ? look.shirt : shirt;
    b.box(upper, look.sleeve === 'blouse' ? sleeve : sleeve, 0, look.sleeve === 'blouse' ? -0.06 : -0.13, 0, 0.1, look.sleeve === 'blouse' ? 0.12 : 0.27, 0.11);
    if (look.sleeve === 'blouse') b.box(upper, skin, 0, -0.19, 0, 0.08, 0.17, 0.085);
    if (look.sleeve === 'full') {
      b.box(fore, shirt, 0, -0.12, 0, 0.088, 0.24, 0.094);
      b.box(fore, shade(shirt, 0.92), 0, -0.245, 0, 0.092, 0.03, 0.098);
    } else {
      if (look.sleeve === 'rolled') b.box(fore, shade(shirt, 0.94), 0, -0.04, 0, 0.096, 0.06, 0.1);
      b.box(fore, skin, 0, -0.14, 0, 0.072, 0.24, 0.076);
    }
    b.box(fore, skin, 0, -0.3, 0.004, 0.066, 0.09, 0.05);
  }
  if (look.saree) for (const s of [-1, 1]) b.box(GPART.FORE_L, '#d7a63c', 0, -0.25, 0, 0.08, 0.018, 0.08, { ry: s }); // bangles
  // legs from the hips (under a saree only the feet)
  for (const leg of [GPART.LEG_L, GPART.LEG_R]) {
    if (!look.saree) b.box(leg, look.trouser, 0, 0.455 - HIP[1], 0, 0.122, 0.77, 0.14);
    b.box(leg, look.saree ? '#6a4a2e' : BLACK, 0, 0.03 - HIP[1], 0.04, 0.1, 0.06, 0.25);
  }
  // in the hand: a stick of chalk, the board duster (felt under a wooden back)
  b.box(LPART.CHALK, '#f6f4ee', 0, 0, 0, 0.014, 0.014, 0.075);
  b.box(LPART.DUSTER, '#8a6236', 0, 0.012, 0, 0.13, 0.026, 0.055);
  b.box(LPART.DUSTER, '#3b4148', 0, -0.012, 0, 0.13, 0.022, 0.055);
  // the telegraph over the head: an exclamation mark in the crimson of the HUD, glowing
  b.box(GPART.MARK_X, '#ff3d5a', 0, 0.06, 0, 0.06, 0.2, 0.04, { glow: 2 });
  b.box(GPART.MARK_X, '#ff3d5a', 0, -0.115, 0, 0.06, 0.06, 0.04, { glow: 2 });
  b.box(GPART.MARK_Q, BLACK, 0, 0, 0, 0.001, 0.001, 0.001);
  return b.build();
}

/** The room, for culling: every lecturer stays inside it */
const ROOM_SPHERE = new THREE.Sphere(new THREE.Vector3(CLASS_ORIGIN[0], ROOM.h / 2, CLASS_ORIGIN[2] + ROOM.d / 2), 7.5);

const geometries: THREE.BufferGeometry[] = [];
export interface LecturerRig {
  mesh: THREE.Mesh;
  uniforms: RigUniforms;
  dispose(): void;
}
/** One lecturer: geometry cached (shared by every visit), matrices and material their own */
export function createLecturer(i: number): LecturerRig {
  const g = (geometries[i] ??= buildLecturer(LOOKS[i % LOOKS.length]));
  g.boundingSphere = ROOM_SPHERE.clone();
  const uniforms: RigUniforms = { uParts: { value: Array.from({ length: GUARD_PART_COUNT }, () => new THREE.Matrix4()) }, uFlash: { value: 0 }, uGlint: { value: 1 } };
  const material = createRigMaterial('guard-rig', uniforms, GUARD_PART_COUNT);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = `class-lecturer-${i}`;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, uniforms, dispose: () => material.dispose() };
}

// ---------------------------------------------------------------- Posing
/** Hands in the body's frame for each moment of a throw and at the board: [left, right] */
const HANDS = {
  /** at the board: the right hand writing, the left holding the book at the chest */
  write: [[0.16, 1.05, 0.22], [-0.16, 1.62, 0.44]],
  /** the wind-up: the right hand back over the shoulder */
  windup: [[0.22, 1.15, 0.28], [-0.3, 1.74, -0.22]],
  /** the throw's follow-through, out towards the class */
  release: [[0.2, 1.0, 0.2], [-0.12, 1.42, 0.55]],
  /** the lob: underarm, the hand low and back, then up and out */
  lobBack: [[0.22, 1.12, 0.22], [-0.24, 0.82, -0.2]],
  lobOut: [[0.2, 1.0, 0.2], [-0.15, 1.3, 0.5]],
} as const;
let solved: Record<keyof typeof HANDS, [ArmPose, ArmPose]> | null = null;
function hands(): Record<keyof typeof HANDS, [ArmPose, ArmPose]> {
  if (solved) return solved;
  solved = {} as Record<keyof typeof HANDS, [ArmPose, ArmPose]>;
  for (const [k, [l, r]] of Object.entries(HANDS) as Array<[keyof typeof HANDS, (typeof HANDS)[keyof typeof HANDS]]>) solved[k] = [reach(1, l), reach(-1, r)];
  return solved;
}
const SWING: [ArmPose, ArmPose] = [{ swing: 0, fwd: 0.05, out: 0.1, bend: 0.2 }, { swing: 0, fwd: 0.05, out: -0.1, bend: 0.2 }];
const mixArm = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({ swing: a.swing + (b.swing - a.swing) * t, fwd: a.fwd + (b.fwd - a.fwd) * t, out: a.out + (b.out - a.out) * t, bend: a.bend + (b.bend - a.bend) * t });

export type LecturerAct = 'write' | 'walk' | 'windup' | 'throw' | 'enter';
export interface LecturerPose {
  /** feet, in the world */
  x: number;
  y: number;
  z: number;
  yaw: number;
  act: LecturerAct;
  /** 0..1 through the act (the wind-up, the throw) */
  k: number;
  /** what is in the hand */
  holds: 'chalk' | 'duster' | null;
  lob: boolean;
  /** the walk's phase, radians */
  stride: number;
  /** seconds, for the blink */
  time: number;
  /** the "!" over the head */
  mark: boolean;
}

const _root = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Sets the lecturer's part matrices for this frame */
export function poseLecturer(rig: LecturerRig, p: LecturerPose): void {
  const M = rig.uniforms.uParts.value;
  const walking = p.act === 'walk' || p.act === 'enter';
  const hop = walking ? Math.abs(Math.sin(p.stride)) * 0.03 : 0;
  _root.compose(_v.set(p.x, p.y + hop, p.z), _q.setFromAxisAngle(_up, p.yaw), _s.setScalar(LECTURER_SCALE));
  M[GPART.BODY].copy(_root);
  const H = hands();
  let arms: [ArmPose, ArmPose];
  let headPitch = 0;
  if (p.act === 'write') {
    const scrawl = Math.sin(p.time * 7) * 0.05;
    arms = [H.write[0], { ...H.write[1], swing: H.write[1].swing + scrawl }];
    headPitch = -0.08;
  } else if (p.act === 'windup') {
    const back = p.lob ? H.lobBack : H.windup;
    const t = smooth(Math.min(1, p.k / 0.45));
    arms = [mixArm(SWING[0], back[0], t), mixArm(SWING[1], back[1], t)];
    headPitch = 0.05;
  } else if (p.act === 'throw') {
    const [from, to] = p.lob ? [H.lobBack, H.lobOut] : [H.windup, H.release];
    const t = smooth(Math.min(1, p.k / 0.35));
    const back = smooth(Math.max(0, (p.k - 0.55) / 0.45));
    arms = [mixArm(mixArm(from[0], to[0], t), SWING[0], back), mixArm(mixArm(from[1], to[1], t), SWING[1], back)];
  } else {
    const sw = Math.sin(p.stride) * 0.35;
    arms = [{ ...SWING[0], fwd: SWING[0].fwd + sw }, { ...SWING[1], fwd: SWING[1].fwd - sw }];
  }
  const head = M[GPART.HEAD].copy(_root).multiply(_m.makeTranslation(...JOINT.neck)).multiply(_m.makeRotationX(headPitch));
  const blink = (p.time * 0.37 + p.x * 0.1) % 1 < 0.04 ? 0.1 : 1;
  const brow = p.act === 'windup' ? 0.012 : 0;
  M[GPART.BROW_L].copy(head).multiply(_m.makeTranslation(JOINT.browL[0], JOINT.browL[1] - 0.005 + brow, JOINT.browL[2]));
  M[GPART.BROW_R].copy(head).multiply(_m.makeTranslation(JOINT.browR[0], JOINT.browR[1] - 0.005 + brow, JOINT.browR[2]));
  M[GPART.LIDS].copy(head).multiply(_m.makeTranslation(JOINT.lids[0], JOINT.lids[1] - 0.005, JOINT.lids[2])).multiply(_m.makeScale(1, Math.max(0.02, blink * 0.25), 1));
  armMatrices(_root, 1, arms[0], M[GPART.UPPER_L], M[GPART.FORE_L]);
  armMatrices(_root, -1, arms[1], M[GPART.UPPER_R], M[GPART.FORE_R]);
  const swing = walking ? Math.sin(p.stride) * 0.42 : 0;
  M[GPART.LEG_L].copy(_root).multiply(_m.makeTranslation(HIP[0], HIP[1], 0)).multiply(_m.makeRotationX(swing));
  M[GPART.LEG_R].copy(_root).multiply(_m.makeTranslation(-HIP[0], HIP[1], 0)).multiply(_m.makeRotationX(-swing));
  // what is in the right hand, along the forearm's end
  for (const [part, on] of [[LPART.CHALK, p.holds === 'chalk'], [LPART.DUSTER, p.holds === 'duster']] as const) {
    if (on) M[part].copy(M[GPART.FORE_R]).multiply(_m.makeTranslation(0, -HAND_DROP - 0.02, 0.03));
    else M[part].makeScale(0, 0, 0);
  }
  if (p.mark) M[GPART.MARK_X].copy(_root).multiply(_m.makeTranslation(0, 1.98 + Math.sin(p.time * 14) * 0.02, 0)).multiply(_m.makeRotationY(-p.yaw));
  else M[GPART.MARK_X].makeScale(0, 0, 0);
  M[GPART.MARK_Q].makeScale(0, 0, 0);
}
