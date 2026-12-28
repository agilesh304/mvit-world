import * as THREE from 'three';
import { sharedUniforms } from '../world/materials';
import { roofUv } from './roofs';

/**
 * The rain: thin streaks in a box that goes with the camera, wrapped, so the same few hundred fall wherever you are, and one in four of them a
 * splash on whatever is topmost below (roofs.ts). One draw call, all of it worked out on the GPU; streaks stop at the roof over the spot
 */
export const RAINFALL = { high: 1500, smooth: 620, box: [23, 14, 23], speed: 15 } as const;

export interface Rainfall {
  mesh: THREE.Mesh;
  /** `rain` 0..1 and the wind (km/h) */
  set(rain: number, wind: number): void;
  dispose(): void;
}

export function createRainfall(high: boolean): Rainfall {
  const count = high ? RAINFALL.high : RAINFALL.smooth;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(count * 4);
  let s = 20260101;
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < seeds.length; i++) seeds[i] = next();
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  g.instanceCount = count;
  const own = { uBlow: { value: new THREE.Vector2() }, uFall: { value: 0 } };
  const [bx, by, bz] = RAINFALL.box;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...sharedUniforms, ...own } as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime;
      uniform float uFall;
      uniform vec2 uBlow;
      uniform sampler2D uRoof;
      varying vec2 vAt;
      varying float vSplash;
      varying float vNear;
      const vec3 BOX = vec3(${bx.toFixed(1)}, ${by.toFixed(1)}, ${bz.toFixed(1)});
      void main() {
        vAt = position.xy;
        vSplash = step(0.75, seed.w);
        vNear = 0.0;
        gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
        // as many fall as it rains hard: the rest stay folded away
        if (fract(seed.w * 4.0) > 0.25 + 0.75 * uFall) return;
        if (vSplash > 0.5) {
          float life = uTime * (1.7 + seed.y) + seed.x * 31.0;
          float turn = floor(life);
          vec2 at = fract(seed.xz + turn * vec2(0.6180, 0.3819));
          vec2 c = cameraPosition.xz + (fract(at - cameraPosition.xz / 22.0) - 0.5) * 22.0;
          float top = textureLod(uRoof, ${roofUv('c')}, 0.0).r;
          if (top > cameraPosition.y + 1.0) return;
          float k = fract(life);
          vNear = (1.0 - k) * smoothstep(11.0, 5.0, distance(c, cameraPosition.xz));
          vec3 w = vec3(c.x, top + 0.035, c.y) + vec3(position.x, 0.0, position.y * 2.0 - 1.0) * (0.03 + 0.13 * k);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          return;
        }
        float speed = ${RAINFALL.speed.toFixed(1)} * (0.85 + 0.3 * seed.w);
        vec3 fall = vec3(uBlow.x, -speed, uBlow.y);
        vec3 p = seed.xyz * BOX + fall * uTime;
        p = cameraPosition + (fract((p - cameraPosition) / BOX) - 0.5) * BOX;
        if (textureLod(uRoof, ${roofUv('p.xz')}, 0.0).r > p.y) return;
        vec3 along = normalize(fall);
        vec3 to = p - cameraPosition;
        float d = length(to);
        vec3 side = normalize(cross(along, to));
        p += side * position.x * (0.0042 + 0.0009 * d) - along * position.y * (0.32 + 0.3 * uFall);
        vNear = smoothstep(0.7, 2.2, d) * smoothstep(15.0, 7.0, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyTop;
      uniform float uNight;
      uniform float uFall;
      varying vec2 vAt;
      varying float vSplash;
      varying float vNear;
      void main() {
        vec3 light = mix(uSkyHorizon, uSkyTop, 0.3) * 1.3 + vec3(0.1, 0.09, 0.08) * uNight;
        float a;
        if (vSplash > 0.5) {
          float r = length(vec2(vAt.x, vAt.y * 2.0 - 1.0));
          a = smoothstep(1.0, 0.82, r) * smoothstep(0.55, 0.8, r) * 0.6;
        } else a = (1.0 - vAt.x * vAt.x) * smoothstep(0.0, 0.2, vAt.y) * smoothstep(1.0, 0.45, vAt.y) * (0.36 + 0.16 * uFall);
        gl_FragColor = vec4(light, a * vNear);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.name = 'rainfall';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'rainfall';
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  return {
    mesh,
    set(rain, wind) {
      own.uFall.value = rain;
      // off the north-east, as the season's rain comes in
      own.uBlow.value.set(-0.6, 0.55).multiplyScalar(Math.min(5, wind * 0.16));
      mesh.visible = rain > 0;
    },
    dispose() {
      g.dispose();
      material.dispose();
    },
  };
}
