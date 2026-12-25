import React from 'react';
import { boardActivities } from '../core/activities/registry';
import type { ActivityPlugin } from '../core/activities/types';
import { voice } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { useStore } from '../core/activities/store';
import { nyPhase } from '../seasons/newYear/bridge';
import { nyLive } from '../seasons/newYear/schedule';
import { daily } from '../core/data/dailyLive';
import { paidRunsLeft } from '../core/data/progressRules';
import type { PlayerProgress, PressDay } from '../core/data/types';
import { CoinIcon } from './ProgressCard';
import { ChaiJar } from './ChaiJar';
import { HypeTotal } from './HypeTotal';
import { TodayOnCampus } from './TodayOnCampus';
import { NoticeList } from './daily/TodayCards';
import { HypeCount, HypeVote } from './HypeVote';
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
  const notices = useStore(daily)?.notices ?? [];
  return (
    <Sheet title={text.title} intro={text.intro} closeLabel={text.close} tone="slate" onClose={onClose}>
      <NoticeList notices={notices} className="mb-2.5" />
      <TodayOnCampus progress={progress} day={day} className="tac-card mb-2.5" />
      <HypeTotal />
      <ul className="tac-grid flex flex-col gap-2.5">
        {boardActivities(undefined, nyLive(useStore(nyPhase))).map((a) => {
          const open = a.status === 'open' && a.Scene;
          const left = a.reward ? paidRunsLeft(progress, day, a.id, a.reward) : 0;
          const best = progress.activities[a.id]?.bestSeconds;
          return (
            <li key={a.id} className={`tac-card ${open ? (running === a.id ? 'tac-card-hot' : '') : 'tac-card-dim'}`}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="tac-card-title">
                  {voice(a.title, vibe)}
                  {!open && <HypeCount card={a.id} />}
                </h3>
                {!open && <span className="tac-soon">{text.soon}</span>}
              </div>
              <p className="tac-card-text">{voice(a.pitch, vibe)}</p>
              {a.arena && a.arena.teamSizes.length > 0 && <p className="tac-card-text mt-1 font-semibold">{text.teams(a.arena.teamSizes)}</p>}
              {!open && <HypeVote card={a.id} />}
              {open && (
                <div className="mt-2.5 flex items-end justify-between gap-3">
                  <div className="flex min-w-0 flex-col items-start gap-1 text-[13px] leading-snug">
                    {a.timeLimit && <p className="tac-card-text">{text.limit(a.timeLimit)}</p>}
                    {a.reward && (
                      <p className="tac-reward">
                        <CoinIcon size={13} />
                        {left > 0 ? (a.lobby ? text.paysUpTo : text.pays)(a.reward.coins, left) : text.paidOut}
                      </p>
                    )}
                    {best != null && <p className="tac-reward">{text.best(best)}</p>}
                  </div>
                  {a.startsAt ? (
                    <p className="max-w-[45%] shrink-0 text-right text-[13px] leading-snug font-semibold text-[#ffd75a]">{voice(a.startsAt, vibe)}</p>
                  ) : (
                    <button type="button" onClick={() => onStart(a)} className="tac-cta shrink-0">
                      {running === a.id ? text.restart : text.start}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {/* under the sneak peeks and their votes: the maker's tip jar, last and quiet */}
      <ChaiJar className="mt-2.5" />
    </Sheet>
  );
};
