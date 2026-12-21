/**
 * Gully Cricket: Super Over (pure: no three.js, no DOM; verify plays it). Six balls, two wickets, a target set for the day. Each ball takes
 * its time down the strip; swing as it reaches the crease. A ground shot is safe: a four at best, never caught. A loft can clear the rope
 * for six, but a mistimed one is caught. Too early or too late, or no swing at all, and a ball on the stumps bowls you. Reach the target
 * before the balls or the wickets run out. The coins are the activity's own `reward`, paid when leaving with a win (progressRules)
 */
export type Shot = 'ground' | 'loft';
export type Kind = 'pace' | 'medium' | 'spin' | 'yorker';

/** Seconds from release to the crease, the timing windows' scale, and how often it is on the stumps */
export const DELIVERY: Record<Kind, { travel: number; window: number; onStumps: number }> = {
  pace: { travel: 0.8, window: 0.85, onStumps: 0.5 },
  medium: { travel: 1.0, window: 1, onStumps: 0.45 },
  spin: { travel: 1.25, window: 1.15, onStumps: 0.55 },
  yorker: { travel: 0.88, window: 0.75, onStumps: 1 },
};

export const OVER = {
  balls: 6,
  wickets: 2,
  /** the target's range, runs */
  target: [13, 18] as [number, number],
  /** seconds from "ready" to the release, and from a ball's end to the next "ready" */
  runUp: 1.1,
  after: 1.4,
  /** a ball with no swing is called this long after it reaches the crease */
  through: 0.3,
} as const;

/** Timing windows, seconds either side of the ball's arrival (scaled by the delivery's `window`) */
export const WINDOWS = {
  ground: [
    [0.05, 4],
    [0.1, 2],
    [0.16, 1],
  ] as ReadonlyArray<readonly [number, 1 | 2 | 4]>,
  loft: { six: 0.045, four: 0.09, caught: 0.14 },
} as const;

export interface Ball {
  kind: Kind;
  onStumps: boolean;
  /** sideways drift for the picture: -1..1 */
  line: number;
}
export type OutcomeLabel = 'six' | 'four' | 'two' | 'one' | 'dot' | 'bowled' | 'caught';
export interface Outcome {
  runs: 0 | 1 | 2 | 4 | 6;
  out: boolean;
  label: OutcomeLabel;
  shot: Shot | null;
}

export interface SuperOver {
  target: number;
  balls: Ball[];
  /** the ball being bowled (or just bowled) */
  ball: number;
  runs: number;
  wickets: number;
  results: Outcome[];
  phase: 'ready' | 'bowling' | 'result' | 'done';
  /** seconds into the phase */
  t: number;
  /** the swing on this ball, if any: the shot and its time from release */
  swing: { shot: Shot; at: number } | null;
}

function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dayNumber = (day: string) => [...day].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 13);

const KINDS: readonly Kind[] = ['pace', 'medium', 'spin', 'yorker'];

/** The day's over: the same six balls and target for everyone today (and for every replay today), new ones tomorrow */
export function overFor(day: string): { target: number; balls: Ball[] } {
  const rand = mulberry32(dayNumber(day) * 7919 + 3);
  const [lo, hi] = OVER.target;
  const target = lo + Math.floor(rand() * (hi - lo + 1));
  const balls: Ball[] = [];
  for (let i = 0; i < OVER.balls; i++) {
    // at most one yorker, and never first ball
    let kind = KINDS[Math.floor(rand() * KINDS.length)];
    if (kind === 'yorker' && (i === 0 || balls.some((b) => b.kind === 'yorker'))) kind = 'medium';
    balls.push({ kind, onStumps: kind === 'yorker' || rand() < DELIVERY[kind].onStumps, line: Math.round((rand() * 2 - 1) * 100) / 100 });
  }
  return { target, balls };
}

export function newOver(day: string): SuperOver {
  const { target, balls } = overFor(day);
  return { target, balls, ball: 0, runs: 0, wickets: 0, results: [], phase: 'ready', t: 0, swing: null };
}

const LABEL: Record<0 | 1 | 2 | 4 | 6, OutcomeLabel> = { 0: 'dot', 1: 'one', 2: 'two', 4: 'four', 6: 'six' };

/** What a ball comes to: the shot (or none) and its timing error in seconds (the swing's time minus the ball's arrival) */
export function judge(ball: Ball, shot: Shot | null, err: number): Outcome {
  const w = DELIVERY[ball.kind].window;
  const e = Math.abs(err);
  const beaten = (): Outcome => (ball.onStumps ? { runs: 0, out: true, label: 'bowled', shot } : { runs: 0, out: false, label: 'dot', shot });
  if (shot === null) return beaten();
  if (shot === 'ground') {
    for (const [win, runs] of WINDOWS.ground) if (e <= win * w) return { runs, out: false, label: LABEL[runs], shot };
    return beaten();
  }
  const L = WINDOWS.loft;
  if (e <= L.six * w) return { runs: 6, out: false, label: 'six', shot };
  if (e <= L.four * w) return { runs: 4, out: false, label: 'four', shot };
  if (e <= L.caught * w) return { runs: 0, out: true, label: 'caught', shot };
  return beaten();
}

const settle = (o: SuperOver, out: Outcome) => {
  o.results.push(out);
  o.runs += out.runs;
  if (out.out) o.wickets++;
  o.phase = 'result';
  o.t = 0;
};

/** A swing, `at` seconds after the release (between frames, so not always `o.t`). Only one per ball, only while it is coming */
export function swing(o: SuperOver, shot: Shot, at: number = o.t): Outcome | null {
  if (o.phase !== 'bowling' || o.swing) return null;
  const ball = o.balls[o.ball];
  o.swing = { shot, at };
  const out = judge(ball, shot, at - DELIVERY[ball.kind].travel);
  settle(o, out);
  return out;
}

/** Move the clock on. Returns the outcome of a ball left alone, the moment it is called */
export function stepOver(o: SuperOver, dt: number): Outcome | null {
  if (o.phase === 'done') return null;
  o.t += Math.max(0, dt);
  if (o.phase === 'ready' && o.t >= OVER.runUp) {
    o.phase = 'bowling';
    o.t = 0;
    o.swing = null;
    return null;
  }
  if (o.phase === 'bowling') {
    const ball = o.balls[o.ball];
    if (o.t >= DELIVERY[ball.kind].travel + OVER.through) {
      const out = judge(ball, null, Infinity);
      settle(o, out);
      return out;
    }
    return null;
  }
  if (o.phase === 'result' && o.t >= OVER.after) {
    o.ball++;
    o.t = 0;
    o.phase = won(o) || o.wickets >= OVER.wickets || o.ball >= OVER.balls ? 'done' : 'ready';
  }
  return null;
}

export const won = (o: SuperOver): boolean => o.runs >= o.target;
export const ballsLeft = (o: SuperOver): number => OVER.balls - o.results.length;
