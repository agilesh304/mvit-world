import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ambience, soundscape } from '../../core/audio/ambience';
import { playVoiceClip, voiceClipId } from '../../core/audio/voiceClips';
import { useVibe } from '../../core/copy/VibeContext';
import type { DayPart } from '../../core/scenic/dayPart';
import { FIRST_LINE, QUIET, linesFor, readingTime } from '../../core/scenic/subtitles';
import type { Seat } from '../../core/world/seats';
import { SoundButton } from '../SoundButton';

interface SeatOverlayProps {
  seat: Seat;
  part: DayPart;
  /** false while a window covers the campus: the sounds go on, the rest waits */
  visible: boolean;
  hudHidden: boolean;
  onHideHud: (hidden: boolean) => void;
  onStandUp: () => void;
  isTouchDevice: boolean;
  /** buttons this seat adds above Stand up (Sheru Bhai's sofa: a selfie, Make It Rain); `key` is shown beside the label on a keyboard */
  extras?: ReadonlyArray<{ id: string; label: string; onPress: () => void; key?: string }>;
}

const ICON_BUTTON = 'panel pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full';
/** A finger that moves further than this is looking around, not tapping */
const TAP_PX = 8;

/** Sitting on a bench: subtitles, the sounds of the place, and the few buttons that are needed there */
export const SeatOverlay: React.FC<SeatOverlayProps> = ({ seat, part, visible, hudHidden, onHideHud, onStandUp, isTouchDevice, extras }) => {
  const { vibe, copy } = useVibe();
  const text = copy.scenic;
  const lines = useMemo(() => linesFor(copy, seat.landmark, part), [copy, seat.landmark, part]);

  useEffect(() => {
    ambience.start(soundscape(seat.landmark, part));
    return () => ambience.stop();
  }, [seat.landmark, part]);

  // ---- Subtitles: a line, a quiet moment, the next line. A tap on a line brings the next one at once
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const started = useRef(false);
  const line = lines[at % lines.length];
  const next = useCallback(() => {
    setAt((n) => n + 1);
    setShown(true);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const seconds = shown ? readingTime(line.text) : started.current ? QUIET : FIRST_LINE;
    const id = window.setTimeout(() => {
      if (shown) setShown(false);
      else if (started.current) next();
      else {
        started.current = true;
        setShown(true);
      }
    }, seconds * 1000);
    return () => window.clearTimeout(id);
  }, [shown, at, visible, line.text, next]);
  const clip = voiceClipId(seat.landmark, line.group, line.index, vibe);
  useEffect(() => (shown && visible ? playVoiceClip(clip) : undefined), [shown, visible, clip]);

  // ---- A clean screen for pictures: any tap brings the buttons back
  const [note, setNote] = useState(false);
  useEffect(() => {
    if (!hudHidden || !visible) return setNote(false);
    setNote(true);
    const id = window.setTimeout(() => setNote(false), 2200);
    let from: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (from = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < TAP_PX) onHideHud(false);
      from = null;
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [hudHidden, visible, onHideHud]);
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyH') onHideHud(!hudHidden);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, hudHidden, onHideHud]);

  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <div aria-live="polite" className={`subtitle-place ${hudHidden ? 'subtitle-low' : ''}`}>
        <button type="button" data-ui-control="true" tabIndex={-1} aria-hidden={!shown} title={hudHidden ? undefined : text.nextLine} onClick={next} className={`subtitle ${shown ? '' : 'opacity-0'} ${shown && !hudHidden ? 'pointer-events-auto' : ''}`}>
          {line.text}
        </button>
      </div>

      {hudHidden ? (
        <p className={`absolute inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] text-center transition-opacity duration-500 ${note ? '' : 'opacity-0'}`}>
          <span className="panel inline-block rounded-full px-4 py-2 text-[13px] font-semibold">{isTouchDevice ? text.hidden.tap : text.hidden.key}</span>
        </p>
      ) : (
        <div className="absolute right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-end gap-2">
          <div className="flex gap-2">
            <SoundButton className={ICON_BUTTON} />
            <button type="button" data-ui-control="true" onClick={() => onHideHud(true)} aria-label={text.hideHud} title={`${text.hideHud} (H)`} className={ICON_BUTTON}>
              <svg width="21" height="21" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7.5V4h3.5M15.5 4H19v3.5M19 14.5V18h-3.5M6.5 18H3v-3.5" />
                <circle cx="11" cy="11" r="2.6" fill="currentColor" />
              </svg>
            </button>
          </div>
          {extras?.map((x) => (
            <button
              key={x.id}
              type="button"
              data-ui-control="true"
              onClick={(e) => {
                e.currentTarget.blur();
                x.onPress();
              }}
              className="panel pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-semibold"
            >
              {!isTouchDevice && x.key && <kbd className="key">{x.key}</kbd>}
              {x.label}
            </button>
          ))}
          <button type="button" data-ui-control="true" onClick={onStandUp} className="action-button pointer-events-auto inline-flex items-center gap-2 px-4 text-[14px] shadow-lg">
            {!isTouchDevice && <kbd className="key">E</kbd>}
            {text.standUp}
          </button>
        </div>
      )}
    </div>
  );
};
