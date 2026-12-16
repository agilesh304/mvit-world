import React from 'react';
import { sfx } from '../core/audio/sfx';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { STORY_CARD, backedStory, castHype, hasHyped, hype, hypeCount, supportStory } from '../core/data/hype';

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

/**
 * One vote per device for something that is not built yet. With `story` (a student's id) it is that student's Support Story button: it
 * remembers the student and counts in the one card for all their stories (STORY_CARD)
 */
export const HypeVote: React.FC<{ card?: string; story?: string }> = ({ card = STORY_CARD, story }) => {
  const t = useCopy().hype;
  const state = useStore(hype);
  const voted = story ? backedStory(state, story) : hasHyped(state, card);
  return (
    <div className="mt-2.5 flex items-center justify-between gap-3">
      <p className="hype-note">{voted ? t.counted : t.early}</p>
      <button
        type="button"
        disabled={voted}
        onClick={() => {
          if (!(story ? supportStory(story) : castHype(card))) return;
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
