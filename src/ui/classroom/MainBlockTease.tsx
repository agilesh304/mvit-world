import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { MAIN_BLOCK_CARD } from '../../core/data/hype';
import { HypeCount, HypeVote } from '../HypeVote';

interface MainBlockTeaseProps {
  /**
   * Into the classroom, behind the curtain (App's `enterClass`). Left out once the HUD's own action (the spot at the doors: GO TO CLASS, E or
   * a tap) is up beside the card, so the way in is never offered twice
   */
  onGo?: () => void;
}

/**
 * At the Main Block's glass doors: the interiors are "Opening soon" (a vote for them, counted like the board's sneak peeks), and beside it
 * the one room that is open, "Go to Class", in the outdoor HUD's dark glass with its crimson action. HTML only: nothing is added to the campus's geometry
 */
export const MainBlockTease: React.FC<MainBlockTeaseProps> = ({ onGo }) => {
  const t = useCopy().classroom.tease;
  return (
    <section data-ui-control="true" aria-label={t.title} className="mb-tease toast-in pointer-events-auto">
      <div className="mb-tease-card">
        <p className="mb-tease-tag">{t.tag}</p>
        <h2 className="mb-tease-title">
          {t.title}
          <HypeCount card={MAIN_BLOCK_CARD} />
        </h2>
        <p className="mb-tease-body">{t.body}</p>
        <HypeVote card={MAIN_BLOCK_CARD} />
      </div>
      {onGo && (
        <button
          type="button"
          className="mb-tease-go"
          onClick={(e) => {
            e.currentTarget.blur();
            onGo();
          }}
        >
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9.5 11 4l8 5.5M5 9v9h12V9M9 18v-5h4v5" />
          </svg>
          <span>{t.go}</span>
        </button>
      )}
    </section>
  );
};
