import * as THREE from 'three';
import { RigBuilder, createRigMaterial, type RigUniforms } from './pattaniRig';

/**
 * Biscuit's body: one mesh, one draw call, on Prof. Bora's rig shader (pattaniRig.ts). An Indian campus dog (a pariah): fawn coat, darker
 * saddle, white chest and socks, upright ears and a tail curled over the back. Built facing +Z, paws on y = 0, about 0.46 to the shoulder
 * (55 cm). Each part follows its own matrix in `uParts`, posed on the CPU by DogLayer. Its ground shadow and the heart over its head are parts
 * of the same mesh, so a dog costs one call however it is posed.
 */
export const DPART = { BODY: 0, HEAD: 1, JAW: 2, EARS: 3, TAIL: 4, LEG_FL: 5, LEG_FR: 6, LEG_BL: 7, LEG_BR: 8, SHADOW: 9, HEART: 10 } as const;
export const DOG_PART_COUNT = 11;

/** Joints in the body's frame (and the jaw and ears in the head's) */
export const DOG_JOINT = {
  neck: [0, 0.45, 0.2] as const,
  jaw: [0, 0.012, 0.075] as const,
  ears: [0, 0.085, 0.02] as const,
  tail: [0, 0.42, -0.25] as const,
  legFL: [0.058, 0.34, 0.16] as const,
  legFR: [-0.058, 0.34, 0.16] as const,
  legBL: [0.058, 0.34, -0.17] as const,
  legBR: [-0.058, 0.34, -0.17] as const,
  /** where the rump touches the ground when it sits */
  hip: [0, 0.34, -0.19] as const,
};
export const DOG_LEG = 0.34;
/** Drawn within this distance of the camera (Full, Fast): beyond it a dog is a few pixels */
export const DOG_ZONE_REACH = [45, 32] as const;

const FAWN = '#c4884c';
const SADDLE = '#9c6534';
const CREAM = '#efe4d2';
const MUZZLE = '#d6a46a';

const sphere = () => new THREE.SphereGeometry(1, 8, 6);

function leg(b: RigBuilder, part: number, back: boolean): void {
  if (back) b.add(sphere(), part, FAWN, 0, -0.07, -0.005, { scale: [0.04, 0.085, 0.06] }); // thigh
  b.box(part, FAWN, 0, -DOG_LEG / 2 + 0.02, 0, 0.038, DOG_LEG - 0.06, 0.04);
  b.box(part, CREAM, 0, -DOG_LEG + 0.045, 0.004, 0.036, 0.05, 0.038); // white socks
  b.box(part, CREAM, 0, -DOG_LEG + 0.012, 0.016, 0.044, 0.024, 0.062);
}

let geometry: THREE.BufferGeometry | null = null;

export function getDogGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const b = new RigBuilder();
  const B = DPART.BODY;
  // Body: deep chest, tucked waist, the saddle along the back and the white bib
  b.add(sphere(), B, FAWN, 0, 0.37, 0.08, { scale: [0.085, 0.105, 0.17] });
  b.add(sphere(), B, FAWN, 0, 0.375, -0.12, { scale: [0.075, 0.085, 0.14] });
  b.add(sphere(), B, SADDLE, 0, 0.425, -0.03, { scale: [0.06, 0.04, 0.2] });
  b.add(sphere(), B, CREAM, 0, 0.325, 0.17, { scale: [0.06, 0.085, 0.06] });
  b.add(sphere(), B, FAWN, 0, 0.44, 0.19, { scale: [0.05, 0.075, 0.06], rx: -0.5 }); // neck
  // Head: a wedge-shaped skull, a long muzzle, a dark nose and two bright eyes
  const H = DPART.HEAD;
  b.add(sphere(), H, FAWN, 0, 0.045, 0.02, { scale: [0.066, 0.062, 0.075] });
  b.box(H, MUZZLE, 0, 0.022, 0.1, 0.06, 0.048, 0.09);
  b.box(H, SADDLE, 0, 0.05, 0.075, 0.03, 0.012, 0.06); // the darker stripe down the nose
  b.box(H, '#1d1714', 0, 0.035, 0.148, 0.028, 0.022, 0.016);
  for (const s of [-1, 1]) {
    b.box(H, '#1a1410', s * 0.032, 0.07, 0.072, 0.016, 0.014, 0.008);
    b.box(H, '#f4efe6', s * 0.036, 0.074, 0.0765, 0.005, 0.005, 0.002); // catchlight
  }
  // Lower jaw with the tongue on it: it shows when the mouth opens
  b.box(DPART.JAW, MUZZLE, 0, -0.008, 0.035, 0.05, 0.016, 0.08);
  b.box(DPART.JAW, '#d9677a', 0, 0.002, 0.05, 0.032, 0.007, 0.075);
  // Ears, upright and a little apart
  for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.026, 0.07, 4), DPART.EARS, SADDLE, s * 0.04, 0.03, -0.005, { rz: -s * 0.28, ry: Math.PI / 4, scale: [1, 1, 0.55] });
  // Tail curled up over the back, white at the tip
  const T = DPART.TAIL;
  b.box(T, FAWN, 0, 0.045, -0.03, 0.036, 0.1, 0.036, { rx: -0.55 });
  b.box(T, FAWN, 0, 0.11, -0.03, 0.032, 0.07, 0.032, { rx: 0.5 });
  b.box(T, SADDLE, 0, 0.13, 0.025, 0.03, 0.03, 0.06, { rx: 0.2 });
  b.box(T, CREAM, 0, 0.115, 0.065, 0.026, 0.03, 0.03, { rx: 0.9 });
  leg(b, DPART.LEG_FL, false);
  leg(b, DPART.LEG_FR, false);
  leg(b, DPART.LEG_BL, true);
  leg(b, DPART.LEG_BR, true);
  // A soft-edged shadow: a dark core and a lighter rim, flat on the ground
  b.add(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), DPART.SHADOW, '#26211c', 0, 0, 0, { scale: [0.16, 1, 0.3] });
  b.add(new THREE.RingGeometry(1, 1.35, 12).rotateX(-Math.PI / 2), DPART.SHADOW, '#4a4339', 0, -0.001, 0, { scale: [0.16, 1, 0.3] });
  // The heart over its head when it is happy, lit by uGlint
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.03, 6, 4), DPART.HEART, '#e8445a', s * 0.024, 0.02, 0, { glow: 2 });
  b.add(new THREE.ConeGeometry(0.042, 0.06, 6), DPART.HEART, '#e8445a', 0, -0.016, 0, { rx: Math.PI, glow: 2 });
  geometry = b.build();
  return geometry;
}

export interface DogRig {
  mesh: THREE.Mesh;
  uniforms: RigUniforms;
}

export function createDogMesh(): DogRig {
  const uniforms: RigUniforms = {
    uParts: { value: Array.from({ length: DOG_PART_COUNT }, () => new THREE.Matrix4()) },
    uFlash: { value: 0 },
    uGlint: { value: 1 },
  };
  const mesh = new THREE.Mesh(getDogGeometry(), createRigMaterial('dog-rig', uniforms, DOG_PART_COUNT));
  mesh.name = 'dog';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  // the parts are posed in the campus frame wherever it roams: DogLayer hides it by its detail zone instead
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** The moving parts of a pose, eased by DogLayer each frame. Angles in radians, heights in units */
export interface DogAnim {
  /** gait phase, driven by distance */
  gait: number;
  /** 0 standing .. 1 full stride; `run` 0 trot .. 1 gallop */
  stride: number;
  run: number;
  /** tail side to side, and tucked down (0..1) */
  wag: number;
  tuck: number;
  /** 0 ears up .. 1 flat back */
  ears: number;
  jaw: number;
  headYaw: number;
  /** positive tips the nose down */
  headPitch: number;
  headTilt: number;
  hop: number;
  /** 0..1 low to the ground (hiding) */
  crouch: number;
  heart: number;
  /** the heart turns to the camera */
  faceYaw: number;
}

export const restingAnim = (): DogAnim => ({ gait: 0, stride: 0, run: 0, wag: 0, tuck: 0, ears: 0, jaw: 0, headYaw: 0, headPitch: 0, headTilt: 0, hop: 0, crouch: 0, heart: 0, faceYaw: 0 });

const _root = new THREE.Matrix4();
const _body = new THREE.Matrix4();
const _head = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const T = (x: number, y: number, z: number) => _m.makeTranslation(x, y, z);

/** All eleven part matrices for a dog standing at `p` (dog.ts DogPose) doing `a` */
export function poseDog(M: THREE.Matrix4[], p: { x: number; y: number; z: number; yaw: number; sit: number; lie: number }, a: DogAnim): void {
  const sit = Math.min(1, Math.max(0, p.sit));
  const lie = Math.min(1, Math.max(0, p.lie)) * (1 - sit);
  _root.compose(_v.set(p.x, p.y, p.z), _q.setFromAxisAngle(_up, p.yaw), _s.set(1, 1, 1));
  // the shadow stays on the ground and shrinks a little in a hop
  const shrink = 1 - Math.min(0.4, a.hop * 2);
  M[DPART.SHADOW].copy(_root).multiply(T(0, 0.012, -0.02 + 0.06 * sit)).multiply(_m.makeScale(shrink, 1, shrink * (1 - 0.25 * sit)));

  // Body: down for lying, sitting or hiding; a gallop rocks it; sitting tips it up about the hip
  const bob = Math.abs(Math.sin(a.gait)) * 0.02 * a.stride * (1 + a.run);
  const rock = Math.sin(a.gait) * 0.07 * a.run * a.stride;
  const [hx, hy, hz] = DOG_JOINT.hip;
  _body.copy(_root)
    .multiply(T(0, a.hop + bob - 0.06 * a.crouch - 0.25 * lie - 0.19 * sit, 0)) // lying: the belly (0.265 up standing) on the ground
    .multiply(T(hx, hy, hz))
    .multiply(_m.makeRotationX(-0.62 * sit + rock))
    .multiply(T(-hx, -hy, -hz));
  M[DPART.BODY].copy(_body);

  // Legs: diagonal pairs swing together; folded under for sitting, stretched forward for lying
  const amp = a.stride * (0.4 + 0.45 * a.run);
  const legs: Array<[number, readonly [number, number, number], boolean, number]> = [
    [DPART.LEG_FL, DOG_JOINT.legFL, true, 0],
    [DPART.LEG_FR, DOG_JOINT.legFR, true, Math.PI],
    [DPART.LEG_BL, DOG_JOINT.legBL, false, Math.PI],
    [DPART.LEG_BR, DOG_JOINT.legBR, false, 0],
  ];
  for (const [part, [x, y, z], front, phase] of legs) {
    let ang = -amp * Math.sin(a.gait + phase);
    ang += front ? 0.62 * sit : -1.2 * sit;
    ang = ang * (1 - lie) + (front ? -1.45 : -1.3) * lie;
    M[part].copy(_body).multiply(T(x + (front ? 0 : Math.sign(x) * 0.02 * lie), y, z)).multiply(_m.makeRotationX(ang));
  }

  // Head: looks about, tips up at you when you stand over it; lying, it rests low
  const [nx, ny, nz] = DOG_JOINT.neck;
  _head.copy(_body)
    .multiply(T(nx, ny - 0.06 * lie, nz + 0.04 * lie))
    .multiply(_m.makeRotationY(a.headYaw))
    .multiply(_m.makeRotationX(a.headPitch + 0.5 * sit + 0.15 * lie))
    .multiply(_m.makeRotationZ(a.headTilt));
  M[DPART.HEAD].copy(_head);
  M[DPART.JAW].copy(_head).multiply(T(...DOG_JOINT.jaw)).multiply(_m.makeRotationX(Math.max(0, a.jaw)));
  M[DPART.EARS].copy(_head).multiply(T(...DOG_JOINT.ears)).multiply(_m.makeRotationX(-1.05 * a.ears));
  M[DPART.TAIL].copy(_body).multiply(T(...DOG_JOINT.tail)).multiply(_m.makeRotationX(-2.2 * a.tuck)).multiply(_m.makeRotationY(a.wag));

  // The heart pops up over the head and rises as it fades
  if (a.heart > 0.01) {
    _v.set(0, 0.16, 0.05).applyMatrix4(_head);
    const pop = a.heart > 0.85 ? 1 + Math.sin(((1 - a.heart) / 0.15) * Math.PI) * 0.4 : Math.min(1, a.heart * 2.5);
    M[DPART.HEART].compose(_v.setY(_v.y + 0.12 + 0.18 * (1 - a.heart)), _q.setFromAxisAngle(_up, a.faceYaw), _s.setScalar(pop));
  } else M[DPART.HEART].makeScale(0, 0, 0);
}
