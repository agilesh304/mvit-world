import React from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { classView, dodgeActs, dodgeHud } from '../../core/classroom/classroomState';
import { COVER } from '../../core/classroom/rules';
import type { ScreenKind } from '../../core/classroom/framing';

/**
 * Last Bench Dodge's HUD over the bench view, in the outdoor HUD's language (dark glass, crimson and gold, the display face in capitals):
 * the score with the best beside it and the wave, the Notebook Cover's state, the keys on a laptop; after a knockout, the scorecard with
 * Retry and Back. Everything reads `dodgeHud`, which the scene changes only on an event
 */
export const DodgeHud: React.FC<{ touch: boolean; kind: ScreenKind }> = ({ touch, kind }) => {
  const copy = useCopy().classroom.dodge;
  const hud = useStore(dodgeHud);
  if (hud.phase === 'idle') return null;
  const line = copy.card.lines.find((l) => hud.score <= l.upTo) ?? copy.card.lines[copy.card.lines.length - 1];
  const card = hud.phase === 'card';
  return (
    <>
      {!card && (
      <div className={`dodge-score dodge-${kind}`} aria-live="polite">
        <div className="dodge-score-main">
          <span className="dodge-score-label">{copy.score}</span>
          <span key={hud.score} className="dodge-score-value">
            {hud.score}
          </span>
        </div>
        <div className="dodge-score-side">
          <span>
            {copy.best} {Math.max(hud.best, hud.score)}
          </span>
          <span className="dodge-wave">{copy.waveTag(hud.wave)}</span>
        </div>
      </div>
      )}
      {!card && (
      <div className={`dodge-cover-chip hud-chip ${hud.cover ? 'dodge-cover-up' : ''} ${hud.unlocked && hud.charges > 0 ? '' : 'dodge-cover-off'}`}>
        <span className="font-display font-extrabold uppercase">{hud.unlocked ? copy.cover : copy.locked(COVER.unlockAt)}</span>
        {hud.unlocked && (
          <span className="dodge-charges" aria-label={`${hud.charges}`}>
            {Array.from({ length: COVER.charges }, (_, i) => (
              <i key={i} className={i < hud.charges ? 'on' : ''} />
            ))}
          </span>
        )}
        {!touch && hud.unlocked && <span className="hud-keytag">[Space]</span>}
      </div>
      )}
      {!touch && hud.phase === 'play' && <p className="dodge-keys">{copy.keys}</p>}
      {card && (
        <section className={`class-card class-card-in dodge-card dodge-card-${kind} pointer-events-auto`} aria-live="assertive">
          <p className="class-card-tag">{copy.card.title}</p>
          <div className="dodge-card-score">
            <span className="dodge-card-value">{hud.score}</span>
            <span className="dodge-card-label">{copy.card.score}</span>
          </div>
          {hud.newBest ? <p className="dodge-card-best dodge-card-new">{copy.card.newBest}</p> : <p className="dodge-card-best">{`${copy.card.best} ${hud.best}`}</p>}
          <dl className="dodge-card-stats">
            <div>
              <dt>{copy.card.close}</dt>
              <dd>{hud.close}</dd>
            </div>
            <div>
              <dt>{copy.card.blocks}</dt>
              <dd>{hud.blocks}</dd>
            </div>
            <div>
              <dt>{copy.card.wave}</dt>
              <dd>{hud.wave + 1}</dd>
            </div>
          </dl>
          <p className="class-card-body">{line.text}</p>
          <div className="dodge-card-actions">
            <button
              type="button"
              data-ui-control="true"
              className="class-choice class-choice-main"
              onClick={(e) => {
                e.currentTarget.blur();
                sfx.unlock();
                dodgeActs.retry();
              }}
            >
              <span className="class-choice-label">{copy.card.retry}</span>
              {!touch && <span className="hud-keytag">[R]</span>}
            </button>
            <button type="button" data-ui-control="true" className="class-choice" onClick={() => classView.set('door')}>
              <span className="class-choice-label">{copy.card.back}</span>
              {!touch && <span className="hud-keytag">[Esc]</span>}
            </button>
          </div>
        </section>
      )}
    </>
  );
};
