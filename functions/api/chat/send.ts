import { DEVICE_KEY, cleanName, istDay, postNote, type ChatEnv } from '../../../src/server/chatPost';
import { json, smallJson } from '../../../src/server/supabase';
import { ourPage } from '../turn';

/**
 * A private note's send (docs/SUPABASE_PLAN.md): POST { key, name, dept, text } -> { ok: true, id } | { ok: false, why }. Shaped, filtered,
 * paced and stored by `src/server/chatPost.ts`; the sender then hands only the returned id to the addressee over the room. There is no quota.
 *
 * `key` is the device's own secret (24 random bytes, never shared): only its sha-256 is stored. The IP is never stored either, only a
 * daily hash salted with the `CHAT_SALT` secret. Without Supabase or the salt the answer is `off`.
 */
interface Context {
  request: Request;
  env: ChatEnv;
}
export { DEVICE_KEY, cleanName, istDay };

export async function sendReply(request: Request, env: ChatEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!ourPage(request)) return json({ ok: false, why: 'off' }, 403);
  const res = await postNote(request, await smallJson(request), env, null, fetcher, now());
  return res.ok ? json({ ok: true, id: res.id }) : json({ ok: false, why: res.why }, res.status ?? 200);
}

export const onRequestPost = ({ request, env }: Context): Promise<Response> => sendReply(request, env);
