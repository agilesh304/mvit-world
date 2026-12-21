import { rpc, type SupabaseEnv } from '../../src/server/supabase';
import { mayReadConfig } from './config';
import { ourPage } from './turn';

/**
 * The campus visit counter (supabase/003_visits.sql): `POST /api/visits` counts one visit and answers the new total, `GET /api/visits`
 * only reads it. The game posts once per browser session (`sessionStorage`, src/core/data/visits.ts) and reads on a refresh in the same tab.
 * Supabase is called from here only (Option A, docs/SUPABASE_PLAN.md); the browser never talks to it, and no third party is involved.
 *
 * Only Production counts (`mvit-world.pages.dev`): Preview deploys share its Supabase project, so there a POST only reads, and testing
 * Preview never adds to the live total (AGENTS.md: live data stays out of tests).
 *
 * Answer: `{ visits: number }`, or `{ visits: null }` (still 200, so the browser logs nothing) when Supabase is not set up, slow or down, or
 * 003_visits.sql has not been run: the pill simply stays hidden. Pages of other sites get 403, like every endpoint (`ourPage`, Sec-Fetch-Site).
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

const PRODUCTION_HOST = 'mvit-world.pages.dev';
const NOT_OURS = JSON.stringify({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' });

/**
 * Who may count a visit: our pages by Origin or Referer, or the game's own same-origin fetch on one of our hosts (where a privacy setting
 * strips the Referer). Stricter than reading: a typed URL (`Sec-Fetch-Site: none`) can read the total but never count, and another site
 * (`cross-site`) or bare curl gets 403
 */
export function mayCountVisit(request: Request): boolean {
  if (ourPage(request)) return true;
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return false;
  try {
    const host = new URL(request.url).hostname;
    return host === PRODUCTION_HOST || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host);
  } catch {
    return false;
  }
}

/** A total as Postgres sends it (a bigint can come as a number or a string): a whole number from 0 up, else null */
export function readVisits(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && /^\d{1,15}$/.test(raw) ? Number(raw) : NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** A read is kept a few seconds by this instance, so a burst of refreshes is one call; a count is never kept */
export const VISITS_KEEP_S = 15;
let memo: { until: number; visits: number } | null = null;

const reply = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const total = (visits: number | null) => reply(JSON.stringify({ visits }));

/** A count is real only on the main host; a preview deploy reads instead */
export function countsHere(request: Request): boolean {
  try {
    return new URL(request.url).hostname === PRODUCTION_HOST;
  } catch {
    return false;
  }
}

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function visitsReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  const post = request.method === 'POST';
  if (!(post ? mayCountVisit(request) : mayReadConfig(request))) return reply(NOT_OURS, 403);
  const counting = post && countsHere(request);
  if (!counting && memo && now() < memo.until) return total(memo.visits);
  const visits = readVisits(await rpc(env, counting ? 'increment_visit' : 'visit_count', {}, fetcher));
  if (visits !== null) memo = { until: now() + VISITS_KEEP_S * 1000, visits: Math.max(visits, memo?.visits ?? 0) };
  return total(visits);
}
/** Verify: forget the kept total */
export const forgetVisits = (): void => {
  memo = null;
};

export const onRequestGet = ({ request, env }: Context): Promise<Response> => visitsReply(request, env);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => visitsReply(request, env);
