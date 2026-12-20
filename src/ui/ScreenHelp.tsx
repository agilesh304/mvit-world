import React, { useEffect, useState } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { screenHelp } from '../core/fullscreen';
import { shareBase } from '../core/siteUrl';

/** The page's own link on the main site (a room invite or wish link keeps its query) */
const pageLink = (): string => (typeof window === 'undefined' ? shareBase() : `${shareBase()}${window.location.pathname}${window.location.search}`);

/** Copied through the clipboard where allowed, else the old way through a hidden field (in-app browsers often refuse the first) */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/**
 * The ⛶ button's helper line (core/fullscreen.ts `screenHelp`): inside Instagram's or Facebook's browser, how to open the page in the
 * phone's own browser for landscape, with the link a tap away; elsewhere, on a phone that stayed upright, to turn it. One line, ✕ to close;
 * where nothing can be copied the link itself is shown, selected, to copy by hand
 */
export const ScreenHelp: React.FC = () => {
  const kind = useStore(screenHelp);
  const t = useCopy().screen;
  const [copied, setCopied] = useState<'no' | 'yes' | 'fail'>('no');
  useEffect(() => {
    setCopied('no');
  }, [kind]);
  if (!kind) return null;
  const link = pageLink();
  return (
    <div className="screen-help pointer-events-auto" role="status" data-ui-control="true" onPointerDown={(e) => e.stopPropagation()}>
      <span className="screen-help-text">{kind === 'inapp' ? t.inApp : t.turn}</span>
      {kind === 'inapp' &&
        (copied === 'fail' ? (
          <input className="screen-help-link" readOnly value={link} aria-label={t.copyFail} onFocus={(e) => e.currentTarget.select()} autoFocus />
        ) : (
          <button type="button" className="screen-help-copy" onClick={() => void copyText(link).then((ok) => setCopied(ok ? 'yes' : 'fail'))}>
            {copied === 'yes' ? t.copied : t.copy}
          </button>
        ))}
      <button type="button" className="screen-help-close" aria-label={t.close} title={t.close} onClick={() => screenHelp.set(null)}>
        ✕
      </button>
    </div>
  );
};
