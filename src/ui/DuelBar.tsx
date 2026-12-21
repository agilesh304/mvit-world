import React, { useEffect, useState } from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import type { DuelState } from '../core/duel/duel';
import { duels } from '../core/duel/duelLive';

/** How long a note (declined, busy, no answer...) stays on the bar */
export const DUEL_NOTE_MS = 4000;

/**
 * A duel invite on the campus (core/duel): one compact bar, centred under the top status strip (AGENTS.md "Fullscreen & Top-Strip
 * Invariants": `.duel-bar` starts at var(--strip-clear)), never over ⛶, ⚙ or the sound button. The one who invited sees "Waiting for
 * <Name>…" and Cancel; the one invited sees who asks for which game, Accept, Decline and the seconds left; then a note for a moment.
 * It takes only its own taps: the stick, Jump and the world stay free around it
 */
export const DuelBar: React.FC = () => {
  const copy = useCopy();
  const t = copy.duel;
  const s = useStore(duels.state);
  const [now, setNow] = useState(() => Date.now());
  const live = s.phase === 'inviting' || s.phase === 'invited';
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [live]);
  const note = s.phase === 'idle' ? s.note : null;
  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(duels.clearNote, DUEL_NOTE_MS);
    return () => window.clearTimeout(id);
  }, [note]);
  return duelBarBody(s, t, Math.max(0, Math.ceil(((live ? s.until : 0) - now) / 1000)));
};

/** The bar for a state, apart from its timers (verify draws it for every phase) */
export function duelBarBody(s: DuelState, t: ReturnType<typeof useCopy>['duel'], secs: number): React.ReactElement | null {
  if (s.phase === 'inviting')
    return (
      <div data-ui-control="true" role="status" aria-live="polite" className="duel-bar panel pointer-events-auto">
        <span className="duel-bar-icon" aria-hidden="true">
          {s.game === 'pen' ? '✏️' : '⚡'}
        </span>
        <span className="duel-bar-text">{t.waiting(s.card.name)}</span>
        <span className="duel-bar-secs tabular-nums">{t.secs(secs)}</span>
        <button type="button" onClick={duels.cancel} className="duel-bar-btn">
          {t.cancel}
        </button>
      </div>
    );
  if (s.phase === 'invited')
    return (
      <div data-ui-control="true" role="alertdialog" aria-label={t.asks(s.card.name, t.game[s.game])} className="duel-bar duel-bar-ask panel pointer-events-auto">
        <span className="duel-bar-icon" aria-hidden="true">
          {s.game === 'pen' ? '✏️' : '⚡'}
        </span>
        <span className="duel-bar-text">{t.asks(s.card.name, t.game[s.game])}</span>
        <span className="duel-bar-secs tabular-nums">{t.secs(secs)}</span>
        <button type="button" onClick={duels.decline} className="duel-bar-btn">
          {t.decline}
        </button>
        <button type="button" onClick={duels.accept} className="duel-bar-btn duel-bar-yes tac-cta">
          {t.accept}
        </button>
      </div>
    );
  if (s.phase === 'idle' && s.note)
    return (
      <div role="status" aria-live="polite" className="duel-bar duel-bar-note panel">
        <span className="duel-bar-text">{t.notes[s.note.kind](s.note.name)}</span>
      </div>
    );
  return null;
}
