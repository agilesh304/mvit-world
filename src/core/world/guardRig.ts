import * as THREE from 'three';
import { sharedUniforms } from './materials';
import { RigBuilder, createRigMaterial, reach, type ArmPose, type RigUniforms } from './pattaniRig';
import type { GuardLook } from './guards';

/**
 * A campus security guard: one mesh and one draw call, posed on the CPU like Prof. Bora (pattaniRig.ts), on the same skeleton so his arm
 * solver works unchanged. Light-blue uniform shirt with navy epaulettes, navy trousers, a peaked cap or a beret, a whistle on a red cord,
 * a torch after dark, and a question or exclamation mark over his head when he notices you. Built facing +Z, feet at the origin, his left is +X.
 * The vision cones of all guards are one instanced mesh more (createConeMesh).
 */
export const GPART = {
  BODY: 0, HEAD: 1, BROW_L: 2, BROW_R: 3, LIDS: 4, UPPER_L: 5, FORE_L: 6, UPPER_R: 7, FORE_R: 8,
  LEG_L: 9, LEG_R: 10, WHISTLE: 11, TORCH: 12, MARK_Q: 13, MARK_X: 14,
} as const;
export const GUARD_PART_COUNT = 15;
/** The hips, where the legs swing from */
export const HIP: readonly [number, number] = [0.09, 0.84];
/** A guard is a little shorter than Prof. Bora: the rig is drawn at this scale */
export const GUARD_SCALE = 0.92;

const SKIN = '#7a4f35';
const NAVY = '#1f2c48';
const BLACK = '#17181b';
const BRASS = '#c9a23a';

function shade(hex: string, k: number): string {
  return `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
}

/** The glyphs over his head, in a plane facing +Z, about 0.3 tall */
function marks(b: RigBuilder): void {
  const Q = GPART.MARK_Q;
  const Y = '#ffd23a';
  for (const [x, y, w, h] of [[-0.055, 0.1, 0.05, 0.07], [0, 0.145, 0.12, 0.05], [0.055, 0.095, 0.05, 0.1], [0.02, 0.035, 0.07, 0.05], [0, -0.01, 0.05, 0.07], [0, -0.115, 0.055, 0.055]] as const) {
    b.box(Q, Y, x, y, 0, w, h, 0.04, { glow: 2 });
  }
  const X = GPART.MARK_X;
  b.box(X, '#ff4636', 0, 0.06, 0, 0.065, 0.2, 0.045, { glow: 2 });
  b.box(X, '#ff4636', 0, -0.115, 0, 0.065, 0.06, 0.045, { glow: 2 });
}

export function buildGuardGeometry(look: GuardLook): THREE.BufferGeometry {
  const b = new RigBuilder();
  const B = GPART.BODY;
  const SHIRT = look.shirt;
  const HAIR = '#1b1917';
  // Belt, a little paunch, the uniform shirt with pockets, epaulettes and a name plate
  b.box(B, NAVY, 0, 0.82, 0, 0.36, 0.14, 0.235);
  b.box(B, BLACK, 0, 0.9, 0, 0.375, 0.055, 0.25);
  b.box(B, BRASS, 0, 0.9, 0.127, 0.06, 0.038, 0.008);
  b.box(B, SHIRT, 0, 1.1, 0, 0.38, 0.4, 0.235);
  b.box(B, SHIRT, 0, 1.0, 0.11, 0.33, 0.17, 0.04);
  b.box(B, SHIRT, 0, 1.29, 0, 0.46, 0.06, 0.22);
  for (const s of [-1, 1]) {
    b.box(B, NAVY, s * 0.175, 1.326, 0, 0.1, 0.014, 0.12); // epaulettes
    b.box(B, BRASS, s * 0.21, 1.335, 0.03, 0.016, 0.01, 0.016);
    b.box(B, shade(SHIRT, 0.82), s * 0.09, 1.19, 0.12, 0.095, 0.022, 0.006); // pocket flaps
    b.box(B, shade(SHIRT, 0.86), s * 0.05, 1.29, 0.106, 0.075, 0.05, 0.014, { rz: s * 0.55 }); // collar
  }
  b.box(B, '#f4f2ec', -0.09, 1.145, 0.12, 0.08, 0.022, 0.004); // name plate
  b.box(B, BLACK, -0.09, 1.145, 0.1225, 0.05, 0.006, 0.002);
  b.box(B, '#b31b25', 0.135, 1.24, 0.088, 0.012, 0.19, 0.008, { rz: -0.32, rx: -0.25 }); // whistle cord
  b.box(B, SKIN, 0, 1.36, 0, 0.08, 0.08, 0.08);
  // Head: round face, a proud moustache, short hair under the cap
  const H = GPART.HEAD;
  const temple = look.greying ? '#9d9a94' : HAIR;
  b.box(H, SKIN, 0, 0.13, 0.01, 0.21, 0.25, 0.22);
  b.box(H, HAIR, 0, 0.17, -0.1, 0.215, 0.18, 0.04);
  for (const s of [-1, 1]) {
    b.box(H, temple, s * 0.107, 0.17, -0.02, 0.018, 0.1, 0.16);
    b.box(H, SKIN, s * 0.114, 0.12, 0, 0.025, 0.06, 0.04);
    b.box(H, '#f4f1ea', s * 0.05, 0.15, 0.121, 0.048, 0.033, 0.005);
    b.box(H, '#141414', s * 0.05, 0.147, 0.125, 0.02, 0.024, 0.004);
  }
  b.box(H, '#6d4430', 0, 0.105, 0.135, 0.045, 0.06, 0.055);
  b.box(H, HAIR, 0, 0.062, 0.124, 0.12, 0.028, 0.02); // the moustache
  b.box(H, '#4a2a20', 0, 0.03, 0.121, 0.05, 0.008, 0.004);
  if (look.headwear === 'cap') {
    b.box(H, BLACK, 0, 0.255, 0.005, 0.228, 0.04, 0.238);
    b.box(H, NAVY, 0, 0.3, 0.0, 0.232, 0.06, 0.246);
    b.box(H, NAVY, 0, 0.338, 0.012, 0.262, 0.026, 0.282);
    b.box(H, BLACK, 0, 0.245, 0.158, 0.205, 0.014, 0.1, { rx: 0.22 }); // visor
    b.box(H, BRASS, 0, 0.3, 0.125, 0.042, 0.042, 0.008);
  } else {
    b.add(new THREE.IcosahedronGeometry(0.135, 1), H, NAVY, 0.022, 0.282, -0.005, { scale: [1.06, 0.36, 1.0], rz: 0.16 });
    b.box(H, BLACK, 0, 0.255, 0.005, 0.222, 0.03, 0.232);
    b.box(H, BRASS, 0.07, 0.27, 0.112, 0.034, 0.034, 0.008);
  }
  b.box(GPART.BROW_L, HAIR, 0, 0, 0, 0.066, 0.02, 0.012);
  b.box(GPART.BROW_R, HAIR, 0, 0, 0, 0.066, 0.02, 0.012);
  for (const s of [-1, 1]) b.box(GPART.LIDS, SKIN, s * 0.05, -0.02, 0.1265, 0.054, 0.04, 0.006);
  // Half sleeves: shirt over the upper arm, a navy shoulder patch, bare forearms, a watch on the left wrist
  for (const [upper, fore, s] of [[GPART.UPPER_L, GPART.FORE_L, 1], [GPART.UPPER_R, GPART.FORE_R, -1]] as const) {
    b.box(upper, SHIRT, 0, -0.13, 0, 0.11, 0.27, 0.12);
    b.box(upper, NAVY, s * 0.056, -0.07, 0, 0.006, 0.07, 0.06);
    b.box(upper, shade(SHIRT, 0.9), 0, -0.27, 0, 0.105, 0.03, 0.115);
    b.box(fore, SKIN, 0, -0.12, 0, 0.075, 0.26, 0.08);
    b.box(fore, SKIN, 0, -0.3, 0.004, 0.068, 0.09, 0.052);
    if (s > 0) b.box(fore, BLACK, 0, -0.23, 0, 0.082, 0.026, 0.086);
  }
  // Legs swing from the hips
  for (const [leg, s] of [[GPART.LEG_L, 1], [GPART.LEG_R, -1]] as const) {
    b.box(leg, NAVY, 0, 0.455 - HIP[1], 0, 0.125, 0.77, 0.145);
    b.box(leg, BLACK, 0, 0.035 - HIP[1], 0.035, 0.105, 0.07, 0.26);
    void s;
  }
  // The whistle, in its own frame, mouthpiece towards +Z
  b.box(GPART.WHISTLE, '#d4d9dd', 0, 0, -0.01, 0.034, 0.03, 0.04);
  b.box(GPART.WHISTLE, '#d4d9dd', 0, 0.005, 0.025, 0.016, 0.012, 0.035);
  // The torch, held at its grip, lens towards +Z; lit by uFlash
  b.box(GPART.TORCH, BLACK, 0, 0, 0.04, 0.042, 0.042, 0.17);
  b.add(new THREE.CircleGeometry(0.026, 10), GPART.TORCH, '#fff4c8', 0, 0, 0.1255, { glow: 1 });
  marks(b);
  return b.build();
}

export interface GuardRig {
  mesh: THREE.Mesh;
  uniforms: RigUniforms;
}

/** One guard: his own geometry, matrices and lights. `bounds` must hold everything he reaches (his post, or his whole patrol) */
export function createGuardMesh(look: GuardLook, bounds: THREE.Sphere): GuardRig {
  const uniforms: RigUniforms = {
    uParts: { value: Array.from({ length: GUARD_PART_COUNT }, () => new THREE.Matrix4()) },
    uFlash: { value: 0 },
    uGlint: { value: 1 },
  };
  const g = buildGuardGeometry(look);
  g.boundingSphere = bounds.clone();
  const mesh = new THREE.Mesh(g, createRigMaterial('guard-rig', uniforms, GUARD_PART_COUNT));
  mesh.name = 'guard';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, uniforms };
}

// ---------------------------------------------------------------- Gestures
/** Hands for every gesture, in the body frame: [left, right]; null leaves that arm as it was */
const HANDS = {
  /** at ease: hands clasped behind the back */
  rest: [[0.085, 0.93, -0.17], [-0.085, 0.93, -0.17]],
  belt: [[0.2, 0.9, 0.1], [-0.2, 0.9, 0.1]],
  whistle: [[0.012, 1.425, 0.19], null],
  point: [null, [-0.17, 1.34, 0.62]],
  thumbs: [null, [-0.18, 1.22, 0.38]],
  salute: [null, [-0.1, 1.6, 0.175]],
  wag: [null, [-0.15, 1.43, 0.4]],
  cross: [[-0.08, 1.1, 0.19], [0.08, 1.06, 0.21]],
  watch: [[0.05, 1.12, 0.31], [-0.02, 1.15, 0.34]],
  torch: [null, [-0.15, 1.03, 0.38]],
  wave: [null, [-0.48, 1.22, 0.3]],
} as const satisfies Record<string, readonly [readonly [number, number, number] | null, readonly [number, number, number] | null]>;
export type GuardGesture = keyof typeof HANDS | 'swing';

let poses: Record<GuardGesture, [ArmPose | null, ArmPose | null]> | null = null;
/** Solved once for every guard: they share a skeleton */
export function guardGestures(): Record<GuardGesture, [ArmPose | null, ArmPose | null]> {
  if (poses) return poses;
  poses = {} as Record<GuardGesture, [ArmPose | null, ArmPose | null]>;
  for (const [g, [l, r]] of Object.entries(HANDS) as Array<[keyof typeof HANDS, (typeof HANDS)[keyof typeof HANDS]]>) poses[g] = [l && reach(1, l), r && reach(-1, r)];
  // walking: arms hanging, swung by the layer
  poses.swing = [{ swing: 0, fwd: 0.05, out: 0.1, bend: 0.2 }, { swing: 0, fwd: 0.05, out: -0.1, bend: 0.2 }];
  return poses;
}
export const GUARD_HANDS = HANDS;

// ---------------------------------------------------------------- Vision cones
const RINGS = 7;
const SEGMENTS = 22;
const BLOB_SEGMENTS = 12;

/** A fan of unit radius and the oval shadow at the feet, described by (side, edge, kind); the shader shapes it per guard */
function coneGeometry(): THREE.BufferGeometry {
  const fan: number[] = [];
  const index: number[] = [];
  // Cone: rings from the guard out to the rim, -1..1 across
  for (let r = 0; r <= RINGS; r++) {
    for (let s = 0; s <= SEGMENTS; s++) fan.push((s / SEGMENTS) * 2 - 1, r / RINGS, 0);
  }
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const a = r * (SEGMENTS + 1) + s;
      const c = a + SEGMENTS + 1;
      index.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  // Shadow: a disc, centre first
  const base = fan.length / 3;
  fan.push(0, 0, 1);
  for (let s = 0; s < BLOB_SEGMENTS; s++) fan.push((s / BLOB_SEGMENTS) * Math.PI * 2, 1, 1);
  for (let s = 0; s < BLOB_SEGMENTS; s++) index.push(base, base + 1 + ((s + 1) % BLOB_SEGMENTS), base + 1 + s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(fan.length), 3));
  g.setAttribute('fan', new THREE.Float32BufferAttribute(fan, 3));
  g.setIndex(index);
  return g;
}

/**
 * Every guard's cone and shadow in one draw call. Per guard: `iCone` (reach, half angle, suspicion 0..1, alert 0..1), `iTint` (colour and
 * strength) and `iClip` (no cone north of this z); the instance matrix holds his feet and where the cone looks. Rings ripple outwards like a radar; suspicion fills it red from the guard out
 */
export function createConeMesh(count: number): THREE.InstancedMesh {
  const g = coneGeometry();
  const cone = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iCone', cone);
  g.setAttribute('iTint', tint);
  const clip = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(-1e4), 1);
  g.setAttribute('iClip', clip);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
    uniforms: { uTime: sharedUniforms.uTime, uNight: sharedUniforms.uNight },
    vertexShader: /* glsl */ `
      attribute vec3 fan;
      attribute vec4 iCone;
      attribute vec4 iTint;
      attribute float iClip;
      varying vec3 vFan;
      varying vec4 vCone;
      varying vec4 vTint;
      varying float vClip;
      void main() {
        vec3 p;
        if (fan.z > 0.5) {
          // the shadow at his feet: an oval a little longer than wide
          p = vec3(cos(fan.x) * 0.36, 0.0, sin(fan.x) * 0.3) * fan.y;
        } else {
          float a = fan.x * iCone.y;
          float r = fan.y * iCone.x;
          p = vec3(sin(a) * r, 0.0, cos(a) * r);
        }
        vFan = fan;
        vCone = iCone;
        vTint = iTint;
        vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
        // how far past the clip line this point lies (the gate's cone stops at the arch); the shadow is never clipped
        vClip = fan.z > 0.5 ? 1.0 : world.z - iClip;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uNight;
      varying vec3 vFan;
      varying vec4 vCone;
      varying vec4 vTint;
      varying float vClip;
      void main() {
        if (vClip < 0.0) discard;
        if (vFan.z > 0.5) {
          float d = clamp(1.0 - vFan.y, 0.0, 1.0);
          gl_FragColor = vec4(0.05, 0.045, 0.06, smoothstep(0.0, 0.8, d) * mix(0.55, 0.38, uNight));
          return;
        }
        float e = vFan.y;
        float side = abs(vFan.x);
        float strength = vTint.a;
        // soft body, brighter near him, gone at his feet
        float body = mix(0.2, 0.07, e) * smoothstep(0.0, 0.12, e);
        // the rim and both edges, crisp enough to read from the follow camera
        float rim = smoothstep(0.955, 0.995, e) * 0.6 + smoothstep(0.93, 0.99, side) * 0.38 * smoothstep(0.08, 0.2, e);
        // radar rings rippling outwards, faster on alert
        float t = fract(e * 1.6 - uTime * (0.42 + 0.5 * vCone.w));
        float ring = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.05, 0.16, t)) * 0.32 * smoothstep(0.1, 0.25, e);
        vec3 colour = vTint.rgb;
        // suspicion: red fills the cone from the guard outwards
        float caught = step(e, vCone.z) * step(0.001, vCone.z);
        colour = mix(colour, vec3(1.0, 0.24, 0.16), caught * 0.85);
        float pulse = 1.0 + vCone.w * 0.35 * sin(uTime * 9.0);
        float alpha = (body + rim + ring + caught * 0.12) * strength * pulse * mix(1.0, 1.3, uNight);
        gl_FragColor = vec4(colour * mix(1.0, 1.25, uNight), clamp(alpha, 0.0, 0.85));
      }`,
  });
  material.name = 'guard-cones';
  const mesh = new THREE.InstancedMesh(g, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // the guards move; the layer hides the whole mesh when every guard is far away
  mesh.renderOrder = 7;
  mesh.name = 'guard-cones';
  return mesh;
}

/** Colours of a cone: relaxed (you wear the ID, or he is off duty), watching (no ID, on duty), on alert */
export const CONE_TINT = {
  relaxed: { colour: new THREE.Color('#8fe3d2'), strength: 0.42 },
  watching: { colour: new THREE.Color('#ffe08a'), strength: 0.95 },
  alert: { colour: new THREE.Color('#ff9a3c'), strength: 1.1 },
};
