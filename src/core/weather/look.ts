import * as THREE from 'three';
import type { WorldPalette } from '../world/palette';
import type { Weather } from './forecast';

/**
 * The hour's light under the hour's weather (forecast.ts): a grey sky takes the sun's strength and gives a little of it back from everywhere,
 * rain and fog close the distance. Pure, so the hour's own palette stays what it is; laid over the campus's palette only, never over a scene of
 * its own (the league's night, the classroom, the hall, the morning ride, the title).
 */
const { smoothstep, lerp } = THREE.MathUtils;
const _c = new THREE.Color();
const _g = new THREE.Color();

/** A colour taken `k` of the way to the grey a cloud would make of it, as bright as it was times `dim` */
function greyed(hex: string, k: number, dim: number): string {
  _c.set(hex);
  const l = (_c.r * 0.2126 + _c.g * 0.7152 + _c.b * 0.0722) * dim;
  return `#${_c.lerp(_g.setRGB(l * 0.95, l, l * 1.08), k).getHexString()}`;
}

/** At night the fog stays thin enough for fireworks over the campus to be seen from the gate */
export const NIGHT_FOG = 0.0062;

export function weatherLook(base: WorldPalette, w: Weather | null): WorldPalette {
  if (!w) return base;
  const day = 1 - base.nightFactor;
  // fog hides the sky as a closed one does
  const grey = Math.max(smoothstep(w.cloud, 0.5, 1), 0.75 * w.fog);
  const clear = 1 - smoothstep(w.cloud, 0.05, 0.4);
  const k = grey * lerp(0.55, 0.86, day);
  const dim = 1 - grey * (0.1 + 0.22 * w.rain) * day;
  const fog = base.fogDensity * (1 - 0.18 * clear) + w.rain * 0.0034 + w.fog * 0.016;
  return {
    ...base,
    skyTop: greyed(base.skyTop, k, lerp(1, 1.75, grey * day) * dim),
    skyHorizon: greyed(base.skyHorizon, k, dim * 0.96),
    fogColor: greyed(base.fogColor, k, dim * 0.96),
    fogDensity: base.nightFactor > 0.5 ? Math.min(fog, NIGHT_FOG) : fog,
    sunColor: greyed(base.sunColor, k * 0.8, 1),
    sunIntensity: base.sunIntensity * (1 + 0.05 * clear) * (1 - grey * lerp(0.35, 0.74, day)),
    hemiSky: greyed(base.hemiSky, k * 0.85, 1),
    hemiGround: greyed(base.hemiGround, k * 0.6, 1),
    hemiIntensity: base.hemiIntensity * (1 + 0.16 * grey * day) * (1 - 0.14 * w.rain * day),
    haze: base.haze * (1 - 0.9 * grey),
    // the sky shader's own scale: 0.55 is the game's fair sky, 2 and more a closed one
    cloudCover: w.cloud < 0.5 ? lerp(0.12, 0.62, w.cloud * 2) : lerp(0.62, 2.3, grey),
    afterglow: `#${_c.set(base.afterglow).multiplyScalar(1 - 0.85 * grey).getHexString()}`,
    wet: w.wet,
    rain: w.rain,
  };
}
