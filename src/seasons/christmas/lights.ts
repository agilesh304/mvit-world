import * as THREE from 'three';
import type { CampusAnchors } from '../../core/world/anchors';
import type { P3 } from '../../core/world/geo';
import { sharedUniforms } from '../../core/world/materials';
import { FRAME, FRAME_ANGLES, LANTERNS, TREE, framePost, sagAt, strandEnds, treeRadiusAt } from './site';
import { newYearBulbs, type NyBulb } from '../newYear/nyLights';
import { NY_POOLS, SHELL_SLOTS } from '../newYear/sky';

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

const strungBulb = (p: P3, colour: string, size = 0.13, chase = 0): Bulb => ({
  p,
  colour,
  size,
  wake: WAKE[0] + WAKE[1] * Math.min(1, Math.hypot(p[0] - TREE.x, p[1] - TREE.starY, p[2] - TREE.z) / 60),
  phase: chase || Math.random(),
});

/** The Main Block parapet: a festoon from the west nose over the rotunda to the east end, the campus's skyline from the drone. New Year keeps it */
export function roofBulbs(anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>): Bulb[] {
  const out: Bulb[] = [];
  const roof = anchors.MAIN_ROOF_EDGE;
  for (let k = 0; k + 1 < roof.length; k++) {
    const a: P3 = [roof[k][0], roof[k][1] + 0.12, roof[k][2] + 0.25];
    const b: P3 = [roof[k + 1][0], roof[k + 1][1] + 0.12, roof[k + 1][2] + 0.25];
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.8));
    for (let i = 0; i < n; i++) out.push(strungBulb(sagAt([a, b], i / n, 0.35), i % 4 ? WARM : GOLD, 0.16));
  }
  return out;
}

export function fairyBulbs(anchors: Pick<CampusAnchors, 'MAIN_ROOF_EDGE'>): Bulb[] {
  const out: Bulb[] = [];
  const add = (p: P3, colour: string, size = 0.13, chase = 0) => out.push(strungBulb(p, colour, size, chase));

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
  out.push(...roofBulbs(anchors));
  // a halo inside every paper star, so they read as lanterns from across the campus
  for (const l of LANTERNS) out.push({ p: l.at, colour: l.colours[1], size: l.r * 1.3, wake: WAKE[0], phase: 0.25 });
  out.push({ p: [TREE.x, TREE.starY, TREE.z], colour: '#ffe08a', size: 0.9, wake: WAKE[0], phase: 0.25 });
  return out;
}

/**
 * Sparks share the bulbs' draw call: a burst of gold that rises from a point (the star on the tree, a catch), and the two treasures of the
 * instant catch (treasure.ts) drawn in dots. They are quads of no size until their uniforms wake them. iWake tells the kinds apart:
 * 2 burst, 3 star, 4 plum cake; iBulb.xyz is then a direction or a place in the little picture
 */
function sparkBulbs(): Bulb[] {
  const out: Bulb[] = [];
  const add = (p: P3, colour: string, size: number, wake: number) => out.push({ p, colour, size, wake, phase: (out.length * 0.618) % 1 });
  const N = 56;
  for (let i = 0; i < N; i++) {
    // evenly over a ball, a little more up than down
    const y = 1 - (2 * (i + 0.5)) / N;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    add([Math.cos(a) * r * 1.7, y * 1.1 + 0.5, Math.sin(a) * r * 1.7], i % 3 ? GOLD : '#fff0c0', 0.12 + (i % 4) * 0.03, 2);
  }
  const tip = (k: number): [number, number] => {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? 0.15 : 0.36;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let k = 0; k < 10; k++)
    for (const t of [0, 0.5]) {
      const [a, b] = [tip(k), tip(k + 1)];
      add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0], k % 2 ? GOLD : '#ffe08a', 0.15, 3);
    }
  add([0, 0, 0], '#fff0c0', 0.42, 3);
  for (let row = 0; row < 3; row++) for (let i = -2; i <= 2; i++) add([i * 0.13, -0.2 + row * 0.12, 0], (i + row) % 3 ? '#8a4a22' : '#c23a3a', 0.2, 4);
  for (let i = -2; i <= 2; i++) add([i * 0.13, 0.17 - Math.abs(i) * 0.02, 0.01], '#fff6e6', 0.19, 4);
  add([0, 0.3, 0.02], '#ff3d4d', 0.17, 4);
  return out;
}
export const SPARKS: readonly Bulb[] = sparkBulbs();

const VERTEX = /* glsl */ `
  attribute vec4 iBulb;   // xyz, size
  attribute vec4 iTint;   // rgb, phase
  attribute float iWake;
  uniform float uTime;
  uniform float uNight;
  uniform float uBoost;   // 0..1: the tree was tapped, every bulb on
  uniform float uWave;    // time of the tap
  uniform vec3 uWaveAt;
  uniform vec4 uBurst;    // where the sparks fly from, and since when
  uniform vec4 uDrop;     // the treasure in the air: place, and its kind (3 star, 4 cake, 0 none)
  uniform float uPixel;   // smallest size, as a share of the distance, so far bulbs stay a dot
  // New Year (seasons/newYear): x on, y the ring's bulbs still lit in the last minute (-1 outside it), z the ring's midnight flash, w reduced motion
  uniform vec4 uNY;
  uniform vec4 uLantern[${NY_POOLS.lantern.full}];   // released from xyz at w
  uniform vec4 uShell[${SHELL_SLOTS}];      // bursts at xyz at w (the show's slots, then the rockets')
  uniform vec4 uShellLook[${SHELL_SLOTS}];  // rgb, pattern + size / 10
  uniform vec4 uChakkar[${NY_POOLS.chakkar.full}];
  uniform vec4 uPot[${NY_POOLS.pot.full}];
  uniform vec4 uSparkler[${NY_POOLS.sparkler.full}];  // the tip, lit at w (w < 0: out)
  varying vec2 vUv;
  varying vec3 vColour;
  varying float vGlow;
  varying float vOn;
  varying float vKind;
  varying float vRole;
  void main() {
    vUv = position.xy * 2.0;
    vColour = iTint.rgb;
    vKind = 0.0;
    vRole = iTint.a;
    if (iWake > 4.5) {
      float kind = floor(iWake + 0.001);
      int slot = int(floor((iWake - kind) * 100.0 + 0.5));
      vKind = kind;
      float there = uNY.x;
      vec3 at = iBulb.xyz;
      vec2 off = vec2(0.0);
      float size = iBulb.w;
      float least = 0.0;   // smallest size as a share of the distance
      float glow = 1.0;
      if (kind < 5.5) {
        // a wish lantern: eases into its climb, drifts with the campus's one wind, sways (sky.ts lanternAt)
        vec4 L = uLantern[slot];
        float t = uTime - L.w;
        float ease = t - 1.5 * (1.0 - exp(-t / 1.5));
        at = L.xyz + vec3(0.5 * ease + 0.35 * sin(t * 0.9 + L.x), 1.15 * ease, -0.32 * ease + 0.35 * cos(t * 0.7 + L.z));
        there *= step(0.0, t) * (1.0 - step(60.0, t)) * (1.0 - step(90.0, at.y));
        glow = (1.0 - smoothstep(46.0, 60.0, t)) * (1.0 - smoothstep(78.0, 90.0, at.y)) * (0.82 + 0.18 * sin(uTime * 7.0 + L.x * 3.0));
        off = iBulb.xy;
        least = iTint.a < 0.25 ? 0.0055 : iTint.a > 0.75 ? 0.014 : 0.0;
      } else if (kind < 6.5) {
        // a shell of the show or a player's rocket: the trail climbs for 1.5 s, then the burst opens, droops and fades
        vec4 S = uShell[slot];
        vec4 look = uShellLook[slot];
        float pattern = floor(look.w + 0.001);
        float spread = fract(look.w) * 10.0 * (1.0 - 0.3 * uNY.w);
        float since = uTime - S.w;
        float i = floor(iTint.a * ${NY_POOLS.shell.quads}.0 + 0.5);
        if (i < 6.0) {
          float up = since + 1.5;
          float k = i / 6.0;
          there *= step(0.0, up) * (1.0 - step(1.5, up));
          float h = smoothstep(0.0, 1.5, up);
          at = vec3(S.x + 0.25 * sin(up * 9.0), mix(0.6, S.y, h) - k * (1.2 + 1.6 * h), S.z);
          size = 0.42 * (1.0 - k * 0.6);
          vColour = vec3(1.0, 0.82, 0.5);
          glow = 1.0 - k * 0.7;
          least = 0.006;
        } else {
          float life = pattern > 1.5 && pattern < 2.5 ? 3.6 : 2.4;
          there *= step(0.0, since) * (1.0 - step(life, since));
          vec3 dir = iBulb.xyz;
          if (pattern > 0.5 && pattern < 1.5) {
            dir = normalize(vec3(dir.x, 0.06 * dir.y, dir.z) + vec3(0.0, 0.0001, 0.0));
            dir.yz = mat2(cos(0.45), sin(0.45), -sin(0.45), cos(0.45)) * dir.yz;
          }
          float palm = step(2.5, pattern);
          there *= 1.0 - palm * step(0.5, mod(i, 4.0));
          float willow = step(1.5, pattern) * (1.0 - palm);
          float r = spread * (1.0 - exp(-(3.4 - 1.6 * willow) * max(since, 0.0)));
          at = S.xyz + dir * r - vec3(0.0, (0.75 + 0.9 * willow) * since * since, 0.0);
          glow = (1.0 - smoothstep(life * 0.45, life, since)) * (0.75 + 0.25 * sin(uTime * 28.0 + i * 1.7)) * (1.0 - 0.3 * uNY.w);
          vColour = mix(vec3(1.0, 0.97, 0.9), look.rgb, smoothstep(0.0, 0.3, since));
          size = (1.35 + 0.5 * palm) * (1.0 - 0.45 * since / life);
          least = 0.014;
        }
      } else if (kind < 7.5) {
        // a chakkar: spins on the ground and throws its sparks out in arms
        vec4 C = uChakkar[slot];
        float t = uTime - C.w;
        there *= step(0.0, t) * (1.0 - step(6.0, t));
        float ph = fract(t * 2.2 + iTint.a);
        float a = iBulb.x + t * (10.0 + 8.0 * min(1.0, t));
        float d = 0.16 + ph * 0.85 * iBulb.y * 3.0;
        at = C.xyz + vec3(cos(a) * d, iBulb.z + 0.12 * ph, sin(a) * d);
        glow = (1.0 - ph) * smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(5.0, 6.0, t)) * 1.6;
        size = iBulb.w * (1.6 - ph);
        least = 0.004;
      } else if (kind < 8.5) {
        // a flower pot: a fountain of gold about two metres high
        vec4 P = uPot[slot];
        float t = uTime - P.w;
        there *= step(0.0, t) * (1.0 - step(7.0, t));
        float ph = fract(t * 0.8 + iTint.a);
        float tt = ph * 1.4;
        float lift = smoothstep(0.0, 0.8, t) * (1.0 - 0.5 * smoothstep(5.5, 7.0, t));
        at = P.xyz + vec3(iBulb.x * 3.0 * tt, max(0.0, (6.3 * tt - 4.5 * tt * tt) * lift), iBulb.z * 3.0 * tt);
        glow = (1.1 - ph * 0.7) * lift * 1.5;
        size = iBulb.w * (1.3 - ph * 0.6);
        least = 0.004;
      } else if (kind < 9.5) {
        // a sparkler: bright crackle round the tip in the hand
        vec4 K = uSparkler[slot];
        float t = uTime - K.w;
        there *= step(0.0, K.w) * step(0.0, t) * (1.0 - step(45.0, t));
        float ph = fract(uTime * 5.0 + iTint.a * 3.7);
        at = K.xyz + (iTint.a > 0.0 ? iBulb.xyz * 0.32 * ph : vec3(0.0));
        glow = iTint.a > 0.0 ? (1.0 - ph) * 1.8 : 1.3 + 0.3 * sin(uTime * 40.0);
        size = iBulb.w * (iTint.a > 0.0 ? 1.2 - ph : 1.0);
        least = 0.003;
      } else {
        // a plain bulb: the year over the Red Tower's halo, or the countdown ring on it
        float lit = max(smoothstep(0.12, 0.4, uNight), 0.4);
        if (kind < 11.5) {
          glow = lit * (1.1 + 0.25 * sin(uTime * 3.0 - iTint.a * 12.0));
        } else {
          float i = iTint.a * 60.0;
          float counting = step(0.0, uNY.y);
          float burning = step(i + 0.5, uNY.y);
          float on = mix(0.3 + 0.2 * sin(uTime * 2.0 - i * 0.4), burning * 1.3 + 0.08, counting);
          float flash = uNY.z * (0.6 + 0.6 * sin(uTime * 9.0 + i * 0.7));
          glow = max(on * lit, flash);
          vec3 rainbow = vec3(0.6 + 0.4 * sin(i * 0.3), 0.6 + 0.4 * sin(i * 0.3 + 2.1), 0.6 + 0.4 * sin(i * 0.3 + 4.2));
          vColour = mix(mix(vec3(0.9, 0.2, 0.2), iTint.rgb, max(burning, 1.0 - counting)), rainbow, uNY.z);
        }
        vec4 mv = modelViewMatrix * vec4(iBulb.xyz, 1.0);
        vGlow = glow;
        vOn = min(1.0, glow);
        vKind = 0.0;
        mv.xy += position.xy * max(iBulb.w, -mv.z * uPixel) * (1.0 + vOn * 1.8);
        gl_Position = there > 0.5 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
      vec4 mv = modelViewMatrix * vec4(at, 1.0);
      mv.xy += off + position.xy * max(size, -mv.z * least);
      vGlow = glow;
      vOn = 1.0;
      gl_Position = there > 0.5 && glow > 0.002 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (iWake > 1.5) {
      float there;
      vec4 at;
      if (iWake < 2.5) {
        float since = uTime - uBurst.w;
        there = step(0.0, since) * (1.0 - smoothstep(1.3, 2.8, since));
        at = modelViewMatrix * vec4(uBurst.xyz + iBulb.xyz * (1.0 - exp(-2.4 * max(since, 0.0))) + vec3(0.0, 0.75 * since, 0.0), 1.0);
      } else {
        there = step(abs(iWake - uDrop.w), 0.5);
        float sway = 0.22 * sin(uTime * 1.7);
        at = modelViewMatrix * vec4(uDrop.xyz, 1.0);
        at.xy += mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * iBulb.xy * 1.25;
        at.z += iBulb.z;
      }
      vOn = there * (iWake > 3.5 ? 0.25 : 0.8);
      vGlow = there * (iWake > 3.5 ? 0.3 : 0.85 + 0.35 * sin(uTime * 6.0 + iTint.a * 6.2832));
      at.xy += position.xy * iBulb.w * there * (iWake > 3.5 ? 1.5 : 2.0);
      gl_Position = there > 0.0 ? projectionMatrix * at : vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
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
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColour;
  varying float vGlow;
  varying float vOn;
  varying float vKind;
  varying float vRole;
  void main() {
    if (vKind > 4.5) {
      // New Year: a wish lantern's paper, or light that only adds (sparks, flames, glows)
      if (vKind < 5.5 && vRole < 0.25) {
        // a sky lantern: a paper bag a little wider at the top, lit from the flame below
        float w = 0.5 + 0.12 * vUv.y;
        float edge = max(abs(vUv.x) / w, abs(vUv.y + 0.05) / 0.92);
        if (edge > 1.0) discard;
        float warm = 1.0 - (vUv.y + 1.0) * 0.32;
        vec3 paper = vColour * (0.55 + 1.35 * warm) * vGlow + vec3(0.25, 0.08, 0.0) * smoothstep(0.85, 1.0, edge);
        gl_FragColor = vec4(paper, 0.9 * min(1.0, vGlow + 0.2));
        return;
      }
      float r = length(vUv);
      if (r > 1.0) discard;
      float core = smoothstep(0.42, 0.0, r);
      float halo = exp(-r * r * 5.0) * (1.0 - smoothstep(0.65, 1.0, r));
      gl_FragColor = vec4(vColour * (core * 1.25 + halo * 0.7) * vGlow, 0.0);
      return;
    }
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

/**
 * While New Year is on its effects fly over the whole campus core (shows up to y 44 and lanterns to y 90), so the mesh is culled against
 * this sphere instead of the bulbs' own (seasons/newYear/NewYearLayer.tsx swaps them; `userData.strungSphere` keeps the bulbs')
 */
export const NEW_YEAR_SPHERE = new THREE.Sphere(new THREE.Vector3(8, 40, 4), 150);

export interface FairyOptions {
  /** Fast: only New Year's Fast slots are drawn (`mesh.count` stops before Full's extras) */
  fast?: boolean;
  /** the year New Year's bulbs spell; leave it out and the mesh holds no New Year instances at all */
  year?: number;
}

const v4 = (n: number) => Array.from({ length: n }, () => new THREE.Vector4(0, -100, 0, -1e4));

export function createFairyLights(strung: Bulb[], options: FairyOptions = {}): THREE.InstancedMesh {
  const ny = options.year ? newYearBulbs(options.year) : { fast: [] as NyBulb[], extra: [] as NyBulb[] };
  const bulbs: Bulb[] = [...strung, ...SPARKS, ...ny.fast, ...ny.extra];
  const quad = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uNight: sharedUniforms.uNight,
      uBoost: { value: 0 },
      uWave: { value: -100 },
      uWaveAt: { value: new THREE.Vector3(TREE.x, TREE.starY, TREE.z) },
      uBurst: { value: new THREE.Vector4(TREE.x, TREE.starY, TREE.z, -100) },
      uDrop: { value: new THREE.Vector4(TREE.x, 3, TREE.z, 0) },
      uPixel: { value: 0.0032 },
      uNY: { value: new THREE.Vector4(0, -1, 0, 0) },
      uLantern: { value: v4(NY_POOLS.lantern.full) },
      uShell: { value: v4(SHELL_SLOTS) },
      uShellLook: { value: v4(SHELL_SLOTS).map((v) => v.set(1, 1, 1, 0)) },
      uChakkar: { value: v4(NY_POOLS.chakkar.full) },
      uPot: { value: v4(NY_POOLS.pot.full) },
      uSparkler: { value: v4(NY_POOLS.sparkler.full) },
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
  const box = new THREE.Box3().setFromArray(strung.flatMap((b) => b.p));
  quad.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  quad.boundingSphere.radius += 1;
  mesh.boundingSphere = quad.boundingSphere.clone();
  mesh.userData.strungSphere = mesh.boundingSphere.clone();
  mesh.userData.newYear = { fast: ny.fast.length, extra: ny.extra.length, year: options.year ?? 0 };
  if (options.fast) mesh.count = bulbs.length - ny.extra.length;
  mesh.name = 'fairy-lights';
  mesh.renderOrder = 7;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
