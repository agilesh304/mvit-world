/**
 * MVIT Culturals: Open Mic & Hype Stage (pure: no three.js, no DOM; verify plays it). Pick an act, then 24 seconds of cues on the act's beat:
 * press as each one reaches the ring. A hit on time is Perfect, a little off is Good, too late is a Miss; a press with nothing near is a
 * Stray. Hits build a combo and the Hype meter; the crowd cheers and the stage lights pulse with every hit (HallWorld). A performance
 * passes with the Hype meter at `pass` or more at the end and at least half the cues hit. The coins are the activity's own `reward`, paid
 * once per visit when leaving with a passed act, under the activity's daily limit (progressRules `winActivity`): never here
 */
export type ActId = 'dance' | 'mimicry' | 'pitch' | 'standup';
export const ACT_IDS: readonly ActId[] = ['dance', 'mimicry', 'pitch', 'standup'];

/** Each act's beat, how many of its beats carry a cue, and its stage colour */
export const ACTS: Record<ActId, { bpm: number; density: number; tint: string; seed: number }> = {
  dance: { bpm: 118, density: 0.72, tint: '#ff3d7f', seed: 11 },
  mimicry: { bpm: 100, density: 0.7, tint: '#ffb020', seed: 23 },
  pitch: { bpm: 90, density: 0.78, tint: '#36c2ff', seed: 37 },
  standup: { bpm: 104, density: 0.66, tint: '#8cff5a', seed: 41 },
};

export const HYPE = {
  seconds: 24,
  /** first cue no earlier than this, last no later than `seconds - tail` */
  lead: 2.2,
  tail: 1.0,
  /** seconds a cue travels the lane before its moment (the overlay draws it) */
  travel: 1.7,
  /** hit windows either side of a cue's moment */
  perfect: 0.075,
  good: 0.15,
  /** no two cues closer than this: a thumb on glass can keep up */
  minGap: 0.26,
  start: 30,
  pass: 55,
  gain: { perfect: 5, good: 3, big: 3, miss: -7, stray: -3 },
  points: { perfect: 100, good: 60 },
} as const;

export interface Cue {
  t: number;
  /** a crowd moment: double points and more hype */
  big: boolean;
}
export type Grade = 'perfect' | 'good' | 'miss';

export interface HypeRun {
  act: ActId;
  cues: Cue[];
  judged: Array<Grade | null>;
  score: number;
  combo: number;
  bestCombo: number;
  hype: number;
  strays: number;
  /** the run's clock, seconds */
  t: number;
  done: boolean;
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
const dayNumber = (day: string) => [...day].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);

/** The act's cues for this day: the same for everyone on the same day, a new pattern tomorrow */
export function cuesFor(act: ActId, day: string): Cue[] {
  const a = ACTS[act];
  const rand = mulberry32(a.seed * 1009 + dayNumber(day));
  const beat = 60 / a.bpm;
  const cues: Cue[] = [];
  const push = (t: number, big: boolean) => {
    if (t > HYPE.seconds - HYPE.tail) return;
    if (cues.length && t - cues[cues.length - 1].t < HYPE.minGap) return;
    cues.push({ t: Math.round(t * 1000) / 1000, big });
  };
  for (let t = HYPE.lead; t <= HYPE.seconds - HYPE.tail; t += beat) {
    if (rand() > a.density) continue;
    push(t, cues.length % 8 === 7 || rand() < 0.06);
    // now and then an off-beat between two beats, if a thumb can make it
    if (beat / 2 >= HYPE.minGap && rand() < 0.14) push(t + beat / 2, false);
  }
  return cues;
}

export function newRun(act: ActId, day: string): HypeRun {
  const cues = cuesFor(act, day);
  return { act, cues, judged: cues.map(() => null), score: 0, combo: 0, bestCombo: 0, hype: HYPE.start, strays: 0, t: 0, done: false };
}

const clampHype = (n: number) => Math.max(0, Math.min(100, n));
const multiplier = (combo: number) => 1 + Math.min(2, Math.floor(combo / 6) * 0.5);

/** Move the clock on: cues whose window has closed are misses. Returns the cues missed just now */
export function stepRun(run: HypeRun, dt: number): number[] {
  if (run.done) return [];
  run.t = Math.min(HYPE.seconds, run.t + Math.max(0, dt));
  const missed: number[] = [];
  run.cues.forEach((c, i) => {
    if (run.judged[i] === null && run.t > c.t + HYPE.good) {
      run.judged[i] = 'miss';
      run.combo = 0;
      run.hype = clampHype(run.hype + HYPE.gain.miss);
      missed.push(i);
    }
  });
  if (run.t >= HYPE.seconds) run.done = true;
  return missed;
}

/** A press at the run's time `at` (between frames, so not always `run.t`). The nearest open cue in its window takes it */
export function press(run: HypeRun, at: number = run.t): { cue: number; grade: Grade; big: boolean } | null {
  if (run.done) return null;
  let best = -1;
  let gap = Infinity;
  run.cues.forEach((c, i) => {
    const d = Math.abs(c.t - at);
    if (run.judged[i] === null && d <= HYPE.good && d < gap) {
      best = i;
      gap = d;
    }
  });
  if (best < 0) {
    run.strays++;
    run.combo = 0;
    run.hype = clampHype(run.hype + HYPE.gain.stray);
    return null;
  }
  const cue = run.cues[best];
  const grade: Grade = gap <= HYPE.perfect ? 'perfect' : 'good';
  run.judged[best] = grade;
  run.combo++;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.score += Math.round(HYPE.points[grade] * (cue.big ? 2 : 1) * multiplier(run.combo));
  run.hype = clampHype(run.hype + HYPE.gain[grade] + (cue.big ? HYPE.gain.big : 0));
  return { cue: best, grade, big: cue.big };
}

export const hits = (run: HypeRun): number => run.judged.filter((g) => g === 'perfect' || g === 'good').length;
export const passed = (run: HypeRun): boolean => run.done && run.hype >= HYPE.pass && hits(run) * 2 >= run.cues.length;

/** The letter on the scorecard, by the share of the best score possible */
export function letter(run: HypeRun): 'S' | 'A' | 'B' | 'C' {
  let max = 0;
  let combo = 0;
  for (const c of run.cues) {
    combo++;
    max += Math.round(HYPE.points.perfect * (c.big ? 2 : 1) * multiplier(combo));
  }
  const share = max ? run.score / max : 0;
  return share >= 0.88 ? 'S' : share >= 0.7 ? 'A' : share >= 0.5 ? 'B' : 'C';
}
