import * as THREE from 'three';
import { RigBuilder } from '../../core/world/pattaniRig';
import { sharedUniforms } from '../../core/world/materials';
import { GIFT, SANTA_SEAT, SEAT_TOP, type SleighPose } from './sleighRide';

/**
 * Santa's sleigh in ONE mesh and one draw call (counted in every view): the sleigh with its runners, benches and gift sack, Santa at the
 * reins, two reindeer (the left one's nose glows), bulbs along the rim, a star-dust trail and up to GIFT.slots gifts falling to the ground.
 * Built once in the sleigh's own frame (x its left, y up, z ahead, the runners' bottom at 0; sleighRide.ts) and placed each frame from the
 * flight. Every vertex belongs to a part; the shader gallops the legs, nods the heads, twinkles the bulbs, streams the trail and drops the
 * gifts (those in world space). Lambert like the cycles: the campus's one sun and one sky light it, no light of its own, no shadow cast.
 */
export const SLEIGH_PART = { body: 0, santa: 1, leg: 2, head: 10, bulb: 12, trail: 13, gift: 14, nose: 17 } as const;
/** The two reindeer: their middle across, their body's middle along, hips' height, legs' spread across and along */
export const DEER = { x: 0.6, z: 3.55, hip: 0.6, spread: 0.12, reach: 0.36 } as const;

const RED = '#c4202f';
const DEEP = '#7a1420';
const GOLD = '#e3b23c';
const VELVET = '#8c1b2b';
const WHITE = '#f3efe6';
const SKIN = '#e2b08c';
const BLACK = '#1c1a1a';
const FUR = '#8a5a36';
const FUR_LIGHT = '#caa074';
const ANTLER = '#d9c69a';
const WOOD = '#5a3a22';

type V = readonly [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** A box from a to b, `w` x `d` across (a rod with corners: cheap and reads well at a distance) */
function beam(g: RigBuilder, part: number, colour: string, a: V, b: V, w: number, d = w, glow = 0): void {
  _a.set(...a);
  _b.set(...b);
  const len = _a.distanceTo(_b);
  if (!(len > 1e-5)) return;
  _q.setFromUnitVectors(UP, _b.clone().sub(_a).divideScalar(len));
  _e.setFromQuaternion(_q);
  const mid = _a.add(_b).multiplyScalar(0.5);
  g.add(new THREE.BoxGeometry(w, len, d), part, colour, mid.x, mid.y, mid.z, { rx: _e.x, ry: _e.y, rz: _e.z, glow });
}
const ball = (g: RigBuilder, part: number, colour: string, x: number, y: number, z: number, r: number, scale: V, detail: number, glow = 0) =>
  g.add(new THREE.IcosahedronGeometry(r, detail), part, colour, x, y, z, { scale, glow });

function sleighBody(g: RigBuilder, high: boolean): void {
  const P = SLEIGH_PART.body;
  // runners: a gold rail each side with a curl at the front, on three struts
  for (const s of [-1, 1]) {
    const x = s * 0.86;
    beam(g, P, GOLD, [x, 0.04, -1.95], [x, 0.04, 1.55], 0.08, 0.08);
    const curl = high ? 7 : 4;
    let prev: V = [x, 0.04, 1.55];
    for (let i = 1; i <= curl; i++) {
      const a = (i / curl) * Math.PI * 1.15;
      const p: V = [x, 0.42 - Math.cos(a) * 0.38, 1.55 + Math.sin(a) * 0.38];
      beam(g, P, GOLD, prev, p, 0.07, 0.07);
      prev = p;
    }
    for (const z of [-1.5, -0.2, 1.1]) beam(g, P, GOLD, [x, 0.06, z], [s * 0.8, 0.34, z], 0.05, 0.05);
  }
  // the shell: floor, sides that sweep up at the back, a rounded dash at the front
  g.box(P, DEEP, 0, 0.36, -0.25, 1.86, 0.12, 3.3);
  for (const s of [-1, 1]) {
    g.box(P, RED, s * 0.93, 0.66, -0.35, 0.08, 0.6, 3.1);
    g.box(P, RED, s * 0.93, 0.95, -1.55, 0.08, 0.4, 0.75); // the high back corners
    g.box(P, GOLD, s * 0.94, 0.97, -0.15, 0.1, 0.05, 2.7); // trim
  }
  g.box(P, RED, 0, 0.82, -1.93, 1.94, 0.98, 0.1); // the back
  g.box(P, GOLD, 0, 1.33, -1.93, 2.0, 0.06, 0.12);
  g.box(P, RED, 0, 0.72, 1.28, 1.86, 0.78, 0.1, { rx: -0.32 }); // the dash, raked back
  g.box(P, GOLD, 0, 1.09, 1.18, 1.9, 0.06, 0.12, { rx: -0.32 });
  // a gold scroll on each front corner
  for (const s of [-1, 1]) g.add(new THREE.TorusGeometry(0.16, 0.035, 4, high ? 10 : 6, Math.PI * 1.5), P, GOLD, s * 0.95, 1.12, 1.15, { ry: Math.PI / 2 });
  // three velvet benches, each with a back (Santa's at the front)
  for (const z of [SANTA_SEAT.z, -0.15, -1.05]) {
    g.box(P, VELVET, 0, SEAT_TOP - 0.06, z, 1.74, 0.12, 0.5);
    g.box(P, VELVET, 0, SEAT_TOP + 0.17, z - 0.29, 1.74, 0.38, 0.08);
  }
  // the gift sack behind the back bench, gifts peeking out
  ball(g, P, WOOD, 0, 1.1, -1.62, 0.5, [0.95, 0.75, 0.55], high ? 1 : 0);
  g.box(P, '#2f6fb3', -0.22, 1.42, -1.6, 0.26, 0.22, 0.22, { ry: 0.4 });
  g.box(P, '#2f9b6a', 0.2, 1.44, -1.68, 0.22, 0.26, 0.22, { ry: -0.3 });
  g.box(P, GOLD, 0.02, 1.5, -1.5, 0.18, 0.18, 0.18, { ry: 0.8 });
  // the shafts to the team
  for (const s of [-1, 1]) beam(g, P, WOOD, [s * 0.6, 0.55, 1.35], [s * 0.6, 0.78, DEER.z - 0.55], 0.06, 0.06);
  beam(g, P, WOOD, [-0.6, 0.78, DEER.z - 0.55], [0.6, 0.78, DEER.z - 0.55], 0.05, 0.05);
}

function santa(g: RigBuilder, high: boolean): void {
  const P = SLEIGH_PART.santa;
  const { x, z } = SANTA_SEAT;
  const y = SEAT_TOP;
  const d = high ? 1 : 0;
  // seated: thighs forward, shins down, black boots on the floor
  for (const s of [-1, 1]) {
    beam(g, P, RED, [x + s * 0.13, y + 0.1, z], [x + s * 0.14, y + 0.12, z + 0.42], 0.18, 0.2);
    beam(g, P, RED, [x + s * 0.14, y + 0.1, z + 0.42], [x + s * 0.14, 0.5, z + 0.46], 0.15, 0.16);
    g.box(P, BLACK, x + s * 0.14, 0.47, z + 0.52, 0.16, 0.1, 0.26);
  }
  // body: the coat, a round belly, the belt and buckle, white fur down the front and round the hem
  g.box(P, RED, x, y + 0.36, z - 0.02, 0.56, 0.56, 0.4);
  ball(g, P, RED, x, y + 0.3, z + 0.1, 0.3, [1, 0.85, 0.8], d);
  g.box(P, BLACK, x, y + 0.28, z + 0.08, 0.6, 0.07, 0.44);
  g.box(P, GOLD, x, y + 0.28, z + 0.31, 0.1, 0.08, 0.02);
  g.box(P, WHITE, x, y + 0.1, z + 0.05, 0.6, 0.07, 0.46);
  g.box(P, WHITE, x, y + 0.48, z + 0.23, 0.07, 0.34, 0.03);
  // arms out to the reins, white cuffs, black mittens
  for (const s of [-1, 1]) {
    beam(g, P, RED, [x + s * 0.3, y + 0.58, z], [x + s * 0.24, y + 0.42, z + 0.36], 0.13, 0.13);
    g.box(P, WHITE, x + s * 0.24, y + 0.42, z + 0.36, 0.15, 0.08, 0.1);
    ball(g, P, BLACK, x + s * 0.23, y + 0.4, z + 0.44, 0.065, [1, 1, 1], 0);
    // the reins: to the reindeer's heads
    beam(g, P, WOOD, [x + s * 0.23, y + 0.4, z + 0.46], [s * DEER.x, 1.15, DEER.z + 0.55], 0.018, 0.018);
  }
  // head: face, nose, a big white beard and moustache, the hat with its fur band and bobble
  const hy = y + 0.8;
  ball(g, P, SKIN, x, hy, z + 0.02, 0.15, [1, 1.05, 1], d);
  ball(g, P, '#d9786a', x, hy + 0.01, z + 0.16, 0.035, [1, 1, 1], 0);
  ball(g, P, WHITE, x, hy - 0.12, z + 0.08, 0.17, [1.05, 1.15, 0.8], d);
  for (const s of [-1, 1]) g.box(P, WHITE, x + s * 0.06, hy - 0.04, z + 0.15, 0.11, 0.04, 0.04, { rz: s * -0.25 });
  for (const s of [-1, 1]) g.box(P, BLACK, x + s * 0.05, hy + 0.05, z + 0.14, 0.025, 0.025, 0.01);
  g.add(new THREE.CylinderGeometry(0.165, 0.165, 0.07, high ? 12 : 8), P, WHITE, x, hy + 0.12, z);
  g.add(new THREE.ConeGeometry(0.15, 0.34, high ? 10 : 7), P, RED, x, hy + 0.3, z - 0.07, { rx: -0.55 });
  ball(g, P, WHITE, x, hy + 0.4, z - 0.24, 0.055, [1, 1, 1], d);
}

/** A reindeer standing in its own spot: legs (a part each, so they gallop), the head (a part, so it nods), the rest with the body */
function reindeer(g: RigBuilder, i: number, high: boolean): void {
  const x = (i === 0 ? 1 : -1) * DEER.x;
  const z = DEER.z;
  const d = high ? 1 : 0;
  const B = SLEIGH_PART.body;
  ball(g, B, FUR, x, DEER.hip + 0.2, z, 1, [0.25, 0.25, 0.55], d);
  ball(g, B, FUR_LIGHT, x, DEER.hip + 0.12, z + 0.05, 1, [0.2, 0.15, 0.42], 0);
  ball(g, B, WHITE, x, DEER.hip + 0.28, z - 0.53, 0.07, [1, 1, 1], 0); // the tail
  // a collar with a gold bell
  beam(g, B, RED, [x, DEER.hip + 0.32, z + 0.38], [x, DEER.hip + 0.1, z + 0.42], 0.2, 0.06);
  ball(g, B, GOLD, x, DEER.hip + 0.06, z + 0.48, 0.05, [1, 1, 1], 0, 0.5);
  // legs: from the hip down to a dark hoof
  for (let leg = 0; leg < 4; leg++) {
    const part = SLEIGH_PART.leg + i * 4 + leg;
    const lx = x + (leg % 2 ? -1 : 1) * DEER.spread;
    const lz = z + (leg < 2 ? 1 : -1) * DEER.reach;
    beam(g, part, FUR, [lx, DEER.hip, lz], [lx, 0.08, lz], 0.075, 0.085);
    g.box(part, BLACK, lx, 0.04, lz + 0.01, 0.08, 0.08, 0.1);
  }
  // neck and head (the head's part nods about the neck's foot), ears, antlers, and Rudolph's nose on the left one
  const H = SLEIGH_PART.head + i;
  beam(g, H, FUR, [x, DEER.hip + 0.3, z + 0.4], [x, DEER.hip + 0.68, z + 0.62], 0.15, 0.17);
  g.box(H, FUR, x, DEER.hip + 0.76, z + 0.72, 0.18, 0.18, 0.3);
  g.box(H, FUR_LIGHT, x, DEER.hip + 0.71, z + 0.9, 0.13, 0.12, 0.16);
  for (const s of [-1, 1]) {
    g.box(H, BLACK, x + s * 0.09, DEER.hip + 0.8, z + 0.78, 0.02, 0.035, 0.035);
    g.box(H, FUR, x + s * 0.12, DEER.hip + 0.88, z + 0.64, 0.1, 0.04, 0.06, { rz: s * 0.5 });
    const base: V = [x + s * 0.05, DEER.hip + 0.85, z + 0.66];
    const tip: V = [x + s * 0.2, DEER.hip + 1.2, z + 0.58];
    beam(g, H, ANTLER, base, tip, 0.03, 0.03);
    beam(g, H, ANTLER, [x + s * 0.11, DEER.hip + 0.99, z + 0.63], [x + s * 0.2, DEER.hip + 1.08, z + 0.76], 0.025, 0.025);
    beam(g, H, ANTLER, [x + s * 0.16, DEER.hip + 1.1, z + 0.6], [x + s * 0.28, DEER.hip + 1.16, z + 0.66], 0.022, 0.022);
  }
  if (i === 0) ball(g, SLEIGH_PART.nose, '#ff2a2a', x, DEER.hip + 0.72, z + 0.99, 0.05, [1, 1, 1], d, 3);
  else ball(g, H, BLACK, x, DEER.hip + 0.72, z + 0.98, 0.035, [1, 1, 1], 0);
}

/** Bulbs along the rim and the back, red, gold and green in turn (glow 1: they twinkle, brighter after dark) */
function bulbs(g: RigBuilder): void {
  const colours = ['#ff4a4a', '#ffd25a', '#4fe08a'];
  let n = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) ball(g, SLEIGH_PART.bulb, colours[n++ % 3], s * 0.97, 1.01, -1.45 + i * 0.36, 0.038, [1, 1, 1], 0, 1);
  for (let i = 0; i < 6; i++) ball(g, SLEIGH_PART.bulb, colours[n++ % 3], -0.85 + i * 0.34, 1.38, -1.95, 0.038, [1, 1, 1], 0, 1);
}

/** The star-dust trail: sparkles behind the sleigh; the shader streams each one back and lets it fade (glow 2 + its own phase) */
function trail(g: RigBuilder, count: number): void {
  for (let i = 0; i < count; i++) {
    const phase = (i * 0.618034) % 1;
    const x = Math.sin(i * 2.4) * 0.55;
    const y = 0.35 + ((i * 0.37) % 1) * 0.55;
    g.add(new THREE.OctahedronGeometry(0.07, 0), SLEIGH_PART.trail, i % 3 ? '#ffe9a8' : '#bfe4ff', x, y, -2.1, { glow: 2 + phase * 0.8 });
  }
}

/** A gift box round its own middle, with a ribbon cross (each slot its own part: they fall apart from each other) */
function gift(g: RigBuilder, slot: number): void {
  const part = SLEIGH_PART.gift + slot;
  const colour = ['#c22349', '#2f6fb3', '#2f9b6a'][slot % 3];
  g.box(part, colour, 0, 0, 0, 0.3, 0.26, 0.3);
  g.box(part, GOLD, 0, 0, 0, 0.32, 0.27, 0.06);
  g.box(part, GOLD, 0, 0, 0, 0.06, 0.27, 0.32);
  g.box(part, GOLD, 0, 0.15, 0, 0.14, 0.05, 0.05, { ry: 0.7 });
}

const cache: Partial<Record<'high' | 'low', THREE.BufferGeometry>> = {};
/** The whole sleigh in one geometry (cached per tier): `high` rounder and with a longer trail */
export function buildSleighGeometry(high: boolean): THREE.BufferGeometry {
  const key = high ? 'high' : 'low';
  const hit = cache[key];
  if (hit) return hit;
  const g = new RigBuilder();
  sleighBody(g, high);
  santa(g, high);
  reindeer(g, 0, high);
  reindeer(g, 1, high);
  bulbs(g);
  trail(g, high ? 34 : 18);
  for (let i = 0; i < GIFT.slots; i++) gift(g, i);
  const geo = g.build();
  cache[key] = geo;
  return geo;
}

export interface SleighMesh {
  mesh: THREE.Mesh;
  uniforms: {
    uAir: { value: number };
    uGallop: { value: number };
    uGift: { value: THREE.Vector4[] };
    uGiftV: { value: THREE.Vector4[] };
    uWorldToLocal: { value: THREE.Matrix4 };
  };
}

/** The sleigh's mesh (placed by `placeSleigh`). Never culled: it flies anywhere, so verify counts its call in every view */
export function createSleighMesh(high: boolean): SleighMesh {
  const geometry = buildSleighGeometry(high);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'sleigh';
  const uniforms: SleighMesh['uniforms'] = {
    uAir: { value: 0 },
    uGallop: { value: 0 },
    uGift: { value: Array.from({ length: GIFT.slots }, () => new THREE.Vector4(0, 0, 0, -1e6)) },
    uGiftV: { value: Array.from({ length: GIFT.slots }, () => new THREE.Vector4()) },
    uWorldToLocal: { value: new THREE.Matrix4() },
  };
  const N = GIFT.slots;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part;
        attribute float glow;
        uniform float uTime;
        uniform float uAir;
        uniform float uGallop;
        uniform vec4 uGift[${N}];
        uniform vec4 uGiftV[${N}];
        uniform mat4 uWorldToLocal;
        varying float vGlow;
        varying float vFade;
        mat3 sleighRotX(float a) { float c = cos(a); float s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        mat3 sleighRotY(float a) { float c = cos(a); float s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        int sp = int(part + 0.5);
        vec3 sleighPos = position;
        vGlow = glow;
        vFade = 1.0;
        if (sp >= ${SLEIGH_PART.leg} && sp < ${SLEIGH_PART.head}) {
          // a gallop in the air, legs together front and back; standing still on the ground
          int k = sp - ${SLEIGH_PART.leg};
          int deer = k / 4;
          int leg = k - deer * 4;
          float front = leg < 2 ? 1.0 : -1.0;
          float side = (leg == 0 || leg == 2) ? 1.0 : -1.0;
          vec3 hip = vec3((deer == 0 ? 1.0 : -1.0) * ${DEER.x.toFixed(3)} + side * ${DEER.spread.toFixed(3)}, ${DEER.hip.toFixed(3)}, ${DEER.z.toFixed(3)} + front * ${DEER.reach.toFixed(3)});
          float swing = uAir * (0.55 * sin(uGallop + (front > 0.0 ? 0.0 : 3.1416) + float(deer) * 0.6 + side * 0.25) + front * 0.35);
          mat3 r = sleighRotX(swing);
          sleighPos = hip + r * (sleighPos - hip);
          objectNormal = r * objectNormal;
        } else if (sp == ${SLEIGH_PART.head} || sp == ${SLEIGH_PART.head + 1}) {
          float deer = float(sp - ${SLEIGH_PART.head});
          vec3 neck = vec3((deer < 0.5 ? 1.0 : -1.0) * ${DEER.x.toFixed(3)}, ${(DEER.hip + 0.3).toFixed(3)}, ${(DEER.z + 0.4).toFixed(3)});
          float nod = uAir * 0.14 * sin(uGallop + deer * 0.6) + (1.0 - uAir) * 0.06 * sin(uTime * 0.9 + deer * 2.0);
          mat3 r = sleighRotX(nod);
          sleighPos = neck + r * (sleighPos - neck);
          objectNormal = r * objectNormal;
        } else if (sp == ${SLEIGH_PART.trail}) {
          // streams back from the tail and droops, gone as it ages; only in the air
          float age = fract(uTime * 0.55 + (glow - 2.0) * 8.75);
          sleighPos.z -= age * 7.5;
          sleighPos.y -= age * age * 1.2;
          sleighPos.x *= 1.0 + age * 1.6;
          vFade = uAir * (1.0 - age);
          if (vFade < 0.02) sleighPos = vec3(0.0, -50.0, 0.0);
        } else if (sp >= ${SLEIGH_PART.gift} && sp < ${SLEIGH_PART.gift + N}) {
          // a gift in the world: from where it was dropped, carried on and down, turning, until it lands
          int slot = sp - ${SLEIGH_PART.gift};
          vec4 g = uGift[0];
          vec4 v = uGiftV[0];
          ${Array.from({ length: N - 1 }, (_, i) => `if (slot == ${i + 1}) { g = uGift[${i + 1}]; v = uGiftV[${i + 1}]; }`).join('\n          ')}
          float k = uTime - g.w;
          vec3 at = g.xyz + vec3(v.x, 0.0, v.y) * k * (1.0 - 0.12 * k) - vec3(0.0, 0.5 * ${GIFT.gravity.toFixed(2)} * k * k, 0.0);
          mat3 spin = sleighRotY(k * 3.0) * sleighRotX(k * 1.3);
          if (k < 0.0 || k > ${GIFT.seconds.toFixed(2)} || at.y < v.z + 0.15) sleighPos = vec3(0.0, -50.0, 0.0);
          else {
            sleighPos = (uWorldToLocal * vec4(at + spin * position, 1.0)).xyz;
            objectNormal = mat3(uWorldToLocal) * (spin * objectNormal);
          }
        }`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = sleighPos;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSkyLight;
        uniform float uNight;
        uniform float uTime;
        varying float vGlow;
        varying float vFade;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // the trail fades by dissolving, so the mesh stays opaque (one pass, no sorting)
          if (vGlow > 1.5 && vGlow < 2.95) {
            float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
            if (n > vFade) discard;
          }
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.35 * rim);
          float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + gl_FragCoord.x * 0.05);
          if (vGlow > 0.9 && vGlow < 1.5) totalEmissiveRadiance += diffuseColor.rgb * (0.5 + 1.4 * uNight) * twinkle;
          else if (vGlow > 1.5 && vGlow < 2.95) totalEmissiveRadiance += diffuseColor.rgb * (1.1 + uNight);
          else if (vGlow > 2.95) totalEmissiveRadiance += diffuseColor.rgb * (0.9 + 1.6 * uNight) * (0.8 + 0.2 * sin(uTime * 5.0));
          else if (vGlow > 0.4) totalEmissiveRadiance += diffuseColor.rgb * 0.25;
        }`
      );
  };
  material.customProgramCacheKey = () => 'sleigh';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sleigh';
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false; // it flies anywhere: one call, counted in every view
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, uniforms };
}

const _pos = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _one = new THREE.Vector3(1, 1, 1);
/** Puts the sleigh where the flight says (the same turns as sleighRide.ts `sleighPoint`: yaw, then the nose up, then the lean) */
export function placeSleigh(s: SleighMesh, p: SleighPose): void {
  _euler.set(-p.pitch, p.yaw, -p.bank, 'YXZ');
  s.mesh.matrix.compose(_pos.set(p.x, p.y, p.z), _rot.setFromEuler(_euler), _one);
  s.mesh.matrixWorld.copy(s.mesh.matrix);
  s.uniforms.uWorldToLocal.value.copy(s.mesh.matrix).invert();
}
