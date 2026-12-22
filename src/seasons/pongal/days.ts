import type { PalettePatch } from '../../core/world/palette';

/**
 * Pongal on campus, in India's time: its window (seasons/calendar.ts), which of its four days it is, the fortunes' turn and the golden
 * morning. Pure: no React, no three.js, no network, so verify plays every hour of it.
 */
export const PONGAL = {
  /** 00:00 on January 14 to the end of January 17, IST */
  from: [1, 14] as [number, number],
  to: [1, 17] as [number, number],
};

/** Bhogi, Thai Pongal, Mattu Pongal and Kaanum Pongal; `pongal` is the greeting for any other moment (a preview, a year not listed below) */
export type PongalDay = 'bhogi' | 'thai' | 'mattu' | 'kaanum' | 'pongal';
/** Thai Pongal's day in January. It goes by the sun, so it falls on the 14th or the 15th: a year that is not here gets the general greeting */
const THAI: Readonly<Record<number, number>> = { 2027: 15 };
const FOUR: readonly PongalDay[] = ['bhogi', 'thai', 'mattu', 'kaanum'];

const inIndia = (now: Date): Date => new Date(now.getTime() + 5.5 * 3600e3);
export function pongalDayAt(now: Date = new Date()): PongalDay {
  const d = inIndia(now);
  const thai = THAI[d.getUTCFullYear()];
  if (!thai || d.getUTCMonth() !== 0) return 'pongal';
  return FOUR[d.getUTCDate() - thai + 1] ?? 'pongal';
}

/** The year of the Pongal that is on, or of the next one (a preview in December speaks of January's) */
export function pongalYearAt(now: Date = new Date()): number {
  const d = inIndia(now);
  const past = d.getUTCMonth() > 0 || d.getUTCDate() > PONGAL.to[1];
  return d.getUTCFullYear() + (past ? 1 : 0);
}

/** How many Pongal fortunes there are, in each voice (copy/dictionary.ts `pongal.palan`) */
export const PALAN_COUNT = 10;
/** "Pongalo Pongal!" is over the pot this long, seconds (index.css .pongal-cheer); the fortune comes after it */
export const CHEER_SECONDS = 2.4;
/** The fortune of the `n`th boil of a day: the day picks where to start, so friends on one campus open the same one first */
export function palanAt(now: Date, n: number): number {
  const day = Math.floor(inIndia(now).getTime() / 864e5);
  return (((day * 7 + n * 3) % PALAN_COUNT) + PALAN_COUNT) % PALAN_COUNT;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 0..1 of the festival's gold over the campus at an IST hour: up with the sun, full from seven till ten, a softer one late in the afternoon */
export function pongalGold(hour: number): number {
  const morning = smooth(5.3, 6.7, hour) * (1 - smooth(9.9, 12.6, hour));
  const evening = 0.5 * smooth(15, 16.6, hour) * (1 - smooth(17.7, 18.4, hour));
  return Math.max(morning, evening);
}

/** Two `#rrggbb` colours mixed, `k` of the second */
function mix(a: string, b: string, k: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
}
/** The golden Pongal morning: sun, haze and bounce light warmed over the hour's own palette. Noon and night stay exactly as they are */
export const pongalLight: PalettePatch = (base, hour) => {
  const k = pongalGold(hour);
  if (k <= 0) return {};
  const horizon = mix(base.skyHorizon, '#ffd596', 0.62 * k);
  return {
    skyTop: mix(base.skyTop, '#5f9fd0', 0.3 * k),
    skyHorizon: horizon,
    fogColor: horizon,
    sunColor: mix(base.sunColor, '#ffc163', 0.6 * k),
    sunIntensity: base.sunIntensity * (1 + 0.06 * k),
    hemiSky: mix(base.hemiSky, '#ffe6c2', 0.42 * k),
    hemiGround: mix(base.hemiGround, '#c8935a', 0.45 * k),
    haze: base.haze + 0.3 * k,
  };
};
