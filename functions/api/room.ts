import { campusLane } from '../../src/core/presence/lane';
import { isUpgrade, roomLane, toRoom, type RoomNamespace } from '../../src/server/roomRoute';
import { ourPage } from './turn';

/**
 * The way into the campus room (workers/campus-room, Sprint 1: not yet bound anywhere). A WebSocket upgrade from one of our pages is passed
 * straight to the lane's Durable Object (same origin: `wss://<this host>/api/room`, no third party). Nothing is buffered or read here.
 *
 * - The lane comes from the page's host like the PeerJS channels (`campusLane`): Production the live room, a Preview deploy its own 'pv'
 *   room. Private `?chan=` lanes are not served.
 * - Until the `CAMPUS_ROOM` binding exists (Cloudflare dashboard: Pages, mvit-world, Settings, Bindings, Durable Object), or for a lane
 *   without a room, the answer is 503 `{ room: null }`: the game stays on the PeerJS channels. Never a thrown error.
 * - Other sites' pages get 403 (`ourPage`: Origin, which every browser WebSocket sends).
 */
interface Env {
  CAMPUS_ROOM?: RoomNamespace;
}
interface Context {
  request: Request;
  env: Env;
}

const reply = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function roomReply(request: Request, env: Env): Promise<Response> {
  if (!isUpgrade(request)) return reply({ error: 'websocket only' }, 426);
  if (!ourPage(request)) return reply({ error: 'mvit-world pages only (Origin)' }, 403);
  const url = new URL(request.url);
  const lane = roomLane(campusLane(url.hostname, url.search));
  if (!env.CAMPUS_ROOM || lane === null) return reply({ room: null }, 503);
  try {
    return await toRoom(env.CAMPUS_ROOM, lane, request);
  } catch {
    return reply({ room: null }, 503);
  }
}

export const onRequestGet = ({ request, env }: Context): Promise<Response> => roomReply(request, env);
