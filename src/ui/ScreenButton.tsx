import React from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { askFullscreen, fullscreenOn, showsScreenButton } from '../core/fullscreen';

/** ⛶ Full screen on and off, in the top HUD. Hidden where the browser cannot do it (Safari on iPhone); inside Instagram's or Facebook's
 *  browser it stays and shows how to get landscape (core/fullscreen.ts `askFullscreen`, ui/ScreenHelp.tsx) */
export const ScreenButton: React.FC<{ className: string }> = ({ className }) => {
  const text = useCopy().screen;
  const on = useStore(fullscreenOn);
  if (!showsScreenButton()) return null;
  const label = on ? text.exit : text.full;
  return (
    <button
      type="button"
      data-ui-control="true"
      onClick={(e) => {
        e.currentTarget.blur(); // or Space would press it again
        askFullscreen();
      }}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={className}
    >
      <svg width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {on ? <path d="M8 3v5H3M14 3v5h5M8 19v-5H3M14 19v-5h5" /> : <path d="M3 8V3h5M19 8V3h-5M3 14v5h5M19 14v5h-5" />}
      </svg>
    </button>
  );
};
