import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';

/**
 * A 1v1 League duel (core/duel) on the ground before its match: in place of the Squad Lobby, one line while the other player's room opens
 * or they come into it, and the way back. The match starts by itself once both are in (core/league/squad.ts `hostDuel`); App goes back to
 * the campus with a word if it never does
 */
export const DuelWait: React.FC<{ name: string; onLeave: () => void }> = ({ name, onLeave }) => {
  const copy = useCopy();
  return (
    <div data-ui-control="true" role="status" aria-live="polite" className="duel-wait panel pointer-events-auto">
      <span className="duel-bar-icon" aria-hidden="true">
        ⚡
      </span>
      <span className="duel-bar-text">{copy.duel.ground(name)}</span>
      <button type="button" onClick={onLeave} className="duel-bar-btn">
        {copy.duel.cancel}
      </button>
    </div>
  );
};
