/**
 * Quick reactions, without three.js or a network: what the bar's emotes are, how they travel, how often they may go, and the three Spider-Men.
 *
 * An emote is a pose of the whole body for a few seconds. It travels in a standing player's place bits (crowd.ts `EMOTE`), not as an act, so
 * every room that is already running passes it on; a client from before it reads those bits only on a sitter and sees somebody standing.
 *
 * The standoff: two or three players close together who are pointing at once turn into the meme. Nothing is agreed over the wire. Every screen
 * works the same groups and the same triangle out of what it already has (who points, since when, where they stand), and each player's own
 * screen walks its own player to their corner. verify plays it through.
 */
export const EMOTE_KINDS = ['point', 'wave', 'laugh', 'hype', 'pt', 'duel', 'pongal'] as const;
export type EmoteKind = (typeof EMOTE_KINDS)[number];
/** The bar's six, in its order; `pongal` is the shout at the pot (seasons/pongal) and has no button */
export const BAR_EMOTES: readonly EmoteKind[] = EMOTE_KINDS.slice(0, 6);

/** An emote as it travels: its code (1.. in EMOTE_KINDS' order, 0 none) and a count round 0..3, so the same one again starts afresh */
export interface EmoteState {
  code: number;
  turn: number;
}
export const emoteCode = (kind: EmoteKind): number => EMOTE_KINDS.indexOf(kind) + 1;
export const emoteKind = (code: number): EmoteKind | null => EMOTE_KINDS[code - 1] ?? null;
export const POINT = emoteCode('point');

/** How long each one lasts, seconds. A Point is held: long enough for a friend to join in */
export const EMOTE_SECONDS: Record<EmoteKind, number> = { point: 6, wave: 2.6, laugh: 3.2, hype: 3, pt: 3.4, duel: 3.2, pongal: 3.4 };
/** Another player's emote is never shown longer than this, whatever their screen says */
export const EMOTE_HELD = 24;
/** Another player's emotes start at most this often on this screen: a tampered client cannot make a body flicker */
export const EMOTE_SEEN_GAP = 0.6;

/**
 * This player's own limit: `gap` seconds between two emotes; `burst` of them within `per` seconds and the bar rests for `rest`. A tap that
 * comes too soon changes nothing (it does not push the wait further out)
 */
export const EMOTE_GUARD = { gap: 1.2, burst: 5, per: 12, rest: 5 } as const;
export class EmoteGuard {
  private times: number[] = [];
  private until = -1e9;
  /** May one go at `now` (seconds)? If so it is counted */
  take(now: number): boolean {
    if (!Number.isFinite(now) || now < this.until) return false;
    this.times = this.times.filter((t) => now - t < EMOTE_GUARD.per);
    this.times.push(now);
    this.until = now + (this.times.length >= EMOTE_GUARD.burst ? EMOTE_GUARD.rest : EMOTE_GUARD.gap);
    if (this.times.length >= EMOTE_GUARD.burst) this.times = [];
    return true;
  }
  /** Seconds until the next one may go */
  left(now: number): number {
    return Math.max(0, this.until - now);
  }
}

// ---- The three Spider-Men

export const STANDOFF = {
  /** everyone in it stands within this of everyone else: 5 m (a unit is 1.2 m) */
  reach: 5 / 1.2,
  /** two who point within this many seconds of each other are pointing at once; a third may walk in on them for as long as they hold it */
  together: 6,
  most: 3,
  /** the side of the triangle, and the gap between two: a finger's length short of the other's chest, units */
  side: 1.3,
  /** it is held this long from the last one who joined, seconds: time to press Snap */
  lasts: 11,
  /** a push of the stick or the last second of it: the Snap button is gone before the arms come down */
  snapLeft: 1.2,
} as const;

/** Somebody pointing: `ago` seconds since they began */
export interface Pointer {
  id: string;
  x: number;
  z: number;
  ago: number;
}

const apart = (a: Pointer, b: Pointer): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Who is in a standoff with whom. The longest pointer first takes the nearest who began with them, then a third near both; a fourth is left to
 * point on their own (or to start another with a fifth). The order does not hang on anybody's id, which is another on every screen
 */
export function standoffs<T extends Pointer>(all: readonly T[]): T[][] {
  const line = all.filter((p) => Number.isFinite(p.x + p.z + p.ago) && p.ago >= 0).sort((a, b) => b.ago - a.ago || a.x - b.x || a.z - b.z);
  const taken = new Set<T>();
  const groups: T[][] = [];
  for (const first of line) {
    if (taken.has(first)) continue;
    const nearest = (ok: (p: T) => boolean): T | null => {
      let best: T | null = null;
      for (const p of line) if (p !== first && !taken.has(p) && apart(p, first) <= STANDOFF.reach && ok(p) && (!best || apart(p, first) < apart(best, first))) best = p;
      return best;
    };
    const second = nearest((p) => Math.abs(p.ago - first.ago) <= STANDOFF.together);
    if (!second) continue;
    const third = nearest((p) => p !== second && apart(p, second) <= STANDOFF.reach);
    const group = third ? [first, second, third] : [first, second];
    group.forEach((p) => taken.add(p));
    groups.push(group);
  }
  return groups;
}

export interface StandoffSpot {
  x: number;
  z: number;
  yaw: number;
}
/** Where the group's middle is, and each one's corner and the way they face (in the group's own order) */
export interface StandoffPlan {
  x: number;
  z: number;
  spots: StandoffSpot[];
}

/**
 * The meme's own shape. Two stand face to face; three on a triangle, each pointing at the next one round, so everyone accuses and everyone is
 * accused. The corners are turned to be the nearest to where they stand already, and the middle is their own, so nobody walks more than a step
 * or two
 */
export function standoffPlan(group: ReadonlyArray<{ x: number; z: number }>): StandoffPlan {
  const n = group.length;
  const x = group.reduce((s, p) => s + p.x, 0) / Math.max(1, n);
  const z = group.reduce((s, p) => s + p.z, 0) / Math.max(1, n);
  if (n < 2) return { x, z, spots: group.map((p) => ({ x: p.x, z: p.z, yaw: 0 })) };
  const angle = group.map((p, i) => (Math.hypot(p.x - x, p.z - z) > 0.05 ? Math.atan2(p.x - x, p.z - z) : (i / n) * Math.PI * 2 - Math.PI));
  // round the middle in order; the ring's turn is the mean of what each one would like
  const round = angle.map((_, i) => i).sort((a, b) => angle[a] - angle[b] || a - b);
  let s = 0;
  let c = 0;
  round.forEach((i, k) => {
    const a = angle[i] - (k / n) * Math.PI * 2;
    s += Math.sin(a);
    c += Math.cos(a);
  });
  const turn = Math.hypot(s, c) > 1e-6 ? Math.atan2(s, c) : 0;
  const r = n === 2 ? STANDOFF.side / 2 : STANDOFF.side / Math.sqrt(3);
  const corner = round.map((_, k) => ({ x: x + Math.sin(turn + (k / n) * Math.PI * 2) * r, z: z + Math.cos(turn + (k / n) * Math.PI * 2) * r }));
  const spots: StandoffSpot[] = [];
  round.forEach((i, k) => {
    const at = corner[k];
    const to = corner[(k + 1) % n];
    spots[i] = { x: at.x, z: at.z, yaw: Math.atan2(to.x - at.x, to.z - at.z) };
  });
  return { x, z, spots };
}

/**
 * The lens for a standoff's picture: its bearings from the middle, the best first. Three: from outside the triangle, between two of them, so
 * the third looks out past them; two: from the side, both arms across the picture
 */
export function standoffBearings(plan: StandoffPlan): number[] {
  if (plan.spots.length === 2) {
    const a = Math.atan2(plan.spots[0].x - plan.x, plan.spots[0].z - plan.z);
    return [a + Math.PI / 2, a - Math.PI / 2];
  }
  return plan.spots.map((s) => Math.atan2(plan.x - s.x, plan.z - s.z));
}

// ---- How an emote comes in and goes

/** What a body shows: the emote it is in (a code), how far in (0..1) and the seconds since it began. Eased here, so every body does it alike */
export interface EmoteShow {
  code: number;
  w: number;
  t: number;
  turn: number;
}
export const newEmoteShow = (): EmoteShow => ({ code: 0, w: 0, t: 0, turn: 0 });
const IN = 0.13;
const OUT = 0.28;
const SWAP = 0.1;
/** A frame on, towards the emote `code` (0 none). Another one waits until the last has let go of the arms */
export function stepEmoteShow(s: EmoteShow, code: number, turn: number, dt: number): void {
  s.t += dt;
  if (code && s.code !== code && s.w <= 0) {
    s.code = code;
    s.turn = turn;
    s.t = 0;
  }
  if (code && s.code === code) {
    if (s.turn !== turn) {
      s.turn = turn;
      s.t = 0;
    }
    s.w = Math.min(1, s.w + dt / IN);
  } else {
    s.w = Math.max(0, s.w - dt / (code ? SWAP : OUT));
    if (s.w <= 0 && !code) s.code = 0;
  }
}
