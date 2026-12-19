import { readRelays } from '../../src/core/net/iceServers';

/**
 * The relay for players who cannot reach each other directly (mobile data, carrier-grade NAT): GET /api/turn -> { iceServers, ttl }, TURN
 * credentials for Metered's relay (src/core/net/iceServers.ts asks once per visit and adds them to every Peer, after STUN: ICE takes a direct
 * path whenever there is one, `iceTransportPolicy` stays 'all', so the relay carries only the pairs that need it).
 *
 * Needs one secret on the Pages project (Settings, Variables and Secrets, Production): `METERED_API_KEY`, the app's TURN Credential API key
 * (dashboard of mvit-world.metered.live). It stays here: never in the reply, never logged. Without it, or when Metered errs or refuses (its
 * monthly cap), the reply is an empty list and the game keeps to STUN.
 *
 * The free plan carries 500 MB a month, so only pages of this site get the credentials: the request's Origin, or else its Referer (a
 * same-origin GET sends no Origin), must be the main site or one of its preview deploys. Anyone can fake those headers outside a browser;
 * what this stops is other sites' pages using the relay through their visitors.
 */
interface Context {
  request: Request;
  env: { METERED_API_KEY?: string };
}

const METERED = 'https://mvit-world.metered.live/api/v1/turn/credentials';
/** The credentials are the app's own and last until revoked: this instance hands the same ones out for an hour, the browser keeps them as long */
export const TURN_KEEP_S = 3600;
let memo: { until: number; body: string } | null = null;

/** https://mvit-world.pages.dev and its preview deploys (https://<id>.mvit-world.pages.dev), nothing else */
export function ourPage(request: Request): boolean {
  const from = request.headers.get('origin') ?? request.headers.get('referer');
  if (!from) return false;
  try {
    const { protocol, hostname } = new URL(from);
    return protocol === 'https:' && (hostname === 'mvit-world.pages.dev' || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(hostname));
  } catch {
    return false;
  }
}

const reply = (body: string, keep: boolean, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': keep ? `private, max-age=${TURN_KEEP_S}` : 'no-store' } });
const none = (status = 200) => reply(JSON.stringify({ iceServers: [], ttl: 0 }), false, status);

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function turnReply(request: Request, env: Context['env'], fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  if (!ourPage(request)) return none(403);
  const key = env.METERED_API_KEY?.trim();
  if (!key) return none();
  if (memo && now() < memo.until) return reply(memo.body, true);
  try {
    const res = await fetcher(`${METERED}?apiKey=${encodeURIComponent(key)}`, { headers: { accept: 'application/json' } });
    if (!res.ok) return none();
    // Metered answers with the array itself: [{ urls: 'stun:...' }, { urls: 'turn:...', username, credential }, ...]
    const raw: unknown = await res.json();
    const iceServers = readRelays(Array.isArray(raw) ? { iceServers: raw } : raw);
    if (!iceServers.length) return none();
    const body = JSON.stringify({ iceServers, ttl: TURN_KEEP_S });
    memo = { until: now() + TURN_KEEP_S * 1000, body };
    return reply(body, true);
  } catch {
    return none(); // never the error itself: it could hold the request's URL, key and all
  }
}
/** Verify: forget the kept credentials */
export const forgetTurn = (): void => {
  memo = null;
};

export const onRequestGet = ({ request, env }: Context): Promise<Response> => turnReply(request, env);
