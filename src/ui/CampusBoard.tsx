import React from 'react';
import { listActivities } from '../core/activities/registry';
import type { ActivityPlugin } from '../core/activities/types';
import { voice } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { paidRunsLeft } from '../core/data/progressRules';
import type { PlayerProgress, PressDay } from '../core/data/types';
import { CoinIcon } from './ProgressCard';
import { Sheet } from './Sheet';

interface CampusBoardProps {
  progress: PlayerProgress;
  day: PressDay;
  /** id of the activity under way */
  running: string | null;
  onStart: (plugin: ActivityPlugin) => void;
  onClose: () => void;
}

/** Lists whatever the registry holds. Nothing in here knows about a particular errand or match */
export const CampusBoard: React.FC<CampusBoardProps> = ({ progress, day, running, onStart, onClose }) => {
  const { vibe, copy } = useVibe();
  const text = copy.board;
  return (
    <Sheet title={text.title} intro={text.intro} closeLabel={text.close} onClose={onClose}>
      <ul className="flex flex-col gap-2">
        {listActivities().map((a) => {
          const open = a.status === 'open' && a.Scene;
          const left = a.reward ? paidRunsLeft(progress, day, a.id, a.reward) : 0;
          const best = progress.activities[a.id]?.bestSeconds;
          return (
            <li key={a.id} className={`rounded-[11px] px-4 py-3 ${open ? 'newsprint' : 'bg-slate-deep/60'}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-[18px] leading-tight font-bold">{voice(a.title, vibe)}</h3>
                {!open && <span className="text-canary shrink-0 text-[12px] font-semibold">{text.soon}</span>}
              </div>
              <p className={`mt-1 text-[14px] leading-snug ${open ? 'text-[#33373a]' : 'text-steel-dim'}`}>{voice(a.pitch, vibe)}</p>
              {a.arena && <p className="mt-1 text-[13px] font-semibold">{text.teams(a.arena.teamSizes)}</p>}
              {open && (
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="text-[13px] leading-snug">
                    {a.timeLimit && <p>{text.limit(a.timeLimit)}</p>}
                    {a.reward && (
                      <p className="flex items-center gap-1.5 font-semibold">
                        {left > 0 && <CoinIcon />}
                        {left > 0 ? (a.lobby ? text.paysUpTo : text.pays)(a.reward.coins, left) : text.paidOut}
                      </p>
                    )}
                    {best != null && <p>{text.best(best)}</p>}
                  </div>
                  {a.startsAt ? (
                    <p className="max-w-[45%] shrink-0 text-right text-[13px] leading-snug font-semibold">{voice(a.startsAt, vibe)}</p>
                  ) : (
                    <button type="button" onClick={() => onStart(a)} className="action-button shrink-0 px-5 text-[15px]">
                      {running === a.id ? text.restart : text.start}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
};
