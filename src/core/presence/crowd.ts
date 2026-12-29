import type { AvatarStyle } from '../characters/avatarMesh';
import { WEAR_MASK } from '../data/wardrobe';
import { packLook, readLook } from '../data/look';
import type { MountId } from '../ride/drive';
import { BIKE_RETURN, SEATS, newRide, stepRide, type RideState } from '../world/bicycle';
import { HOP, bikeUnder, carrierSeat, type SeatSpot } from './pillion';
import { EMOTE_HELD, EMOTE_KINDS, EMOTE_SEEN_GAP, newEmoteShow, stepEmoteShow, type EmoteShow, type EmoteState } from './emotes';

/**
 * The other live students on campus, without three.js or a network: what a message may hold, and how everyone is eased between messages.
 * Everything here comes from strangers' browsers, so every field is checked before it is kept. verify plays it through.
 */
export interface LiveCard {
  name: string;
  dept: string;
  colour: string;
  style: AvatarStyle;
  /** 0 the photo-mapped hero (with the 'boy' look), 1 the classic body (`?hero=0`). Older clients send none: the hero */
  skin: number;
  /** the hero's wardrobe, as bits (data/wardrobe.ts `wearBits`). Older clients send none: nothing worn */
  wear: number;
  /** the look they chose (data/look.ts `packLook`), left out for the original. Older clients, rooms and hubs drop it: they see the department's
   *  colour as before */
  look?: number;
  /** 1: this client takes demo-chat notes (docs/SUPABASE_PLAN.md). Older clients send none, so they are never offered Message */
  chat?: 1;
  /** 1: this client takes duel invites (core/duel: Pen Fight and 1v1 Ground League). Older clients send none, so they are never offered one */
  duel?: 1;
  /** 1: this client also takes Last Bench Dodge duels (`g: 'dodge'`). Older clients, rooms and hubs drop it, so they are never offered one */
  dodge?: 1;
  /** 1: a laptop or desktop (presence/campusNet.ts `CampusIO.desk`): phones leave the hub to it (PHONE_LAG_MS) */
  desk?: 1;
}
/** This bit of a place: in Ground League, so not to be seen on campus */
export const AWAY = 4;
/**
 * Selfie Mode in a place's bits: SNAP_ON while the phone is up, the pose (0 chill, 1 wave, 2 flex) times SNAP_POSE, SNAP_STICK for the
 * selfie stick, and the shutter presses counted round 0..3 in SNAP_SHOT's two bits (a press changes the row, so it is never lost between
 * two messages). Clients from before it keep only the first three bits: they see no selfie, nothing breaks
 */
export const SNAP_ON = 8;
export const SNAP_POSE = 16;
export const SNAP_STICK = 64;
export const SNAP_SHOT = 128;
/**
 * A bench in a place's bits: which place on it (SEAT_SLOT's two bits: 1 left, 2 middle, 3 right) and which bench (SEAT_BENCH's five bits: its
 * index in world/seats.ts SEATS plus one). 0 is none, or a client from before benches had places (it is placed by where it sits)
 */
export const SEAT_SLOT = 512;
export const SEAT_BENCH = 2048;
/**
 * A quick reaction (presence/emotes.ts), in the bench's own bits while the player stands on their feet: its code in EMOTE's three bits and the
 * count of presses in EMOTE_TURN's two. Rooms pass every bit on, so it needs no change of theirs; clients from before it read these bits only
 * on a sitter, and see somebody standing
 */
export const EMOTE = 512;
export const EMOTE_TURN = 4096;
/** On a cycle (world/bicycle.ts): the others draw the bike under them and the rider's pose. Clients from before it see a quick walker */
export const RIDE = 65536;
/**
 * What is ridden, in the bench's place bits while riding (nobody rides seated): SEAT_SLOT's two bits, 0 a cycle, 1 the scooter, 2 the auto, 3 a motorbike; and RIDE_DOWN while
 * it lies on its side after a bend taken too fast. Clients from before it draw a cycle, upright
 */
export const MOUNT_BITS: readonly MountId[] = ['cycle', 'scooter', 'auto', 'moto'];
export const RIDE_DOWN = SEAT_BENCH;
export const readMount = (bits: number): MountId => MOUNT_BITS[(bits >> 9) & 3] ?? 'cycle';
/**
 * On somebody's back seat (presence/pillion.ts), with the sit bit: every screen seats them on the carrier of the rider it pairs them with.
 * Clients from before it see somebody sitting in the air behind a rider, and hubs from before it pass on only a sitter
 */
export const PILLION = 131072;
/**
 * On Santa's sleigh (seasons/christmas/sleighRide.ts), with the sit bit, and its seat in SLEIGH_SEAT's three bits (seat + 1). Every screen
 * seats them on the sleigh it flies; a screen whose sleigh is not flying today (`LiveCrowd.sleighShown`) does not show them at all, so a
 * tester's `?sleigh=1` never puts somebody in the sky for everyone. Clients from before it see a sitter in the air
 */
export const SLEIGH = 262144;
export const SLEIGH_SEAT = 524288;
/**
 * A sparkler in the hand (seasons/newYear): every screen where New Year is on draws its crackle at the right hand. Clients and hubs from
 * before it drop the bit: nothing breaks
 */
export const SPARKLER = 4194304;
/**
 * In a match or a game that has the screen (a Pen Fight, Ground League, the classroom, a duel): still drawn where they stand, but nobody can
 * call them into a duel (core/duel). Bit 23, above the sparkler (bit 22). Clients from before it never send it
 */
export const IN_MATCH = 8388608;
export const BITS = 16777215;
/** This screen's own player, as a rider a passenger is paired with (never a channel id: those are the hub's 'hub' or a peer's own) */
export const ME = '#me';
/** x, y (soles), z, yaw, bits (1 Santa hat, 2 sitting, 4 away, 8..256 the selfie, 512..32768 a sitter's bench and the place on it, or a
 *  standing player's quick reaction, 65536 riding,
 *  131072 on a back seat, 262144..2097152 on Santa's sleigh and its seat, 4194304 a sparkler in the hand) */
export type PoseRow = [number, number, number, number, number];
/** The bench a body sits on, as it travels: its index in SEATS and the place (0 left, 1 middle, 2 right) */
export interface SeatState {
  bench: number;
  slot: number;
}
/** The selfie as it travels: none, or the pose (SELFIE_POSES index), the stick and the shutter presses so far */
export interface SnapState {
  pose: number;
  stick: boolean;
  shots: number;
}
/** Seconds for a remote rider to get on or off the saddle */
export const RIDE_BLEND = 0.35;
/** How fast a remote phone comes up and goes down: SELFIE.blend, the local one's */
const SNAP_BLEND = 0.45;
/** How long a remote shutter flashes over the name tag */
export const SNAP_FLASH = 0.7;

export interface LivePerson {
  id: string;
  card: LiveCard;
  x: number;
  y: number;
  z: number;
  yaw: number;
  to: PoseRow;
  /** a first position has come in: only then are they drawn */
  placed: boolean;
  away: boolean;
  hat: boolean;
  sit: boolean;
  stride: number;
  phase: number;
  /** seconds since their last wave began */
  waved: number;
  /** Selfie Mode: 0..1 of the phone up (eased, as SELFIE.blend), the pose, the stick, the shot count last heard and the seconds since a
   *  shutter press */
  snap: number;
  snapOn: boolean;
  snapPose: number;
  snapStick: boolean;
  snapShots: number;
  snapAgo: number;
  /** their last quick-chat line or fist bump (an `Act`), and the seconds since */
  said: number;
  saidAgo: number;
  /** seated: the bench (SEATS index) and the place on it they said, or -1 (standing, or a client that does not say) */
  bench: number;
  slot: number;
  /** on a cycle: 0..1 of the rider on it (eased), its speed and turn as seen (eased), the wheels', crank's and bars' turn; and where they
   *  left it when they got off (it stands there until they ride again, or are BIKE_RETURN away) */
  ride: boolean;
  /** what they ride (or last rode), and how long it has lain on its side (0: it is up) */
  mount: MountId;
  down: number;
  rideOn: number;
  rideSpeed: number;
  rideTurn: number;
  rideParts: RideState;
  parked: { x: number; z: number; yaw: number; kind: MountId } | null;
  /** on somebody's back seat (PILLION), and whose: a rider's id, ME (this screen's own player) or null (no rider found: where they say) */
  pillion: boolean;
  pillionOf: string | null;
  /** on Santa's sleigh: the seat (0..5), or -1 */
  sleighSeat: number;
  /** a New Year sparkler in the hand (SPARKLER) */
  sparkler: boolean;
  /** a quick reaction (EMOTE): its code (0 none) and count, the seconds since it was seen to begin, and how far the body is in it */
  emote: number;
  emoteTurn: number;
  emoteAgo: number;
  emoteShow: EmoteShow;
  /** in a match or a game that has their screen (IN_MATCH): not to be called into a duel */
  inMatch: boolean;
  /**
   * 0 while on the channel with us. While this screen reconnects (the hub left or went quiet, a channel move), the time until which they stay
   * drawn where they were, waiting to be seen again (`hold`, `roster`, `expire`)
   */
  heldUntil: number;
  /**
   * The glide (`step`): every place heard starts a straight run from where they are drawn now (`fromX`, `fromZ`) to it, `seg` seconds
   * into `segDur`, about as long as the gap between their messages; `gap` that gap, smoothed; `heardAt` the crowd's clock at the
   * last one; `speed` how fast they are drawn going (smoothed), which drives the walk
   */
  fromX: number;
  fromZ: number;
  seg: number;
  segDur: number;
  gap: number;
  heardAt: number;
  speed: number;
}

/** The same student on a new connection: everything on their card alike (their channel id changes with every connection) */
export const sameCard = (a: LiveCard, b: LiveCard): boolean =>
  a.name === b.name && a.dept === b.dept && a.colour === b.colour && a.style === b.style && a.skin === b.skin && a.wear === b.wear && (a.look ?? 0) === (b.look ?? 0);

/**
 * A quick chat is a number, printed in the reader's own voice: 0 to 3 a line of `person.lines` for one player; BUMP the old one-sided fist
 * bump (still read, no longer sent); PHRASE.. one of the six campus phrases of the reaction bar (`person.phrases`) for everyone near; then the
 * moves made together (presence/greet.ts): an OFFER to one player (a hand held out, a phone up) and the YES that meets it; and a cycle's BELL.
 * Clients from before the phrases read only 0..BUMP: they drop the rest, nothing breaks
 */
export const QUICK_LINES = 4;
export const BUMP = QUICK_LINES;
export const PHRASE = BUMP + 1;
export const PHRASES = 6;
export const OFFER = { shake: 11, bump: 12, selfie: 13 } as const;
export const YES = { shake: 14, bump: 15, selfie: 16 } as const;
export const BELL = 17;
/** Hopped on somebody's back seat (presence/pillion.ts): addressed to the rider, a bubble over the passenger for everyone near */
export const HOP_ACT = 18;
/** A gift dropped from Santa's sleigh (seasons/christmas/sleighRide.ts): everyone near sees it fall from the rider's seat, and the bubble */
export const GIFT_ACT = 19;
/**
 * New Year (seasons/newYear): a wish lantern let go (one act per wish, NY_WISHES of them, `person.ny.wishes`), a chakkar, a flower pot
 * and a rocket lit at the sender's feet, and the two cheers. Every screen where New Year is on flies it from where the sender stands
 */
export const NY_LANTERN_ACT = 20;
export const NY_WISHES = 6;
export const NY_CRACKER_ACT = { chakkar: 26, pot: 27, rocket: 28 } as const;
export const NY_CHEER_ACT = 29;
export const NY_CHEERS = 2;
export const LAST_ACT = NY_CHEER_ACT + NY_CHEERS - 1;
/** How long a speech bubble stays up */
export const SAY_SECONDS = 4.5;
export const readAct = (raw: unknown): number | null => (Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) <= LAST_ACT ? (raw as number) : null);

/** Others on one campus channel; the hub sends the next one on to the next channel */
export const MAX_LIVE = 15;
/** Others in the campus room (room/roomCore.ts ROOM.maxPlayers less this player): the most this screen ever draws */
export const MAX_CROWD = 59;
/**
 * The glide between messages: a run lasts the gap between them (at least `minGap`, at most `maxGap` s: a gap longer than that, a
 * player who stood, takes the usual gap instead), smoothed by `ease` a second so the turns between runs are round; the walk follows the
 * drawn speed, smoothed by `speedEase`. A campus room's 4 to 8 updates a second (and a far player's one) read as one steady walk
 */
export const GLIDE = { minGap: 1 / 30, maxGap: 1.25, firstGap: 0.15, ease: 18, speedEase: 8 } as const;
const STYLES: readonly AvatarStyle[] = ['boy', 'girl', 'neutral'];

/** Letters, digits and a little punctuation of any script, on one line */
export function cleanText(raw: unknown, max: number): string {
  return typeof raw === 'string' ? raw.slice(0, 200).replace(/[^\p{L}\p{M}\p{N} .&'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '';
}
export function readCard(raw: unknown): LiveCard {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const look = packLook(readLook(r.look));
  return {
    name: cleanText(r.name, 16) || 'Student',
    dept: cleanText(r.dept, 10) || 'MVIT',
    colour: typeof r.colour === 'string' && /^#[0-9a-f]{6}$/i.test(r.colour) ? r.colour : '#2d6a9f',
    style: STYLES.includes(r.style as AvatarStyle) ? (r.style as AvatarStyle) : 'neutral',
    skin: r.skin === 1 ? 1 : 0,
    wear: typeof r.wear === 'number' && Number.isInteger(r.wear) ? r.wear & WEAR_MASK : 0,
    ...(look ? { look } : {}),
    ...(r.chat === 1 ? { chat: 1 as const } : {}),
    ...(r.duel === 1 ? { duel: 1 as const } : {}),
    ...(r.dodge === 1 ? { dodge: 1 as const } : {}),
    ...(r.desk === 1 ? { desk: 1 as const } : {}),
  };
}
export function readPose(raw: unknown): PoseRow | null {
  if (!Array.isArray(raw) || raw.length < 5 || !raw.slice(0, 5).every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [x, y, z, yaw, bits] = raw as number[];
  if (Math.abs(x) > 400 || Math.abs(z) > 400 || y < -5 || y > 40) return null;
  return [x, y, z, yaw, bits & BITS];
}
export const packPose = (x: number, y: number, z: number, yaw: number, hat: boolean, sit: boolean, snap: SnapState | null = null, seat: SeatState | null = null, ride = false, pillion = false, sleighSeat = -1, sparkler = false, emote: EmoteState | null = null, mount: MountId = 'cycle', down = false): PoseRow => {
  const r = (n: number) => Math.round(n * 100) / 100;
  const pose = snap && Number.isInteger(snap.pose) ? Math.min(2, Math.max(0, snap.pose)) : 0;
  const shots = snap && Number.isFinite(snap.shots) ? ((Math.trunc(snap.shots) % 4) + 4) % 4 : 0;
  const selfie = snap ? SNAP_ON + pose * SNAP_POSE + (snap.stick ? SNAP_STICK : 0) + shots * SNAP_SHOT : 0;
  const benched = sit && seat && Number.isInteger(seat.bench) && seat.bench >= 0 && seat.bench < 31 && Number.isInteger(seat.slot) && seat.slot >= 0 && seat.slot < 3;
  const bench = benched ? (seat.slot + 1) * SEAT_SLOT + (seat.bench + 1) * SEAT_BENCH : 0;
  const sleigh = sit && !ride && !pillion && Number.isInteger(sleighSeat) && sleighSeat >= 0 && sleighSeat < 6 ? SLEIGH + (sleighSeat + 1) * SLEIGH_SEAT : 0;
  const reaction = emote && !sit && !ride && Number.isInteger(emote.code) && emote.code > 0 && emote.code <= EMOTE_KINDS.length ? emote.code * EMOTE + (((Math.trunc(emote.turn) % 4) + 4) % 4) * EMOTE_TURN : 0;
  return [r(x), r(y), r(z), r(yaw), (hat ? 1 : 0) + (sit ? 2 : 0) + selfie + (pillion || sleigh ? 0 : bench) + reaction + (ride && !sit ? RIDE + MOUNT_BITS.indexOf(mount) * SEAT_SLOT + (down ? RIDE_DOWN : 0) : 0) + (pillion && sit && !ride ? PILLION : 0) + sleigh + (sparkler && !ride && !sleigh ? SPARKLER : 0)];
};
/** The sleigh seat in a place's bits (0..5), or -1 */
export function readSleighSeat(bits: number): number {
  if (!(bits & 2) || !(bits & SLEIGH)) return -1;
  const seat = ((bits >> 19) & 7) - 1;
  return seat >= 0 && seat < 6 ? seat : -1;
}
/** The bench in a place's bits, or null */
export function readSeat(bits: number): SeatState | null {
  const slot = ((bits >> 9) & 3) - 1;
  const bench = ((bits >> 11) & 31) - 1;
  return (bits & 2) && slot >= 0 && bench >= 0 ? { bench, slot } : null;
}
/** The quick reaction in a place's bits, or null: only somebody on their feet has one (a sitter's bits there are the bench) */
export function readEmote(bits: number): EmoteState | null {
  if (bits & (2 | RIDE)) return null;
  const code = (bits >> 9) & 7;
  return code > 0 && code <= EMOTE_KINDS.length ? { code, turn: (bits >> 12) & 3 } : null;
}
/** The selfie in a place's bits, or null */
export function readSnap(bits: number): SnapState | null {
  if (!(bits & SNAP_ON)) return null;
  return { pose: Math.min(2, (bits >> 4) & 3), stick: (bits & SNAP_STICK) !== 0, shots: (bits >> 7) & 3 };
}

/** A bike as a screen draws it: its origin on the ground and its heading */
export interface RiderPose {
  x: number;
  z: number;
  yaw: number;
  kind?: MountId;
}
const _bike = { x: 0, z: 0 };
const _seat: SeatSpot = { x: 0, z: 0, yaw: 0 };

/** Farther than this in one message is a teleport, not a walk */
const JUMP = 7;
/** How fast others are eased to their last place a second: across the ground, and up and down (quicker, so a hop lands when it lands) */
export const EASE = { ground: 9, height: 16 };

/** A sleigh seat as a screen flies it: the sitter's soles and the way they face */
export interface SleighSpot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
const _sleigh: SleighSpot = { x: 0, y: 0, z: 0, yaw: 0 };

export class LiveCrowd {
  readonly people = new Map<string, LivePerson>();
  /** the most people kept: a PeerJS channel's MAX_LIVE, the campus room's MAX_CROWD */
  cap: number = MAX_LIVE;
  /** seconds of `step` so far: when each place was heard (the glide) */
  private clock = 0;
  /** numbers the ids of held people whose id somebody else took (`roster`) */
  private spare = 0;
  /** Santa's sleigh flies on this screen today (the season's layer says so): only then are its riders shown */
  sleighShown = false;
  /** Where this screen's sleigh puts a sitter of `seat` now (the season's layer fills it in), into `out` */
  sleighSeat: ((seat: number, out: SleighSpot) => SleighSpot | null) | null = null;

  /**
   * Everyone on the channel; whoever is missing has left. Somebody held over a reconnect (`hold`) is not missing yet: a newcomer with their
   * very card is them again, on their new id, where they already stand (no blink, no respawn); the rest wait for `expire`
   */
  roster(list: ReadonlyArray<{ id: string; card: LiveCard }>): void {
    const ids = new Set(list.map((p) => p.id));
    for (const [id, p] of [...this.people]) if (!ids.has(id) && !p.heldUntil) this.people.delete(id);
    for (const { id, card } of list) {
      const old = this.people.get(id);
      if (old && (!old.heldUntil || sameCard(old.card, card))) {
        old.card = card;
        old.heldUntil = 0;
        continue;
      }
      // the id is somebody else's now (a new hub is `hub` too): the one held under it steps off it and goes on waiting to be seen again
      if (old) {
        this.people.delete(id);
        old.id = `${id}~${++this.spare}`;
        this.people.set(old.id, old);
      }
      const back = [...this.people.values()].find((p) => p.heldUntil && !ids.has(p.id) && sameCard(p.card, card));
      if (back) {
        this.people.delete(back.id);
        back.id = id;
        back.card = card;
        back.heldUntil = 0;
        this.people.set(id, back);
        continue;
      }
      // full with people still held: the one waiting longest makes room for somebody really here
      if (this.people.size >= this.cap) {
        const spare = [...this.people.values()].find((p) => p.heldUntil && !ids.has(p.id));
        if (spare) this.people.delete(spare.id);
      }
      if (this.people.size < this.cap) this.people.set(id, { fromX: 0, fromZ: 0, seg: 0, segDur: 0, gap: GLIDE.firstGap, heardAt: this.clock, speed: 0, id, card, x: 0, y: 0, z: 0, yaw: 0, to: [0, 0, 0, 0, 0], placed: false, away: false, hat: false, sit: false, stride: 0, phase: 0, waved: 1e9, snap: 0, snapOn: false, snapPose: 0, snapStick: false, snapShots: 0, snapAgo: 1e9, said: -1, saidAgo: 1e9, bench: -1, slot: -1, ride: false, mount: 'cycle', down: 0, rideOn: 0, rideSpeed: 0, rideTurn: 0, rideParts: newRide(), parked: null, pillion: false, pillionOf: null, sleighSeat: -1, sparkler: false, emote: 0, emoteTurn: 0, emoteAgo: 1e9, emoteShow: newEmoteShow(), inMatch: false, heldUntil: 0 });
    }
  }

  /**
   * This screen lost the channel for a moment (and every id on it): everyone stays drawn where they are, standing, until `until` or until
   * a roster shows them again. Somebody already held keeps their first deadline, so a run of failed attempts never keeps a ghost. How many
   * are held
   */
  hold(until: number): number {
    let held = 0;
    for (const p of this.people.values()) {
      if (!p.heldUntil) p.heldUntil = until;
      held++;
    }
    return held;
  }

  /** One player left (the campus room said so): drawn where they stood until `until`, taken back by their card if they come back */
  holdOne(id: string, until: number): boolean {
    const p = this.people.get(id);
    if (!p) return false;
    p.heldUntil = until;
    return true;
  }

  /** Whoever was held past `now` and never came back has really gone. Whether anybody went */
  expire(now: number): boolean {
    let gone = false;
    for (const [id, p] of [...this.people])
      if (p.heldUntil && p.heldUntil <= now) {
        this.people.delete(id);
        gone = true;
      }
    return gone;
  }

  place(id: string, row: PoseRow): void {
    const p = this.people.get(id);
    if (!p) return;
    p.sleighSeat = readSleighSeat(row[4]);
    p.sparkler = (row[4] & SPARKLER) !== 0;
    p.inMatch = (row[4] & IN_MATCH) !== 0;
    // a rider of a sleigh that does not fly here today (a tester's preview): not on this campus at all
    p.away = (row[4] & AWAY) !== 0 || (p.sleighSeat >= 0 && !this.sleighShown);
    if (p.away) {
      p.placed = false;
      p.snapOn = false;
      p.emote = 0;
      return;
    }
    // a new reaction starts at most every EMOTE_SEEN_GAP: a quicker one is only taken if it is still there once that is over
    const emote = readEmote(row[4]);
    if (!emote) p.emote = 0;
    else if ((emote.code !== p.emote || emote.turn !== p.emoteTurn) && p.emoteAgo >= EMOTE_SEEN_GAP) {
      p.emote = emote.code;
      p.emoteTurn = emote.turn;
      p.emoteAgo = 0;
    }
    const first = !p.placed;
    const now = this.clock;
    const heard = now - p.heardAt;
    p.heardAt = now;
    if (first || Math.hypot(row[0] - p.x, row[2] - p.z) > JUMP) {
      [p.x, p.y, p.z, p.yaw] = row;
      p.fromX = row[0];
      p.fromZ = row[2];
      p.seg = p.segDur = 0;
    } else if (Math.hypot(row[0] - p.to[0], row[2] - p.to[2]) > 1e-4) {
      // a new run starts where the glide is now, and lasts about as long as their messages are apart
      const u = p.segDur > 0 ? Math.min(1, p.seg / p.segDur) : 1;
      p.fromX += (p.to[0] - p.fromX) * u;
      p.fromZ += (p.to[2] - p.fromZ) * u;
      const gap = heard > GLIDE.maxGap ? p.gap : Math.max(GLIDE.minGap, heard);
      p.gap += (gap - p.gap) * 0.3;
      p.seg = 0;
      p.segDur = Math.max(GLIDE.minGap, (gap + p.gap) / 2);
    }
    p.placed = true;
    const snap = readSnap(row[4]);
    // a shutter press flashes; the count heard first (a newcomer, the phone just raised) is only where it stands
    if (snap && !first && p.snapOn && snap.shots !== p.snapShots) p.snapAgo = 0;
    p.snapOn = snap !== null;
    if (snap) {
      p.snapPose = snap.pose;
      p.snapStick = snap.stick;
      p.snapShots = snap.shots;
    }
    p.to = row;
    p.hat = (row[4] & 1) === 1;
    p.sit = (row[4] & 2) === 2;
    const seat = readSeat(row[4]);
    p.bench = seat ? seat.bench : -1;
    p.slot = seat ? seat.slot : -1;
    // off the cycle: it stays where they got off it (under them, a bike's length ahead of the hips), until they ride again
    const riding = (row[4] & RIDE) !== 0 && !p.sit;
    if (p.ride && !riding && !first) p.parked = { x: row[0] + Math.sin(row[3]) * SEATS[p.mount].back, z: row[2] + Math.cos(row[3]) * SEATS[p.mount].back, yaw: row[3], kind: p.mount };
    if (riding) {
      p.parked = null;
      p.mount = readMount(row[4]);
      if (!(row[4] & RIDE_DOWN)) p.down = 0;
      else if (p.down === 0) p.down = 1e-3;
    } else p.down = 0;
    p.ride = riding;
    p.pillion = p.sit && (row[4] & PILLION) !== 0;
    if (!p.pillion) p.pillionOf = null;
  }

  /** Whoever sits on this screen's own player's back seat, or null */
  myPassenger(): LivePerson | null {
    for (const p of this.people.values()) if (p.pillion && p.pillionOf === ME && p.placed) return p;
    return null;
  }

  /** The back seat of rider `id` (ME: `me`, this screen's own bike) as this screen draws the bike, into `out`; null if they do not ride */
  seatOf(id: string, me: RiderPose | null, out: SeatSpot): SeatSpot | null {
    if (id === ME) return me ? carrierSeat(me.x, me.z, me.yaw, out, me.kind) : null;
    const r = this.people.get(id);
    if (!r || !r.placed || r.away || !r.ride || r.pillion) return null;
    bikeUnder(r.x, r.z, r.yaw, _bike, r.mount);
    return carrierSeat(_bike.x, _bike.z, r.yaw, out, r.mount);
  }

  /**
   * Seats everyone on a back seat on the carrier of their rider as this screen draws them (so they ride together without lag), pairing each
   * with the rider whose carrier is nearest the place they report and keeping it while it holds. `me`: this screen's own bike while riding
   */
  pairPillions(me: RiderPose | null): void {
    for (const p of this.people.values()) {
      if (!p.pillion || !p.placed) {
        p.pillionOf = null;
        continue;
      }
      const [tx, tz] = [p.to[0], p.to[2]];
      let best: string | null = null;
      const kept = p.pillionOf ? this.seatOf(p.pillionOf, me, _seat) : null;
      if (p.pillionOf && kept && Math.hypot(kept.x - tx, kept.z - tz) < HOP.keep) best = p.pillionOf;
      else {
        let bestD: number = HOP.match;
        const tryRider = (id: string) => {
          if (id === p.id) return;
          const s = this.seatOf(id, me, _seat);
          const d = s ? Math.hypot(s.x - tx, s.z - tz) : Infinity;
          if (d < bestD && ![...this.people.values()].some((o) => o !== p && o.pillion && o.pillionOf === id)) {
            bestD = d;
            best = id;
          }
        };
        if (me) tryRider(ME);
        for (const r of this.people.values()) if (r.ride) tryRider(r.id);
      }
      p.pillionOf = best;
      const s = best ? this.seatOf(best, me, _seat) : null;
      if (s) {
        p.x = s.x;
        p.z = s.z;
        p.yaw = s.yaw;
      }
    }
  }

  wave(id: string): LivePerson | null {
    const p = this.people.get(id);
    if (!p?.placed) return null;
    p.waved = 0;
    return p;
  }

  /** They said a line, or held a fist out (the hand goes up for that) */
  act(id: string, act: number): LivePerson | null {
    const p = this.people.get(id);
    if (!p?.placed) return null;
    p.said = act;
    p.saidAgo = 0;
    if (act === BUMP) p.waved = 0;
    return p;
  }

  clear(): void {
    this.people.clear();
  }

  /** Eases everyone a frame on; `me`: this screen's own bike while it rides (its origin and heading), for a passenger on its back seat */
  step(delta: number, me: RiderPose | null = null): void {
    const dt = Math.min(delta, 0.1);
    if (!(dt > 0)) return;
    this.clock += dt;
    const k = 1 - Math.exp(-EASE.ground * dt);
    const ky = 1 - Math.exp(-EASE.height * dt);
    const kg = 1 - Math.exp(-GLIDE.ease * dt);
    const ks = 1 - Math.exp(-GLIDE.speedEase * dt);
    for (const p of this.people.values()) {
      p.waved += dt;
      p.saidAgo += dt;
      p.emoteAgo += dt;
      if (p.emoteAgo > EMOTE_HELD) p.emote = 0;
      stepEmoteShow(p.emoteShow, p.emote, p.emoteTurn, dt);
      p.snapAgo += dt;
      p.snap = Math.min(1, Math.max(0, p.snap + ((p.snapOn ? 1 : -1) * dt) / SNAP_BLEND));
      const [px, pz] = [p.x, p.z];
      // the glide: along the run from where the last message found them to where it says, at an even pace, gently rounded
      p.seg += dt;
      const u = p.segDur > 0 ? Math.min(1, p.seg / p.segDur) : 1;
      p.x += (p.fromX + (p.to[0] - p.fromX) * u - p.x) * kg;
      // never past the place they were last at: a hop eases up and down and lands, it never floats over or sinks under
      p.y += (p.to[1] - p.y) * ky;
      p.z += (p.fromZ + (p.to[2] - p.fromZ) * u - p.z) * kg;
      // the shortest way round to the way they face
      const turned = Math.atan2(Math.sin(p.to[3] - p.yaw), Math.cos(p.to[3] - p.yaw)) * k;
      p.yaw += turned;
      // the legs follow the ground that really went by (smoothed): a walk, then a run; on a cycle they pedal instead, the wheels roll with it
      p.speed += (Math.hypot(p.x - px, p.z - pz) / dt - p.speed) * ks;
      const speed = p.speed;
      p.rideOn = Math.min(1, Math.max(0, p.rideOn + ((p.ride ? 1 : -1) * dt) / RIDE_BLEND));
      p.rideSpeed += ((p.ride ? Math.min(18, speed) : 0) - p.rideSpeed) * (1 - Math.exp(-6 * dt));
      p.rideTurn += (turned / dt - p.rideTurn) * (1 - Math.exp(-6 * dt));
      if (p.down > 0) p.down += dt;
      if (p.ride) stepRide(p.rideParts, dt, p.rideSpeed, p.rideTurn, p.rideSpeed > 0.4);
      if (p.parked && Math.hypot(p.parked.x - p.x, p.parked.z - p.z) > BIKE_RETURN) p.parked = null;
      const goal = speed < 0.25 || p.sit || p.ride ? 0 : Math.min(1.25, 0.35 + speed * 0.14);
      p.stride += (goal - p.stride) * (1 - Math.exp(-10 * dt));
      p.phase += dt * Math.min(11.5, 3.5 + speed);
    }
    // the riders are where this frame draws them: now their passengers, on the carriers
    this.pairPillions(me);
    // and the sleigh's riders, each in their seat of the sleigh this screen flies
    for (const p of this.people.values()) {
      if (p.sleighSeat < 0 || !p.placed) continue;
      const s = this.sleighSeat?.(p.sleighSeat, _sleigh);
      if (!s) continue;
      p.x = s.x;
      p.y = s.y;
      p.z = s.z;
      p.yaw = s.yaw;
    }
  }
}
