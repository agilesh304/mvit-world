import React, { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '../../core/audio/sfx';
import { useCopy } from '../../core/copy/VibeContext';
import { isPreviewHost } from '../../core/net/host';
import { trackAction } from '../../core/telemetry/sessionTracker';
import { shareBase } from '../../core/siteUrl';
import { PARCEL_ICON, PARCEL_IDS, PARCEL_SHAKES, openParcel, openedParcel, parcelDay, parcelLink, type ParcelId } from '../../seasons/christmas/fun';
import { ScrollArea } from '../ScrollArea';
import { shareParcel } from './funCards';
import { useShare } from './useShare';

/** The day's own from the desk; a friend's, by link; a friend's opened after Christmas has gone home */
export type ParcelView = { kind: 'mine' } | { kind: 'friend' | 'late'; id: ParcelId };

/** A shake of the phone, m/s² off a resting hand's; the next one counts after this many ms */
const SHAKE = { force: 13, gap: 380 } as const;
/** On a preview the links stay there: the live site does not know them yet */
const linkBase = (): string => (isPreviewHost() ? window.location.origin : shareBase());

/** The box: tap it (or shake the phone) three times and it opens. Drawn in CSS, so it costs the 3D scene nothing */
const Box: React.FC<{ shakes: number; gift: ParcelId | null }> = ({ shakes, gift }) => (
  // keyed by the shakes: every one of them rattles it anew
  <span key={shakes} className={`parcel-box${gift ? ' is-open' : shakes ? ` is-shaken-${Math.min(shakes, 2)}` : ''}`} aria-hidden="true">
    {gift && <i className="parcel-gift">{PARCEL_ICON[gift]}</i>}
    <i className="parcel-lid" />
    <i className="parcel-body" />
  </span>
);

/**
 * The Secret Santa Parcel at the Main Block's reception (seasons/christmas/fun.ts): a card over the lobby, which stays in the picture behind it.
 * Only the words of the dictionary are ever shown: a link brings no text of its own. Nothing here pays coins or talks to a server
 */
export const ParcelWindow: React.FC<{ view: ParcelView; name: string; isTouchDevice: boolean; onMine?: () => void; onClose: () => void }> = ({ view, name, isTouchDevice, onMine, onClose }) => {
  const copy = useCopy();
  const t = copy.parcel;
  const late = view.kind === 'late';
  const [gift, setGift] = useState<ParcelId | null>(() => (view.kind === 'mine' ? openedParcel(parcelDay()) : null));
  const [shakes, setShakes] = useState(0);
  const [picking, setPicking] = useState(false);
  const [copied, setCopied] = useState(false);
  const share = useShare(t.share, t.saved);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const shaken = useRef(0);
  const shake = useCallback(() => {
    if (shaken.current >= PARCEL_SHAKES) return;
    const n = ++shaken.current;
    setShakes(n);
    if (n < PARCEL_SHAKES) {
      sfx.parcelShake(n - 1);
      sfx.buzz(18 + n * 14);
      return;
    }
    sfx.parcelOpen();
    sfx.buzz(60);
    trackAction('parcel');
    setGift(view.kind === 'mine' ? openParcel(parcelDay()) : view.id);
  }, [view]);
  // shaking the phone itself, where the browser gives it without asking (iOS asks: there it is taps)
  const sealed = gift === null;
  useEffect(() => {
    if (!sealed || !isTouchDevice || typeof window.DeviceMotionEvent === 'undefined') return;
    let last = 0;
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      if (Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81) < SHAKE.force || e.timeStamp - last < SHAKE.gap) return;
      last = e.timeStamp;
      shake();
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, [sealed, isTouchDevice, shake]);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2600);
    return () => window.clearTimeout(id);
  }, [copied]);

  /** The friend's link: only the gift's id is in it, and the message keeps the surprise */
  const send = async (id: ParcelId) => {
    const url = parcelLink(linkBase(), id);
    if (navigator.share && isTouchDevice)
      try {
        await navigator.share({ title: t.title, text: t.sendText, url });
        return;
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return; // closed the sheet: nothing more
      }
    try {
      await navigator.clipboard.writeText(`${t.sendText} ${url}`);
      setCopied(true);
    } catch {
      window.prompt(t.copyPrompt, url);
    }
  };

  const words = gift ? t.gifts[gift] : null;
  return (
    <div data-ui-control="true" className="parcel-backdrop pointer-events-auto" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={t.title} tabIndex={-1} onClick={(e) => e.stopPropagation()} className={`parcel-card sheet-in${picking ? ' is-picking' : ''}`}>
        <header className="parcel-head">
          <h2>{picking ? t.pick : t.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="chit-close">
            ✕
          </button>
        </header>
        {picking ? (
          <>
            <div className="parcel-picks">
              <ScrollArea>
                <div className="parcel-grid">
                  {PARCEL_IDS.map((id) => (
                    <button key={id} type="button" onClick={() => void send(id)}>
                      <span aria-hidden="true">{PARCEL_ICON[id]}</span>
                      {t.gifts[id].gift}
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>
            <button type="button" className="festive-pill parcel-back" onClick={() => setPicking(false)} aria-live="polite">
              {copied ? `✓ ${t.copied}` : `← ${t.back}`}
            </button>
          </>
        ) : (
          <div className="parcel-row">
            {sealed ? (
              <button type="button" className="parcel-shake" onClick={shake} aria-label={t.shake[Math.min(shakes, 2)]}>
                <Box shakes={shakes} gift={null} />
              </button>
            ) : (
              <Box shakes={shakes} gift={gift} />
            )}
            {words ? (
              <div className="parcel-side" aria-live="polite">
                <div className="chit-paper parcel-label">
                  <p className="chit-for">{t.from(words.from)}</p>
                  <p className="parcel-name">{words.gift}</p>
                  <p className="parcel-note">{words.note}</p>
                </div>
                <button type="button" aria-busy={share.busy} aria-live="polite" className="tac-cta w-full" onClick={() => gift && void share.run(() => shareParcel({ name: name.trim(), id: gift }, linkBase(), copy, isTouchDevice))}>
                  {share.label}
                </button>
                {late ? (
                  <p className="parcel-foot">{t.late}</p>
                ) : (
                  <>
                    <div className="parcel-more">
                      {view.kind === 'friend' && onMine && (
                        <button type="button" className="festive-pill" onClick={onMine}>
                          🎁 {t.mine}
                        </button>
                      )}
                      <button type="button" className="festive-pill" onClick={() => setPicking(true)}>
                        💌 {t.send}
                      </button>
                    </div>
                    {view.kind === 'mine' && <p className="parcel-foot">{t.tomorrow}</p>}
                  </>
                )}
              </div>
            ) : (
              <div className="parcel-side">
                <p className="parcel-say" aria-live="polite">
                  {shakes ? t.rattle[shakes] : t.sealed[view.kind]}
                </p>
                <button type="button" className="tac-cta w-full" onClick={shake}>
                  {t.shake[Math.min(shakes, 2)]}
                </button>
                <p className="parcel-dots" aria-hidden="true">
                  {Array.from({ length: PARCEL_SHAKES }, (_, i) => (
                    <i key={i} className={i < shakes ? 'is-on' : ''} />
                  ))}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
