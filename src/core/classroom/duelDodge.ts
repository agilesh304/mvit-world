import type { Pose } from './classroomLayout';
import { DODGE, LECTURER_DOOR, beatOf, hitPoses, moveSeconds, newDodge, type DodgeState, type Lane, type Throw, type ThrowKind } from './rules';

/**
 * Last Bench Dodge, 1v1 (Throw vs Dodge): the rules without three.js or a network (verify plays them; dodgeDuelNet.ts carries them).
 *
 * Two halves in the classroom. **Half 1:** the one who invited (side 0) is the lecturer and throws; the other (side 1) sits at the back
 * bench and dodges. **Half 2:** the roles swap by themselves. The thrower picks the throw (chalk lob, straight chalk or the duster), the lane
 * and the power (a meter that swings: timing), within the room's rules: one lecturer, so one throw in the air's wind-up at a time; a throw
 * may not land within `landGap` of the one before (the dodger always has time to move); every throw shows its wind-up for at least a
 * reaction and a move. A thrower who sits idle for `auto` seconds gets an automatic throw, which scores nothing for them.
 *
 * Score: each dodge 1 to the dodger, each hit `hitPoints` to the thrower, and `surviveBonus` to a dodger still on the bench with lives left
 * when their half's clock runs out. Three hits (`lives`) end a half early. The winner has the higher total; a tie goes to more hits landed,
 * then more close dodges, else it is a draw. Private duels pay no coins (`coins` 0: the classroom never pays).
 *
 * The inviter's screen runs this (host): the clock, every landing and the swap. A remote dodger's poses arrive late, stamped with the host's
 * clock as the guest reckons it, so the host judges their landings `lag` later, with the pose they really held at the moment of landing.
 */
export const DUEL_DODGE = {
  intro: 3,
  half: 30,
  swap: 4,
  lives: 3,
  windup: 0.5,
  /** full power flies this share quicker */
  powerCut: 0.25,
  /** the lecturer's arm comes down after a release */
  recover: 0.45,
  /** the desk rule: landings at least this far apart */
  landGap: 0.55,
  /** an idle thrower gets an automatic throw after this long */
  auto: 2.8,
  hitPoints: 2,
  surviveBonus: 5,
  /** a remote dodger's landings are judged this late */
  lag: 0.22,
  /** the knockout (the third hit) plays this long on both screens, the half on hold, before the swap or the result */
  outHold: 1.4,
  coins: 0,
} as const;

/**
 * The thrower sees the room from the lecturer's side, looking down it at the back bench (+z), so their screen's left is the room's +x: the
 * dodger's right. The kit's buttons (and A W D) are laid out as the thrower sees them; this turns a button into the lane it throws at
 */
export const THROWER_SCREEN: Readonly<Record<'left' | 'centre' | 'right', Lane>> = { left: 'right', centre: 'centre', right: 'left' };
export const SCREEN_SIDES = ['left', 'centre', 'right'] as const;

export const DUEL_KINDS: readonly ThrowKind[] = ['lob', 'straight', 'duster'];
export const DUEL_LANES: readonly Lane[] = ['left', 'centre', 'right'];
export const DUEL_POSES: readonly Pose[] = ['up', 'left', 'right', 'duck'];
export type DuelPhase = 'intro' | 'play' | 'swap' | 'over';
export const DUEL_PHASES: readonly DuelPhase[] = ['intro', 'play', 'swap', 'over'];
export type Side = 0 | 1;

export interface DuelSide {
  dodges: number;
  hits: number;
  close: number;
  /** hits taken while dodging */
  lost: number;
  /** still on the bench, with lives left, when their dodging half ended */
  survived: boolean;
}
export interface DuelThrow extends Throw {
  /** an automatic throw (an idle thrower): scores nothing for them */
  auto: boolean;
}
export interface DuelDodge {
  seed: number;
  rng: number;
  time: number;
  phase: DuelPhase;
  half: Side;
  /** when this half's play began, and when the phase began */
  halfAt: number;
  phaseAt: number;
  sides: [DuelSide, DuelSide];
  /** the dodger's lives left this half */
  lives: number;
  throws: DuelThrow[];
  nextId: number;
  lastThrowAt: number;
  lastImpact: number;
  busyUntil: number;
  /** where the lecturer throws from (x along the podium) */
  x: number;
  /** the dodger's poses this half: when each began (host clock) */
  poses: Array<{ at: number; pose: Pose }>;
  /** how late each side's landings are judged when they dodge */
  lag: [number, number];
  /** how the last half ended */
  endedBy: 'time' | 'out' | null;
  /** the knockout under way (host clock), or -1: the half holds for `outHold`, then ends; the bench stays over until the next half */
  outAt: number;
}

export type DuelEvent =
  | { type: 'phase'; phase: DuelPhase; half: Side }
  | { type: 'throw'; throw: DuelThrow }
  | { type: 'dodge'; throw: DuelThrow; close: boolean }
  | { type: 'hit'; throw: DuelThrow; lives: number };

export const throwerOf = (half: Side): Side => half;
export const dodgerOf = (half: Side): Side => (half === 0 ? 1 : 0);

const blankSide = (): DuelSide => ({ dodges: 0, hits: 0, close: 0, lost: 0, survived: false });

export function newDuelDodge(seed: number, lag: [number, number] = [0, DUEL_DODGE.lag]): DuelDodge {
  return {
    seed,
    rng: seed >>> 0,
    time: 0,
    phase: 'intro',
    half: 0,
    halfAt: 0,
    phaseAt: 0,
    sides: [blankSide(), blankSide()],
    lives: DUEL_DODGE.lives,
    throws: [],
    nextId: 1,
    lastThrowAt: 0,
    lastImpact: -Infinity,
    busyUntil: 0,
    x: (beatOf(0, 1)[0] + beatOf(0, 1)[1]) / 2,
    poses: [{ at: 0, pose: 'up' }],
    lag,
    endedBy: null,
    outAt: -1,
  };
}

function next(s: DuelDodge): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** The end of this half's clock: no throw may land after it */
export const halfEnd = (s: DuelDodge): number => s.halfAt + DUEL_DODGE.half;
/** Seconds left on the clock of the current phase */
export function clockLeft(s: DuelDodge): number {
  if (s.phase === 'intro') return Math.max(0, DUEL_DODGE.intro - (s.time - s.phaseAt));
  if (s.phase === 'swap') return Math.max(0, DUEL_DODGE.swap - (s.time - s.phaseAt));
  if (s.phase === 'play') return Math.max(0, halfEnd(s) - s.time);
  return 0;
}

/** Where along the podium a throw at `lane` leaves from: the lecturer steps toward its side */
export function throwFrom(lane: Lane, jitter: number): number {
  const [a, b] = beatOf(0, 1);
  const mid = (a + b) / 2;
  const off = lane === 'left' ? -1 : lane === 'right' ? 1 : 0;
  return Math.min(b, Math.max(a, mid + off * (b - a) * 0.3 + (jitter - 0.5) * 0.4));
}

export type ThrowWhy = 'phase' | 'side' | 'busy' | 'desk' | 'late';
/** Why a throw is refused now, or null: not playing, not the thrower, the lecturer's arm still busy, too close to the last landing, past the clock */
export function throwBlock(s: DuelDodge, side: Side, kind: ThrowKind, power: number): ThrowWhy | null {
  if (s.phase !== 'play' || s.outAt >= 0) return 'phase';
  if (side !== throwerOf(s.half)) return 'side';
  if (s.time < s.busyUntil) return 'busy';
  const impact = s.time + DUEL_DODGE.windup + flightOf(kind, power);
  if (impact < s.lastImpact + DUEL_DODGE.landGap) return 'desk';
  if (impact > halfEnd(s)) return 'late';
  return null;
}
export const flightOf = (kind: ThrowKind, power: number): number => DODGE.flight[kind] * (1 - DUEL_DODGE.powerCut * Math.min(1, Math.max(0, power)));

/** The thrower's throw (or an automatic one): it shows at once, leaves the hand after the wind-up and lands after its flight */
export function duelThrow(s: DuelDodge, side: Side, kind: ThrowKind, lane: Lane, power: number, auto = false): DuelThrow | null {
  if (!DUEL_KINDS.includes(kind) || !DUEL_LANES.includes(lane) || !Number.isFinite(power)) return null;
  if (throwBlock(s, side, kind, power)) return null;
  const release = s.time + DUEL_DODGE.windup;
  const impact = release + flightOf(kind, power);
  s.x = throwFrom(lane, next(s));
  const t: DuelThrow = { id: s.nextId++, lecturer: 0, kind, lane, warn: s.time, release, impact, from: s.x, state: 'coming', auto };
  s.throws.push(t);
  s.lastThrowAt = s.time;
  s.lastImpact = impact;
  s.busyUntil = release + DUEL_DODGE.recover;
  return t;
}

/** The dodger's pose from `at` (host clock); `at` is kept between the last pose and now, so a pose never rewrites the past */
export function duelPose(s: DuelDodge, side: Side, pose: Pose, at: number = s.time): boolean {
  if (side !== dodgerOf(s.half) || (s.phase !== 'play' && s.phase !== 'intro') || !DUEL_POSES.includes(pose) || !Number.isFinite(at)) return false;
  const last = s.poses[s.poses.length - 1];
  if (last.pose === pose) return false;
  s.poses.push({ at: Math.min(s.time, Math.max(last.at, at, s.time - DUEL_DODGE.lag - 0.1)), pose });
  if (s.poses.length > 32) s.poses.splice(0, s.poses.length - 32);
  return true;
}

/** The body at `t` from a pose line: the move under way (from, to, 0..1) */
export function bodyAt(poses: ReadonlyArray<{ at: number; pose: Pose }>, t: number): { from: Pose; to: Pose; k: number; at: number } {
  let i = poses.length - 1;
  while (i > 0 && poses[i].at > t) i--;
  const cur = poses[i];
  const prev = i > 0 ? poses[i - 1].pose : cur.pose;
  // a move starts from where the body was: mid-move, the nearer end (as rules.ts stepDodge)
  let from = prev;
  if (i > 1) {
    const before = bodyAt(poses.slice(0, i), cur.at);
    from = before.k >= 0.5 ? before.to : before.from;
  }
  const secs = moveSeconds(from, cur.pose);
  const k = secs <= 0 ? 1 : Math.min(1, Math.max(0, (t - cur.at) / secs));
  return { from, to: cur.pose, k, at: cur.at };
}
/** Poses the body counts as in at `t` (rules.ts `occupied`) */
export function occupiedAt(poses: ReadonlyArray<{ at: number; pose: Pose }>, t: number): Pose[] {
  const b = bodyAt(poses, t);
  if (b.k >= 1 || b.from === b.to) return [b.to];
  const out = new Set<Pose>([b.from, b.to]);
  if (b.from !== 'up' && b.to !== 'up') out.add('up');
  return [...out];
}

function setPhase(s: DuelDodge, phase: DuelPhase, ev: DuelEvent[]): void {
  s.phase = phase;
  s.phaseAt = s.time;
  ev.push({ type: 'phase', phase, half: s.half });
}

function endHalf(s: DuelDodge, by: 'time' | 'out', ev: DuelEvent[]): void {
  const d = dodgerOf(s.half);
  s.sides[d].survived = by === 'time' && s.lives > 0;
  s.endedBy = by;
  s.throws = s.throws.filter((t) => t.state !== 'coming'); // whatever was in the air when the bell went counts for nobody
  setPhase(s, s.half === 0 ? 'swap' : 'over', ev);
}

/** Moves the duel on by `dt` seconds (the host's clock). Returns what happened */
export function stepDuel(s: DuelDodge, dt: number): DuelEvent[] {
  const ev: DuelEvent[] = [];
  if (!(dt > 0) || !Number.isFinite(dt) || s.phase === 'over') return ev;
  s.time += Math.min(dt, 0.25);
  if (s.phase === 'intro' && s.time - s.phaseAt >= DUEL_DODGE.intro) {
    s.halfAt = s.time;
    s.lastThrowAt = s.time;
    setPhase(s, 'play', ev);
  }
  if (s.phase === 'swap' && s.time - s.phaseAt >= DUEL_DODGE.swap) {
    s.half = 1;
    s.halfAt = s.time;
    s.lives = DUEL_DODGE.lives;
    s.throws = [];
    s.lastThrowAt = s.time;
    s.lastImpact = -Infinity;
    s.busyUntil = s.time;
    s.poses = [{ at: s.time, pose: 'up' }];
    s.endedBy = null;
    s.outAt = -1;
    setPhase(s, 'play', ev);
  }
  if (s.phase !== 'play') return ev;
  // the knockout plays out on both screens (nothing thrown or judged meanwhile), then the half ends
  if (s.outAt >= 0) {
    if (s.time - s.outAt >= DUEL_DODGE.outHold) endHalf(s, 'out', ev);
    return ev;
  }
  const thrower = throwerOf(s.half);
  const dodger = dodgerOf(s.half);
  // an idle thrower: the lecturer throws by themself (seeded, so both screens of a test agree), scoring nothing for the thrower
  if (s.time - s.lastThrowAt >= DUEL_DODGE.auto) {
    const kind = DUEL_KINDS[Math.floor(next(s) * DUEL_KINDS.length) % DUEL_KINDS.length];
    const lane = DUEL_LANES[Math.floor(next(s) * DUEL_LANES.length) % DUEL_LANES.length];
    const t = duelThrow(s, thrower, kind, lane, 0.3, true);
    if (t) ev.push({ type: 'throw', throw: t });
    else s.lastThrowAt = s.time - DUEL_DODGE.auto + 0.3; // try again in a moment
  }
  // landings, judged `lag` late for a remote dodger, with the pose held at the landing
  const lag = s.lag[dodger];
  for (const t of s.throws) {
    if (t.state !== 'coming' || s.time < t.impact + lag) continue;
    const hits = hitPoses(t.kind, t.lane);
    const caught = occupiedAt(s.poses, t.impact).some((p) => hits.includes(p));
    if (caught) {
      t.state = 'hit';
      s.lives--;
      s.sides[dodger].lost++;
      if (!t.auto) s.sides[thrower].hits++;
      ev.push({ type: 'hit', throw: t, lives: s.lives });
      if (s.lives <= 0) {
        s.outAt = s.time;
        s.throws = s.throws.filter((o) => o.state !== 'coming'); // what was still in the air counts for nobody
        return ev;
      }
    } else {
      t.state = 'dodged';
      const b = bodyAt(s.poses, t.impact);
      t.close = b.at > t.impact - DODGE.close && b.at <= t.impact && hits.includes(b.from);
      if (t.close) s.sides[dodger].close++;
      s.sides[dodger].dodges++;
      ev.push({ type: 'dodge', throw: t, close: !!t.close });
    }
  }
  if (s.throws.length > 16) s.throws = s.throws.filter((t) => t.state === 'coming' || s.time - t.impact < 1.5);
  // the bell: the clock is out and every landing before it judged
  if (s.time >= halfEnd(s) + lag && !s.throws.some((t) => t.state === 'coming')) endHalf(s, 'time', ev);
  return ev;
}

/** A side's total: dodges, hits landed (x hitPoints) and the survival bonus */
export const duelTotal = (d: DuelSide): number => d.dodges + DUEL_DODGE.hitPoints * d.hits + (d.survived ? DUEL_DODGE.surviveBonus : 0);

export interface DuelResult {
  totals: [number, number];
  /** the winning side, or null for a draw */
  winner: Side | null;
  /** what settled it */
  by: 'score' | 'hits' | 'close' | 'draw';
}
/** Who won: the higher total; a tie to more hits landed, then more close dodges; else a draw */
export function duelResult(sides: readonly [DuelSide, DuelSide]): DuelResult {
  const totals: [number, number] = [duelTotal(sides[0]), duelTotal(sides[1])];
  const pick = (a: number, b: number): Side | null => (a > b ? 0 : b > a ? 1 : null);
  let w = pick(totals[0], totals[1]);
  if (w !== null) return { totals, winner: w, by: 'score' };
  w = pick(sides[0].hits, sides[1].hits);
  if (w !== null) return { totals, winner: w, by: 'hits' };
  w = pick(sides[0].close, sides[1].close);
  if (w !== null) return { totals, winner: w, by: 'close' };
  return { totals, winner: null, by: 'draw' };
}

/**
 * The duel as Last Bench Dodge's scene draws a run (DodgeLayer): one lecturer on the podium, the throws, the dodger's body. `out` is
 * reused frame after frame
 */
export function duelView(s: DuelDodge, out: DodgeState | null, body?: { from: Pose; to: Pose; k: number; at: number }): DodgeState {
  const v = out ?? newDodge(s.seed);
  v.time = s.time;
  v.phase = 'play';
  v.score = 0;
  const l = v.lecturers[0];
  l.on = true;
  l.enterAt = 0;
  l.to = s.x;
  const coming = s.throws.find((t) => t.state === 'coming' && s.time < t.release);
  l.throwing = coming ? coming.id : -1;
  for (let i = 1; i < v.lecturers.length; i++) {
    v.lecturers[i].enterAt = Infinity;
    v.lecturers[i].x = LECTURER_DOOR[0];
  }
  v.throws = s.throws;
  const b = body ?? bodyAt(s.poses, s.time);
  v.body = { from: b.from, to: b.to, t: b.k, movedAt: b.at };
  // the knockout: the room draws a run's 'out' (the bench goes over); it stays over through the swap (or under the result) until the next half
  const knocked = s.outAt >= 0;
  v.phase = knocked ? 'out' : 'play';
  v.outAt = knocked ? s.outAt : -1;
  v.cover.until = -1;
  return v;
}
/** The lecturer walks to where they throw from, as fast as rules.ts walks them */
export function walkLecturer(v: DodgeState, dt: number): void {
  const l = v.lecturers[0];
  const d = l.to - l.x;
  const step = DODGE.walk * 1.6 * dt;
  l.x = Math.abs(d) <= step ? l.to : l.x + Math.sign(d) * step;
}
