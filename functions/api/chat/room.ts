import { postNote, roomLines, roomSlow, type ChatEnv } from '../../../src/server/chatPost';
import { json, smallJson } from '../../../src/server/supabase';
import { ourPage } from '../turn';

/**
 * The room's open chat (docs/SUPABASE_PLAN.md), for everybody on campus:
 *   GET  -> { ok: true, lines: RoomLine[], slow? } the newest lines, oldest first | { ok: false }
 *   POST { key, name, dept, text } -> { ok: true, line } | { ok: false, why }
 * The game asks again every few seconds (`src/core/chat/roomChat.ts`), so the room Worker has no part in it. Everything a message goes
 * through is in `src/server/chatPost.ts`; a report is `/api/chat/report`, the same as for a private note.
 */
interface Context {
  request: Request;
  env: ChatEnv;
}

export async function roomReply(request: Request, env: ChatEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!ourPage(request)) return json({ ok: false, why: 'off' }, 403);
  if (request.method === 'GET') {
    const lines = await roomLines(request.url, env, fetcher, now());
    return json(lines ? { ok: true, lines, ...(roomSlow() > 1 ? { slow: roomSlow() } : {}) } : { ok: false });
  }
  const body = await smallJson(request);
  const res = await postNote(request, body, env, request.url, fetcher, now());
  if (!res.ok) return json({ ok: false, why: res.why }, res.status ?? 200);
  return json({ ok: true, line: { id: res.id, who: res.who, name: res.name, dept: res.dept } });
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => roomReply(request, env);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => roomReply(request, env);
