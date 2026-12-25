import React, { useCallback, useState } from 'react';
import { muted, sfx } from '../../core/audio/sfx';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { FLOOR_IDS } from '../../core/data/mainBlockRooms';
import { shareBase } from '../../core/siteUrl';
import { trackAction } from '../../core/telemetry/sessionTracker';
import { BELL_HZ, CAROL, CAROL_PHRASES, carolDone, carolNext, carolPlace, carolScore, carolStars, newCarol, pressBell, type CarolRun } from '../../seasons/christmas/carol';
import { shareCarol } from './funCards';
import { useShare } from './useShare';

export interface Carol {
  /** null: the lift is a lift */
  run: CarolRun | null;
  /** the panel's buttons are bells: not before Play, nor once the last note has rung */
  playing: boolean;
  /** the last press: `n` counts them, so the same bell glows anew each time */
  last: { bell: number; hit: boolean; n: number } | null;
  seconds: number;
  start: () => void;
  stop: () => void;
  press: (bell: number) => void;
}
/** The carol under way in the lift's window. Every bell rings from the tap itself, which is when a browser allows sound */
export function useCarol(): Carol {
  const [run, setRun] = useState<CarolRun | null>(null);
  const [last, setLast] = useState<Carol['last']>(null);
  const [clock, setClock] = useState({ from: 0, to: 0 });
  const start = useCallback(() => {
    sfx.unlock();
    trackAction('carol');
    setRun(newCarol());
    setLast(null);
    setClock({ from: 0, to: 0 });
  }, []);
  const stop = useCallback(() => setRun(null), []);
  const press = (bell: number) => {
    if (!run || carolDone(run)) return;
    sfx.unlock();
    const r = pressBell(run, bell);
    const now = performance.now();
    if (r.hit) sfx.carolBell(BELL_HZ[bell]);
    else sfx.carolMiss();
    sfx.buzz(r.hit ? 10 : 30);
    setLast({ bell, hit: r.hit, n: (last?.n ?? 0) + 1 });
    setClock((c) => ({ from: c.from || now, to: now }));
    setRun(r.run);
    if (carolDone(r.run)) window.setTimeout(() => sfx.chime(2), 500);
  };
  return { run, playing: run !== null && !carolDone(run), last, seconds: Math.max(1, Math.round((clock.to - clock.from) / 1000)), start, stop, press };
}

/** The lift's panel as five bells: G to 4 are C, D, E, F and G. The next one to press glows; a hit rings out, a wrong one shakes its head */
export const BellPanel: React.FC<{ carol: Carol }> = ({ carol }) => {
  const names = useCopy().lobby.floors;
  const label = useCopy().carol.title;
  const next = carol.run ? carolNext(carol.run) : null;
  return (
    <div role="group" aria-label={label} className="mb-panel mb-bells">
      {[...FLOOR_IDS].reverse().map((f) => {
        const bell = FLOOR_IDS.indexOf(f);
        const last = carol.last?.bell === bell ? carol.last : null;
        return (
          <button key={f} type="button" aria-label={names[f]} data-next={bell === next || undefined} onPointerDown={(e) => e.button === 0 && carol.press(bell)} onClick={(e) => e.detail === 0 && carol.press(bell)} className={`mb-floor mb-bell mb-bell-${bell}${bell === next ? ' is-next' : ''}`}>
            {f}
            {bell === next && <i key={`next-${carol.run?.at}`} className="mb-bell-lit" aria-hidden="true" />}
            {last && <i key={last.n} className={last.hit ? 'mb-bell-hit' : 'mb-bell-miss'} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
};

/** The carol's own card in the lift: Play, then the words with the note that is due, then the score to share */
export const CarolCard: React.FC<{ carol: Carol; name: string; isTouchDevice: boolean }> = ({ carol, name, isTouchDevice }) => {
  const copy = useCopy();
  const t = copy.carol;
  const silent = useStore(muted);
  const share = useShare(t.share, t.saved);
  const { run } = carol;
  if (!run)
    return (
      <section className="tac-card mb-carol" aria-label={t.title}>
        <div className="mb-carol-row">
          <div className="min-w-0">
            <h3 className="tac-card-title">🔔 {t.title}</h3>
            <p className="tac-card-text">{t.note}</p>
          </div>
          <button type="button" className="tac-cta mb-carol-cta" onClick={carol.start}>
            {t.play}
          </button>
        </div>
      </section>
    );
  if (!carol.playing) {
    const score = carolScore(run);
    const stars = carolStars(score);
    return (
      <section className="tac-card mb-carol is-on" aria-label={t.title} aria-live="polite">
        <div className="mb-carol-row">
          <div className="min-w-0">
            <p className="mb-carol-score">
              {t.score(score, carol.seconds)} <span aria-label={`${stars}/3`}>{'★'.repeat(stars)}<s aria-hidden="true">{'★'.repeat(3 - stars)}</s></span>
            </p>
            <p className="tac-card-text">{t.verdict[stars - 1]}</p>
          </div>
        </div>
        <div className="mb-lift-go">
          <button type="button" className="tac-cta mb-carol-cta" aria-busy={share.busy} aria-live="polite" onClick={() => void share.run(() => shareCarol({ name: name.trim(), score, stars, seconds: carol.seconds }, shareBase(), copy, isTouchDevice))}>
            {share.label}
          </button>
          <button type="button" className="tac-gold" onClick={carol.start}>
            {t.again}
          </button>
        </div>
      </section>
    );
  }
  const { phrase, note } = carolPlace(run.at);
  const words = t.words[phrase];
  return (
    <section className="tac-card mb-carol is-on" aria-label={t.title}>
      <div className="mb-carol-row">
        <p className="mb-carol-hint">{silent ? t.muted : t.hint}</p>
        <span className="mb-carol-count">{t.progress(run.at, CAROL.length)}</span>
        <button type="button" className="tac-ghost mb-carol-stop" onClick={carol.stop}>
          {t.stop}
        </button>
      </div>
      <p key={phrase} className="mb-carol-words">
        {CAROL_PHRASES[phrase].map((bell, i) => (
          <span key={i} className={i < note ? 'is-sung' : i === note ? 'is-due' : ''}>
            {words[i]}
            <b aria-hidden="true">{FLOOR_IDS[bell]}</b>
          </span>
        ))}
      </p>
      <span className="mb-carol-bar" aria-hidden="true">
        <i style={{ width: `${(100 * run.at) / CAROL.length}%` }} />
      </span>
    </section>
  );
};
