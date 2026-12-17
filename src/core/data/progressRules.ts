import { emptyConduct, parseConduct, type ConductReason } from './conduct';
import { changeFreshness, freshEnergy } from './freshness';
import { PENS, isPen, penById, rankOf, type PenId } from './pens';
import { DAILY_BONUS, TASK_COINS, isTaskId, pickTasks, type TaskId } from './dailyTasks';
import { daysBetween, isPressDay } from './pressDay';
import type { ActivityRecord, MatchReport, MilestoneId, PlayerProgress, PressDay } from './types';
import { emptyWardrobe, parseWardrobe, type WearId } from './wardrobe';

/** Headlines that make a finished briefing */
export const BRIEFING_GOAL = 3;
export const BRIEFING_COINS = 50;
export const ATTENDANCE_STEP = 5;
/** Nobody drops below the line that keeps you in the exam hall */
export const ATTENDANCE_FLOOR = 75;
export const WEEK_GOAL = 7;

export type ProgressEvent =
  | { type: 'briefing-done'; coins: number }
  /** one of Today on Campus done; `left` still to do */
  | { type: 'task-done'; id: TaskId; coins: number; left: number }
  /** all of Today on Campus done: the streak and the attendance move */
  | { type: 'daily-done'; coins: number; attendance: number; streak: number }
  | { type: 'wear'; id: WearId }
  | { type: 'milestone'; id: MilestoneId }
  | { type: 'voted' }
  | { type: 'snack'; id: string }
  | { type: 'pen'; id: PenId }
  | { type: 'activity-won'; id: string; coins: number; seconds: number; best: boolean }
  /** Campus Conduct moved: shown as a banner, not a toast */
  | { type: 'conduct'; reason: ConductReason; delta: number; score: number }
  | { type: 'conduct-bonus'; coins: number };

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
    energy: freshEnergy(),
    bench: { xp: 0, matches: 0, wins: 0, streak: 0, bestStreak: 0, pens: [], pen: 'ballpoint' },
    conduct: emptyConduct(),
    daily: { day: null, tasks: [], done: [] },
    wardrobe: emptyWardrobe(),
  };
}

/** One rule after another, their events in order */
export function chain(first: ProgressResult, then: (p: PlayerProgress) => ProgressResult): ProgressResult {
  const second = then(first.next);
  return second.next === first.next ? first : { next: second.next, events: [...first.events, ...second.events] };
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

/**
 * Three headlines make the morning briefing: coins and the press badge. The streak and the attendance belong to Today on Campus
 * (`completeTask`), where the paper is one of the day's tasks whenever there is a fresh edition
 */
export function readStory(p: PlayerProgress, day: PressDay, storyId: string): ProgressResult {
  const read = readsOn(p, day);
  // A clock set back must not open an old day again, or every reward could be collected twice
  if (read.includes(storyId) || (p.streak.lastDay && day < p.streak.lastDay) || (p.daily.day && day < p.daily.day)) return { next: p, events: [] };
  const storyIds = [...read, storyId];
  const alreadyDone = briefingDoneOn(p, day);
  const next: PlayerProgress = { ...p, today: { day, storyIds, briefingDone: alreadyDone } };
  if (alreadyDone || storyIds.length < BRIEFING_GOAL) return { next, events: [] };

  next.today.briefingDone = true;
  next.coins = p.coins + BRIEFING_COINS;
  next.briefingsDone = p.briefingsDone + 1;
  const events: ProgressEvent[] = [{ type: 'briefing-done', coins: BRIEFING_COINS }];
  if (!next.milestones['press-badge']) {
    next.milestones = { ...next.milestones, 'press-badge': day };
    events.push({ type: 'milestone', id: 'press-badge' });
  }
  return { next, events };
}

// ---------------------------------------------------------------- Today on Campus
/** The day's tasks, picked once (the first time the app knows whether today's paper is fresh) and kept for the rest of the day */
export function ensureDaily(p: PlayerProgress, day: PressDay, paperFresh: boolean): ProgressResult {
  if (p.daily.day === day || (p.daily.day && day < p.daily.day)) return { next: p, events: [] };
  return { next: { ...p, daily: { day, tasks: pickTasks(day, paperFresh), done: [] } }, events: [] };
}

export const tasksOn = (p: PlayerProgress, day: PressDay): { tasks: TaskId[]; done: TaskId[] } =>
  p.daily.day === day ? { tasks: p.daily.tasks.filter(isTaskId), done: p.daily.done.filter(isTaskId) } : { tasks: [], done: [] };

/**
 * A task done: its coins, and with the last of the day's set the bonus, a day on the streak, attendance and the streak's milestones.
 * Not one of today's, done already, or before the day's tasks are picked: nothing changes and no event is sent
 */
export function completeTask(p: PlayerProgress, day: PressDay, id: TaskId): ProgressResult {
  const { tasks, done } = tasksOn(p, day);
  if (!tasks.includes(id) || done.includes(id)) return { next: p, events: [] };
  const nowDone = [...done, id];
  const left = tasks.filter((t) => !nowDone.includes(t)).length;
  const next: PlayerProgress = { ...p, coins: p.coins + TASK_COINS, daily: { ...p.daily, done: nowDone } };
  const events: ProgressEvent[] = [{ type: 'task-done', id, coins: TASK_COINS, left }];
  if (left > 0 || p.streak.lastDay === day) return { next, events };

  const count = currentStreak(p, day) + 1;
  next.coins += DAILY_BONUS;
  next.attendance = Math.min(100, currentAttendance(p, day) + ATTENDANCE_STEP);
  next.streak = { count, best: Math.max(p.streak.best, count), lastDay: day };
  events.push({ type: 'daily-done', coins: DAILY_BONUS, attendance: next.attendance, streak: count });
  const earned: Array<[MilestoneId, boolean]> = [
    ['reader-glasses', count >= WEEK_GOAL],
    ['gold-lanyard', next.attendance >= 100],
  ];
  for (const [mid, ok] of earned) {
    if (!ok || next.milestones[mid]) continue;
    next.milestones = { ...next.milestones, [mid]: day };
    events.push({ type: 'milestone', id: mid });
  }
  return { next, events };
}

export function votePoll(p: PlayerProgress, pollId: string, optionId: string): ProgressResult {
  if (p.pollVotes[pollId]) return { next: p, events: [] };
  return { next: { ...p, pollVotes: { ...p.pollVotes, [pollId]: optionId } }, events: [{ type: 'voted' }] };
}

/** Nothing happens, and no event is sent, when the coins do not cover the price. A juice also brings freshness back */
export function buySnack(p: PlayerProgress, snackId: string, price: number, juice?: { day: PressDay; now: number; freshness: number }): ProgressResult {
  if (!(price > 0) || p.coins < price) return { next: p, events: [] };
  return {
    next: {
      ...p,
      coins: p.coins - price,
      snacks: { ...p.snacks, [snackId]: (p.snacks[snackId] ?? 0) + 1 },
      energy: juice ? changeFreshness(p.energy, juice.day, juice.now, juice.freshness) : p.energy,
    },
    events: [{ type: 'snack', id: snackId }],
  };
}

/** A juice drunk from the hand (canteen/carry.ts): the freshness it brings back. Bought earlier, so no coins and no event */
export function drinkJuice(p: PlayerProgress, day: PressDay, now: number, freshness: number): ProgressResult {
  if (!(freshness > 0)) return { next: p, events: [] };
  return { next: { ...p, energy: changeFreshness(p.energy, day, now, freshness) }, events: [] };
}

export interface ActivityReward {
  coins: number;
  /** Finishes that pay per day. After that it is for the best time only */
  paidPerDay: number;
  /** Earned with the first win, once, paid or not */
  milestone?: MilestoneId;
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
  const events: ProgressEvent[] = [{ type: 'activity-won', id, coins, seconds, best: best && r.wins > 0 }];
  const earns = reward.milestone && !p.milestones[reward.milestone] ? reward.milestone : null;
  if (earns) events.push({ type: 'milestone', id: earns });
  return {
    next: { ...p, coins: p.coins + coins, activities: { ...p.activities, [id]: record }, milestones: earns ? { ...p.milestones, [earns]: day } : p.milestones },
    events,
  };
}

/** A small gift of coins, so many times a day (the wish star, a caught treasure). Nothing changes once the day's share is given */
export function giftCoins(p: PlayerProgress, day: PressDay, gift: { id: string; coins: number; paidPerDay: number }): ProgressResult {
  if (paidRunsLeft(p, day, gift.id, gift) <= 0) return { next: p, events: [] };
  const r = recordOf(p, gift.id);
  const record: ActivityRecord = { wins: r.wins + 1, bestSeconds: null, day, paid: (r.day === day ? r.paid : 0) + 1 };
  return { next: { ...p, coins: p.coins + gift.coins, activities: { ...p.activities, [gift.id]: record } }, events: [] };
}

/** Playing costs freshness. Any game calls this through `tire()` of its scene, a little at a time */
export function tirePlayer(p: PlayerProgress, day: PressDay, now: number, amount: number): ProgressResult {
  return amount > 0 ? { next: { ...p, energy: changeFreshness(p.energy, day, now, -amount) }, events: [] } : { next: p, events: [] };
}

// ---------------------------------------------------------------- Pen Fight
export const PEN_FIGHT_ID = 'pen-fight';
/** Wins against a bot that pay coins per day. Experience is always paid */
export const PAID_WINS_PER_DAY = 5;
const MATCH_PAY: Record<string, { coins: number; win: number; loss: number }> = {
  fresher: { coins: 10, win: 30, loss: 12 },
  hostel: { coins: 20, win: 50, loss: 20 },
  legend: { coins: 35, win: 80, loss: 30 },
};
/** Two friends on one phone: a little experience for the owner, whoever won, and no coins */
const DUO_XP = 15;
export const STYLE_XP = { sweep: 15, comeback: 10, edge: 8 };
const MOST_EDGE_SAVES = 2;
export const MAX_MATCH_COINS = Math.max(...Object.values(MATCH_PAY).map((m) => m.coins));

export interface MatchPayout {
  coins: number;
  /** everything together */
  xp: number;
  /** the part of `xp` that was earned by style */
  bonus: Array<{ id: keyof typeof STYLE_XP; xp: number }>;
  /** index in BENCH_RANKS, before and after */
  rankBefore: number;
  rank: number;
  streak: number;
}

/** Pays a finished match. Losing pays too, so a hard rival is always worth another try */
export function finishMatch(p: PlayerProgress, day: PressDay, report: MatchReport): { next: PlayerProgress; payout: MatchPayout } {
  const pay = MATCH_PAY[report.tier] ?? MATCH_PAY.fresher;
  const solo = report.mode === 'solo';
  const won = solo && report.won;
  const bonus: MatchPayout['bonus'] = [];
  if (won && report.score[1] === 0) bonus.push({ id: 'sweep', xp: STYLE_XP.sweep });
  if (won && report.score[1] > 0) bonus.push({ id: 'comeback', xp: STYLE_XP.comeback });
  const saves = solo ? Math.min(MOST_EDGE_SAVES, Math.max(0, Math.floor(report.edgeSaves) || 0)) : 0;
  if (saves) bonus.push({ id: 'edge', xp: saves * STYLE_XP.edge });
  const xp = (solo ? (won ? pay.win : pay.loss) : DUO_XP) + bonus.reduce((n, b) => n + b.xp, 0);

  const record = recordOf(p, PEN_FIGHT_ID);
  const pays = won && paidRunsLeft(p, day, PEN_FIGHT_ID, { coins: pay.coins, paidPerDay: PAID_WINS_PER_DAY }) > 0;
  const coins = pays ? pay.coins : 0;
  const streak = solo ? (won ? p.bench.streak + 1 : 0) : p.bench.streak;
  const bench = {
    ...p.bench,
    xp: p.bench.xp + xp,
    matches: p.bench.matches + 1,
    wins: p.bench.wins + (won ? 1 : 0),
    streak,
    bestStreak: Math.max(p.bench.bestStreak, streak),
  };
  const activities = won
    ? { ...p.activities, [PEN_FIGHT_ID]: { wins: record.wins + 1, bestSeconds: null, day: pays ? day : record.day, paid: pays ? (record.day === day ? record.paid : 0) + 1 : record.paid } }
    : p.activities;
  return { next: { ...p, coins: p.coins + coins, bench, activities }, payout: { coins, xp, bonus, rankBefore: rankOf(p.bench.xp), rank: rankOf(bench.xp), streak } };
}

/** Bought, free, or given away by rank */
export const ownsPen = (p: PlayerProgress, id: PenId): boolean => {
  const pen = penById(id);
  return pen.price === 0 || p.bench.pens.includes(id) || rankOf(p.bench.xp) >= pen.rank;
};
/** The pen in hand, or the starter if the saved one is not owned */
export const penInHand = (p: PlayerProgress): PenId => (isPen(p.bench.pen) && ownsPen(p, p.bench.pen) ? p.bench.pen : 'ballpoint');

/** Takes a pen in hand, and buys it first if need be */
export function takePen(p: PlayerProgress, id: PenId): ProgressResult {
  const pen = PENS.find((x) => x.id === id);
  if (!pen) return { next: p, events: [] };
  if (ownsPen(p, id)) return penInHand(p) === id ? { next: p, events: [] } : { next: { ...p, bench: { ...p.bench, pen: id } }, events: [] };
  if (p.coins < pen.price) return { next: p, events: [] };
  return { next: { ...p, coins: p.coins - pen.price, bench: { ...p.bench, pens: [...p.bench.pens, id], pen: id } }, events: [{ type: 'pen', id }] };
}

const MILESTONES: MilestoneId[] = ['press-badge', 'reader-glasses', 'gold-lanyard', 'car-key'];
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
  const { energy, bench } = r;
  if (isPressDay(energy?.day) && typeof energy.level === 'number' && Number.isFinite(energy.level)) {
    out.energy = { level: Math.min(100, Math.max(0, energy.level)), at: count(energy.at, 1e14), day: energy.day };
  }
  if (bench && typeof bench === 'object') {
    out.bench = {
      xp: count(bench.xp),
      matches: count(bench.matches),
      wins: count(bench.wins),
      streak: count(bench.streak),
      bestStreak: count(bench.bestStreak),
      pens: Array.isArray(bench.pens) ? [...new Set<string>(bench.pens.filter(isPen))] : [],
      pen: 'ballpoint',
    };
    if (isPen(bench.pen) && ownsPen(out, bench.pen)) out.bench.pen = bench.pen;
  }
  out.conduct = parseConduct(r.conduct);
  if (isPressDay(r.daily?.day)) {
    const ids = (v: unknown): TaskId[] => (Array.isArray(v) ? [...new Set(v.filter(isTaskId))] : []);
    const tasks = ids(r.daily.tasks);
    out.daily = { day: r.daily.day, tasks, done: ids(r.daily.done).filter((t) => tasks.includes(t)) };
  }
  out.wardrobe = parseWardrobe(r.wardrobe);
  return out;
}
