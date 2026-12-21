import { createStore } from '../src/core/activities/store';
import { mergeHype, type HypeBook } from '../src/core/data/hypeBook';
import { createCampus, type CampusIO } from '../src/core/presence/campusNet';
import type { Chit } from '../src/core/presence/chit';
import { LiveCrowd, packPose } from '../src/core/presence/crowd';
import { ROOM_LIMITS, RoomCore } from '../src/core/room/roomCore';
import { createNetSwitch, createRoomCampus, type NetVia, type RoomSocket, type Shared } from '../src/core/room/roomClient';

/**
 * A PeerJS broker and a few devices in one process, on a clock of their own, for verify: the campus channel (presence/campusNet.ts) is played
 * with the real code and only the network is made up. A device can fall asleep (its id stays taken, nothing answers) or lose the broker.
 */
type Handler = (x?: unknown) => void;
class Emitter {
  private on_ = new Map<string, Handler[]>();
  on(name: string, f: Handler): void {
    this.on_.set(name, [...(this.on_.get(name) ?? []), f]);
  }
  emit(name: string, x?: unknown): void {
    for (const f of this.on_.get(name) ?? []) f(x);
  }
}

export class FakeWorld {
  now = 1_000_000;
  private jobs: Array<{ at: number; id: number; f: () => void; every?: number }> = [];
  private ids = 0;
  readonly broker = new Map<string, FakePeer>();
  /**
   * The campus-wide total (functions/api/presence.ts, supabase/005_presence.sql) played in memory, for worlds that turn it on: each hub's
   * report keeps its lane and channel's count; the answer is the sum of those heard in the last 100 s. `down`: Supabase off or 005 not run
   */
  presence: { rows: Map<string, { count: number; at: number }>; calls: Array<{ by: string; channel: number; hub: string; count: number; at: number }>; down: boolean } | null = null;

  after = (ms: number, f: () => void, every?: number): number => {
    this.jobs.push({ at: this.now + ms, id: ++this.ids, f, every });
    return this.ids;
  };
  stop = (id: number): void => {
    this.jobs = this.jobs.filter((j) => j.id !== id);
  };
  /** Lets `seconds` go by. Async, because PeerJS itself is loaded with a promise */
  async run(seconds: number): Promise<void> {
    const end = this.now + seconds * 1000;
    for (;;) {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      const next = this.jobs.reduce<(typeof this.jobs)[number] | null>((a, b) => (!a || b.at < a.at ? b : a), null);
      if (!next || next.at > end) break;
      this.now = Math.max(this.now, next.at);
      if (next.every) next.at = this.now + next.every;
      else this.stop(next.id);
      next.f();
    }
    this.now = end;
  }

  /**
   * `desk`: a laptop (CampusIO.desk), which goes for the hub's id before any phone. `lane`: its campus lane (CampusIO.lane).
   * `slowTo`: peer ids this device reaches only after 11 s (a slow mobile relay: longer than CONNECT_MS, so it never opens)
   */
  device(name: string, loads = 0, desk = false, lane = '', slowTo: string[] = [], room: FakeRoom | null = null) {
    const votes = { book: {} as HypeBook };
    const peers: FakePeer[] = [];
    const heard: string[] = [];
    let failing = loads;
    const world = this;
    class Peer extends FakePeer {
      constructor(a?: unknown) {
        super(world, typeof a === 'string' ? a : `${name}-${++world.ids}`);
        this.slowTo = slowTo;
        peers.push(this);
      }
    }
    const io: CampusIO = {
      peer: () => (failing-- > 0 ? Promise.reject(new Error('no network')) : Promise.resolve(Peer as never)),
      now: () => this.now,
      after: (ms, f) => this.after(ms, f),
      every: (ms, f) => this.after(ms, f, ms),
      stop: this.stop,
      votes: {
        all: () => votes.book,
        learn: (raw) => {
          const { book, added } = mergeHype(votes.book, raw);
          votes.book = book;
          return added;
        },
      },
      tree: createStore<Chit | null>(null),
      desk,
      lane,
      ...(this.presence
        ? {
            tally: (beat: { channel: number; hub: string; count: number }) => {
              const pr = this.presence!;
              pr.calls.push({ by: name, ...beat, at: this.now });
              if (pr.down) return Promise.resolve(null);
              pr.rows.set(`${lane}:${beat.channel}`, { count: beat.count, at: this.now });
              const total = [...pr.rows].filter(([k, r]) => k.startsWith(`${lane}:`) && this.now - r.at < 100000).reduce((a, [, r]) => a + r.count, 0);
              return Promise.resolve(total || null);
            },
          }
        : {}),
    };
    // with `room`: the campus room first (room/roomClient.ts) over the switch, the PeerJS campus as its fallback, as App's own page does
    const shared: Shared = {
      crowd: new LiveCrowd(),
      status: createStore({ on: false, others: 0, total: 0 }),
      events: { wavedAt: () => {}, acted: () => {}, noted: () => {}, dueled: () => {} },
    };
    const via = createStore<NetVia>({ via: 'peer', ms: null, why: '' });
    const peerCampus = createCampus(io, shared);
    const roomCampus = room
      ? createRoomCampus(
          { open: () => room.open(), probe: () => Promise.resolve(room.bound), now: () => this.now, after: (ms, f) => this.after(ms, f), every: (ms, f) => this.after(ms, f, ms), stop: this.stop, tree: io.tree, measure: true },
          shared,
        )
      : null;
    const campus = room ? { ...createNetSwitch(peerCampus, roomCampus, shared.crowd, via), crowd: shared.crowd, status: shared.status, events: shared.events } : peerCampus;
    campus.events.wavedAt = (p) => void heard.push(`wave ${p.card.name}`);
    campus.events.acted = (p, act) => void heard.push(`${act} ${p.card.name}`);
    campus.events.noted = (p, id) => void heard.push(`note ${id} ${p.card.name}`);
    campus.events.dueled = (p, d) => void heard.push(`duel ${d.k} ${d.id} ${p.card.name}`);
    campus.pose(packPose(0, 0, 0, 0, false, false));
    return {
      campus,
      via,
      votes,
      heard,
      tree: io.tree,
      enter: () => campus.join({ name, dept: 'CSE', colour: '#123456', style: 'neutral' }),
      vote: (card: string, me: string) => {
        const added = io.votes.learn({ [card]: [me] });
        if (added) campus.vote(added);
      },
      sees: () => [...campus.crowd.people.values()].filter((p) => p.placed).map((p) => `${p.card.name} · ${p.card.dept}`).sort().join(),
      /** The phone sleeps: every peer it has goes deaf, but the broker still holds its ids */
      freeze: () => peers.forEach((p) => (p.frozen = true)),
      loseBroker: (to?: FakePeer) => peers[peers.length - 1].lose(to),
      last: () => peers[peers.length - 1],
    };
  }
}

class FakeConn extends Emitter {
  open = false;
  other!: FakeConn;
  constructor(readonly owner: FakePeer, readonly peer: string, readonly metadata: unknown) {
    super();
  }
  send(x: unknown): void {
    const wire = JSON.stringify(x);
    this.owner.world.after(30, () => {
      if (this.other.open && !this.other.owner.frozen && !this.owner.frozen) this.other.emit('data', JSON.parse(wire));
    });
  }
  close(): void {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
    this.owner.world.after(30, () => this.other.close());
  }
}

export class FakePeer extends Emitter {
  destroyed = false;
  disconnected = false;
  frozen = false;
  /** ids this peer reaches only after 11 s (see `device`) */
  slowTo: string[] = [];
  private conns: FakeConn[] = [];
  constructor(readonly world: FakeWorld, readonly id: string) {
    super();
    this.world.after(120, () => this.register());
  }
  private register(): void {
    if (this.destroyed) return;
    const held = this.world.broker.get(this.id);
    if (held && held !== this) {
      this.emit('error', { type: 'unavailable-id' });
      return;
    }
    this.world.broker.set(this.id, this);
    this.disconnected = false;
    this.emit('open', this.id);
  }
  /** The line to the broker breaks; `to` takes the id over meanwhile */
  lose(to?: FakePeer): void {
    this.world.broker.delete(this.id);
    if (to) this.world.broker.set(this.id, to);
    this.disconnected = true;
    this.emit('disconnected');
  }
  reconnect(): void {
    this.world.after(120, () => this.register());
  }
  connect(to: string, o: { metadata?: unknown } = {}): FakeConn {
    const mine = new FakeConn(this, to, o.metadata);
    this.conns.push(mine);
    this.world.after(this.slowTo.includes(to) ? 11000 : 200, () => {
      const host = this.world.broker.get(to);
      if (this.destroyed) return;
      if (!host) return this.emit('error', { type: 'peer-unavailable' });
      if (host.frozen || host.destroyed) return; // nobody picks up
      const theirs = new FakeConn(host, this.id, o.metadata);
      mine.other = theirs;
      theirs.other = mine;
      host.conns.push(theirs);
      host.emit('connection', theirs);
      mine.open = theirs.open = true;
      theirs.emit('open');
      mine.emit('open');
    });
    return mine;
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.world.broker.get(this.id) === this) this.world.broker.delete(this.id);
    for (const c of this.conns) c.close();
  }
}

/**
 * The campus room (room/roomCore.ts) in this process, on the world's clock, for verify: the real RoomCore behind made-up sockets. `bound`:
 * /api/room's probe answers yes; `silent`: sockets never open (no way through); `refuse`: they close before opening (a 503)
 */
export class FakeRoom {
  readonly core: RoomCore;
  readonly sockets = new Map<string, FakeSocket>();
  bound = true;
  silent = false;
  refuse = false;
  opened = 0;
  private ids = 0;
  private timer = 0;
  private due = 0;
  constructor(readonly world: FakeWorld, limit = ROOM_LIMITS.pv) {
    this.core = new RoomCore(
      {
        send: (id, text) => void world.after(30, () => this.sockets.get(id)?.deliver(text)),
        close: (id, code) => {
          const s = this.sockets.get(id);
          this.sockets.delete(id);
          world.after(30, () => s?.closedBy(code));
        },
        keep: () => {},
        lastPing: (id) => this.sockets.get(id)?.pinged ?? 0,
        later: (at) => {
          if (this.timer && this.due <= at) return;
          world.stop(this.timer);
          this.due = at;
          this.timer = world.after(Math.max(0, at - world.now), () => {
            this.timer = this.due = 0;
            this.core.tick();
          });
        },
        save: () => {},
      },
      () => world.now,
      [],
      null,
      limit,
    );
  }
  open(): RoomSocket {
    const socket = new FakeSocket(this);
    if (this.silent) return socket;
    if (this.refuse) {
      this.world.after(50, () => socket.closedBy(1006));
      return socket;
    }
    this.world.after(80, () => {
      if (socket.readyState !== 0) return;
      const id = `r${++this.ids}`;
      socket.id = id;
      socket.readyState = 1;
      this.sockets.set(id, socket);
      this.opened++;
      socket.onopen?.();
      this.core.open(id);
    });
    return socket;
  }
  /** The line breaks under one player (a phone between towers): their socket closes, the room lets them go */
  drop(id: string): void {
    const s = this.sockets.get(id);
    if (!s) return;
    this.sockets.delete(id);
    this.core.leave(id);
    s.closedBy(1006);
  }
}
class FakeSocket implements RoomSocket {
  readyState = 0;
  id = '';
  pinged = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(private room: FakeRoom) {}
  send(text: string): void {
    if (this.readyState !== 1) return;
    this.sent.push(text);
    const w = this.room.world;
    if (text === 'ping') {
      this.pinged = w.now; // answered by the runtime, never the room
      w.after(30, () => this.deliver('pong'));
      return;
    }
    w.after(30, () => {
      if (this.room.sockets.get(this.id) === this) this.room.core.message(this.id, text);
    });
  }
  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    if (this.room.sockets.get(this.id) === this) {
      this.room.sockets.delete(this.id);
      this.room.world.after(30, () => this.room.core.leave(this.id));
    }
  }
  deliver(text: string): void {
    if (this.readyState === 1) this.onmessage?.({ data: text });
  }
  closedBy(code: number): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.({ code });
  }
}
