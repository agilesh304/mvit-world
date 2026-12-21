import { readHubId } from '../../src/core/presence/lane';
import { readTotal, TALLY } from '../../src/core/presence/presenceTotal';
import { json, rpc, smallJson, type SupabaseEnv } from '../../src/server/supabase';
import { mayReadConfig } from './config';
import { mayCountVisit } from './visits';

/**
 * The true number on campus across PeerJS channels (supabase/005_presence.sql). Only a channel's hub calls it, about every 45 s
 * (presence/presenceTotal.ts): `POST { channel, hubId, count }` writes that channel's count and answers `{ total, channels }`, the sum of
 * every channel of its lane heard from in the last 100 s. The hub passes `total` on to its guests over PeerJS, so guests never call it.
 * `GET` only reads the total of the page's own lane.
 *
 * The same posture as /api/visits (functions/api/visits.ts), on purpose:
 * - who may write: our pages by Origin or Referer, or the game's same-origin fetch on our hosts (`mayCountVisit`); others get 403
 * - lanes do not mix: Production (`mvit-world.pages.dev`) writes only the live lane, a Preview deploy only its own `pv` lane (the hub ids
 *   `mvit-campus-v2-pv-hub-N`), so testing Preview never moves the live number. Any other pairing, and private `?chan=` lanes, only read
 * - one write per caller, lane and channel in PRESENCE_GAP_S on this instance, so a script cannot spin it; the count is clamped to 1..16
 *
 * Answer: `{ total, channels }`, or `{ total: null }` (still 200, so the browser logs nothing) when Supabase is not set up or 005 has not been
 * run: the pill then shows its own channel's count. Supabase is called from here only; the browser never talks to it.
 */
interface Context {
  request: Request;
  env: SupabaseEnv;
}

const PRODUCTION_HOST = 'mvit-world.pages.dev';
/** CHANNELS in presence/campusNet.ts (verify checks they agree; importing it here would bundle PeerJS) */
export const PRESENCE_CHANNELS = 4;
/** A caller's writes for one channel this close together are one */
export const PRESENCE_GAP_S = 20;
const lastBy = new Map<string, number>();
const NOT_OURS = { error: 'mvit-world pages only (Origin, Referer or Sec-Fetch-Site)' };

/** The lane a host writes: '' on Production, 'pv' on a Preview deploy, else null (nothing writes from elsewhere) */
export function hostLane(request: Request): string | null {
  try {
    const host = new URL(request.url).hostname;
    if (host === PRODUCTION_HOST) return '';
    return /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host) ? 'pv' : null;
  } catch {
    return null;
  }
}
/** The lane's name in the table: the live campus is 'live' */
const dbLane = (lane: string): string | null => (lane === '' ? 'live' : lane === 'pv' ? 'pv' : null);

/** What a hub reported, checked: its channel (0..3, matching its own hub id), its lane (from the id) and its count, clamped to 1..16 */
export function readBeat(raw: Record<string, unknown> | null): { lane: string; channel: number; count: number } | null {
  if (!raw) return null;
  const hub = readHubId(raw.hubId);
  const { channel, count } = raw;
  if (!hub || !Number.isInteger(channel) || channel !== hub.channel || hub.channel >= PRESENCE_CHANNELS) return null;
  if (typeof count !== 'number' || !Number.isFinite(count)) return null;
  return { lane: hub.lane, channel: hub.channel, count: Math.min(TALLY.maxChannel, Math.max(1, Math.round(count))) };
}

/** Whether this caller wrote this channel a moment ago (by the address Cloudflare saw; kept only in this instance's memory, a few seconds) */
function tooSoon(request: Request, key: string, now: number): boolean {
  const who = request.headers.get('cf-connecting-ip') ?? '';
  if (!who) return false;
  if (lastBy.size > 2000) lastBy.clear();
  const k = `${who} ${key}`;
  const last = lastBy.get(k);
  if (last !== undefined && now - last < PRESENCE_GAP_S * 1000) return true;
  lastBy.set(k, now);
  return false;
}

/** The server's answer as the client may take it: a total 1..64 (0 is null: nobody heard from) and 0..4 channels */
function answer(raw: unknown): { total: number | null; channels: number | null } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const total = readTotal(typeof r.total === 'string' ? Number(r.total) : r.total);
  const ch = typeof r.channels === 'string' ? Number(r.channels) : r.channels;
  return { total, channels: total !== null && Number.isInteger(ch) && (ch as number) >= 0 && (ch as number) <= PRESENCE_CHANNELS ? (ch as number) : null };
}

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function presenceReply(request: Request, env: SupabaseEnv, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (request.method === 'GET') {
    if (!mayReadConfig(request)) return json(NOT_OURS, 403);
    const lane = dbLane(hostLane(request) ?? 'none');
    return json(lane ? answer(await rpc(env, 'presence_total', { p_lane: lane }, fetcher)) : { total: null, channels: null });
  }
  if (request.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  if (!mayCountVisit(request)) return json(NOT_OURS, 403);
  const beat = readBeat(await smallJson(request, 256));
  const lane = beat ? dbLane(beat.lane) : null;
  if (!beat || lane === null) return json({ total: null, channels: null });
  const writes = beat.lane === hostLane(request) && !tooSoon(request, `${lane} ${beat.channel}`, now());
  const raw = writes
    ? await rpc(env, 'presence_beat', { p_lane: lane, p_channel: beat.channel, p_players: beat.count }, fetcher)
    : await rpc(env, 'presence_total', { p_lane: lane }, fetcher);
  return json(answer(raw));
}
/** Verify: forget the callers */
export const forgetPresence = (): void => {
  lastBy.clear();
};

export const onRequestGet = ({ request, env }: Context): Promise<Response> => presenceReply(request, env);
export const onRequestPost = ({ request, env }: Context): Promise<Response> => presenceReply(request, env);
