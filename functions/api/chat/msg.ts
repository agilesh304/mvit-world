import { isNoteId } from '../../../src/core/chat/chatShape';
import { json, rpc, type SupabaseEnv } from '../../../src/server/supabase';
import { ourPage } from '../turn';

/**
 * The demo chat's read (docs/SUPABASE_PLAN.md): GET /api/chat/msg?id=<uuid> -> { ok: true, name, dept, body } | { ok: false }. The id came
 * over PeerJS, relayed by the hub to the addressee alone; the text comes only from here, after the server's filter. A hidden, reported,
 * blocked or week-old note reads as nothing.
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

export async function msgReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch): Promise<Response> {
  if (!ourPage(request)) return json({ ok: false }, 403);
  const id = new URL(request.url).searchParams.get('id');
  if (!isNoteId(id)) return json({ ok: false }, 400);
  const res = await rpc<{ name?: unknown; dept?: unknown; body?: unknown } | null>(env, 'chat_read', { p_id: id }, fetcher);
  if (!res || typeof res !== 'object' || typeof res.body !== 'string') return json({ ok: false }, 404);
  return json({ ok: true, name: String(res.name ?? 'Student').slice(0, 16), dept: String(res.dept ?? '').slice(0, 12), body: res.body.slice(0, 80) });
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => msgReply(request, env);
