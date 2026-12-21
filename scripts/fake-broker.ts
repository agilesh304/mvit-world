import { createStore } from '../src/core/activities/store';
import { mergeHype, type HypeBook } from '../src/core/data/hypeBook';
import { createCampus, type CampusIO } from '../src/core/presence/campusNet';
import type { Chit } from '../src/core/presence/chit';
import { packPose } from '../src/core/presence/crowd';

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
  device(name: string, loads = 0, desk = false, lane = '', slowTo: string[] = []) {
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
    const campus = createCampus(io);
    campus.events.wavedAt = (p) => void heard.push(`wave ${p.card.name}`);
    campus.events.acted = (p, act) => void heard.push(`${act} ${p.card.name}`);
    campus.events.noted = (p, id) => void heard.push(`note ${id} ${p.card.name}`);
    campus.events.dueled = (p, d) => void heard.push(`duel ${d.k} ${d.id} ${p.card.name}`);
    campus.pose(packPose(0, 0, 0, 0, false, false));
    return {
      campus,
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
