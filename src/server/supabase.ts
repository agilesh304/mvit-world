/**
 * Pages Functions to Supabase (docs/SUPABASE_PLAN.md, Option A): PostgREST RPCs over plain `fetch`, no supabase-js. SERVER ONLY: imported
 * by `functions/api/*` and verify, never by the client, so the browser never talks to `*.supabase.co`.
 *
 * `SUPABASE_SECRET_KEY` (sb_secret_...) is a Pages secret. It is NOT a JWT: it goes in the `apikey` header, never `Authorization: Bearer`. The
 * older `service_role` key is one (`eyJ...`): Supabase wants that in both.
 * It is never logged, never put in a reply, never in an error: a failure is `null`, and the endpoint answers as if the feature were off.
 */
export interface SupabaseEnv {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
}

/** How long a call may take before the endpoint gives up and answers "off" */
export const RPC_TIMEOUT_MS = 4000;

/** The project's REST root, only for an https URL on supabase.co (or a local one for tests); else null */
export function restRoot(env: SupabaseEnv): string | null {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;
  try {
    const u = new URL(url);
    const ok = (u.protocol === 'https:' && /(^|\.)supabase\.co$/.test(u.hostname)) || u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    return ok ? `${u.origin}/rest/v1` : null;
  } catch {
    return null;
  }
}

/** The key as its kind wants to be sent */
export const keyHeaders = (key: string): Record<string, string> => (key.startsWith('eyJ') ? { apikey: key, authorization: `Bearer ${key}` } : { apikey: key });

/** Why a call gave nothing: not set up here, no such function in the database (its .sql has not been run), or anything else */
export type RpcMiss = 'off' | 'missing' | 'down';

/** Calls `public.<name>(args)` as the service role: its JSON result, or null when not configured, slow, refused or broken */
export async function rpc<T = unknown>(env: SupabaseEnv, name: string, args: Record<string, unknown>, fetcher: typeof fetch = fetch): Promise<T | null> {
  return (await rpcTold<T>(env, name, args, fetcher)).data;
}
/** The same, and why there was no result */
export async function rpcTold<T = unknown>(env: SupabaseEnv, name: string, args: Record<string, unknown>, fetcher: typeof fetch = fetch): Promise<{ data: T | null; miss: RpcMiss | null }> {
  const root = restRoot(env);
  if (!root || !/^[a-z_][a-z0-9_]*$/.test(name)) return { data: null, miss: 'off' };
  const key = env.SUPABASE_SECRET_KEY!.trim();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RPC_TIMEOUT_MS);
  try {
    const res = await fetcher(`${root}/rpc/${name}`, {
      method: 'POST',
      headers: { ...keyHeaders(key), 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(args),
      signal: ctl.signal,
    });
    if (!res.ok) return { data: null, miss: res.status === 404 ? 'missing' : 'down' };
    return { data: (await res.json()) as T, miss: null };
  } catch {
    return { data: null, miss: 'down' }; // never the error itself: it could hold the URL and the key
  } finally {
    clearTimeout(timer);
  }
}

/** The chat's own tables, and nothing else, may be read and written row by row */
const REST_TABLE = /^(chat_devices|chat_messages|chat_ip_days)(\?|$)/;
/**
 * A table's rows over PostgREST, as the service role: `[]` when it answers with nothing (a write that asked for no rows back), null when not
 * configured, slow, refused or broken. The caller escapes whatever it puts in `path`
 */
export async function rest<T = Record<string, unknown>>(env: SupabaseEnv, path: string, init: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; prefer?: string } = {}, fetcher: typeof fetch = fetch): Promise<T[] | null> {
  const root = restRoot(env);
  if (!root || !REST_TABLE.test(path)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), RPC_TIMEOUT_MS);
  try {
    const res = await fetcher(`${root}/${path}`, {
      method: init.method ?? 'GET',
      headers: { ...keyHeaders(env.SUPABASE_SECRET_KEY!.trim()), accept: 'application/json', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }), ...(init.prefer ? { prefer: init.prefer } : {}) },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    const v: unknown = text ? JSON.parse(text) : [];
    return Array.isArray(v) ? (v as T[]) : null;
  } catch {
    return null; // never the error itself: it could hold the URL and the key
  } finally {
    clearTimeout(timer);
  }
}

/** sha-256 of a string, as lowercase hex (Workers and modern Node both have crypto.subtle) */
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The request's body as JSON, at most `max` bytes (1 KB by default): null if longer, empty or not JSON */
export async function smallJson(request: Request, max = 1024): Promise<Record<string, unknown> | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return null;
  try {
    const text = await request.text();
    if (!text || new TextEncoder().encode(text).length > max) return null;
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A JSON reply that is never cached */
export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
