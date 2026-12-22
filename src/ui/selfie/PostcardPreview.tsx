import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import { useStore } from '../../core/activities/store';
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

/**
 * The postcard, ready before any button is pressed: iOS opens a share sheet only straight from a tap. The Story and the landscape are the same
 * moment, so switching is instant once both are made. On a phone the sheet gets the picture alone (a link beside it hides Instagram from the
 * sheet on an iPhone, and the address is printed on the card); everywhere else, and where the sheet is refused, the PNG is saved. The picture is
 * a real `<img>`: inside Instagram's own browser, which can do neither, a long press keeps it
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
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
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

  const share = useCallback(() => {
    if (!card) return;
    void shareFile(card.blob, fileName, '', true).then((how) => {
      if (how !== 'cancelled') setNote(how === 'shared' ? t.shared : t.saved);
    });
  }, [card, fileName, t]);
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
        <div className="selfie-photo">
          {card ? <img src={card.url} alt={t.alt(caption.place)} draggable={false} /> : <div className={`selfie-photo-wait postcard-wait is-${format}`} />}
        </div>
        <div className="selfie-side">
          {segment(t.shapeLabel, CARD_FORMATS.map((f) => ({ id: f, text: t.shapes[f], on: f === format, pick: () => setFormat(f) })))}
          {caption.name !== '' &&
            segment(t.nameLabel, [
              { id: 'on', text: t.nameOn, on: named, pick: () => setName(true) },
              { id: 'off', text: t.nameOff, on: !named, pick: () => setName(false) },
            ])}
          <div className="selfie-actions">
            {canShare && (
              <button type="button" className="hud-action selfie-act-main" onClick={share}>
                {t.share}
              </button>
            )}
            <button type="button" className={canShare ? 'hud-chip selfie-act' : 'hud-action selfie-act-main'} disabled={!card} onClick={save}>
              {t.save}
            </button>
            <button type="button" className="hud-chip selfie-act" onClick={onRetake}>
              {copy.selfie.retake}
            </button>
            <button type="button" className="hud-chip selfie-act" onClick={onDone}>
              {copy.selfie.done}
            </button>
          </div>
          <p className="selfie-note" aria-live="polite">
            {note ?? (canShare ? t.shareHint : isTouchDevice ? copy.selfie.longPress : '')}
          </p>
        </div>
      </div>
    </div>
  );
};
