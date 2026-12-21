/**
 * Getting a WebSocket to the campus room (workers/campus-room). Shared by the Pages Function `functions/api/room.ts` and the room Worker's
 * own fetch (local `wrangler dev`). SERVER ONLY.
 *
 * One Durable Object per lane, by name: the live campus ('') and Preview ('pv'). Private `?chan=` lanes are not served (they stay on the
 * PeerJS channels). The lane goes to the room in `?lane=`, set here and never taken from the client, so the room knows its daily limit.
 */
export interface RoomNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(request: Request): Promise<Response> };
}
export const ROOM_LANES = ['', 'pv'] as const;
export const roomLane = (lane: string): string | null => ((ROOM_LANES as readonly string[]).includes(lane) ? lane : null);
/** The Durable Object's name for a lane */
export const roomName = (lane: string): string => `campus:${lane || 'live'}`;

/** Passes the request to the lane's room, with `?lane=` set (any of the client's own dropped) */
export function toRoom(ns: RoomNamespace, lane: string, request: Request, path = '/api/room'): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = path;
  url.search = '';
  url.searchParams.set('lane', lane);
  return ns.get(ns.idFromName(roomName(lane))).fetch(new Request(url.toString(), request));
}

export const isUpgrade = (request: Request): boolean => request.headers.get('upgrade')?.toLowerCase() === 'websocket';
