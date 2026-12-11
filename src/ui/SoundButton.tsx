import React from 'react';
import { useStore } from '../core/activities/store';
import { muted, setMuted, sfx } from '../core/audio/sfx';
import { useCopy } from '../core/copy/VibeContext';

/** Sound on or off, for the games and the benches */
export const SoundButton: React.FC<{ className: string }> = ({ className }) => {
  const text = useCopy().sound;
  const silent = useStore(muted);
  const label = silent ? text.on : text.off;
  return (
    <button
      type="button"
      data-ui-control="true"
      onClick={(e) => {
        e.currentTarget.blur(); // or Space would press it again
        sfx.unlock();
        setMuted(!silent);
      }}
      aria-label={label}
      title={label}
      className={className}
    >
      <svg width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8.5v5h3.5L11 17.5v-13L6.5 8.5z" fill="currentColor" />
        {silent ? <path d="M14.5 8.5l5 5M19.5 8.5l-5 5" /> : <path d="M14.5 8c1.7 1.7 1.7 4.3 0 6M17 5.5c3.2 3.2 3.2 7.8 0 11" />}
      </svg>
    </button>
  );
};
