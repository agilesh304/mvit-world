import React, { useCallback, useEffect, useRef } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { Ctx } from '../shareImage';
import { CardPreview } from './CardPreview';
import { clockText, drawNoDues, shareNoDues, type NoDues } from './nyCards';
import { nyLinkBase } from './TomorrowWindow';
import { useShare } from './useShare';

/** The "No Dues" certificate, once the five slips are shredded (core/activities/arrears.ts): the time, the best one, and out to a Story */
export const NoDuesWindow: React.FC<{ dues: NoDues; best?: number; isTouchDevice: boolean; onAgain?: () => void; onClose: () => void }> = ({ dues, best, isTouchDevice, onAgain, onClose }) => {
  const copy = useCopy();
  const t = copy.arrears;
  const n = t.certificate;
  const share = useShare(t.share, t.saved);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const draw = useCallback((ctx: Ctx) => drawNoDues(ctx, dues, copy), [dues, copy]);
  return (
    <div data-ui-control="true" className="parcel-backdrop pointer-events-auto" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={n.title(dues.year)} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="parcel-card press-card sheet-in">
        <header className="parcel-head">
          <h2>📜 {n.title(dues.year)}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="chit-close">
            ✕
          </button>
        </header>
        <div className="press-row">
          <CardPreview label={n.title(dues.year)} draw={draw} />
          <div className="press-side">
            <p className="press-headline">{n.time(clockText(dues.seconds))}</p>
            <p className="press-note">
              {n.caught(dues.caught)}
              {best !== undefined && ` · ${n.best(clockText(best))}`}
            </p>
            <button type="button" aria-busy={share.busy} aria-live="polite" className="tac-cta w-full" onClick={() => void share.run(() => shareNoDues(dues, nyLinkBase(), copy, isTouchDevice))}>
              {share.label}
            </button>
            {onAgain && (
              <button type="button" className="festive-pill" onClick={onAgain}>
                🧾 {t.again}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
