import React, { useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { inAppHere } from '../../core/fullscreen';

const HIDDEN_KEY = 'mvit-inapp-hint';
const wasHidden = (): boolean => {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * On the title screen inside Instagram's or Facebook's own browser (core/fullscreen.ts): one small line on how to open the page in the phone's
 * own browser, where the game runs smoothly and in landscape. ✕ puts it away for good on this device; it never blocks the way in
 */
export const InAppHint: React.FC = () => {
  const t = useCopy().title;
  const [shown, setShown] = useState(() => inAppHere() && !wasHidden());
  if (!shown) return null;
  const hide = () => {
    setShown(false);
    try {
      window.localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // private browsing: it is back on the next visit
    }
  };
  return (
    <div className="title-note title-note-inapp" role="note">
      <span>{t.inApp}</span>
      <button type="button" aria-label={t.inAppHide} title={t.inAppHide} onClick={hide}>
        ✕
      </button>
    </div>
  );
};
