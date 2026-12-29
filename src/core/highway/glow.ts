import * as THREE from 'three';
import { sharedUniforms } from '../world/materials';

/**
 * The lights of the highway after dark, all in one additive call: the beam before your wheel, the lamps' pools on the tar, and the glow round each lamp and
 * each headlight that comes towards you. Nothing at all by day
 */
export const GLOW_MAX = 100;
export interface Glow {
  mesh: THREE.InstancedMesh;
  kind: THREE.InstancedBufferAttribute;
}
export const GLOW = { pool: 0, beam: 1, halo: 2 } as const;

export function createGlow(): Glow {
  const g = new THREE.PlaneGeometry(2, 2);
  g.rotateX(-Math.PI / 2);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(GLOW_MAX * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  g.setAttribute('iGlow', kind);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    uniforms: { uNight: sharedUniforms.uNight },
    vertexShader: /* glsl */ `
      attribute vec4 iGlow;
      varying vec2 vAt;
      varying vec4 vGlow;
      varying float vFar;
      void main() {
        vAt = position.xz;
        vGlow = iGlow;
        vec4 eye = modelViewMatrix * instanceMatrix * vec4(iGlow.w > 1.5 ? vec3(0.0) : position, 1.0);
        if (iGlow.w > 1.5) eye.xy += position.xz * length(instanceMatrix[0].xyz);
        vFar = length(eye.xyz);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vAt;
      varying vec4 vGlow;
      varying float vFar;
      void main() {
        float k;
        if (vGlow.w > 0.5 && vGlow.w < 1.5) {
          // from the lamp (z -1) out to where it ends: narrow, then wide, brightest a little way off
          float t = vAt.y * 0.5 + 0.5;
          float side = abs(vAt.x) / (0.1 + 0.9 * t);
          k = exp(-side * side * 3.6) * (1.0 - smoothstep(0.8, 1.0, side)) * smoothstep(0.0, 0.3, t) * pow(1.0 - t, 1.25) * 1.5;
        } else {
          k = max(0.0, 1.0 - length(vAt));
          k = vGlow.w > 1.5 ? k * k * k : k * k;
        }
        float air = exp(-vFar * vFar * 0.000012);
        gl_FragColor = vec4(vGlow.rgb * k * uNight * air, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, material, GLOW_MAX);
  mesh.name = 'highway-glow';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.count = 0;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { mesh, kind };
}
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _s = new THREE.Vector3();
export function putGlow(g: Glow, kind: number, x: number, y: number, z: number, wide: number, long: number, yaw: number, pitch: number, r: number, gr: number, b: number): void {
  const i = g.mesh.count;
  if (i >= GLOW_MAX) return;
  g.mesh.count++;
  g.mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(pitch, yaw, 0)), _s.set(wide, 1, long)));
  g.kind.setXYZW(i, r, gr, b, kind);
}
