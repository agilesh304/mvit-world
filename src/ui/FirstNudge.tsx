import React, { useEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { NUDGE, pickNudge, type NudgeTarget, type Playable } from '../core/world/playables';
import { crowd } from '../core/presence/campusNet';
import { METRES_PER_UNIT, arrowTurn } from './ActivityCard';

interface FirstNudgeProps {
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  headingDeg: number;
  list: readonly Playable[];
  /** arrived, closed, or its time is up: it does not come back */
  onDone: () => void;
}

/**
 * The first visit's one hint: a chip among the others in the corner, an arrow and the metres to the nearest thing to play, or to a live player
 * if one is close. It goes as soon as the player gets there, or by its ✕
 */
export const FirstNudge: React.FC<FirstNudgeProps> = ({ playerPosRef, headingDeg, list, onDone }) => {
  const copy = useCopy();
  const [goal, setGoal] = useState<{ t: NudgeTarget; metres: number } | null>(null);
  const was = useRef<NudgeTarget | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const started = performance.now();
    const look = () => {
      const { x, z } = playerPosRef.current;
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const people = [...crowd.people.values()].filter((p) => p.placed && !p.away && !p.inMatch).map((p) => ({ id: p.id, name: p.card.name, x: p.x, z: p.z }));
      const t = pickNudge(x, z, list, people, was.current);
      was.current = t;
      const d = t ? Math.hypot(t.x - x, t.z - z) : Infinity;
      if ((t && d <= t.reach) || performance.now() - started > NUDGE.lasts * 1000) return done.current();
      setGoal(t && { t, metres: Math.round(d * METRES_PER_UNIT) });
    };
    look();
    const id = window.setInterval(look, 400);
    return () => window.clearInterval(id);
  }, [list, playerPosRef]);
  if (!goal) return null;
  const { x, z } = playerPosRef.current;
  const { t, metres } = goal;
  const colour = t.kind === 'play' ? list.find((p) => p.id === t.id)?.colour : '#5fe0a0';
  const name = t.kind === 'play' ? copy.play.names[t.id] : copy.play.meet(t.name);
  return (
    <div className="first-nudge pointer-events-auto" data-ui-control="true" role="status">
      <svg width="24" height="24" viewBox="-14 -14 28 28" aria-hidden="true">
        <circle r="13" fill="#14191d" />
        <path d="M0,-9 L6,6 L0,2.5 L-6,6 Z" fill={colour} transform={`rotate(${arrowTurn(t.x - x, t.z - z, headingDeg).toFixed(0)})`} />
      </svg>
      <span className="first-nudge-text">
        <b>{name}</b> <i>{copy.activity.metres(metres)}</i>
      </span>
      <button type="button" aria-label={copy.play.close} title={copy.play.close} onClick={onDone}>
        ✕
      </button>
    </div>
  );
};
