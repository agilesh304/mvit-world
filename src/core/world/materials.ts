import * as THREE from 'three';
import type { WorldPalette } from './palette';
import { SURF } from './geo';
import { LAYOUT, floorY, units } from './build/mainBlock/footprint';
import { FINISH, LOBBY_LIGHT } from './build/mainBlock/lobbyPlan';
import { HANGING_FRAME, HANGING_GLSL, LOBBY_GLSL } from './lobbyShade';
import { COLLEGE } from './south/avenue';
import { CINE } from '../../teaser/cine';
import { roofUv } from '../weather/roofs';
import { STONES, SURFACE_LAYERS, SURFACE_TILE_METRES, getFoliageAtlas, getLobbyMap, getNoiseTexture, getRailingTexture, getSurfaceArray } from './surfaces';

/**
 * Uniforms shared by every campus shader. One object, so a palette change or the clock updates all materials at once.
 */
export const sharedUniforms = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  /** direction towards the sun (or moon), world space */
  uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
  uSunColor: { value: new THREE.Color('#ffffff') },
  uSunDisc: { value: new THREE.Color('#ffffff') },
  uSkyTop: { value: new THREE.Color('#4c96d6') },
  uSkyHorizon: { value: new THREE.Color('#dfeef8') },
  uSkyLight: { value: new THREE.Color('#ffffff') },
  /** a lit window's lamp: one warm colour at every hour; which windows are lit is `uWindowWake` */
  uWindowGlow: { value: new THREE.Color('#000000') },
  /** 0..1, the evening switching the campus's windows on one by one (`WorldPalette.windowWake`) */
  uWindowWake: { value: 0 },
  /** 1 the night's own stars; New Year turns them down while its fireworks are up, so a burst is never lost among them */
  uStars: { value: 1 },
  /** the blue hour's warm band low over the sunset side, colour times strength */
  uAfterglow: { value: new THREE.Color('#000000') },
  uLampGlow: { value: new THREE.Color('#000000') },
  /** strength of the warm haze around the sun */
  uHaze: { value: 0.2 },
  uCloud: { value: 0.5 },
  /** low-lying haze, the film's look only (`WorldPalette.lowAir`) */
  uLowAir: { value: 0 },
  /** the weather (core/weather): how wet the ground is, 0 dry .. 1; how hard it rains; a storm's far flash behind the clouds */
  uWet: { value: 0 },
  uRain: { value: 0 },
  uFlash: { value: 0 },
  /** how high the topmost surface stands over every spot of the campus (weather/roofs.ts), once it has rained */
  uRoof: { value: null as THREE.Texture | null },
  uNoise: { value: null as THREE.Texture | null },
  /** the main block's lobby, its light seen from above (mainBlock/lobbyLight.ts) */
  uLobbyMap: { value: null as THREE.Texture | null },
};

/** The warm white of a lit room seen from outside, as the palette's night windows */
const WINDOW_LAMP = '#ffc873';

export function applyPaletteToUniforms(p: WorldPalette): void {
  const u = sharedUniforms;
  u.uNoise.value = getNoiseTexture();
  u.uLobbyMap.value = getLobbyMap();
  u.uNight.value = p.nightFactor;
  u.uSunDir.value.set(...p.sunPosition).normalize();
  u.uSunColor.value.set(p.sunColor).multiplyScalar(p.sunIntensity);
  u.uSunDisc.value.set(p.sunColor);
  u.uSkyTop.value.set(p.skyTop);
  u.uSkyHorizon.value.set(p.skyHorizon);
  u.uSkyLight.value.set(p.hemiSky).multiplyScalar(p.hemiIntensity);
  u.uWindowGlow.value.set(WINDOW_LAMP).multiplyScalar(1.1);
  u.uWindowWake.value = p.windowWake;
  u.uAfterglow.value.set(p.afterglow);
  u.uLampGlow.value.set(p.lampBulbEmissive).multiplyScalar(p.lampBulbIntensity);
  u.uHaze.value = p.haze;
  u.uCloud.value = p.cloudCover;
  u.uLowAir.value = p.lowAir;
  u.uWet.value = p.wet;
  u.uRain.value = p.rain;
}

/** The windows' wake alone (palette.ts `windowWakeAt`), for the live clock between palette builds */
export function setWindowWake(wake: number): void {
  sharedUniforms.uWindowWake.value = wake;
}

/**
 * Smooth's shadow lookup: four hardware-filtered taps (each a 2 x 2 bilinear compare) on a fixed square half the shadow radius out, in
 * place of three's five Vogel-disk taps, each with its own sqrt, sin and cos, plus a per-pixel noise rotation, on every shadowed pixel.
 * The trigonometry is what a phone pays for; one tap alone showed the texels' staircase on the far road. `null` when three's chunk no
 * longer has the five taps (verify fails then): the stock lookup stays
 */
export const SMOOTH_SHADOW: string | null = (() => {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const five = /shadow = \(\s*texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( 0[\s\S]*?\) \* 0\.2;/;
  const four = `vec2 q = radius * 0.5;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vec2( -q.x, -q.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( q.x, -q.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( -q.x, q.y ), shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vec2( q.x, q.y ), shadowCoord.z ) )
				) * 0.25;`;
  return five.test(chunk) ? chunk.replace(five, four) : null;
})();
const smoothShadow = (fragmentShader: string): string =>
  SMOOTH_SHADOW ? fragmentShader.replace('#include <shadowmap_pars_fragment>', SMOOTH_SHADOW) : fragmentShader;

const COMMON_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyLight;
  uniform float uHaze;
  uniform sampler2D uNoise;
  float cHash(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1030));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.y * 43.37);
  }
  /** Cheap analytic sky for glass and water: gradient plus a little cloud. Works without an environment map */
  vec3 skyReflection(vec3 r) {
    float up = clamp(r.y, 0.0, 1.0);
    vec3 c = mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.65, up));
    float cloud = smoothstep(0.5, 0.78, texture(uNoise, r.xz / (up + 0.25) * 0.16).r) * smoothstep(0.02, 0.3, up);
    c = mix(c, mix(uSkyHorizon, vec3(1.0), 0.5) * (1.0 - uNight * 0.8), cloud * 0.55);
    return mix(c, uSkyHorizon * vec3(0.30, 0.31, 0.27), smoothstep(0.02, -0.12, r.y));
  }
`;

/** Exponential fog with a warm glow towards the sun; SkyMaterial applies the same factor, so the horizon has no seam */
const HAZE_GLSL = /* glsl */ `
  ${CINE ? 'uniform float uLowAir;' : ''}
  vec3 applyHaze(vec3 fogCol, vec3 dir) {
    float s = pow(max(dot(dir, uSunDir), 0.0), 5.0);
    return fogCol * (1.0 + vec3(1.0, 0.62, 0.28) * s * uHaze);
  }
`;
/**
 * Low air, the films' look only (`?cine=1`): denser near the ground, taken along the ray at its mean height, so far blocks fade from the
 * feet up and aerials stay clear. The game never compiles it (its `lowAir` is 0): two exp on every fogged pixel for nothing
 */
const LOW_AIR_GLSL = CINE
  ? /* glsl */ `
    float airY = max(0.5 * (vSWorld.y + cameraPosition.y), 0.0);
    campusFog = max(campusFog, uLowAir * (1.0 - exp(-vFogDepth * 0.0065 * exp(-airY / 16.0))));`
  : '';
const FOG_GLSL = /* glsl */ `
  #ifdef USE_FOG
    float campusFog = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    ${LOW_AIR_GLSL}
    gl_FragColor.rgb = mix(gl_FragColor.rgb, applyHaze(fogColor, normalize(vSWorld - cameraPosition)), campusFog);
  #endif
`;

const SURFACE_VERTEX_PARS = /* glsl */ `
  attribute vec2 surf;
  varying vec2 vSUv;
  varying vec3 vSWorld;
  varying vec3 vSWorldView;
  varying vec3 vSNormal;
  flat varying float vSurf;
  flat varying float vSeed;
`;

/** The texture array with its tiles' sizes, and an antialiased line: for the surface shader and the lobby's floor */
const ARRAY_GLSL = /* glsl */ `
  uniform sampler2DArray uSurfArray;
  const float S_TILE[${SURFACE_LAYERS}] = float[${SURFACE_LAYERS}](${SURFACE_TILE_METRES.map((v) => v.toFixed(2)).join(', ')});
  float aaLine(float d, float halfWidth, float fw) {
    return 1.0 - smoothstep(halfWidth - fw * 0.5, halfWidth + fw * 1.1, d);
  }
`;

const SURFACE_VARYINGS = /* glsl */ `
  precision highp sampler2DArray;
  varying vec2 vSUv;
  varying vec3 vSWorld;
  varying vec3 vSWorldView;
  varying vec3 vSNormal;
  flat varying float vSurf;
  flat varying float vSeed;
`;
const SURFACE_VERTEX = /* glsl */ `#include <begin_vertex>
      vSUv = uv;
      vSurf = surf.x;
      vSeed = surf.y;
      vSWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vSWorldView = (viewMatrix * vec4(vSWorld, 1.0)).xyz;
      vSNormal = mat3(modelMatrix) * normal;`;

/**
 * The camera this near the main block's doors (campus units) sees the lobby shaded in full through the glass, and after dark its light on the
 * porch, which fades out over the last eight. From further off the lobby is a lit box behind the glass
 */
export const LOBBY_REACH = 42;

/**
 * What a surface material is for. One shader wore every surface on campus, and every pixel paid for all of it: a phone's GPU sets aside registers
 * for the whole program, whichever branch a pixel takes, so a road at the gazebo paid for the lobby's lamps and terrazzo.
 * - `ground`: only what lies on the ground (`SURF_GROUND`): no windows, facades, panels or lamps. `groundGlow`: with the lobby's light on it
 * - `road`: the same and the highway's own three (slabs, painted stripes, house fronts), which nothing on campus wears
 * - `campus`: every surface, the lobby behind its glass plainly lit
 * - `porch`: with the lobby's light falling out over it as well
 * - `block`: with the lobby's shell in full (`LOBBY_SHELL`), the dearest of them by far, to draw and to compile
 */
export type SurfaceUse = 'campus' | 'porch' | 'block' | 'ground' | 'groundGlow' | 'road';
const SURFACE_DEFINES: Record<SurfaceUse, readonly string[]> = {
  campus: [], porch: ['LOBBY_GLOW'], block: ['LOBBY_GLOW', 'LOBBY_SHELL'], ground: ['SURF_GROUND'], groundGlow: ['SURF_GROUND', 'LOBBY_GLOW'], road: ['SURF_GROUND', 'SURF_ROAD'],
};
/** Every surface the `ground` materials draw: verify holds the ground chunk to it */
export const GROUND_SURFACES: readonly number[] = [SURF.PAINT, SURF.PLASTER, SURF.GRASS, SURF.ASPHALT, SURF.CONCRETE, SURF.BRICK, SURF.PAVER, SURF.LEAF, SURF.EARTH, SURF.GLOSS];
/** And what the highway's may */
export const ROAD_SURFACES: readonly number[] = [...GROUND_SURFACES, SURF.SLAB, SURF.STRIPE, SURF.HOUSE];

const SURFACE_FRAGMENT_PARS = /* glsl */ `
  ${SURFACE_VARYINGS}
  uniform vec3 uWindowGlow;
  uniform float uWindowWake;
  uniform vec3 uLampGlow;
  uniform float uWet;
  uniform float uRain;
  uniform sampler2D uRoof;
  ${COMMON_GLSL}
  ${HAZE_GLSL}
  ${ARRAY_GLSL}
  float sRough;
  float sBump;
  float sHeight;
  float sGlass;
  float sOcc;
  vec3 sEmissive;
  vec3 sTilt;
  float sLeafy;
  float sPool;
  float sMirror; // how much of the sky a wet floor shows seen flat: blocks and trees stand in the rest of it

  /** Rings of drops on standing water: the slope of the surface at this spot */
  vec2 dropRings(vec2 p) {
    vec2 cell = floor(p);
    vec2 o = vec2(cHash(cell + 1.7), cHash(cell + 8.3)) * 0.6 + 0.2;
    vec2 d = fract(p) - o;
    float r = length(d);
    float k = fract(uTime * (0.8 + 0.5 * o.x) + o.y * 7.0);
    return d / max(r, 0.01) * sin((r - k * 0.45) * 42.0) * smoothstep(0.1, 0.0, abs(r - k * 0.45)) * (1.0 - k);
  }
  /** Rain on the ground: under open sky it darkens what soaks it up, lies as a film on what does not, and stands in the hollows */
  void soak(inout vec3 col, int sid) {
    vec3 n = normalize(vSNormal);
    float up = smoothstep(0.7, 0.96, n.y);
    float roof = texture(uRoof, ${roofUv('vSWorld.xz')}).r;
    float wet = uWet * (1.0 - smoothstep(0.3, 1.0, roof - vSWorld.y));
    bool soft = sid == ${SURF.GRASS} || sid == ${SURF.LEAF};
    col *= 1.0 - wet * (soft ? 0.16 : mix(0.1, sid == ${SURF.GLOSS} ? 0.14 : 0.46, up));
    if (soft || up * wet < 0.02) return;
    vec2 at = texture(uNoise, vSWorld.xz * 0.031 + 0.21).rb;
    float hollow = at.x * 0.7 + at.y * 0.45 - sHeight * 0.1;
    sPool = smoothstep(0.62 - 0.1 * wet, 0.7 - 0.08 * wet, hollow) * up * smoothstep(0.3, 0.7, wet);
    col *= 1.0 - 0.38 * sPool;
    sGlass = max(sGlass, up * wet * mix(sid == ${SURF.EARTH} ? 0.006 : 0.013, 0.08, sPool));
    sRough = mix(sRough, mix(0.42, 0.07, sPool), up * wet);
    sMirror = mix(1.0, mix(0.34, 0.6, sPool), up * wet);
    sBump *= 1.0 - 0.92 * sPool;
    sTilt = vec3(0.0);
    if (uRain > 0.0) {
      float near = smoothstep(16.0, 5.0, distance(vSWorld, cameraPosition));
      if (near > 0.0 && sPool > 0.05) {
        vec2 ring = dropRings(vSWorld.xz * 2.6);
  #ifdef SURF_HIGH
        ring += dropRings(vSWorld.xz * 3.7 + 5.0);
  #endif
        sTilt.xz = ring * 0.1 * near * sPool * (0.4 + 0.6 * uRain);
      }
    }
    // the lamps along the ways, drawn out in the water after dark
    sEmissive += vec3(1.0, 0.68, 0.36) * uNight * sPool * 0.05;
  }

  #ifndef SURF_GROUND
  /**
   * A room's light by the evening's progress (uWindowWake): each room id switches on at its own moment, its tube blinking a few times
   * first, and off again in the same order at dawn
   */
  float wakeLight(float id) {
    float at = pow(cHash(vec2(id, 7.31)), 1.7) * 0.95; // most rooms early in the evening, a tail still switching on at eight
    float k = clamp((uWindowWake - at) / 0.012, 0.0, 1.0);
  #ifdef SURF_HIGH
    if (k >= 1.0) return 1.0;
    if (k <= 0.0) return 0.0;
    float blink = step(0.45, fract(sin(floor(uTime * 14.0) * 12.9898 + id * 78.233) * 43758.5453));
    return blink * (0.45 + 0.55 * k);
  #else
    return k; // Smooth: the room fades up over its minute, no blink
  #endif
  }

  /** Recessed sliding window: four-pane slider, curtains, white transom, dark ventilator strip above */
  void shadeWindow(inout vec3 col) {
    float u = vSUv.x;
    float v = vSUv.y;
    float fw = fwidth(u);
    float fv = fwidth(v);
    float pu = u / 0.66;
    float cell = floor(pu);
    float edge = min(fract(pu), 1.0 - fract(pu)) * 0.66;
    float bars = aaLine(edge, 0.028, fw) * (1.0 - 0.75 * smoothstep(0.12, 0.6, fw));
    float transom = smoothstep(0.685 - fv, 0.685 + fv, v) * (1.0 - smoothstep(0.765 - fv, 0.765 + fv, v));
    float vent = step(0.725, v);
    float room = cHash(vec2(vSeed, floor(cell / 4.0)));
    float curt = cHash(vec2(vSeed * 1.7 + 3.0, floor(cell * 0.5)));
    float closed = step(0.42, curt) * (1.0 - vent);
    float folds = 0.82 + 0.18 * sin(u * 34.0 + curt * 20.0) * (1.0 - smoothstep(0.03, 0.12, fw));
    vec3 cloth = mix(vec3(0.42, 0.36, 0.27), vec3(0.30, 0.07, 0.07), step(0.74, curt));
    cloth = mix(cloth, vec3(0.34, 0.38, 0.42), step(0.88, curt));
    vec3 inside = mix(vec3(0.022, 0.026, 0.030), cloth * folds * (0.35 + 0.3 * v), closed);
    inside *= 1.0 - 0.55 * smoothstep(0.45, 0.68, v) * (1.0 - vent); // shade under the transom
    vec3 frame = vec3(0.40, 0.42, 0.43);
    col = mix(inside, frame, bars);
    col = mix(col, vec3(0.74, 0.73, 0.69), transom);
    sGlass = (1.0 - bars) * (1.0 - transom) * 0.075;
    sRough = mix(0.14, 0.8, max(bars, transom));
    sTilt = (vec3(cHash(vec2(cell, vSeed)), cHash(vec2(vSeed, cell)), 0.5) - 0.5) * 0.05;
    float lit = step(0.22, room);
    sEmissive = uWindowGlow * lit * wakeLight(vSeed * 13.1 + floor(cell / 4.0)) * (1.0 - bars) * (1.0 - transom) * (0.35 + 0.5 * v) * mix(1.0, 0.8, closed) * mix(0.8, 1.15, curt);
  }

  #ifdef LOBBY_SHELL
  ${LOBBY_GLSL}
  #endif

  /** Curtain wall: tall reflective panes, slightly out of plane so the sky breaks up between them. White = clear dark glass, else its own tint */
  void shadeCurtain(inout vec3 col) {
    vec2 size = vec2(0.92, 2.75);
    vec2 p = vSUv / size;
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 fw = fwidth(vSUv);
    vec2 e = min(f, 1.0 - f) * size;
    float bars = aaLine(e.x, 0.026, fw.x) * (1.0 - 0.6 * smoothstep(0.15, 0.7, fw.x));
    bars = max(bars, aaLine(abs(f.y - 0.36) * size.y, 0.022, fw.y) * 0.8);
    float h = cHash(cell + vSeed);
    vec3 inside = mix(vec3(0.010, 0.015, 0.018), vec3(0.036, 0.046, 0.050), smoothstep(0.0, 0.36, f.y) * h);
    inside = mix(inside, vec3(0.17, 0.12, 0.03), step(0.9, cHash(cell * 1.7 + 5.0)) * 0.6); // yellow lobby wall behind some panes
    float own = 1.0 - step(2.9, col.r + col.g + col.b);
    float dyed = smoothstep(0.34, 0.5, col.b - col.r); // the hospital's and the college's strong blue: its own colour more than the sky's
    inside = mix(inside, col * mix(0.32 + 0.4 * h, 0.72 + 0.28 * h, dyed) * mix(1.2, 0.7, f.y), own);
    col = mix(inside, mix(vec3(0.10, 0.12, 0.13), col * 0.3, dyed), bars);
    sGlass = (1.0 - bars) * mix(mix(0.17, 0.25, own), 0.09, dyed);
    sRough = mix(0.08, 0.5, bars);
    sTilt = (vec3(h, cHash(cell.yx + 9.0), cHash(cell + 4.0)) - 0.5) * 0.06;
    float floorLit = step(0.35, cHash(vec2(cell.y, 3.0)));
    sEmissive = uWindowGlow * wakeLight(vSeed * 5.3 + cell.y * 1.7 + 40.0) * (1.0 - bars) * (0.22 + 0.5 * floorLit * smoothstep(1.0, 0.3, f.y)) * (0.75 + 0.5 * h);
  }

  void shadeSolar(inout vec3 col) {
    float fw = fwidth(vSUv.x);
    float mu = fract(vSUv.x);
    float mv = fract(vSUv.y * 2.0);
    float frame = max(aaLine(min(mu, 1.0 - mu), 0.030, fw), aaLine(min(mv, 1.0 - mv), 0.034, fwidth(vSUv.y) * 2.0));
    float grid = aaLine(min(fract(mu * 6.0), 1.0 - fract(mu * 6.0)) / 6.0, 0.006, fw);
    grid = max(grid, aaLine(min(fract(mv * 4.0), 1.0 - fract(mv * 4.0)) / 4.0, 0.008, fwidth(vSUv.y) * 2.0));
    grid *= 1.0 - smoothstep(0.02, 0.1, fw);
    float h = cHash(floor(vec2(vSUv.x, vSUv.y * 2.0)) + vSeed);
    col = mix(vec3(0.010, 0.026, 0.072), vec3(0.016, 0.042, 0.105), h);
    col = mix(col, vec3(0.16, 0.22, 0.30), grid * 0.5);
    col = mix(col, vec3(0.50, 0.53, 0.56), frame * (1.0 - 0.5 * smoothstep(0.1, 0.4, fw)));
    sGlass = 0.085 * (1.0 - frame);
    sRough = 0.24;
  }

  /** Whole neighbour facade from two triangles: storeys, windows, sunshades and accent fins */
  void shadeFacade(inout vec3 col, vec3 grime) {
    float u = vSUv.x;
    float v = vSUv.y;
    float fw = fwidth(u);
    float fv = fwidth(v);
    vec3 accent = vec3(floor(vSeed / 65536.0), mod(floor(vSeed / 256.0), 256.0), mod(vSeed, 256.0)) / 255.0;
    accent *= accent;
    const float BAY = 3.1;
    const float ST = 2.75;
    vec2 cell = floor(vec2(u / BAY, v / ST));
    vec2 f = vec2(fract(u / BAY) * BAY, fract(v / ST) * ST);
    vec3 wall = col * grime;
    float fin = aaLine(min(f.x, BAY - f.x), 0.2, fw);
    wall = mix(wall, accent * grime, fin * step(0.5, fract(cell.x * 0.5)) * 0.9);
    float shade = smoothstep(2.0 - fv, 2.0 + fv, f.y) * (1.0 - smoothstep(2.14 - fv, 2.14 + fv, f.y)) * step(0.32, f.x) * step(f.x, BAY - 0.32);
    vec2 hw = vec2(0.92, 0.56);
    vec2 d = abs(f - vec2(BAY * 0.5, 1.4)) - hw;
    float win = (1.0 - smoothstep(-fw, fw, d.x)) * (1.0 - smoothstep(-fv, fv, d.y));
    float mull = aaLine(abs(f.x - BAY * 0.5), 0.03, fw);
    float under = smoothstep(1.55, 1.96, f.y) * win; // sunshade shadow on the glass
    float h = cHash(cell + floor(vSWorld.xz * 0.05 + 0.5));
    vec3 glass = mix(vec3(0.035, 0.045, 0.055), vec3(0.16, 0.14, 0.11), step(0.55, h) * 0.8) * (1.0 - under * 0.6);
    glass = mix(glass, vec3(0.5), mull * 0.7 * (1.0 - smoothstep(0.1, 0.5, fw)));
    col = mix(wall * (1.0 - 0.28 * smoothstep(1.7, 1.99, f.y) * (1.0 - smoothstep(1.99, 2.01, f.y)) * (1.0 - win)), wall * 1.04, shade);
    col = mix(col, glass, win);
    sGlass = win * 0.07 * (1.0 - smoothstep(0.4, 1.5, fw));
    sRough = mix(0.88, 0.2, win);
    sEmissive = uWindowGlow * win * step(0.15, h) * wakeLight(h * 131.0 + vSeed * 0.0001) * (0.55 + 0.4 * h);
  }

  #endif

  /** Patchwork farmland outside the campus, as seen from the drone: paddy, ploughed earth, dry straw */
  vec3 farmland(vec3 grass, vec2 w) {
    vec2 q = mat2(0.96, -0.28, 0.28, 0.96) * w;
    vec2 cell = floor(q / vec2(62.0, 41.0));
    q.x += (cHash(vec2(cell.y, 2.0)) - 0.5) * 30.0;
    cell = floor(q / vec2(62.0, 41.0));
    vec2 f = fract(q / vec2(62.0, 41.0));
    float h = cHash(cell + 11.0);
    vec3 c = h < 0.36 ? vec3(0.17, 0.30, 0.07) : h < 0.56 ? vec3(0.33, 0.26, 0.15) : h < 0.74 ? vec3(0.39, 0.34, 0.19) : vec3(0.12, 0.20, 0.06);
    float furrow = 0.94 + 0.06 * sin(q.y * 3.0) * (1.0 - smoothstep(0.2, 1.0, fwidth(q.y)));
    float bund = smoothstep(0.0, 0.03, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    float out1 = smoothstep(0.0, 26.0, max(max(-96.0 - w.x, w.x - 122.0), max(-206.0 - w.y, w.y - 212.0))); // south of the campus it begins behind the village
    return mix(grass, mix(grass * 0.7, c * furrow, bund), out1 * 0.85);
  }

  #ifndef SURF_GROUND
  /** Segmental fan cobbles: overlapping half discs, each split into three arcs of small stones */
  void shadeFan(inout vec3 col, vec3 detail) {
    vec2 p = vSUv / 1.25;
    float fw = max(fwidth(p.x), fwidth(p.y));
    float row = floor(p.y * 2.0);
    float y = p.y * 2.0 - row; // 0..1 inside a half-radius row
    float x = p.x + 0.5 * mod(row, 2.0);
    vec2 c = vec2(fract(x) - 0.5, y * 0.5);
    float id = floor(x);
    if (length(c) > 0.5) { // the fan of the row below shows through
      row -= 1.0;
      x = p.x + 0.5 * mod(row, 2.0);
      c = vec2(fract(x) - 0.5, y * 0.5 + 0.5);
      id = floor(x);
    }
    float r = length(c) * 8.0; // four arcs of stones per fan
    float arc = floor(r);
    float n = 2.0 + arc * 2.0;
    float a = atan(c.x, c.y) / 3.1416 * n;
    float joint = max(aaLine(min(fract(r), 1.0 - fract(r)) / 8.0, 0.011, fw), aaLine(min(fract(a), 1.0 - fract(a)) / n * 0.39 * r, 0.009, fw));
    joint *= 1.0 - smoothstep(0.03, 0.14, fw);
    float tone = cHash(vec2(id * 7.0 + floor(a), row * 5.0 + arc)) - 0.5;
    col *= detail * (1.0 + tone * 0.2 * (1.0 - smoothstep(0.05, 0.2, fw)));
    col = mix(col, col * 0.5, joint * 0.85);
  }

  #endif

  #ifdef SURF_ROAD
  /** Concrete laid slab by slab, some a shade off, dark where the tyres run and where oil drips, now and then a square of tar */
  void shadeSlab(inout vec3 col, vec3 detail, vec4 macro) {
    float fw = fwidth(vSUv.x) + 1e-4;
    float fv = fwidth(vSUv.y) + 1e-4;
    vec2 cell = vec2(step(0.0, vSUv.x), floor(vSUv.y / 4.6));
    float h = cHash(cell + 3.0);
    col *= detail * (0.86 + 0.24 * macro.r) * (0.955 + 0.09 * h);
    float lane = abs(abs(vSUv.x) - 1.36);
    float worn = exp(-pow((lane - 0.56) / 0.22, 2.0)) * 0.15 + exp(-pow(lane / 0.2, 2.0)) * 0.1;
    col *= 1.0 - worn * (0.55 + 0.9 * macro.g);
    float patchy = step(0.982, h) * (1.0 - smoothstep(0.93 - fw, 0.95 + fw, lane)) * (1.0 - smoothstep(1.66 - fv, 1.68 + fv, abs(fract(vSUv.y / 4.6) - 0.5) * 4.6));
    col = mix(col, vec3(0.075, 0.075, 0.08) * detail, patchy * 0.8);
    float along = abs(fract(vSUv.y / 4.6 + 0.5) - 0.5) * 4.6;
    float joint = max(aaLine(along, 0.022, fv) * (1.0 - smoothstep(0.12, 0.6, fv)), aaLine(abs(vSUv.x), 0.018, fw) * (1.0 - smoothstep(0.06, 0.3, fw)));
    col *= 1.0 - 0.34 * joint;
  }
  /** The village road's tar (SLAB, seed 1): u off its middle, v along it. Wheels have polished two tracks a side, oil has dripped between them, holes were filled in darker, sand lies in from the edges, the lines are half worn away */
  void shadeTar(inout vec3 col, vec3 detail, vec4 macro) {
    float u = vSUv.x;
    float v = vSUv.y;
    float fw = fwidth(u) + 1e-4;
    float fv = fwidth(v) + 1e-4;
    vec4 rough = texture(uNoise, vec2(u * 0.11, v * 0.037));
    col *= detail * (0.74 + 0.5 * macro.r);
    float lane = abs(abs(u) - 1.5);
    col *= 1.0 - 0.2 * exp(-pow((lane - 0.6) / 0.25, 2.0)) - 0.13 * exp(-pow(lane / 0.2, 2.0));
    vec2 cell = vec2(step(0.0, u), floor(v / 7.0));
    float h = cHash(cell + 11.0);
    vec2 size = vec2(0.35 + 0.5 * cHash(cell + 5.0), 0.5 + 1.5 * cHash(cell + 7.0));
    vec2 d = abs(vec2(abs(u) - 0.9 - 1.0 * cHash(cell + 2.0), fract(v / 7.0) * 7.0 - 3.5) + (rough.rg - 0.5) * 0.16) - size;
    float hole = step(0.55, h) * (1.0 - smoothstep(-fw, fw, d.x)) * (1.0 - smoothstep(-fv, fv, d.y));
    col = mix(col, vec3(0.05, 0.051, 0.055) * detail, hole * 0.72);
    float seen = 1.0 - smoothstep(0.02, 0.09, fw);
    float crack = (1.0 - smoothstep(0.0, 0.012 + fw * 0.25, abs(texture(uNoise, vec2(u * 0.3, v * 0.1)).g - 0.52))) * smoothstep(0.56, 0.7, texture(uNoise, vec2(u * 0.05 + 0.3, v * 0.021)).b);
    col *= 1.0 - 0.36 * crack * seen;
    float line = max(aaLine(abs(abs(u) - 2.72), 0.055, fw), aaLine(abs(u), 0.06, fw) * step(fract(v / 6.0), 0.4));
    col = mix(col, vec3(0.7, 0.69, 0.64) * detail, line * (0.4 + 0.6 * smoothstep(0.36, 0.56, rough.b)) * (1.0 - hole));
    float sand = smoothstep(2.62, 3.3, abs(u) + (rough.r - 0.5) * 1.5 + (macro.g - 0.5) * 0.5);
    col = mix(col, vec3(0.42, 0.33, 0.21) * detail, sand * 0.9);
  }
  /**
   * Beside the highway in a village (SLAB, seed 2). Under 8, u is how far off the slabs: a tar shoulder, broken along its edge into gravel. Over it, 20 less how
   * far it is to the shops' footpath: a paved strip to park on before them, and between the two rough grass with the earth worn through where people cross
   */
  void shadeShoulder(inout vec3 col, vec3 detail, vec4 macro) {
    float u = vSUv.x;
    float v = vSUv.y;
    vec4 rough = texture(uNoise, vSWorld.xz * 0.043);
    vec4 fine = texture(uNoise, vSWorld.xz * 0.21);
    vec3 earth = vec3(0.35, 0.275, 0.18) * detail * (0.8 + 0.4 * macro.r);
    vec3 grass = mix(vec3(0.115, 0.17, 0.05), vec3(0.2, 0.235, 0.085), rough.g) * detail * (0.75 + 0.5 * fine.r);
    vec3 rest = mix(earth, grass, smoothstep(0.36, 0.52, rough.r + (fine.g - 0.5) * 0.35 + 0.06));
    if (u < 8.0) {
      float edge = u + (rough.b - 0.5) * 1.1 + (fine.r - 0.5) * 0.35;
      vec3 tar = vec3(0.215, 0.208, 0.196) * detail * (0.82 + 0.36 * macro.g);
      vec3 gravel = vec3(0.31, 0.28, 0.23) * detail * (0.7 + 0.6 * fine.b);
      col = mix(mix(tar, gravel, smoothstep(1.55, 1.75, edge)), rest, smoothstep(1.95, 2.45, edge));
    } else {
      float off = 20.0 - u;
      float fu = fwidth(u) + 1e-4;
      float fv = fwidth(v) + 1e-4;
      vec2 at = vec2(off / 0.24, v / 0.48);
      at.y += 0.5 * mod(floor(at.x), 2.0);
      vec2 cell = floor(at);
      vec2 seam = abs(fract(at) - 0.5) * vec2(0.24, 0.48);
      float gap = max(smoothstep(0.12 - 0.014 - fu, 0.12 - 0.007, seam.x), smoothstep(0.24 - 0.014 - fv, 0.24 - 0.007, seam.y)) * (1.0 - smoothstep(0.05, 0.18, max(fu, fv)));
      vec3 block = mix(vec3(0.36, 0.33, 0.29), vec3(0.4, 0.27, 0.21), step(0.62, cHash(cell + 9.0))) * detail * (0.88 + 0.2 * cHash(cell)) * (0.85 + 0.3 * macro.r) * (1.0 - 0.4 * gap);
      float kerb = 1.0 - smoothstep(0.05, 0.05 + fu, abs(off - 3.05));
      col = mix(mix(block, vec3(0.45, 0.43, 0.39) * detail, kerb), rest, smoothstep(3.1, 3.12 + fu, off + (fine.r - 0.5) * 0.04));
    }
  }
  /** Painted concrete at the roadside: the paint is never clean, least of all by the ground */
  void shadeStripe(inout vec3 col, vec3 detail, vec4 macro) {
    int kind = int(vSeed + 0.5);
    float at = kind == 0 ? vSUv.x / 0.92 : kind == 2 ? vSUv.x / 1.5 : (vSUv.x + vSUv.y * 0.95) / 0.98;
    float w = clamp(fwidth(at), 0.001, 1.0);
    if (kind == 2) at += floor(vSUv.y / 0.36);
    float f = fract(at * 0.5) * 2.0;
    // half and half, softened over a pixel, and plain grey where a stripe is smaller than one
    float dark = clamp((0.5 - abs(f - 1.0)) / w + 0.5, 0.0, 1.0);
    dark = mix(dark, 0.5, smoothstep(0.45, 1.0, w));
    // a barrier wears its stripes low, on the foot a wheel would meet; over them it is plain concrete (whoever looks at it through the railing sees no black bars)
    if (kind == 1) dark *= 1.0 - smoothstep(0.0, 0.012 + fwidth(vSUv.y), vSUv.y - 0.3);
    vec3 pale = kind == 3 ? vec3(0.86, 0.5, 0.02) : vec3(0.72, 0.71, 0.67);
    col = mix(pale, vec3(0.062, 0.062, 0.064), dark) * detail * (0.8 + 0.4 * macro.r);
    col = mix(vec3(0.3, 0.26, 0.2), col, 0.62 + 0.38 * smoothstep(0.0, 0.3, vSUv.y + macro.g * 0.12));
  }
  /** A whole street front from two triangles a wall */
  void shadeHouse(inout vec3 col, vec3 grime, vec4 macro) {
    float kind = mod(floor(vSeed + 0.5), 4.0);
    float id = floor((vSeed + 0.5) / 4.0);
    float u = vSUv.x;
    float v = vSUv.y;
    float fw = fwidth(u) + 1e-4;
    float fv = fwidth(v) + 1e-4;
    const float ST = 2.5;
    float level = floor(v / ST);
    float y = v - level * ST;
    float awake = smoothstep(0.15, 0.6, uWindowWake);
    // the walls: rain down from the top, dust up from the road, a band where each floor is
    float run = texture(uNoise, vec2(u * 0.23 + id * 0.37, v * 0.02)).r;
    vec3 wall = col * grime * (1.0 - 0.3 * smoothstep(0.5, 0.85, run)) * mix(vec3(0.74, 0.66, 0.56), vec3(1.0), smoothstep(0.0, 0.8, v));
    wall = mix(wall, wall * 0.62 + 0.12, aaLine(abs(y - ST + 0.08), 0.07, fv));
    vec3 lit = vec3(0.0);
    float glass = 0.0;
    if (level < 0.5 && kind > 0.5 && kind < 2.5) {
      bool shop = kind < 1.5;
      float bay = shop ? 2.5 : 1.5;
      float cell = floor(u / bay);
      float x = u - cell * bay;
      float h = cHash(vec2(cell + 1.0, id));
      float hole = (1.0 - smoothstep(bay * 0.5 - 0.17 - fw, bay * 0.5 - 0.17 + fw, abs(x - bay * 0.5))) * (1.0 - smoothstep(2.0 - fv, 2.0 + fv, v)) * smoothstep(0.1 - fv, 0.1 + fv, v);
      vec3 inside;
      if (!shop) {
        inside = mix(vec3(0.03, 0.045, 0.055), vec3(0.16, 0.17, 0.17), step(0.45, h) * smoothstep(1.4, 0.3, v));
        glass = hole;
        lit = vec3(1.0, 0.95, 0.85) * (0.4 + 0.4 * h);
      } else if (h < 0.34) { // its shutter is down
        float rib = 0.86 + 0.14 * sin(v * 52.0) * (1.0 - smoothstep(0.02, 0.07, fv));
        vec3 paint = h < 0.12 ? vec3(0.09, 0.2, 0.34) : h < 0.22 ? vec3(0.32, 0.33, 0.33) : vec3(0.1, 0.27, 0.2);
        inside = paint * rib * grime;
      } else { // open: shelves of things, darker the deeper
        vec2 shelf = vec2(floor(x / 0.27), floor(v / 0.42));
        float what = cHash(shelf + cell * 3.1 + id);
        vec3 goods = mix(vec3(0.42, 0.34, 0.24), 0.5 + 0.5 * cos(6.28 * (what + vec3(0.0, 0.33, 0.67))), 0.24);
        float near = 1.0 - smoothstep(0.04, 0.13, fw);
        goods *= mix(0.5, step(fract(v / 0.42), 0.4 + 0.45 * what), near);
        inside = mix(vec3(0.03, 0.026, 0.022), goods * goods * 0.34, step(0.42, v)) * mix(0.4, 1.0, smoothstep(1.9, 0.5, v));
        lit = vec3(1.0, 0.8, 0.52) * (0.14 + goods * 0.34) * (0.6 + 0.4 * v);
      }
      col = mix(wall, inside, hole);
      lit *= hole;
    } else {
      float bay = 2.3;
      float cell = floor(u / bay);
      float x = u - cell * bay - bay * 0.5;
      float h = cHash(vec2(cell + 7.0 * level, id + 2.0));
      float door = step(0.5, 1.0 - level) * step(2.5, kind) * step(0.6, h);
      vec2 half2 = vec2(door > 0.5 ? 0.42 : 0.52, door > 0.5 ? 0.98 : 0.5);
      vec2 d = abs(vec2(x, y - (door > 0.5 ? 1.0 : 1.32))) - half2;
      float there = step(0.12, h);
      float win = (1.0 - smoothstep(-fw, fw, d.x)) * (1.0 - smoothstep(-fv, fv, d.y)) * there;
      vec3 pane = mix(vec3(0.04, 0.05, 0.06), vec3(0.3, 0.17, 0.1), max(door, step(0.7, h)));
      pane = mix(pane, vec3(0.42, 0.41, 0.38), aaLine(min(abs(x), abs(abs(x) - 0.5)), 0.025, fw) * (1.0 - smoothstep(0.08, 0.3, fw)));
      // the sunshade over it and what it throws on the wall
      float under = step(abs(x), 0.72) * there * (1.0 - door);
      wall *= 1.0 - 0.34 * under * smoothstep(1.55, 1.86, y) * (1.0 - smoothstep(1.88, 1.9, y));
      wall = mix(wall, vec3(0.5, 0.49, 0.45), under * smoothstep(1.88 - fv, 1.88 + fv, y) * (1.0 - smoothstep(1.98 - fv, 1.98 + fv, y)));
      col = mix(wall, pane, win);
      glass = win * (1.0 - door);
      lit = vec3(1.0, 0.8, 0.5) * win * (1.0 - door) * step(0.45, h) * 0.6;
    }
    sEmissive = lit * awake * 0.55;
    sGlass = glass * 0.06;
    sRough = mix(0.9, 0.2, glass);
  }
  #endif

  vec3 bumpNormal(vec3 pos, vec3 n, float h, float face) {
    vec3 dpx = dFdx(pos);
    vec3 dpy = dFdy(pos);
    vec3 r1 = cross(dpy, n);
    vec3 r2 = cross(n, dpx);
    float det = dot(dpx, r1) * face;
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }
`;

/** The top of the main block's window ledges over its ground floor, in metres of the plan: one more every storey */
const LEDGE_TOP = floorY(0) + LAYOUT.windowModule.ledgeBottom + LAYOUT.windowModule.ledgeThickness - LAYOUT.levels.floorToFloor;

const SURFACE_COLOR = /* glsl */ `
  #include <color_fragment>
  {
    int sid = int(vSurf + 0.5);
    int layer = sid < 12 ? sid : (sid == ${SURF.FACADE} ? 1 : 0);
    #ifdef SURF_ROAD
    if (sid == ${SURF.SLAB}) layer = vSeed > 0.5 ? ${SURF.ASPHALT} : ${SURF.CONCRETE};
    else if (sid >= ${SURF.STRIPE}) layer = ${SURF.PLASTER};
    #endif
    vec2 tileUv = vSUv;
    #ifdef LOBBY_SHELL
    if (sid == ${SURF.INDOOR}) {
      layer = lobbyLayer(int(vSeed + 0.5));
      tileUv = lobbyUv(int(vSeed + 0.5));
    }
    #endif
    #ifndef SURF_GROUND
    bool porch = sid == ${SURF.GLOSS} && vSeed > 0.5; // the main block's granite steps
    if (porch) {
      layer = ${STONES.granite};
      if (vSNormal.y > 0.5) tileUv = vSWorld.xz * ${(1 / units(1)).toFixed(4)};
    }
    #endif
    vec4 dt = texture(uSurfArray, vec3(tileUv / S_TILE[layer], float(layer)));
    vec4 macro = texture(uNoise, vSWorld.xz * 0.0105);
    vec3 detail = dt.rgb * 2.0;
    sHeight = dt.a;
    sRough = 0.92;
    sBump = 0.0;
    sGlass = 0.0;
    sOcc = 1.0;
    sEmissive = vec3(0.0);
    sTilt = vec3(0.0);
    sPool = 0.0;
    sMirror = 1.0;
    sLeafy = sid == ${SURF.GRASS} ? 0.55 : sid == ${SURF.LEAF} ? 1.0 : 0.0;
    vec3 col = diffuseColor.rgb;
    float upright = 1.0 - smoothstep(0.3, 0.7, abs(vSNormal.y));
    float low = smoothstep(0.0, 1.7, vSWorld.y);

    if (sid <= ${SURF.PLASTER}) {
      col *= detail;
      sBump = sid == 1 ? 0.012 : 0.0;
      sRough = sid == 1 ? 0.9 : 0.72;
      sOcc = mix(1.0, 0.66 + 0.34 * low, upright);
      col *= mix(vec3(1.0), mix(vec3(0.86, 0.80, 0.70), vec3(1.0), smoothstep(0.0, 0.9, vSWorld.y)), upright); // splash zone
      #ifndef SURF_GROUND
      if (sid == 1 && vSeed > 0.5) {
        // the main block's walls after some monsoons: soot in long runs down the plaster, and a grey tide mark over every ledge the rain splashes on
        float run = texture(uNoise, vec2(vSUv.x * 0.31, vSUv.y * 0.012)).r;
        float fine = texture(uNoise, vec2(vSUv.x * 1.7, vSUv.y * 0.03)).g;
        float over = fract((vSUv.y - ${LEDGE_TOP.toFixed(3)}) / ${LAYOUT.levels.floorToFloor.toFixed(3)}) * ${LAYOUT.levels.floorToFloor.toFixed(3)};
        float tide = vSeed < 1.5 ? exp(-over / 0.3) * (0.35 + 0.9 * fine) : 0.0;
        float grime = smoothstep(0.42, 0.8, run) * (0.35 + 0.65 * fine) * 0.4 + tide * 0.34;
        col *= mix(vec3(1.0), vec3(0.62, 0.61, 0.585), min(grime, 0.75) * upright);
      }
      #endif
    } else if (sid == ${SURF.GRASS}) {
      vec4 wide = texture(uNoise, vSWorld.xz * 0.033 + 0.37);
      col *= detail;
      col = mix(col, col * vec3(1.34, 1.12, 0.72), smoothstep(0.5, 0.78, macro.g) * 0.8);
      col *= 0.78 + 0.44 * wide.r;
      col = farmland(col, vSWorld.xz);
      sBump = 0.05;
      sRough = 0.97;
    } else if (sid == ${SURF.ASPHALT}) {
      col *= detail * (0.82 + 0.36 * macro.r);
      sBump = 0.012;
      sRough = 0.9 - 0.12 * dt.a;
    } else if (sid == ${SURF.CONCRETE} || sid == ${SURF.BRICK} || sid == ${SURF.PAVER}) {
      col *= detail * (0.84 + 0.32 * macro.r);
      col = mix(col, col * vec3(0.80, 0.84, 0.74), smoothstep(0.6, 0.85, macro.b) * 0.5); // damp moss
      sBump = 0.022;
      sRough = 0.86;
      sOcc = mix(1.0, 0.75 + 0.25 * low, upright);
    #ifndef SURF_GROUND
    } else if (sid == ${SURF.ROOF}) {
      col *= detail * (0.80 + 0.40 * macro.g);
      sBump = 0.014;
    } else if (sid == ${SURF.STONE}) {
      col *= detail;
      sBump = 0.06;
      sRough = 0.74;
    #endif
    } else if (sid == ${SURF.LEAF}) {
      col *= detail * (0.85 + 0.3 * macro.a);
      sBump = 0.07;
      sRough = 0.8;
      sOcc = 0.62 + 0.38 * smoothstep(0.0, 0.7, vSWorld.y);
    #ifdef SURF_ROAD
    } else if (sid == ${SURF.SLAB}) {
      if (vSeed > 1.5) shadeShoulder(col, detail, macro);
      else if (vSeed > 0.5) shadeTar(col, detail, macro);
      else shadeSlab(col, detail, macro);
      sBump = 0.01;
      sRough = 0.88;
    } else if (sid == ${SURF.STRIPE}) {
      shadeStripe(col, detail, macro);
      sBump = 0.01;
      sRough = 0.75;
    } else if (sid == ${SURF.HOUSE}) {
      shadeHouse(col, detail, macro);
      sBump = 0.006;
      sOcc = mix(1.0, 0.72 + 0.28 * low, upright);
    #endif
    } else if (sid == ${SURF.EARTH}) {
      col *= detail * (0.82 + 0.36 * macro.r);
      col = mix(col, col * vec3(0.72, 0.86, 0.55), smoothstep(0.58, 0.74, macro.g) * 0.75); // weeds creeping in
      sBump = 0.04;
      sRough = 1.0;
    #ifndef SURF_GROUND
    } else if (sid == ${SURF.RIBBED}) {
      col *= detail;
      sBump = 0.05;
      sRough = 0.5;
      sGlass = 0.02;
    } else if (sid == ${SURF.WINDOW}) {
      shadeWindow(col);
    } else if (sid == ${SURF.CURTAIN}) {
      shadeCurtain(col);
    #ifdef LOBBY_SHELL
    } else if (sid == ${SURF.INDOOR}) {
      shadeIndoor(col, dt);
    #elif !defined(SURF_GROUND)
    } else if (sid == ${SURF.INDOOR}) {
      // the lobby from across the campus: its own colours in its own light, the lamps brighter, the sun and its shadows kept out
      bool lamp = int(vSeed + 0.5) == ${FINISH.light};
      sEmissive = col * (lamp ? vec3(2.4, 2.2, 1.9) : mix(vec3(0.62, 0.62, 0.61), vec3(0.6, 0.54, 0.43), uNight) * (0.8 + 0.2 * abs(vSNormal.y)));
      col = vec3(0.0);
      sRough = 1.0;
    #endif
    } else if (sid == ${SURF.SOLAR}) {
      shadeSolar(col);
    } else if (sid == ${SURF.FACADE}) {
      sBump = 0.008;
      sOcc = mix(1.0, 0.7 + 0.3 * low, upright);
      shadeFacade(col, detail);
    } else if (sid == ${SURF.FAN}) {
      shadeFan(col, detail);
      col *= 0.86 + 0.28 * macro.r;
      sRough = 0.86;
    } else if (sid == ${SURF.PANEL}) {
      // painted metal panels: each a hair lighter or darker than the next, a fine dark joint between them
      if (vSeed > 0.0) {
        float at = vSUv.x / vSeed;
        float fw = fwidth(vSUv.x);
        float seen = 1.0 - smoothstep(0.08, 0.3, fw);
        col *= 1.0 + (cHash(vec2(floor(at), 5.0)) - 0.5) * 0.1 * seen;
        col *= 1.0 - 0.5 * aaLine((0.5 - abs(fract(at) - 0.5)) * vSeed, 0.012, fw) * seen;
        // no two panels hang quite flat, so each holds a little more or less of the sky
        sTilt = (vec3(cHash(vec2(floor(at), 1.0)), cHash(vec2(floor(at), 2.0)), cHash(vec2(floor(at), 3.0))) - 0.5) * 0.09;
      }
      sRough = 0.4;
      sGlass = 0.045;
      sOcc = mix(1.0, 0.72 + 0.28 * low, upright);
    } else if (sid == ${SURF.LAMP}) {
      // glows in its own colour: near-white lamp glass stays as it was, red and gold paper stars glow red and gold
      sEmissive = uLampGlow * (col / max(max(col.r, col.g), max(col.b, 0.05)));
      sRough = 0.4;
    #endif
    } else {
      #ifndef SURF_GROUND
      col *= porch ? mix(vec3(1.0), dt.rgb * 2.0, 0.7) : vec3(0.9 + 0.2 * dt.r);
      sRough = porch ? 0.24 : 0.38;
      #else
      col *= vec3(0.9 + 0.2 * dt.r);
      sRough = 0.38;
      #endif
      sGlass = 0.05;
    }
    #ifdef LOBBY_GLOW
    if (uNight > 0.01) { // after dark the lobby's light falls out through its glass: over the steps, the columns, the canopy's underside, the planters
      vec3 q = vSWorld - vec3(${LOBBY_LIGHT.door.x.toFixed(3)}, ${LOBBY_LIGHT.floor.toFixed(3)}, ${LOBBY_LIGHT.glass.toFixed(3)});
      if (q.z > -0.05 && q.z < 9.0 && q.y < ${units(5.4).toFixed(3)} && abs(q.x) < 9.0) {
        vec3 n = normalize(vSNormal);
        float to = max(dot(n, normalize(vec3(-q.x * 0.5, ${units(1.9).toFixed(3)} - q.y, -q.z - 0.4))), 0.0);
        sEmissive += vec3(1.0, 0.78, 0.5) * uNight * exp(-max(q.z, 0.0) / 3.4) * smoothstep(8.0, 2.0, abs(q.x)) * (0.12 + 0.88 * to) * (0.018 + 0.18 * max(n.y, 0.0) + col * 0.95)
          * smoothstep(${LOBBY_REACH.toFixed(1)}, ${(LOBBY_REACH - 8).toFixed(1)}, distance(cameraPosition, vec3(${LOBBY_LIGHT.door.x.toFixed(3)}, ${LOBBY_LIGHT.floor.toFixed(3)}, ${LOBBY_LIGHT.glass.toFixed(3)})));
      }
    }
    #endif
    #if !defined(SURF_GROUND) && !defined(LOBBY_SHELL)
    if (uNight > 0.01 && vSWorld.x > -20.2 && vSWorld.x < 3.0 && abs(vSWorld.z - ${COLLEGE.z.toFixed(1)}) < 18.0) { // the college stands in magenta light after dark (the user's film)
      float front = smoothstep(-5.8, -5.3, vSWorld.x);
      float side = abs(vSWorld.z - ${COLLEGE.z.toFixed(1)});
      float up = clamp(vSWorld.y / 14.0, 0.0, 1.0);
      // full on the portico, on the walls less and bluer the higher and the further out; bright again along the wings' eaves
      float porchLit = smoothstep(9.6, 8.6, side) * smoothstep(-0.35, -0.6, vSWorld.x) * smoothstep(8.4, 7.6, vSWorld.y);
      float eave = sid == ${SURF.PLASTER} ? smoothstep(10.4, 10.8, vSWorld.y) * step(7.2, side) : 0.0;
      vec3 flood = mix(vec3(0.46, 0.035, 0.46), vec3(0.13, 0.04, 0.42), smoothstep(0.15, 0.9, up)) * (0.55 + 0.45 * exp(-side / 9.0));
      flood = mix(flood, vec3(0.78, 0.015, 0.7) * (1.2 - 0.1 * vSWorld.y), porchLit);
      flood = mix(flood, vec3(0.95, 0.1, 0.95), eave);
      sEmissive *= mix(1.0, sid == ${SURF.CURTAIN} ? 0.05 : 0.3, front * max(step(4.4, vSWorld.y), step(9.6, side))); // few windows are lit up there, and not the tall ones
      sEmissive += col * flood * uNight * front * (0.55 + 0.45 * max(-normalize(vSNormal).x, 0.0));
      // and a thin line of it runs round the ponds, under their copings
      float rim = smoothstep(0.02, 0.0, abs(vSWorld.y - 0.6) - 0.035) * (1.0 - front) * (1.0 - abs(vSNormal.y));
      sEmissive += vec3(1.0, 0.12, 0.72) * uNight * rim * 0.9;
    }
    #endif
    // Warm spill from street lighting on everything near the ground at night
    sEmissive += col * vec3(1.0, 0.66, 0.34) * uNight * 0.16 * exp(-max(vSWorld.y, 0.0) * 0.22) * (0.6 + 0.8 * macro.r);
    if (uWet > 0.0 && sid != ${SURF.INDOOR} && sid != ${SURF.LAMP}) soak(col, sid);
    diffuseColor.rgb = col;
  }
`;

type Uniforms = Record<string, { value: unknown }>;

function injectSurface(shader: { uniforms: Uniforms; vertexShader: string; fragmentShader: string }, high: boolean, size: 512 | 256, use: SurfaceUse) {
  Object.assign(shader.uniforms, sharedUniforms, { uSurfArray: { value: getSurfaceArray(size) } });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${SURFACE_VERTEX_PARS}`)
    .replace('#include <begin_vertex>', SURFACE_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${high ? '#define SURF_HIGH\n' : ''}${SURFACE_DEFINES[use].map((d) => `#define ${d}\n`).join('')}${SURFACE_FRAGMENT_PARS}`)
    .replace('#include <color_fragment>', SURFACE_COLOR)
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      ${high ? 'if (sBump > 0.0) normal = bumpNormal(vSWorldView, normal, sHeight * sBump, faceDirection);' : ''}`
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += sEmissive;
      if (sGlass > 0.0) {
        vec3 gn = normalize(normalize(vSNormal) + sTilt);
        vec3 gv = normalize(cameraPosition - vSWorld);
        float fres = sGlass + (1.0 - sGlass) * pow(1.0 - clamp(dot(gn, gv), 0.0, 1.0), 5.0) * min(1.0, sGlass * 14.0);
        vec3 gr = reflect(-gv, gn);
        // low over a wet floor stand blocks and trees, not the bright sky: seen flat it shows little of it
        totalEmissiveRadiance += skyReflection(gr) * fres * sMirror * (sMirror < 1.0 ? mix(0.22, 1.0, smoothstep(0.03, 0.55, gr.y)) : 1.0);
        float glint = pow(max(dot(gn, normalize(gv + uSunDir)), 0.0), 8.0 / (sRough * sRough));
        totalEmissiveRadiance += uSunColor * glint * sGlass * 1.6 * step(0.0, dot(gn, uSunDir));
      }`
    )
    .replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= sOcc;
      reflectedLight.directDiffuse *= mix(1.0, sOcc, 0.35);
      #ifdef SURF_HIGH
      {
        // what the sun does besides Lambert, taken from its own shaded light so that no shadow ever shines: the low sun's sheen on rough
        // ground (roughness as it is, brighter the flatter you look), and leaves and grass lit through from behind
        vec3 toEye = normalize(vViewPosition);
        vec3 toSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        vec3 mid = normalize(toEye + toSun);
        float a = max(sRough * sRough, 0.03);
        float facing = max(dot(normal, mid), 0.0);
        float fre = 0.035 + 0.965 * pow(1.0 - max(dot(toEye, mid), 0.0), 5.0);
        float lobe = min(pow(facing, 2.0 / (a * a)) * (1.0 / (a * a) + 1.0) * 0.5, 24.0) * fre;
        vec3 sunOn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.03));
        reflectedLight.directDiffuse += sunOn * lobe * (1.0 - sLeafy) * 0.8;
        reflectedLight.directDiffuse *= 1.0 + vec3(0.95, 0.9, 0.3) * sLeafy * pow(max(dot(-toEye, toSun), 0.0), 3.0);
      }
      #endif`
    )
    .replace('#include <fog_fragment>', FOG_GLSL);
  if (!high) shader.fragmentShader = smoothShadow(shader.fragmentShader);
}

/**
 * The material behind all static architecture and ground, in five cuts of one shader (`SurfaceUse`): Lambert diffuse plus our own sky reflection and sun glint.
 * Nearly everything here is rough and non-metallic, so full PBR only added frame time on integrated GPUs.
 * `high` adds bump detail, the larger texture array, the finest grain in the lobby's plaster and the windows' blink as they wake (`SURF_HIGH`); Smooth
 * compiles none of those, so its registers and compile time stay what they were before them.
 */
export function createSurfaceMaterial(high: boolean, use: SurfaceUse = 'campus'): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => injectSurface(shader as never, high, high ? 512 : 256, use);
  mat.customProgramCacheKey = () => `campus-surface-${use}-${high}`;
  mat.name = `surface-${use}`;
  return mat;
}

/**
 * The lobby close up, in three (campusScene.ts draws them in this order): the `room`; its `mirror` image, upside down under the floor, lit the same
 * but without any grain or gloss of its own; and over that the polished `floor`, its stone and what light falls on it, letting more of the image
 * through the flatter you look. That one is blended by hand in the solid pass, before anything stands on it. Smooth has no mirror image: its floor is
 * solid and works out what it mirrors from the room's plan (`roomEnv`), one pass where there were two (an eighth of the frame on a phone).
 * The room lights itself (lobbyShade.ts), so none of the three pays for the sun, its shadows or the campus's other surfaces
 */
export function createLobbyMaterial(high: boolean, part: 'room' | 'mirror' | 'floor'): THREE.Material {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const seeThrough = part === 'floor' && high;
  if (seeThrough) Object.assign(mat, {
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, { uSurfArray: { value: getSurfaceArray(high ? 512 : 256) } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SURFACE_VERTEX_PARS}${part === 'room' ? HANGING_GLSL : ''}`)
      .replace('#include <begin_vertex>', SURFACE_VERTEX)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${part === 'room' ? HANGING_FRAME : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${high ? '#define SURF_HIGH' : ''}
        ${seeThrough ? '#define LOBBY_FLOOR' : part === 'mirror' ? '#define LOBBY_IMAGE' : ''}
        ${SURFACE_VARYINGS}
        ${COMMON_GLSL}
        ${HAZE_GLSL}
        ${ARRAY_GLSL}
        float sRough;
        vec3 sEmissive;
        ${LOBBY_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          int fin = int(vSeed + 0.5);
          vec4 dt = vec4(0.5);
          #ifndef LOBBY_IMAGE
            int layer = lobbyLayer(fin);
            dt = texture(uSurfArray, vec3(lobbyUv(fin) / S_TILE[layer], float(layer)));
          #endif
          vec3 col = diffuseColor.rgb;
          shadeIndoor(col, dt);
          diffuseColor = vec4(sEmissive, sAlpha);
        }`
      )
      .replace('#include <fog_fragment>', FOG_GLSL);
  };
  mat.customProgramCacheKey = () => `campus-lobby-${part}-${high}`;
  mat.name = `campus-lobby-${part}`;
  return mat;
}

/**
 * The main block's repeated parts (ledges, beams, slats, rails): plain painted boxes, instanced, each with its own colour. The surface shader
 * above has a branch for every material on campus and would have to be compiled a second time for instances; this one is a few lines
 */
export function createPartsMaterial(high: boolean): THREE.Material {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSWorld;\n${COMMON_GLSL}\n${HAZE_GLSL}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.34) * uNight * 0.18 * exp(-max(vSWorld.y, 0.0) * 0.22);`
      )
      .replace('#include <fog_fragment>', FOG_GLSL);
    if (!high) shader.fragmentShader = smoothShadow(shader.fragmentShader);
  };
  mat.customProgramCacheKey = () => `campus-parts-${high}`;
  mat.name = 'campus-parts';
  return mat;
}

// ---------------------------------------------------------------- Foliage

const FOLIAGE_PARS = /* glsl */ `
  attribute vec4 leaf; // corner.xy of the camera-facing card, kind (0 wood, 1 card, 2 frond), sway
  varying vec2 vFUv;
  varying float vFKind;
  varying vec3 vSWorld;
  uniform float uTime;
`;

function foliageVertex(source: string, depth: boolean): string {
  return source
    .replace('#include <common>', `#include <common>\n${FOLIAGE_PARS}`)
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vFUv = uv;
      vFKind = leaf.z;
      #ifdef USE_INSTANCING
        vec3 origin = instanceMatrix[3].xyz;
        float iScale = length(instanceMatrix[0].xyz);
      #else
        vec3 origin = vec3(0.0);
        float iScale = 1.0;
      #endif
      float gust = sin(uTime * 0.9 + origin.x * 0.13 + origin.z * 0.17) * 0.6 + sin(uTime * 2.3 + origin.x + position.y * 1.7) * 0.25;
      transformed.xz += vec2(gust, gust * 0.6) * leaf.w * 0.11;
      transformed.y += sin(uTime * 3.1 + position.x * 4.0 + origin.z) * leaf.w * 0.02;`
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      mvPosition.xy += leaf.xy * iScale; // cards always face the camera (or the sun, in the shadow pass)
      gl_Position = projectionMatrix * mvPosition;
      ${depth ? '' : 'vSWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;'}`
    );
}

/** `high`: false on Smooth, which reads the shadow map with four plain taps (SMOOTH_SHADOW) */
export function createFoliageMaterials(high = true): { material: THREE.Material; depth: THREE.Material } {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5 });
  material.alphaToCoverage = true;
  material.name = 'campus-foliage';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, { uAtlas: { value: getFoliageAtlas() } });
    shader.vertexShader = foliageVertex(shader.vertexShader, false)
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        if (leaf.z < 0.5) vColor.rgb = color.rgb; // wood ignores the per-tree leaf tint`
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        if (leaf.z > 0.5 && leaf.z < 1.5) transformedNormal = normalize(transformedNormal + vec3(leaf.xy, 0.0) * 0.55);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vFUv;
        varying float vFKind;
        varying vec3 vSWorld;
        uniform sampler2D uAtlas;
        ${COMMON_GLSL}
        ${HAZE_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float leafy = step(0.5, vFKind);
        if (leafy > 0.5) {
          vec4 lf = texture(uAtlas, vFUv);
          vec2 tw = fwidth(vFUv) * vec2(512.0, 256.0);
          diffuseColor.a = lf.a * (1.0 + 0.28 * max(0.0, log2(max(tw.x, tw.y)))); // keeps crowns full in the distance
          diffuseColor.rgb *= lf.rgb * 1.9;
        }`
      )
      // Crown normals are authored, not geometric: never flip them for back faces
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 vd = normalize(vSWorld - cameraPosition);
          float through = pow(max(dot(vd, uSunDir), 0.0), 3.0) * leafy;
          totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (0.05 * leafy + 0.30 * through) * vec3(1.05, 1.0, 0.55);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.66, 0.34) * uNight * 0.10 * exp(-max(vSWorld.y, 0.0) * 0.18);
        }`
      )
      .replace('#include <fog_fragment>', FOG_GLSL);
    if (!high) shader.fragmentShader = smoothShadow(shader.fragmentShader);
  };
  material.customProgramCacheKey = () => `campus-foliage-${high}`;

  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, { uAtlas: { value: getFoliageAtlas() } });
    shader.vertexShader = foliageVertex(shader.vertexShader, true);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFUv;\nvarying float vFKind;\nuniform sampler2D uAtlas;')
      .replace('#include <alphatest_fragment>', 'if (vFKind > 0.5 && texture(uAtlas, vFUv).a < 0.45) discard;');
  };
  depth.customProgramCacheKey = () => 'campus-foliage-depth';
  return { material, depth };
}

// ---------------------------------------------------------------- Signs

/**
 * Every printed sign of the campus with one material and one draw call: a texture for each sheet, chosen per vertex by `aSheet` (campusScene.ts
 * `SIGN_SHEETS`). `glow` is each sheet's own light (its picture times this colour), `shown` 0 folds a sheet away. The sheets before `solid` have
 * cut-out lettering and keep their alpha; the others are solid boards.
 */
export function createSignMaterial(sheets: readonly THREE.Texture[], indoors = sheets.length, solid = 1): { material: THREE.Material; glow: THREE.Color[]; shown: number[] } {
  const glow = sheets.map(() => new THREE.Color(0, 0, 0));
  const shown = sheets.map(() => 1);
  const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  material.name = 'campus-signs';
  const n = sheets.length;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSheetGlow: { value: glow }, uSheetShown: { value: shown } });
    sheets.forEach((t, i) => { shader.uniforms[`uSheet${i}`] = { value: t }; });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSheet;
        uniform vec3 uSheetGlow[${n}];
        uniform float uSheetShown[${n}];
        varying vec2 vSheetUv;
        varying float vSheet;
        varying vec3 vSheetGlow;
        varying float vLeft;
        ${HANGING_GLSL}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        int sheet = int(aSheet + 0.5);
        vLeft = sheet == ${indoors} ? signLeft((modelMatrix * vec4(transformed, 1.0)).xyz) : 1.0;
        vSheetUv = uv;
        vSheet = aSheet;
        vSheetGlow = uSheetGlow[sheet];`
      )
      // a sheet out of reach: all its corners at one point behind the lens, so nothing of it is drawn
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (uSheetShown[sheet] < 0.5) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${sheets.map((_, i) => `uniform sampler2D uSheet${i};`).join('\n')}
        varying vec2 vSheetUv;
        varying float vSheet;
        varying vec3 vSheetGlow;
        varying float vLeft;`
      )
      .replace(
        '#include <map_fragment>',
        `vec2 sdx = dFdx(vSheetUv); // taken before the branch: a texture lookup inside one has no slopes of its own
        vec2 sdy = dFdy(vSheetUv);
        vec4 printed = vec4(0.0);
        ${sheets.map((_, i) => `${i ? 'else ' : ''}${i < n - 1 ? `if (vSheet < ${i}.5) ` : ''}printed = textureGrad(uSheet${i}, vSheetUv, sdx, sdy);`).join('\n')}
        if (vSheet > ${(solid - 0.5).toFixed(1)} && vSheet < ${(indoors - 0.5).toFixed(1)}) printed.a = 1.0;
        diffuseColor *= printed;
        if (vSheet > ${(indoors - 0.5).toFixed(1)} && vSheet < ${(indoors + 0.5).toFixed(1)}) diffuseColor.rgb = vec3(0.0); // indoors: its glow is all its light
        diffuseColor.a *= vLeft; // a wing sign the camera is passing through`
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += printed.rgb * vSheetGlow;');
  };
  material.customProgramCacheKey = () => `campus-signs-${n}-${indoors}-${solid}`;
  return { material, glow, shown };
}

// ---------------------------------------------------------------- Railings, decals

export function createRailingMaterial(): THREE.Material {
  const map = getRailingTexture();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.4, side: THREE.DoubleSide });
  mat.alphaToCoverage = true;
  mat.name = 'campus-railings';
  return mat;
}

/** Soft dark skirts and tree blobs on the ground (vertex alpha), one draw call for the whole campus */
export function createGroundShadeMaterial(instanced = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      attribute float shade;
      varying float vShade;
      void main() {
        vShade = shade;
        gl_Position = projectionMatrix * modelViewMatrix * ${instanced ? 'instanceMatrix * ' : ''}vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vShade;
      void main() {
        gl_FragColor = vec4(0.05, 0.045, 0.06, vShade * vShade);
      }`,
  });
}

/**
 * What lies flat on the campus's ground, in one call: the contact shade (`shade`, as `createGroundShadeMaterial`) and, from dusk to dawn, the lamps'
 * pools of light (`pool`: a place in the round pool from -1 to 1, then 1; all 0 for shade). The colours come premultiplied: with its own
 * alpha a texel darkens what is under it, with alpha 0 it is added to it. The pools are the last of the index, left out by the draw range
 * by day, and lie a hair nearer the camera than the shade (along the line of sight, so nothing moves on screen)
 */
export function createGroundOverlayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uLampGlow: sharedUniforms.uLampGlow },
    vertexShader: /* glsl */ `
      attribute float shade;
      attribute vec3 pool;
      varying float vShade;
      varying vec3 vPool;
      void main() {
        vShade = shade;
        vPool = pool;
        vec4 eye = modelViewMatrix * vec4(position, 1.0);
        eye.xyz *= 1.0 - 0.002 * pool.z;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLampGlow;
      varying float vShade;
      varying vec3 vPool;
      void main() {
        if (vPool.z > 0.5) {
          float d = clamp(1.0 - length(vPool.xy), 0.0, 1.0);
          gl_FragColor = vec4(uLampGlow * vec3(1.0, 0.72, 0.42) * d * d * 0.16, 0.0);
          #include <colorspace_fragment>
        } else {
          float a = vShade * vShade;
          gl_FragColor = vec4(vec3(0.05, 0.045, 0.06) * a, a);
        }
      }`,
  });
}

// ---------------------------------------------------------------- Sky

/** Sky dome drawn at the far plane after the opaque world. */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: sharedUniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 50.0, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uSunDisc;
      uniform float uCloud;
      uniform float uFlash;
      uniform float uStars;
      uniform vec3 uAfterglow;
      ${COMMON_GLSL}
      ${HAZE_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 col = mix(uSkyHorizon, uSkyTop, 1.0 - exp(-up * 4.2));
        // blue hour's afterglow: a warm band low over where the sun went down (its last azimuth, fixed: the moon takes uSunDir at night)
        float west = max(dot(normalize(d.xz + vec2(1e-4)), vec2(-0.766, 0.643)), 0.0);
        col += uAfterglow * exp(-up * 22.0) * west * west * west;
        float sd = max(dot(d, uSunDir), 0.0);
        // Clouds: two scrolling noise octaves on a flat layer, lit from the sun side
        vec2 cp = d.xz / (up + 0.14) * 0.085;
        vec2 drift = vec2(uTime * 0.0011, uTime * 0.0004);
        float n = texture(uNoise, cp + drift).r * 0.62 + texture(uNoise, cp * 3.1 - drift * 1.7).g * 0.38;
        float n2 = texture(uNoise, cp + drift + uSunDir.xz * 0.018).r * 0.62 + 0.19;
        float cover = smoothstep(0.64 - uCloud * 0.22, 0.86 - uCloud * 0.16, n) * smoothstep(0.015, 0.2, up);
        float lit = clamp(0.62 + (n - n2) * 2.4, 0.0, 1.0);
        vec3 cloudCol = mix(mix(uSkyTop, uSkyHorizon, 0.62) * 0.92, mix(vec3(1.0), uSunDisc, 0.35), lit);
        // the thin rims towards the sun are lit through
        cloudCol += uSunDisc * pow(sd, 7.0) * cover * (1.0 - cover) * 1.1 * (1.0 - uNight) * uHaze * 2.0;
        cloudCol = mix(cloudCol, uSkyTop * 1.9 + 0.02, uNight);
        cloudCol += vec3(0.62, 0.68, 0.85) * uFlash * smoothstep(0.35, 0.75, n2) * (0.35 + 0.3 * uNight);
        col = mix(col, cloudCol, cover * mix(0.88, 0.4, uNight));
        // Sun or moon
        float disc = smoothstep(0.99935, 0.99965, sd);
        col += uSunDisc * (pow(sd, 350.0) * 0.5 + pow(sd, 24.0) * 0.16) * mix(1.0, 0.35, uNight) * (1.0 - cover * 0.7);
        col = mix(col, mix(vec3(1.0, 0.97, 0.88), vec3(0.93, 0.95, 1.0), uNight), disc * (1.0 - cover * 0.85));
        // Stars
        if (uNight > 0.02 && d.y > 0.02) {
          vec2 sp = d.xz / (1.0 + d.y) * 95.0;
          vec2 sc = floor(sp);
          float sh = cHash(sc);
          float tw = 0.65 + 0.35 * sin(uTime * (1.0 + sh * 3.0) + sh * 40.0);
          float star = step(0.955, sh) * smoothstep(0.30, 0.0, length(fract(sp) - 0.5 - (vec2(cHash(sc + 3.0), cHash(sc + 7.0)) - 0.5) * 0.5));
          col += star * tw * uStars * uNight * (1.0 - cover) * smoothstep(0.02, 0.3, d.y) * 0.8;
        }
        // Layered palm and tree belts on the horizon
        float az = atan(d.z, d.x);
        float t1 = texture(uNoise, vec2(az * 2.6, 0.31)).g;
        float t2 = texture(uNoise, vec2(az * 6.3 + 0.4, 0.77)).b;
        float belt = 0.004 + t1 * 0.016 + t2 * 0.007;
        float m = smoothstep(belt + 0.0022, belt - 0.0022, d.y) * smoothstep(-0.05, -0.012, d.y);
        col = mix(col, uSkyHorizon * vec3(0.60, 0.74, 0.66), m * 0.55);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, applyHaze(gl_FragColor.rgb, d), smoothstep(0.35, 0.0, abs(d.y)));
      }`,
  });
}

// ---------------------------------------------------------------- Water

/**
 * Campus pond (the balcony clips): a skin of duckweed over nearly all of it, split by a few dark leads of open water that ripple, mirror the sky and glitter.
 * uv.x = metres from the shore
 */
export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...sharedUniforms } as unknown as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      varying vec3 vSWorld;
      varying float vShore;
      void main() {
        vShore = uv.x;
        vSWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vSWorld;
      varying float vShore;
      ${COMMON_GLSL}
      ${HAZE_GLSL}
      void main() {
        vec2 w = vSWorld.xz;
        vec2 a = texture(uNoise, w * 0.12 + vec2(uTime * 0.012, uTime * 0.007)).rg - 0.5;
        vec2 b = texture(uNoise, w * 0.41 - vec2(uTime * 0.027, -uTime * 0.019)).gb - 0.5;
        float dist = length(vSWorld - cameraPosition);
        vec3 n = normalize(vec3((a + b * 0.8).x * 0.13, 1.0 + dist * 0.004, (a + b * 0.8).y * 0.13));
        vec3 v = normalize(cameraPosition - vSWorld);
        float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        float algae = smoothstep(0.42, 0.75, texture(uNoise, w * 0.021 + 0.13).r);
        vec3 deep = mix(vec3(0.030, 0.098, 0.050), vec3(0.070, 0.170, 0.062), algae);
        vec3 body = mix(vec3(0.17, 0.20, 0.10), deep, smoothstep(0.0, 1.6, vShore));
        body *= uSunColor * max(uSunDir.y, 0.0) * 0.42 + uSkyLight * 0.75;
        vec3 refl = reflect(-v, n);
        vec3 col = mix(body, mix(mix(uSkyHorizon, uSkyTop, smoothstep(0.0, 0.5, refl.y)) * vec3(0.86, 0.94, 0.84), skyReflection(refl), 0.15), fres * 0.6);
        vec3 h = normalize(v + uSunDir);
        float spec = pow(max(dot(n, h), 0.0), 260.0);
        col += uSunColor * spec * 0.9;
        // the weed: matt, blotched, thickest away from the leads, drifting too slowly to see
        vec2 drift = vec2(uTime * 0.0016, -uTime * 0.001);
        float patchy = texture(uNoise, w * 0.032 + drift + 0.37).r * 0.62 + texture(uNoise, w * 0.11 + drift * 2.0).g * 0.38;
        float grain = texture(uNoise, w * 0.9).b;
        float weed = smoothstep(0.31, 0.36, patchy + (grain - 0.5) * 0.07);
        vec3 skin = mix(vec3(0.115, 0.19, 0.035), vec3(0.2, 0.265, 0.06), smoothstep(0.4, 0.7, texture(uNoise, w * 0.055 + 0.6).b));
        skin *= 0.86 + 0.28 * grain;
        skin *= uSunColor * max(uSunDir.y, 0.0) * 0.42 + uSkyLight * 0.75;
        col = mix(col, skin + mix(uSkyHorizon, uSkyTop, 0.3) * fres * 0.1, weed * 0.96);
        float lap = vShore - 0.28 - 0.16 * sin(uTime * 0.8 + w.x * 1.3 + w.y * 0.9);
        col = mix(col, vec3(0.62, 0.64, 0.52) * (uSkyLight + uSunColor * 0.3), smoothstep(0.16, 0.0, abs(lap)) * 0.35 * (1.0 - weed));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${FOG_GLSL}
      }`,
  });
}
