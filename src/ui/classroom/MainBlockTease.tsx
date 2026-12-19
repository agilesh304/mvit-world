import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { MAIN_BLOCK_CARD } from '../../core/data/hype';
import { HypeCount, HypeVote } from '../HypeVote';

interface MainBlockTeaseProps {
  /** Into the classroom, behind the curtain (App's `enterClass`) */
  onGo: () => void;
}

/**
 * At the Main Block's glass doors: the interiors are "Opening soon" (a vote for them, counted like the board's sneak peeks), and beside it
 * the one room that is open, "Go to Class". HTML only: nothing is added to the campus's geometry
 */
export const MainBlockTease: React.FC<MainBlockTeaseProps> = ({ onGo }) => {
  const t = useCopy().classroom.tease;
  return (
    <section data-ui-control="true" aria-label={t.title} className="mb-tease toast-in pointer-events-auto">
      <div className="mb-tease-card panel">
        <p className="mb-tease-tag">{t.tag}</p>
        <h2 className="font-display text-[15px] leading-tight font-extrabold">
          {t.title}
          <HypeCount card={MAIN_BLOCK_CARD} />
        </h2>
        <p className="mb-tease-body">{t.body}</p>
        <HypeVote card={MAIN_BLOCK_CARD} />
      </div>
      <button
        type="button"
        className="mb-tease-go"
        onClick={(e) => {
          e.currentTarget.blur();
          onGo();
        }}
      >
        <span aria-hidden="true" className="text-[20px] leading-none">
          🏫
        </span>
        <span>{t.go}</span>
      </button>
    </section>
  );
};
