import { createStore } from '../activities/store';
import { hype, hypeChunks, hypeLink, learnHype, type HypeBook } from '../data/hype';
import { loadPeer } from '../league/squad';
import { readChit, treeChit, type Chit } from './chit';
import { LiveCrowd, MAX_LIVE, readAct, readCard, readPose, type LiveCard, type LivePerson, type PoseRow } from './crowd';

/**
 * The shared campus channel: students on campus at the same time see each other walk. Browser to browser like the Ground League rooms
 * (league/squad.ts): the first one in holds the channel's well-known peer id and passes everyone's position on (the hub); the others connect
 * to it. When the hub leaves, whoever is quickest takes the id over. A full channel sends the next visitor to the next one. Without a network,
 * or with the broker away, nothing shows and the campus is simply yours; it tries again now and then.
 *
 * Only the name, department, shirt colour, avatar style, position and votes are sent, and the numbers of ready-made lines (quick chat,
 * Christmas chits). Nothing can be typed to anyone.
 */
const HUB = 'mvit-campus-v1-';
const CHANNELS = 4;
const SEND_MS = 110;
/** A position goes out at least this often, so both ends know the other is there */
const ALIVE_MS = 2000;
const SILENT_MS = 12000;
const HIDDEN_MS = 25000;
const OFFLINE_RETRY_MS = 60000;

type PeerCtor = typeof import('peerjs').Peer;
type Peer = import('peerjs').Peer;
type Conn = import('peerjs').DataConnection;
type Who = Array<{ id: string; card: LiveCard }>;
type Msg =
  | { t: 'hi'; card: LiveCard }
  | { t: 'p'; p: PoseRow }
  | { t: 'who'; who: Who }
  | { t: 's'; s: Array<[string, PoseRow]> }
  /** guest to hub: `id` is who it is for. hub to guest: `id` is who waved, `you` whether it was at them */
  | { t: 'wave'; id: string; you?: boolean }
  /** a quick-chat line or a fist bump (crowd.ts `readAct`), addressed like a wave */
  | { t: 'act'; id: string; act: number; you?: boolean }
  /** the latest fortune pulled at the Christmas tree */
  | { t: 'chit'; chit: Chit }
  | { t: 'hype'; book: HypeBook }
  | { t: 'full' };

interface Guest {
  conn: Conn;
  card: LiveCard | null;
  row: PoseRow | null;
  fresh: boolean;
  heard: number;
  waved: number;
  acted: number;
  pulled: number;
}

export const crowd = new LiveCrowd();
/** Whether this device is on a channel, and how many others are */
export const campusNet = createStore<{ on: boolean; others: number }>({ on: false, others: 0 });
/** App listens: someone waved at this player, or said a quick line to them */
export const campusEvents: { wavedAt: (p: LivePerson) => void; acted: (p: LivePerson, act: number) => void } = { wavedAt: () => {}, acted: () => {} };

const SELF_HUB = 'hub';
const net = {
  wanted: false,
  /** changes with every attempt: callbacks of an older one do nothing */
  run: 0,
  channel: 0,
  misses: 0,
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
  hiddenTimer: 0,
};

const publish = () => {
  const s = { on: net.hub || net.host?.open === true, others: crowd.people.size };
  const old = campusNet.get();
  if (s.on !== old.on || s.others !== old.others) campusNet.set(s);
};
const post = (c: Conn | null | undefined, msg: Msg) => {
  if (c?.open) c.send(msg);
};
const toGuests = (msg: Msg, except?: string) => {
  for (const [id, g] of net.guests) if (id !== except) post(g.conn, msg);
};

function drop(): void {
  net.run++;
  window.clearTimeout(net.retry);
  window.clearInterval(net.timer);
  const { peer } = net;
  net.peer = net.host = null;
  net.hub = false;
  net.guests.clear();
  net.sent = '';
  net.sentAt = 0;
  crowd.clear();
  publish();
  try {
    peer?.destroy(); // closes its connections too
  } catch {
    /* already gone */
  }
}
function again(ms: number, channel = net.channel): void {
  drop();
  net.channel = channel % CHANNELS;
  if (net.wanted) net.retry = window.setTimeout(() => void claim(), ms);
}
/** The hub cannot be reached although its id is taken: it may have just left. Twice in a row, and the next channel is tried */
function missed(): void {
  const move = ++net.misses >= 2;
  if (move) net.misses = 0;
  again(1200 + Math.random() * 2500, net.channel + (move ? 1 : 0));
}

/** Everyone on the hub's channel but `forId` */
const roster = (forId: string): Who => [
  { id: SELF_HUB, card: net.card },
  ...[...net.guests].filter(([id, g]) => g.card && id !== forId).map(([id, g]) => ({ id, card: g.card! })),
];
function tellRoster(): void {
  crowd.roster(roster('').slice(1));
  for (const [id, g] of net.guests) {
    post(g.conn, { t: 'who', who: roster(id) });
    g.fresh = true; // a newcomer needs everyone's place, also of those who stand still
  }
  net.sent = '';
  publish();
}
function takeHype(raw: unknown, from?: string): void {
  const added = learnHype(raw);
  if (added && net.hub) for (const book of hypeChunks(added)) toGuests({ t: 'hype', book }, from);
}

function accept(conn: Conn, run: number): void {
  const gone = () => {
    if (run === net.run && net.guests.get(conn.peer)?.conn === conn) {
      net.guests.delete(conn.peer);
      tellRoster();
    }
  };
  conn.on('open', () => {
    if (run !== net.run) return;
    if (net.guests.size >= MAX_LIVE && !net.guests.has(conn.peer)) {
      post(conn, { t: 'full' });
      window.setTimeout(() => conn.close(), 400);
      return;
    }
    net.guests.set(conn.peer, { conn, card: null, row: null, fresh: false, heard: Date.now(), waved: 0, acted: 0, pulled: 0 });
    for (const book of hypeChunks(hype.get().book)) post(conn, { t: 'hype', book });
  });
  conn.on('data', (raw: unknown) => {
    const g = net.guests.get(conn.peer);
    const msg = raw as Msg | null;
    if (run !== net.run || !g || !msg || typeof msg !== 'object') return;
    g.heard = Date.now();
    if (msg.t === 'hi') {
      const newcomer = !g.card;
      g.card = readCard(msg.card);
      tellRoster();
      const pinned = treeChit.get();
      if (newcomer && pinned) post(g.conn, { t: 'chit', chit: pinned });
    } else if (msg.t === 'p') {
      const row = readPose(msg.p);
      if (!row || !g.card) return;
      g.row = row;
      g.fresh = true;
      crowd.place(conn.peer, row);
    } else if (msg.t === 'wave') {
      if (!g.card || g.heard - g.waved < 1000) return;
      g.waved = g.heard;
      const p = crowd.wave(conn.peer);
      for (const [id, other] of net.guests) if (id !== conn.peer) post(other.conn, { t: 'wave', id: conn.peer, you: id === msg.id });
      if (p && msg.id === SELF_HUB) campusEvents.wavedAt(p);
    } else if (msg.t === 'act') {
      const act = readAct(msg.act);
      if (act === null || !g.card || g.heard - g.acted < 900) return;
      g.acted = g.heard;
      const p = crowd.act(conn.peer, act);
      for (const [id, other] of net.guests) if (id !== conn.peer) post(other.conn, { t: 'act', id: conn.peer, act, you: id === msg.id });
      if (p && msg.id === SELF_HUB) campusEvents.acted(p, act);
    } else if (msg.t === 'chit') {
      const chit = readChit(msg.chit);
      if (!chit || !g.card || g.heard - g.pulled < 700) return;
      g.pulled = g.heard;
      const signed = { ...chit, name: g.card.name, dept: g.card.dept }; // nobody pulls one in somebody else's name
      treeChit.set(signed);
      toGuests({ t: 'chit', chit: signed }, conn.peer);
    } else if (msg.t === 'hype') takeHype(msg.book, conn.peer);
  });
  conn.on('close', gone);
  conn.on('error', gone);
}

/** Try to be the hub of the channel; if someone is already, visit them */
async function claim(): Promise<void> {
  const run = ++net.run;
  let Ctor: PeerCtor;
  try {
    Ctor = (await loadPeer()).Peer;
  } catch {
    if (run === net.run) again(OFFLINE_RETRY_MS);
    return;
  }
  if (run !== net.run || !net.wanted) return;
  const peer = new Ctor(HUB + net.channel, { debug: 0 });
  net.peer = peer;
  let taken = false;
  peer.on('open', () => {
    if (run !== net.run || net.hub) return;
    net.hub = true;
    net.misses = 0;
    startTicking();
    publish();
  });
  peer.on('connection', (conn: Conn) => accept(conn, run));
  peer.on('error', (err: { type?: string }) => {
    if (run !== net.run || net.hub || taken) return; // a hub that lost the broker keeps the friends it has
    if (err.type === 'unavailable-id') {
      taken = true;
      peer.destroy();
      visit(Ctor, run);
    } else again(OFFLINE_RETRY_MS);
  });
  peer.on('disconnected', () => {
    if (run !== net.run || !net.hub) return;
    window.setTimeout(() => {
      if (run === net.run && !peer.destroyed && peer.disconnected) peer.reconnect();
    }, 8000);
  });
}

function visit(Ctor: PeerCtor, run: number): void {
  const peer = new Ctor({ debug: 0 });
  net.peer = peer;
  const live = () => run === net.run;
  peer.on('error', (err: { type?: string }) => {
    if (!live() || net.host?.open) return;
    if (err.type === 'peer-unavailable') missed();
    else again(OFFLINE_RETRY_MS);
  });
  peer.on('open', () => {
    if (!live() || net.host) return;
    const conn = peer.connect(HUB + net.channel, { serialization: 'json', reliable: true });
    net.host = conn;
    window.setTimeout(() => {
      if (live() && !conn.open) missed();
    }, 10000);
    conn.on('open', () => {
      if (!live()) return;
      net.misses = 0;
      net.hostHeard = Date.now();
      post(conn, { t: 'hi', card: net.card });
      for (const book of hypeChunks(hype.get().book)) post(conn, { t: 'hype', book });
      startTicking();
      publish();
    });
    conn.on('data', (raw: unknown) => {
      const msg = raw as Msg | null;
      if (!live() || !msg || typeof msg !== 'object') return;
      net.hostHeard = Date.now();
      if (msg.t === 'who' && Array.isArray(msg.who)) {
        crowd.roster(msg.who.slice(0, MAX_LIVE).flatMap((w) => (typeof w?.id === 'string' ? [{ id: w.id.slice(0, 64), card: readCard(w.card) }] : [])));
        net.sent = ''; // somebody new: say again where we are
        publish();
      } else if (msg.t === 's' && Array.isArray(msg.s)) {
        for (const e of msg.s.slice(0, MAX_LIVE + 1)) {
          const row = Array.isArray(e) ? readPose(e[1]) : null;
          if (row) crowd.place(e[0], row);
        }
      } else if (msg.t === 'wave') {
        const p = crowd.wave(msg.id);
        if (p && msg.you) campusEvents.wavedAt(p);
      } else if (msg.t === 'act') {
        const act = readAct(msg.act);
        const p = act === null ? null : crowd.act(msg.id, act);
        if (p && msg.you) campusEvents.acted(p, p.said);
      } else if (msg.t === 'chit') {
        const chit = readChit(msg.chit);
        if (chit) treeChit.set(chit);
      } else if (msg.t === 'hype') takeHype(msg.book);
      else if (msg.t === 'full') again(400, net.channel + 1);
    });
    const gone = () => {
      if (live()) again(300 + Math.random() * 2200);
    };
    conn.on('close', gone);
    conn.on('error', gone);
  });
}

function startTicking(): void {
  window.clearInterval(net.timer);
  net.timer = window.setInterval(() => {
    const now = Date.now();
    const mine = JSON.stringify(net.pose);
    const due = net.pose !== null && (mine !== net.sent || now - net.sentAt > ALIVE_MS);
    if (!net.hub) {
      if (now - net.hostHeard > SILENT_MS) return again(300 + Math.random() * 2200);
      if (due) post(net.host, { t: 'p', p: net.pose! });
    } else {
      for (const [id, g] of [...net.guests])
        if (now - g.heard > SILENT_MS) {
          net.guests.delete(id);
          g.conn.close();
          tellRoster();
        }
      const rows: Array<[string, PoseRow]> = due ? [[SELF_HUB, net.pose!]] : [];
      for (const [id, g] of net.guests)
        if (g.fresh && g.row) {
          rows.push([id, g.row]);
          g.fresh = false;
        }
      if (rows.length) for (const [id, g] of net.guests) post(g.conn, { t: 's', s: rows.filter((r) => r[0] !== id) });
    }
    if (due) {
      net.sent = mine;
      net.sentAt = now;
    }
  }, SEND_MS);
}

/** A hidden tab falls asleep: it gives its place up, and comes back when it is looked at */
function onVisibility(): void {
  window.clearTimeout(net.hiddenTimer);
  if (!net.wanted) return;
  if (document.visibilityState === 'hidden') net.hiddenTimer = window.setTimeout(drop, HIDDEN_MS);
  else if (!net.peer) again(200);
}

/** On campus: join the channel, or change the card shown on it */
export function joinCampus(card: LiveCard): void {
  net.card = readCard(card);
  if (net.wanted) {
    if (net.hub) tellRoster();
    else post(net.host, { t: 'hi', card: net.card });
    return;
  }
  net.wanted = true;
  hypeLink.send = (book) => (net.hub ? toGuests({ t: 'hype', book }) : post(net.host, { t: 'hype', book }));
  document.addEventListener('visibilitychange', onVisibility);
  again(600);
}
export function leaveCampus(): void {
  net.wanted = false;
  hypeLink.send = () => {};
  window.clearTimeout(net.hiddenTimer);
  document.removeEventListener('visibilitychange', onVisibility);
  drop();
}
/** Where this player stands now; sent about nine times a second, only when it changed */
export function setMyPose(row: PoseRow): void {
  net.pose = row;
}
/** Everyone nearby sees the hand go up; `to` is told it was for them ('' for nobody in particular) */
export function sendWave(to = ''): void {
  if (net.hub) for (const [id, g] of net.guests) post(g.conn, { t: 'wave', id: SELF_HUB, you: id === to });
  else post(net.host, { t: 'wave', id: to });
}
/** A quick-chat line or a fist bump for `to`; everyone nearby sees the bubble */
export function sendAct(to: string, act: number): void {
  if (net.hub) for (const [id, g] of net.guests) post(g.conn, { t: 'act', id: SELF_HUB, act, you: id === to });
  else post(net.host, { t: 'act', id: to, act });
}
/** The fortune just pulled hangs on the tree, here and on every screen of the channel */
export function pinChit(raw: Chit): void {
  const chit = readChit(raw);
  if (!chit) return;
  treeChit.set(chit);
  if (net.hub) toGuests({ t: 'chit', chit });
  else post(net.host, { t: 'chit', chit });
}
