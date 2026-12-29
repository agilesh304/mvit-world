import { createStore, type Store } from '../activities/store';
import { readForecast, weatherAt, type Forecast, type Weather } from './forecast';

/**
 * The weather outside, in the page: asked of our own `/api/weather` on arrival, when the tab comes back and every half hour, kept on the
 * device so that a day without an answer still has yesterday's forecast for today, and read off the clock once a minute. `null` (no answer
 * yet, none kept, the forecast run out) is the game's own fair sky, exactly as it was before there was weather
 */
export const weatherNow: Store<Weather | null> = createStore<Weather | null>(null);

const KEY = 'mvit_weather_v1';
const ASK_EVERY_MS = 30 * 60_000;
const same = (a: Weather | null, b: Weather | null) => JSON.stringify(a) === JSON.stringify(b);

export interface WeatherDeps {
  fetcher: typeof fetch;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now(): number;
}

export function createWeather(store: Store<Weather | null>, { fetcher, storage, now }: WeatherDeps) {
  let forecast: Forecast | null = null;
  let asked = -Infinity;
  try {
    forecast = readForecast(JSON.parse(storage?.getItem(KEY) ?? 'null'));
  } catch {
    // nothing kept, or not ours
  }
  const look = () => {
    const next = forecast && weatherAt(forecast, now() / 1000);
    if (!same(next, store.get())) store.set(next);
  };
  const ask = async () => {
    if (now() - asked < ASK_EVERY_MS) return;
    asked = now();
    try {
      const res = await fetcher('/api/weather', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
      const next = res.ok ? readForecast(await res.json()) : null;
      if (next) {
        forecast = next;
        try {
          storage?.setItem(KEY, JSON.stringify(next));
        } catch {
          // a full or closed store: this visit has it all the same
        }
      }
    } catch {
      // offline: what is kept, or the fair sky
    }
    look();
  };
  return { look, ask };
}

/** Starts it; the answer stops it */
export function startWeather(): () => void {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // private mode
  }
  const w = createWeather(weatherNow, { fetcher: (...a) => fetch(...a), storage, now: Date.now });
  w.look();
  void w.ask();
  const timer = window.setInterval(() => {
    w.look();
    if (!document.hidden) void w.ask();
  }, 60_000);
  const back = () => {
    if (document.hidden) return;
    w.look();
    void w.ask();
  };
  document.addEventListener('visibilitychange', back);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', back);
  };
}
