import { createStore, type Store } from '../activities/store';
import { hype, hypeChunks, hypeLink, learnHype, type HypeBook } from '../data/hype';
import { loadPeer } from '../league/squad';
import { peerOptions } from '../net/iceServers';
import { readChit, treeChit, type Chit } from './chit';
import { CHAT, isNoteId } from '../chat/chatShape';
import { AWAY, IN_MATCH, LiveCrowd, MAX_LIVE, readAct, readCard, readPose, type LiveCard, type LivePerson, type PoseRow } from './crowd';
import { readDuel, type DuelWire } from '../duel/wire';
import { postPresence, presenceAsked, readTotal, TALLY } from './presenceTotal';
import { createNetSwitch, createRoomCampus, roomWanted, type NetVia, type RoomSocket, type Shared } from '../room/roomClient';

/**
 * The shared campus channel: students on campus at the same time see each other walk. Browser to browser like the Ground League rooms
 * (league/squad.ts): the first one in holds the channel's well-known peer id and passes everyone's position on (the hub); the others connect
 * to it. When the hub leaves, whoever is quickest takes the id over. Without a network, or with the broker away, nothing shows and the campus
 * is simply yours; it keeps trying.
 *
 * There are a few channels: the next one takes over when a hub is full, or does not answer (a phone asleep keeps its id for a while). So that
 * nobody ends up alone on the wrong one, the hub of a later channel keeps knocking on the earlier ones and moves everybody over as soon as
 * one answers and has room.
 *
 * Playing Ground League keeps the place on the channel (`setAway`): that player is not drawn on campus meanwhile. Only leaving the page, or a
 * tab hidden for a while, gives it up.
 *
 * `createCampus` takes its clock, its broker and its stores from outside, so verify plays several devices against each other.
 *
 * Only the name, department, shirt colour, avatar style, position and votes are sent, and the numbers of ready-made lines (quick chat,
 * Christmas chits). Nothing can be typed to anyone.
 */
export { campusLane, hubId } from './lane';
import { campusLane, hubId } from './lane';
export const CHANNELS = 4;
const SEND_MS = 110;
/**
 * The hub's beat with a busy channel: 110 ms up to 6 guests, easing to 200 ms at 15, so a full channel costs a phone hub about half the
 * messages (and its guests send no faster than it). Every place still goes out at least every ALIVE_MS
 */
export const tickFor = (guests: number): number => Math.round(Math.min(200, Math.max(SEND_MS, SEND_MS + (guests - 6) * 10)));
/**
 * A phone waits this much longer before going for the hub's id while a laptop or desktop is on the channel (`CampusIO.desk`, `desk: 1` on
 * its card), so the 15-guest relay lands on the laptop: more than the widest pause before a re-election (relink, 300 to 1800 ms, the same
 * back-off for both), so the laptop is always first. A channel of phones alone re-elects as fast as ever. Random within, so phones do not
 * all go at once either
 */
export const PHONE_LAG_MS = [1600, 2400] as const;
/** One duel message per guest this often at most (an invite, its answer, a cancel) */
const DUEL_GAP_MS = 400;
/** A position goes out at least this often, so both ends know the other is there */
const ALIVE_MS = 2000;
const SILENT_MS = 10000;
const HIDDEN_MS = 25000;
/** The broker never said a word, or the hub did not pick up: on to the next attempt */
const BROKER_MS = 12000;
/** For the link to the hub to open: ICE through a TURN relay on a busy mobile network can take a few seconds (a miss moves to the next channel) */
const CONNECT_MS = 10000;
/** Without a network: the first pause, and the longest one */
const RETRY_MS = [2000, 30000] as const;
/** A later channel's hub knocks on the earlier ones this often, less often while nobody answers */
const PROBE_MS = [10000, 60000] as const;
/**
 * Reconnecting (the hub left, slept or went quiet; a channel move): the others stay drawn where they stood this long, until the new hub's
 * roster shows them again (crowd.ts `hold`). Longer than a hub hand-over takes (a jittered retry, the broker, ICE), short enough that
 * somebody who really left does not linger
 */
export const GRACE_MS = 8000;
/** A link that lasted this long was a good one: the next loss starts the back-off again from the shortest pause */
const STEADY_MS = 30000;

type PeerCtor = typeof import('peerjs').Peer;
type Peer = import('peerjs').Peer;
type Conn = import('peerjs').DataConnection;
type Who = Array<{ id: string; card: LiveCard }>;
type Msg =
  | { t: 'hi'; card: LiveCard }
  /** null: no place yet (still loading); it only says this player is there */
  | { t: 'p'; p: PoseRow | null }
  /** `duel: 1` from a hub that passes duel invites on (an older hub strips the cards' `duel` flag and drops them) */
  | { t: 'who'; who: Who; duel?: 1; n?: number }
  /** hub to guests: everyone on campus across every channel (presenceTotal.ts), as the server summed it; older clients ignore it */
  | { t: 'tot'; n: number }
  | { t: 's'; s: Array<[string, PoseRow]> }
  /** guest to hub: `id` is who it is for. hub to guest: `id` is who waved, `you` whether it was at them */
  | { t: 'wave'; id: string; you?: boolean }
  /** a quick-chat line or a fist bump (crowd.ts `readAct`), addressed like a wave */
  | { t: 'act'; id: string; act: number; you?: boolean }
  /** the latest fortune pulled at the Christmas tree */
  | { t: 'chit'; chit: Chit }
  /**
   * a demo-chat note (docs/SUPABASE_PLAN.md): never its text, only the id the server issued (a UUID). Guest to hub: `to` is the addressee.
   * Hub to guest: `from` is the sender. The hub relays it to the addressee ALONE, one per CHAT.relayGapMs per guest
   */
  | { t: 'note'; id: string; to?: string; from?: string }
  /** a duel invite or its answer (duel/wire.ts), addressed like a note: guest to hub `to`, hub to guest `from`; to that player alone */
  | { t: 'duel'; d: DuelWire; to?: string; from?: string }
  | { t: 'hype'; book: HypeBook }
  | { t: 'full' }
  /** to another hub that knocked: how many more fit here */
  | { t: 'room'; free: number }
  /** hub to its guests: everyone meets on this channel from now on */
  | { t: 'move'; channel: number };

interface Guest {
  conn: Conn;
  card: LiveCard | null;
  row: PoseRow | null;
  fresh: boolean;
  heard: number;
  waved: number;
  acted: number;
  pulled: number;
  noted: number;
  dueled: number;
}

export interface CampusEvents {
  wavedAt: (p: LivePerson) => void;
  acted: (p: LivePerson, act: number) => void;
  /** a demo-chat note for this player: its id, to fetch the text from /api/chat/msg */
  noted: (p: LivePerson, id: string) => void;
  /** a duel invite, or its answer, for this player (core/duel) */
  dueled: (p: LivePerson, d: DuelWire) => void;
}
export interface CampusIO {
  peer(): Promise<PeerCtor>;
  /** What each Peer is made with: STUN and the TURN relay (net/iceServers.ts). Left out by verify's fake broker */
  options?(): Promise<object>;
  now(): number;
  after(ms: number, f: () => void): number;
  every(ms: number, f: () => void): number;
  stop(timer: number): void;
  /** A laptop or desktop (a fine pointer, no touch): it goes for the hub's id first (PHONE_LAG_MS) */
  desk?: boolean;
  /** the campus lane (`campusLane`): '' the live campus */
  lane?: string;
  votes: { all(): HypeBook; learn(raw: unknown): HypeBook | null };
  /**
   * The hub's report to /api/presence (presenceTotal.ts `postPresence`): the total on campus across channels, or null. Left out where nobody
   * may ask (vite dev, `?solo=1`, the shots): then the pill shows this channel alone
   */
  tally?(beat: { channel: number; hub: string; count: number }): Promise<number | null>;
  tree: Store<Chit | null>;
}

const SELF_HUB = 'hub';

/**
 * `shared`: the crowd, the online count and the events this campus feeds, when the campus room (room/roomClient.ts) feeds the same ones and
 * may hand over to this campus; left out, its own
 */
export function createCampus(io: CampusIO, shared?: Shared) {
  const crowd = shared?.crowd ?? new LiveCrowd();
  /** `total`: everyone on campus across channels as the server last summed it (0: not known) */
  const status = shared?.status ?? createStore<{ on: boolean; others: number; total: number }>({ on: false, others: 0, total: 0 });
  const events: CampusEvents = shared?.events ?? { wavedAt: () => {}, acted: () => {}, noted: () => {}, dueled: () => {} };
  const net = {
    wanted: false,
    /** changes with every attempt: callbacks of an older one do nothing */
    run: 0,
    channel: 0,
    misses: 0,
    /** attempts in a row that did not even reach the broker */
    fails: 0,
    /** a hub's tries to get back to the broker */
    lost: 0,
    moving: false,
    away: false,
    /** in a match: the place goes out with IN_MATCH */
    busy: false,
    /** the beat the timer runs at now (tickFor) */
    beat: SEND_MS,
    probeAt: 0,
    probeGap: PROBE_MS[0] as number,
    probeNext: 0,
    peer: null as Peer | null,
    host: null as Conn | null,
    hostHeard: 0,
    hub: false,
    guests: new Map<string, Guest>(),
    card: readCard(null),
    pose: null as PoseRow | null,
    sent: '',
    sentAt: 0,
    retry: 0,
    timer: 0,
    /** losses of the hub in a row, each soon after the last: the next attempt waits longer (`relink`) */
    flaps: 0,
    /** channels in a row that answered "full": after every one of them, a long pause before the next lap (`full`) */
    fulls: 0,
    linkedAt: 0,
    /** the hub this guest is on passes duels on (its roster said `duel: 1`) */
    hubDuel: false,
    /** the campus-wide total (presenceTotal.ts) and when it was heard; 0: none */
    total: 0,
    totalAt: 0,
    /** when this hub reports its channel next */
    tallyAt: 0,
  };

  const publish = () => {
    const s = { on: net.hub || net.host?.open === true, others: [...crowd.people.values()].filter((p) => !p.away).length, total: net.total };
    const old = status.get();
    if (s.on !== old.on || s.others !== old.others || s.total !== old.total) status.set(s);
  };
  /** A total heard (the server's reply, or the hub's word): kept TALLY.keepMs */
  const learnTotal = (raw: unknown): void => {
    const n = readTotal(raw);
    if (n === null) return;
    net.total = n;
    net.totalAt = io.now();
    publish();
  };
  /** What this hub reports: itself and every guest on the campus now (not those in Ground League), as its own pill counts */
  const channelCount = (): number =>
    Math.min(TALLY.maxChannel, 1 + [...net.guests.values()].filter((g) => g.card && !(g.row && g.row[4] & AWAY)).length);
  /** The hub's report, at most every TALLY.everyMs; the answer goes on to every guest */
  function tally(now: number): void {
    if (!io.tally || now < net.tallyAt) return;
    net.tallyAt = now + TALLY.everyMs;
    const run = net.run;
    void io.tally({ channel: net.channel, hub: hubId(net.channel, io.lane), count: channelCount() }).then((raw) => {
      const n = readTotal(raw);
      if (run !== net.run || !net.hub || n === null) return;
      learnTotal(n);
      toGuests({ t: 'tot', n });
    }, () => {});
  }
  const post = (c: Conn | null | undefined, msg: Msg) => {
    if (c?.open) c.send(msg);
  };
  const toGuests = (msg: Msg, except?: string) => {
    for (const [id, g] of net.guests) if (id !== except) post(g.conn, msg);
  };

  /**
   * Off the channel. `keep`: only for a moment (a reconnect), so everyone stays drawn for GRACE_MS and is matched up again by their card
   * (all on screen used to vanish together and pop back seconds later). Leaving the campus or a hidden tab clears them at once
   */
  function drop(keep = false): void {
    net.run++;
    io.stop(net.retry);
    io.stop(net.timer);
    net.timer = 0;
    net.beat = SEND_MS;
    net.moving = false;
    net.lost = 0;
    const { peer } = net;
    net.peer = net.host = null;
    net.hub = false;
    net.guests.clear();
    net.sent = '';
    net.sentAt = 0;
    if (!keep) {
      crowd.clear();
      net.total = net.totalAt = 0; // off campus: the total is somebody else's now (a hand-over keeps it, see `learnTotal`)
    }
    else if (crowd.hold(io.now() + GRACE_MS)) io.after(GRACE_MS + 50, () => crowd.expire(io.now()) && publish());
    publish();
    try {
      peer?.destroy(); // closes its connections too
    } catch {
      /* already gone */
    }
  }
  /** `scale`: a re-election's back-off, which a phone's lag follows too, so a laptop stays first at the same back-off */
  function again(ms: number, channel = net.channel, scale = 1): void {
    drop(true);
    net.channel = channel % CHANNELS;
    // a phone leaves the hub to a laptop it knows is here (the crowd is held over the reconnect; the hub that just went does not count)
    const deskHere = !io.desk && [...crowd.people.values()].some((p) => p.id !== SELF_HUB && p.card.desk === 1);
    const lag = deskHere ? (PHONE_LAG_MS[0] + Math.random() * (PHONE_LAG_MS[1] - PHONE_LAG_MS[0])) * scale : 0;
    if (net.wanted) net.retry = io.after(ms + lag, () => void claim());
  }
  /**
   * The hub closed or went quiet. Everyone on the channel learns it at the same moment, so each waits its own random pause before going for
   * the hub's id (one gets it, the rest visit); and a link that keeps breaking waits longer each time, never a storm of resets
   */
  function relink(): void {
    net.flaps = net.linkedAt && io.now() - net.linkedAt < STEADY_MS ? Math.min(net.flaps + 1, 4) : 0;
    again((300 + Math.random() * 1500) * 1.6 ** net.flaps, net.channel, 1.6 ** net.flaps);
  }
  /**
   * This channel's hub is full: the next channel soon. Once every channel has said so (CHANNELS x (MAX_LIVE + 1) players, 64), wait 30 to 60 s
   * before another lap instead of knocking on the broker every second for ever
   */
  function full(): void {
    const lap = ++net.fulls >= CHANNELS;
    if (lap) net.fulls = 0;
    again(lap ? 30000 + Math.random() * 30000 : 400 + Math.random() * 800, net.channel + 1);
  }
  /** No broker: soon again, then less and less often */
  function offline(): void {
    again(Math.min(RETRY_MS[1], RETRY_MS[0] * 2 ** net.fails++) * (0.8 + Math.random() * 0.4));
  }
  /** The broker knows nobody by the hub's id although it was taken a moment ago: the hub just left, so its place is free. Not twice in a row */
  function vacant(): void {
    const move = ++net.misses >= 2;
    if (move) net.misses = 0;
    again(300 + Math.random() * 900, net.channel + (move ? 1 : 0));
  }
  /** The id is held by somebody who does not answer (a phone asleep, a network in the way): meet on the next channel */
  function silent(): void {
    net.misses = 0;
    again(200 + Math.random() * 600, net.channel + 1);
  }
  /** A hub and all its guests go to another channel; the guests are told first */
  function moveTo(channel: number): void {
    if (net.moving) return;
    net.moving = true;
    toGuests({ t: 'move', channel });
    const run = net.run;
    io.after(300, () => {
      if (run === net.run) again(200, channel);
    });
  }
  /** Knock on an earlier channel: if its hub answers and everyone here fits, that is where we all meet */
  function probe(channel: number): void {
    const run = net.run;
    const peer = net.peer;
    if (!peer || peer.disconnected || peer.destroyed) return;
    const conn = peer.connect(hubId(channel, io.lane), { serialization: 'json', reliable: true, metadata: { probe: true } }) as Conn | undefined;
    if (!conn) return;
    conn.on('data', (raw: unknown) => {
      const msg = raw as Msg | null;
      if (run !== net.run || msg?.t !== 'room') return;
      net.probeGap = PROBE_MS[0];
      if (Number(msg.free) > net.guests.size) moveTo(channel);
    });
    conn.on('error', () => {});
    io.after(CONNECT_MS, () => conn.close());
  }

  /** Everyone on the hub's channel but `forId` */
  const roster = (forId: string): Who => [
    { id: SELF_HUB, card: net.card },
    ...[...net.guests].filter(([id, g]) => g.card && id !== forId).map(([id, g]) => ({ id, card: g.card! })),
  ];
  function tellRoster(): void {
    retick(net.guests.size);
    crowd.roster(roster('').slice(1));
    for (const [id, g] of net.guests) {
      post(g.conn, { t: 'who', who: roster(id), duel: 1, ...(net.total ? { n: net.total } : {}) });
      g.fresh = true; // a newcomer needs everyone's place, also of those who stand still
    }
    net.sent = '';
    publish();
  }
  function takeHype(raw: unknown, from?: string): void {
    const added = io.votes.learn(raw);
    if (added && net.hub) for (const book of hypeChunks(added)) toGuests({ t: 'hype', book }, from);
  }

  function accept(conn: Conn, run: number): void {
    const gone = () => {
      if (run === net.run && net.guests.get(conn.peer)?.conn === conn) {
        net.guests.delete(conn.peer);
        tellRoster();
      }
    };
    if ((conn.metadata as { probe?: unknown } | undefined)?.probe) {
      conn.on('open', () => {
        if (run === net.run && net.hub && !net.moving) post(conn, { t: 'room', free: MAX_LIVE - net.guests.size });
      });
      conn.on('error', () => {});
      io.after(CONNECT_MS, () => conn.close());
      return;
    }
    conn.on('open', () => {
      if (run !== net.run) return;
      if (net.guests.size >= MAX_LIVE && !net.guests.has(conn.peer)) {
        post(conn, { t: 'full' });
        io.after(400, () => conn.close());
        return;
      }
      net.guests.set(conn.peer, { conn, card: null, row: null, fresh: false, heard: io.now(), waved: 0, acted: 0, pulled: 0, noted: -Infinity, dueled: -Infinity });
      for (const book of hypeChunks(io.votes.all())) post(conn, { t: 'hype', book });
    });
    conn.on('data', (raw: unknown) => {
      const g = net.guests.get(conn.peer);
      const msg = raw as Msg | null;
      if (run !== net.run || !g || !msg || typeof msg !== 'object') return;
      g.heard = io.now();
      if (msg.t === 'hi') {
        const newcomer = !g.card;
        g.card = readCard(msg.card);
        tellRoster();
        const pinned = io.tree.get();
        if (newcomer && pinned) post(g.conn, { t: 'chit', chit: pinned });
      } else if (msg.t === 'p') {
        const row = readPose(msg.p);
        if (!row || !g.card) return;
        g.row = row;
        g.fresh = true;
        crowd.place(conn.peer, row);
        publish();
      } else if (msg.t === 'wave') {
        if (!g.card || g.heard - g.waved < 1000) return;
        g.waved = g.heard;
        const p = crowd.wave(conn.peer);
        for (const [id, other] of net.guests) if (id !== conn.peer) post(other.conn, { t: 'wave', id: conn.peer, you: id === msg.id });
        if (p && msg.id === SELF_HUB) events.wavedAt(p);
      } else if (msg.t === 'act') {
        const act = readAct(msg.act);
        if (act === null || !g.card || g.heard - g.acted < 900) return;
        g.acted = g.heard;
        const p = crowd.act(conn.peer, act);
        for (const [id, other] of net.guests) if (id !== conn.peer) post(other.conn, { t: 'act', id: conn.peer, act, you: id === msg.id });
        if (p && msg.id === SELF_HUB) events.acted(p, act);
      } else if (msg.t === 'chit') {
        const chit = readChit(msg.chit);
        if (!chit || !g.card || g.heard - g.pulled < 700) return;
        g.pulled = g.heard;
        const signed = { ...chit, name: g.card.name, dept: g.card.dept }; // nobody pulls one in somebody else's name
        io.tree.set(signed);
        toGuests({ t: 'chit', chit: signed }, conn.peer);
      } else if (msg.t === 'note') {
        // a server-issued id, to one addressee, paced: to the hub itself, or passed on to that guest alone
        if (!isNoteId(msg.id) || typeof msg.to !== 'string' || !g.card || g.heard - g.noted < CHAT.relayGapMs) return;
        g.noted = g.heard;
        const p = crowd.people.get(conn.peer);
        if (msg.to === SELF_HUB) {
          if (p) events.noted(p, msg.id);
        } else if (msg.to !== conn.peer) post(net.guests.get(msg.to)?.conn, { t: 'note', id: msg.id, from: conn.peer });
      } else if (msg.t === 'duel') {
        // structured, to one addressee, paced: for the hub itself, or passed on to that guest alone, signed with who sent it
        const d = readDuel(msg.d);
        if (!d || typeof msg.to !== 'string' || !g.card || g.heard - g.dueled < DUEL_GAP_MS) return;
        g.dueled = g.heard;
        const p = crowd.people.get(conn.peer);
        if (msg.to === SELF_HUB) {
          if (p) events.dueled(p, d);
        } else if (msg.to !== conn.peer) post(net.guests.get(msg.to)?.conn, { t: 'duel', d, from: conn.peer });
      } else if (msg.t === 'hype') takeHype(msg.book, conn.peer);
    });
    conn.on('close', gone);
    conn.on('error', gone);
  }

  /** Try to be the hub of the channel; if someone is already, visit them */
  async function claim(): Promise<void> {
    const run = ++net.run;
    let Ctor: PeerCtor;
    let options: object;
    try {
      Ctor = await io.peer();
      options = (await io.options?.()) ?? { debug: 0 };
    } catch {
      if (run === net.run) offline();
      return;
    }
    if (run !== net.run || !net.wanted) return;
    const peer = new Ctor(hubId(net.channel, io.lane), options);
    net.peer = peer;
    let taken = false;
    io.after(BROKER_MS, () => {
      if (run === net.run && !net.hub && !taken) offline();
    });
    peer.on('open', () => {
      if (run !== net.run) return;
      net.lost = 0;
      if (net.hub) return; // back at the broker, the same hub as before
      net.hub = true;
      net.misses = net.fails = net.fulls = 0;
      net.probeGap = PROBE_MS[0];
      net.probeAt = io.now() + 2500; // the first knock soon
      net.probeNext = 0;
      net.linkedAt = io.now();
      net.tallyAt = io.now() + TALLY.firstMs; // the new hub reports once its guests have found it again
      startTicking();
      publish();
    });
    peer.on('connection', (conn: Conn) => accept(conn, run));
    peer.on('error', (err: { type?: string }) => {
      if (run !== net.run || taken) return;
      if (net.hub) {
        // a hub that lost the broker keeps the friends it has; but if another hub took its id meanwhile, nobody new would ever find it: join them
        if (err.type === 'unavailable-id') moveTo(net.channel);
        return;
      }
      if (err.type === 'unavailable-id') {
        taken = true;
        peer.destroy();
        visit(Ctor, run, options);
      } else offline();
    });
    peer.on('disconnected', () => {
      if (run !== net.run || !net.hub) return;
      io.after(Math.min(15000, 1000 * 2 ** net.lost++), () => {
        if (run === net.run && !peer.destroyed && peer.disconnected) peer.reconnect();
      });
    });
  }

  function visit(Ctor: PeerCtor, run: number, options: object): void {
    const peer = new Ctor(options);
    net.peer = peer;
    const live = () => run === net.run;
    io.after(BROKER_MS, () => {
      if (live() && !net.host) offline();
    });
    peer.on('error', (err: { type?: string }) => {
      if (!live() || net.host?.open) return;
      if (err.type === 'peer-unavailable') vacant();
      else offline();
    });
    peer.on('open', () => {
      if (!live() || net.host) return;
      const conn = peer.connect(hubId(net.channel, io.lane), { serialization: 'json', reliable: true });
      net.host = conn;
      net.fails = 0;
      io.after(CONNECT_MS, () => {
        if (live() && !conn.open) silent();
      });
      conn.on('open', () => {
        if (!live()) return;
        net.misses = 0;
        net.hostHeard = net.linkedAt = io.now();
        post(conn, { t: 'hi', card: net.card });
        for (const book of hypeChunks(io.votes.all())) post(conn, { t: 'hype', book });
        startTicking();
        publish();
      });
      conn.on('data', (raw: unknown) => {
        const msg = raw as Msg | null;
        if (!live() || !msg || typeof msg !== 'object') return;
        net.hostHeard = io.now();
        if (msg.t === 'who' && Array.isArray(msg.who)) {
          net.fulls = 0; // taken in: this channel had room
          net.hubDuel = msg.duel === 1;
          if (msg.n !== undefined) learnTotal(msg.n);
          crowd.roster(msg.who.slice(0, MAX_LIVE).flatMap((w) => (typeof w?.id === 'string' ? [{ id: w.id.slice(0, 64), card: readCard(w.card) }] : [])));
          retick(Math.min(MAX_LIVE, msg.who.length)); // the others on the channel, as many as the hub has guests
          net.sent = ''; // somebody new: say again where we are
          publish();
        } else if (msg.t === 's' && Array.isArray(msg.s)) {
          for (const e of msg.s.slice(0, MAX_LIVE + 1)) {
            const row = Array.isArray(e) ? readPose(e[1]) : null;
            if (row) crowd.place(e[0], row);
          }
          publish();
        } else if (msg.t === 'wave') {
          const p = crowd.wave(msg.id);
          if (p && msg.you) events.wavedAt(p);
        } else if (msg.t === 'act') {
          const act = readAct(msg.act);
          const p = act === null ? null : crowd.act(msg.id, act);
          if (p && msg.you) events.acted(p, p.said);
        } else if (msg.t === 'chit') {
          const chit = readChit(msg.chit);
          if (chit) io.tree.set(chit);
        } else if (msg.t === 'note') {
          const p = typeof msg.from === 'string' ? crowd.people.get(msg.from) : undefined;
          if (p && isNoteId(msg.id)) events.noted(p, msg.id);
        } else if (msg.t === 'duel') {
          const d = readDuel(msg.d);
          const p = typeof msg.from === 'string' ? crowd.people.get(msg.from) : undefined;
          if (p && d) events.dueled(p, d);
        } else if (msg.t === 'hype') takeHype(msg.book);
        else if (msg.t === 'tot') learnTotal(msg.n);
        else if (msg.t === 'full') full();
        // the hub that sent us goes first; spread out, so that one of us does not take the place before it is needed
        else if (msg.t === 'move' && Number.isInteger(msg.channel) && msg.channel >= 0) again(700 + Math.random() * 1200, msg.channel);
      });
      const gone = () => {
        if (live()) relink();
      };
      conn.on('close', gone);
      conn.on('error', gone);
    });
  }

  /** The beat follows the channel's size (tickFor); the timer is set again only when it changes, and only once it runs */
  function retick(guests: number): void {
    const beat = tickFor(guests);
    if (beat === net.beat) return;
    net.beat = beat;
    if (net.timer) startTicking();
  }
  function startTicking(): void {
    io.stop(net.timer);
    net.timer = io.every(net.beat, () => {
      const now = io.now();
      const bits = net.pose ? net.pose[4] | (net.away ? AWAY : 0) | (net.busy ? IN_MATCH : 0) : 0;
      const pose: PoseRow | null = net.pose && bits !== net.pose[4] ? [net.pose[0], net.pose[1], net.pose[2], net.pose[3], bits] : net.pose;
      const mine = JSON.stringify(pose);
      const due = mine !== net.sent || now - net.sentAt > ALIVE_MS;
      if (net.total && now - net.totalAt > TALLY.keepMs) {
        net.total = net.totalAt = 0; // nobody said it for a while (an older hub, no Supabase): this channel's own count again
        publish();
      }
      if (!net.hub) {
        if (now - net.hostHeard > SILENT_MS) return relink();
        if (due) post(net.host, { t: 'p', p: pose });
      } else {
        if (net.channel > 0 && now >= net.probeAt) {
          net.probeAt = now + net.probeGap;
          net.probeGap = Math.min(PROBE_MS[1], net.probeGap * 1.4);
          probe(net.probeNext++ % net.channel);
        }
        for (const [id, g] of [...net.guests])
          if (now - g.heard > SILENT_MS) {
            net.guests.delete(id);
            g.conn.close();
            tellRoster();
          }
        tally(now);
        const rows: Array<[string, PoseRow]> = due && pose ? [[SELF_HUB, pose]] : [];
        for (const [id, g] of net.guests)
          if (g.fresh && g.row) {
            rows.push([id, g.row]);
            g.fresh = false;
          }
        if (rows.length || due) for (const [id, g] of net.guests) post(g.conn, { t: 's', s: rows.filter((r) => r[0] !== id) });
      }
      if (due) {
        net.sent = mine;
        net.sentAt = now;
      }
    });
  }

  /** Gives the place on the channel up, until `wake`: nobody is drawn meanwhile (a hidden tab, a page going away) */
  const sleep = (): void => drop();
  /** Back: on the channel again if we are not (or no longer) on one */
  function wake(): void {
    if (!net.wanted || net.peer) return; // on a channel, or on the way to one
    net.fails = 0;
    again(200 + Math.random() * 600); // `online` comes to every phone on a Wi-Fi at once
  }
  /** On campus: join the channel, or change the card shown on it */
  function join(card: LiveCard): void {
    net.card = io.desk ? { ...readCard(card), desk: 1 } : readCard(card);
    if (net.wanted) {
      if (net.hub) tellRoster();
      else post(net.host, { t: 'hi', card: net.card });
      return;
    }
    net.wanted = true;
    net.fails = net.misses = net.channel = 0;
    again(600);
  }
  function leave(): void {
    net.wanted = false;
    drop();
  }
  return {
    crowd,
    status,
    events,
    join,
    leave,
    sleep,
    wake,
    /** Which channel, and whether this device is its hub (verify, and a look from the console) */
    where: () => ({ channel: net.channel, hub: net.hub }),
    /** Whether duel invites get through here: this device is the hub, or its hub said so (an older hub drops them) */
    hubDuels: (): boolean => net.hub || net.hubDuel,
    /** Where this player stands now; sent about nine times a second, only when it changed */
    pose(row: PoseRow): void {
      net.pose = row;
    },
    away(on: boolean): void {
      net.away = on;
    },
    /** In a match or a game that has the screen: still drawn, but nobody can call this player into a duel */
    busy(on: boolean): void {
      net.busy = on;
    },
    /** A duel invite or its answer (duel/wire.ts) for `to` alone */
    duel(to: string, d: DuelWire): void {
      if (!to || !readDuel(d)) return;
      if (net.hub) post(net.guests.get(to)?.conn, { t: 'duel', d, from: SELF_HUB });
      else post(net.host, { t: 'duel', d, to });
    },
    vote(book: HypeBook): void {
      if (net.hub) toGuests({ t: 'hype', book });
      else post(net.host, { t: 'hype', book });
    },
    wave(to: string): void {
      if (net.hub) for (const [id, g] of net.guests) post(g.conn, { t: 'wave', id: SELF_HUB, you: id === to });
      else post(net.host, { t: 'wave', id: to });
    },
    act(to: string, act: number): void {
      if (net.hub) for (const [id, g] of net.guests) post(g.conn, { t: 'act', id: SELF_HUB, act, you: id === to });
      else post(net.host, { t: 'act', id: to, act });
    },
    /** A demo-chat note's id for `to` alone (the hub passes it on to nobody else) */
    note(to: string, id: string): void {
      if (!isNoteId(id) || !to) return;
      if (net.hub) post(net.guests.get(to)?.conn, { t: 'note', id, from: SELF_HUB });
      else post(net.host, { t: 'note', id, to });
    },
    pin(raw: Chit): void {
      const chit = readChit(raw);
      if (!chit) return;
      io.tree.set(chit);
      if (net.hub) toGuests({ t: 'chit', chit });
      else post(net.host, { t: 'chit', chit });
    },
  };
}

// ---------------------------------------------------------------- this device's own place on campus
/** The campus lane this page is on ('' the live campus; see `campusLane`) */
export const CAMPUS_LANE = typeof location !== 'undefined' ? campusLane(location.hostname, location.search) : '';
const shared: Shared = {
  crowd: new LiveCrowd(),
  status: createStore<{ on: boolean; others: number; total: number }>({ on: false, others: 0, total: 0 }),
  events: { wavedAt: () => {}, acted: () => {}, noted: () => {}, dueled: () => {} },
};
const peerCampus = createCampus({
  peer: async () => (await loadPeer()).Peer,
  options: peerOptions,
  now: () => Date.now(),
  after: (ms, f) => window.setTimeout(f, ms),
  every: (ms, f) => window.setInterval(f, ms),
  stop: (timer) => window.clearTimeout(timer), // timeouts and intervals share their ids
  desk: typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches === true && !(navigator.maxTouchPoints > 0),
  lane: CAMPUS_LANE,
  // the hub's report for the campus-wide total: only on our Pages hosts (or `?presence=1`), never in vite dev or the shots
  ...(typeof location !== 'undefined' && presenceAsked(location.hostname, location.search) ? { tally: postPresence } : {}),
  votes: { all: () => hype.get().book, learn: learnHype },
  tree: treeChit,
}, shared);
/**
 * `?net=1` and `?net=do`: the online pill spells out the network (ui/OnlinePill.tsx); with the room, a ping every 5 s for its latency
 */
export const NET_DETAIL = typeof location !== 'undefined' && new URLSearchParams(location.search).getAll('net').some((v) => v === '1' || v === 'do' || v === 'peer');
/** `?net=do` off the live site: the campus room first (room/roomClient.ts), the PeerJS channels if it cannot be had */
const roomCampus =
  typeof location !== 'undefined' && typeof WebSocket !== 'undefined' && roomWanted(location.hostname, location.search)
    ? createRoomCampus(
        {
          open: () => new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/room`) as unknown as RoomSocket,
          probe: async () => {
            try {
              const res = await fetch('/api/room', { headers: { accept: 'application/json' } });
              return res.ok && ((await res.json()) as { room?: unknown } | null)?.room === true;
            } catch {
              return false; // vite dev answers the page itself: no room here
            }
          },
          now: () => Date.now(),
          after: (ms, f) => window.setTimeout(f, ms),
          every: (ms, f) => window.setInterval(f, ms),
          stop: (timer) => window.clearTimeout(timer),
          tree: treeChit,
          measure: NET_DETAIL,
        },
        shared,
      )
    : null;
/** Which network this page plays on now, the room's latency and why it gave up (the `?net=1` read-out) */
export const campusVia = createStore<NetVia>({ via: 'peer', ms: null, why: '' });
const here = { ...createNetSwitch(peerCampus, roomCampus, shared.crowd, campusVia), crowd: shared.crowd, status: shared.status, events: shared.events };
export const crowd = here.crowd;
/** Whether this device is on a channel, and how many others are on campus */
export const campusNet = here.status;
/** App listens: someone waved at this player, or said a quick line to them */
export const campusEvents = here.events;
export const setMyPose = here.pose;
/** In Ground League: the place on the channel stays, nobody sees this player standing about */
export const setCampusAway = here.away;
/** Everyone nearby sees the hand go up; `to` is told it was for them ('' for nobody in particular) */
export const sendWave = (to = ''): void => here.wave(to);
/** A quick-chat line or a fist bump for `to`; everyone nearby sees the bubble */
export const sendAct = here.act;
/** The fortune just pulled hangs on the tree, here and on every screen of the channel */
export const pinChit = here.pin;
/** A demo-chat note's server id, for one player alone (never its text) */
export const sendNote = here.note;
/** A duel invite or its answer for one player (core/duel) */
export const sendDuel = here.duel;
/** In a match or a game that has the screen: others see IN_MATCH and offer no duel */
export const setCampusBusy = here.busy;
/** Whether duel invites get through on this channel (an older hub drops them) */
export const campusHubDuels = here.hubDuels;
/** The PeerJS channel this page is on, and whether it is its hub (the `?net=1` read-out) */
export const campusWhere = here.where;

let hiddenTimer = 0;
/** A hidden tab falls asleep: it gives its place up, and comes back when it is looked at */
function onVisibility(): void {
  window.clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden') hiddenTimer = window.setTimeout(here.sleep, HIDDEN_MS);
  else here.wake();
}
let joined = false;
/** On campus: join the channel, or change the card shown on it. Settings, language, quality and Ground League do not touch it */
export function joinCampus(card: LiveCard): void {
  if (!joined) {
    joined = true;
    hypeLink.send = here.vote;
    document.addEventListener('visibilitychange', onVisibility);
    // a page that goes away hands its id back at once, so that a reload or the next student finds the place free. `pagehide` and not
    // `beforeunload`: phones fire only the first, and the second also fires for links that open an app and leave the page where it is
    window.addEventListener('pagehide', here.sleep);
    document.addEventListener('freeze', here.sleep);
    window.addEventListener('pageshow', here.wake);
    window.addEventListener('online', here.wake);
  }
  here.join(card);
}
export function leaveCampus(): void {
  if (joined) {
    joined = false;
    hypeLink.send = () => {};
    window.clearTimeout(hiddenTimer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', here.sleep);
    document.removeEventListener('freeze', here.sleep);
    window.removeEventListener('pageshow', here.wake);
    window.removeEventListener('online', here.wake);
  }
  here.leave();
}
