import { sharedUniforms } from '../world/materials';

/**
 * Paint and chrome on what one rides (world/mountMesh.ts, cockpitMesh.ts): the sky, the ground and the sun in it, from the sky's own colours, so it goes
 * dark with the evening. No picture of the world, no texture, no second pass
 */
export const shineUniforms = { uShineTop: sharedUniforms.uSkyTop, uShineLow: sharedUniforms.uSkyHorizon, uShineSun: sharedUniforms.uSunDir, uShineNight: sharedUniforms.uNight };
export const SHINE_PARS = /* glsl */ `
  uniform vec3 uShineTop;
  uniform vec3 uShineLow;
  uniform vec3 uShineSun;
  uniform float uShineNight;
  /** what a mirror here would show; w: how much of the sun is in it */
  vec4 shineOf(vec3 n, vec3 v) {
    vec3 r = (vec4(reflect(-v, n), 0.0) * viewMatrix).xyz;
    vec3 sky = mix(uShineLow, uShineTop, smoothstep(0.04, 0.7, r.y));
    vec3 land = uShineLow * vec3(0.2, 0.17, 0.13);
    // the dark line of houses and trees between the two is what makes metal look like metal
    vec3 seen = mix(land, sky, smoothstep(-0.02, 0.1, r.y)) * (1.0 - 0.6 * exp(-pow((r.y - 0.02) / 0.09, 2.0)));
    return vec4(seen, pow(max(dot(r, uShineSun), 0.0), 120.0) * (1.0 - uShineNight));
  }
  float shineEdge(vec3 n, vec3 v) { return pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0); }`;
