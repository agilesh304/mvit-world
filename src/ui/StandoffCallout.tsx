import React, { useMemo } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { myStandoff } from '../core/presence/emoteHere';
import { burstPoints } from './selfie/burst';

/** The shout over a standoff (presence/emotes.ts): a comic's burst that lands with a thump, and rocks while they hold it */
export const StandoffCallout: React.FC<{ text: string }> = ({ text }) => {
  // two lines (Christmas week's "Who's the / real Santa?") get a bigger burst; the class keeps the words the same size
  const tall = text.includes('\n');
  const [back, front] = useMemo(() => [1, 0.92].map((k) => burstPoints(220 * k, 104 * k).map(([x, y]) => `${(x + 110 * (1 - k)).toFixed(1)},${(y + 52 * (1 - k)).toFixed(1)}`).join(' ')), []);
  return (
    <span className={`standoff-shout${tall ? ' is-tall' : ''}`} role="status">
      <svg viewBox="0 0 220 104" aria-hidden="true">
        <polygon points={back} className="standoff-shout-back" />
        <polygon points={front} className="standoff-shout-front" />
      </svg>
      <b>{text}</b>
    </span>
  );
};

/** The button that comes up once the player's own standoff has formed: one tap, and the postcard is made */
export const StandoffSnap: React.FC<{ isTouchDevice: boolean; onSnap: () => void }> = ({ isTouchDevice, onSnap }) => {
  const t = useCopy().person.standoff;
  const on = useStore(myStandoff) !== null;
  if (!on) return null;
  return (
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
  );
};
