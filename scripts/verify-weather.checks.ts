/**
 * The weather over the campus (src/core/weather, functions/api/weather.ts) and the picture's own work: the forecast read and refused, the edge
 * copies, the page without an answer, the light under every sky at every hour, the roofs the rain stops at, what it all costs, and Cinema's
 * passes. Nothing here asks Open-Meteo: every answer is made up
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { WEATHER_KEEP_S, WEATHER_LAST_S, WEATHER_URL, weatherReply } from '../functions/api/weather';
import type { EdgeCache } from '../functions/api/votes';
import { createStore } from '../src/core/activities/store';
import { COPY } from '../src/core/copy/dictionary';
import { PRODUCTION_HOST } from '../src/core/net/host';
import { SAMPLE_WEATHER, WEATHER_KINDS, forecastOf, readForecast, weatherAt, type Weather } from '../src/core/weather/forecast';
import { NIGHT_FOG, weatherLook } from '../src/core/weather/look';
import { createRainfall } from '../src/core/weather/rainfall';
import { ROOF_MAP, roofHeights } from '../src/core/weather/roofs';
import { createWeather } from '../src/core/weather/weatherLive';
import { CINEMA_PASSES } from '../src/core/scene/cinemaPass';
import { buildCampus } from '../src/core/world/build';
import { buildWorldPalette } from '../src/core/world/palette';

type Check = (name: string, ok: boolean, detail?: string) => void;
const FROM = 1_798_482_600; // Dec 29 2026, 00:00 in India
const HOURS: number[][] = [
  [25, 0, 1, 20, 8], [25, 0, 1, 40, 8], [24, 0, 3, 90, 8], [24, 0.4, 51, 80, 8], [24, 6, 63, 100, 20], [24, 0, 1, 30, 8], [23, 0, 45, 40, 2], [23, 0, 95, 100, 30], [23, 9, 1, 60, 10], [23, 0.1, 51, 30, 10], [23, 0, 0, 10, 5],
];
/** the hour's rain is written at its end, so hour 2 has hour 3's, and hour 7 is the storm */
const EXPECT = 'clear partly drizzle rain cloudy partly fog storm partly partly';
const answer = (hours = HOURS) => ({
  hourly: {
    time: hours.map((_, i) => FROM + i * 3600),
    ...Object.fromEntries(['temperature_2m', 'precipitation', 'weather_code', 'cloud_cover', 'wind_speed_10m'].map((k, i) => [k, hours.map((h) => h[i])])),
  },
});
const LIVE = `https://${PRODUCTION_HOST}`;
const ask = (headers: Record<string, string> = { origin: LIVE }) => new Request(`${LIVE}/api/weather`, { headers });
const luma = (hex: string) => {
  const c = new THREE.Color(hex);
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
};
const vivid = (hex: string) => {
  const c = new THREE.Color(hex);
  return (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / Math.max(0.001, c.r, c.g, c.b);
};

export async function weatherChecks(check: Check): Promise<void> {
  const f = forecastOf(answer())!;
  const at = (h: number) => weatherAt(f, FROM + h * 3600)!;
  const kinds = HOURS.slice(0, -1).map((_, i) => at(i + 0.5).kind).join(' ');
  check('the forecast\'s hours become skies: clear, cloud, drizzle, rain, fog and a storm each in its own hour, a trace of rain is a cloud, and an hour\'s rain falls in that hour',
    kinds === EXPECT, kinds);
  check('...the ground stays wet for the hour after the rain, then dries; the thermometer glides, the light changes on the hour only',
    at(3.5).rain > 0.9 && at(4.2).rain === 0 && at(4.2).wet > 0.3 && at(5.2).wet === 0 && at(0.1).cloud === at(0.9).cloud && weatherAt(f, FROM - 5) === null && weatherAt(f, FROM + 99 * 3600) === null, JSON.stringify([at(3.5), at(4.2)]));
  const bad: unknown[] = [null, 5, {}, { from: FROM }, { from: FROM, hours: [[25, 0, 1, 20, 8]] }, { from: 12, hours: HOURS }, { from: FROM, hours: [...HOURS, [25, 0, 1, null, 8]] }, { from: FROM, hours: [...HOURS, [900, 0, 1, 5, 8]] }, { from: FROM, hours: '<html>' }];
  check('an answer that is not a forecast is refused whole, from Open-Meteo or from us', bad.every((b) => readForecast(b) === null) && forecastOf({ error: true }) === null && forecastOf({ hourly: { time: [] } }) === null && readForecast(JSON.parse(JSON.stringify(f))) !== null);

  // ---- /api/weather
  let clock = 0;
  const kept = new Map<string, { body: string; until: number }>();
  const cache = {
    match: async (r: Request) => {
      const e = kept.get(r.url);
      return e && clock < e.until ? new Response(e.body) : undefined;
    },
    put: async (r: Request, res: Response) => void kept.set(r.url, { body: await res.text(), until: clock + Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0) }),
  } as unknown as EdgeCache;
  let asked: Array<{ url: string; init?: RequestInit }> = [];
  let up = true;
  const net = (async (url: string, init?: RequestInit) => {
    asked.push({ url: String(url), init });
    if (!up) throw new Error('down');
    return new Response(JSON.stringify(answer()));
  }) as unknown as typeof fetch;
  const faults: string[] = [];
  const get = async (r = ask()) => {
    const res = await weatherReply(r, net, cache);
    return { status: res.status, from: res.headers.get('x-weather-cache'), body: (await res.json()) as unknown };
  };
  const first = await get();
  if (first.from !== 'MISS' || !readForecast(first.body)) faults.push('first');
  if ((await get()).from !== 'HIT' || asked.length !== 1) faults.push('kept');
  clock += WEATHER_KEEP_S + 1;
  up = false;
  const last = await get();
  if (last.from !== 'LAST' || !readForecast(last.body)) faults.push('the last good one');
  clock += WEATHER_LAST_S;
  const none = await get();
  if (none.status !== 200 || readForecast(none.body) !== null) faults.push('nothing at all');
  if ((await get(ask({ origin: 'https://evil.example' }))).status !== 403 || (await get(ask({}))).status !== 403) faults.push('a foreign page');
  asked = asked.filter((a) => a.url !== WEATHER_URL || JSON.stringify(a.init?.headers) !== '{"accept":"application/json"}');
  if (asked.length || /mvit|key|@/i.test(WEATHER_URL)) faults.push('says too much');
  check('/api/weather: Open-Meteo once in half an hour, its last good answer while it is down, an empty one after that, 403 for other sites, and nothing about us in the question', faults.length === 0, faults.join(', '));

  // ---- the page
  const store = createStore<Weather | null>(null);
  const shelf = new Map<string, string>();
  const storage = { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v) };
  let now = (FROM + 1800) * 1000;
  let calls = 0;
  const page = (ok: boolean) => createWeather(store, { storage, now: () => now, fetcher: (async () => (calls++, ok ? new Response(JSON.stringify(f)) : new Response('<html>', { status: 200 }))) as unknown as typeof fetch });
  const dead = page(false);
  await dead.ask();
  const before = store.get();
  const live = page(true);
  await live.ask();
  await live.ask();
  const fair = store.get();
  now += 3 * 3600_000;
  const offline = page(false);
  offline.look();
  const later = store.get();
  await offline.ask();
  shelf.set('mvit_weather_v1', '{broken');
  store.set(null);
  page(false).look();
  check('the page: no answer is the game\'s own fair sky, one question in half an hour, and a kept forecast still knows the hour with no network',
    before === null && calls === 3 && fair?.kind === 'clear' && later?.kind === 'rain' && store.get() === null, `${before}, ${fair?.kind}, ${later?.kind}, ${calls} calls`);

  // ---- the light
  const faultsLight: string[] = [];
  for (const hour of ['00:10', '06:20', '08:00', '12:30', '16:45', '17:45', '18:40', '19:40', '23:59']) {
    const base = buildWorldPalette(hour);
    if (weatherLook(base, null) !== base) faultsLight.push(`${hour}: touched without weather`);
    for (const kind of WEATHER_KINDS) {
      const p = weatherLook(base, SAMPLE_WEATHER[kind]);
      for (const v of [p.sunIntensity, p.hemiIntensity, p.fogDensity, p.cloudCover, p.haze]) if (!Number.isFinite(v) || v < 0) faultsLight.push(`${hour} ${kind}: ${v}`);
      for (const c of [p.skyTop, p.skyHorizon, p.sunColor, p.hemiSky, p.hemiGround, p.afterglow]) if (!/^#[0-9a-f]{6}$/.test(c)) faultsLight.push(`${hour} ${kind}: ${c}`);
      if (p.nightFactor > 0.5 && p.fogDensity > NIGHT_FOG) faultsLight.push(`${hour} ${kind}: no fireworks to be seen`);
      if (p.sunPosition !== base.sunPosition || p.windowWake !== base.windowWake || p.timeLabel !== base.timeLabel) faultsLight.push(`${hour} ${kind}: the hour itself moved`);
    }
  }
  const noon = buildWorldPalette('12:30');
  const [clear, grey, wet] = (['clear', 'cloudy', 'rain'] as const).map((k) => weatherLook(noon, SAMPLE_WEATHER[k]));
  if (!(grey.sunIntensity < clear.sunIntensity * 0.45 && vivid(grey.skyTop) < vivid(clear.skyTop) * 0.5 && luma(wet.skyHorizon) < luma(grey.skyHorizon) && wet.fogDensity > grey.fogDensity && grey.wet === 0 && wet.wet > 0.5)) faultsLight.push('a grey noon');
  check('every sky at every hour is a whole palette: clouds take the sun and the blue, rain and fog close the distance, the night keeps clear enough for fireworks, and the hour stays the hour\'s', faultsLight.length === 0, faultsLight.slice(0, 4).join('; '));

  // ---- roofs and rain
  const { collider } = buildCampus();
  const t0 = performance.now();
  const roofs = roofHeights(collider);
  const ms = performance.now() - t0;
  const over = (x: number, z: number) => roofs[Math.floor((z - ROOF_MAP.minZ) / ROOF_MAP.cell) * ROOF_MAP.w + Math.floor((x - ROOF_MAP.minX) / ROOF_MAP.cell)];
  const rim = Array.from({ length: ROOF_MAP.w }, (_, x) => roofs[x]).every((v) => v === 0);
  check('rain lands on what is topmost: the ground at the gate and the plaza, the roof over the lobby and the tower, nothing on the map\'s rim (the highway beyond it is open)',
    over(0, 22) < 0.4 && over(6, 4) < 0.6 && over(0, -14) > 12 && rim && roofs.every(Number.isFinite), `gate ${over(0, 22).toFixed(2)}, plaza ${over(6, 4).toFixed(2)}, tower ${over(0, -14).toFixed(1)}, ${ms.toFixed(0)} ms`);
  const [full, fast] = [createRainfall(true), createRainfall(false)];
  full.set(0, 10);
  const hidden = !full.mesh.visible;
  full.set(0.5, 10);
  const tris = (r: typeof full) => ((r.mesh.geometry.index?.count ?? 0) / 3) * (r.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
  check('the rain is one draw call, hidden when it is dry, and Fast has less than half of it', hidden && full.mesh.visible && !Array.isArray(full.mesh.material) && tris(fast) * 2 < tris(full) && tris(full) <= 3000, `${tris(full)} and ${tris(fast)} triangles`);
  const layer = readFileSync('src/core/weather/WeatherLayer.tsx', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');
  check('the weather is the campus\'s and the road\'s only, never a game\'s, a class\'s, the hall\'s or the title\'s, and a page with ?time= or a film keeps the fair sky',
    /worldPalette === palette && <WeatherLayer/.test(app) && /!sampleWeather && !CINE && !timeParam/.test(app) && /TEST_PARAMS\.get\('weather'\)/.test(app));
  check('lightning is far off and rare: one soft flash in 16 seconds at the most, no strobe', /STORM = \{ from: 16, to: 42, fade: 0\.9/.test(layer) && !/setInterval|setTimeout/.test(layer));
  const said = [COPY.general, COPY.local].every((c) => WEATHER_KINDS.every((k) => c.weather.kinds[k].length > 2) && c.weather.hint.length > 10 && c.title.credits.lines.some((l) => /Open-Meteo\.com.*CC BY 4\.0/.test(l)));
  check('both voices name every sky, and the credits name Open-Meteo and its licence', said);

  // ---- the picture
  const world = readFileSync('src/core/world/CampusWorld.tsx', 'utf8');
  check('the distance really fades: the fog is on the scene itself, where three looks for it', /root\.fog = air/.test(world) && !/<fogExp2/.test(world));
  const chain = readFileSync('src/core/scene/cinemaPass.ts', 'utf8');
  const passes = (chain.match(/this\.draw\(gl, /g) ?? []).length;
  const eager = ['src/App.tsx', 'src/core/selfie/capture.ts', 'src/core/perf/BootCompile.tsx', 'src/core/scene/frame.ts'].filter((x) => /from '[^']*cinemaPass'|from '[^']*scene\/Cinema'/.test(readFileSync(x, 'utf8')));
  check('Cinema finishes the frame in four passes, counted with it, in a chunk of its own that Smooth and High never load; phones are not offered it',
    passes === CINEMA_PASSES && passes <= 4 && /gl\.info\.reset\(\)/.test(chain) && eager.length === 0 && /isHandheld\(\)\) return false/.test(readFileSync('src/core/perf/quality.ts', 'utf8')), `${passes} passes${eager.length ? `, loaded by ${eager}` : ''}`);
  const mats = readFileSync('src/core/world/materials.ts', 'utf8');
  check('the low sun\'s sheen and the light through the leaves are High\'s, and come out of the sun\'s own shadowed light', /#ifdef SURF_HIGH\s*\{\s*\/\/ what the sun does besides Lambert/.test(mats) && /vec3 sunOn = reflectedLight\.directDiffuse/.test(mats));
  const el = (h: string) => { const p = buildWorldPalette(h).sunPosition; return THREE.MathUtils.radToDeg(Math.asin(p[1] / Math.hypot(...p))); };
  check('the golden hour is low and long, noon as high as it was', el('17:30') > 14 && el('17:30') < 21 && el('12:20') > 60, `17:30 at ${el('17:30').toFixed(0)}, 12:20 at ${el('12:20').toFixed(0)} degrees`);
}
