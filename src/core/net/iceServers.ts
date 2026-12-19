/**
 * How two browsers find a way to each other, for the campus channel (presence/campusNet.ts) and Ground League's rooms (league/squad.ts).
 *
 * STUN finds a direct path, which is enough on the same Wi-Fi and across most home networks. Two devices behind strict networks (mobile data
 * and the carrier-grade NAT many Indian ISPs use) have no direct path: only a TURN relay carries them, or they never meet and each ends up
 * alone on a channel of its own. PeerJS's own relays (`*.turn.peerjs.com`) no longer exist (no DNS entry, checked 2026-12-15 and 2026-12-19),
 * so the relay is ours: Metered's (mvit-world.metered.live), whose credentials the site's Pages Function `/api/turn` fetches with a key
 * that never leaves it (functions/api/turn.ts). STUN comes first and `iceTransportPolicy` stays 'all' (the default): a direct path wins
 * whenever there is one, and the relay (500 MB a month on the free plan) carries only the pairs that need it. Without it (no key, `vite
 * dev`, a network error, the monthly cap) the list is STUN only, as before.
 */
export const STUN: RTCIceServer = { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] };

/** Most relay entries kept from a reply, and how many URLs each */
const MAX_SERVERS = 6;
const MAX_URLS = 6;
/** Waiting longer for the relay than this would only hold up the first connection: go without it */
const FETCH_MS = 3000;
/** After a failed fetch, ask again no sooner than this */
const RETRY_MS = 60_000;

/**
 * The relays in `/api/turn`'s reply, checked: `turn:` / `turns:` URLs with a username and credential, never port 53 (browsers stall on it,
 * as Cloudflare's own guide says). Anything else is dropped. Pure: verify feeds it good and bad replies
 */
export function readRelays(raw: unknown): RTCIceServer[] {
  const list = (raw as { iceServers?: unknown } | null)?.iceServers;
  const entries = Array.isArray(list) ? list : list && typeof list === 'object' ? [list] : [];
  const out: RTCIceServer[] = [];
  for (const e of entries) {
    if (out.length >= MAX_SERVERS || !e || typeof e !== 'object') continue;
    const { urls, username, credential } = e as { urls?: unknown; username?: unknown; credential?: unknown };
    if (typeof username !== 'string' || typeof credential !== 'string' || !username || !credential) continue;
    const kept = (Array.isArray(urls) ? urls : [urls])
      .filter((u): u is string => typeof u === 'string' && /^turns?:[a-z0-9.-]+(:\d+)?(\?transport=(udp|tcp))?$/i.test(u))
      .filter((u) => !/:53(\?|$)/.test(u))
      .slice(0, MAX_URLS);
    if (kept.length) out.push({ urls: kept, username, credential });
  }
  return out;
}

let cache: { until: number; servers: RTCIceServer[] } | null = null;
let pending: Promise<RTCIceServer[]> | null = null;

async function fetchRelays(fetcher: typeof fetch, now: () => number): Promise<RTCIceServer[]> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), FETCH_MS);
  try {
    const res = await fetcher('/api/turn', { signal: stop.signal, headers: { accept: 'application/json' } });
    const body = res.ok ? ((await res.json()) as { ttl?: unknown }) : null;
    const servers = readRelays(body);
    const ttl = Number(body?.ttl);
    // keep them for most of their life; an empty answer (no key yet) is asked for again later
    cache = { servers, until: now() + (servers.length && Number.isFinite(ttl) && ttl > 0 ? Math.min(ttl * 1000 * 0.8, 12 * 3600_000) : RETRY_MS) };
    return servers;
  } catch {
    cache = { servers: [], until: now() + RETRY_MS }; // `vite dev` (no functions), offline, or slow: STUN only for now
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** The relays, fetched once and kept until they are near their expiry. Never throws */
export function relays(fetcher: typeof fetch = (...a) => fetch(...a), now: () => number = Date.now): Promise<RTCIceServer[]> {
  if (cache && now() < cache.until) return Promise.resolve(cache.servers);
  return (pending ??= fetchRelays(fetcher, now).finally(() => (pending = null)));
}
/** Forget the kept relays (verify) */
export const resetRelays = (): void => {
  cache = null;
  pending = null;
};

/** What every Peer is made with: STUN, then our relay when there is one */
export async function peerOptions(): Promise<{ debug: 0; config: RTCConfiguration }> {
  return { debug: 0, config: { iceServers: [STUN, ...(await relays())] } };
}
