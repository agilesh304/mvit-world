/**
 * The Lift Carol: the lift's five floor buttons are five bells (G to 4: C, D, E, F, G), and the lights lead through the end of the Jingle Bells
 * chorus (1857, long in the public domain) one note at a time, at the player's own pace. Pure rules: verify plays it
 */
export const BELL_HZ = [523.25, 587.33, 659.25, 698.46, 783.99] as const;

/** The phrases as button numbers. Their words, note for note, are the dictionary's `carol.words` */
export const CAROL_PHRASES: ReadonlyArray<readonly number[]> = [
  [2, 2, 2],
  [2, 2, 2],
  [2, 4, 0, 1, 2],
  [3, 3, 3, 3, 3],
  [2, 2, 2, 2],
  [4, 4, 3, 1, 0],
];
export const CAROL: readonly number[] = CAROL_PHRASES.flat();

export interface CarolRun {
  /** the note that is lit: CAROL's index, or its length when the carol is over */
  at: number;
  /** notes hit at the first try */
  clean: number;
  /** this note has been missed already */
  slipped: boolean;
}
export const newCarol = (): CarolRun => ({ at: 0, clean: 0, slipped: false });
export const carolDone = (r: CarolRun): boolean => r.at >= CAROL.length;
/** The button that is lit, or null when it is over */
export const carolNext = (r: CarolRun): number | null => CAROL[r.at] ?? null;

/** A press. The lit bell moves the carol on; any other one is a slip, and the light stays where it is */
export function pressBell(r: CarolRun, bell: number): { run: CarolRun; hit: boolean } {
  const next = carolNext(r);
  if (next === null) return { run: r, hit: false };
  if (bell !== next) return { run: r.slipped ? r : { ...r, slipped: true }, hit: false };
  return { run: { at: r.at + 1, clean: r.clean + (r.slipped ? 0 : 1), slipped: false }, hit: true };
}

/** 0 to 100: the share of notes hit at the first try */
export const carolScore = (r: CarolRun): number => Math.round((100 * r.clean) / CAROL.length);
export const carolStars = (score: number): 1 | 2 | 3 => (score >= 95 ? 3 : score >= 75 ? 2 : 1);

/** Which phrase a note is in, and its place there */
export function carolPlace(at: number): { phrase: number; note: number } {
  let left = Math.min(Math.max(0, at), CAROL.length - 1);
  for (let p = 0; p < CAROL_PHRASES.length; p++) {
    if (left < CAROL_PHRASES[p].length) return { phrase: p, note: left };
    left -= CAROL_PHRASES[p].length;
  }
  return { phrase: 0, note: 0 };
}
