import { chatShape } from '../../../src/core/chat/chatShape';
import { chatBlocked } from '../../../src/server/chatWords';
import { json, rpc, sha256Hex, smallJson, type SupabaseEnv } from '../../../src/server/supabase';
import { ourPage } from '../turn';

/**
 * The demo chat's send (docs/SUPABASE_PLAN.md): POST { key, name, dept, text } -> { ok: true, id, left } | { ok: false, why, left? }.
 * The text is shaped (src/core/chat/chatShape.ts) and filtered (src/server/chatWords.ts) here; Postgres (`chat_send`, supabase/001_chat.sql)
 * checks the switch, the device's block, its quota of 5, pacing, the same text twice and the hashed-IP backstop in one locked transaction.
 * The sender then hands only the returned id to the addressee over PeerJS. A refusal never echoes a word.
 *
 * `key` is the device's own secret (24 random bytes, never shared): only its sha-256 is stored. The IP is never stored either, only a
 * daily hash salted with the `CHAT_SALT` secret. Without Supabase or the salt the answer is `off`.
 */
interface ChatEnv extends SupabaseEnv {
  CHAT_SALT?: string;
}
interface Context {
  request: Request;
  env: ChatEnv;
}

export const DEVICE_KEY = /^[A-Za-z0-9_-]{32,64}$/;

/** The card's name and department as the server stores them: plain, short, and never a listed word */
export function cleanName(raw: unknown): string {
  const s = String(raw ?? '').replace(/[<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  return s && !chatBlocked(s) ? s : 'Student';
}
export const cleanDept = (raw: unknown): string => String(raw ?? '').replace(/[^A-Za-z0-9& -]/g, '').trim().slice(0, 12);

/** The IST day, for the daily IP hash */
export const istDay = (now: number): string => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);

export async function sendReply(request: Request, env: ChatEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!ourPage(request)) return json({ ok: false, why: 'off' }, 403);
  const body = await smallJson(request);
  if (!body || typeof body.key !== 'string' || !DEVICE_KEY.test(body.key) || typeof body.text !== 'string') return json({ ok: false, why: 'busy' }, 400);
  const salt = env.CHAT_SALT?.trim();
  if (!salt || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json({ ok: false, why: 'off' });
  const shaped = chatShape(body.text);
  if (!shaped.ok) return json({ ok: false, why: shaped.why });
  if (chatBlocked(shaped.text)) return json({ ok: false, why: 'words' });
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const [device, ipDay] = await Promise.all([sha256Hex(`mvit-chat-device|${body.key}`), sha256Hex(`${salt}|${istDay(now())}|${ip}`)]);
  const res = await rpc<{ ok?: boolean; id?: string; left?: number; why?: string }>(env, 'chat_send', { p_device: device, p_ip_day: ipDay, p_name: cleanName(body.name), p_dept: cleanDept(body.dept), p_body: shaped.text }, fetcher);
  if (!res || typeof res !== 'object') return json({ ok: false, why: 'off' });
  const left = typeof res.left === 'number' ? Math.max(0, Math.min(5, Math.floor(res.left))) : undefined;
  if (res.ok === true && typeof res.id === 'string') return json({ ok: true, id: res.id, left: left ?? 0 });
  const why = typeof res.why === 'string' && ['off', 'blocked', 'quota', 'fast', 'same', 'busy'].includes(res.why) ? res.why : 'busy';
  return json(left === undefined ? { ok: false, why } : { ok: false, why, left });
}

export const onRequestPost = ({ request, env }: Context): Promise<Response> => sendReply(request, env);
