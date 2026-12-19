import { readRelays } from '../../src/core/net/iceServers';

/**
 * The relay for players who cannot reach each other directly (mobile data, carrier-grade NAT): GET /api/turn -> { iceServers, ttl }, short-lived
 * credentials for Cloudflare's TURN service (src/core/net/iceServers.ts asks once per visit and adds them to every Peer).
 *
 * Needs two secrets on the Pages project (Settings, Variables and Secrets, Production), from Cloudflare's dashboard (Realtime, TURN Server,
 * create a key): `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. Without them the reply is an empty list and the game keeps to STUN, as before.
 * The token never leaves this function; what goes to the browser are credentials that expire by themselves.
 */
interface Context {
  env: { TURN_KEY_ID?: string; TURN_KEY_API_TOKEN?: string };
}

/** How long the minted credentials live; this instance hands the same ones out for half of that */
export const TURN_TTL = 86400;
let memo: { until: number; body: string } | null = null;

const reply = (body: string, keep: boolean) =>
  new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': keep ? 'private, max-age=3600' : 'no-store' } });
const none = () => reply(JSON.stringify({ iceServers: [], ttl: 0 }), false);

/** The reply, with the fetch and the clock from outside so verify can play it */
export async function turnReply(env: Context['env'], fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<Response> {
  const id = env.TURN_KEY_ID?.trim();
  const token = env.TURN_KEY_API_TOKEN?.trim();
  if (!id || !token || !/^[A-Za-z0-9_-]{8,128}$/.test(id)) return none();
  if (memo && now() < memo.until) return reply(memo.body, true);
  try {
    const res = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: TURN_TTL }),
    });
    if (!res.ok) return none();
    const iceServers = readRelays(await res.json());
    if (!iceServers.length) return none();
    const body = JSON.stringify({ iceServers, ttl: TURN_TTL / 2 });
    memo = { until: now() + (TURN_TTL / 2) * 1000, body };
    return reply(body, true);
  } catch {
    return none();
  }
}
/** Verify: forget the minted credentials */
export const forgetTurn = (): void => {
  memo = null;
};

export const onRequestGet = ({ env }: Context): Promise<Response> => turnReply(env);
