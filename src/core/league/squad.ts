import { createStore } from '../activities/store';
import { peerOptions } from '../net/iceServers';
import type { Team } from './arenaLayout';
import type { PlayerInput } from './leagueMatch';
import type { MatchSnapshot } from './matchNet';
import { BENCH, athleteAt, reseat, sameSeat, takeSeat, validSeat, type Seat } from './seats';
import { shareBase } from '../siteUrl';

/**
 * The Ground League Squad Lobby: the mode, who is in the room, and the room itself. A room is browser to browser (PeerJS over WebRTC data
 * channels, the free PeerJS broker only introduces the two ends): the host's 4-digit code is its peer id, guests connect to it. The host
 * runs the match (`stepMatch` with every guest's input) and sends snapshots; guests send their input and draw what comes back. Anybody takes
 * any open seat of either team; empty seats are bots unless the host turns them off. Without a network, or alone, everything stays on this device. PeerJS is its own lazy chunk: nobody who plays solo downloads it.
 */
export type SquadMode = 'clash' | 'duo' | 'showdown' | 'practice';
export const SQUAD_MODE_ORDER: readonly SquadMode[] = ['clash', 'duo', 'showdown', 'practice'];
export const SQUAD_MODES: Record<SquadMode, { teamSize: number; target: number; online: boolean }> = {
  clash: { teamSize: 4, target: 15, online: true },
  duo: { teamSize: 2, target: 10, online: true },
  showdown: { teamSize: 1, target: 7, online: true },
  practice: { teamSize: 4, target: 15, online: false },
};

export interface SquadMember extends Seat {
  /** peer id, or 'local' on this device */
  id: string;
  name: string;
  colour: string;
  host: boolean;
}

/** What a match is started with: the same on every screen of the room */
export interface LeagueSetup {
  seed: number;
  teamSize: number;
  target: number;
  humans: Array<Seat & { name: string; peer: string }>;
  /** false: only the real players take the pitch */
  bots: boolean;
  nonce: number;
}

export type SquadError = 'offline' | 'notFound' | 'full' | 'hostLeft' | 'started';

export interface SquadState {
  /** the lobby over the pitch, or a match running */
  phase: 'lobby' | 'match';
  mode: SquadMode;
  role: 'solo' | 'host' | 'guest';
  code: string | null;
  net: 'off' | 'connecting' | 'open';
  error: SquadError | null;
  /** the host first, then guests as they joined; each with the seat they took */
  members: SquadMember[];
  /** Fill Empty Slots with Bots, the host's switch (practice always has them) */
  bots: boolean;
  /** this screen's member id */
  self: string;
  setup: LeagueSetup | null;
  /** a 1v1 duel from the campus (core/duel): a private showdown room on the duel's code, no lobby, one match, then back to campus */
  duel: boolean;
  /** a duel's other player left (`afterLeave`): who, and when. The match stops; back to campus DUEL_LEFT_MS later */
  left: { name: string; at: number } | null;
}

const PREFIX = 'mvit-ground-league-';
const MAX_MEMBERS = 8;

export const squad = createStore<SquadState>({ phase: 'lobby', mode: 'clash', role: 'solo', code: null, net: 'off', error: null, members: [], bots: true, self: 'local', setup: null, duel: false, left: null });
const patch = (p: Partial<SquadState>) => squad.set({ ...squad.get(), ...p });

/** Guest inputs on the host, by athlete id (MatchScene reads them every frame); one-shots are cleared once used */
export const remoteInputs: Record<number, PlayerInput> = {};
/** Snapshots on a guest, oldest first (MatchScene empties it) */
export const snapInbox: MatchSnapshot[] = [];
/** A guest left mid-match (host): their athlete becomes a bot. The host left (guest): everyone else does */
export const netDrops: Array<{ peer: string }> = [];

/** Who plays the next match: everyone in the room, or you alone (no room, or a practice) */
const playing = (s: Pick<SquadState, 'mode' | 'role' | 'members'>): SquadMember[] =>
  SQUAD_MODES[s.mode].online && s.role !== 'solo' ? s.members : s.members.slice(0, 1);

/** Who the lobby shows where: one entry per seat of the mode (4, 2 or 1 a side), null for an open one */
export function rosterOf(s: Pick<SquadState, 'mode' | 'role' | 'members'>): Record<Team, Array<SquadMember | null>> {
  const here = playing(s);
  const side = (team: Team) => Array.from({ length: SQUAD_MODES[s.mode].teamSize }, (_, slot) => here.find((m) => sameSeat(m, { team, slot })) ?? null);
  return { blue: side('blue'), orange: side('orange') };
}

/** Whether empty seats become bots in the next match */
export const botsFill = (s: Pick<SquadState, 'mode' | 'bots'>): boolean => s.bots || !SQUAD_MODES[s.mode].online;

/** A match needs somebody on each side: bots see to it, or two or more players who sit apart */
export function canStart(s: Pick<SquadState, 'mode' | 'role' | 'members' | 'bots'>): boolean {
  const r = rosterOf(s);
  return botsFill(s) || (r.blue.some(Boolean) && r.orange.some(Boolean));
}

export const roomCapacity = (mode: SquadMode): number => SQUAD_MODES[mode].teamSize * 2;

/** A direct link that opens the lobby and joins the room (for WhatsApp): on the main site, so the chat shows its preview picture */
export function inviteLink(code: string): string {
  return `${shareBase()}/?arena=1&room=${code}`;
}

export function validCode(code: string): boolean {
  return /^\d{4}$/.test(code.trim());
}

/** A duel's room code (core/duel/wire.ts DUEL_TOKEN): ten letters and digits, never typed, so never a 4-digit room's */
export const validDuelCode = (code: string): boolean => /^[a-z0-9]{10}$/.test(code);
/** A duel's guest keeps knocking this long while the host's room opens (both start the same moment) */
export const DUEL_JOIN_MS = 20000;
const DUEL_RETRY_MS = 1500;

/** The one who invited: host the duel's room, a showdown with bots off; the match starts once the other player is in */
export async function hostDuel(code: string): Promise<void> {
  if (!validDuelCode(code)) return;
  patch({ mode: 'showdown', bots: false, duel: true, left: null });
  await createRoom(0, code);
}

/** The one who accepted: join the duel's room, knocking again until the host's is open */
export async function joinDuel(code: string): Promise<void> {
  if (!validDuelCode(code)) return;
  patch({ mode: 'showdown', bots: false, duel: true, left: null });
  await joinRoom(code, Date.now() + DUEL_JOIN_MS);
}

// ---------------------------------------------------------------- the network (PeerJS, loaded on first use)
type PeerLib = typeof import('peerjs');
type Peer = import('peerjs').Peer;
type Conn = import('peerjs').DataConnection;

type Msg =
  | { t: 'hello'; name: string; colour: string }
  | { t: 'roster'; members: SquadMember[]; mode: SquadMode; bots: boolean }
  | { t: 'seat'; team: Team; slot: number }
  | { t: 'start'; setup: LeagueSetup }
  | { t: 'lobby' }
  | { t: 'in'; input: PlayerInput }
  | { t: 'snap'; snap: MatchSnapshot }
  | { t: 'full' }
  /** DUEL_LEAVE: leaving on purpose (sayBye), so the other end need not wait for the link to time out */
  | { t: 'bye' };

const net: { peer: Peer | null; conns: Map<string, Conn>; host: Conn | null; me: { name: string; colour: string }; nonce: number } = {
  peer: null,
  conns: new Map(),
  host: null,
  me: { name: 'Player', colour: '#2f6fd0' },
  nonce: 0,
};


let lib: Promise<PeerLib> | null = null;
/** PeerJS, downloaded on first use; the campus channel (presence/campusNet.ts) shares it */
export const loadPeer = () =>
  (lib ??= import('peerjs').catch((e: unknown) => {
    lib = null; // a failed download must not stay failed: the next try downloads again
    throw e;
  }));

/** Everything closed and forgotten. `linger`: a bye just went out, so the links themselves close a moment later, once it is through */
function teardown(linger = false): void {
  const conns = [...net.conns.values()];
  const host = net.host;
  const peer = net.peer;
  net.conns.clear();
  net.host = null;
  net.peer = null;
  const close = () => {
    for (const c of [...conns, ...(host ? [host] : [])]) {
      try {
        c.close();
      } catch {
        /* already gone */
      }
    }
    try {
      peer?.destroy();
    } catch {
      /* already gone */
    }
  };
  if (linger) window.setTimeout(close, 250);
  else close();
  for (const k of Object.keys(remoteInputs)) delete remoteInputs[Number(k)];
  snapInbox.length = 0;
}

const selfMember = (host: boolean, id = 'local'): SquadMember => ({ id, name: net.me.name, colour: net.me.colour, host, team: 'blue', slot: 0 });

/** Into the lobby, alone, on entering Ground League */
export function squadReset(me: { name: string; colour: string }): void {
  teardown();
  net.me = { name: (me.name || 'Player').slice(0, 16), colour: me.colour };
  squad.set({ phase: 'lobby', mode: 'clash', role: 'solo', code: null, net: 'off', error: null, members: [selfMember(true)], bots: true, self: 'local', setup: null, duel: false, left: null });
}

/** Out of Ground League: the room closes (the others are told first, `sayBye`) */
export function squadClose(): void {
  teardown(sayBye());
  patch({ role: 'solo', code: null, net: 'off', members: [selfMember(true)], self: 'local', phase: 'lobby', setup: null, duel: false, left: null });
}

/**
 * DUEL_LEAVE: `{ t: 'bye' }` to everyone this screen is linked to, before the link goes, so the other end stops at once instead of when
 * WebRTC notices (seconds; half a minute for a phone whose tab closed). True when one went out: the links then stay up a moment longer
 * (`teardown(true)`) so it gets through. Also on `pagehide`
 */
function sayBye(): boolean {
  let said = false;
  for (const c of [...net.conns.values(), ...(net.host ? [net.host] : [])]) {
    try {
      if (c.open) {
        c.send({ t: 'bye' } satisfies Msg);
        said = true;
      }
    } catch {
      /* already gone */
    }
  }
  return said;
}
if (typeof window !== 'undefined') window.addEventListener?.('pagehide', () => void sayBye());

/** How long after the other player left a duel this screen goes back to campus */
export const DUEL_LEFT_MS = 6000;
/** The seconds left on "Back to campus (n)" once the other player left a duel */
export const duelLeftIn = (left: { at: number } | null, now: number): number => (left ? Math.max(0, Math.ceil((left.at + DUEL_LEFT_MS - now) / 1000)) : 0);

/**
 * Somebody left the room: `who` a guest's member id (on the host) or 'host' (on a guest). Pure, verify plays both ends. In a duel nobody
 * takes the seat over (no bot, no match run on alone): `left` says who, the match stops (MatchScene) and both go back to campus. In any
 * other room a guest's athlete goes to a bot (`bot`: push a drop), and a guest whose host left plays on against bots
 */
export function afterLeave(s: SquadState, who: string, now: number): { next: SquadState; bot: boolean } {
  if (who === 'host') {
    if (s.duel) return { next: { ...s, net: 'off', left: s.left ?? { name: s.members.find((m) => m.host)?.name ?? '', at: now } }, bot: false };
    const wasMatch = s.phase === 'match';
    return {
      next: { ...s, role: 'solo', code: null, net: 'off', error: 'hostLeft', members: [selfMember(true)], self: 'local', bots: true, setup: wasMatch && s.setup ? ownSetup(s.setup, s.self) : null },
      bot: wasMatch,
    };
  }
  const was = s.members.find((m) => m.id === who);
  if (!was) return { next: s, bot: false };
  const members = reseat(s.members.filter((m) => m.id !== who), SQUAD_MODES[s.mode].teamSize);
  if (s.duel) return { next: { ...s, members, left: s.left ?? { name: was.name, at: now } }, bot: false };
  return { next: { ...s, members }, bot: true };
}

function broadcast(msg: Msg): void {
  for (const c of net.conns.values()) if (c.open) c.send(msg);
}

function sendRoster(): void {
  const s = squad.get();
  broadcast({ t: 'roster', members: s.members, mode: s.mode, bots: s.bots });
}

/** Take an open seat on either team, at once on this screen; a guest's goes to the host, whose roster has the last word */
export function pickSeat(team: Team, slot: number): void {
  const s = squad.get();
  const { online, teamSize } = SQUAD_MODES[s.mode];
  if (s.role === 'guest') {
    if (!online) return;
    if (net.host?.open) net.host.send({ t: 'seat', team, slot } satisfies Msg);
  }
  let members = s.members;
  // a practice shows you alone: a friend's seat looks open there, so the two trade places
  if (!online) members = members.map((m) => (m.id !== s.self && sameSeat(m, { team, slot }) ? { ...m, ...BENCH } : m));
  const moved = takeSeat(members, s.self, { team, slot }, teamSize);
  if (moved === members) return;
  patch({ members: reseat(moved, teamSize) });
  if (s.role === 'host') sendRoster();
}

/** Fill Empty Slots with Bots, on or off: the host's (or a solo player's) to say */
export function setSquadBots(bots: boolean): void {
  if (squad.get().role === 'guest') return;
  patch({ bots });
  sendRoster();
}

export function setSquadMode(mode: SquadMode): void {
  const s = squad.get();
  if (s.role === 'guest') return;
  // a smaller mode than the room holds keeps everyone in the lobby: whoever has no seat left waits on the bench
  patch({ mode, members: reseat(s.members, SQUAD_MODES[mode].teamSize) });
  sendRoster();
}

/** Host a room: a 4-digit code that friends type in or open as a link (`fixed`: a duel's code, hostDuel) */
export async function createRoom(attempt = 0, fixed?: string): Promise<void> {
  teardown();
  const code = fixed ?? String(1000 + Math.floor(Math.random() * 9000));
  // the seat picked before the room opened stays yours
  const mine = squad.get().role === 'guest' ? undefined : squad.get().members[0];
  patch({ role: 'host', code, net: 'connecting', error: null, members: [{ ...selfMember(true), ...(mine && { team: mine.team, slot: mine.slot }) }], self: 'local' });
  let Peer: PeerLib['Peer'];
  try {
    Peer = (await loadPeer()).Peer;
  } catch {
    patch({ role: 'solo', code: null, net: 'off', error: 'offline' });
    return;
  }
  // STUN and our TURN relay (net/iceServers.ts): friends on mobile data meet through it
  const options = await peerOptions();
  if (squad.get().code !== code) return; // left or changed meanwhile
  const peer = new Peer(PREFIX + code, options);
  net.peer = peer;
  peer.on('open', () => {
    if (net.peer === peer) patch({ net: 'open' });
  });
  peer.on('error', (err: { type?: string }) => {
    if (net.peer !== peer) return;
    if (err.type === 'unavailable-id' && attempt < 4 && !fixed) void createRoom(attempt + 1);
    else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'browser-incompatible' || err.type === 'unavailable-id') {
      const s = squad.get();
      teardown();
      // a duel's match never runs on alone: it ends like the other player leaving
      if (s.duel && s.phase === 'match') patch({ net: 'off', left: s.left ?? { name: s.members.find((m) => !m.host)?.name ?? '', at: Date.now() } });
      else patch({ role: 'solo', code: null, net: 'off', error: 'offline', members: [selfMember(true)] });
    }
  });
  peer.on('disconnected', () => {
    // the broker went away: open data channels keep working, only new guests cannot find the room. Try once to get back
    if (net.peer === peer && !peer.destroyed) peer.reconnect();
  });
  peer.on('connection', (conn: Conn) => {
    conn.on('open', () => {
      const s = squad.get();
      if (s.members.length >= Math.max(roomCapacity(s.mode), 2) || s.members.length >= MAX_MEMBERS) {
        conn.send({ t: 'full' } satisfies Msg);
        window.setTimeout(() => conn.close(), 300);
        return;
      }
      net.conns.set(conn.peer, conn);
    });
    conn.on('data', (raw: unknown) => {
      const msg = raw as Msg;
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'bye') {
        gone();
        try {
          conn.close();
        } catch {
          /* already gone */
        }
      } else if (msg.t === 'hello') {
        const s = squad.get();
        if (s.members.some((m) => m.id === conn.peer) || s.left) return;
        const joined: SquadMember = { id: conn.peer, name: String(msg.name || 'Friend').slice(0, 16), colour: String(msg.colour || '#888'), host: false, ...BENCH };
        patch({ members: reseat([...s.members, joined], SQUAD_MODES[s.mode].teamSize) });
        sendRoster();
        // a duel: the two of them, one a side, straight into the match
        if (s.duel && s.phase === 'lobby' && canStart(squad.get())) startSquadMatch();
        // joining while a match runs: watch the lobby until the next one
      } else if (msg.t === 'seat') {
        const s = squad.get();
        const mode = SQUAD_MODES[s.mode];
        const seat: Seat = { team: msg.team, slot: msg.slot };
        if (mode.online && validSeat(seat, mode.teamSize)) patch({ members: [...takeSeat(s.members, conn.peer, seat, mode.teamSize)] });
        // always an answer: two who tap the same seat both see who got it
        sendRoster();
      } else if (msg.t === 'in') {
        const setup = squad.get().setup;
        const seat = setup?.humans.findIndex((h) => h.peer === conn.peer) ?? -1;
        if (!setup || seat < 0) return;
        const id = athleteAt(setup, setup.humans[seat]);
        const prev = remoteInputs[id];
        // a desk asked for since the last frame stays asked for until the match has used it
        remoteInputs[id] = { ...msg.input, desk: msg.input.desk || (prev?.desk ?? false) };
      }
    });
    function gone(): void {
      net.conns.delete(conn.peer);
      const s = squad.get();
      // anyone on the bench takes the seat that opened; their athlete goes to a bot, except in a duel, which ends (afterLeave)
      const { next, bot } = afterLeave(s, conn.peer, Date.now());
      if (next === s) return;
      squad.set(next);
      if (bot) netDrops.push({ peer: conn.peer });
      sendRoster();
    }
    conn.on('close', gone);
    conn.on('error', gone);
  });
}

/** Join a friend's room by its code (`knockUntil`: a duel's, joinDuel; no answer before then is asked again) */
export async function joinRoom(code: string, knockUntil = 0): Promise<void> {
  code = code.trim();
  if (knockUntil ? !validDuelCode(code) : !validCode(code)) return;
  teardown();
  patch({ role: 'guest', code, net: 'connecting', error: null, members: [], self: '' });
  let Peer: PeerLib['Peer'];
  try {
    Peer = (await loadPeer()).Peer;
  } catch {
    patch({ role: 'solo', code: null, net: 'off', error: 'offline', members: [selfMember(true)], self: 'local' });
    return;
  }
  const options = await peerOptions();
  if (squad.get().code !== code) return;
  const peer = new Peer(options);
  net.peer = peer;
  const fail = (error: SquadError) => {
    if (net.peer !== peer) return;
    // a duel's host may not be up yet: knock again a moment later
    if (error === 'notFound' && Date.now() + DUEL_RETRY_MS < knockUntil) {
      teardown();
      window.setTimeout(() => {
        if (squad.get().code === code && squad.get().role === 'guest' && !net.peer) void joinRoom(code, knockUntil);
      }, DUEL_RETRY_MS);
      return;
    }
    teardown();
    patch({ role: 'solo', code: null, net: 'off', error, members: [selfMember(true)], self: 'local', phase: 'lobby', setup: null });
  };
  peer.on('error', (err: { type?: string }) => fail(err.type === 'peer-unavailable' ? 'notFound' : 'offline'));
  peer.on('open', (myId: string) => {
    if (net.peer !== peer) return;
    patch({ self: myId });
    const conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
    net.host = conn;
    // nobody answers: no such room
    const timeout = window.setTimeout(() => {
      if (!conn.open) fail('notFound');
    }, knockUntil ? 6000 : 12000);
    conn.on('open', () => {
      window.clearTimeout(timeout);
      patch({ net: 'open' });
      conn.send({ t: 'hello', name: net.me.name, colour: net.me.colour } satisfies Msg);
    });
    conn.on('data', (raw: unknown) => {
      const msg = raw as Msg;
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'roster') {
        if (Array.isArray(msg.members) && SQUAD_MODE_ORDER.includes(msg.mode)) patch({ members: msg.members, mode: msg.mode, bots: msg.bots !== false });
      } else if (msg.t === 'full') fail('full');
      else if (msg.t === 'start') {
        // a match the host started without us in it (we joined while it ran): wait for the next one
        if (!msg.setup.humans.some((h) => h.peer === squad.get().self)) return;
        snapInbox.length = 0;
        patch({ setup: msg.setup, phase: 'match', error: null });
      } else if (msg.t === 'lobby') patch({ phase: 'lobby' });
      else if (msg.t === 'bye') gone();
      else if (msg.t === 'snap') {
        snapInbox.push(msg.snap);
        if (snapInbox.length > 8) snapInbox.splice(0, snapInbox.length - 8);
      }
    });
    function gone(): void {
      if (net.peer !== peer) return;
      window.clearTimeout(timeout);
      // mid-match the game goes on against bots on this device, in the lobby we are simply alone again; a duel ends (afterLeave)
      const { next, bot } = afterLeave(squad.get(), 'host', Date.now());
      teardown();
      if (bot) netDrops.push({ peer: 'host' });
      squad.set(next);
    }
    conn.on('close', gone);
    conn.on('error', gone);
  });
}

/** A guest's setup once the host is gone: this screen is 'local' from now on, so its own seat must be the one called that */
export const ownSetup = (setup: LeagueSetup, self: string): LeagueSetup => ({
  ...setup,
  humans: setup.humans.map((h) => ({ ...h, peer: h.peer === self ? 'local' : h.peer === 'local' ? 'host' : h.peer })),
});

/** Leave the room, stay in the lobby alone */
export function leaveRoom(): void {
  teardown(sayBye());
  patch({ role: 'solo', code: null, net: 'off', error: null, members: [selfMember(true)], bots: true, self: 'local' });
}

/**
 * Start (or restart) a match: the host or a solo player. Everyone plays in the seat they took; empty ones are bots, or stay empty with
 * bots off. Practice is always solo. Null when there is nothing to start (a guest, or bots off with a side empty)
 */
export function startSquadMatch(): LeagueSetup | null {
  const s = squad.get();
  if (s.role === 'guest' || !canStart(s)) return null;
  const mode = SQUAD_MODES[s.mode];
  const members = s.members.length ? playing(s) : [selfMember(true)];
  const humans = members
    .filter((m) => validSeat(m, mode.teamSize))
    .map((m) => ({ team: m.team, slot: m.slot, name: s.role === 'solo' ? 'You' : m.name, peer: m.id }));
  const setup: LeagueSetup = { seed: Math.floor(Math.random() * 1e9), teamSize: mode.teamSize, target: mode.target, humans, bots: botsFill(s), nonce: ++net.nonce };
  for (const k of Object.keys(remoteInputs)) delete remoteInputs[Number(k)];
  netDrops.length = 0;
  patch({ setup, phase: 'match', error: null });
  if (s.role === 'host') broadcast({ t: 'start', setup });
  return setup;
}

/** Back to the lobby after a match (host: everyone comes along) */
export function squadToLobby(): void {
  const s = squad.get();
  if (s.role === 'host') broadcast({ t: 'lobby' });
  patch({ phase: 'lobby' });
}

/** Guest: this frame's input to the host */
export function sendInput(input: PlayerInput): void {
  if (net.host?.open) net.host.send({ t: 'in', input } satisfies Msg);
}

/** Host: the match as it stands, to every guest */
export function sendSnapshot(snap: MatchSnapshot): void {
  if (net.conns.size) broadcast({ t: 'snap', snap });
}

/** Whether this screen runs the match (solo or host) */
export const runsMatch = (): boolean => squad.get().role !== 'guest';
