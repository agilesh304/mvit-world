import React from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { StandoffCallout } from '../StandoffCallout';

/**
 * Three glasses have met (seasons/newYear/cheers.ts): the shout in a comic's burst for a moment, and one tap for the group postcard, in the
 * pointing standoff's own look. HTML, so no draw call
 */
export const CheersMoment: React.FC<{ shout: boolean; isTouchDevice: boolean; onSnap: () => void }> = ({ shout, isTouchDevice, onSnap }) => {
  const t = useCopy().chaiCheers;
  return (
    <>
      {shout && (
        <div className="cheers-shout">
          <StandoffCallout text={t.shout} />
        </div>
      )}
      <button
        type="button"
        data-ui-control="true"
        className="standoff-snap pointer-events-auto"
        onClick={(e) => {
          e.currentTarget.blur(); // or Space would press it again instead of jumping
          onSnap();
        }}
      >
        <span aria-hidden="true">📸</span>
        {t.snap}
        {!isTouchDevice && <kbd className="key">P</kbd>}
      </button>
    </>
  );
};
