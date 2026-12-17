import React from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { DAILY_BONUS, TASK_COINS } from '../core/data/dailyTasks';
import { tasksOn } from '../core/data/progressRules';
import type { PlayerProgress, PressDay } from '../core/data/types';
import { CoinIcon } from './ProgressCard';

/** Today on Campus (data/dailyTasks.ts): the day's three with a tick for each one done, and what finishing them pays */
export const TodayOnCampus: React.FC<{ progress: PlayerProgress; day: PressDay; className?: string }> = ({ progress, day, className = '' }) => {
  const { progress: copy } = useCopy();
  const text = copy.daily;
  const { tasks, done } = tasksOn(progress, day);
  const all = tasks.length > 0 && tasks.every((t) => done.includes(t));
  return (
    <section aria-label={text.title} className={className}>
      <h3 className="text-steel-dim mb-1.5 text-[12px] font-semibold tracking-[0.04em] uppercase">{text.title}</h3>
      {tasks.length === 0 ? (
        <p className="text-steel-dim text-[13px]">{text.none}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {tasks.map((t) => {
            const ok = done.includes(t);
            return (
              <li key={t} className="flex items-start gap-2 text-[13px] leading-snug">
                <span
                  aria-hidden="true"
                  className={`mt-[1px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${ok ? 'border-canary bg-canary text-[#1b1d20]' : 'border-slate-line'}`}
                >
                  {ok ? '✓' : ''}
                </span>
                <span className={ok ? 'text-steel-dim line-through' : ''}>{text.tasks[t]}</span>
                {!ok && (
                  <span className="text-steel-dim ml-auto inline-flex shrink-0 items-center gap-1 text-[12px]">
                    <CoinIcon size={11} />
                    {TASK_COINS}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {tasks.length > 0 && <p className="text-steel-dim mt-1.5 text-[12px] leading-snug">{all ? text.allDone : text.bonus(DAILY_BONUS)}</p>}
    </section>
  );
};
