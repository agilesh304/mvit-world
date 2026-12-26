import { BEAT, readBeat } from '../../src/core/telemetry/shape';
import { json, rpcTold, smallJson, type SupabaseEnv } from '../../src/server/supabase';
import { countsHere, mayCountVisit } from './visits';

/**
 * A visit's report (src/core/telemetry): `POST /api/telemetry`, once a minute at most, into one row per visit (supabase/004_ops_analytics.sql
 * `campus_beat`). It answers 204 whatever happens to it, so the game's console stays clean with no database, without 004 run, or with Supabase
 * down. Never KV: its few daily writes are the votes'.
 *
 * - who may write: our pages by Origin or Referer, or the game's own same-origin fetch on our hosts (`mayCountVisit`); others get 403
 * - what is written is only what `readBeat` lets through: two random ids, fixed words, a clamped number. Never the caller's address
 * - a Preview deploy's visits are marked `is_preview` by this server, whatever the page said, and /ops keeps them apart from the live ones
 * - a visit writes at most every few seconds here, and after a miss this instance leaves Supabase alone for a minute
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}
/** A visit's reports in ten seconds that are written: the minute's and the one on leaving, never a flood */
export const BEATS_IN_10S = 3;
export const MISS_REST_S = 60;
const lately = new Map<string, { from: number; n: number }>();
let restUntil = 0;

const done = (): Response => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

function tooMany(sid: string, now: number): boolean {
  if (lately.size > 5000) lately.clear();
  const l = lately.get(sid);
  if (!l || now - l.from > 10_000) {
    lately.set(sid, { from: now, n: 1 });
    return false;
  }
  return ++l.n > BEATS_IN_10S;
}

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function telemetryReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!mayCountVisit(request)) return json({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' }, 403);
  const beat = readBeat(await smallJson(request, BEAT.maxBytes));
  const t = now();
  if (!beat || t < restUntil || tooMany(beat.sid, t)) return done();
  const { miss } = await rpcTold(env, 'campus_beat', {
    p_id: beat.sid, p_visitor: beat.vid, p_secs: beat.secs, p_zones: beat.zones, p_actions: beat.actions, p_device: beat.device, p_quality: beat.quality, p_voice: beat.voice,
    p_entry: beat.entry, p_preview: beat.is_preview || !countsHere(request),
  }, fetcher);
  if (miss) restUntil = t + MISS_REST_S * 1000;
  return done();
}
/** Verify: forget the visits and the rest */
export const forgetTelemetry = (): void => {
  lately.clear();
  restUntil = 0;
};

export const onRequestPost = ({ request, env }: Context): Promise<Response> => telemetryReply(request, env);
