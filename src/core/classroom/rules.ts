import { BENCH, BACK_ROW, DOOR, HEAD, LECTURER_WALK, PODIUM, deskZ, type Pose, type V3 } from './classroomLayout';

/**
 * Last Bench Dodge, the rules without three.js (shared with verify, which plays them with a perfect bot at 30 and 60 fps).
 *
 * The player sits at the back bench and has four poses: sitting up, leaning out left or right, and ducked onto the desk (classroomLayout's
 * `HEAD`). Lecturers pace the podium and throw at the back bench, each throw shown first (a wind-up and its arc on screen), then in
 * flight, then landing at the bench at its `impact` moment. Three kinds:
 *
 *   lob       underarm, high, onto the desk in the middle: hits sitting up and ducked. Lean out of it
 *   straight  flat and quick at one lane's head height (left, middle or right): hits that one upright pose. Anything else is safe; ducking
 *             under always is
 *   duster    the board duster, thrown flat and spinning, wide across all three lanes at head height: hits every upright pose. Duck under it
 *
 * Throws that land together (two or three lecturers at once, from the second wave) add up: a lob with a straight at the left lane leaves
 * only the right lean. The schedule is generated so that every landing has at least one safe pose, reachable from ANY pose that was safe
 * for the landing before it, with time to see it coming and to move. Verify does not trust that: it plays the generated waves with a bot
 * that only knows what the screen shows.
 *
 * Waves: one lecturer, then two from a score of 10, then three from 25. The Notebook Cover unlocks at 15: two charges a run, each holds a
 * notebook up for a moment and blocks whatever lands meanwhile (a chalk puff). The game never needs it. One hit ends the run.
 */

export type ThrowKind = 'lob' | 'straight' | 'duster';
export type Lane = 'left' | 'centre' | 'right';
export type Phase = 'ready' | 'play' | 'out';

/** Which poses a throw catches */
export function hitPoses(kind: ThrowKind, lane: Lane): readonly Pose[] {
  if (kind === 'lob') return ['up', 'duck'];
  if (kind === 'duster') return ['up', 'left', 'right'];
  return [lane === 'left' ? 'left' : lane === 'right' ? 'right' : 'up'];
}

/** Moving between poses: through sitting up, so up to or from it is one step, anything else (left to right, a lean to the desk) two */
export const MOVE = { step: 0.14, across: 0.2 } as const;
export const moveSeconds = (from: Pose, to: Pose): number => (from === to ? 0 : from === 'up' || to === 'up' ? MOVE.step : MOVE.across);
const MOVE_MAX = MOVE.across;

export const DODGE = {
  /** before the first landing: the lecturer turns round from the board */
  opening: 2.4,
  /** a player's reaction, seconds, on top of the move: every landing is shown at least this plus the move before it */
  react: 0.36,
  /** slack on top of a move, for a frame either way */
  margin: 0.08,
  /** landings: seconds apart at the start and at full pace, and how much they vary */
  gap: { from: 1.55, to: 0.62, spread: 0.22 },
  /** the wind-up before a throw leaves the hand (its arc shows from here), at the start and at full pace */
  windup: { from: 0.95, to: 0.5 },
  /** time in the air at the start; full pace flies at `pace` of it */
  flight: { lob: 0.82, straight: 0.44, duster: 0.64 } satisfies Record<ThrowKind, number>,
  pace: 0.8,
  /** the score where the pace is full */
  fullAt: 60,
  /** a lecturer between throws (the arm comes down), and walking, metres a second */
  recover: 0.45,
  walk: 1.15,
  /** throws planned ahead of the clock, seconds */
  horizon: 3.6,
  /** a pause when a new lecturer walks in, seconds */
  breather: 1.7,
  /** landings this close together are one moment (they count together) */
  together: 0.04,
  /** dodged in the last moment: a near miss (moved out this close to the landing) */
  close: 0.16,
} as const;

/** Lecturers on the podium by score: the waves */
export const WAVES: ReadonlyArray<{ from: number; lecturers: number }> = [
  { from: 0, lecturers: 1 },
  { from: 10, lecturers: 2 },
  { from: 25, lecturers: 3 },
];
export const waveOf = (score: number): number => WAVES.reduce((w, v, i) => (score >= v.from ? i : w), 0);
/** The duster comes out from the second wave */
export const DUSTER_FROM = 10;

export const COVER = {
  /** the score that unlocks it, and its charges a run */
  unlockAt: 15,
  charges: 2,
  /** seconds held up, and before it can be raised again */
  up: 0.55,
  again: 0.3,
} as const;

export interface Throw {
  id: number;
  lecturer: number;
  kind: ThrowKind;
  lane: Lane;
  /** the wind-up starts (the arc shows), the throw leaves the hand, it lands at the bench */
  warn: number;
  release: number;
  impact: number;
  /** where along the podium (x) it is thrown from */
  from: number;
  state: 'coming' | 'dodged' | 'blocked' | 'hit';
  /** dodged at the last moment */
  close?: boolean;
}

export interface Lecturer {
  /** x along the podium, and where they are walking to */
  x: number;
  to: number;
  /** walks in through the door from this time (a later wave); on the podium once `on` */
  enterAt: number;
  on: boolean;
  /** busy with a throw until (wind-up, throw, the arm down) */
  busyUntil: number;
  /** the throw they are winding up or have just thrown, or -1 */
  throwing: number;
}

/** The body between poses: moving from `from` to `to`, `t` 0..1 of the way (1: there) */
export interface Body {
  from: Pose;
  to: Pose;
  t: number;
  /** when the last move started */
  movedAt: number;
}

export interface DodgeState {
  seed: number;
  rng: number;
  time: number;
  phase: Phase;
  score: number;
  /** throws dodged in the last moment */
  close: number;
  wave: number;
  body: Body;
  cover: { unlocked: boolean; charges: number; until: number; readyAt: number; blocks: number };
  lecturers: Lecturer[];
  throws: Throw[];
  nextId: number;
  /** the plan: the last landing scheduled and the pose that was safe for it */
  plan: { impact: number; safe: Pose[] };
  /** the run ended: when, and by which throw */
  outAt: number;
  hitBy: number;
}

export type DodgeEvent =
  | { type: 'warn'; throw: Throw }
  | { type: 'release'; throw: Throw }
  | { type: 'dodge'; throw: Throw; close: boolean }
  | { type: 'block'; throw: Throw }
  | { type: 'hit'; throw: Throw }
  | { type: 'wave'; wave: number }
  | { type: 'unlock' }
  | { type: 'cover' }
  | { type: 'move'; to: Pose }
  | { type: 'start' };

export interface DodgeInput {
  /** the pose the player holds (a lean key, the duck key, or none: up) */
  want: Pose;
  /** the Notebook Cover was pressed this step */
  cover: boolean;
}

// ---------------------------------------------------------------- Randomness (seeded: a run can be replayed, verify plays many)
function next(s: DodgeState): number {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(s: DodgeState, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(next(s) * list.length))];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const POSES_ALL: readonly Pose[] = ['up', 'left', 'right', 'duck'];

/** The podium's beat for lecturer `i` of `n`: they keep to their own stretch */
export function beatOf(i: number, n: number): [number, number] {
  const { x0, x1 } = LECTURER_WALK;
  const w = (x1 - x0) / n;
  return [x0 + w * i + 0.15, x0 + w * (i + 1) - 0.15];
}
/** Where a lecturer comes in: the door, on the left wall near the front */
export const LECTURER_DOOR: V3 = [-3.5, PODIUM.h, DOOR.z];

export function newDodge(seed: number): DodgeState {
  const s: DodgeState = {
    seed,
    rng: seed >>> 0,
    time: 0,
    phase: 'ready',
    score: 0,
    close: 0,
    wave: 0,
    body: { from: 'up', to: 'up', t: 1, movedAt: -1 },
    cover: { unlocked: false, charges: 0, until: -1, readyAt: 0, blocks: 0 },
    lecturers: [],
    throws: [],
    nextId: 1,
    plan: { impact: DODGE.opening - DODGE.gap.from, safe: ['up'] },
    outAt: -1,
    hitBy: -1,
  };
  // the first lecturer is at the board already; the others wait outside until their wave
  for (let i = 0; i < 3; i++) {
    const [a, b] = beatOf(i, i + 1);
    s.lecturers.push({ x: i === 0 ? (a + b) / 2 : LECTURER_DOOR[0], to: (a + b) / 2, enterAt: i === 0 ? 0 : Infinity, on: i === 0, busyUntil: 0, throwing: -1 });
  }
  return s;
}

/** 0 at the start, 1 at full pace */
export const paceOf = (score: number): number => Math.min(1, score / DODGE.fullAt);

/** Poses the body counts as in right now: the one it is in, or, mid-move, both ends and sitting up between them */
export function occupied(b: Body): Pose[] {
  if (b.t >= 1) return [b.to];
  const out = new Set<Pose>([b.from, b.to]);
  if (b.from !== 'up' && b.to !== 'up') out.add('up');
  return [...out];
}

/** Poses a set of throws leaves safe */
export function safePoses(throws: readonly Pick<Throw, 'kind' | 'lane'>[]): Pose[] {
  const hit = new Set<Pose>();
  for (const t of throws) for (const p of hitPoses(t.kind, t.lane)) hit.add(p);
  return POSES_ALL.filter((p) => !hit.has(p));
}

// ---------------------------------------------------------------- The schedule
type Option = { kind: ThrowKind; lane: Lane };
const OPTIONS: readonly Option[] = [
  { kind: 'lob', lane: 'centre' },
  { kind: 'straight', lane: 'left' },
  { kind: 'straight', lane: 'centre' },
  { kind: 'straight', lane: 'right' },
  { kind: 'duster', lane: 'centre' },
];

/** How many throws land together: one lecturer one; two lecturers mostly one, sometimes two; three now and then all three */
function clusterSize(s: DodgeState, lecturers: number): number {
  if (lecturers <= 1) return 1;
  const r = next(s);
  if (lecturers === 2) return r < 0.42 ? 2 : 1;
  return r < 0.18 ? 3 : r < 0.62 ? 2 : 1;
}

/**
 * Plans the next landing: its moment, how many throws, which kinds, which lecturers. Guarantees: at least one pose is safe for it, and the
 * gap from the last landing leaves time to move there from any pose that was safe for that one; every throw shows (warn) long enough before
 * it lands for a reaction and a move. Returns false when no lecturer can throw yet (try again later)
 */
function planNext(s: DodgeState): boolean {
  const pace = paceOf(s.score);
  const wave = waveOf(s.score);
  const n = WAVES[wave].lecturers;
  const ready = [...Array(n).keys()].filter((i) => s.lecturers[i].enterAt < Infinity);
  const gapBase = lerp(DODGE.gap.from, DODGE.gap.to, pace);
  let gap = gapBase * (1 - DODGE.gap.spread / 2 + next(s) * DODGE.gap.spread);
  // never closer than a move from any safe pose to any other, plus the slack
  gap = Math.max(gap, MOVE_MAX + DODGE.margin + 0.05);
  const windup = lerp(DODGE.windup.from, DODGE.windup.to, pace);
  const flightK = lerp(1, DODGE.pace, pace);
  let impact = Math.max(s.plan.impact + gap, s.time + 0.2);

  const size = Math.min(clusterSize(s, n), ready.length);
  // the answer first, then throws that leave it safe; prefer a different pose from the last answer, so the player has to move
  const answers = POSES_ALL.filter((p) => !(s.plan.safe.length === 1 && s.plan.safe[0] === p && next(s) < 0.7));
  const answer = pick(s, answers.length ? answers : POSES_ALL);
  const allowed = OPTIONS.filter((o) => !hitPoses(o.kind, o.lane).includes(answer) && (o.kind !== 'duster' || s.score >= DUSTER_FROM));
  if (!allowed.length) return false;
  // draw distinct options; with more than one, prefer sets that leave the answer the only way out
  let chosen: Option[] = [];
  for (let tries = 0; tries < 6; tries++) {
    const pool = [...allowed];
    const set: Option[] = [];
    while (set.length < size && pool.length) set.push(pool.splice(Math.floor(next(s) * pool.length), 1)[0]);
    if (!chosen.length || safePoses(set).length < safePoses(chosen).length) chosen = set;
    if (safePoses(chosen).length === 1) break;
  }
  const safe = safePoses(chosen);
  if (!safe.length) return false; // cannot happen (all leave the answer), kept as a guard

  // each throw from a free lecturer: free at its wind-up, which starts `windup + flight` before the landing
  const lecturers = ready.map((i) => ({ i, r: next(s) })).sort((p, q) => p.r - q.r).map((p) => p.i);
  const plans: Array<{ o: Option; who: number; warn: number; release: number }> = [];
  for (const o of chosen) {
    const flight = DODGE.flight[o.kind] * flightK;
    let best = -1;
    let bestFree = Infinity;
    for (const i of lecturers) {
      if (plans.some((p) => p.who === i)) continue;
      const l = s.lecturers[i];
      const free = Math.max(l.busyUntil, l.on ? 0 : l.enterAt + Math.abs(LECTURER_DOOR[0] - l.to) / DODGE.walk + 0.6);
      if (free < bestFree) {
        bestFree = free;
        best = i;
      }
    }
    if (best < 0) break;
    // a lecturer still busy pushes the whole landing later
    impact = Math.max(impact, bestFree + windup + flight);
    plans.push({ o, who: best, warn: 0, release: 0 });
  }
  if (!plans.length) return false;
  // warnings never shorter than a reaction and a move, whatever the pace
  for (const p of plans) {
    const flight = DODGE.flight[p.o.kind] * flightK;
    p.release = impact - flight;
    p.warn = Math.min(p.release - windup, impact - (DODGE.react + MOVE_MAX + DODGE.margin));
  }
  const finalSafe = safePoses(plans.map((p) => p.o));
  for (const p of plans) {
    const l = s.lecturers[p.who];
    const [a, b] = beatOf(p.who, n);
    const from = Math.min(b, Math.max(a, l.to + (next(s) - 0.5) * 0.8));
    l.to = from;
    l.busyUntil = p.release + DODGE.recover;
    s.throws.push({ id: s.nextId++, lecturer: p.who, kind: p.o.kind, lane: p.o.lane, warn: p.warn, release: p.release, impact, from, state: 'coming' });
  }
  s.plan = { impact, safe: finalSafe };
  return true;
}

// ---------------------------------------------------------------- One step
/**
 * Moves the run on by `dt` seconds with the player's input; returns what happened (sounds, the score's pops, the knockout). After the
 * knockout the clock still runs (the tumble plays), nothing else does
 */
export function stepDodge(s: DodgeState, input: DodgeInput, dt: number): DodgeEvent[] {
  const ev: DodgeEvent[] = [];
  if (!(dt > 0) || !Number.isFinite(dt)) return ev;
  dt = Math.min(dt, 0.1);
  const was = s.time;
  s.time += dt;
  if (s.phase === 'out') return ev;
  if (s.phase === 'ready' && s.time >= 0.6) {
    s.phase = 'play';
    ev.push({ type: 'start' });
  }

  // the body: a new pose starts a move from where it is (mid-move, from the nearer end)
  const b = s.body;
  const want = POSES_ALL.includes(input.want) ? input.want : 'up';
  if (want !== b.to) {
    const from = b.t >= 0.5 ? b.to : b.from;
    s.body = { from, to: want, t: from === want ? 1 : 0, movedAt: s.time };
    ev.push({ type: 'move', to: want });
  }
  const body = s.body;
  if (body.t < 1) body.t = Math.min(1, body.t + dt / Math.max(1e-3, moveSeconds(body.from, body.to)));

  // the Notebook Cover
  if (input.cover && s.cover.unlocked && s.cover.charges > 0 && s.time >= s.cover.readyAt && s.time >= s.cover.until) {
    s.cover.charges--;
    s.cover.until = s.time + COVER.up;
    s.cover.readyAt = s.cover.until + COVER.again;
    ev.push({ type: 'cover' });
  }

  // waves: a new lecturer walks in, and the plan waits for them
  const wave = waveOf(s.score);
  if (wave > s.wave) {
    s.wave = wave;
    const n = WAVES[wave].lecturers;
    for (let i = 0; i < n; i++) {
      const l = s.lecturers[i];
      const [a, c] = beatOf(i, n);
      l.to = (a + c) / 2;
      if (l.enterAt === Infinity) l.enterAt = s.time;
    }
    s.plan.impact = Math.max(s.plan.impact, s.time + DODGE.breather);
    ev.push({ type: 'wave', wave });
  }

  // lecturers walk: in through the door, then along their stretch of the podium to where they throw from
  for (const l of s.lecturers) {
    if (s.time < l.enterAt) continue;
    const d = l.to - l.x;
    const stepX = DODGE.walk * dt;
    l.x = Math.abs(d) <= stepX ? l.to : l.x + Math.sign(d) * stepX;
    if (!l.on && Math.abs(l.x - l.to) < 0.05) l.on = true;
  }

  // plan ahead
  if (s.phase === 'play') for (let guard = 0; guard < 8 && s.plan.impact < s.time + DODGE.horizon; guard++) if (!planNext(s)) break;

  // throws: wind-up, release, landing
  for (const t of s.throws) {
    if (t.state !== 'coming') continue;
    if (was < t.warn && s.time >= t.warn) {
      s.lecturers[t.lecturer].throwing = t.id;
      ev.push({ type: 'warn', throw: t });
    }
    if (was < t.release && s.time >= t.release) ev.push({ type: 'release', throw: t });
    if (s.time >= t.impact) {
      const hits = hitPoses(t.kind, t.lane);
      const caught = occupied(s.body).some((p) => hits.includes(p));
      if (caught && s.time < s.cover.until + 1e-9 && s.cover.until > 0) {
        t.state = 'blocked';
        s.cover.blocks++;
        s.score++;
        ev.push({ type: 'block', throw: t });
      } else if (caught) {
        t.state = 'hit';
        s.phase = 'out';
        s.outAt = s.time;
        s.hitBy = t.id;
        ev.push({ type: 'hit', throw: t });
        break;
      } else {
        t.state = 'dodged';
        t.close = s.body.movedAt > t.impact - DODGE.close && hits.includes(s.body.from);
        if (t.close) s.close++;
        s.score++;
        ev.push({ type: 'dodge', throw: t, close: t.close });
      }
      if (s.lecturers[t.lecturer].throwing === t.id) s.lecturers[t.lecturer].throwing = -1;
    }
  }
  if (!s.cover.unlocked && s.score >= COVER.unlockAt) {
    s.cover.unlocked = true;
    s.cover.charges = COVER.charges;
    ev.push({ type: 'unlock' });
  }
  // forget what landed long ago (the scene draws a dodged throw flying on for a moment)
  if (s.throws.length > 24) s.throws = s.throws.filter((t) => t.state === 'coming' || s.time - t.impact < 1.5);
  return ev;
}

// ---------------------------------------------------------------- The perfect bot (verify; `?dodge=bot` for shots)
/**
 * What a player who never misses holds: only what the screen shows (throws whose wind-up has started), never the plan. The next landing's
 * safe poses; stay if already safe, else the nearest by moving time
 */
export function perfectWant(s: DodgeState): Pose {
  let first = Infinity;
  for (const t of s.throws) if (t.state === 'coming' && t.warn <= s.time) first = Math.min(first, t.impact);
  if (first === Infinity) return s.body.to;
  const now = s.throws.filter((t) => t.state === 'coming' && t.warn <= s.time && t.impact - first <= DODGE.together);
  const safe = safePoses(now);
  if (!safe.length) return s.body.to;
  if (safe.includes(s.body.to)) return s.body.to;
  return safe.reduce((a, p) => (moveSeconds(s.body.to, p) < moveSeconds(s.body.to, a) ? p : a), safe[0]);
}

// ---------------------------------------------------------------- Flight paths (the scene draws them; verify checks they stay in the room)
/** Where a throw aims at the bench: the desk's middle for a lob, the lane's head for a straight, the middle head for the duster */
export function targetOf(t: Pick<Throw, 'kind' | 'lane'>): V3 {
  if (t.kind === 'lob') return [BENCH.columns[1], BENCH.desk.top + 0.02, deskZ(BACK_ROW) + 0.05];
  if (t.kind === 'duster') return HEAD.up;
  return HEAD[t.lane === 'left' ? 'left' : t.lane === 'right' ? 'right' : 'up'];
}
/** The hand it leaves: the lecturer's right hand raised, over the podium */
export const handOf = (x: number): V3 => [x + 0.22, PODIUM.h + 1.78, LECTURER_WALK.z + 0.1];
/** How high each kind arcs over the straight line, metres at the middle */
export const ARC: Record<ThrowKind, number> = { lob: 1.05, straight: 0.12, duster: 0.32 };

/**
 * The throw's place at `u` along its flight (0 the hand, 1 the bench; past 1 it flies on behind, or bounces off the cover), into `out`
 */
export function throwAt(t: Pick<Throw, 'kind' | 'lane' | 'from'>, u: number, out: [number, number, number]): [number, number, number] {
  const a = handOf(t.from);
  const b = targetOf(t);
  const k = Math.max(0, u);
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k + ARC[t.kind] * 4 * k * (1 - k);
  out[2] = a[2] + (b[2] - a[2]) * k;
  return out;
}
