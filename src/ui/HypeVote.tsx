import React from 'react';
import { sfx } from '../core/audio/sfx';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { castHype, hasHyped, hype, hypeCount, publicHype } from '../core/data/hype';

/** One vote per device for something that is not built yet. The count shows only once it is past the gate (data/hype.ts) */
export const HypeVote: React.FC<{ card: string; story?: boolean }> = ({ card, story = false }) => {
  const t = useCopy().hype;
  const state = useStore(hype);
  const voted = hasHyped(state, card);
  const count = publicHype(hypeCount(state.book, card));
  return (
    <div className="mt-2.5 flex items-center justify-between gap-3">
      <p className="hype-note" aria-live="polite">
        {count !== null ? t.count(count) : voted ? t.gathering : t.early}
      </p>
      <button
        type="button"
        disabled={voted}
        onClick={() => {
          if (!castHype(card)) return;
          sfx.unlock();
          sfx.tagged();
          sfx.buzz(15);
        }}
        className={`tac-cta hype-vote shrink-0 ${voted ? 'hype-voted' : ''}`}
      >
        {voted ? (story ? t.supported : t.voted) : story ? t.support : t.vote}
      </button>
    </div>
  );
};
