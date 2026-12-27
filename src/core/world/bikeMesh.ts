import * as THREE from 'three';
import { RigBuilder } from './pattaniRig';
import { sharedUniforms } from './materials';
import { BIKE, BIKE_PAINT } from './bicycle';

/**
 * Every cycle on the campus in one instanced mesh: one draw call (counted in every view). A bike is built once in its own frame
 * (bicycle.ts: +Z ahead, ground at 0, its left at +X) and every vertex belongs to a part; the shader turns the parts per instance from
 * `aRide` (the bars' steer, the wheels' turn, the crank's turn, the side stand out) and paints the frame from `aPaint`. Full detail rounds
 * the wheels with more segments than Fast.
 */
export const BIKE_PART = { frame: 0, steer: 1, front: 2, rear: 3, crank: 4, pedalL: 5, pedalR: 6, stand: 7 } as const;
/** At most this many cycles at once: the stand, the player's, and the others' */
export const BIKE_MAX = 24;
/** Where the side stand folds up to, when the bike is ridden */
const STAND_PIVOT = [0.05, 0.25, -0.16] as const;

const TYRE = '#1d1f22';
const RIM = '#c3c8cc';
const STEEL = '#8d949a';
const DARK = '#2a2c30';
const SADDLE = '#3a2a20';
const GRIP = '#202224';

type V = readonly [number, number, number];
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** A round tube from a to b */
function rod(g: RigBuilder, part: number, colour: string, a: V, b: V, r: number, sides: number, paint = 0): void {
  _a.set(...a);
  _b.set(...b);
  const len = _a.distanceTo(_b);
  if (!(len > 1e-5)) return;
  _q.setFromUnitVectors(UP, _b.clone().sub(_a).divideScalar(len));
  _e.setFromQuaternion(_q);
  const mid = _a.add(_b).multiplyScalar(0.5);
  g.add(new THREE.CylinderGeometry(r, r, len, sides, 1, true), part, colour, mid.x, mid.y, mid.z, { rx: _e.x, ry: _e.y, rz: _e.z, glow: paint });
}

/** A wheel at (0, R, z): the tyre, the rim, the spokes as three thin crossing bars, the hub */
function wheel(g: RigBuilder, part: number, z: number, segs: number, sides: number): void {
  const R = BIKE.wheel;
  // the torus lies in XY: turned a quarter about Y, it stands in the bike's YZ plane
  g.add(new THREE.TorusGeometry(R - 0.022, 0.022, sides, segs), part, TYRE, 0, R, z, { ry: Math.PI / 2 });
  g.add(new THREE.TorusGeometry(R - 0.05, 0.01, 3, segs), part, RIM, 0, R, z, { ry: Math.PI / 2 });
  for (let i = 0; i < 3; i++) g.box(part, RIM, 0, R, z, 0.006, 2 * (R - 0.05), 0.006, { rx: (i * Math.PI) / 3 });
  g.add(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6), part, STEEL, 0, R, z, { rz: Math.PI / 2 });
}

/** One bike's geometry: `high` for Full detail (rounder wheels and tubes) */
export function bikeGeometry(high: boolean): THREE.BufferGeometry {
  const g = new RigBuilder();
  const segs = high ? 18 : 11;
  const sides = high ? 5 : 3;
  const tube = high ? 6 : 4;
  const P = BIKE_PART;
  const R = BIKE.wheel;
  const bb = BIKE.bb;
  const seatTop: V = [0, 0.6, -0.17];
  const headB = BIKE.head.bottom;
  const headT = BIKE.head.top;
  // the frame, in its paint: top tube, down tube, seat tube, the stays either side, the head tube
  rod(g, P.frame, '#ffffff', seatTop, [0, 0.715, 0.345], 0.021, tube, 1);
  rod(g, P.frame, '#ffffff', bb, [0, 0.545, 0.393], 0.024, tube, 1);
  rod(g, P.frame, '#ffffff', bb, seatTop, 0.022, tube, 1);
  rod(g, P.frame, '#ffffff', headB, headT, 0.028, tube, 1);
  for (const x of [-0.045, 0.045]) {
    rod(g, P.frame, '#ffffff', [x * 0.5, bb[1], bb[2]], [x, R, BIKE.rear], 0.012, tube, 1);
    rod(g, P.frame, '#ffffff', [x * 0.4, seatTop[1] - 0.02, seatTop[2]], [x, R, BIKE.rear], 0.011, tube, 1);
  }
  // the seat post and the saddle
  rod(g, P.frame, STEEL, seatTop, [0, BIKE.saddle[1] - 0.03, BIKE.saddle[2] + 0.01], 0.014, tube);
  g.box(P.frame, SADDLE, 0, BIKE.saddle[1] - 0.02, BIKE.saddle[2], 0.12, 0.04, 0.2, { rx: 0.06 });
  g.box(P.frame, SADDLE, 0, BIKE.saddle[1] - 0.025, BIKE.saddle[2] + 0.12, 0.05, 0.03, 0.08, { rx: 0.06 });
  // the carrier over the back wheel, a campus cycle's: a flat rack on two struts
  g.box(P.frame, DARK, 0, 0.62, BIKE.rear + 0.02, 0.13, 0.012, 0.3);
  for (const x of [-0.06, 0.06]) rod(g, P.frame, DARK, [x, 0.615, BIKE.rear - 0.1], [x, R, BIKE.rear], 0.008, 3);
  rod(g, P.frame, DARK, [0, 0.615, BIKE.rear + 0.15], seatTop, 0.008, 3);
  // the mudguard over the back wheel and the chain guard
  g.box(P.frame, DARK, 0, R + R * 0.98, BIKE.rear - 0.04, 0.06, 0.01, 0.22, { rx: 0.25 });
  g.box(P.frame, DARK, -0.07, bb[1] + 0.02, (bb[2] + BIKE.rear) / 2, 0.012, 0.07, 0.42);
  // the side stand (folded up out of sight while ridden)
  rod(g, P.stand, DARK, STAND_PIVOT, [0.13, 0.0, -0.24], 0.01, 3);

  // the fork, the stem and the bars (they turn with the steer)
  for (const x of [-0.04, 0.04]) rod(g, P.steer, '#ffffff', [x * 0.6, headB[1], headB[2]], [x, R, BIKE.front], 0.013, tube, 1);
  const stemTop: V = [0, BIKE.grips[1] - 0.02, headT[2] + 0.01];
  rod(g, P.steer, STEEL, headT, stemTop, 0.014, tube);
  rod(g, P.steer, STEEL, [-BIKE.grips[0], BIKE.grips[1], BIKE.grips[2]], [BIKE.grips[0], BIKE.grips[1], BIKE.grips[2]], 0.011, tube);
  rod(g, P.steer, STEEL, stemTop, [0, BIKE.grips[1], BIKE.grips[2]], 0.011, tube);
  for (const s of [-1, 1]) rod(g, P.steer, GRIP, [s * (BIKE.grips[0] - 0.08), BIKE.grips[1], BIKE.grips[2]], [s * (BIKE.grips[0] + 0.012), BIKE.grips[1], BIKE.grips[2]], 0.017, tube);
  // the bell, on the left of the bars
  g.add(new THREE.CylinderGeometry(0.022, 0.026, 0.02, 7), P.steer, RIM, 0.13, BIKE.grips[1] + 0.022, BIKE.grips[2]);
  // the front mudguard
  g.box(P.steer, DARK, 0, R + R * 0.98, BIKE.front + 0.03, 0.055, 0.01, 0.18, { rx: -0.3 });

  wheel(g, P.front, BIKE.front, segs, sides);
  wheel(g, P.rear, BIKE.rear, segs, sides);

  // the chainring on the drive side (the rider's right, -X) and the crank arms: the left one down, the right one up, at a crank of 0
  g.add(new THREE.CylinderGeometry(0.085, 0.085, 0.01, segs), P.crank, STEEL, -0.065, bb[1], bb[2], { rz: Math.PI / 2 });
  g.box(P.crank, STEEL, BIKE.pedalX - 0.03, bb[1] - BIKE.crank / 2, bb[2], 0.016, BIKE.crank, 0.024);
  g.box(P.crank, STEEL, -(BIKE.pedalX - 0.03), bb[1] + BIKE.crank / 2, bb[2], 0.016, BIKE.crank, 0.024);
  // the pedals, built at the axle and carried round level by the shader
  g.box(P.pedalL, DARK, BIKE.pedalX + 0.02, bb[1], bb[2], 0.085, 0.018, 0.05);
  g.box(P.pedalR, DARK, -(BIKE.pedalX + 0.02), bb[1], bb[2], 0.085, 0.018, 0.05);
  return g.build();
}

export interface BikeMesh {
  mesh: THREE.InstancedMesh;
  /** per instance: steer, wheel, crank, stand out (0..1) */
  ride: THREE.InstancedBufferAttribute;
  paint: THREE.InstancedBufferAttribute;
}

const v3 = (p: V) => new THREE.Vector3(...p);

/** The mesh of every cycle (count 0 until BikeLayer sets the instances) */
export function createBikeMesh(high: boolean): BikeMesh {
  const geometry = bikeGeometry(high);
  const ride = new THREE.InstancedBufferAttribute(new Float32Array(BIKE_MAX * 4), 4);
  const paint = new THREE.InstancedBufferAttribute(new Float32Array(BIKE_MAX * 3), 3);
  ride.setUsage(THREE.DynamicDrawUsage);
  paint.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aRide', ride);
  geometry.setAttribute('aPaint', paint);
  const c = new THREE.Color(BIKE_PAINT[0]);
  for (let i = 0; i < BIKE_MAX; i++) paint.setXYZ(i, c.r, c.g, c.b);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'bikes';
  const axis = v3(BIKE.head.top).sub(v3(BIKE.head.bottom)).normalize();
  const uniforms = {
    uHeadB: { value: v3(BIKE.head.bottom) },
    uHeadAxis: { value: axis },
    uFront: { value: new THREE.Vector3(0, BIKE.wheel, BIKE.front) },
    uRear: { value: new THREE.Vector3(0, BIKE.wheel, BIKE.rear) },
    uBB: { value: v3(BIKE.bb) },
    uCrankLen: { value: BIKE.crank },
    uStand: { value: v3(STAND_PIVOT) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float part;
        attribute float glow;
        attribute vec4 aRide;
        attribute vec3 aPaint;
        uniform vec3 uHeadB;
        uniform vec3 uHeadAxis;
        uniform vec3 uFront;
        uniform vec3 uRear;
        uniform vec3 uBB;
        uniform float uCrankLen;
        uniform vec3 uStand;
        mat3 bikeRotX(float a) { float c = cos(a); float s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        vec3 bikeTurn(vec3 v, vec3 k, float a) { float c = cos(a); float s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vColor.rgb = mix(vColor.rgb, aPaint, glow);`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        int bikePart = int(part + 0.5);
        vec3 bikePos = position;
        if (bikePart == 2 || bikePart == 3) {
          vec3 axle = bikePart == 2 ? uFront : uRear;
          mat3 spin = bikeRotX(aRide.y);
          bikePos = axle + spin * (bikePos - axle);
          objectNormal = spin * objectNormal;
        } else if (bikePart == 4) {
          mat3 spin = bikeRotX(aRide.z);
          bikePos = uBB + spin * (bikePos - uBB);
          objectNormal = spin * objectNormal;
        } else if (bikePart == 5 || bikePart == 6) {
          vec3 arm = vec3(0.0, -cos(aRide.z), -sin(aRide.z)) * uCrankLen;
          bikePos += bikePart == 5 ? arm : -arm;
        } else if (bikePart == 7) {
          bikePos = mix(uStand, bikePos, aRide.w);
        }
        if (bikePart == 1 || bikePart == 2) {
          bikePos = uHeadB + bikeTurn(bikePos - uHeadB, uHeadAxis, aRide.x);
          objectNormal = bikeTurn(objectNormal, uHeadAxis, aRide.x);
        }`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = bikePos;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSkyLight;
        uniform float uNight;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.05 + 0.35 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * 0.12;
        }`
      );
  };
  material.customProgramCacheKey = () => 'bikes';
  const mesh = new THREE.InstancedMesh(geometry, material, BIKE_MAX);
  mesh.name = 'bikes';
  mesh.count = 0;
  mesh.frustumCulled = false; // the instances are anywhere on the campus: one call, counted in every view
  mesh.castShadow = false; // thin tubes: the blob under a rider and the parking lot's own shade are enough
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { mesh, ride, paint };
}

const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _roll = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _c = new THREE.Color();

/** Instance `i`: a bike at (x, y, z) facing `yaw`, leaning `roll` to its left, its nose down by `pitch`, its parts as `ride`, painted BIKE_PAINT[paint] */
export function placeBike(b: BikeMesh, i: number, x: number, y: number, z: number, yaw: number, roll: number, steer: number, wheel: number, crank: number, stand: number, paint: number, pitch = 0): void {
  _rot.setFromAxisAngle(UP, yaw).multiply(_roll.setFromAxisAngle(X, pitch)).multiply(_roll.setFromAxisAngle(Z, -roll));
  b.mesh.setMatrixAt(i, _m.compose(_pos.set(x, y, z), _rot, _one));
  b.ride.setXYZW(i, steer, wheel, crank, stand);
  _c.set(BIKE_PAINT[((paint % BIKE_PAINT.length) + BIKE_PAINT.length) % BIKE_PAINT.length]);
  b.paint.setXYZ(i, _c.r, _c.g, _c.b);
}
