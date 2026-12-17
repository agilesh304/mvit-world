import { useCallback, useEffect, useRef, useState } from 'react';
import { newsFeed, progressRepository } from './index';
import { isPressDay, msToNextPress, pressDay } from './pressDay';
import { freshnessAt } from './freshness';
import { changeConduct, claimModelBonus, removeId, wearId, type ConductReason } from './conduct';
import type { PenId } from './pens';
import {
  briefingDoneOn, buySnack, chain, completeTask, drinkJuice, emptyProgress, ensureDaily, finishMatch, giftCoins, readStory, takePen, tirePlayer, votePoll, winActivity,
  type ActivityReward, type MatchPayout, type ProgressEvent, type ProgressResult,
} from './progressRules';
import { TASK_FOR_ACTIVITY, type TaskId } from './dailyTasks';
import { buyWear, toggleWear, type WearId } from './wardrobe';
import type { DailyPaper, MatchReport, PlayerProgress, PressDay } from './types';

/** Today's edition day. Turns over at 7:00 AM IST while the app is open. `?day=YYYY-MM-DD` fixes it for testing */
export function usePressDay(override: string | null): PressDay {
  const fixed = isPressDay(override) ? override : null;
  const [day, setDay] = useState<PressDay>(() => fixed ?? pressDay());
  useEffect(() => {
    if (fixed) return;
    let timer = 0;
    const sync = () => {
      window.clearTimeout(timer);
      setDay(pressDay());
      timer = window.setTimeout(sync, msToNextPress() + 500);
    };
    // Phones stop timers in background tabs, so look again on return
    const onVisible = () => document.visibilityState === 'visible' && sync();
    sync();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fixed]);
  return day;
}

export function useDailyPaper(day: PressDay): DailyPaper | null {
  const [paper, setPaper] = useState<DailyPaper | null>(null);
  useEffect(() => {
    let live = true;
    newsFeed.getPaper(day).then(
      (p) => live && setPaper(p),
      (e) => console.warn('The MVIT Daily could not be loaded', e)
    );
    return () => {
      live = false;
    };
  }, [day]);
  return paper;
}

export function useProgress(onEvents: (events: ProgressEvent[]) => void) {
  const [progress, setProgress] = useState<PlayerProgress>(emptyProgress);
  /** the saved record is in: rules can run */
  const [ready, setReady] = useState(false);
  const current = useRef<PlayerProgress | null>(null); // null until loaded, so a slow load can never be overwritten
  const notify = useRef(onEvents);
  notify.current = onEvents;

  useEffect(() => {
    let live = true;
    progressRepository.load().then(
      (p) => {
        if (!live) return;
        current.current = p;
        setProgress(p);
        setReady(true);
      },
      (e) => console.warn('Progress could not be loaded', e)
    );
    return () => {
      live = false;
    };
  }, []);

  /** True if the rule changed anything: a purchase without enough coins does not */
  const apply = useCallback((rule: (p: PlayerProgress) => ProgressResult): boolean => {
    if (!current.current) return false;
    const { next, events } = rule(current.current);
    if (next === current.current) return false;
    current.current = next;
    setProgress(next);
    progressRepository.save(next).catch((e) => console.warn('Progress could not be saved', e));
    if (events.length) notify.current(events);
    return true;
  }, []);

  /** A rule, then the task it completes (Today on Campus), when it changed anything */
  const withTask = useCallback(
    (rule: (p: PlayerProgress) => ProgressResult, day: PressDay, task: TaskId | null | ((next: PlayerProgress, before: PlayerProgress) => TaskId | null)) =>
      apply((p) => {
        const first = rule(p);
        const id = typeof task === 'function' ? task(first.next, p) : first.next === p ? null : task;
        return id ? chain(first, (q) => completeTask(q, day, id)) : first;
      }),
    [apply]
  );
  const markRead = useCallback(
    (day: PressDay, storyId: string) => withTask((p) => readStory(p, day, storyId), day, (next) => (briefingDoneOn(next, day) ? 'paper' : null)),
    [withTask]
  );
  const vote = useCallback((pollId: string, optionId: string) => apply((p) => votePoll(p, pollId, optionId)), [apply]);
  const buy = useCallback(
    (day: PressDay, snackId: string, price: number, freshness = 0) =>
      withTask((p) => buySnack(p, snackId, price, freshness > 0 ? { day, now: Date.now(), freshness } : undefined), day, 'snack'),
    [withTask]
  );
  const drink = useCallback((day: PressDay, freshness: number) => void apply((p) => drinkJuice(p, day, Date.now(), freshness)), [apply]);
  const tire = useCallback((day: PressDay, amount: number) => void apply((p) => tirePlayer(p, day, Date.now(), amount)), [apply]);
  const chosePen = useCallback((id: PenId) => apply((p) => takePen(p, id)), [apply]);
  const playMatch = useCallback(
    (day: PressDay, report: MatchReport): MatchPayout | null => {
      let payout: MatchPayout | null = null;
      apply((p) => {
        const done = finishMatch(p, day, report);
        payout = done.payout;
        const result = { next: done.next, events: [] };
        return report.mode === 'solo' && report.won ? chain(result, (q) => completeTask(q, day, 'pen-win')) : result;
      });
      return payout;
    },
    [apply]
  );
  const win = useCallback(
    (day: PressDay, activityId: string, seconds: number, reward: ActivityReward) =>
      withTask((p) => winActivity(p, day, activityId, seconds, reward), day, TASK_FOR_ACTIVITY[activityId] ?? null),
    [withTask]
  );
  /** true if it paid: the day's share may be used up */
  const gift = useCallback((day: PressDay, g: { id: string; coins: number; paidPerDay: number }) => apply((p) => giftCoins(p, day, g)), [apply]);
  // Campus Conduct and the ID lanyard (conduct.ts)
  // Feeding Biscuit and the ID at the gate are tasks too, booked even past the conduct reason's daily limit
  const conduct = useCallback(
    (day: PressDay, reason: ConductReason) => withTask((p) => changeConduct(p, day, reason), day, () => (reason === 'dog-fed' ? 'dog' : null)),
    [withTask]
  );
  const putOnId = useCallback(
    (day: PressDay, reason?: ConductReason) => withTask((p) => wearId(p, day, reason), day, () => (reason === 'gate-id' ? 'gate-id' : null)),
    [withTask]
  );
  const takeOffId = useCallback((day: PressDay, where: 'outside' | 'inside' | 'seen') => apply((p) => removeId(p, day, where)), [apply]);
  const modelBonus = useCallback((day: PressDay) => apply((p) => claimModelBonus(p, day)), [apply]);
  // Today on Campus: the day's set, and a task whose moment comes from the scene (taskSignals.ts)
  const ensureToday = useCallback((day: PressDay, paperFresh: boolean) => apply((p) => ensureDaily(p, day, paperFresh)), [apply]);
  const task = useCallback((day: PressDay, id: TaskId) => apply((p) => completeTask(p, day, id)), [apply]);
  // The wardrobe
  const buyWearable = useCallback((id: WearId) => apply((p) => buyWear(p, id)), [apply]);
  const toggleWearable = useCallback((id: WearId) => apply((p) => toggleWear(p, id)), [apply]);
  return {
    progress, ready, markRead, vote, buy, drink, win, gift, tire, chosePen, playMatch, conduct, putOnId, takeOffId, modelBonus,
    ensureToday, task, buyWearable, toggleWearable,
  };
}

const FRESHNESS_TICK_MS = 10_000;

/** Freshness as it recovers, in whole points */
export function useFreshness(progress: PlayerProgress, day: PressDay): number {
  const { energy } = progress;
  const [, tick] = useState(0);
  const value = Math.round(freshnessAt(energy, day, Date.now()));
  useEffect(() => {
    if (value >= 100) return;
    const id = window.setInterval(() => tick((n) => n + 1), FRESHNESS_TICK_MS);
    return () => window.clearInterval(id);
  }, [value >= 100]);
  return value;
}
