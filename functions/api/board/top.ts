import { rpc, type SupabaseEnv } from '../../../src/server/supabase';
import { BOARD, readBoardRows } from '../../../src/server/boardRules';
import { mayReadConfig } from '../config';
import type { EdgeCache } from '../votes';

/**
 * Last Bench Dodge's global board: `GET /api/board/top?game=dodge&scope=today|all` -> `{ rows: [{ rank, name, dept, score }] }`, the top 10
 * of today (IST) or of all time (each device once, at its best), from Supabase `board_top` (supabase/002_nextgen.sql). The browser talks
 * to this only, never to Supabase.
 *
 * Kept at the edge (`caches.default`) for `BOARD.keepS` (30 s) per data centre, host and scope, so a busy classroom is a call or two a
 * minute. Without Supabase, or before 002_nextgen.sql has been run, the answer is `{ rows: null }` with 200: the game hides the board and
 * the console stays clean. Pages of other sites get 403 (`mayReadConfig`: Origin, Referer or Sec-Fetch-Site).
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

const edgeCache = (): EdgeCache | null => {
  try {
    return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
};
const reply = (body: unknown, status = 200, from = 'MISS') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-board-cache': from } });

/** The edge copy's key: one per host and scope, an address no page asks for */
export const boardKey = (request: Request, scope: 'today' | 'all'): Request =>
  new Request(new URL(`/api/board/top?game=${BOARD.param}&scope=${scope}&kept=1`, request.url).toString(), { method: 'GET' });

export async function boardTopReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, cache: EdgeCache | null = edgeCache()): Promise<Response> {
  if (!mayReadConfig(request)) return reply({ error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' }, 403, 'NONE');
  const q = new URL(request.url).searchParams;
  if (q.get('game') !== BOARD.param) return reply({ rows: null }, 200, 'NONE');
  const scope = q.get('scope') === 'all' ? 'all' : 'today';
  const key = boardKey(request, scope);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return reply(await hit.json(), 200, 'HIT');
    } catch {
      // a broken copy: ask again
    }
  }
  const rows = readBoardRows(await rpc(env, 'board_top', { p_game: BOARD.game, p_scope: scope, p_limit: BOARD.top }, fetcher));
  const body = { rows };
  if (cache) {
    try {
      await cache.put(key, new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', 'cache-control': `max-age=${BOARD.keepS}` } }));
    } catch {
      // no edge copy this time
    }
  }
  return reply(body);
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => boardTopReply(request, env);
