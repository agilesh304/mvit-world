import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { SelfieShot } from '../../core/selfie/selfie';
import { shareBase } from '../../core/siteUrl';
import { downloadBlob, shareFile } from '../shareImage';
import { SELFIE_FRAMES, SELFIE_LOOKS, composeSelfie, type SelfieCaption, type SelfieFrame, type SelfieLook } from './selfieCard';

interface SelfiePreviewProps {
  shot: SelfieShot;
  caption: SelfieCaption;
  isTouchDevice: boolean;
  /** back to framing (Selfie Mode stays on) */
  onRetake: () => void;
  /** out of Selfie Mode */
  onDone: () => void;
}

const FRAME_KEY = 'mvit_world_selfie_frame';
const LOOK_KEY = 'mvit_world_selfie_look';
function saved<T extends string>(key: string, from: readonly T[], fallback: T): T {
  try {
    const v = window.localStorage.getItem(key);
    return from.includes(v as T) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}
function keep(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts this visit */
  }
}

/**
 * The photo, made up before any button is pressed: iOS lets a share sheet open only straight from a tap, so the JPEG must be ready by then.
 * The picture is a real `<img>`, so browsers inside WhatsApp and Instagram (no share sheet for files, often no downloads) can keep it with a
 * long press
 */
export const SelfiePreview: React.FC<SelfiePreviewProps> = ({ shot, caption, isTouchDevice, onRetake, onDone }) => {
  const copy = useCopy();
  const [frame, setFrame] = useState<SelfieFrame>(() => saved(FRAME_KEY, SELFIE_FRAMES, 'wide'));
  const [look, setLook] = useState<SelfieLook>(() => saved(LOOK_KEY, SELFIE_LOOKS, 'stamp'));
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    let live = true;
    composeSelfie(shot, frame, look, caption)
      .then((blob) => {
        if (!live || !blob) return;
        const url = URL.createObjectURL(blob);
        // the picture before goes once this one is up
        for (const old of urls.current) URL.revokeObjectURL(old);
        urls.current = [url];
        setPhoto({ blob, url });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [shot, frame, look, caption]);
  // the last picture's memory goes when the preview does
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const fileName = useMemo(() => `mvit-world-selfie-${caption.place.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'campus'}.jpg`, [caption.place]);
  /** a share sheet that takes files (phones); in-app browsers and desktops save instead */
  const canShare = useMemo(() => {
    if (!isTouchDevice || !photo || typeof navigator === 'undefined' || !navigator.canShare) return false;
    try {
      return navigator.canShare({ files: [new File([photo.blob], fileName, { type: 'image/jpeg' })] });
    } catch {
      return false;
    }
  }, [isTouchDevice, photo, fileName]);

  const share = useCallback(() => {
    if (!photo) return;
    void shareFile(photo.blob, fileName, copy.selfie.shareText(caption.place), true, shareBase()).then((how) => {
      if (how !== 'cancelled') setNote(how === 'shared' ? copy.selfie.shared : copy.selfie.saved);
    });
  }, [photo, fileName, copy, caption.place]);
  const save = useCallback(() => {
    if (!photo) return;
    downloadBlob(photo.blob, fileName);
    setNote(copy.selfie.saved);
  }, [photo, fileName, copy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDone]);

  const pick = <T extends string>(label: string, all: readonly T[], now: T, set: (v: T) => void, key: string, names: Record<T, string>) => (
    <div className="selfie-seg" role="radiogroup" aria-label={label}>
      <span className="selfie-seg-label">{label}</span>
      {all.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={v === now}
          className="selfie-seg-item"
          onClick={() => {
            set(v);
            keep(key, v);
            setNote(null);
          }}
        >
          {names[v]}
        </button>
      ))}
    </div>
  );

  return (
    <div className="selfie-preview" data-ui-control="true" role="dialog" aria-label={copy.selfie.button}>
      <div className="selfie-sheet">
        <div className="selfie-photo">{photo ? <img src={photo.url} alt={`${caption.place} · ${caption.time}`} draggable={false} /> : <div className="selfie-photo-wait" />}</div>
        <div className="selfie-side">
          {pick(copy.selfie.frameLabel, SELFIE_FRAMES, frame, setFrame, FRAME_KEY, copy.selfie.frames)}
          {pick(copy.selfie.lookLabel, SELFIE_LOOKS, look, setLook, LOOK_KEY, copy.selfie.looks)}
          <div className="selfie-actions">
            {canShare && (
              <button type="button" className="hud-action selfie-act-main" disabled={!photo} onClick={share}>
                {copy.selfie.share}
              </button>
            )}
            <button type="button" className={canShare ? 'hud-chip selfie-act' : 'hud-action selfie-act-main'} disabled={!photo} onClick={save}>
              {copy.selfie.save}
            </button>
            <button type="button" className="hud-chip selfie-act" onClick={onRetake}>
              {copy.selfie.retake}
            </button>
            <button type="button" className="hud-chip selfie-act" onClick={onDone}>
              {copy.selfie.done}
            </button>
          </div>
          <p className="selfie-note" aria-live="polite">
            {note ?? (isTouchDevice ? copy.selfie.longPress : '')}
          </p>
        </div>
      </div>
    </div>
  );
};
