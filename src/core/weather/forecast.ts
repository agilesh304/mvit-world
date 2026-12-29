/**
 * The weather over the campus, as the forecast has it: the hours our own `/api/weather` answers with (functions/api/weather.ts asks
 * Open-Meteo), and what one of them means in the game. No React, no three: the server function reads this file too.
 */

/** One hour: temperature (°C), rain fallen in the hour before it (mm), WMO weather code, cloud (%), wind (km/h) */
export type ForecastHour = readonly [temp: number, rain: number, code: number, cloud: number, wind: number];
export interface Forecast {
  /** Unix seconds of the first hour */
  from: number;
  hours: readonly ForecastHour[];
}

export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'storm';
export const WEATHER_KINDS: readonly WeatherKind[] = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'storm'];

export interface Weather {
  kind: WeatherKind;
  /** share of the sky under cloud, 0..1 */
  cloud: number;
  /** how hard it rains, 0 dry .. 1 a downpour */
  rain: number;
  /** how wet the ground is: with the rain, and for an hour after it */
  wet: number;
  /** 0..1 */
  fog: number;
  /** km/h */
  wind: number;
  /** whole °C, null where a test link made the weather up */
  temp: number | null;
}

/** Less than this in an hour (mm) is a cloud, not rain: the model's own noise */
export const DRY_MM = 0.15;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const fine = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;

/** Open-Meteo's own answer in our shape; null when it is not one (an error page, a hole in the hours) */
export function forecastOf(raw: unknown): Forecast | null {
  const h = (raw as { hourly?: Record<string, unknown> } | null)?.hourly;
  if (!h || typeof h !== 'object') return null;
  const cols = [h.time, h.temperature_2m, h.precipitation, h.weather_code, h.cloud_cover, h.wind_speed_10m];
  if (!cols.every(Array.isArray)) return null;
  const [time, temp, rain, code, cloud, wind] = cols as unknown[][];
  const n = Math.min(72, time.length);
  const hours = Array.from({ length: n }, (_, i) => [temp[i], rain[i], code[i], cloud[i], wind[i]]);
  return readForecast({ from: time[0], hours });
}

/** Our own answer checked again in the page: a proxy's or an old build's reply never makes weather */
export function readForecast(raw: unknown): Forecast | null {
  const r = raw as { from?: unknown; hours?: unknown } | null;
  if (!r || typeof r !== 'object' || !fine(r.from, 1.6e9, 4e9) || !Array.isArray(r.hours) || r.hours.length < 2 || r.hours.length > 72) return null;
  const ok = r.hours.every((h) => Array.isArray(h) && h.length === 5 && fine(h[0], -10, 60) && fine(h[1], 0, 300) && fine(h[2], 0, 99) && fine(h[3], 0, 100) && fine(h[4], 0, 400));
  return ok ? { from: r.from, hours: r.hours as ForecastHour[] } : null;
}

const FALLING = (mm: number, code: number): number => (code >= 95 ? Math.max(0.6, clamp01(0.4 + mm / 8)) : mm >= DRY_MM ? clamp01(0.22 + mm / 5) : 0);

/** The weather at a moment (Unix seconds), null when the forecast does not reach it. It changes on the hour, never in between: only the temperature glides */
export function weatherAt(f: Forecast, at: number): Weather | null {
  const x = (at - f.from) / 3600;
  const i = Math.floor(x);
  if (!(i >= 0) || i + 1 >= f.hours.length) return null;
  const [now, next] = [f.hours[i], f.hours[i + 1]];
  const code = now[2];
  // the rain of an hour is written down at its end
  const rain = FALLING(next[1], code);
  const before = FALLING(now[1], i > 0 ? f.hours[i - 1][2] : 0);
  const cloud = clamp01(Math.max(now[3] / 100, rain > 0 ? 0.62 + 0.38 * rain : 0));
  const fog = code === 45 || code === 48 ? 1 : 0;
  const kind: WeatherKind = code >= 95 ? 'storm' : rain >= 0.42 ? 'rain' : rain > 0 ? 'drizzle' : fog ? 'fog' : cloud >= 0.75 ? 'cloudy' : cloud >= 0.3 ? 'partly' : 'clear';
  return { kind, cloud, rain, wet: Math.max(rain > 0 ? 0.55 + 0.45 * rain : 0, before > 0 ? 0.35 + 0.25 * before : 0), fog, wind: now[4], temp: Math.round(now[0] + (next[0] - now[0]) * (x - i)) };
}

/** `?weather=after`: the sun back and the ground still wet, as an hour after the rain is (Preview, local and the films) */
export const AFTER_RAIN: Weather = { kind: 'partly', cloud: 0.42, rain: 0, wet: 0.95, fog: 0, wind: 6, temp: null };
/** `?weather=rain` on Preview and here: one of each to look at, whatever it is like outside */
export const SAMPLE_WEATHER: Record<WeatherKind, Weather> = {
  clear: { kind: 'clear', cloud: 0.05, rain: 0, wet: 0, fog: 0, wind: 8, temp: null },
  partly: { kind: 'partly', cloud: 0.5, rain: 0, wet: 0, fog: 0, wind: 10, temp: null },
  cloudy: { kind: 'cloudy', cloud: 0.95, rain: 0, wet: 0, fog: 0, wind: 14, temp: null },
  fog: { kind: 'fog', cloud: 0.6, rain: 0, wet: 0.2, fog: 1, wind: 3, temp: null },
  drizzle: { kind: 'drizzle', cloud: 0.8, rain: 0.3, wet: 0.7, fog: 0, wind: 12, temp: null },
  rain: { kind: 'rain', cloud: 1, rain: 0.75, wet: 0.9, fog: 0, wind: 18, temp: null },
  storm: { kind: 'storm', cloud: 1, rain: 1, wet: 1, fog: 0, wind: 34, temp: null },
};
