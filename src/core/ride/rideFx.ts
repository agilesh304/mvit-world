import * as THREE from 'three';
import { GeoBuilder } from '../world/geo';
import { HUMP, breakers } from './rideGround';

/**
 * The goal over the road, in one transparent mesh and one draw call: a gate of light the width of the road that you ride through from either side, on a
 * bay marked on the ground. It says where, once you are there: finding it is the arrow's work, so it only shows from near by. `burst` 0..1: ridden
 * through, it opens out and is gone
 */
export interface GoalMark {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  place(x: number, z: number, yaw: number, half: number): void;
  /** seconds, how far off it is, how much of it is left */
  step(time: number, distance: number, burst: number): void;
}

const PART = { gate: 0, road: 1 } as const;
/** Units from which the gate begins to show, and has all its light */
const SEEN = { from: 62, full: 40 } as const;

export function createGoalMark(): GoalMark {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const quad = (part: number, corners: ReadonlyArray<readonly [number, number, number]>, uvs: ReadonlyArray<readonly [number, number]>) => {
    const i = pos.length / 3;
    corners.forEach((c, k) => {
      pos.push(...c);
      uv.push(uvs[k][0], uvs[k][1], part);
    });
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const UV = [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const;
  // the gate: an upright sheet across the road, one unit to each side (scaled to the road), its frame drawn by the shader
  quad(PART.gate, [[1, 0, 0], [-1, 0, 0], [-1, 4.2, 0], [1, 4.2, 0]], UV);
  // the bay under it
  quad(PART.road, [[1, 0.05, -1.7], [-1, 0.05, -1.7], [-1, 0.05, 1.7], [1, 0.05, 1.7]], UV);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('goalUv', new THREE.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uHalf: { value: 2.3 }, uBurst: { value: 0 }, uSeen: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 goalUv;
      uniform float uHalf;
      uniform float uBurst;
      varying vec3 vGoal;
      void main() {
        vGoal = goalUv;
        vec3 p = position;
        p.x *= uHalf * (1.0 + uBurst * 0.6);
        p.y *= goalUv.z < 0.5 ? 1.0 + uBurst * 0.5 : 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform float uBurst;
      uniform float uSeen;
      varying vec3 vGoal;
      void main() {
        vec3 gold = vec3(1.0, 0.72, 0.13);
        vec3 pale = vec3(1.0, 0.95, 0.72);
        float a = 0.0;
        vec3 c = gold;
        if (vGoal.z < 0.5) {
          // posts and a header with rounded shoulders, a light curtain between them rising like steam
          vec2 p = vec2(abs(vGoal.x) * uHalf, vGoal.y * 4.2);
          vec2 q = vec2(uHalf - 0.75, 4.2 - 0.75);
          float d = p.y < q.y ? uHalf - p.x : min(uHalf - p.x, 0.75 - length(max(p - q, 0.0)));
          float inside = step(0.0, d);
          float frame = inside * smoothstep(0.17, 0.12, d);
          float glow = inside * smoothstep(1.0, 0.0, d) * 0.42;
          float sheet = inside * (0.16 + 0.1 * sin(p.y * 5.0 - uTime * 5.0)) * smoothstep(4.2, 0.3, p.y);
          a = max(frame * 0.96, glow + sheet);
          c = mix(gold, pale, frame * 0.55);
        } else {
          // the bay: a line round it, stripes running through
          vec2 p = vec2((1.0 - abs(vGoal.x)) * uHalf, (0.5 - abs(vGoal.y - 0.5)) * 3.4);
          float edge = smoothstep(0.15, 0.1, min(p.x, p.y));
          float stripe = smoothstep(0.46, 0.5, abs(fract((vGoal.x * uHalf + vGoal.y * 3.4) * 0.8 - uTime * 0.7) - 0.5) * 2.0);
          a = max(edge * 0.9, stripe * 0.2);
          c = mix(gold, pale, edge * 0.4);
        }
        a *= (1.0 - uBurst) * uSeen;
        if (a < 0.004) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'ride-goal';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'ride-goal';
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return {
    mesh,
    place(x, z, yaw, half) {
      mesh.position.set(x, 0, z);
      mesh.rotation.y = yaw;
      material.uniforms.uHalf.value = half;
    },
    step(time, distance, burst) {
      material.uniforms.uTime.value = time;
      material.uniforms.uBurst.value = burst;
      material.uniforms.uSeen.value = burst > 0 ? 1 : Math.max(0, Math.min(1, (SEEN.from - distance) / (SEEN.from - SEEN.full)));
    },
  };
}

/**
 * The ride's own speed breakers (rideGround.ts `breakers`; the first is the campus's, painted by itself), in one mesh: a low hump across the road in yellow
 * and black, as high as the wheels are thrown by it
 */
export function createBreakers(shadows: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const b = new GeoBuilder();
  const [rows, bands] = [6, 11];
  for (const { x, z, yaw, half } of breakers().slice(1)) {
    b.pushMatrix(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
    for (let k = 0; k < bands; k++) {
      b.mat(0, k % 2 ? '#1d1f22' : '#e9b51c');
      const [x0, x1] = [-half + (2 * half * k) / bands, -half + (2 * half * (k + 1)) / bands];
      const at = (i: number): [number, number] => [(i / rows - 0.5) * HUMP.long, 0.012 + HUMP.high * 0.5 * (1 - Math.cos((i / rows) * 2 * Math.PI))];
      for (let i = 0; i < rows; i++) {
        const [[z0, y0], [z1, y1]] = [at(i), at(i + 1)];
        b.quad([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]);
      }
    }
    b.pop();
  }
  const g = b.build();
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'ride-breakers';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'ride-breakers';
  mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = shadows;
  return mesh;
}
