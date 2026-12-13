import * as THREE from 'three';
import type { CampusAnchors } from '../../core/world/anchors';
import type { P3 } from '../../core/world/geo';
import { sharedUniforms } from '../../core/world/materials';
import { FRAME, FRAME_ANGLES, LANTERNS, TREE, framePost, sagAt, strandEnds, treeRadiusAt } from './site';

/**
 * Every fairy light of the Christmas campus is one instance of a single quad: one draw call, about 1,800 triangles for all of them, no
 * real lights (the campus keeps its one hemisphere and one sun). The shader turns each quad to the camera and paints a bulb with a soft
 * halo; it twinkles on the GPU, comes on in a cascade from the tree's star as dusk falls, and ripples outward when someone taps the tree.
 */
export interface Bulb {
  p: P3;
  colour: string;
  /** world size of the quad by day; the halo grows at night */
  size: number;
  /** 0..1, when it comes on as dusk falls (by night factor), and its twinkle phase */
  wake: number;
  phase: number;
}

const WARM = '#ffd8a0';
const GOLD = '#ffc24a';
const MULTI = ['#ff4a4a', '#41d17a', '#ffc24a', '#5a9bff', '#ffe9c8'];

/** Night factor at which the first bulbs come on, and the spread to the last */
const WAKE = [0.2, 0.22] as const;

export function fairyBulbs(anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>): Bulb[] {
  const out: Bulb[] = [];
  const at = (p: P3) => Math.hypot(p[0] - TREE.x, p[1] - TREE.starY, p[2] - TREE.z);
  const add = (p: P3, colour: string, size = 0.13, chase = 0) =>
    out.push({ p, colour, size, wake: WAKE[0] + WAKE[1] * Math.min(1, at(p) / 60), phase: chase || Math.random() });

  // The tree: a garland spiralling up seven times, in the colours of a Pondicherry shop front
  const N = 150;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const y = TREE.tiers[0].y + 0.15 + t * (TREE.starY - 0.5 - TREE.tiers[0].y);
    const r = treeRadiusAt(y) + 0.05;
    const a = t * 7 * Math.PI * 2;
    add([TREE.x + Math.cos(a) * r, y, TREE.z + Math.sin(a) * r], MULTI[i % MULTI.length], 0.14);
  }
  // round the pedestal's coping
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    add([TREE.x + Math.cos(a) * 1.6, TREE.base + 0.03, TREE.z + Math.sin(a) * 1.6], i % 2 ? GOLD : WARM, 0.12);
  }
  // the canopy: warm white on the wires from the star, chasing outward
  for (const ends of strandEnds()) {
    const len = Math.hypot(ends[1][0] - ends[0][0], ends[1][2] - ends[0][2]);
    const n = Math.round(len / 0.3);
    for (let i = 1; i <= n; i++) add(sagAt(ends, i / n), i % 5 ? WARM : GOLD, 0.13, 0.5 + i / n);
  }
  // along every beam, and spiralling down every post with its cord (decor.ts)
  for (const a of FRAME_ANGLES) {
    for (let i = 1; i < 7; i++) {
      const [x, z] = framePost(FRAME.inner + ((FRAME.outer - FRAME.inner) * i) / 7, a);
      add([x, FRAME.beam - FRAME.tube / 2 - 0.03, z], WARM, 0.12);
    }
    for (const r of [FRAME.inner, FRAME.outer]) {
      const [px, pz] = framePost(r, a);
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const ang = t * 4 * Math.PI * 2 + a;
        add([px + Math.cos(ang) * (FRAME.tube / 2 + 0.03), FRAME.foot + 0.12 + t * (FRAME.beam - FRAME.foot - 0.2), pz + Math.sin(ang) * (FRAME.tube / 2 + 0.03)], i % 3 ? WARM : GOLD, 0.11);
      }
    }
  }
  // the Main Block parapet: a festoon from the west nose over the rotunda to the east end, the campus's skyline from the drone
  const roof = anchors.MAIN_ROOF_EDGE;
  for (let k = 0; k + 1 < roof.length; k++) {
    const a: P3 = [roof[k][0], roof[k][1] + 0.12, roof[k][2] + 0.25];
    const b: P3 = [roof[k + 1][0], roof[k + 1][1] + 0.12, roof[k + 1][2] + 0.25];
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.8));
    for (let i = 0; i < n; i++) add(sagAt([a, b], i / n, 0.35), i % 4 ? WARM : GOLD, 0.16);
  }
  // a halo inside every paper star, so they read as lanterns from across the campus
  for (const l of LANTERNS) out.push({ p: l.at, colour: l.colours[1], size: l.r * 1.3, wake: WAKE[0], phase: 0.25 });
  out.push({ p: [TREE.x, TREE.starY, TREE.z], colour: '#ffe08a', size: 0.9, wake: WAKE[0], phase: 0.25 });
  return out;
}

const VERTEX = /* glsl */ `
  attribute vec4 iBulb;   // xyz, size
  attribute vec4 iTint;   // rgb, phase
  attribute float iWake;
  uniform float uTime;
  uniform float uNight;
  uniform float uBoost;   // 0..1: the tree was tapped, every bulb on
  uniform float uWave;    // time of the tap
  uniform vec3 uWaveAt;
  uniform float uPixel;   // smallest size, as a share of the distance, so far bulbs stay a dot
  varying vec2 vUv;
  varying vec3 vColour;
  varying float vGlow;
  varying float vOn;
  void main() {
    vec4 mv = modelViewMatrix * vec4(iBulb.xyz, 1.0);
    float on = max(smoothstep(iWake, iWake + 0.06, uNight), uBoost);
    float slow = 1.2 + fract(iTint.a * 7.13) * 2.4;
    float twinkle = 0.62 + 0.38 * sin(uTime * slow + iTint.a * 6.2832);
    float since = uTime - uWave;
    float ripple = step(0.0, since) * exp(-pow(since * 7.0 - distance(iBulb.xyz, uWaveAt), 2.0) * 0.35) * (1.0 - smoothstep(2.5, 4.5, since));
    vGlow = on * twinkle + ripple * 1.6;
    vOn = on;
    float size = max(iBulb.w, -mv.z * uPixel) * (1.0 + on * 1.8 + ripple);
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
    vUv = position.xy * 2.0;
    vColour = iTint.rgb;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColour;
  varying float vGlow;
  varying float vOn;
  void main() {
    float d = length(vUv);
    if (d > 1.0) discard;
    // the glass bulb: solid by day, bright when lit
    float core = smoothstep(0.34, 0.2, d * (1.0 + vOn * 1.8));
    float halo = exp(-d * d * 6.0) * (1.0 - smoothstep(0.7, 1.0, d));
    vec3 lit = vColour * (core * (0.55 + vGlow * 1.7) + halo * vGlow * 0.85);
    // premultiplied: the bulb covers what is behind it, the halo only adds light
    gl_FragColor = vec4(lit, core * 0.95);
  }
`;

export function createFairyLights(bulbs: Bulb[]): THREE.InstancedMesh {
  const quad = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uNight: sharedUniforms.uNight,
      uBoost: { value: 0 },
      uWave: { value: -100 },
      uWaveAt: { value: new THREE.Vector3(TREE.x, TREE.starY, TREE.z) },
      uPixel: { value: 0.0032 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(quad, material, bulbs.length);
  const bulb = new Float32Array(bulbs.length * 4);
  const tint = new Float32Array(bulbs.length * 4);
  const wake = new Float32Array(bulbs.length);
  const c = new THREE.Color();
  bulbs.forEach((b, i) => {
    bulb.set([...b.p, b.size], i * 4);
    c.set(b.colour);
    tint.set([c.r, c.g, c.b, b.phase], i * 4);
    wake[i] = b.wake;
  });
  quad.setAttribute('iBulb', new THREE.InstancedBufferAttribute(bulb, 4));
  quad.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 4));
  quad.setAttribute('iWake', new THREE.InstancedBufferAttribute(wake, 1));
  // the quads are placed by the shader; the bounding sphere covers every bulb
  const box = new THREE.Box3().setFromArray(bulbs.flatMap((b) => b.p));
  quad.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  quad.boundingSphere.radius += 1;
  mesh.boundingSphere = quad.boundingSphere.clone();
  mesh.name = 'fairy-lights';
  mesh.renderOrder = 7;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
