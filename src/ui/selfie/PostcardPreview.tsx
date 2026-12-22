import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
import { inAppHere } from '../../core/fullscreen';
import { CARD_FORMATS, cardFormat, chooseCardFormat, type CardFormat } from '../../core/selfie/postcard';
import type { CardShot } from '../../core/selfie/selfie';
import { downloadBlob, shareFile } from '../shareImage';
import { composePostcard, postcardFile, type PostcardCaption } from './postcardCard';

interface PostcardPreviewProps {
  shot: CardShot;
  /** `name`: the player's own, or empty when they never typed one */
  caption: PostcardCaption;
  isTouchDevice: boolean;
  /** back to framing (the camera stays on) */
  onRetake: () => void;
  onDone: () => void;
}

const NAME_KEY = 'mvit_world_card_name';
type Card = { blob: Blob; url: string };

/** What the card before it is shared offers: the share sheet, the Save button, the long press said on the picture itself */
export const postcardWays = (at: { touch: boolean; inApp: boolean; canShare: boolean }): { share: boolean; save: boolean; hold: boolean } => ({
  share: at.canShare,
  save: !at.inApp,
  hold: at.inApp || (at.touch && !at.canShare),
});
const dataUrl = (blob: Blob): Promise<string> =>
  new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });

/**
 * The postcard, ready before any button is pressed: iOS opens a share sheet only straight from a tap. The Story and the landscape are the same
 * moment, so switching is instant once both are made. On a phone the sheet gets the picture alone (a link beside it hides Instagram from the
 * sheet on an iPhone, and the address is printed on the card); everywhere else, and where the sheet is refused, the PNG is saved.
 *
 * Inside Instagram's or Facebook's own browser a page can often do neither. There, and on any phone that cannot share a file, the picture says
 * so itself: "Long-press to save for Story". It is a real `<img>`, in those browsers with its data in the address (`data:`): their long-press
 * menu cannot save a `blob:`. The Save button, which would do nothing there, is left out
 */
export const PostcardPreview: React.FC<PostcardPreviewProps> = ({ shot, caption, isTouchDevice, onRetake, onDone }) => {
  const copy = useCopy();
  const t = copy.postcard;
  const format = useStore(cardFormat);
  const [named, setNamed] = useState(() => {
    try {
      return window.localStorage.getItem(NAME_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const [cards, setCards] = useState<Record<string, Card>>({});
  const [note, setNote] = useState<string | null>(null);
  const urls = useRef<string[]>([]);
  const made = useRef(new Set<string>());
  const name = named ? caption.name : '';
  const inApp = useMemo(inAppHere, []);
  const key = `${format}|${name}`;

  // the one on screen first, then the other shape
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const f of [format, ...CARD_FORMATS.filter((o) => o !== format)]) {
        if (made.current.has(`${f}|${name}`)) continue;
        const blob = await composePostcard(shot, f, { ...caption, name }).catch(() => null);
        if (!live) return;
        if (!blob) continue;
        const url = inApp ? await dataUrl(blob).catch(() => URL.createObjectURL(blob)) : URL.createObjectURL(blob);
        if (url.startsWith('blob:')) urls.current.push(url);
        if (!live) return;
        made.current.add(`${f}|${name}`);
        setCards((all) => ({ ...all, [`${f}|${name}`]: { blob, url } }));
      }
    })();
    return () => {
      live = false;
    };
    // `format` only picks which is made first
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot, caption, name]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const card = cards[key] ?? null;
  const fileName = postcardFile(caption.place, format);
  /** a share sheet that takes files (phones); in-app browsers and desktops save instead */
  const canShare = useMemo(() => {
    if (!isTouchDevice || !card || typeof navigator === 'undefined' || !navigator.canShare) return false;
    try {
      return navigator.canShare({ files: [new File([card.blob], fileName, { type: 'image/png' })] });
    } catch {
      return false;
    }
  }, [isTouchDevice, card, fileName]);

  const ways = postcardWays({ touch: isTouchDevice, inApp, canShare });

  const share = useCallback(() => {
    if (!card) return;
    void shareFile(card.blob, fileName, '', true).then((how) => {
      if (how !== 'cancelled') setNote(how === 'shared' ? t.shared : inApp ? t.longPress : t.saved);
    });
  }, [card, fileName, t, inApp]);
  const save = useCallback(() => {
    if (!card) return;
    downloadBlob(card.blob, fileName);
    setNote(t.saved);
  }, [card, fileName, t]);
  const setFormat = (f: CardFormat) => {
    chooseCardFormat(f);
    setNote(null);
  };
  const setName = (on: boolean) => {
    setNamed(on);
    setNote(null);
    try {
      window.localStorage.setItem(NAME_KEY, on ? 'on' : 'off');
    } catch {
      /* private mode: the choice lasts this visit */
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const segment = (label: string, items: ReadonlyArray<{ id: string; text: string; on: boolean; pick: () => void }>) => (
    <div className="selfie-seg" role="radiogroup" aria-label={label}>
      <span className="selfie-seg-label">{label}</span>
      {items.map((i) => (
        <button key={i.id} type="button" role="radio" aria-checked={i.on} className="selfie-seg-item" onClick={i.pick}>
          {i.text}
        </button>
      ))}
    </div>
  );

  return (
    <div className="selfie-preview" data-ui-control="true" role="dialog" aria-label={t.button}>
      <div className={`selfie-sheet postcard-sheet is-${format}`}>
        <div className={`selfie-photo ${ways.hold ? 'postcard-hold' : ''}`}>
          {card ? <img src={card.url} alt={t.alt(caption.place)} draggable={false} /> : <div className={`selfie-photo-wait postcard-wait is-${format}`} />}
          {card && ways.hold && <p className="postcard-hold-tip">{t.longPress}</p>}
        </div>
        <div className="selfie-side">
          {segment(t.shapeLabel, CARD_FORMATS.map((f) => ({ id: f, text: t.shapes[f], on: f === format, pick: () => setFormat(f) })))}
          {caption.name !== '' &&
            segment(t.nameLabel, [
              { id: 'on', text: t.nameOn, on: named, pick: () => setName(true) },
              { id: 'off', text: t.nameOff, on: !named, pick: () => setName(false) },
            ])}
          <div className="selfie-actions">
            {ways.share && (
              <button type="button" className="hud-action selfie-act-main" onClick={share}>
                {t.share}
              </button>
            )}
            {ways.save && (
              <button type="button" className={ways.share ? 'hud-chip selfie-act' : 'hud-action selfie-act-main'} disabled={!card} onClick={save}>
                {t.save}
              </button>
            )}
            <button type="button" className="hud-chip selfie-act" onClick={onRetake}>
              {copy.selfie.retake}
            </button>
            <button type="button" className="hud-chip selfie-act" onClick={onDone}>
              {copy.selfie.done}
            </button>
          </div>
          <p className="selfie-note" aria-live="polite">
            {note ?? (ways.share ? t.shareHint : '')}
          </p>
        </div>
      </div>
    </div>
  );
};
