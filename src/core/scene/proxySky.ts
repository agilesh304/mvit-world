import * as THREE from 'three';
import { sharedUniforms } from '../world/materials';
import { buildWorldPalette, type PalettePatch, type WorldPalette } from '../world/palette';

/**
 * The daytime sky dimmed to night for a World Countdown and brought back ("sun gives proxy", seasons/newYear/world.ts). The season's layer
 * only says how far (`want`); CampusWorld blends the light and Lookdev puts it on the sun and the sky light, both inside the frame loop: no
 * React palette, so the sun's shadow map is never thrown away and drawn again, and the sun keeps its place while it dims to a moon. At 0 the
 * hour's own palette is put back exactly as it was
 */
export const proxySky: {
  /** 0 the hour's own light, 1 the show's night */
  want: number;
  /** the blended palette on the campus now, null with the hour's own */
  live: WorldPalette | null;
  /** goes up with every change of `live` */
  version: number;
} = { want: 0, live: null, version: 0 };

/** The hours it passes through: a quick sunset, then the evening the fireworks are made for */
export const PROXY_HOURS = { dusk: '18:20', night: '19:40' } as const;
/** A sky already this dark needs no proxy */
export const PROXY_DARK = 0.9;
/** The light changes in steps this fine: a held night costs nothing */
const STEP = 1 / 160;

/** Kept from the hour's own palette: where the sun stands (its shadows with it) and what is no light at all */
const KEPT = new Set<keyof WorldPalette>(['sunPosition', 'isNight', 'timeLabel', 'dayFactor', 'fogNear', 'fogFar']);
const _a = new THREE.Color();
const _b = new THREE.Color();

/** `a` turned into `b` by `k`: every colour and every strength of the light */
export function mixPalettes(a: WorldPalette, b: WorldPalette, k: number): WorldPalette {
  const out = { ...a } as Record<string, unknown>;
  for (const key of Object.keys(a) as Array<keyof WorldPalette>) {
    if (KEPT.has(key)) continue;
    const [x, y] = [a[key], b[key]];
    if (typeof x === 'number' && typeof y === 'number') out[key] = x + (y - x) * k;
    else if (typeof x === 'string' && typeof y === 'string' && x !== y) out[key] = `#${_a.set(x).lerp(_b.set(y), k).getHexString()}`;
  }
  return out as unknown as WorldPalette;
}

/** One campus palette's way into the proxy night and back */
export class ProxyBlend {
  private at = 0;
  private from: WorldPalette;
  private readonly dusk: WorldPalette;
  private readonly night: WorldPalette;

  constructor(
    private readonly base: WorldPalette,
    patch?: PalettePatch
  ) {
    this.from = base;
    // the hour's own sun, in both: it dims where it stands
    const kept = Object.fromEntries([...KEPT].map((key) => [key, base[key]])) as Partial<WorldPalette>;
    this.dusk = { ...buildWorldPalette(PROXY_HOURS.dusk, patch), ...kept };
    this.night = { ...buildWorldPalette(PROXY_HOURS.night, patch), ...kept };
  }

  /** Dimmed at all */
  get on(): boolean {
    return this.at > 0;
  }

  /** The palette for `want` when it has changed (the hour's own at 0), else null */
  step(want: number): WorldPalette | null {
    const k = this.base.nightFactor >= PROXY_DARK ? 0 : Math.round(Math.min(1, Math.max(0, want)) / STEP) * STEP;
    if (k === this.at) return null;
    // the windows wake by the live clock (App): taken up where they are, and given back there
    if (this.at === 0) this.from = { ...this.base, windowWake: sharedUniforms.uWindowWake.value };
    this.at = k;
    if (k === 0) return this.from;
    return k < 0.5 ? mixPalettes(this.from, { ...this.dusk, windowWake: Math.max(this.from.windowWake, this.dusk.windowWake) }, k * 2) : mixPalettes({ ...this.dusk, windowWake: Math.max(this.from.windowWake, this.dusk.windowWake) }, this.night, k * 2 - 1);
  }
}
