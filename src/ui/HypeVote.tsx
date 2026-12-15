import React from 'react';
import { sfx } from '../core/audio/sfx';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { castHype, hasHyped, hype, hypeCount } from '../core/data/hype';

/** "· 12 🔥" after a card's title: the votes this device knows of, live */
export const HypeCount: React.FC<{ card: string }> = ({ card }) => {
  const t = useCopy().hype;
  const votes = hypeCount(useStore(hype).book, card);
  return (
    <span className="hype-count" aria-live="polite">
      {' · '}
      {t.count(votes)}
    </span>
  );
};

/** One vote per device for something that is not built yet */
export const HypeVote: React.FC<{ card: string; story?: boolean }> = ({ card, story = false }) => {
  const t = useCopy().hype;
  const voted = hasHyped(useStore(hype), card);
  return (
    <div className="mt-2.5 flex items-center justify-between gap-3">
      <p className="hype-note">{voted ? t.counted : t.early}</p>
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
