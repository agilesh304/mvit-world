import React from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { MAIN_BLOCK_CARD, hype, hypeCount } from '../../core/data/hype';
import type { Wing } from '../../core/data/mainBlockRooms';
import { HypeCount, HypeVote } from '../HypeVote';

interface MainBlockTeaseProps {
  /** in the lobby, at this wing's closed doors */
  wing?: Wing;
  /**
   * Into the classroom, behind the curtain (App's `enterClass`). Left out once the HUD's own action (the spot at the doors: GO TO CLASS, E or
   * a tap) is up beside the card, so the way in is never offered twice
   */
  onGo?: () => void;
}

/**
 * The Main Block's one card, wherever you meet it: at its glass doors (the lobby is open, the wings come next, and "Go to Class" stands beside it) and at the
 * closed doors of its three corridors inside. The vote and its count are the same everywhere (MAIN_BLOCK_CARD). In the outdoor HUD's dark glass, HTML only
 */
export const MainBlockTease: React.FC<MainBlockTeaseProps> = ({ wing, onGo }) => {
  const copy = useCopy();
  const t = copy.classroom.tease;
  // the votes come with the first answer of /api/votes: until then no number, never a 0 that looks as if they were gone
  const heard = hypeCount(useStore(hype).book, MAIN_BLOCK_CARD) > 0;
  return (
    <section data-ui-control="true" aria-label={t.title} className="mb-tease toast-in pointer-events-auto">
      <div className="mb-tease-card">
        <p className="mb-tease-tag">{wing ? `${copy.lobby.wing(wing)} · ${copy.lobby.lift.soon}` : t.tag}</p>
        <h2 className="mb-tease-title">
          {t.title}
          {heard && <HypeCount card={MAIN_BLOCK_CARD} />}
        </h2>
        <p className="mb-tease-body mb-tease-say">{wing ? t.wing(wing) : t.body}</p>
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
