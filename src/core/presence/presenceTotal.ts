/**
 * The true number on campus across every PeerJS channel (functions/api/presence.ts, supabase/005_presence.sql). Only a channel's hub asks,
 * about every 45 s: it reports how many are on its channel and gets the sum of every channel heard from lately in the same reply, then
 * passes that number on to its guests over the channel (`{ t: 'tot' }` in campusNet.ts). Guests never make a request of their own.
 *
 * The pill shows `max(this channel, total)`, so the number never drops below the players standing next to you, and a total that has not
 * been heard of for TALLY.keepMs is forgotten (a hub hand-over keeps it meanwhile).
 */
export const TALLY = {
  /** A new hub reports this soon (its guests have found it again by then) */
  firstMs: 5000,
  /** then this often: about 80 requests an hour per channel */
  everyMs: 45000,
  /** a total older than this is forgotten */
  keepMs: 120000,
  /** most a channel may report (MAX_LIVE guests + the hub) */
  maxChannel: 16,
  /** most a total may be (4 channels of 16) */
  maxTotal: 64,
} as const;

/** A total as it travels: a whole number 1..64, else null (0, missing, a string, a fraction, more than 4 full channels) */
export function readTotal(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= TALLY.maxTotal ? raw : null;
}

/** Asked only on our Pages hosts (Production and the Preview deploys), or anywhere with `?presence=1` (wrangler pages dev) */
export function presenceAsked(hostname: string, search: string): boolean {
  const host = hostname.toLowerCase();
  let flag = false;
  try {
    flag = new URLSearchParams(search).get('presence') === '1';
  } catch {
    flag = false;
  }
  return host === 'mvit-world.pages.dev' || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host) || flag;
}

/** The hub's report: its channel, its own peer id and how many are here; the summed total back, or null (no Supabase, before 005, offline) */
export async function postPresence(beat: { channel: number; hub: string; count: number }): Promise<number | null> {
  try {
    const res = await fetch('/api/presence', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel: beat.channel, hubId: beat.hub, count: beat.count }),
    });
    if (!res.ok) return null;
    return readTotal(((await res.json()) as { total?: unknown } | null)?.total);
  } catch {
    return null;
  }
}
