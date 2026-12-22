import * as THREE from 'three';
import { sharedUniforms } from '../../core/world/materials';
import { tagZone, type ZoneSpec } from '../../core/perf/detailZones';
import { GROUND, LAMPS, POT } from './site';

/** Near the pot only: a short walk away the wisps are gone */
export const STEAM_ZONE: ZoneSpec = { x: POT.x, y: 1.5, z: POT.z + 1.2, radius: 4, reach: [42, 26] };
/** Seconds a boil lasts, from the first bubble to the last petal on the ground */
export const BOIL_SECONDS = 5.2;
const NEVER = -1000;

const KIND = { steam: 0, flame: 1, foam: 2, petal: 3 } as const;
type Row = [x: number, y: number, z: number, kind: number, start: number, sway: number, size: number, tint: number];

/** A repeatable 0..1 */
const roll = (i: number, salt: number): number => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

function rows(fine: boolean): Row[] {
  const out: Row[] = [];
  const mouth = POT.ground + POT.mouth;
  const steam = fine ? 10 : 6;
  for (let i = 0; i < steam; i++) out.push([POT.x + (roll(i, 1) - 0.5) * 0.34, mouth + 0.08, POT.z + (roll(i, 2) - 0.5) * 0.3, KIND.steam, i / steam, roll(i, 3), 0.8 + 0.45 * roll(i, 4), 0]);
  // the fire under the pot, seen through the hearth's open side, and a flame on every clay lamp
  const fire = fine ? 5 : 3;
  for (let i = 0; i < fire; i++) out.push([POT.x + (i - (fire - 1) / 2) * (0.36 / fire), POT.ground + 0.2, POT.z + 0.42 + 0.05 * (i % 2), KIND.flame, roll(i, 5), i, 1.9 + 0.7 * roll(i, 6), 0]);
  LAMPS.forEach(([x, , z], i) => out.push([x, GROUND + 0.1, z, KIND.flame, roll(i, 7), i + 3, 0.62, 0]));
  const foam = fine ? 14 : 8;
  for (let i = 0; i < foam; i++) out.push([POT.x, mouth, POT.z, KIND.foam, i / foam, (i / foam) * 6.283 + roll(i, 8), 0.75 + 0.6 * roll(i, 9), 0]);
  const petals = fine ? 44 : 20;
  for (let i = 0; i < petals; i++) out.push([POT.x, mouth + 0.1, POT.z, KIND.petal, roll(i, 10), roll(i, 11) * 6.283, 0.7 + 0.6 * roll(i, 12), i % 5]);
  return out;
}

/**
 * What moves at the pot, in one instanced mesh of soft quads: wisps of steam, the fire and the clay lamps' flames, and while the pot boils
 * over (`uBoil`, seconds since) a froth over its rim and a throw of flower petals. Colours are written premultiplied, so smoke covers and fire
 * adds light in the same draw call
 */
export function createPongalSteam(fine: boolean): THREE.InstancedMesh {
  const all = rows(fine);
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((r) => r.slice(0, 4))), 4));
  geometry.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(all.flatMap((r) => r.slice(4))), 4));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: sharedUniforms.uTime, uNight: sharedUniforms.uNight, uBoil: { value: NEVER }, uCalm: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aAt;
      attribute vec4 aHow;
      uniform float uTime;
      uniform float uBoil;
      uniform float uCalm;
      varying vec2 vP;
      varying vec4 vInk;
      varying float vKind;
      void main() {
        vP = position.xy * 2.0;
        vKind = aAt.w;
        vec3 at = aAt.xyz;
        vec2 size = vec2(0.0);
        vInk = vec4(0.0);
        float t = mix(uTime, 7.3, uCalm);
        // how hard it boils: up in half a second, easing off over the last two
        float over = smoothstep(0.0, 0.5, uBoil) * (1.0 - smoothstep(2.8, ${BOIL_SECONDS.toFixed(1)}, uBoil));
        if (vKind < 0.5) {
          float life = fract(t * (0.17 + 0.05 * aHow.y) + aHow.x);
          float up = life * (1.55 + 0.75 * over);
          at.y += up;
          at.x += 0.16 * up + sin(t * 0.8 + aHow.x * 17.0 + up * 2.1) * 0.13 * life;
          at.z += cos(t * 0.6 + aHow.x * 23.0 + up * 1.7) * 0.1 * life;
          size = vec2(mix(0.2, 0.82, life) * aHow.z * (1.0 + 0.25 * over));
          vInk.a = smoothstep(0.0, 0.16, life) * (1.0 - life) * (0.3 + 0.24 * over);
        } else if (vKind < 1.5) {
          float lick = 0.8 + 0.2 * sin(t * 11.0 + aHow.y * 2.4) + 0.12 * sin(t * 17.0 + aHow.y * 5.1);
          size = vec2(0.13, 0.25 * lick) * aHow.z * (1.0 + 0.3 * over * step(1.0, aHow.z));
          at.y += size.y * 0.3;
          vInk.a = 1.0;
        } else if (vKind < 2.5) {
          // froth: out of the mouth, over the lip and down the shoulder
          float life = fract(uBoil * 0.62 + aHow.x);
          float reach = mix(0.1, 0.5, smoothstep(0.0, 0.55, life));
          at.x += cos(aHow.y) * reach;
          at.z += sin(aHow.y) * reach;
          at.y += 0.17 * sin(3.1416 * min(1.0, life * 1.5)) - 0.5 * smoothstep(0.5, 1.0, life);
          size = vec2(mix(0.13, 0.21, life) * aHow.z) * over * smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.86, 1.0, life));
          vInk.a = 1.0;
        } else {
          float late = uBoil - 0.12 - 0.35 * aHow.x;
          float go = max(0.0, late);
          float out_ = 0.45 + 1.15 * fract(aHow.x * 7.0);
          at.x += cos(aHow.y) * out_ * go / (1.0 + 0.28 * go);
          at.z += sin(aHow.y) * out_ * go / (1.0 + 0.28 * go);
          float rise = (3.0 + 1.5 * fract(aHow.x * 13.0)) * go - 2.0 * go * go;
          // petals flutter down the last way slower than they were thrown, and lie there a moment
          at.y = max(${(GROUND + 0.02).toFixed(3)}, at.y + rise);
          size = vec2(0.085 * cos(go * 6.0 + aHow.y * 3.0), 0.085) * aHow.z * step(0.0, late) * (1.0 - smoothstep(${(BOIL_SECONDS - 1.1).toFixed(1)}, ${BOIL_SECONDS.toFixed(1)}, uBoil)) * (1.0 - uCalm);
          vInk = vec4(aHow.w < 0.5 ? vec3(0.93, 0.2, 0.5) : aHow.w < 1.5 ? vec3(1.0, 0.62, 0.05) : aHow.w < 2.5 ? vec3(1.0, 0.82, 0.18) : aHow.w < 3.5 ? vec3(1.0, 0.98, 0.93) : vec3(0.96, 0.42, 0.08), 1.0);
        }
        vec4 centre = viewMatrix * vec4(at, 1.0);
        centre.xy += position.xy * size;
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec2 vP;
      varying vec4 vInk;
      varying float vKind;
      void main() {
        float d = length(vP);
        if (vKind < 0.5) {
          float soft = max(0.0, 1.0 - d);
          float a = soft * soft * vInk.a * 1.5;
          gl_FragColor = vec4(mix(vec3(1.0, 0.985, 0.95), vec3(0.62, 0.55, 0.5), uNight) * a, a);
        } else if (vKind < 1.5) {
          float up = vP.y * 0.5 + 0.5;
          float wide = 0.92 * sqrt(max(0.0, 1.0 - up)) * smoothstep(0.0, 0.28, up);
          float body = smoothstep(0.0, 0.42, wide - abs(vP.x));
          float core = smoothstep(0.25, 0.75, wide - abs(vP.x)) * (1.0 - up);
          vec3 fire = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.86, 0.42), min(1.0, core * 1.7 + 0.25 * (1.0 - up)));
          gl_FragColor = vec4(fire * body, body * 0.62);
        } else if (vKind < 2.5) {
          float a = smoothstep(1.0, 0.82, d);
          float shade = 0.86 + 0.14 * smoothstep(-0.7, 0.5, vP.y - 0.35 * vP.x);
          gl_FragColor = vec4(vec3(1.0, 0.99, 0.95) * shade * mix(1.0, 0.55, uNight) * a, a);
        } else {
          // a petal: an oval with a nick at its tip
          float a = smoothstep(1.0, 0.86, length(vP * vec2(1.35, 1.0)) + 0.22 * smoothstep(0.5, 1.0, vP.y) * (1.0 - abs(vP.x) * 2.0));
          gl_FragColor = vec4(vInk.rgb * (0.82 + 0.18 * vP.y) * mix(1.0, 0.6, uNight) * a, a);
        }
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, all.length);
  mesh.name = 'pongal-steam';
  mesh.renderOrder = 8;
  mesh.matrixAutoUpdate = false;
  // the places are in the attributes; the sphere covers the pot, its petals and the lamps round the kolam
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(POT.x, 1.4, POT.z + 1.2), 5);
  return tagZone(mesh, STEAM_ZONE);
}
/** Seconds since the pot last boiled over, for the shader; `NEVER` between boils, so nothing of it is drawn */
export const boilAge = (now: number, at: number): number => (now - at < BOIL_SECONDS ? now - at : NEVER);
