import { forecastOf, readForecast, type Forecast } from '../../src/core/weather/forecast';
import { mayReadConfig } from './config';
import type { EdgeCache } from './votes';

/**
 * The weather over the campus: `GET /api/weather` -> `Forecast` (src/core/weather/forecast.ts), two days hour by hour from Open-Meteo (no
 * account, no key; CC BY 4.0, named in the credits). The browser asks this only, so no visitor's address goes to them, and they are told
 * nothing but a place on the map.
 *
 * Kept at the edge for `WEATHER_KEEP_S` (30 minutes) per data centre and host, and once more for `WEATHER_LAST_S` as the last good one, which is
 * served while Open-Meteo is slow, down or refuses. Without either it answers 200 with `{"hours":null}`: the page keeps its fair sky.
 * Pages of other sites get 403. No GitHub Action, no Worker, no secret.
 */
interface Context {
  request: Request;
}
export const WEATHER_KEEP_S = 30 * 60;
export const WEATHER_LAST_S = 12 * 3600;
export const WEATHER_WAIT_MS = 4000;
export const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=11.91&longitude=79.63&hourly=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m&timezone=Asia%2FKolkata&timeformat=unixtime&forecast_days=2';

const edgeCache = (): EdgeCache | null => {
  try {
    return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
};
const reply = (body: unknown, status = 200, from = 'MISS') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-weather-cache': from } });

/** The edge copies' addresses, which no page asks for: the fresh one, and the last good one */
export const weatherKey = (request: Request, which: 'fresh' | 'last'): Request => new Request(new URL(`/api/weather?kept=${which}`, request.url).toString(), { method: 'GET' });

export async function weatherReply(request: Request, fetcher: typeof fetch = fetch, cache: EdgeCache | null = edgeCache()): Promise<Response> {
  if (!mayReadConfig(request)) return reply({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' }, 403, 'NONE');
  const kept = async (which: 'fresh' | 'last'): Promise<Forecast | null> => {
    try {
      const hit = await cache?.match(weatherKey(request, which));
      return hit ? readForecast(await hit.json()) : null;
    } catch {
      return null; // a broken copy: as if there were none
    }
  };
  const fresh = await kept('fresh');
  if (fresh) return reply(fresh, 200, 'HIT');
  let forecast: Forecast | null = null;
  try {
    const res = await fetcher(WEATHER_URL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WEATHER_WAIT_MS) });
    if (res.ok) forecast = forecastOf(await res.json());
  } catch {
    // slow or down
  }
  if (!forecast) {
    const last = await kept('last');
    return last ? reply(last, 200, 'LAST') : reply({ hours: null });
  }
  for (const [which, keep] of [['fresh', WEATHER_KEEP_S], ['last', WEATHER_LAST_S]] as const) {
    try {
      await cache?.put(weatherKey(request, which), new Response(JSON.stringify(forecast), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${keep}` } }));
    } catch {
      // no edge copy this time
    }
  }
  return reply(forecast);
}

export const onRequestGet = ({ request }: Context): Promise<Response> => weatherReply(request);
