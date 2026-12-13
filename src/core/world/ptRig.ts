import * as THREE from 'three';
import { RigBuilder, createRigMaterial, reach, type ArmPose, type RigUniforms } from './pattaniRig';
import type { ZoneSpec } from '../perf/detailZones';

/**
 * PT Sir: one mesh and one draw call, posed on the CPU on the guards' skeleton (guardRig.ts, itself Prof. Bora's), so the arm solver and the
 * joints work unchanged. Navy tracksuit with white stripes down the arms and legs, white trainers, a red sports cap, a towel round the
 * neck, a silver whistle on a yellow cord and a stopwatch. His ground shadow and the "!" over his head are parts of the same mesh.
 * Built facing +Z, feet at the origin, his left is +X.
 */
export const PTPART = {
  BODY: 0, HEAD: 1, BROW_L: 2, BROW_R: 3, LIDS: 4, UPPER_L: 5, FORE_L: 6, UPPER_R: 7, FORE_R: 8,
  LEG_L: 9, LEG_R: 10, WHISTLE: 11, WATCH: 12, MARK: 13, SHADOW: 14,
} as const;
export const PT_PART_COUNT = 15;
/** The hips, where the legs swing from (as the guards) */
export const PT_HIP: readonly [number, number] = [0.09, 0.84];
/** A little taller and leaner than the guards */
export const PT_SCALE = 0.97;
/** Beyond this he is too small to read and is not drawn (Full, Fast) */
export const PT_REACH = [70, 55] as const;

const SKIN = '#6f4630';
const NAVY = '#1b2a55';
const WHITE = '#f2f2ee';
const HAIR = '#151413';
const CAP = '#c8262c';

export function buildPtGeometry(): THREE.BufferGeometry {
  const b = new RigBuilder();
  const B = PTPART.BODY;
  // Track jacket: navy, a white zip line and collar trim, white stripes down the sides
  b.box(B, NAVY, 0, 0.84, 0, 0.35, 0.14, 0.22);
  b.box(B, NAVY, 0, 1.08, 0, 0.37, 0.42, 0.225);
  b.box(B, NAVY, 0, 1.29, 0, 0.45, 0.06, 0.21);
  b.box(B, WHITE, 0, 1.06, 0.114, 0.014, 0.4, 0.006); // zip
  b.box(B, '#c9ccd2', 0, 1.245, 0.116, 0.02, 0.03, 0.006); // zip pull
  b.box(B, NAVY, 0, 0.92, 0, 0.375, 0.05, 0.23); // elastic hem
  for (const s of [-1, 1]) {
    b.box(B, WHITE, s * 0.187, 1.06, 0, 0.006, 0.42, 0.05); // side stripe
    b.box(B, WHITE, s * 0.05, 1.3, 0.1, 0.07, 0.035, 0.012, { rz: s * 0.5 }); // collar trim
  }
  // The towel round his neck, ends hanging down the front, and the whistle cord over it
  b.box(B, '#f4efe2', 0, 1.33, -0.02, 0.3, 0.05, 0.2);
  for (const s of [-1, 1]) b.box(B, '#f4efe2', s * 0.09, 1.2, 0.118, 0.05, 0.2, 0.012, { rz: s * 0.08 });
  b.box(B, '#f0c51c', -0.03, 1.2, 0.127, 0.008, 0.2, 0.006, { rz: -0.18 });
  b.box(B, SKIN, 0, 1.36, 0, 0.08, 0.08, 0.08);
  // Head: square jaw, short hair, a thick moustache and the red cap
  const H = PTPART.HEAD;
  b.box(H, SKIN, 0, 0.13, 0.01, 0.205, 0.26, 0.215);
  b.box(H, HAIR, 0, 0.17, -0.1, 0.21, 0.16, 0.04);
  for (const s of [-1, 1]) {
    b.box(H, HAIR, s * 0.104, 0.16, -0.02, 0.016, 0.08, 0.15);
    b.box(H, SKIN, s * 0.112, 0.12, 0, 0.025, 0.06, 0.04);
    b.box(H, '#f4f1ea', s * 0.05, 0.15, 0.121, 0.048, 0.033, 0.005);
    b.box(H, '#141414', s * 0.05, 0.147, 0.125, 0.02, 0.024, 0.004);
  }
  b.box(H, '#5f3a27', 0, 0.105, 0.135, 0.045, 0.06, 0.055);
  b.box(H, HAIR, 0, 0.06, 0.125, 0.13, 0.034, 0.022); // the moustache
  b.box(H, '#4a2a20', 0, 0.026, 0.121, 0.05, 0.008, 0.004);
  b.box(H, CAP, 0, 0.27, 0.0, 0.222, 0.075, 0.232);
  b.box(H, CAP, 0, 0.31, -0.005, 0.2, 0.03, 0.21);
  b.box(H, CAP, 0, 0.245, 0.165, 0.2, 0.014, 0.11, { rx: 0.18 }); // visor
  b.box(H, WHITE, 0, 0.29, 0.117, 0.07, 0.03, 0.006); // badge
  b.box(PTPART.BROW_L, HAIR, 0, 0, 0, 0.068, 0.022, 0.012);
  b.box(PTPART.BROW_R, HAIR, 0, 0, 0, 0.068, 0.022, 0.012);
  for (const s of [-1, 1]) b.box(PTPART.LIDS, SKIN, s * 0.05, -0.02, 0.1265, 0.054, 0.04, 0.006);
  // Full sleeves with the stripe, white cuffs, bare hands
  for (const [upper, fore, s] of [[PTPART.UPPER_L, PTPART.FORE_L, 1], [PTPART.UPPER_R, PTPART.FORE_R, -1]] as const) {
    b.box(upper, NAVY, 0, -0.14, 0, 0.105, 0.29, 0.115);
    b.box(upper, WHITE, s * 0.054, -0.14, 0, 0.006, 0.29, 0.04);
    b.box(fore, NAVY, 0, -0.12, 0, 0.09, 0.25, 0.1);
    b.box(fore, WHITE, s * 0.047, -0.12, 0, 0.006, 0.25, 0.035);
    b.box(fore, WHITE, 0, -0.245, 0, 0.094, 0.03, 0.104);
    b.box(fore, SKIN, 0, -0.3, 0.004, 0.066, 0.09, 0.05);
  }
  // Track pants with the stripe, white trainers
  for (const [leg, s] of [[PTPART.LEG_L, 1], [PTPART.LEG_R, -1]] as const) {
    b.box(leg, NAVY, 0, 0.47 - PT_HIP[1], 0, 0.125, 0.74, 0.14);
    b.box(leg, WHITE, s * 0.064, 0.47 - PT_HIP[1], 0, 0.006, 0.74, 0.04);
    b.box(leg, WHITE, 0, 0.04 - PT_HIP[1], 0.03, 0.11, 0.08, 0.26);
    b.box(leg, '#8a8f99', 0, 0.006 - PT_HIP[1], 0.03, 0.115, 0.014, 0.265);
  }
  // The whistle, in its own frame, mouthpiece towards +Z
  b.box(PTPART.WHISTLE, '#d4d9dd', 0, 0, -0.01, 0.034, 0.03, 0.04);
  b.box(PTPART.WHISTLE, '#d4d9dd', 0, 0.005, 0.025, 0.016, 0.012, 0.035);
  // The stopwatch, held at its crown, face towards +Z
  b.add(new THREE.CylinderGeometry(0.042, 0.042, 0.018, 12), PTPART.WATCH, '#c9ccd2', 0, 0, 0, { rx: Math.PI / 2 });
  b.add(new THREE.CircleGeometry(0.034, 12), PTPART.WATCH, '#f6f4ea', 0, 0, 0.0095);
  b.box(PTPART.WATCH, '#d33a2c', 0.0, 0.016, 0.011, 0.004, 0.03, 0.002);
  b.box(PTPART.WATCH, '#c9ccd2', 0, 0.05, 0, 0.014, 0.016, 0.014);
  // The "!" over his head
  b.box(PTPART.MARK, '#ff4636', 0, 0.06, 0, 0.065, 0.2, 0.045, { glow: 2 });
  b.box(PTPART.MARK, '#ff4636', 0, -0.115, 0, 0.065, 0.06, 0.045, { glow: 2 });
  // A soft-edged shadow, flat on the ground (the shadow map is cached and never sees him)
  b.add(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), PTPART.SHADOW, '#26211c', 0, 0, 0, { scale: [0.3, 1, 0.24] });
  b.add(new THREE.RingGeometry(1, 1.35, 12).rotateX(-Math.PI / 2), PTPART.SHADOW, '#4a4339', 0, -0.001, 0, { scale: [0.3, 1, 0.24] });
  return b.build();
}

export interface PtRig {
  mesh: THREE.Mesh;
  uniforms: RigUniforms;
}

/** His mesh. He goes anywhere the player goes, so it is culled by its zone (PtSirLayer), never by a fixed sphere */
export function createPtMesh(): PtRig {
  const uniforms: RigUniforms = {
    uParts: { value: Array.from({ length: PT_PART_COUNT }, () => new THREE.Matrix4()) },
    uFlash: { value: 0 },
    uGlint: { value: 1 },
  };
  const g = buildPtGeometry();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mesh = new THREE.Mesh(g, createRigMaterial('pt-rig', uniforms, PT_PART_COUNT));
  mesh.name = 'pt-sir';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, uniforms };
}

/** The zone he is drawn by, following him: verify counts him as the app draws him */
export const ptZone = (x: number, z: number): ZoneSpec => ({ x, y: 1.1, z, radius: 1.2, reach: PT_REACH });

// ---------------------------------------------------------------- Gestures
/** Hands for every gesture, in the body frame: [left, right]; null leaves that arm as it was */
const HANDS = {
  /** hands on hips, elbows out: the coach's stance */
  hips: [[0.21, 0.92, 0.12], [-0.21, 0.92, 0.12]],
  whistle: [[0.012, 1.425, 0.19], null],
  point: [null, [-0.17, 1.34, 0.62]],
  wag: [null, [-0.15, 1.43, 0.4]],
  stopwatch: [null, [-0.08, 1.28, 0.36]],
  thumbs: [null, [-0.18, 1.22, 0.38]],
  /** winded: hands on his knees (the layer leans the whole body forward, which brings them down there) */
  knees: [[0.12, 0.8, 0.22], [-0.12, 0.8, 0.22]],
} as const satisfies Record<string, readonly [readonly [number, number, number] | null, readonly [number, number, number] | null]>;
export type PtGesture = keyof typeof HANDS | 'run';
export const PT_HANDS = HANDS;

let poses: Record<PtGesture, [ArmPose | null, ArmPose | null]> | null = null;
/** Solved once */
export function ptGestures(): Record<PtGesture, [ArmPose | null, ArmPose | null]> {
  if (poses) return poses;
  poses = {} as Record<PtGesture, [ArmPose | null, ArmPose | null]>;
  for (const [g, [l, r]] of Object.entries(HANDS) as Array<[keyof typeof HANDS, (typeof HANDS)[keyof typeof HANDS]]>) poses[g] = [l && reach(1, l), r && reach(-1, r)];
  // running: elbows bent, pumped by the layer
  poses.run = [{ swing: 0, fwd: 0.1, out: 0.12, bend: 1.45 }, { swing: 0, fwd: 0.1, out: -0.12, bend: 1.45 }];
  return poses;
}
