import type { Store } from '../activities/store';
import { isNoteId } from '../chat/chatShape';
import { readDuel, type DuelWire } from '../duel/wire';
import type { HypeBook } from '../data/hype';
import { readChit, type Chit } from '../presence/chit';
import { AWAY, IN_MATCH, LiveCrowd, MAX_CROWD, readAct, readCard, readPose, type LiveCard, type PoseRow } from '../presence/crowd';
import type { CampusEvents } from '../presence/campusNet';

/**
 * The browser's side of the campus room (workers/campus-room, room/roomCore.ts): ONE shared campus for up to 60 over a WebSocket to our own
 * `/api/room`, instead of the PeerJS channels. The default on our hosts, the live site included; `?net=peer` or `?chan=` keeps PeerJS (`roomWanted`).
 *
 * It feeds the very same crowd, online count and events as the PeerJS campus (presence/campusNet.ts `createCampus`), so nothing else in the
 * game knows which one runs: name tags, bubbles, waves, lines, demo-chat note ids and duel invites all arrive the same way. The matches
 * themselves stay phone to phone (Pen Fight's duel link, Ground League's rooms).
 *
 * It sends its place at most every ROOM_CLIENT.sendMs (4 a second) and only when it changed; standing, a bare `ping` every keepaliveMs
 * (answered `pong` by Cloudflare without waking the room). It gives up for this page, and the PeerJS channels take over
 * (`createNetSwitch`), when: the room is not bound here (the probe), the socket never opens within connectMs (a 503, a network in the way),
 * the room turns it away (4029 the day's budget, 4030 full), or the link drops `drops` times. A single drop reconnects, everyone held where
 * they stood for graceMs (crowd.ts `hold`), as a PeerJS hand-over does.
 */
export const ROOM_CLIENT = {
  connectMs: 5000,
  sendMs: 250,
  keepaliveMs: 10000,
  /** with the network read-out on (`?net=1`, `?net=do`): a ping this often, for the latency */
  measureMs: 5000,
  /** after a drop, the next try waits this long (random within) */
  retryMs: [800, 2000] as const,
  /** a link that lasted this long was a good one: the drops count from 0 again */
  steadyMs: 120000,
  drops: 2,
  /** presence/campusNet.ts GRACE_MS (verify checks they agree) */
  graceMs: 8000,
} as const;

/**
 * Whether this page asks for the room (on our hosts it is the default: the live site and every Preview deploy).
 * - `?net=peer` anywhere: the PeerJS channels (a test of the fall back path); it wins over everything else;
 * - `?net=do`: the room (also on this laptop and the LAN, where `wrangler pages dev` may have one);
 * - `mvit-world.pages.dev` and a Preview deploy (`<branch>.` / `<hash>.mvit-world.pages.dev`): the room, unless `?chan=` asks for a PeerJS
 *   lane (`live` or private);
 * - anywhere else (local copies): PeerJS.
 * The room gives up to PeerJS by itself (unbound, no open in 5 s, refused, its day's budget, full, two drops): see createRoomCampus.
 * Each value of `net` is read, so `?net=do&net=1` works in either order.
 */
export function roomWanted(hostname: string, search: string): boolean {
  const host = hostname.toLowerCase();
  let q: URLSearchParams;
  try {
    q = new URLSearchParams(search);
  } catch {
    return false;
  }
  const net = q.getAll('net');
  if (net.includes('peer')) return false;
  if (net.includes('do')) return true;
  return (host === 'mvit-world.pages.dev' || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host)) && !q.has('chan');
}

export interface RoomSocket {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onerror: (() => void) | null;
}
export interface RoomIO {
  /** a WebSocket to /api/room */
  open(): RoomSocket;
  /** whether the room is bound here (GET /api/room answers `{ room: true }`); asked once, before the first socket */
  probe(): Promise<boolean>;
  now(): number;
  after(ms: number, f: () => void): number;
  every(ms: number, f: () => void): number;
  stop(timer: number): void;
  tree: Store<Chit | null>;
  /** the network read-out is on: ping every measureMs for the latency */
  measure?: boolean;
}
export interface Shared {
  crowd: LiveCrowd;
  status: Store<{ on: boolean; others: number; total: number }>;
  events: CampusEvents;
}
/** Why the room gave up: the switch says so in the read-out */
export type GiveUp = 'unbound' | 'timeout' | 'refused' | 'budget' | 'full' | 'drops';
const OPEN = 1;

export function createRoomCampus(io: RoomIO, shared: Shared) {
  const { crowd, status, events } = shared;
  const info = { ms: null as number | null, onGiveUp: (why: GiveUp): void => void why, onInfo: (): void => {} };
  const net = {
    wanted: false,
    given: false,
    probed: false,
    run: 0,
    ws: null as RoomSocket | null,
    opened: false,
    me: '',
    cards: new Map<string, LiveCard>(),
    card: readCard(null),
    pose: null as PoseRow | null,
    away: false,
    busy: false,
    sent: '',
    lastSend: 0,
    /** a ping out and not yet answered (0: none), and when the last one went */
    pingAt: 0,
    pingedAt: 0,
    linkedAt: 0,
    drops: 0,
    loop: 0,
    connectTimer: 0,
    retry: 0,
  };

  const publish = () => {
    const s = { on: net.opened, others: [...crowd.people.values()].filter((p) => !p.away).length, total: 0 };
    const old = status.get();
    if (s.on !== old.on || s.others !== old.others || s.total !== old.total) status.set(s);
  };
  const raw = (text: string): void => {
    if (net.ws && net.opened && net.ws.readyState === OPEN) net.ws.send(text);
  };
  const say = (msg: unknown): void => raw(JSON.stringify(msg));
  const roster = (): void => crowd.roster([...net.cards].map(([id, card]) => ({ id, card })));

  function take(data: unknown): void {
    if (typeof data !== 'string') return;
    if (data === 'pong') {
      if (net.pingAt) {
        info.ms = Math.max(0, Math.round(io.now() - net.pingAt));
        net.pingAt = 0;
        info.onInfo();
      }
      return;
    }
    let msg: Record<string, unknown>;
    try {
      const v: unknown = JSON.parse(data);
      if (!v || typeof v !== 'object' || Array.isArray(v)) return;
      msg = v as Record<string, unknown>;
    } catch {
      return;
    }
    const idOf = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : null);
    if (msg.t === 'all' && Array.isArray(msg.who)) {
      net.me = idOf(msg.me) ?? '';
      net.cards.clear();
      const rows: Array<[string, PoseRow]> = [];
      for (const w of msg.who.slice(0, MAX_CROWD)) {
        const id = Array.isArray(w) ? idOf(w[0]) : null;
        if (!id || id === net.me) continue;
        net.cards.set(id, readCard(w[1]));
        const row = readPose(w[2]);
        if (row) rows.push([id, row]);
      }
      roster(); // somebody held over a reconnect is taken back by their card, where they stood
      for (const [id, row] of rows) crowd.place(id, row);
    } else if (msg.t === '+') {
      const id = idOf(msg.id);
      if (!id || id === net.me || (!net.cards.has(id) && net.cards.size >= MAX_CROWD)) return;
      net.cards.set(id, readCard(msg.card));
      roster();
    } else if (msg.t === '-') {
      // gone from the room: drawn where they stood for graceMs (a dropped phone is back within it, taken back by its card), then gone
      const id = idOf(msg.id);
      if (!id || !net.cards.delete(id)) return;
      if (crowd.holdOne(id, io.now() + ROOM_CLIENT.graceMs)) io.after(ROOM_CLIENT.graceMs + 50, () => crowd.expire(io.now()) && publish());
      roster();
    } else if (msg.t === 's') {
      for (const list of [msg.s, msg.f])
        if (Array.isArray(list))
          for (const r of list.slice(0, MAX_CROWD + 1)) {
            const id = Array.isArray(r) ? idOf(r[0]) : null;
            const row = id && id !== net.me ? readPose(r.slice(1)) : null;
            if (id && row) crowd.place(id, row);
          }
    } else if (msg.t === 'duel') {
      const p = crowd.people.get(idOf(msg.from) ?? '');
      const d = readDuel(msg.d);
      if (p && d) events.dueled(p, d);
    } else if (msg.t === 'wave') {
      const p = crowd.wave(idOf(msg.id) ?? '');
      if (p && msg.you === true) events.wavedAt(p);
    } else if (msg.t === 'act') {
      const act = readAct(msg.act);
      const p = act === null ? null : crowd.act(idOf(msg.id) ?? '', act);
      if (p && msg.you === true) events.acted(p, p.said);
    } else if (msg.t === 'note') {
      const p = crowd.people.get(idOf(msg.from) ?? '');
      if (p && isNoteId(msg.id)) events.noted(p, msg.id);
    } else if (msg.t === 'chit') {
      const chit = readChit(msg.chit);
      if (chit) io.tree.set(chit);
    }
    publish();
  }

  /** Where this player stands, sent when it changed (4 a second at most); standing, a ping now and then */
  function tick(): void {
    if (!net.ws || !net.opened) return;
    const now = io.now();
    const bits = net.pose ? net.pose[4] | (net.away ? AWAY : 0) | (net.busy ? IN_MATCH : 0) : 0;
    const pose: PoseRow | null = net.pose ? [net.pose[0], net.pose[1], net.pose[2], net.pose[3], bits] : null;
    const key = JSON.stringify(pose);
    if (pose && key !== net.sent) {
      say({ t: 'p', p: pose });
      net.sent = key;
      net.lastSend = now;
    }
    if (net.pingAt && now - net.pingAt > ROOM_CLIENT.measureMs) net.pingAt = 0; // that pong is not coming
    if (now - net.lastSend >= ROOM_CLIENT.keepaliveMs || (io.measure && !net.pingAt && now - net.pingedAt >= ROOM_CLIENT.measureMs)) {
      raw('ping');
      net.pingAt = net.pingedAt = net.lastSend = now;
    }
  }

  function stopAll(): void {
    io.stop(net.loop);
    io.stop(net.connectTimer);
    io.stop(net.retry);
    net.loop = net.connectTimer = net.retry = 0;
  }
  /** Close the socket on purpose (its callbacks are ignored from here on) */
  function hangUp(): void {
    net.run++;
    const ws = net.ws;
    net.ws = null;
    net.opened = false;
    try {
      ws?.close(1000, 'bye');
    } catch {
      /* already closed */
    }
  }
  /** For this page, the room is over: the PeerJS channels take over, everyone still drawn where they stood (the switch holds them) */
  function quit(why: GiveUp): void {
    if (net.given) return;
    net.given = true;
    stopAll();
    hangUp();
    publish();
    info.onGiveUp(why);
  }

  function connect(): void {
    if (net.given || !net.wanted || net.ws) return;
    const run = ++net.run;
    const ws = io.open();
    net.ws = ws;
    net.opened = false;
    io.stop(net.connectTimer);
    net.connectTimer = io.after(ROOM_CLIENT.connectMs, () => {
      if (run === net.run && !net.opened) quit('timeout');
    });
    ws.onopen = () => {
      if (run !== net.run) return;
      io.stop(net.connectTimer);
      net.opened = true;
      net.linkedAt = net.lastSend = io.now();
      net.sent = '';
      say({ t: 'hi', card: net.card });
      tick();
      publish();
    };
    ws.onmessage = (e) => {
      if (run === net.run) take(e.data);
    };
    ws.onerror = () => {}; // the close that follows says what happened; nothing for the console
    ws.onclose = (e) => {
      if (run !== net.run) return;
      const opened = net.opened;
      net.ws = null;
      net.opened = false;
      const code = Number(e?.code) || 0;
      if (code === 4029) return quit('budget');
      if (code === 4030) return quit('full');
      if (!opened) return quit('refused'); // a 503 (no room here), or no way through
      // a drop: hold everyone where they stood and try again; a second drop gives the campus back to PeerJS
      if (io.now() - net.linkedAt > ROOM_CLIENT.steadyMs) net.drops = 0;
      if (++net.drops >= ROOM_CLIENT.drops) return quit('drops');
      if (crowd.hold(io.now() + ROOM_CLIENT.graceMs)) io.after(ROOM_CLIENT.graceMs + 50, () => crowd.expire(io.now()) && publish());
      publish();
      net.retry = io.after(ROOM_CLIENT.retryMs[0] + Math.random() * (ROOM_CLIENT.retryMs[1] - ROOM_CLIENT.retryMs[0]), connect);
    };
  }
  function start(): void {
    if (!net.loop) net.loop = io.every(ROOM_CLIENT.sendMs, tick);
    if (net.probed) return connect();
    net.probed = true;
    io.probe().then(
      (ok) => (ok ? connect() : quit('unbound')),
      () => quit('unbound'),
    );
  }

  return {
    info,
    /** the room gave up for this page */
    given: () => net.given,
    join(card: LiveCard): void {
      net.card = readCard(card);
      if (net.wanted) {
        say({ t: 'hi', card: net.card });
        return;
      }
      net.wanted = true;
      start();
    },
    leave(): void {
      net.wanted = false;
      stopAll();
      hangUp();
      crowd.clear();
      net.cards.clear();
      publish();
    },
    /** A hidden tab or a page going away: off the room (not a drop) */
    sleep(): void {
      stopAll();
      hangUp();
      crowd.clear();
      net.cards.clear();
      publish();
    },
    wake(): void {
      if (net.wanted && !net.given && !net.ws) start();
    },
    where: () => ({ channel: 0, hub: false }),
    /** the room relays duels while the link is open */
    hubDuels: (): boolean => net.opened,
    pose(row: PoseRow): void {
      net.pose = row;
    },
    away(on: boolean): void {
      net.away = on;
    },
    busy(on: boolean): void {
      net.busy = on;
    },
    duel(to: string, d: DuelWire): void {
      if (to && readDuel(d)) say({ t: 'duel', to, d });
    },
    /** votes meet through the vote server (voteSync.ts), not the room */
    vote(book: HypeBook): void {
      void book;
    },
    wave(to: string): void {
      say({ t: 'wave', to });
    },
    act(to: string, act: number): void {
      if (readAct(act) !== null) say({ t: 'act', to, act });
    },
    note(to: string, id: string): void {
      if (to && isNoteId(id)) say({ t: 'note', to, id });
    },
    pin(rawChit: Chit): void {
      const chit = readChit(rawChit);
      if (!chit) return;
      io.tree.set(chit);
      say({ t: 'chit', chit });
    },
  };
}
export type RoomCampus = ReturnType<typeof createRoomCampus>;

/** What the switch needs of the PeerJS campus (presence/campusNet.ts `createCampus`) */
export interface PeerCampus {
  join(card: LiveCard): void;
  leave(): void;
  sleep(): void;
  wake(): void;
  where(): { channel: number; hub: boolean };
  hubDuels(): boolean;
  pose(row: PoseRow): void;
  away(on: boolean): void;
  busy(on: boolean): void;
  duel(to: string, d: DuelWire): void;
  vote(book: HypeBook): void;
  wave(to: string): void;
  act(to: string, act: number): void;
  note(to: string, id: string): void;
  pin(chit: Chit): void;
}
export interface NetVia {
  via: 'room' | 'peer';
  /** the room's last ping, ms (null: not measured) */
  ms: number | null;
  /** why the room gave up ('' while it runs, or it was never asked for) */
  why: '' | GiveUp;
}

/**
 * The campus this page plays on: the room while it lasts (`room`, only with `?net=do`), else the PeerJS channels. Every call goes to the
 * one that runs; where this player stands goes to both, so the PeerJS campus starts from the right place when it takes over. On the room
 * giving up, everyone stays drawn (the PeerJS campus holds them over its first connection, and takes each back by their card)
 */
export function createNetSwitch(peer: PeerCampus, room: RoomCampus | null, crowd: LiveCrowd, via: Store<NetVia>) {
  let mode: 'room' | 'peer' = room ? 'room' : 'peer';
  let card: LiveCard | null = null;
  let wanted = false;
  if (room) crowd.cap = MAX_CROWD;
  via.set({ via: mode, ms: null, why: '' });
  if (room) {
    room.info.onInfo = () => via.set({ ...via.get(), ms: room.info.ms });
    room.info.onGiveUp = (why) => {
      if (mode !== 'room') return;
      mode = 'peer';
      via.set({ via: 'peer', ms: null, why });
      if (wanted && card) peer.join(card);
    };
  }
  const on = (): PeerCampus => (mode === 'room' && room ? room : peer);
  return {
    mode: () => mode,
    join(c: LiveCard): void {
      card = c;
      wanted = true;
      on().join(c);
    },
    leave(): void {
      wanted = false;
      on().leave();
    },
    sleep: (): void => on().sleep(),
    wake: (): void => on().wake(),
    where: () => on().where(),
    hubDuels: (): boolean => on().hubDuels(),
    pose(row: PoseRow): void {
      peer.pose(row);
      room?.pose(row);
    },
    away(v: boolean): void {
      peer.away(v);
      room?.away(v);
    },
    busy(v: boolean): void {
      peer.busy(v);
      room?.busy(v);
    },
    duel: (to: string, d: DuelWire): void => on().duel(to, d),
    vote: (book: HypeBook): void => on().vote(book),
    wave: (to: string): void => on().wave(to),
    act: (to: string, act: number): void => on().act(to, act),
    note: (to: string, id: string): void => on().note(to, id),
    pin: (chit: Chit): void => on().pin(chit),
  };
}
