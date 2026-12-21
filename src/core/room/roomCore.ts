import { MAX_CROWD, readAct, readCard, readPose, type LiveCard, type PoseRow } from '../presence/crowd';
import { readDuel } from '../duel/wire';
import { readChit, type Chit } from '../presence/chit';
import { CHAT, isNoteId } from '../chat/chatShape';

/**
 * The campus room (workers/campus-room): ONE shared campus for ~50 players on a Cloudflare Durable Object with WebSocket Hibernation, on
 * the free plan. This is its logic without the runtime, so verify plays it and the Worker only wires sockets, a timer and SQLite to it.
 *
 * Free-plan rules it keeps (requests are the scarce thing: 100,000 a day for the whole account, an incoming WebSocket message counts 1/20,
 * outgoing messages are free):
 * - **No repeating timer.** A move asks for ONE flush ROOM.flushMs later; the flush sends one combined update and asks again only if more
 *   is due (far rows within ROOM.farMs, a budget save). A quiet or empty room holds no timer, so the runtime can hibernate it.
 * - **Nothing per move in storage.** Each player's card and last place ride on their own socket (`keep`, `serializeAttachment`), written
 *   at the flush, so standing players survive hibernation with no SQLite write. A woken room is rebuilt from them (`seats`).
 * - **Batched, nearby first.** Every flush, each player gets the moves of their ROOM.near nearest in full; everyone else's moves come
 *   rounded, at most every ROOM.farMs.
 * - **A budget.** Every connect and message is counted (`units`, 1/20 of a request each; a standing player's auto-answered `ping` every
 *   ROOM.keepaliveMs is counted too, in case Cloudflare bills it), saved to SQLite now and then, never per message. Past the lane's
 *   `refuse` limit new players are turned away (close 4029), past `close` everyone is (the clients go back to the PeerJS channels).
 * - **No text.** Cards go through `readCard`, places through `readPose`, duels through `readDuel` (five fields, no names, no text).
 *
 * Wire, client to room: `{t:'hi',card}`, `{t:'p',p:PoseRow}`, `{t:'duel',to,d}`, `{t:'wave',to}`, `{t:'act',to,act}`, `{t:'note',to,id}` (a
 * demo-chat note's server id, never its text), `{t:'chit',chit}`, and the bare text `ping` (answered `pong` by the runtime
 * itself, without waking the room). Room to client: `{t:'all',me,who:[[id,card,row|null]...]}` once on joining, `{t:'+',id,card}` and
 * `{t:'-',id}` as others come and go, `{t:'s',s:[[id,x,y,z,yaw,bits]...],f:[...]}` (s near and exact, f far and rounded),
 * `{t:'duel',from,d}`, `{t:'wave',id,you}` and `{t:'act',id,act,you}` (to everyone, `you` for the one it was for), `{t:'note',from,id}` (to the
 * addressee alone), `{t:'chit',chit}` (signed with the sender's card). Paced as the PeerJS hub paces them; votes are not relayed (they
 * meet through the vote server, voteSync.ts).
 */
export const ROOM = {
  /** a move is passed on this long after it came, together with every other move of the moment */
  flushMs: 150,
  /** the far players' moves go out at most this often */
  farMs: 1000,
  /** each player gets this many nearest in full detail */
  near: 12,
  /** more than this, and a newcomer is turned away (close 4030): this player and the MAX_CROWD others a screen draws */
  maxPlayers: MAX_CROWD + 1,
  /** a client sends its place at most this often while moving (4 a second) */
  moveMs: 250,
  /** a standing client says `ping` this often (auto-answered) */
  keepaliveMs: 10000,
  /** nothing from a player (message or ping) for this long: gone */
  staleMs: 45000,
  /** one duel message per player this often at most; a wave, a line, a chit (as the PeerJS hub) */
  duelGapMs: 400,
  waveGapMs: 1000,
  actGapMs: 900,
  chitGapMs: 700,
  /** units not yet saved are written this long after the last activity */
  saveMs: 5000,
  /** or at once, once this many are waiting (200 requests) */
  saveUnits: 4000,
  /** a connect: the Pages Function and the Durable Object's own request */
  connectUnits: 40,
  /** units in one request (incoming WebSocket messages count 1/20) */
  perRequest: 20,
  /** a client may send this many messages at once, refilled this many a second; more and it is closed (4002) */
  burst: 16,
  refill: 8,
  /** longer messages are dropped */
  maxBytes: 1024,
} as const;

/** Requests a day (UTC) per lane: past `refuse`, new players are turned away; past `close`, everyone goes back to PeerJS. 70k + 10k at most */
export const ROOM_LIMITS: Record<string, { refuse: number; close: number }> = {
  '': { refuse: 65000, close: 70000 },
  pv: { refuse: 8000, close: 10000 },
};
export const CLOSE = { bad: 4000, stale: 4001, fast: 4002, budget: 4029, full: 4030 } as const;

/** What rides on a player's socket (`serializeAttachment`, under 2 KB): enough to rebuild the room after hibernation */
export interface Seat {
  id: string;
  card: LiveCard | null;
  row: PoseRow | null;
  /** the last message from them */
  heard: number;
  /** their pings are counted up to here */
  pinged: number;
}
export interface Budget {
  day: string;
  units: number;
}
/** What the room needs from its runtime (the Worker, or verify) */
export interface RoomPort {
  send(id: string, text: string): void;
  close(id: string, code: number, reason: string): void;
  /** keep a seat on its socket */
  keep(seat: Seat): void;
  /** when the runtime last auto-answered this player's ping (0: never) */
  lastPing(id: string): number;
  /** call `tick()` at `at` (the runtime keeps one timer, for the earliest time asked) */
  later(at: number): void;
  save(budget: Budget): void;
}

/**
 * The Worker's socket calls, made safe: the runtime throws on a socket that is closing or gone (a phone that vanished, not yet noticed),
 * and one dead socket must never stop a broadcast half way or fail the event that runs it. Every send, close and seat write is tried alone.
 */
export function guardSockets(raw: Pick<RoomPort, 'send' | 'close' | 'keep'>): Pick<RoomPort, 'send' | 'close' | 'keep'> {
  return {
    send(id, text) {
      try {
        raw.send(id, text);
      } catch {
        /* closing or gone: its close event lets the player go */
      }
    },
    close(id, code, reason) {
      try {
        raw.close(id, code, reason);
      } catch {
        /* already closed */
      }
    },
    keep(seat) {
      try {
        raw.keep(seat);
      } catch {
        /* closed */
      }
    },
  };
}

/**
 * How the room answers a client's close: with the client's own code when it may be sent back, else 1000; null when the line simply died
 * (no close frame came: 1006, or not clean), as nothing is left to answer. (A connection that ends without a close frame shows on
 * Cloudflare as a `canceled` request, counted in the Durable Object's Errors: a phone that lost signal or a killed process, not a fault here.)
 */
export const closeReply = (code: number, clean: boolean): number | null => {
  if (!clean || code === 1006) return null;
  const sendable = code === 1000 || (code >= 1001 && code <= 1003) || (code >= 1007 && code <= 1014) || (code >= 3000 && code <= 4999);
  return sendable ? code : 1000;
};

const utcDay = (t: number): string => new Date(t).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;
type Wire = [string, number, number, number, number, number];
const exact = (id: string, p: PoseRow): Wire => [id, r2(p[0]), r2(p[1]), r2(p[2]), r2(p[3]), p[4]];
const rough = (id: string, p: PoseRow): Wire => [id, Math.round(p[0]), Math.round(p[1] * 10) / 10, Math.round(p[2]), Math.round(p[3] * 10) / 10, p[4]];

export class RoomCore {
  readonly seats = new Map<string, Seat>();
  /** in memory only (lost with hibernation, which is harmless: nobody sent anything meanwhile) */
  private pace = new Map<string, { tokens: number; at: number; dueled: number; waved: number; acted: number; noted: number; pulled: number }>();
  /** the latest Christmas chit, for newcomers (memory only) */
  private pinned: Chit | null = null;
  private moved = new Set<string>();
  private farMoved = new Set<string>();
  private flushAt = 0;
  private lastFar = 0;
  private saveAt = 0;
  private day: string;
  private units: number;
  private saved: number;
  private closedAll = false;
  readonly stats = { in: 0, bytesIn: 0, out: 0, bytesOut: 0, flushes: 0, saves: 0 };

  constructor(
    private port: RoomPort,
    private now: () => number,
    seats: Seat[] = [],
    budget: Budget | null = null,
    public limit = ROOM_LIMITS[''],
  ) {
    for (const s of seats) if (s && typeof s.id === 'string') this.seats.set(s.id, s);
    const today = utcDay(now());
    this.day = today;
    this.units = budget && budget.day === today ? budget.units : 0;
    this.saved = this.units;
  }

  /** Requests counted today (units / 20, rounded up) */
  requests(): number {
    return Math.ceil(this.units / ROOM.perRequest);
  }
  /** Units counted today, 1/20 of a request each (verify) */
  counted(): number {
    return this.units;
  }
  /** Whether a timer is still wanted (verify: a quiet room asks for none) */
  wantsTimer(): boolean {
    return this.dueAt() !== Infinity;
  }

  /** A socket opened. False: it was turned away (closed with a code) */
  open(id: string): boolean {
    const now = this.now();
    this.roll(now);
    this.units += ROOM.connectUnits;
    this.countPings(now);
    this.prune(now);
    if (this.requests() >= this.limit.refuse) {
      this.port.close(id, CLOSE.budget, 'budget');
      this.dirty(now);
      this.arm(now);
      return false;
    }
    if (this.seats.size >= ROOM.maxPlayers) {
      this.port.close(id, CLOSE.full, 'full');
      this.dirty(now);
      this.arm(now);
      return false;
    }
    const seat: Seat = { id, card: null, row: null, heard: now, pinged: now };
    this.seats.set(id, seat);
    this.port.keep(seat);
    this.dirty(now);
    this.arm(now);
    return this.seats.has(id);
  }

  /** A message from a player (text frames only; anything else is dropped) */
  message(id: string, raw: unknown): void {
    const now = this.now();
    const seat = this.seats.get(id);
    this.roll(now);
    this.units += 1;
    this.stats.in++;
    const text = typeof raw === 'string' ? raw : '';
    this.stats.bytesIn += text.length;
    if (!seat) return;
    seat.heard = now;
    if (!this.allow(id, now)) {
      this.port.close(id, CLOSE.fast, 'fast');
      this.leave(id);
      return;
    }
    this.dirty(now);
    if (!this.seats.has(id)) return; // past the day's last limit: everyone went
    if (text === 'ping' || !text || text.length > ROOM.maxBytes) return; // a ping that reached the room (an older runtime): only a sign of life
    let msg: Record<string, unknown>;
    try {
      const v: unknown = JSON.parse(text);
      if (!v || typeof v !== 'object' || Array.isArray(v)) return;
      msg = v as Record<string, unknown>;
    } catch {
      return;
    }
    if (msg.t === 'hi') this.hello(seat, msg.card);
    else if (msg.t === 'p') {
      const row = readPose(msg.p);
      if (!row || !seat.card) return;
      seat.row = row;
      this.moved.add(id);
      this.farMoved.add(id);
      if (!this.flushAt) this.flushAt = now + ROOM.flushMs;
    } else if (msg.t === 'duel') {
      const d = readDuel(msg.d);
      const to = typeof msg.to === 'string' ? this.seats.get(msg.to) : undefined;
      const p = this.pace.get(id)!;
      if (!d || !to || to.id === id || !seat.card || !to.card || now - p.dueled < ROOM.duelGapMs) return;
      p.dueled = now;
      this.send(to.id, { t: 'duel', from: id, d });
    } else if (msg.t === 'wave' || msg.t === 'act') {
      // a wave or a ready-made line (a number): everyone sees it, the one it was for is told so
      const p = this.pace.get(id)!;
      const act = msg.t === 'act' ? readAct(msg.act) : 0;
      const last = msg.t === 'wave' ? p.waved : p.acted;
      if (!seat.card || act === null || now - last < (msg.t === 'wave' ? ROOM.waveGapMs : ROOM.actGapMs)) return;
      if (msg.t === 'wave') p.waved = now;
      else p.acted = now;
      const to = typeof msg.to === 'string' ? msg.to : '';
      for (const o of this.seats.values())
        if (o.card && o.id !== id) this.send(o.id, msg.t === 'wave' ? { t: 'wave', id, you: o.id === to } : { t: 'act', id, act, you: o.id === to });
    } else if (msg.t === 'note') {
      // a demo-chat note: only the id the server issued, to the addressee alone
      const p = this.pace.get(id)!;
      const to = typeof msg.to === 'string' ? this.seats.get(msg.to) : undefined;
      if (!isNoteId(msg.id) || !to || to.id === id || !seat.card || !to.card || now - p.noted < CHAT.relayGapMs) return;
      p.noted = now;
      this.send(to.id, { t: 'note', from: id, id: msg.id });
    } else if (msg.t === 'chit') {
      const p = this.pace.get(id)!;
      const chit = readChit(msg.chit);
      if (!chit || !seat.card || now - p.pulled < ROOM.chitGapMs) return;
      p.pulled = now;
      this.pinned = { ...chit, name: seat.card.name, dept: seat.card.dept }; // nobody pulls one in somebody else's name
      for (const o of this.seats.values()) if (o.card && o.id !== id) this.send(o.id, { t: 'chit', chit: this.pinned });
    }
    this.arm(now);
  }

  /** A socket closed or failed */
  leave(id: string): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    this.seats.delete(id);
    this.pace.delete(id);
    this.moved.delete(id);
    this.farMoved.delete(id);
    if (seat.card) for (const other of this.seats.values()) if (other.card) this.send(other.id, { t: '-', id });
    const now = this.now();
    if (!this.seats.size) this.save(now); // the last one out: write the day's count now
    else this.dirty(now);
    this.arm(now);
  }

  /** The timer fired: whatever is due */
  tick(): void {
    const now = this.now();
    this.roll(now);
    const nearDue = this.flushAt > 0 && now >= this.flushAt;
    const farDue = this.farMoved.size > 0 && now >= this.lastFar + ROOM.farMs;
    if (nearDue || farDue) this.flush(now, farDue);
    if (this.saveAt && now >= this.saveAt) this.save(now);
    this.arm(now);
  }

  // ---------------------------------------------------------------- inside

  private hello(seat: Seat, raw: unknown): void {
    const first = !seat.card;
    seat.card = readCard(raw);
    this.port.keep(seat);
    if (first) {
      const who = [...this.seats.values()].filter((s) => s.card && s.id !== seat.id).map((s) => [s.id, s.card, s.row ? exact(s.id, s.row).slice(1) : null]);
      this.send(seat.id, { t: 'all', me: seat.id, who });
      if (this.pinned) this.send(seat.id, { t: 'chit', chit: this.pinned });
    }
    for (const other of this.seats.values()) if (other.card && other.id !== seat.id) this.send(other.id, { t: '+', id: seat.id, card: seat.card });
  }

  /** One combined update for everyone: their nearest's moves in full, and (when `far`) everyone else's, rounded */
  private flush(now: number, far: boolean): void {
    this.flushAt = 0;
    this.stats.flushes++;
    const placed = [...this.seats.values()].filter((s) => s.card && s.row);
    for (const r of this.seats.values()) {
      if (!r.card) continue;
      const near = this.nearest(r, placed);
      const s: Wire[] = [];
      const f: Wire[] = [];
      for (const id of this.moved) if (id !== r.id && (!near || near.has(id))) s.push(exact(id, this.seats.get(id)!.row!));
      if (far) for (const id of this.farMoved) if (id !== r.id && near && !near.has(id)) f.push(rough(id, this.seats.get(id)!.row!));
      if (s.length || f.length) this.send(r.id, f.length ? { t: 's', s, f } : { t: 's', s });
    }
    // the places ride on the sockets from here: a room that hibernates now wakes with them
    for (const id of this.moved) {
      const seat = this.seats.get(id);
      if (seat) this.port.keep(seat);
    }
    this.moved.clear();
    if (far) {
      this.farMoved.clear();
      this.lastFar = now;
    }
  }

  /** The ids of `r`'s ROOM.near nearest, or null (everyone counts as near: `r` has no place yet, or few are here) */
  private nearest(r: Seat, placed: Seat[]): Set<string> | null {
    if (!r.row || placed.length <= ROOM.near + 1) return null;
    const [x, , z] = r.row;
    return new Set(
      placed
        .filter((s) => s.id !== r.id)
        .map((s) => ({ id: s.id, d: (s.row![0] - x) ** 2 + (s.row![2] - z) ** 2 }))
        .sort((a, b) => a.d - b.d)
        .slice(0, ROOM.near)
        .map((e) => e.id),
    );
  }

  private send(id: string, msg: unknown): void {
    const text = JSON.stringify(msg);
    this.stats.out++;
    this.stats.bytesOut += text.length;
    this.port.send(id, text);
  }

  /** A client's messages: a token bucket, ROOM.burst at once, ROOM.refill a second */
  private allow(id: string, now: number): boolean {
    let p = this.pace.get(id);
    if (!p) this.pace.set(id, (p = { tokens: ROOM.burst, at: now, dueled: -Infinity, waved: -Infinity, acted: -Infinity, noted: -Infinity, pulled: -Infinity }));
    p.tokens = Math.min(ROOM.burst, p.tokens + ((now - p.at) / 1000) * ROOM.refill);
    p.at = now;
    p.tokens -= 1;
    return p.tokens >= 0;
  }

  /** Standing players say `ping` every ROOM.keepaliveMs, answered without the room: count them as if billed, up to now */
  private countPings(now: number): void {
    for (const s of this.seats.values()) {
      const from = Math.max(s.heard, s.pinged);
      const n = Math.floor((now - from) / ROOM.keepaliveMs);
      if (n <= 0) continue;
      this.units += n;
      s.pinged = from + n * ROOM.keepaliveMs;
      this.port.keep(s);
    }
  }

  /** Players gone quiet for ROOM.staleMs (no message, no ping): closed */
  private prune(now: number): void {
    for (const s of [...this.seats.values()])
      if (now - Math.max(s.heard, this.port.lastPing(s.id)) > ROOM.staleMs) {
        this.port.close(s.id, CLOSE.stale, 'stale');
        this.leave(s.id);
      }
  }

  /** A new UTC day: the count starts again */
  private roll(now: number): void {
    const day = utcDay(now);
    if (day === this.day) return;
    this.day = day;
    this.units = this.saved = 0;
    this.closedAll = false;
  }

  /** Units changed: save soon, or at once if many wait; past `close`, everyone goes */
  private dirty(now: number): void {
    if (this.units - this.saved >= ROOM.saveUnits) this.save(now);
    else if (this.units > this.saved && !this.saveAt) this.saveAt = now + ROOM.saveMs;
    if (!this.closedAll && this.requests() >= this.limit.close) {
      this.closedAll = true;
      this.save(now);
      for (const id of [...this.seats.keys()]) {
        this.port.close(id, CLOSE.budget, 'budget');
        this.leave(id);
      }
    }
  }

  private save(now: number): void {
    this.countPings(now);
    this.saveAt = 0;
    if (this.units === this.saved) return;
    this.port.save({ day: this.day, units: this.units });
    this.saved = this.units;
    this.stats.saves++;
  }

  private dueAt(): number {
    return Math.min(this.flushAt || Infinity, this.farMoved.size ? this.lastFar + ROOM.farMs : Infinity, this.saveAt || Infinity);
  }
  private arm(now: number): void {
    const at = this.dueAt();
    if (at !== Infinity) this.port.later(Math.max(at, now));
  }
}
