import React, { useEffect, useRef } from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { ptCallout, ptSight, ptSightState } from '../../core/world/ptSight';
import { arrowTurn } from '../ActivityCard';

interface PtCueProps {
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  headingDeg: number;
}

/**
 * PT Sir's chase on the screen: a red mark round the player that points to where he is while he can see them, grey once a corner hides them,
 * and one short line when they slip out of his sight or out of his hands. Never a button, nothing to tap; it is gone with the chase
 */
export const PtCue: React.FC<PtCueProps> = ({ playerPosRef, headingDeg }) => {
  const t = useCopy().pt.cue;
  const state = useStore(ptSightState);
  const callout = useStore(ptCallout);
  const ring = useRef<HTMLDivElement>(null);
  const heading = useRef(headingDeg);
  heading.current = headingDeg;
  const on = state !== 'off';
  useEffect(() => {
    if (!on) return;
    let turned: number | null = null;
    const point = () => {
      const { x, z } = playerPosRef.current;
      const want = arrowTurn(ptSight.x - x, ptSight.z - z, heading.current);
      if (!Number.isFinite(want)) return;
      // the short way round from where it points now
      turned = turned === null ? want : turned + ((((want - turned) % 360) + 540) % 360) - 180;
      ring.current?.style.setProperty('rotate', `${turned.toFixed(1)}deg`);
    };
    point();
    const id = window.setInterval(point, 60);
    return () => window.clearInterval(id);
  }, [on, playerPosRef]);
  if (!on) return null;
  return (
    <div className={`pt-cue is-${state}`} aria-hidden="true">
      {state === 'spotted' && <div className="pt-cue-edge" />}
      <div ref={ring} className="pt-cue-ring">
        <svg viewBox="0 0 200 200">
          <path className="pt-cue-arc" d="M61.4 14.1 A94 94 0 0 1 138.6 14.1" />
          <path className="pt-cue-tip" d="M100 0 L109 12 L91 12 Z" />
        </svg>
      </div>
      {callout && (
        <p key={callout.n} className="pt-cue-call">
          <b>{t[callout.kind].title}</b>
          <span>{t[callout.kind].body}</span>
        </p>
      )}
    </div>
  );
};
