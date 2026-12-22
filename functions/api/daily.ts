import { rpc, type SupabaseEnv } from '../../src/server/supabase';
import bankFile from '../../src/core/data/dailyBank.json';
import { bankPack, istDate, packOf, type DailyBank } from '../../src/core/data/daily';
import { mayReadConfig } from './config';
import type { EdgeCache } from './votes';

/**
 * The day's paper, concept and notices: `GET /api/daily` -> `DailyPack` (src/core/data/daily.ts) for the calendar day in India by this
 * server's clock, from Supabase `daily_read` (supabase/003_daily_autopilot.sql). The browser talks to this only, never to Supabase or to a
 * news site.
 *
 * It always answers 200 with something whole for today: whatever Supabase does not have (not set up, no row, slow, down, paused) comes from
 * the bank bundled with this file, picked by the date, the same one the app carries.
 *
 * Kept at the edge (`caches.default`) for `DAILY_KEEP_S` (15 minutes) per data centre, host and day; `X-Daily-Cache` says HIT or MISS. An
 * answer without Supabase is kept a minute only, so a short outage or a first set-up does not linger. Pages of other sites get 403.
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}
const bank = bankFile as unknown as DailyBank;
export const DAILY_KEEP_S = 15 * 60;
export const DAILY_RETRY_S = 60;

const edgeCache = (): EdgeCache | null => {
  try {
    return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
};
const reply = (body: unknown, status = 200, from = 'MISS') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-daily-cache': from } });

/** The edge copy's key: one per host and day, an address no page asks for */
export const dailyKey = (request: Request, day: string): Request => new Request(new URL(`/api/daily?day=${day}&kept=1`, request.url).toString(), { method: 'GET' });

export async function dailyReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, cache: EdgeCache | null = edgeCache(), now: () => number = Date.now): Promise<Response> {
  if (!mayReadConfig(request)) return reply({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' }, 403, 'NONE');
  const day = istDate(now());
  const key = dailyKey(request, day);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return reply(await hit.json(), 200, 'HIT');
    } catch {
      // a broken copy: ask again
    }
  }
  const raw = await rpc(env, 'daily_read', { p_day: day }, fetcher);
  const pack = raw === null ? bankPack(bank, day) : packOf(raw, bank, day);
  if (cache) {
    try {
      const keep = raw === null ? DAILY_RETRY_S : DAILY_KEEP_S;
      await cache.put(key, new Response(JSON.stringify(pack), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${keep}` } }));
    } catch {
      // no edge copy this time
    }
  }
  return reply(pack);
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => dailyReply(request, env);
