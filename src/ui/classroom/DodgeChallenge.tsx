import React from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { sfx } from '../../core/audio/sfx';
import { duels } from '../../core/duel/duelLive';
import { campusNet, crowd } from '../../core/presence/campusNet';
import { classActs } from '../../core/classroom/classroomState';
import { duelRowView } from '../LiveCard';

/**
 * Last Bench Dodge's "Challenge a live player" (the classroom's door view): the live players on campus, each with 🎯 Challenge or why not
 * (older app, cooldown, busy, muted: the live card's own reasons). A pick leaves the room, and once this player is back on campus the
 * invite goes out (App `classActs.challenge`). A window in three parts: one compact head row, a body that scrolls on its own (two columns
 * on a phone on its side), a slim foot (`flex: 0 0 auto`) that never covers it
 */
export const DodgeChallenge: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const all = useCopy();
  const t = all.duel;
  useStore(campusNet); // drawn again when somebody comes or goes
  useStore(duels.state);
  const live = [...crowd.people.values()].filter((p) => !p.away);
  return (
    <section className="dodge-pick class-card class-card-in pointer-events-auto" role="dialog" aria-label={t.challenge}>
      <header className="dodge-pick-head">
        <h2 className="dodge-pick-title">{`🎯 ${t.challenge}`}</h2>
        <button type="button" data-ui-control="true" className="dodge-pick-x" aria-label={all.classroom.back} onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="dodge-pick-body">
        {live.length === 0 ? (
          <p className="dodge-pick-none">{t.nobody}</p>
        ) : (
          <ul className="dodge-pick-list" aria-label={t.challenge}>
            {live.map((p) => {
              const v = duelRowView(duels.block(p, true, 'dodge'), duels.cooldownLeft(p), t);
              return (
                <li key={p.id} className="dodge-pick-row">
                  <span className="dodge-pick-dot" style={{ backgroundColor: p.card.colour }} aria-hidden="true" />
                  <span className="dodge-pick-name">
                    {p.card.name} · {p.card.dept}
                  </span>
                  <button
                    type="button"
                    data-ui-control="true"
                    disabled={v.off}
                    title={v.title}
                    className="live-line dodge-pick-go"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      sfx.unlock();
                      classActs.challenge(p.id);
                    }}
                  >
                    {v.reason ?? `🎯 ${t.challengeOne}`}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="dodge-pick-foot">
        <p>{all.classroom.duel.challengeSub}</p>
      </footer>
    </section>
  );
};
