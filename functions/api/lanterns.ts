import { rpc, type SupabaseEnv } from '../../src/server/supabase';
import { nyLive, nyPhaseAt, nyYear } from '../../src/seasons/newYear/schedule';
import { mayReadConfig } from './config';
import { countsHere, mayCountVisit, readVisits } from './visits';

/**
 * New Year's wish lanterns (supabase/004_lanterns.sql): `POST /api/lanterns` counts one lantern let go and answers the new total, `GET`
 * only reads it. The game posts once per lantern, and its own limits (seasons/newYear/sky.ts NY_LIMITS) allow one every 20 s, three a
 * minute. The same posture as /api/visits (functions/api/visits.ts), on purpose:
 *
 * - who may count: our pages by Origin or Referer, or the game's same-origin fetch on our hosts (`mayCountVisit`); others get 403
 * - only Production counts (`mvit-world.pages.dev`): a Preview deploy shares its Supabase, so there a POST only reads
 * - only while the party is on by the server's own clock (Dec 30 00:00 to Jan 2 23:59 IST): `?newyear=1` on another day never counts
 * - the year is the server's (the New Year that midnight begins), never the browser's
 * - one count per caller in a few seconds on this instance, so a script cannot spin it
 *
 * Answer: `{ lanterns: number }`, or `{ lanterns: null }` (still 200) when Supabase is not set up or 004_lanterns.sql has not been run: the
 * pill simply stays hidden. Supabase is called from here only; the browser never talks to it.
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

const NOT_OURS = JSON.stringify({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' });
export const LANTERNS_KEEP_S = 15;
/** A caller's counts this close together are one */
export const LANTERN_GAP_S = 8;
let memo: { until: number; year: number; lanterns: number } | null = null;
const lastBy = new Map<string, number>();

const reply = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const total = (lanterns: number | null) => reply(JSON.stringify({ lanterns }));

/** Whether this caller counted a moment ago (by the address Cloudflare saw; kept only in this instance's memory, a few seconds) */
function tooSoon(request: Request, now: number): boolean {
  const who = request.headers.get('cf-connecting-ip') ?? '';
  if (!who) return false;
  if (lastBy.size > 2000) lastBy.clear();
  const last = lastBy.get(who);
  if (last !== undefined && now - last < LANTERN_GAP_S * 1000) return true;
  lastBy.set(who, now);
  return false;
}

export async function lanternsReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  const post = request.method === 'POST';
  if (!(post ? mayCountVisit(request) : mayReadConfig(request))) return reply(NOT_OURS, 403);
  const t = now();
  const year = nyYear(t);
  const counting = post && countsHere(request) && nyLive(nyPhaseAt(t)) && !tooSoon(request, t);
  if (!counting && memo && memo.year === year && t < memo.until) return total(memo.lanterns);
  const lanterns = readVisits(await rpc(env, counting ? 'release_lantern' : 'lantern_count', { p_year: year }, fetcher));
  if (lanterns !== null) memo = { until: t + LANTERNS_KEEP_S * 1000, year, lanterns: Math.max(lanterns, memo && memo.year === year ? memo.lanterns : 0) };
  return total(lanterns);
}
/** Verify: forget the kept total and the callers */
export const forgetLanterns = (): void => {
  memo = null;
  lastBy.clear();
};

export const onRequestGet = ({ request, env }: Context): Promise<Response> => lanternsReply(request, env);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => lanternsReply(request, env);
