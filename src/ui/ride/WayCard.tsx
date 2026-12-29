import React from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { runHud } from '../../core/highway/outside';
import { kmh } from '../../core/ride/rideLive';

/** 3:07, and with tenths once it is told */
export const clock = (seconds: number, tenths = false): string => {
  const t = tenths ? Math.round(seconds * 10) / 10 : Math.floor(seconds);
  const s = t % 60;
  return `${Math.floor(t / 60)}:${s < 10 ? '0' : ''}${tenths ? s.toFixed(1) : s}`;
};

/**
 * Out on the highway (core/highway): what comes next and how far, the time from the arch, the close passes that still count, the calm behind a bus; and at
 * Thiruvandarkoil how it went, for a while. Shows only, never touched
 */
export const WayCard: React.FC = () => {
  const copy = useCopy().ride.highway;
  const run = useStore(runHud);
  if (!run) return null;
  const { done } = run;
  return (
    <>
      {run.next && (
        <div className="way-card">
          <svg className={`way-arrow ${Math.abs(run.turn) > 32 ? 'is-turn' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3l7.5 8.6h-4.4V21H8.9v-9.4H4.5z" fill="currentColor" style={{ rotate: `${run.turn}deg`, transformOrigin: '12px 12px' }} />
          </svg>
          <p className="way-next">
            <b>{copy.places[run.next]}</b>
            <span>{copy.km(run.metres)}</span>
          </p>
          <p className="way-time">
            <b>{Number.isNaN(run.time) ? '' : clock(run.time)}</b>
            {run.best > 0 && <span>{copy.best(clock(run.best))}</span>}
          </p>
        </div>
      )}
      {!done && (run.chain > 1 || run.slip) && (
        <p className={`way-chain ${run.slip ? 'is-slip' : ''}`}>
          {run.slip ? copy.slip : copy.chain(run.chain)}
          {!run.slip && <i style={{ scale: `${run.holds} 1` }} />}
        </p>
      )}
      {done && (
        <div className="way-done" role="status">
          <b>{copy.places.thiruvandarkoil}</b>
          <p>{copy.card.line(clock(done.seconds, true))}</p>
          {done.newBest ? <em>{copy.card.newBest}</em> : run.best > 0 && run.best !== done.seconds && <em>{copy.best(clock(run.best, true))}</em>}
          <p className="way-done-more">
            {copy.card.near(done.near)} · {copy.card.top(kmh(done.top, 'moto'))}
          </p>
          <p className="way-done-more">{copy.card.on}</p>
        </div>
      )}
    </>
  );
};

/** Going back is a trip of its own, and the whole ride out would be lost to a stray thumb: it asks once more. Shared with E and the action button (App) */
export const sureHome = { until: 0 };
export const SURE_FOR = 3200;
