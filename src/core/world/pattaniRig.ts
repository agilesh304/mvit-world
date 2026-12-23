import * as THREE from 'three';
import { sharedUniforms } from './materials';
import { DASH_SEAT, PATTANI_CAR } from './pattani';
import { LOBBY_LAMPS_GLSL } from './lobbyLamps';

/**
 * Prof. Bora, his knitted elephant Kutty, the car's headlamp flash and the sparkle over a hidden Kutty: one mesh, one draw call.
 * Every vertex belongs to a part, and every part follows its own matrix (`uParts`), posed on the CPU by PattaniLayer. Built facing +Z,
 * feet at the origin; his left is +X.
 */
export const PART = { BODY: 0, HEAD: 1, BROW_L: 2, BROW_R: 3, LIDS: 4, UPPER_L: 5, FORE_L: 6, UPPER_R: 7, FORE_R: 8, PLUSH: 9, LAMPS: 10, GLINT: 11 } as const;
export const PART_COUNT = 12;

/** Joints, in the frame of the part they hang from */
export const JOINT = {
  neck: [0, 1.39, 0] as const,
  shoulderL: [0.215, 1.3, 0] as const,
  shoulderR: [-0.215, 1.3, 0] as const,
  elbow: [0, -0.29, 0] as const,
  browL: [0.05, 0.19, 0.123] as const,
  browR: [-0.05, 0.19, 0.123] as const,
  /** top edge of the eyes, where the lids hang from */
  lids: [0, 0.1725, 0] as const,
};
/** Hands hang this far below the elbow */
export const HAND_DROP = 0.3;

const SKIN = '#8a5a3c';
const TWEED = '#86694a';
const HAIR = '#1c1a18';

/** Gathers boxes and shapes into one geometry; each vertex remembers its part (its matrix in `uParts`) and how it glows */
export class RigBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private part: number[] = [];
  private glow: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();

  add(source: THREE.BufferGeometry, part: number, colour: string, x: number, y: number, z: number, o: { rx?: number; ry?: number; rz?: number; scale?: readonly [number, number, number]; glow?: number } = {}): this {
    const g = source.index ? source.toNonIndexed() : source.clone();
    const e = new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
    const s = o.scale ?? [1, 1, 1];
    g.applyMatrix4(this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(e), new THREE.Vector3(...s)));
    this.c.set(colour);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.part.push(part);
      this.glow.push(o.glow ?? 0);
    }
    g.dispose();
    source.dispose();
    return this;
  }

  box(part: number, colour: string, x: number, y: number, z: number, w: number, h: number, d: number, o: Parameters<RigBuilder['add']>[6] = {}): this {
    return this.add(new THREE.BoxGeometry(w, h, d), part, colour, x, y, z, o);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('part', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glow, 1));
    return g;
  }
}

function arm(b: RigBuilder, upper: number, fore: number): void {
  b.box(upper, TWEED, 0, -0.15, 0, 0.1, 0.3, 0.11);
  b.box(fore, TWEED, 0, -0.12, 0, 0.09, 0.25, 0.1);
  b.box(fore, '#5b4530', 0, -0.03, -0.052, 0.06, 0.08, 0.008); // elbow patch
  b.box(fore, '#f1eee6', 0, -0.25, 0, 0.085, 0.022, 0.095); // shirt cuff
  b.box(fore, SKIN, 0, -0.3, 0.004, 0.065, 0.09, 0.05);
}

/** The knitted elephant, sitting on its bottom with its trunk up: about 0.2 long */
function kutty(b: RigBuilder): void {
  const BLUE = '#93abc6';
  b.add(new THREE.IcosahedronGeometry(0.065, 1), PART.PLUSH, BLUE, 0, 0.065, 0, { scale: [1, 0.85, 1.15] });
  b.add(new THREE.IcosahedronGeometry(0.05, 1), PART.PLUSH, BLUE, 0, 0.12, 0.07);
  for (const s of [-1, 1]) {
    b.box(PART.PLUSH, '#d99fb0', s * 0.055, 0.13, 0.058, 0.014, 0.07, 0.06, { ry: s * 0.35 });
    b.box(PART.PLUSH, BLUE, s * 0.036, 0.012, 0.045, 0.034, 0.03, 0.034);
    b.box(PART.PLUSH, BLUE, s * 0.04, 0.012, -0.05, 0.034, 0.03, 0.034);
    b.box(PART.PLUSH, '#141414', s * 0.024, 0.135, 0.113, 0.012, 0.012, 0.006);
  }
  b.box(PART.PLUSH, BLUE, 0, 0.085, 0.122, 0.026, 0.06, 0.026, { rx: 0.35 });
  b.box(PART.PLUSH, BLUE, 0, 0.06, 0.14, 0.022, 0.03, 0.022, { rx: -0.6 });
  b.box(PART.PLUSH, '#c62f3c', 0, 0.098, 0.045, 0.11, 0.022, 0.06); // knitted scarf
}

let geometry: THREE.BufferGeometry | null = null;

export function getPattaniGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const b = new RigBuilder();
  const B = PART.BODY;
  // Shoes, grey trousers and the tweed jacket with its red tie
  for (const s of [-1, 1]) {
    b.box(B, '#3a2a1e', s * 0.09, 0.035, 0.03, 0.1, 0.07, 0.25);
    b.box(B, '#4a4d55', s * 0.09, 0.455, 0, 0.12, 0.77, 0.14);
    b.box(B, '#6f5539', s * 0.068, 1.18, 0.119, 0.04, 0.2, 0.012, { rz: s * 0.35 }); // lapels
  }
  b.box(B, '#7d6244', 0, 0.84, 0, 0.4, 0.12, 0.245);
  b.box(B, TWEED, 0, 1.07, 0, 0.38, 0.5, 0.23);
  b.box(B, TWEED, 0, 1.3, 0, 0.46, 0.06, 0.22);
  b.box(B, '#f1eee6', 0, 1.21, 0.117, 0.13, 0.15, 0.01);
  b.box(B, '#b3172a', 0, 1.08, 0.124, 0.05, 0.26, 0.012);
  b.box(B, '#b3172a', 0, 1.24, 0.125, 0.046, 0.04, 0.016);
  b.box(B, '#b3172a', 0.12, 1.2, 0.118, 0.05, 0.03, 0.01); // pocket square
  b.box(B, SKIN, 0, 1.36, 0, 0.08, 0.08, 0.08);
  // Head: a long, serious face, side-parted hair, a neat moustache and a nose with opinions
  const H = PART.HEAD;
  b.box(H, SKIN, 0, 0.135, 0.01, 0.2, 0.27, 0.22);
  b.box(H, HAIR, 0.01, 0.272, 0, 0.215, 0.05, 0.235);
  b.box(H, HAIR, 0, 0.17, -0.1, 0.21, 0.2, 0.04);
  for (const s of [-1, 1]) {
    b.box(H, HAIR, s * 0.103, 0.19, -0.02, 0.02, 0.12, 0.17);
    b.box(H, SKIN, s * 0.11, 0.13, 0, 0.025, 0.06, 0.04);
    b.box(H, '#f4f1ea', s * 0.05, 0.155, 0.121, 0.05, 0.035, 0.005);
    b.box(H, '#141414', s * 0.05, 0.152, 0.125, 0.02, 0.025, 0.004);
  }
  b.box(H, '#7d4f33', 0, 0.11, 0.135, 0.04, 0.075, 0.06);
  b.box(H, HAIR, 0, 0.065, 0.123, 0.085, 0.02, 0.016);
  b.box(H, '#4a2a20', 0, 0.035, 0.121, 0.05, 0.008, 0.004);
  // Brows and lids: the whole act is in these
  b.box(PART.BROW_L, HAIR, 0, 0, 0, 0.062, 0.017, 0.012);
  b.box(PART.BROW_R, HAIR, 0, 0, 0, 0.062, 0.017, 0.012);
  for (const s of [-1, 1]) b.box(PART.LIDS, SKIN, s * 0.05, -0.02, 0.1265, 0.056, 0.04, 0.006);
  arm(b, PART.UPPER_L, PART.FORE_L);
  arm(b, PART.UPPER_R, PART.FORE_R);
  kutty(b);
  // The car's headlamps, lit by uFlash, in the car's own frame
  for (const s of [-1, 1]) b.add(new THREE.CircleGeometry(0.078, 10), PART.LAMPS, '#fff4c8', s * 0.48, 0.47, 1.537, { glow: 1 });
  // A sparkle over a hidden Kutty, lit by uGlint
  b.add(new THREE.OctahedronGeometry(0.19), PART.GLINT, '#fff1a0', 0, 0, 0, { scale: [0.26, 1, 0.26], glow: 2 });
  b.add(new THREE.OctahedronGeometry(0.19), PART.GLINT, '#fff1a0', 0, 0, 0, { scale: [1, 0.26, 0.26], glow: 2 });
  geometry = b.build();
  return geometry;
}

/** World matrices of the parts, and the two lights of the act */
export const rigUniforms = {
  uParts: { value: Array.from({ length: PART_COUNT }, () => new THREE.Matrix4()) },
  uFlash: { value: 0 },
  uGlint: { value: 0 },
};

export interface RigUniforms {
  uParts: { value: THREE.Matrix4[] };
  /** lights vertices with glow 1 (his car's lamps, a guard's torch) */
  uFlash: { value: number };
  /** lights vertices with glow 2 (the sparkle over Kutty, the marks over a guard) */
  uGlint: { value: number };
  /** a lamp's warmth over them after dark, on top of the night's (Sheru Bhai under the gazebo's lamp); left out it is 0 */
  uWarm?: { value: number };
}

/** The rig shader: every vertex follows the matrix of its part, with the students' rim and night light. Shared by Prof. Bora and the guards */
export function createRigMaterial(name: string, uniforms: RigUniforms, partCount: number): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part;
        attribute float glow;
        uniform mat4 uParts[${partCount}];
        varying float vGlow;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        mat4 partMatrix = uParts[int(part + 0.5)];
        objectNormal = normalize(mat3(partMatrix) * objectNormal);`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = (partMatrix * vec4(position, 1.0)).xyz;
        vGlow = glow;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vGlow;
        uniform vec3 uSkyLight;
        uniform float uNight;
        uniform float uFlash;
        uniform float uGlint;
        uniform float uWarm;
        ${LOBBY_LAMPS_GLSL}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.45 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * (0.16 + uWarm);
          totalEmissiveRadiance += diffuseColor.rgb * lobbyLamps(vViewPosition, vNormal);
          float lamp = step(0.5, vGlow) * step(vGlow, 1.5);
          float spark = step(1.5, vGlow);
          totalEmissiveRadiance += diffuseColor.rgb * (lamp * uFlash * 2.6 + spark * uGlint * 3.2);
        }`
      );
  };
  material.customProgramCacheKey = () => `${name}-${partCount}`;
  return material;
}

export function createPattaniMaterial(): THREE.Material {
  return createRigMaterial('pattani-rig', rigUniforms, PART_COUNT);
}

/** Everything he and Kutty ever reach stays inside this sphere, except Kutty riding on the player's head (PattaniLayer turns culling off then) */
export const PARKING_SPHERE = new THREE.Sphere(new THREE.Vector3(-33, 1, -32), 22);

export function createPattaniMesh(): THREE.Mesh {
  const g = getPattaniGeometry();
  g.boundingSphere = PARKING_SPHERE.clone();
  const mesh = new THREE.Mesh(g, createPattaniMaterial());
  mesh.name = 'pattani';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);

/** The car in the campus frame: its body sits 0.04 up, as built */
export function carMatrix(out: THREE.Matrix4): THREE.Matrix4 {
  return out.compose(_v.set(PATTANI_CAR.x, 0.04, PATTANI_CAR.z), _q.setFromAxisAngle(_up, PATTANI_CAR.rotY), _s.set(1, 1, 1));
}

/** Kutty on the dashboard, in the campus frame */
const _car = new THREE.Matrix4();
export function dashPoint(out: THREE.Vector3): THREE.Vector3 {
  return out.set(...DASH_SEAT).applyMatrix4(carMatrix(_car));
}

// ---------------------------------------------------------------- Arms
/** Shoulder: swing about the vertical, forward lift, sideways lift; then the elbow bend. Radians */
export interface ArmPose {
  swing: number;
  fwd: number;
  out: number;
  bend: number;
}
export type Side = 1 | -1;
const SHOULDER = (side: Side) => (side > 0 ? JOINT.shoulderL : JOINT.shoulderR);

const _a = new THREE.Matrix4();
const _b = new THREE.Matrix4();

/** Upper arm and forearm matrices under `root` (the body's frame) */
export function armMatrices(root: THREE.Matrix4, side: Side, a: ArmPose, upper: THREE.Matrix4, fore: THREE.Matrix4): void {
  const [sx, sy, sz] = SHOULDER(side);
  upper.copy(root).multiply(_a.makeTranslation(sx, sy, sz)).multiply(_a.makeRotationY(a.swing)).multiply(_a.makeRotationX(-a.fwd)).multiply(_a.makeRotationZ(a.out));
  fore.copy(upper).multiply(_a.makeTranslation(...JOINT.elbow)).multiply(_b.makeRotationX(-a.bend));
}

const _I = new THREE.Matrix4();
const _u = new THREE.Matrix4();
const _f = new THREE.Matrix4();
/** Where the hand ends up, in the body's frame */
export function handPoint(side: Side, a: ArmPose, out: THREE.Vector3): THREE.Vector3 {
  armMatrices(_I, side, a, _u, _f);
  return out.set(0, -HAND_DROP, 0).applyMatrix4(_f);
}

const _h = new THREE.Vector3();
/** Arm angles that put the hand at `target` (body frame), keeping the shoulder as plain as it can. A few hundred tries: done once per pose */
export function reach(side: Side, target: readonly [number, number, number]): ArmPose {
  const t = new THREE.Vector3(...target);
  const LIMITS: Record<keyof ArmPose, [number, number]> = { swing: [-1.2, 1.2], fwd: [-0.6, 3.0], out: side > 0 ? [-0.5, 1.9] : [-1.9, 0.5], bend: [0, 2.7] };
  const cost = (a: ArmPose) => handPoint(side, a, _h).distanceToSquared(t) + 0.0015 * (a.swing * a.swing + a.out * a.out);
  const a: ArmPose = { swing: 0, fwd: 0.4, out: side * 0.15, bend: 0.6 };
  let best = cost(a);
  for (let step = 0.5; step > 0.002; step *= 0.6) {
    for (let round = 0; round < 12; round++) {
      let moved = false;
      for (const k of ['swing', 'fwd', 'out', 'bend'] as const) {
        for (const d of [step, -step]) {
          const was = a[k];
          a[k] = THREE.MathUtils.clamp(was + d, ...LIMITS[k]);
          const c = cost(a);
          if (c < best - 1e-9) {
            best = c;
            moved = true;
          } else a[k] = was;
        }
      }
      if (!moved) break;
    }
  }
  return a;
}

/** Hands for every gesture, in the body's frame (feet at the origin, facing +Z, his left is +X) */
const HANDS = {
  rest: [[0.25, 0.74, 0.03], [-0.25, 0.74, 0.03]],
  watch: [[0.05, 1.12, 0.31], null],
  tie: [null, [-0.01, 1.21, 0.2]],
  shush: [null, [-0.015, 1.43, 0.2]],
  panic: [[0.15, 1.72, 0.04], [-0.15, 1.72, 0.04]],
  gimme: [[0.2, 1.08, 0.43], [-0.2, 1.08, 0.43]],
  wring: [[0.03, 1.0, 0.24], [-0.03, 1.0, 0.24]],
  hug: [[-0.04, 1.12, 0.25], [0.04, 1.1, 0.25]],
  cheer: [[0.33, 1.86, 0.08], [-0.33, 1.86, 0.08]],
  thumbs: [null, [-0.18, 1.22, 0.38]],
  cross: [[-0.08, 1.1, 0.17], [0.08, 1.06, 0.19]],
  startle: [[0.56, 1.15, 0.1], [-0.56, 1.15, 0.1]],
} as const satisfies Record<string, readonly [readonly [number, number, number] | null, readonly [number, number, number] | null]>;
export type Gesture = keyof typeof HANDS;

let poses: Record<Gesture, [ArmPose | null, ArmPose | null]> | null = null;
/** [left, right] arm for each gesture; null leaves that arm as it was */
export function gestures(): Record<Gesture, [ArmPose | null, ArmPose | null]> {
  if (poses) return poses;
  poses = {} as Record<Gesture, [ArmPose | null, ArmPose | null]>;
  for (const [g, [l, r]] of Object.entries(HANDS) as Array<[Gesture, (typeof HANDS)[Gesture]]>) poses[g] = [l && reach(1, l), r && reach(-1, r)];
  // Two shapes matter more than where the hands land: arms hanging loose, and arms flung wide
  const shape = (swing: number, fwd: number, out: number, bend: number): [ArmPose, ArmPose] => [{ swing, fwd, out, bend }, { swing: -swing, fwd, out: -out, bend }];
  poses.rest = shape(0, 0.06, 0.09, 0.14);
  poses.startle = shape(0.1, 0.35, 1.15, 0.45);
  return poses;
}

/** An arm pointing straight at `target` (body frame) */
export function pointAt(side: Side, target: THREE.Vector3): ArmPose {
  const s = new THREE.Vector3(...SHOULDER(side));
  const tip = target.clone().sub(s).normalize().multiplyScalar(0.585).add(s);
  return reach(side, [tip.x, tip.y, tip.z]);
}

