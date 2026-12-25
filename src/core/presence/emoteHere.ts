import { trackAction } from '../telemetry/sessionTracker';
import { createStore } from '../activities/store';
import { isMuted } from '../chat/chatClient';
import { livePlayer, liveView } from '../controller/livePlayer';
import { PLAYER_REST_HEIGHT } from '../characters/AvatarKit';
import { cardRig, standView } from '../selfie/postcard';
import { selfieOn, selfieRig } from '../selfie/selfie';
import { sfx } from '../audio/sfx';
import { crowd } from './campusNet';
import { ME } from './crowd';
import { POINT, STANDOFF, standoffBearings, standoffPlan, standoffs, type Pointer, type StandoffPlan } from './emotes';
import { emoteAgo, emoteNow, greetMove, holdEmote, liveBody, npcWavesBack, playerEmote, standoffHat } from './flair';
import { xmasFun } from '../../seasons/christmas/fun';

/**
 * emotes.ts on this screen: the standoffs around the player (their middles, for the callout), the player's own corner in one (Player walks
 * them there, as for a handshake), and who a lone point is at. LiveLayer calls `steerEmote()` once a frame, after the crowd has moved
 */
export interface StandoffHere {
  /** everybody in it, sorted: a third who joins makes it another */
  key: string;
  ids: string[];
  plan: StandoffPlan;
  /** the soles, on average */
  y: number;
  /** this player is one of them */
  mine: boolean;
}
export const standoffsHere = createStore<StandoffHere[]>([]);
/** The player's own, while there is time left to take its picture */
export const myStandoff = createStore<StandoffHere | null>(null);
/** What a lone point got back: PT Sir himself, a student of the campus (`line`: which of their answers), or in Christmas week Biscuit */
export interface PointReply {
  x: number;
  y: number;
  z: number;
  who: 'sir' | 'student' | 'dog';
  line: number;
}
export const pointReply = createStore<PointReply | null>(null);
/** Where PT Sir is, while he is about, and Biscuit (App lends their brains' places) */
export const emoteWorld: { sir: (() => { x: number; z: number } | null) | null; dog: (() => { x: number; z: number } | null) | null } = { sir: null, dog: null };

/** A lone point finds PT Sir this far off, another player or a student this far; past that it is at whoever holds the phone */
export const POINT_AT = { sir: 16, person: 8, reply: { after: 0.75, lasts: 3 } } as const;
/** Standoffs further off than this are nobody's business here: no shout through the walls */
const STANDOFF_SEEN = 30;
/** The other reactions are turned to a player this near, or else to the camera: nobody laughs with their back to you */
const TURNED_TO = 4.5;

const held = new Map<string, StandoffHere>();
const pointers: Pointer[] = [];
const soles = new Map<string, number>();
const own = { turn: -1, yaw: 0, key: '', at: 0, x: 0, z: 0, walk: false, reply: null as PointReply | null };
const secs = () => performance.now() / 1000;

interface Student {
  npc: { id: string };
  x: number;
  z: number;
}

/** Which way a reaction that has just begun is turned; a point also picks whom it is at */
function face(code: number, npcs: ReadonlyArray<Student>, lens: { x: number; z: number }): number {
  own.reply = null;
  const to = (p: { x: number; z: number }) => Math.atan2(p.x - livePlayer.x, p.z - livePlayer.z);
  const gap = (p: { x: number; z: number }) => Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z);
  const pick = (reach: number) => {
    let best: { x: number; z: number; student: string | null } | null = null;
    for (const p of crowd.people.values()) if (p.placed && !p.away && !isMuted(p.card) && gap(p) < reach && (!best || gap(p) < gap(best))) best = { x: p.x, z: p.z, student: null };
    return best;
  };
  if (code === POINT) {
    const sir = emoteWorld.sir?.() ?? null;
    if (sir && gap(sir) < POINT_AT.sir) {
      own.reply = { x: sir.x, y: livePlayer.y - PLAYER_REST_HEIGHT, z: sir.z, who: 'sir', line: 0 };
      return to(sir);
    }
    const player = pick(POINT_AT.person);
    if (player) return to(player);
    let near: Student | null = null;
    for (const s of npcs) if (gap(s) < POINT_AT.person && gap(s) > 0.4 && (!near || gap(s) < gap(near))) near = s;
    if (near) {
      own.reply = { x: near.x, y: livePlayer.y - PLAYER_REST_HEIGHT, z: near.z, who: 'student', line: Math.floor(Math.random() * 1000) };
      npcWavesBack(near.npc.id); // turned round, a hand going "no, no"
      return to(near);
    }
    // nobody else about: Biscuit has a Santa hat of his own
    const dog = xmasFun.get() ? (emoteWorld.dog?.() ?? null) : null;
    if (dog && gap(dog) < POINT_AT.person) {
      own.reply = { x: dog.x, y: livePlayer.y - PLAYER_REST_HEIGHT, z: dog.z, who: 'dog', line: 0 };
      return to(dog);
    }
  } else {
    const player = pick(TURNED_TO);
    if (player) return to(player);
  }
  // through the eyes the body keeps the gaze; from outside it is turned to the lens: at whoever holds the phone
  return liveView.eyes > 0.5 ? liveBody.yaw : to(lens);
}

/** One frame: the groups that are pointing, the player's own part, and a lone point's answer. `lens`: where the camera is */
export function steerEmote(npcs: ReadonlyArray<Student>, lens: { x: number; z: number }): void {
  const code = emoteNow();
  const now = secs();
  // the picture of a standoff is being taken: hold the pose for it (never past what the other screens would show)
  if (cardRig.group && (selfieOn.get() || selfieRig.shown > 0) && emoteAgo() < 18) holdEmote(1);

  pointers.length = 0;
  soles.clear();
  for (const p of crowd.people.values()) {
    if (p.emote !== POINT || !p.placed || p.away || isMuted(p.card) || Math.hypot(p.x - livePlayer.x, p.z - livePlayer.z) > STANDOFF_SEEN) continue;
    // where they really stand, not where the glide has them
    pointers.push({ id: p.id, x: p.to[0], z: p.to[2], ago: p.emoteAgo });
    soles.set(p.id, p.to[1]);
  }
  if (code === POINT) {
    pointers.push({ id: ME, x: livePlayer.x, z: livePlayer.z, ago: emoteAgo() });
    soles.set(ME, livePlayer.y - PLAYER_REST_HEIGHT);
  }
  const groups = pointers.length > 1 ? standoffs(pointers) : [];
  const keys = new Set<string>();
  let changed = false;
  for (const g of groups) {
    const ids = g.map((p) => p.id).sort();
    const key = ids.join('|');
    keys.add(key);
    if (held.has(key)) continue;
    // laid out once, from where they stood as it formed: the walk to the corners must not move the corners
    const inOrder = [...g].sort((a, b) => (a.id < b.id ? -1 : 1));
    held.set(key, { key, ids, plan: standoffPlan(inOrder), y: inOrder.reduce((s, p) => s + (soles.get(p.id) ?? 0), 0) / g.length, mine: ids.includes(ME) });
    changed = true;
  }
  for (const key of [...held.keys()])
    if (!keys.has(key)) {
      held.delete(key);
      changed = true;
    }
  if (changed) standoffsHere.set([...held.values()]);

  const mine = code === POINT ? ([...held.values()].find((s) => s.mine) ?? null) : null;
  // Three Santas: the hat stays on for as long as they accuse each other, or while somebody answers a lone point
  standoffHat.set(xmasFun.get() && (mine !== null || (code === POINT && own.reply !== null)));
  if (mine && mine.key !== own.key) {
    const spot = mine.plan.spots[mine.ids.indexOf(ME)];
    own.key = mine.key;
    own.at = now;
    own.x = spot.x;
    own.z = spot.z;
    own.yaw = spot.yaw;
    own.walk = true;
    own.reply = null;
    pointReply.set(null);
    holdEmote(STANDOFF.lasts);
    standView.x = mine.plan.x;
    standView.z = mine.plan.z;
    standView.bearings = standoffBearings(mine.plan);
    sfx.standoff();
    sfx.buzz(45);
  } else if (!mine && own.key) {
    // somebody walked off: the arm comes down a moment later
    own.key = '';
    own.walk = false;
    playerEmote.until = Math.min(playerEmote.until, now + 1.4);
  }
  standView.on = mine !== null;
  const canSnap = mine && now - own.at > 0.55 && playerEmote.until - now > STANDOFF.snapLeft && !selfieOn.get() ? mine : null;
  myStandoff.set(canSnap);
  if ((canSnap || own.reply) && xmasFun.get()) trackAction('santas');

  if (!code) {
    own.turn = -1;
    own.walk = false;
    if (pointReply.get()) pointReply.set(null);
    return;
  }
  if (own.turn !== playerEmote.turn) {
    own.turn = playerEmote.turn;
    if (!mine) own.yaw = face(code, npcs, lens);
  }
  const ago = emoteAgo();
  const due = own.reply && !mine && ago > POINT_AT.reply.after && ago < POINT_AT.reply.after + POINT_AT.reply.lasts ? own.reply : null;
  pointReply.set(due);
  // a move made together (greet.ts) has the body first
  if (!greetMove.on) {
    greetMove.on = true;
    greetMove.walk = own.walk;
    greetMove.x = own.x;
    greetMove.z = own.z;
    greetMove.yaw = own.yaw;
  }
}

/** Is `id` in a standoff on this screen? Its callout speaks for everybody in it */
export const inStandoff = (id: string): boolean => {
  for (const s of held.values()) if (s.ids.includes(id)) return true;
  return false;
};
/** Another player in a Christmas standoff on this screen: they wear the Santa hat too, whatever their own page says */
export const accusedSanta = (id: string): boolean => xmasFun.get() && inStandoff(id);
/** The corner of `id` (a made-up friend walks there: presence/emoteMates.ts), or null */
export function cornerOf(id: string): { x: number; z: number; yaw: number } | null {
  for (const s of held.values()) {
    const i = s.ids.indexOf(id);
    if (i >= 0) return s.plan.spots[i];
  }
  return null;
}
