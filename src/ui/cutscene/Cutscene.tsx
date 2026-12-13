import React, { useEffect } from 'react';
import { useStore, type Store } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import type { CutView } from '../../core/world/PtSirLayer';

/**
 * PT Sir's cut-scene over the canvas: letterbox bars, his name card on the first beat, one subtitle per beat, a black fade while the player
 * is moved to the start line, and Skip, always on screen. Space, Esc or Enter skip too (on key up, so the key is let go before the
 * controller wakes and a held Space never turns into a jump on the start line). The camera itself is PtSirLayer's
 */
export const Cutscene: React.FC<{ view: Store<CutView | null>; onSkip: () => void; isTouchDevice: boolean }> = ({ view, onSkip, isTouchDevice }) => {
  const copy = useCopy().pt;
  const now = useStore(view);
  useEffect(() => {
    const keys = ['Space', 'Escape', 'Enter', 'NumpadEnter'];
    const down = (e: KeyboardEvent) => {
      if (keys.includes(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      // only a real key: App lets go of every key with made-up key-ups when the window loses focus
      if (keys.includes(e.code) && e.isTrusted) onSkip();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [onSkip]);
  const beat = now?.beat ?? 0;
  return (
    <div className="cutscene fixed inset-0 z-[60] select-none" role="dialog" aria-label={copy.name}>
      <div className="cut-bar cut-bar-top absolute inset-x-0 top-0 flex items-start justify-end pt-[max(0.6rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))]">
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-full border border-white/35 bg-black/40 px-4 text-[14px] font-bold tracking-wide text-white hover:bg-white/15"
        >
          {copy.skip} <span aria-hidden="true">⏭</span>
          {!isTouchDevice && <span className="text-[11px] font-medium text-white/60">Space / Esc</span>}
        </button>
      </div>
      {beat === 0 && (
        <div className="cut-card absolute bottom-[calc(13vh+1.2rem)] left-[max(1rem,env(safe-area-inset-left))]">
          <p className="font-display text-[38px] leading-none font-extrabold text-[#f6d23a] italic sm:text-[56px]" style={{ textShadow: '3px 3px 0 rgb(0 0 0 / 0.6)' }}>
            {copy.name}
          </p>
          <p className="mt-1 text-[13px] font-bold tracking-[0.18em] text-white uppercase sm:text-[15px]" style={{ textShadow: '2px 2px 0 rgb(0 0 0 / 0.6)' }}>
            {copy.role}
          </p>
        </div>
      )}
      <div className="cut-bar cut-bar-bottom absolute inset-x-0 bottom-0 flex items-center justify-center px-4 pb-[env(safe-area-inset-bottom)]">
        {now && (
          <p key={beat} className="cut-line max-w-[min(92vw,720px)] text-center text-[15px] leading-snug font-semibold text-white sm:text-[19px]" aria-live="polite">
            <span className="text-[#f6d23a]">{copy.name}: </span>
            {copy.cut[beat]}
          </p>
        )}
      </div>
      <div className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-500 ${now?.black ? 'opacity-100' : 'opacity-0'}`} />
    </div>
  );
};
