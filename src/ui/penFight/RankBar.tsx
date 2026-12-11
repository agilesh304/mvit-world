import React from 'react';
import { voice } from '../../core/copy/dictionary';
import { useVibe } from '../../core/copy/VibeContext';
import { BENCH_RANKS, rankOf, rankProgress } from '../../core/data/pens';

/** Bench Rank with the way to the next title */
export const RankBar: React.FC<{ xp: number; className?: string }> = ({ xp, className = '' }) => {
  const { vibe, copy } = useVibe();
  const rank = rankOf(xp);
  const next = BENCH_RANKS[rank + 1];
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-[16px] leading-tight font-bold">{voice(BENCH_RANKS[rank].title, vibe)}</p>
        <p className="text-steel-dim text-right text-[12px] tabular-nums">{next ? copy.penFight.toNext(next.xp - xp, voice(next.title, vibe)) : copy.penFight.xp(xp).slice(1)}</p>
      </div>
      <div className="bg-slate-line mt-1.5 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-canary h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(3, rankProgress(xp) * 100)}%` }} />
      </div>
    </div>
  );
};
