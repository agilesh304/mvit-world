import * as THREE from 'three';
import { sharedUniforms } from '../world/materials';
import type { Drive, MountId } from './drive';

/**
 * What a ride leaves behind it: rubber on the road where the tyres slid, gone again after a while, and puffs of dust off a landing, a spill and the grass.
 * One transparent mesh, one draw call; everything moves and fades in the shader from the moment it was born, so a frame in which nothing is added costs nothing
 */
export const MARKS = {
  /** pieces of rubber, puffs of dust */
  trail: 150,
  puffs: 26,
  /** seconds each is seen */
  rubber: 9,
  dust: 0.95,
  /** a piece of rubber is at least this long, units; past this the line is begun afresh */
  piece: 0.2,
  gap: 1.4,
} as const;

export interface RideMarks {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** the wheel `id` slides here, `much` 0..1; or it no longer does */
  slide(id: number, x: number, y: number, z: number, much: number, grass: boolean): void;
  /** a puff at (x, z), going (vx, vz), this big */
  puff(x: number, y: number, z: number, vx: number, vz: number, size: number): void;
  step(dt: number): void;
}

export function createMarks(): RideMarks {
  const quads = MARKS.trail + MARKS.puffs;
  const position = new THREE.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(THREE.DynamicDrawUsage);
  // across and along (a puff: its corner), when it was born, how strong (a puff: its size); and where a puff goes, or what the rubber lies on
  const mark = new THREE.BufferAttribute(new Float32Array(quads * 16), 4).setUsage(THREE.DynamicDrawUsage);
  const going = new THREE.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const idx = new Uint16Array(quads * 6);
  for (let q = 0; q < quads; q++) {
    idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
    corners.forEach(([u, v], c) => mark.setXYZW(q * 4 + c, u, v, -99, 0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('mark', mark);
  g.setAttribute('going', going);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    uniforms: { uNow: { value: 0 }, uRideSky: sharedUniforms.uSkyHorizon },
    vertexShader: /* glsl */ `
      attribute vec4 mark;
      attribute vec3 going;
      uniform float uNow;
      varying vec4 vMark;
      varying float vPuff;
      void main() {
        float age = uNow - mark.z;
        // a puff's third number is its rise, never 0; rubber has none
        vPuff = step(0.001, going.y);
        vec3 p = position;
        if (vPuff > 0.5) {
          float t = clamp(age / ${MARKS.dust.toFixed(2)}, 0.0, 1.0);
          float out1 = 1.0 - (1.0 - t) * (1.0 - t);
          vec3 at = p + vec3(going.x, going.y * 0.6, going.z) * out1;
          vec4 view = modelViewMatrix * vec4(at, 1.0);
          view.xy += vec2(mark.x, mark.y * 2.0 - 1.0) * mark.w * (0.35 + 0.65 * out1) * step(t, 0.999);
          vMark = vec4(mark.x, mark.y * 2.0 - 1.0, 1.0 - t, 1.0);
          gl_Position = projectionMatrix * view;
        } else {
          float t = clamp(age / ${MARKS.rubber.toFixed(1)}, 0.0, 1.0);
          vMark = vec4(mark.x, going.x, (1.0 - t) * mark.w, 0.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          if (t >= 1.0 || mark.w <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uRideSky;
      varying vec4 vMark;
      varying float vPuff;
      void main() {
        float day = clamp(dot(uRideSky, vec3(0.3, 0.5, 0.2)) * 1.3, 0.22, 1.0);
        vec3 c;
        float a;
        if (vPuff > 0.5) {
          float r = length(vMark.xy);
          a = smoothstep(1.0, 0.25, r) * vMark.z * 0.5;
          c = vec3(0.60, 0.50, 0.38) * day;
        } else {
          // rubber, darker down its middle; on the grass, earth
          a = vMark.z * smoothstep(1.0, 0.5, abs(vMark.x)) * 0.62;
          c = mix(vec3(0.012), vec3(0.09, 0.06, 0.035), vMark.y) * day;
        }
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'ride-marks';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'ride-marks';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  let now = 0;
  let last = -99;
  let atTrail = 0;
  let atPuff = 0;
  const lines = new Map<number, { x: number; z: number; ax: number; az: number; bx: number; bz: number; open: boolean }>();
  const touch = () => {
    position.needsUpdate = mark.needsUpdate = going.needsUpdate = true;
    last = now;
  };
  return {
    mesh,
    slide(id, x, y, z, much, grass) {
      const l = lines.get(id);
      if (much < 0.12) {
        if (l) l.open = false;
        return;
      }
      if (!l || !l.open || Math.hypot(x - l.x, z - l.z) > MARKS.gap) {
        lines.set(id, { x, z, ax: NaN, az: NaN, bx: NaN, bz: NaN, open: true });
        return;
      }
      const [dx, dz] = [x - l.x, z - l.z];
      const len = Math.hypot(dx, dz);
      if (len < MARKS.piece) return;
      const [nx, nz] = [(-dz / len) * 0.055, (dx / len) * 0.055];
      const [ax, az, bx, bz] = Number.isFinite(l.ax) ? [l.ax, l.az, l.bx, l.bz] : [l.x + nx, l.z + nz, l.x - nx, l.z - nz];
      const q = atTrail * 4;
      atTrail = (atTrail + 1) % MARKS.trail;
      const h = y + 0.014;
      position.setXYZ(q, ax, h, az);
      position.setXYZ(q + 1, bx, h, bz);
      position.setXYZ(q + 2, x - nx, h, z - nz);
      position.setXYZ(q + 3, x + nx, h, z + nz);
      for (let c = 0; c < 4; c++) {
        mark.setZ(q + c, now);
        mark.setW(q + c, Math.min(1, 0.35 + much * 0.65));
        going.setXYZ(q + c, grass ? 1 : 0, 0, 0);
      }
      Object.assign(l, { x, z, ax: x + nx, az: z + nz, bx: x - nx, bz: z - nz });
      touch();
    },
    puff(x, y, z, vx, vz, size) {
      const q = (MARKS.trail + atPuff) * 4;
      atPuff = (atPuff + 1) % MARKS.puffs;
      for (let c = 0; c < 4; c++) {
        position.setXYZ(q + c, x, y + 0.12, z);
        mark.setZ(q + c, now);
        mark.setW(q + c, size);
        going.setXYZ(q + c, vx, 0.45 + size * 0.5, vz);
      }
      touch();
    },
    step(dt) {
      now += dt;
      material.uniforms.uNow.value = now;
      mesh.visible = now - last < MARKS.rubber + 0.2;
    },
  };
}

/** Dust all round: off a landing, a spill, someone patting it out of their clothes */
export function dustOff(m: RideMarks, x: number, y: number, z: number, n: number, size: number, wide: number): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random();
    const r = wide * (0.5 + Math.random() * 0.6);
    m.puff(x + Math.cos(a) * r * 0.3, y, z + Math.sin(a) * r * 0.3, Math.cos(a) * r, Math.sin(a) * r, size * (0.7 + Math.random() * 0.6));
  }
}

/** The wheels that slide, from the middle of the vehicle: across, along */
const TREADS: Record<MountId, ReadonlyArray<readonly [number, number]>> = {
  cycle: [[0, -0.46]],
  moto: [[0, -0.62]],
  scooter: [[0, -0.56], [0, 0.62]],
  auto: [[0.5, -0.72], [-0.5, -0.72], [0, 0.98]],
};
/** What it leaves behind this frame: rubber under each wheel that slides (the bodywork's scrape while it lies on its side), dust off the grass and off a spill */
export function leaveMarks(m: RideMarks, d: Drive, kind: MountId, dt: number): void {
  const [s, c] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  const pace = Math.hypot(d.vx, d.vz);
  const lying = d.fall > 0;
  const down = d.air <= 0;
  TREADS[kind].forEach(([x, z], i) => {
    // the front wheel only says so when it is about to let go
    const much = lying || !down || pace < 1.2 ? 0 : i === TREADS[kind].length - 1 && i > 0 ? d.skid - 0.35 : d.skid;
    m.slide(i, d.x + c * x + s * z, z < 0 ? d.yr : d.yf, d.z - s * x + c * z, much, d.grass);
  });
  m.slide(9, d.x + c * d.side * 0.4, 0, d.z - s * d.side * 0.4, lying && d.fall > 0.2 && pace > 0.8 ? 0.6 : 0, d.grass);
  const often = lying && pace > 1 ? 16 : down && d.grass && pace > 4 ? 5 + 10 * d.skid : down && d.skid > 0.75 && pace > 4 ? 7 : 0;
  if (often && Math.random() < often * dt) m.puff(d.x - s * 0.5, d.yr, d.z - c * 0.5, -d.vx * 0.12 + (Math.random() - 0.5) * 0.6, -d.vz * 0.12 + (Math.random() - 0.5) * 0.6, lying ? 0.42 : 0.24);
}
