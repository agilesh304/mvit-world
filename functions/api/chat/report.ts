import { isNoteId } from '../../../src/core/chat/chatShape';
import { json, rpc, sha256Hex, smallJson, type SupabaseEnv } from '../../../src/server/supabase';
import { DEVICE_KEY } from './send';
import { ourPage } from '../turn';

/**
 * The demo chat's report (docs/SUPABASE_PLAN.md): POST { key, id, reason } -> { ok }. The note is hidden at once (the reporter's screen
 * hides it before asking); a sender reported by two different devices is blocked (`chat_report`, supabase/001_chat.sql).
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

export async function reportReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch): Promise<Response> {
  if (!ourPage(request)) return json({ ok: false }, 403);
  const body = await smallJson(request);
  if (!body || typeof body.key !== 'string' || !DEVICE_KEY.test(body.key) || !isNoteId(body.id)) return json({ ok: false }, 400);
  const reason = typeof body.reason === 'string' && ['abuse', 'contact', 'spam'].includes(body.reason) ? body.reason : 'other';
  const device = await sha256Hex(`mvit-chat-device|${body.key}`);
  const res = await rpc<{ ok?: boolean }>(env, 'chat_report', { p_device: device, p_id: body.id, p_reason: reason }, fetcher);
  return json({ ok: res?.ok === true });
}

export const onRequestPost = ({ request, env }: Context): Promise<Response> => reportReply(request, env);
