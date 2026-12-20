import { rpc, type SupabaseEnv } from '../../src/server/supabase';
import { ourPage } from './turn';

/**
 * Campus Ops (docs/SUPABASE_PLAN.md): GET /api/config -> { chat: { enabled } }, the live switches the game reads once a visit. The values
 * live in Supabase's `app_config` table (edited in its Table Editor, no admin UI); only whitelisted keys and shapes come out, so a typo
 * there can never put anything else in front of players. Without Supabase (no env, paused, slow, down) every switch is off: nothing breaks.
 *
 * Kept for 60 s by this instance and by the browser, so a flip reaches everyone within about a minute.
 *
 * Preview-First (AGENTS.md): `CHAT_PREVIEW_ON=1`, set only in the Pages project's **Preview** environment, shows chat on preview deploys
 * (`preview.mvit-world.pages.dev`, `<id>.mvit-world.pages.dev`) while Production's row keeps it paused, so the sheet can be tested there.
 * Never on the main host, even if the variable were set there. Sends still follow the row (`chat_send`): a paused chat writes nothing.
 */
export type ConfigEnv = SupabaseEnv & { CHAT_PREVIEW_ON?: string };
interface Context {
  request: Request;
  env: ConfigEnv;
}
const PRODUCTION_HOST = 'mvit-world.pages.dev';

/** A preview deploy with the Preview-only switch on */
export function previewChat(request: Request, env: ConfigEnv): boolean {
  if (env.CHAT_PREVIEW_ON?.trim() !== '1') return false;
  try {
    return new URL(request.url).hostname !== PRODUCTION_HOST;
  } catch {
    return false;
  }
}

export interface CampusConfig {
  chat: { enabled: boolean };
}
export const CONFIG_OFF: CampusConfig = { chat: { enabled: false } };
export const CONFIG_KEEP_S = 60;
let memo: { until: number; body: string } | null = null;

/** Only what the game knows how to use, in the shape it expects */
export function readConfig(raw: unknown): CampusConfig {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const chat = r.chat && typeof r.chat === 'object' ? (r.chat as Record<string, unknown>) : {};
  return { chat: { enabled: chat.enabled === true } };
}

const reply = (body: string, keep: boolean, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': keep ? `private, max-age=${CONFIG_KEEP_S}` : 'no-store' } });

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function configReply(request: Request, env: ConfigEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!ourPage(request)) return reply(JSON.stringify(CONFIG_OFF), false, 403);
  if (previewChat(request, env)) return reply(JSON.stringify({ chat: { enabled: true } } satisfies CampusConfig), false);
  if (memo && now() < memo.until) return reply(memo.body, true);
  const raw = await rpc(env, 'app_config_read', {}, fetcher);
  const body = JSON.stringify(raw === null ? CONFIG_OFF : readConfig(raw));
  // an answer from Supabase is kept a minute; a failure is tried again next time
  if (raw !== null) memo = { until: now() + CONFIG_KEEP_S * 1000, body };
  return reply(body, raw !== null);
}
/** Verify: forget the kept config */
export const forgetConfig = (): void => {
  memo = null;
};

export const onRequestGet = ({ request, env }: Context): Promise<Response> => configReply(request, env);
