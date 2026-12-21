import { DurableObject, type DurableObjectState, type HibernatingSocket } from 'cloudflare:workers';
import { ROOM_LIMITS, RoomCore, closeReply, guardSockets, type Budget, type RoomPort, type Seat } from '../../../src/core/room/roomCore';
import { isUpgrade, roomLane, toRoom, type RoomNamespace } from '../../../src/server/roomRoute';

/**
 * The campus room: one SQLite-backed Durable Object per lane, with WebSocket Hibernation. All the rules are in src/core/room/roomCore.ts
 * (pure, played by verify); this file only wires the runtime to it:
 * - sockets accepted with `ctx.acceptWebSocket` (hibernatable), each carrying its player's seat (`serializeAttachment`);
 * - `ping` answered `pong` by the runtime itself (`setWebSocketAutoResponse`), so a standing player's keepalive never wakes the room;
 * - ONE `setTimeout` at a time, only while the core asks for one (a flush after a move, far rows, a budget save): a quiet room has none;
 * - SQLite holds one row: today's request count, written now and then, never per message.
 * On waking (the constructor runs again), the room is rebuilt from the sockets' seats: who is here, their cards and their last places.
 *
 * Reached only through the Pages Function `functions/api/room.ts` (a Durable Object binding by `script_name`): this Worker has no route
 * and no workers.dev address. Its own `fetch` is for local `wrangler dev` (and the test hooks, only with `ROOM_TEST=1`).
 */
interface Env {
  ROOM: RoomNamespace;
  /** '1' in local tests only (`wrangler dev --var ROOM_TEST:1`): `/__test/forget` and `/__test/stats` */
  ROOM_TEST?: string;
}

type PairCtor = new () => { 0: WebSocket; 1: WebSocket };
type AutoPairCtor = new (request: string, response: string) => unknown;
const runtime = globalThis as unknown as { WebSocketPair: PairCtor; WebSocketRequestResponsePair: AutoPairCtor };

/** A short random id for a player (10 hex digits) */
const newId = (): string => [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, '0')).join('');

export class CampusRoom extends DurableObject<Env> {
  private core!: RoomCore;
  private socks = new Map<string, HibernatingSocket>();
  private ids = new WeakMap<WebSocket, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private due = 0;
  private lane: string | null = null;
  /** times this instance was (re)built from its sockets: the constructor, and `/__test/forget` */
  private boots = 0;

  private port: RoomPort = {
    // every socket call tried alone (roomCore.ts guardSockets, played by verify with 50 sockets dying at once)
    ...guardSockets({
      send: (id, text) => this.socks.get(id)?.send(text),
      close: (id, code, reason) => {
        const ws = this.socks.get(id);
        this.socks.delete(id);
        ws?.close(code, reason);
      },
      keep: (seat) => this.socks.get(seat.id)?.serializeAttachment(seat),
    }),
    lastPing: (id) => {
      const ws = this.socks.get(id);
      return (ws && this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime()) || 0;
    },
    later: (at) => {
      if (this.timer && this.due <= at) return;
      if (this.timer) clearTimeout(this.timer);
      this.due = at;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.due = 0;
        this.core.tick();
      }, Math.max(0, at - Date.now()));
    },
    save: (b: Budget) => {
      this.ctx.storage.sql.exec('insert into budget (day, units) values (?, ?) on conflict (day) do update set units = excluded.units', b.day, b.units);
      this.ctx.storage.sql.exec('delete from budget where day <> ?', b.day);
    },
  };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new runtime.WebSocketRequestResponsePair('ping', 'pong'));
    ctx.storage.sql.exec('create table if not exists budget (day text primary key, units integer not null)');
    ctx.storage.sql.exec('create table if not exists meta (k text primary key, v text not null)');
    this.boot();
  }

  /** Builds the room from what survives hibernation: the sockets' seats, the saved count and the lane */
  private boot(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.due = 0;
    this.socks.clear();
    this.ids = new WeakMap();
    const seats: Seat[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const seat = ws.deserializeAttachment() as Seat | null;
      if (!seat || typeof seat.id !== 'string') continue;
      this.socks.set(seat.id, ws);
      this.ids.set(ws, seat.id);
      seats.push(seat);
    }
    this.lane = this.ctx.storage.sql.exec<{ v: string }>("select v from meta where k = 'lane'").toArray()[0]?.v ?? null;
    const budget = this.ctx.storage.sql.exec<Budget>('select day, units from budget order by day desc limit 1').toArray()[0] ?? null;
    this.core = new RoomCore(this.port, () => Date.now(), seats, budget, ROOM_LIMITS[this.lane ?? 'pv'] ?? ROOM_LIMITS.pv);
    this.boots++;
  }

  private state() {
    return {
      lane: this.lane,
      boots: this.boots,
      players: this.core.seats.size,
      sockets: this.ctx.getWebSockets().length,
      timer: this.timer !== null,
      requests: this.core.requests(),
      limit: this.core.limit,
      stats: this.core.stats,
      seats: [...this.core.seats.values()],
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const lane = roomLane(url.searchParams.get('lane') ?? 'pv') ?? 'pv';
    if (this.lane !== lane) {
      this.lane = lane; // once in the room's life: its limit follows its lane
      this.ctx.storage.sql.exec("insert into meta (k, v) values ('lane', ?) on conflict (k) do update set v = excluded.v", lane);
      this.core.limit = ROOM_LIMITS[lane] ?? ROOM_LIMITS.pv;
    }
    if (url.pathname.startsWith('/__test/')) {
      if (this.env.ROOM_TEST !== '1') return new Response('not found', { status: 404 });
      if (url.pathname === '/__test/forget') this.boot(); // as if the room had hibernated: memory gone, sockets and their seats kept
      return Response.json(this.state());
    }
    if (!isUpgrade(request)) return new Response('websocket only', { status: 426 });
    const pair = new runtime.WebSocketPair();
    const client = pair[0];
    const server = pair[1] as HibernatingSocket;
    this.ctx.acceptWebSocket(server);
    let id = newId();
    while (this.socks.has(id)) id = newId();
    this.socks.set(id, server);
    this.ids.set(server, id);
    server.serializeAttachment({ id, card: null, row: null, heard: Date.now(), pinged: Date.now() } satisfies Seat);
    this.core.open(id);
    return new Response(null, { status: 101, webSocket: client } as ResponseInit);
  }

  private idOf(ws: WebSocket): string | null {
    const known = this.ids.get(ws);
    if (known) return known;
    const seat = (ws as HibernatingSocket).deserializeAttachment() as Seat | null;
    if (!seat || typeof seat.id !== 'string') return null;
    this.socks.set(seat.id, ws as HibernatingSocket);
    this.ids.set(ws, seat.id);
    return seat.id;
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const id = this.idOf(ws);
    if (id) this.core.message(id, typeof message === 'string' ? message : null);
  }

  async webSocketClose(ws: WebSocket, code: number, _reason: string, wasClean: boolean): Promise<void> {
    const id = this.idOf(ws);
    if (id) {
      this.socks.delete(id);
      this.core.leave(id);
    }
    // answer a real close frame (roomCore.ts closeReply); a line that just died has nothing to answer
    const reply = closeReply(code, wasClean);
    if (reply === null) return;
    try {
      ws.close(reply, 'bye');
    } catch {
      /* the runtime already answered the close */
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    const id = this.idOf(ws);
    if (id) {
      this.socks.delete(id);
      this.core.leave(id);
    }
  }
}

export default {
  /** Local `wrangler dev` only (the deployed Worker has no route): `/api/room?lane=pv` like the Pages Function, plus the test hooks */
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const lane = roomLane(url.searchParams.get('lane') ?? 'pv');
    if (lane === null) return new Response('lane', { status: 404 });
    if (url.pathname.startsWith('/__test/')) return env.ROOM_TEST === '1' ? toRoom(env.ROOM, lane, request, url.pathname) : new Response('not found', { status: 404 });
    if (url.pathname !== '/api/room') return new Response('not found', { status: 404 });
    if (!isUpgrade(request)) return new Response('websocket only', { status: 426 });
    return toRoom(env.ROOM, lane, request);
  },
};
