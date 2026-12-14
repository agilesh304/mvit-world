import React, { useEffect } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { ConductReason } from '../../core/data/conduct';

export interface BannerShot {
  key: number;
  reason: ConductReason;
  delta: number;
  /** which of the reason's lines, in turn */
  turn: number;
}

/**
 * The punchy stamp when Campus Conduct moves: CAMPUS READY (+5), ATTITUDE-AH? (-10). Read from the dictionary while drawing, so it follows
 * the General/Local switch. Sits under the toasts and above the action button, never in the way of the thumbs
 */
export const ConductBanner: React.FC<{ shot: BannerShot | null; onDone: () => void }> = ({ shot, onDone }) => {
  const copy = useCopy().conduct;
  useEffect(() => {
    if (!shot) return;
    const id = window.setTimeout(onDone, 2100);
    return () => window.clearTimeout(id);
  }, [shot, onDone]);
  if (!shot) return null;
  const lines = copy.banner[shot.reason];
  const line = lines[shot.turn % lines.length];
  const good = shot.delta > 0;
  const amount = shot.delta === 0 ? '' : ` (${good ? '+' : ''}${shot.delta})`;
  // drawn inside the toast column (Toasts' children), right under the one toast: they stack, never overlap
  return (
    <div aria-live="polite" className="flex justify-center">
      <div
        key={shot.key}
        className="conduct-stamp font-display max-w-[88vw] rounded-[10px] border-[3px] px-3 py-1 text-center text-[19px] leading-tight font-extrabold tracking-[0.02em] sm:text-[24px]"
        style={{
          color: good ? '#f6d23a' : shot.delta < 0 ? '#ff6a55' : '#e8ecee',
          borderColor: 'currentColor',
          background: 'rgb(18 23 26 / 0.78)',
          textShadow: '0 2px 0 rgb(0 0 0 / 0.45)',
        }}
      >
        {line}
        <span className="text-[0.62em] font-bold whitespace-nowrap">{amount}</span>
      </div>
    </div>
  );
};
