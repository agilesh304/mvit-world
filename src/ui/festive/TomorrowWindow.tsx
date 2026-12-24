import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { serverNow } from '../../core/net/serverClock';
import { isPreviewHost } from '../../core/net/host';
import { shareBase } from '../../core/siteUrl';
import { nyMoment } from '../../seasons/newYear/bridge';
import { RESOLUTION_ICON, RESOLUTION_IDS, paperDate, saveResolution, savedResolution, type ResolutionId } from '../../seasons/newYear/reception';
import { ScrollArea } from '../ScrollArea';
import type { Ctx } from '../shareImage';
import { CardPreview } from './CardPreview';
import { drawFrontPage, shareFrontPage } from './nyCards';
import { useShare } from './useShare';

/** On a preview the links stay there */
export const nyLinkBase = (): string => `${isPreviewHost() ? window.location.origin : shareBase()}/`;

/**
 * Tomorrow's MVIT Daily at the Main Block's reception (seasons/newYear/reception.ts): pick a 2027 resolution, and tomorrow's front page is
 * about you, ready for a Story. A card over the lobby, as the Secret Santa Parcel's before it. Nothing is sent anywhere, nothing pays coins
 */
export const TomorrowWindow: React.FC<{ name: string; isTouchDevice: boolean; start?: ResolutionId | null; onArrears?: () => void; onClose: () => void }> = ({ name, isTouchDevice, start = null, onArrears, onClose }) => {
  const copy = useCopy();
  const t = copy.tomorrow;
  const [id, setId] = useState<ResolutionId | null>(() => start ?? savedResolution());
  const [date] = useState(() => paperDate(serverNow(), nyMoment().year));
  const share = useShare(t.share, t.saved);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const own = name.trim();
  const draw = useCallback((ctx: Ctx) => id && drawFrontPage(ctx, { name: own, id, date }, copy), [own, id, date, copy]);
  const choose = (next: ResolutionId) => {
    sfx.parcelOpen();
    saveResolution(next);
    setId(next);
  };
  return (
    <div data-ui-control="true" className="parcel-backdrop pointer-events-auto" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={t.title} tabIndex={-1} onClick={(e) => e.stopPropagation()} className={`parcel-card press-card sheet-in${id ? '' : ' is-picking'}`}>
        <header className="parcel-head">
          <h2>{t.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="chit-close">
            ✕
          </button>
        </header>
        {id === null ? (
          <>
            <p className="press-ask">{t.pick}</p>
            <div className="parcel-picks">
              <ScrollArea>
                <div className="parcel-grid press-grid">
                  {RESOLUTION_IDS.map((r) => (
                    <button key={r} type="button" onClick={() => choose(r)}>
                      <span aria-hidden="true">{RESOLUTION_ICON[r]}</span>
                      {t.picks[r].pick}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </>
        ) : (
          <div className="press-row">
            <CardPreview label={t.picks[id].head(own || t.someone)} draw={draw} />
            <div className="press-side">
              <p className="press-headline">{t.picks[id].head(own || t.someone)}</p>
              <button type="button" aria-busy={share.busy} aria-live="polite" className="tac-cta w-full" onClick={() => void share.run(() => shareFrontPage({ name: own, id, date }, nyLinkBase(), copy, isTouchDevice))}>
                {share.label}
              </button>
              <button type="button" className="festive-pill" onClick={() => setId(null)}>
                ✏️ {t.again}
              </button>
              {onArrears && (
                <div className="press-arrears">
                  <p>
                    <b>{t.arrears.title}</b> <span>{t.arrears.body}</span>
                  </p>
                  <button type="button" className="festive-pill" onClick={onArrears}>
                    🧾 {t.arrears.go}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
