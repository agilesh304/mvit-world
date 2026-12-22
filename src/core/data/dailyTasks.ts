import type { PressDay } from './types';

/**
 * Today on Campus: three small things to do each day, picked from what the campus already offers. Finishing all three is what keeps the
 * daily streak and the attendance going (progressRules.ts `completeTask`), so the streak no longer waits on a new edition of the paper.
 * Pure: no storage, no scene. Every player gets the same three on the same day (a seeded pick), which gives them something to talk about.
 */
export type TaskId = 'paper' | 'gate-id' | 'dog' | 'snack' | 'sit' | 'tea-run' | 'kutty' | 'pen-win' | 'league' | 'stone';

export const TASK_IDS: readonly TaskId[] = ['paper', 'gate-id', 'dog', 'snack', 'sit', 'tea-run', 'kutty', 'pen-win', 'league', 'stone'];
/** One errand or match a day (a few minutes), the rest are quick things on the way */
export const BIG_TASKS: readonly TaskId[] = ['tea-run', 'kutty', 'pen-win', 'league', 'stone'];
export const SMALL_TASKS: readonly TaskId[] = ['gate-id', 'dog', 'snack', 'sit'];
export const TASKS_PER_DAY = 3;
/** Canteen Coins for each task, and for the whole set on top */
export const TASK_COINS = 10;
export const DAILY_BONUS = 40;

/** Activity id (activities/registry.ts) -> the task its win completes. Verify checks the ids exist */
export const TASK_FOR_ACTIVITY: Readonly<Record<string, TaskId>> = { 'tea-run': 'tea-run', 'lost-elephant': 'kutty', 'oru-kal': 'stone' };

export const isTaskId = (v: unknown): v is TaskId => TASK_IDS.includes(v as TaskId);

/** FNV-1a of the day, then mulberry32: the same day gives the same tasks (and the same first fortune, presence/chit.ts) on every device */
export function seeded(day: PressDay): () => number {
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The day's three: one errand or match, then two quick ones. On a day with a fresh edition of The MVIT Daily the paper is one of the
 * quick ones; on a day without, it is never asked for (a stale paper cannot hold the streak back)
 */
export function pickTasks(day: PressDay, paperFresh: boolean): TaskId[] {
  const rnd = seeded(day);
  const take = (pool: TaskId[]): TaskId => pool.splice(Math.floor(rnd() * pool.length), 1)[0];
  const big = take([...BIG_TASKS]);
  const small = [...SMALL_TASKS];
  const quick = paperFresh ? ['paper' as TaskId, take(small)] : [take(small), take(small)];
  return [big, ...quick];
}
