import { daysBetween, isPressDay } from './pressDay';
import type { ActivityRecord, MilestoneId, PlayerProgress, PressDay } from './types';

/** Headlines that make a finished briefing */
export const BRIEFING_GOAL = 3;
export const BRIEFING_COINS = 50;
export const ATTENDANCE_STEP = 5;
/** Nobody drops below the line that keeps you in the exam hall */
export const ATTENDANCE_FLOOR = 75;
export const WEEK_GOAL = 7;

export type ProgressEvent =
  | { type: 'briefing-done'; coins: number; attendance: number; streak: number }
  | { type: 'milestone'; id: MilestoneId }
  | { type: 'voted' }
  | { type: 'snack'; id: string }
  | { type: 'activity-won'; id: string; coins: number; seconds: number; best: boolean };

export interface ProgressResult {
  next: PlayerProgress;
  events: ProgressEvent[];
}

export function emptyProgress(): PlayerProgress {
  return {
    version: 1,
    coins: 0,
    attendance: ATTENDANCE_FLOOR,
    streak: { count: 0, best: 0, lastDay: null },
    today: { day: null, storyIds: [], briefingDone: false },
    briefingsDone: 0,
    pollVotes: {},
    milestones: {},
    snacks: {},
    activities: {},
  };
}

/** Days in a row, as it stands on `day`: a missed day ends the run */
export function currentStreak(p: PlayerProgress, day: PressDay): number {
  return p.streak.lastDay && daysBetween(p.streak.lastDay, day) <= 1 ? p.streak.count : 0;
}

/** Each missed day costs what one briefing earns, down to the floor */
export function currentAttendance(p: PlayerProgress, day: PressDay): number {
  if (!p.streak.lastDay) return p.attendance;
  const missed = Math.max(0, daysBetween(p.streak.lastDay, day) - 1);
  return Math.max(ATTENDANCE_FLOOR, p.attendance - missed * ATTENDANCE_STEP);
}

/** 0 to 7: place in the current week of reading */
export function weekProgress(p: PlayerProgress, day: PressDay): number {
  const n = currentStreak(p, day);
  return n === 0 ? 0 : ((n - 1) % WEEK_GOAL) + 1;
}

export const readsOn = (p: PlayerProgress, day: PressDay): string[] => (p.today.day === day ? p.today.storyIds : []);
export const briefingDoneOn = (p: PlayerProgress, day: PressDay): boolean => p.today.day === day && p.today.briefingDone;

export function readStory(p: PlayerProgress, day: PressDay, storyId: string): ProgressResult {
  const read = readsOn(p, day);
  // A clock set back must not open an old day again, or every reward could be collected twice
  if (read.includes(storyId) || (p.streak.lastDay && day < p.streak.lastDay)) return { next: p, events: [] };
  const storyIds = [...read, storyId];
  const alreadyDone = briefingDoneOn(p, day) || p.streak.lastDay === day;
  const next: PlayerProgress = { ...p, today: { day, storyIds, briefingDone: alreadyDone } };
  if (alreadyDone || storyIds.length < BRIEFING_GOAL) return { next, events: [] };

  const count = currentStreak(p, day) + 1;
  next.today.briefingDone = true;
  next.coins = p.coins + BRIEFING_COINS;
  next.attendance = Math.min(100, currentAttendance(p, day) + ATTENDANCE_STEP);
  next.streak = { count, best: Math.max(p.streak.best, count), lastDay: day };
  next.briefingsDone = p.briefingsDone + 1;
  const events: ProgressEvent[] = [{ type: 'briefing-done', coins: BRIEFING_COINS, attendance: next.attendance, streak: count }];

  const earned: Array<[MilestoneId, boolean]> = [
    ['press-badge', true],
    ['reader-glasses', count >= WEEK_GOAL],
    ['gold-lanyard', next.attendance >= 100],
  ];
  for (const [id, ok] of earned) {
    if (!ok || next.milestones[id]) continue;
    next.milestones = { ...next.milestones, [id]: day };
    events.push({ type: 'milestone', id });
  }
  return { next, events };
}

export function votePoll(p: PlayerProgress, pollId: string, optionId: string): ProgressResult {
  if (p.pollVotes[pollId]) return { next: p, events: [] };
  return { next: { ...p, pollVotes: { ...p.pollVotes, [pollId]: optionId } }, events: [{ type: 'voted' }] };
}

/** Nothing happens, and no event is sent, when the coins do not cover the price */
export function buySnack(p: PlayerProgress, snackId: string, price: number): ProgressResult {
  if (!(price > 0) || p.coins < price) return { next: p, events: [] };
  return {
    next: { ...p, coins: p.coins - price, snacks: { ...p.snacks, [snackId]: (p.snacks[snackId] ?? 0) + 1 } },
    events: [{ type: 'snack', id: snackId }],
  };
}

export interface ActivityReward {
  coins: number;
  /** Finishes that pay per day. After that it is for the best time only */
  paidPerDay: number;
}

const recordOf = (p: PlayerProgress, id: string): ActivityRecord => p.activities[id] ?? { wins: 0, bestSeconds: null, day: null, paid: 0 };

export function paidRunsLeft(p: PlayerProgress, day: PressDay, id: string, reward: ActivityReward): number {
  const r = recordOf(p, id);
  if (r.day && day < r.day) return 0; // a clock set back pays nothing
  return Math.max(0, reward.paidPerDay - (r.day === day ? r.paid : 0));
}

export function winActivity(p: PlayerProgress, day: PressDay, id: string, seconds: number, reward: ActivityReward): ProgressResult {
  const r = recordOf(p, id);
  const pays = paidRunsLeft(p, day, id, reward) > 0;
  const best = r.bestSeconds === null || seconds < r.bestSeconds;
  const record: ActivityRecord = {
    wins: r.wins + 1,
    bestSeconds: best ? seconds : r.bestSeconds,
    day: pays ? day : r.day,
    paid: pays ? (r.day === day ? r.paid : 0) + 1 : r.paid,
  };
  const coins = pays ? reward.coins : 0;
  return {
    next: { ...p, coins: p.coins + coins, activities: { ...p.activities, [id]: record } },
    events: [{ type: 'activity-won', id, coins, seconds, best: best && r.wins > 0 }],
  };
}

const MILESTONES: MilestoneId[] = ['press-badge', 'reader-glasses', 'gold-lanyard'];
const count = (v: unknown, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);

/** Turns whatever was stored, including damaged or hand-edited data, into a valid record */
export function parseProgress(raw: unknown): PlayerProgress {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, any>;
  out.coins = count(r.coins);
  out.attendance = Math.max(ATTENDANCE_FLOOR, count(r.attendance, 100));
  out.briefingsDone = count(r.briefingsDone);
  if (isPressDay(r.streak?.lastDay)) {
    out.streak = { count: count(r.streak.count), best: count(r.streak.best), lastDay: r.streak.lastDay };
  }
  if (isPressDay(r.today?.day)) {
    const ids = Array.isArray(r.today.storyIds) ? r.today.storyIds.filter((s: unknown): s is string => typeof s === 'string') : [];
    out.today = { day: r.today.day, storyIds: [...new Set<string>(ids)], briefingDone: r.today.briefingDone === true };
  }
  if (r.pollVotes && typeof r.pollVotes === 'object') {
    for (const [k, v] of Object.entries(r.pollVotes)) if (typeof v === 'string') out.pollVotes[k] = v;
  }
  // In stored order, which is the order they were earned in
  for (const [id, day] of Object.entries(r.milestones ?? {})) {
    if (MILESTONES.includes(id as MilestoneId) && isPressDay(day)) out.milestones[id as MilestoneId] = day;
  }
  for (const [id, n] of Object.entries(r.snacks ?? {})) if (count(n) > 0) out.snacks[id] = count(n);
  for (const [id, a] of Object.entries((r.activities ?? {}) as Record<string, any>)) {
    if (!a || typeof a !== 'object') continue;
    const best = a.bestSeconds;
    const dated = isPressDay(a.day);
    out.activities[id] = {
      wins: count(a.wins),
      bestSeconds: typeof best === 'number' && Number.isFinite(best) && best > 0 ? best : null,
      day: dated ? a.day : null,
      paid: dated ? count(a.paid) : 0,
    };
  }
  return out;
}
