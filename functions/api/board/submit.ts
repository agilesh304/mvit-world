import { json, rpc, sha256Hex, smallJson, type SupabaseEnv } from '../../../src/server/supabase';
import { BOARD, boardDept, boardName, checkRun } from '../../../src/server/boardRules';
import { DEVICE_KEY, istDay } from '../chat/send';
import { countsHere, mayCountVisit } from '../visits';
import type { EdgeCache } from '../votes';
import { boardKey } from './top';

/**
 * Last Bench Dodge's global board: `POST /api/board/submit` with `{ game: 'dodge', key, name, dept, score, secs, close, blocks }` after a run.
 *
 * - **Our pages only**: by Origin or Referer, or the game's own same-origin fetch (`mayCountVisit`); anything else 403.
 * - **The run is checked** against the game's rules (src/server/boardRules.ts `checkRun`): a score its seconds cannot hold is refused.
 * - **Production only writes.** A Preview deploy shares Production's Supabase project, so there the run is checked and answered
 *   `{ ok: true, saved: false, preview: true }`: testing Preview never puts a score on the live board.
 * - **Names** go through the chat's word list (`boardName`): missing or listed reads "Explorer".
 * - Postgres (`board_submit`) keeps the device's best for the IST day and holds the daily rate: 40 runs a device (sha-256 of its secret,
 *   never the secret) and 300 an IP hash (salted with `CHAT_SALT` and the day; the IP itself is never stored).
 *
 * Answers: `{ ok: true, saved: true, best, top }` (`top`: the new all-time #1), or `{ ok: false, why }` with 200 (`shape`, `implausible`,
 * `rate`, `off`: no Supabase or 002_nextgen.sql not run), so the page's console stays clean.
 */
interface BoardEnv extends SupabaseEnv {
  CHAT_SALT?: string;
}
interface Context {
  request: Request;
  env: BoardEnv;
}

const edgeCache = (): (EdgeCache & { delete?(r: Request): Promise<boolean> }) | null => {
  try {
    return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  } catch {
    return null;
  }
};

export async function boardSubmitReply(request: Request, env: BoardEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now, cache = edgeCache()): Promise<Response> {
  if (!mayCountVisit(request)) return json({ ok: false, why: 'origin' }, 403);
  const body = await smallJson(request);
  if (!body || body.game !== BOARD.param || typeof body.key !== 'string' || !DEVICE_KEY.test(body.key)) return json({ ok: false, why: 'shape' });
  const run = checkRun(body);
  if (!run.ok) return json({ ok: false, why: run.why });
  if (!countsHere(request)) return json({ ok: true, saved: false, preview: true });
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, why: 'off' });
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const salt = env.CHAT_SALT?.trim() || 'mvit-board';
  const [device, ipDay] = await Promise.all([sha256Hex(`mvit-board-device|${body.key}`), sha256Hex(`${salt}|board|${istDay(now())}|${ip}`)]);
  const res = await rpc<{ ok?: boolean; best?: number; top?: boolean; why?: string }>(
    env,
    'board_submit',
    { p_game: BOARD.game, p_device: device, p_ip_day: ipDay, p_name: boardName(body.name), p_dept: boardDept(body.dept), p_score: run.run.score },
    fetcher
  );
  if (!res || typeof res !== 'object') return json({ ok: false, why: 'off' });
  if (res.ok !== true) return json({ ok: false, why: res.why === 'rate' ? 'rate' : 'off' });
  // this data centre's copies of the lists go, so the next look shows the new score
  for (const scope of ['today', 'all'] as const) await cache?.delete?.(boardKey(request, scope)).catch(() => false);
  return json({ ok: true, saved: true, best: typeof res.best === 'number' ? res.best : run.run.score, top: res.top === true });
}

export const onRequestPost = ({ request, env }: Context): Promise<Response> => boardSubmitReply(request, env);
