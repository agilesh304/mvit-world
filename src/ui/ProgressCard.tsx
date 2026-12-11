import React from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { BRIEFING_GOAL, WEEK_GOAL, currentAttendance, currentStreak, readsOn, weekProgress } from '../core/data/progressRules';
import type { MilestoneId, PlayerProgress, PressDay } from '../core/data/types';

export const CoinIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7" fill="#f0c51c" />
    <circle cx="8" cy="8" r="4.6" fill="none" stroke="#8a6a06" strokeWidth="1.4" />
  </svg>
);

/** Coins, streak and milestones, shown on the profile card */
export const ProgressCard: React.FC<{ progress: PlayerProgress; day: PressDay }> = ({ progress, day }) => {
  const copy = useCopy().progress;
  const streak = copy.streak(currentStreak(progress, day), currentAttendance(progress, day));
  const week = weekProgress(progress, day);
  const rows: Array<[string, React.ReactNode]> = [
    [copy.coins, <span className="inline-flex items-center gap-1.5"><CoinIcon />{progress.coins}</span>],
    [streak.label, streak.value],
    [copy.today, copy.todayValue(Math.min(BRIEFING_GOAL, readsOn(progress, day).length), BRIEFING_GOAL)],
    [copy.week, copy.weekValue(week, WEEK_GOAL)],
  ];
  const earned = Object.keys(progress.milestones) as MilestoneId[];
  return (
    <section aria-label={copy.title} className="bg-slate-deep/60 border-slate-line mt-4 rounded-[11px] border px-3.5 py-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-steel-dim text-[12px]">{label}</dt>
            <dd className="font-display text-[17px] leading-tight font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2.5 flex gap-1" aria-hidden="true">
        {Array.from({ length: WEEK_GOAL }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < week ? 'bg-canary' : 'bg-slate-line'}`} />
        ))}
      </div>
      {earned.length > 0 && <p className="text-steel-dim mt-2.5 text-[13px]">{earned.map((id) => copy.milestones[id]).join(', ')}</p>}
    </section>
  );
};
