import * as THREE from 'three';
import { RigBuilder } from '../core/world/pattaniRig';
import { sharedUniforms } from '../core/world/materials';
import { RIDE_SPEED, rideAt, type RidePose } from './beta';

/**
 * Santa on an old round-lamp motorcycle, for the film only (`?reel=santa`; loaded with the reel's own chunk, never in the game). Built in
 * the bike's own frame: +Z ahead, the ground at 0, his left at +X, sized to the campus's people. The rider and the bike are one mesh whose
 * parts the shader moves (wheels, bars, the hat's tip and scarf in the wind, the sack on its springs); the headlight's beam, its pool on
 * the ground, the shadow and the sparks are additive or soft quads of their own. No light objects: the campus keeps its two.
 */
const PART = { body: 0, front: 1, rear: 2, steer: 3, rider: 4, tip: 5, sack: 6, scarf: 7 } as const;
/** What a vertex is made of, in its `glow` */
const MATTE = 0;
const FUR = 0.1;
const PAINT = 0.4;
const CHROME = 0.7;
const BULB = 1;
const TAIL = 2;
const LAMP = 3;

const WHEEL = { r: 0.32, front: 0.66, rear: -0.58 } as const;
const HEAD = { bottom: [0, 0.62, 0.5] as const, top: [0, 0.97, 0.36] as const };
/** The headlamp's glass */
export const LAMP_AT = [0, 0.9, 0.62] as const;
const HAT_TIP = [0, 1.83, -0.12] as const;
const SCARF = [0, 1.36, -0.2] as const;
const SACK = [0, 0.86, -0.72] as const;

const RED = '#c8202c';
const DEEP = '#8f1220';
const WHITE = '#f4f0e6';
const GOLD = '#e9b53a';
const BLACK = '#1b1a1c';
const STEEL = '#c9ced4';
const LEATHER = '#4a2c1c';
const BURLAP = '#a77b46';
const SKIN = '#e3ad88';

type V = readonly [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

function between(g: RigBuilder, part: number, colour: string, a: V, b: V, make: (len: number) => THREE.BufferGeometry, glow = 0): void {
  _a.set(...a);
  _b.set(...b);
  const len = _a.distanceTo(_b);
  _q.setFromUnitVectors(UP, _b.clone().sub(_a).divideScalar(len));
  _e.setFromQuaternion(_q);
  const mid = _a.add(_b).multiplyScalar(0.5);
  g.add(make(len), part, colour, mid.x, mid.y, mid.z, { rx: _e.x, ry: _e.y, rz: _e.z, glow });
}
/** A limb: round at both ends */
const limb = (g: RigBuilder, part: number, colour: string, a: V, b: V, r: number, glow = 0) => between(g, part, colour, a, b, (l) => new THREE.CapsuleGeometry(r, l, 5, 14), glow);
const rod = (g: RigBuilder, part: number, colour: string, a: V, b: V, r: number, glow = 0, r1 = r) => between(g, part, colour, a, b, (l) => new THREE.CylinderGeometry(r1, r, l, 12), glow);
const ball = (g: RigBuilder, part: number, colour: string, x: number, y: number, z: number, r: number, scale: V = [1, 1, 1], glow = 0, o: { rx?: number; ry?: number; rz?: number } = {}) =>
  g.add(new THREE.SphereGeometry(r, 22, 16), part, colour, x, y, z, { scale, glow, ...o });
/** A ring standing in the bike's own plane */
const ring = (g: RigBuilder, part: number, colour: string, z: number, r: number, tube: number, glow = 0, arc = Math.PI * 2, from = 0, y: number = WHEEL.r) =>
  g.add(new THREE.TorusGeometry(r, tube, 10, 44, arc).rotateZ(from), part, colour, 0, y, z, { ry: -Math.PI / 2, glow });

/** The sack's side: [height over the rack, radius], slumped at the bottom, tied at the neck, its mouth open above the cord */
const SACK_SIDE = [[0, 0.0], [0.005, 0.17], [0.04, 0.245], [0.13, 0.28], [0.24, 0.262], [0.34, 0.215], [0.43, 0.145], [0.465, 0.112], [0.5, 0.13], [0.56, 0.17], [0.565, 0.155], [0.5, 0.1]] as const;
const sackRadius = (h: number): number => {
  for (let i = 1; i < 8; i++) if (h <= SACK_SIDE[i][0]) return SACK_SIDE[i - 1][1] + ((SACK_SIDE[i][1] - SACK_SIDE[i - 1][1]) * (h - SACK_SIDE[i - 1][0])) / (SACK_SIDE[i][0] - SACK_SIDE[i - 1][0]);
  return 0.112;
};
/** Turned from its side, then creased: the folds run down from the cord and die out where it is full */
function sackShape(): THREE.BufferGeometry {
  const side = new THREE.SplineCurve(SACK_SIDE.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(40).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
  const g = new THREE.LatheGeometry(side, 56);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const near = Math.exp(-Math.pow((y - 0.46) / 0.17, 2));
    const k = 1 + near * 0.13 * Math.sin(a * 13 + y * 5) + 0.05 * Math.sin(a * 3 + 1 + y * 6) * (1 - near) + 0.02 * Math.sin(a * 7 - y * 11);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

function wheel(g: RigBuilder, part: number, z: number): void {
  ring(g, part, BLACK, z, WHEEL.r - 0.045, 0.045, MATTE);
  ring(g, part, STEEL, z, WHEEL.r - 0.085, 0.016, CHROME);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    rod(g, part, STEEL, [i % 2 ? 0.03 : -0.03, WHEEL.r, z], [0, WHEEL.r + Math.cos(a) * (WHEEL.r - 0.09), z + Math.sin(a) * (WHEEL.r - 0.09)], 0.005, CHROME);
  }
  g.add(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 20), part, STEEL, 0, WHEEL.r, z, { rz: Math.PI / 2, glow: CHROME });
}

function bike(g: RigBuilder): void {
  const B = PART.body;
  wheel(g, PART.front, WHEEL.front);
  wheel(g, PART.rear, WHEEL.rear);
  // mudguards: a deep one behind, a short one that turns with the fork
  ring(g, B, DEEP, WHEEL.rear, WHEEL.r + 0.035, 0.042, PAINT, Math.PI * 0.95, Math.PI * 0.12);
  ring(g, PART.steer, DEEP, WHEEL.front, WHEEL.r + 0.035, 0.036, PAINT, Math.PI * 0.62, Math.PI * 0.2);
  // frame, engine with its fins, the exhaust along his right
  rod(g, B, BLACK, [0, 0.72, 0.38], [0, 0.3, 0.2], 0.026, PAINT);
  rod(g, B, BLACK, [0, 0.72, 0.38], [0, 0.66, -0.4], 0.026, PAINT);
  for (const s of [-1, 1]) {
    rod(g, B, BLACK, [s * 0.06, 0.28, 0.2], [s * 0.07, WHEEL.r, WHEEL.rear], 0.018, PAINT);
    rod(g, B, STEEL, [s * 0.1, 0.62, -0.42], [s * 0.1, WHEEL.r + 0.02, WHEEL.rear], 0.026, CHROME);
    for (let i = 0; i < 6; i++) ring(g, B, BLACK, -0.49 - i * 0.017, 0.034, 0.007, PAINT, Math.PI * 2, 0, 0.55 - i * 0.034);
  }
  g.add(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24), B, STEEL, 0, 0.33, 0.0, { rz: Math.PI / 2, glow: CHROME });
  g.box(B, '#3a3c40', 0, 0.36, -0.12, 0.15, 0.16, 0.2, { glow: PAINT });
  for (let i = 0; i < 6; i++) g.box(B, i % 2 ? '#55585d' : '#2c2e31', 0, 0.45 + i * 0.03, 0.05, 0.19 - i * 0.008, 0.016, 0.19 - i * 0.008, { rx: -0.12, glow: PAINT });
  limb(g, B, STEEL, [-0.1, 0.5, 0.16], [-0.14, 0.24, 0.2], 0.022, CHROME);
  limb(g, B, STEEL, [-0.14, 0.24, 0.2], [-0.16, 0.24, -0.3], 0.024, CHROME);
  limb(g, B, STEEL, [-0.16, 0.24, -0.34], [-0.17, 0.3, -0.92], 0.042, CHROME);
  // the tank: a teardrop, a gold line and a badge
  ball(g, B, RED, 0, 0.8, 0.13, 0.17, [0.86, 0.82, 1.75], PAINT, { rx: 0.1 });
  for (const s of [-1, 1]) {
    ball(g, B, GOLD, s * 0.13, 0.81, 0.17, 0.07, [0.25, 0.62, 1.7], CHROME);
    rod(g, B, BLACK, [s * 0.05, 0.3, -0.1], [s * 0.2, 0.3, -0.04], 0.016, PAINT); // the pegs
  }
  // the saddle, the rack, the tail lamp
  ball(g, B, LEATHER, 0, 0.77, -0.26, 0.17, [0.95, 0.42, 1.25], PAINT);
  for (const s of [-1, 1]) rod(g, B, STEEL, [s * 0.13, 0.7, -0.42], [s * 0.13, 0.73, -1.0], 0.012, CHROME);
  for (let i = 0; i < 4; i++) rod(g, B, STEEL, [-0.13, 0.712 + i * 0.006, -0.5 - i * 0.15], [0.13, 0.712 + i * 0.006, -0.5 - i * 0.15], 0.01, CHROME);
  ball(g, B, '#f01208', 0, 0.62, -0.965, 0.045, [1, 1, 0.6], TAIL);

  // what turns: the fork, the bars, the lamp in its chrome shell
  const S = PART.steer;
  for (const s of [-1, 1]) {
    rod(g, S, STEEL, [s * 0.075, HEAD.top[1] - 0.03, HEAD.top[2]], [s * 0.075, WHEEL.r, WHEEL.front], 0.02, CHROME);
    limb(g, S, STEEL, [s * 0.05, 1.0, 0.34], [s * 0.24, 1.07, 0.3], 0.014, CHROME);
    limb(g, S, STEEL, [s * 0.24, 1.07, 0.3], [s * 0.39, 1.0, 0.12], 0.014, CHROME);
    limb(g, S, BLACK, [s * 0.35, 1.02, 0.17], [s * 0.41, 0.99, 0.08], 0.023, MATTE);
    rod(g, S, STEEL, [s * 0.26, 1.07, 0.29], [s * 0.36, 1.24, 0.3], 0.006, CHROME); // the mirrors
    ball(g, S, STEEL, s * 0.38, 1.27, 0.3, 0.05, [1, 0.85, 0.3], CHROME);
  }
  ball(g, S, STEEL, 0, 0.9, 0.5, 0.125, [1, 1, 0.95], CHROME);
  g.add(new THREE.TorusGeometry(0.115, 0.016, 10, 36), S, STEEL, 0, 0.9, 0.592, { glow: CHROME });
  g.add(new THREE.CircleGeometry(0.108, 32), S, '#fff3d2', LAMP_AT[0], LAMP_AT[1], LAMP_AT[2] - 0.018, { glow: LAMP });

  // the gift sack roped to the rack, presents out of its mouth, a string of bulbs round it
  const K = PART.sack;
  g.add(sackShape(), K, BURLAP, 0, 0.72, -0.74, { rx: -0.1, scale: [1, 1, 0.9], glow: FUR });
  g.add(new THREE.TorusGeometry(0.128, 0.022, 10, 32), K, GOLD, 0, 1.185, -0.787, { rx: Math.PI / 2 - 0.1, scale: [1, 0.9, 1], glow: PAINT });
  const gift = (x: number, y: number, z: number, w: number, h: number, c: string, r: string, ry: number, rz: number) => {
    g.box(K, c, x, y, z, w, h, w, { ry, rz, glow: PAINT });
    g.box(K, r, x, y, z, w * 1.02, h * 1.02, w * 0.2, { ry, rz, glow: PAINT });
    g.box(K, r, x, y, z, w * 0.2, h * 1.02, w * 1.02, { ry, rz, glow: PAINT });
  };
  gift(-0.08, 1.32, -0.77, 0.14, 0.17, '#1f7a4d', GOLD, 0.4, 0.22);
  gift(0.08, 1.31, -0.81, 0.13, 0.14, '#f4efe6', RED, -0.5, -0.25);
  gift(-0.01, 1.31, -0.9, 0.11, 0.15, '#b51f2c', GOLD, 0.9, 0.05);
  const colours = ['#ffcf6a', '#ff5a4a', '#ffcf6a', '#58e08c', '#ffcf6a', '#6aa8ff'];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 4;
    const y = 0.8 + (i / 20) * 0.3;
    const r = sackRadius(y - 0.72) + 0.014;
    ball(g, K, colours[i % colours.length], Math.cos(a) * r, y, -0.74 - (y - 0.72) * 0.1 + Math.sin(a) * r * 0.9, 0.014, [1, 1, 1], BULB);
  }
}

function santa(g: RigBuilder): void {
  const R = PART.rider;
  for (const s of [-1, 1]) {
    // legs round the tank, boots on the pegs
    limb(g, R, RED, [s * 0.12, 0.86, -0.24], [s * 0.25, 0.8, 0.12], 0.092);
    limb(g, R, RED, [s * 0.25, 0.79, 0.12], [s * 0.21, 0.52, -0.02], 0.078);
    limb(g, R, BLACK, [s * 0.21, 0.52, -0.02], [s * 0.2, 0.36, -0.05], 0.07, PAINT);
    ball(g, R, BLACK, s * 0.2, 0.325, 0.02, 0.075, [0.85, 0.7, 1.7], PAINT);
    g.add(new THREE.TorusGeometry(0.078, 0.03, 10, 22), R, WHITE, s * 0.213, 0.535, -0.012, { rx: Math.PI / 2 - 0.4, glow: FUR });
    // arms out to the grips: red sleeves, white cuffs, black gloves
    limb(g, R, RED, [s * 0.22, 1.27, -0.17], [s * 0.36, 1.1, -0.04], 0.085);
    limb(g, R, RED, [s * 0.36, 1.1, -0.04], [s * 0.38, 1.03, 0.08], 0.072);
    g.add(new THREE.TorusGeometry(0.064, 0.03, 10, 22), R, WHITE, s * 0.382, 1.025, 0.085, { rx: -0.45, glow: FUR });
    ball(g, R, BLACK, s * 0.385, 1.01, 0.125, 0.055, [1, 0.95, 1.1], PAINT);
  }
  // the coat: round over the belt, white at the hem and down the front, a wide black belt and its gold buckle
  ball(g, R, RED, 0, 1.02, -0.2, 0.29, [0.98, 1.0, 0.92]);
  ball(g, R, RED, 0, 1.2, -0.21, 0.25, [1.05, 0.85, 0.82]);
  g.add(new THREE.TorusGeometry(0.262, 0.05, 12, 40), R, WHITE, 0, 0.84, -0.21, { rx: Math.PI / 2, scale: [1, 0.94, 1], glow: FUR });
  g.add(new THREE.CylinderGeometry(0.293, 0.293, 0.075, 40, 1, true), R, BLACK, 0, 1.0, -0.2, { scale: [0.985, 1, 0.925], glow: PAINT });
  g.box(R, GOLD, 0, 1.0, 0.074, 0.11, 0.09, 0.02, { glow: CHROME });
  g.box(R, BLACK, 0, 1.0, 0.085, 0.06, 0.045, 0.008, { glow: PAINT });
  limb(g, R, WHITE, [0, 1.07, 0.055], [0, 1.24, 0.0], 0.035, FUR);
  g.add(new THREE.TorusGeometry(0.15, 0.055, 12, 32), R, WHITE, 0, 1.37, -0.2, { rx: Math.PI / 2 - 0.15, glow: FUR });

  // the head: ruddy, thick white brows, a beard blown back over the collar, round gold glasses
  const y = 1.56;
  const z = -0.15;
  ball(g, R, SKIN, 0, y, z, 0.148, [1, 1.05, 0.98]);
  ball(g, R, '#d8705f', 0, y - 0.012, z + 0.158, 0.037, [1.1, 1, 1], PAINT);
  for (const s of [-1, 1]) {
    ball(g, R, '#dd8a72', s * 0.075, y - 0.02, z + 0.118, 0.034, [1.1, 0.8, 0.6]);
    ball(g, R, BLACK, s * 0.052, y + 0.035, z + 0.137, 0.017, [1, 1.15, 0.6], PAINT);
    g.add(new THREE.TorusGeometry(0.04, 0.005, 8, 26), R, GOLD, s * 0.052, y + 0.033, z + 0.153, { glow: CHROME });
    limb(g, R, WHITE, [s * 0.028, y + 0.088, z + 0.142], [s * 0.088, y + 0.082, z + 0.122], 0.017, FUR);
    ball(g, R, WHITE, s * 0.052, y - 0.058, z + 0.146, 0.046, [1.25, 0.6, 0.6], FUR, { rz: s * -0.35 });
    ball(g, R, WHITE, s * 0.122, y - 0.05, z + 0.035, 0.07, [0.7, 1.25, 1], FUR);
    ball(g, R, SKIN, s * 0.146, y + 0.0, z - 0.01, 0.03, [0.6, 1.1, 1]);
  }
  ball(g, R, WHITE, 0, y - 0.115, z + 0.075, 0.135, [1.1, 0.95, 0.75], FUR);
  ball(g, R, WHITE, 0, y - 0.2, z + 0.085, 0.105, [1.0, 1.1, 0.7], FUR, { rx: 0.3 });
  ball(g, R, WHITE, 0, y - 0.285, z + 0.065, 0.065, [0.9, 1.2, 0.7], FUR, { rx: 0.5 });
  ball(g, R, WHITE, 0, y - 0.02, z - 0.075, 0.14, [1.0, 1.05, 0.85], FUR); // hair at the nape

  // the hat: a fur band, a crown that leans back, then the tip and its bobble, which the wind has (their own part)
  g.add(new THREE.TorusGeometry(0.135, 0.046, 12, 40), R, WHITE, 0, y + 0.1, z - 0.005, { rx: Math.PI / 2 + 0.1, glow: FUR });
  g.add(new THREE.CylinderGeometry(0.1, 0.142, 0.17, 28), R, RED, 0, y + 0.185, z - 0.012, { rx: -0.14 });
  const T = PART.tip;
  ball(g, T, RED, 0, y + 0.265, z - 0.025, 0.101, [1, 0.72, 1]);
  const spine: V[] = [[0, y + 0.285, z - 0.05], [0, y + 0.3, z - 0.13], [0, y + 0.275, z - 0.24], [0, y + 0.215, z - 0.34]];
  const radius = [0.092, 0.068, 0.046, 0.03];
  for (let i = 0; i < 3; i++) {
    rod(g, T, RED, spine[i], spine[i + 1], radius[i], MATTE, radius[i + 1]);
    ball(g, T, RED, ...spine[i + 1], radius[i + 1]);
  }
  ball(g, T, WHITE, 0, y + 0.19, z - 0.385, 0.064, [1, 1, 1], FUR);

  // the scarf's two ends, streaming
  const F = PART.scarf;
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) g.box(F, i % 2 ? '#1f7a4d' : WHITE, s * 0.05, 1.37 - i * 0.005, -0.36 - i * 0.075, 0.085, 0.022, 0.08, { glow: FUR });
}

export interface SantaUniforms {
  uRoll: { value: number };
  uSteer: { value: number };
  uAt: { value: number };
  uSpeed: { value: number };
}

function bodyMesh(): { mesh: THREE.Mesh; uniforms: SantaUniforms } {
  const g = new RigBuilder();
  bike(g);
  santa(g);
  const geometry = g.build();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'reel-santa';
  const uniforms: SantaUniforms = { uRoll: { value: 0 }, uSteer: { value: 0 }, uAt: { value: 0 }, uSpeed: { value: 1 } };
  const axis = new THREE.Vector3(...HEAD.top).sub(new THREE.Vector3(...HEAD.bottom)).normalize();
  const v3 = (v: V) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part;
        attribute float glow;
        uniform float uRoll;
        uniform float uSteer;
        uniform float uAt;
        uniform float uSpeed;
        varying float vGlow;
        varying vec3 vWorldN;
        varying vec3 vWorldP;
        mat3 rx(float a) { float c = cos(a); float s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        mat3 ry(float a) { float c = cos(a); float s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
        vec3 about(vec3 v, vec3 k, float a) { float c = cos(a); float s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        int sp = int(part + 0.5);
        vec3 P = position;
        vGlow = glow;
        // the road: the whole machine works on its springs, he a little more than it, the sack the most and late
        float road = (sin(uAt * 17.0) * 0.5 + sin(uAt * 27.0 + 1.0) * 0.3 + sin(uAt * 7.3) * 0.6) * 0.006 * uSpeed;
        if (sp == ${PART.front} || sp == ${PART.rear}) {
          vec3 axle = vec3(0.0, ${WHEEL.r.toFixed(3)}, sp == ${PART.front} ? ${WHEEL.front.toFixed(3)} : ${WHEEL.rear.toFixed(3)});
          mat3 spin = rx(uRoll);
          P = axle + spin * (P - axle);
          objectNormal = spin * objectNormal;
        }
        if (sp == ${PART.front} || sp == ${PART.steer}) {
          P = ${v3(HEAD.bottom)} + about(P - ${v3(HEAD.bottom)}, ${v3([axis.x, axis.y, axis.z])}, uSteer);
          objectNormal = about(objectNormal, ${v3([axis.x, axis.y, axis.z])}, uSteer);
        }
        if (sp == ${PART.body} || sp == ${PART.steer}) P.y += road;
        if (sp == ${PART.rider} || sp == ${PART.tip} || sp == ${PART.scarf}) {
          float k = smoothstep(0.8, 1.7, P.y);
          P.y += road * 1.6 + 0.008 * sin(uAt * 5.6) * k;
          P.x += 0.012 * sin(uAt * 3.1) * k;
        }
        if (sp == ${PART.tip}) {
          float along = clamp((${HAT_TIP[2].toFixed(3)} - P.z) / 0.42, 0.0, 1.0);
          vec3 o = ${v3(HAT_TIP)};
          mat3 r = rx(-along * (0.16 + 0.2 * sin(uAt * 9.0 - along * 2.4))) * ry(along * 0.34 * sin(uAt * 7.1 - along * 2.0));
          P = o + r * (P - o);
          objectNormal = r * objectNormal;
        }
        if (sp == ${PART.scarf}) {
          float along = clamp((${SCARF[2].toFixed(3)} - P.z) / 0.62, 0.0, 1.0);
          float side = sign(P.x);
          P.y += along * (0.05 + 0.1 * sin(uAt * 11.0 - along * 6.0 + side)) + along * 0.05;
          P.x += side * along * 0.16 + along * 0.08 * sin(uAt * 8.3 - along * 5.0 + side * 1.7);
        }
        if (sp == ${PART.sack}) {
          vec3 o = ${v3(SACK)};
          float squash = 1.0 + 0.03 * sin(uAt * 11.0 - 0.8) * uSpeed;
          P = o + rx(0.03 * sin(uAt * 6.4)) * ((P - o) * vec3(1.0 / sqrt(squash), squash, 1.0 / sqrt(squash)));
          P.y += road * 2.0;
        }
        vWorldN = normalize(mat3(modelMatrix) * objectNormal);
        vWorldP = (modelMatrix * vec4(P, 1.0)).xyz;`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = P;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSkyLight;
        uniform float uTime;
        uniform float uNight;
        varying float vGlow;
        varying vec3 vWorldN;
        varying vec3 vWorldP;
        /** what the paint and chrome see: dark ground, the lit windows' warm band, the evening over them */
        vec3 around(vec3 r) {
          vec3 sky = mix(vec3(0.10, 0.20, 0.34), vec3(0.02, 0.05, 0.13), smoothstep(0.1, 0.9, r.y));
          vec3 c = mix(vec3(0.035, 0.03, 0.035), sky, smoothstep(-0.12, 0.1, r.y));
          float windows = smoothstep(-0.02, 0.08, r.y) * (1.0 - smoothstep(0.3, 0.5, r.y));
          float a = atan(r.x, r.z);
          return c + vec3(1.0, 0.62, 0.26) * windows * (0.35 + 0.65 * smoothstep(0.2, 0.7, sin(a * 9.0)) * step(0.0, sin(r.y * 40.0)));
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 N = normalize(vWorldN);
          vec3 V = normalize(cameraPosition - vWorldP);
          float f = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0); // clamped: one pixel of NaN and the glow paints a black box
          vec3 base = diffuseColor.rgb;
          // a film's three lights, painted on: the campus's lamps warm from above and one side, the evening cool on the other, a rim behind
          float key = max(dot(N, normalize(vec3(0.45, 0.62, -0.35))), 0.0) + 0.55 * max(dot(N, normalize(vec3(-0.5, 0.25, 0.8))), 0.0);
          float cool = max(dot(N, normalize(vec3(-0.75, 0.3, -0.2))), 0.0);
          totalEmissiveRadiance += base * (vec3(1.0, 0.74, 0.46) * key * 0.42 + vec3(0.34, 0.56, 0.95) * cool * 0.26 + uSkyLight * 0.12) * uNight;
          totalEmissiveRadiance += mix(vec3(0.45, 0.62, 1.0), vec3(1.0, 0.72, 0.4), smoothstep(-0.3, 0.6, N.x)) * f * (vGlow > 0.05 && vGlow < 0.2 ? 0.42 : 0.24) * uNight;
          if (vGlow > 0.3 && vGlow < 0.95) {
            vec3 e = around(reflect(-V, N));
            if (vGlow > 0.55) totalEmissiveRadiance += e * base * 1.2; // chrome takes its colour from what it sees
            else totalEmissiveRadiance += e * (0.06 + 0.7 * f); // lacquer
          }
          if (vGlow > 0.95 && vGlow < 1.5) totalEmissiveRadiance += base * 2.6 * (0.75 + 0.25 * sin(uTime * 5.0 + vWorldP.y * 40.0));
          else if (vGlow > 1.5 && vGlow < 2.5) totalEmissiveRadiance += base * 1.5;
          else if (vGlow > 2.5) totalEmissiveRadiance += base * 5.0;
        }`
      );
  };
  material.customProgramCacheKey = () => 'reel-santa';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'reel-santa';
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;

/** The beam in the evening's haze: an open cone, brightest at the lamp, soft where the eye looks across its edge */
function beamMesh(): THREE.Mesh {
  const L = 8.5;
  const cone = new THREE.CylinderGeometry(1.75, 0.09, L, 40, 24, true).translate(0, L / 2, 0).rotateX(Math.PI / 2 + 0.075);
  const material = new THREE.ShaderMaterial({
    ...additive,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying float vAlong; varying vec3 vN; varying vec3 vP;
      void main() {
        vAlong = uv.y;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vP = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlong; varying vec3 vN; varying vec3 vP;
      void main() {
        float face = abs(dot(normalize(vN), normalize(-vP)));
        float a = pow(min(face, 1.0), 1.8) * pow(clamp(1.0 - vAlong, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.02, vAlong) * smoothstep(0.2, 1.4, -vP.z);
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.58) * a * 0.34, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(cone, material);
  mesh.name = 'reel-beam';
  mesh.renderOrder = 8;
  return mesh;
}

/** The pool of light on the ground ahead, and his shadow under him: one quad each, laid just over the paving */
function groundMesh(kind: 'pool' | 'shadow'): THREE.Mesh {
  const pool = kind === 'pool';
  const plane = new THREE.PlaneGeometry(pool ? 5.2 : 1.5, pool ? 9.5 : 2.7).rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    ...(pool ? additive : { transparent: true, depthWrite: false }),
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: pool
      ? /* glsl */ `varying vec2 vUv;
        void main() {
          float along = 0.5 - vUv.y * 0.5;               // 0 at the wheel, 1 far ahead
          float w = mix(0.2, 0.92, along);
          float a = (1.0 - smoothstep(0.0, 1.0, abs(vUv.x) / w)) * smoothstep(0.0, 0.16, along) * pow(clamp(1.0 - along, 0.0, 1.0), 1.1);
          gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * 0.62, 1.0);
        }`
      : 'varying vec2 vUv; void main() { float d = length(vUv); gl_FragColor = vec4(0.0, 0.0, 0.02, 0.6 * (1.0 - smoothstep(0.15, 1.0, d))); }',
  });
  const mesh = new THREE.Mesh(plane, material);
  mesh.name = `reel-${kind}`;
  mesh.renderOrder = pool ? 6 : 5;
  return mesh;
}

/** The lamp seen from the front: a soft flare with a faint long streak, as through an old lens */
function flareMesh(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    ...additive,
    depthTest: false,
    uniforms: { uOn: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += position.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOn; varying vec2 vUv;
      void main() {
        float d = length(vUv);
        float core = exp(-d * d * 34.0) * 1.3 + exp(-d * 5.2) * 0.34;
        float streak = exp(-abs(vUv.y) * 60.0) * exp(-abs(vUv.x) * 2.6) * 0.3;
        gl_FragColor = vec4(mix(vec3(1.0, 0.74, 0.4), vec3(1.0, 0.96, 0.88), core) * (core + streak) * (1.0 - smoothstep(0.8, 1.0, d)) * uOn, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), material);
  mesh.name = 'reel-flare';
  mesh.renderOrder = 9;
  mesh.frustumCulled = false;
  return mesh;
}

/** Gold off the back wheel: `quick` sparks that fly and fall, and the slow dust that hangs along his way so the drone can still see it */
const QUICK = 230;
const DUST = 330;
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
function sparkMesh(): { mesh: THREE.InstancedMesh; place(u: number, camera: THREE.Camera): void } {
  const N = QUICK + DUST;
  const quad = new THREE.PlaneGeometry(1, 1);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  tint.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('aTint', tint);
  const material = new THREE.ShaderMaterial({
    ...additive,
    vertexShader: 'attribute vec4 aTint; varying vec4 vTint; varying vec2 vUv; void main() { vTint = aTint; vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec4 vTint; varying vec2 vUv; void main() { float d = length(vUv); float a = exp(-d * d * 7.0) + exp(-d * d * 40.0) * 1.6; gl_FragColor = vec4(vTint.rgb * a * vTint.a * (1.0 - smoothstep(0.75, 1.0, d)), 1.0); }',
  });
  const mesh = new THREE.InstancedMesh(quad, material, N);
  mesh.name = 'reel-sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  /** Every spark from the ride's clock alone: when it left the wheel, where he was then, how it has flown since */
  const place = (u: number, camera: THREE.Camera): void => {
    for (let i = 0; i < N; i++) {
      const quick = i < QUICK;
      const life = quick ? 0.35 + hash(i) * 0.75 : 1.6 + hash(i) * 2.6;
      const n = Math.floor((u + hash(i + 0.5) * life) / life);
      const born = n * life - hash(i + 0.5) * life;
      const age = u - born;
      const k = age / life;
      const h = (j: number) => hash(i * 7.13 + n * 1.37 + j);
      if (born < 0 || k < 0 || k > 1) {
        mesh.setMatrixAt(i, m.makeScale(0, 0, 0));
        continue;
      }
      const p = rideAt(born);
      const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const side = (h(1) - 0.5) * 2;
      const back = quick ? 1.2 + h(2) * 2.6 : 0.25 + h(2) * 0.5;
      const up = quick ? 1.0 + h(3) * 2.3 : 0.25 + h(3) * 0.4;
      vel.set(-fx * back + fz * side * (quick ? 1.1 : 0.22), up - (quick ? 5.4 : 0.12) * age, -fz * back - fx * side * (quick ? 1.1 : 0.22));
      const rise = quick ? up * age - 2.7 * age * age : up * age * (1 - 0.3 * k);
      pos.set(
        p.x - fx * 0.62 + fz * side * 0.1 + (-fx * back + fz * side * (quick ? 1.1 : 0.22)) * age,
        Math.max(0.05, 0.12 + (quick ? 0 : h(4) * 0.7) + rise),
        p.z - fz * 0.62 - fx * side * 0.1 + (-fz * back - fx * side * (quick ? 1.1 : 0.22)) * age
      );
      // drawn out along its flight for the quick ones, a round mote for the dust, never smaller than a dot
      z.setFromMatrixPosition(camera.matrixWorld).sub(pos);
      const dist = z.length();
      z.divideScalar(dist);
      const size = Math.min(dist * 0.009, Math.max(quick ? 0.026 + h(5) * 0.022 : 0.03 + h(5) * 0.035, dist * 0.0026));
      y.copy(vel).addScaledVector(z, -vel.dot(z));
      const pace = y.length();
      if (pace > 1e-3) y.divideScalar(pace);
      else y.set(0, 1, 0);
      x.crossVectors(y, z);
      m.makeBasis(x.multiplyScalar(size), y.multiplyScalar(size * (quick ? 1 + Math.min(4, pace * 0.9) : 1)), z).setPosition(pos);
      mesh.setMatrixAt(i, m);
      const fade = (quick ? 1 - k * k : Math.sin(Math.PI * Math.min(1, k * 1.02)) * (0.55 + 0.45 * Math.sin(age * 9 + i))) * (quick ? 2.6 : 1.5);
      tint.setXYZW(i, 1, quick ? 0.72 - 0.3 * k : 0.76, quick ? 0.3 - 0.2 * k : 0.36, Math.max(0, fade));
    }
    mesh.instanceMatrix.needsUpdate = true;
    tint.needsUpdate = true;
  };
  return { mesh, place };
}

export interface SantaBike {
  group: THREE.Group;
  /** the solid part alone: the mask pass draws it (LAYER) */
  body: THREE.Mesh;
  lamp: THREE.Vector3;
  place(u: number, camera: THREE.Camera, ground: number): RidePose;
  dispose(): void;
}
/** The mask pass's own layer */
export const MASK_LAYER = 9;

export function createSantaBike(): SantaBike {
  const { mesh: body, uniforms } = bodyMesh();
  body.layers.enable(MASK_LAYER);
  const machine = new THREE.Group();
  const beam = beamMesh();
  beam.position.set(...LAMP_AT);
  machine.add(body, beam);
  machine.rotation.order = 'YXZ';
  const pool = groundMesh('pool');
  const shadow = groundMesh('shadow');
  const flare = flareMesh();
  const sparks = sparkMesh();
  const group = new THREE.Group();
  group.name = 'reel-santa-bike';
  group.add(shadow, pool, machine, sparks.mesh, flare);
  const lamp = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const eye = new THREE.Vector3();
  return {
    group,
    body,
    lamp,
    place(u, camera, ground) {
      const p = rideAt(u);
      machine.position.set(p.x, ground, p.z);
      machine.rotation.set(0, p.yaw, -p.lean);
      machine.updateMatrixWorld(true);
      uniforms.uRoll.value = p.s / WHEEL.r;
      uniforms.uSteer.value = p.lean * 0.35;
      uniforms.uAt.value = u;
      uniforms.uSpeed.value = RIDE_SPEED / 8;
      const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      pool.position.set(p.x + fx * 5.3, ground + 0.03, p.z + fz * 5.3);
      pool.rotation.y = p.yaw + Math.PI;
      shadow.position.set(p.x, ground + 0.02, p.z);
      shadow.rotation.y = p.yaw;
      lamp.set(...LAMP_AT).applyMatrix4(machine.matrixWorld);
      flare.position.copy(lamp);
      // the flare is there only for a lens the lamp looks at
      eye.setFromMatrixPosition(camera.matrixWorld).sub(lamp).normalize();
      ahead.set(fx, 0, fz);
      const facing = Math.max(0, eye.dot(ahead));
      (flare.material as THREE.ShaderMaterial).uniforms.uOn.value = Math.pow(facing, 3) * 0.95;
      sparks.place(u, camera);
      return p;
    },
    dispose() {
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose();
      });
    },
  };
}
