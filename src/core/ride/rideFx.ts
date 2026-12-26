import * as THREE from 'three';

/**
 * The goal over the road, in one transparent mesh and one draw call: a gate of light the width of the road that you ride through, chevrons
 * running towards it on the asphalt, and a thin beam above the trees, seen from the far end of the avenue. `burst` 0..1: ridden through, it opens
 * out and is gone
 */
export interface GoalMark {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  place(x: number, z: number, yaw: number, half: number): void;
  /** seconds, how far off it is, how much of it is left */
  step(time: number, distance: number, burst: number): void;
}

const PART = { gate: 0, road: 1, beam: 2 } as const;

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
  // the road before it
  quad(PART.road, [[1, 0.05, -11], [-1, 0.05, -11], [-1, 0.05, 1.2], [1, 0.05, 1.2]], UV);
  // the beam: two crossed sheets
  quad(PART.beam, [[0.3, 4, 0], [-0.3, 4, 0], [-0.3, 40, 0], [0.3, 40, 0]], UV);
  quad(PART.beam, [[0, 4, 0.9], [0, 4, -0.9], [0, 40, -0.9], [0, 40, 0.9]], UV);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('goalUv', new THREE.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uHalf: { value: 2.3 }, uBurst: { value: 0 }, uFar: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 goalUv;
      uniform float uHalf;
      uniform float uBurst;
      varying vec3 vGoal;
      void main() {
        vGoal = goalUv;
        vec3 p = position;
        p.x *= goalUv.z > 1.5 ? 1.0 : uHalf * (1.0 + uBurst * 0.6);
        p.y *= goalUv.z < 0.5 ? 1.0 + uBurst * 0.5 : 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHalf;
      uniform float uBurst;
      uniform float uFar;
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
        } else if (vGoal.z < 1.5) {
          // chevrons on the asphalt, running to the gate
          float along = vGoal.y * 7.0 - abs(vGoal.x) * -0.9 - uTime * 2.4;
          float bar = smoothstep(0.42, 0.46, fract(along)) * smoothstep(0.92, 0.88, fract(along));
          a = bar * 0.62 * smoothstep(0.0, 0.35, vGoal.y) * smoothstep(1.0, 0.86, abs(vGoal.x));
        } else {
          a = (1.0 - abs(vGoal.x)) * (1.0 - vGoal.y) * 0.75 * uFar;
          c = pale;
        }
        a *= 1.0 - uBurst;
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
      // the beam is for finding it: gone once the gate itself is near
      material.uniforms.uFar.value = Math.max(0, Math.min(1, (distance - 14) / 30));
    },
  };
}
