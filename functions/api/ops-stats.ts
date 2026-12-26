import { OPS_DAYS, readSummary, type OpsReply } from '../../src/core/telemetry/summary';
import { json, rpcTold, sha256Hex, type SupabaseEnv } from '../../src/server/supabase';
import { mayReadConfig } from './config';

/**
 * The owner's figures for /ops: `GET /api/ops-stats?days=1|7|30|90&scope=live|preview` with the passcode in the `x-ops-key` header (never in
 * the address, where histories and logs keep it). All the counting is Postgres's (`get_ops_summary`, supabase/004_ops_analytics.sql), so this
 * function only checks, asks once and passes on what `readSummary` knows.
 *
 * The passcode is `ADMIN_STATS_KEY` if the Pages project has it, else the simple default below: enough for figures with no names in them,
 * and to be replaced by the variable whenever the owner likes. Ten wrong ones from an address in five minutes, on this instance, and it
 * stops listening to that address for the rest of them.
 *
 * Answer: 200 `{ why, summary }` (`why`: `ok`, `setup` when Supabase is not set up here or 004 has not been run, `down`), 401 for a wrong
 * or missing passcode, 429 after too many, 403 for other sites' pages.
 */
export type OpsEnv = SupabaseEnv & { ADMIN_STATS_KEY?: string };
interface Context {
  request: Request;
  env: OpsEnv;
}
export const DEFAULT_PASSCODE = 'gazebo-chai-2027';
export const WRONG = { most: 10, forMs: 5 * 60_000 } as const;
const wrong = new Map<string, { from: number; n: number }>();

/** Compared as digests, all of them to the end: how long it takes says nothing about how much was right */
async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function opsReply(request: Request, env: OpsEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!mayReadConfig(request)) return json({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' }, 403);
  const who = request.headers.get('cf-connecting-ip') ?? '';
  const t = now();
  const tries = wrong.get(who);
  if (tries && t - tries.from > WRONG.forMs) wrong.delete(who);
  else if (tries && tries.n >= WRONG.most) return json({ error: 'too many tries, wait five minutes' }, 429);
  const given = (request.headers.get('x-ops-key') ?? '').slice(0, 200);
  if (!given || !(await same(given, env.ADMIN_STATS_KEY?.trim() || DEFAULT_PASSCODE))) {
    if (given) {
      if (wrong.size > 2000) wrong.clear();
      const w = wrong.get(who);
      wrong.set(who, { from: w?.from ?? t, n: (w?.n ?? 0) + 1 });
    }
    return json({ error: 'passcode' }, 401);
  }
  wrong.delete(who);
  const q = new URL(request.url).searchParams;
  const days = OPS_DAYS.find((d) => d === Number(q.get('days'))) ?? 7;
  const { data, miss } = await rpcTold(env, 'get_ops_summary', { p_days: days, p_preview: q.get('scope') === 'preview' }, fetcher);
  const summary = readSummary(data);
  return json({ why: summary ? 'ok' : miss === 'off' || miss === 'missing' ? 'setup' : 'down', summary } satisfies OpsReply);
}
/** Verify: forget the wrong tries */
export const forgetOps = (): void => wrong.clear();

export const onRequestGet = ({ request, env }: Context): Promise<Response> => opsReply(request, env);
