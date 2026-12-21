import React, { useEffect } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { askFullscreen, fullscreenOn, showsScreenButton, syncFullscreen } from '../core/fullscreen';

/** Enter: two arrows pointing out to the corners. Exit: two arrows pointing in. Never corner brackets, which read either way */
export const SCREEN_ICON = {
  enter: 'M14 3h7v7M21 3l-7 7M10 21h-7v-7M3 21l7-7',
  exit: 'M4 14h6v6M10 14l-7 7M20 10h-6v-6M14 10l7-7',
} as const;

/**
 * ⛶ Full screen on and off, in the top HUD. Hidden where the browser cannot do it (Safari on iPhone); inside Instagram's or Facebook's
 * browser it stays and shows how to get landscape (core/fullscreen.ts `askFullscreen`, ui/ScreenHelp.tsx).
 *
 * AGENTS.md "Fullscreen & Top-Strip Invariants": the tap goes straight to `askFullscreen()` (no await, no timer before it), and the icon is
 * the document's own state (`fullscreenOn`, kept by `syncFullscreen`), read again when the button mounts
 */
export const ScreenButton: React.FC<{ className: string }> = ({ className }) => {
  const text = useCopy().screen;
  const on = useStore(fullscreenOn);
  useEffect(() => {
    syncFullscreen();
  }, []);
  if (!showsScreenButton()) return null;
  const label = on ? text.exit : text.full;
  return (
    <button
      type="button"
      data-ui-control="true"
      data-fullscreen={on ? 'exit' : 'enter'}
      onClick={(e) => {
        askFullscreen();
        e.currentTarget.blur(); // or Space would press it again
      }}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={className}
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={on ? SCREEN_ICON.exit : SCREEN_ICON.enter} />
      </svg>
    </button>
  );
};
