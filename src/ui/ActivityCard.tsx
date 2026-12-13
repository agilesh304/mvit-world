import React from 'react';
import { useStore } from '../core/activities/store';
import type { ActivitySession } from '../core/activities/types';
import { voice } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';

const METRES_PER_UNIT = 1.2;
const HURRY_SECONDS = 15;

/** Clockwise turn, in degrees, of an arrow that starts out pointing straight ahead. Heading 0 looks along -Z and grows to the left */
export const arrowTurn = (dx: number, dz: number, headingDeg: number): number => headingDeg - (Math.atan2(-dx, -dz) * 180) / Math.PI;

interface ActivityCardProps {
  session: ActivitySession;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  headingDeg: number;
  isTouchDevice: boolean;
  onQuit: () => void;
}

/** The running activity in the corner of the screen: clock, next stop, and an arrow that points there */
export const ActivityCard: React.FC<ActivityCardProps> = ({ session, playerPosRef, headingDeg, isTouchDevice, onQuit }) => {
  const { vibe, copy } = useVibe();
  const status = useStore(session.status);
  if (!status) return null;
  const { target, secondsLeft, done, total } = status;
  const { x, z } = playerPosRef.current;
  const [dx, dz] = target ? [target.x - x, target.z - z] : [0, 0];
  const clock = secondsLeft === null ? null : Math.ceil(secondsLeft);
  return (
    <section data-ui-control="true" aria-label={voice(session.plugin.title, vibe)} className="panel pointer-events-auto flex w-[188px] items-center gap-2.5 py-2 pr-1 pl-2.5 sm:w-[240px]">
      <svg width="28" height="28" viewBox="-14 -14 28 28" className="shrink-0" aria-hidden="true">
        <circle r="13" fill="#1c2328" />
        {target && <path d="M0,-9 L6,6 L0,2.5 L-6,6 Z" fill="#f0c51c" transform={`rotate(${arrowTurn(dx, dz, headingDeg).toFixed(0)})`} />}
      </svg>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-baseline gap-2 tabular-nums">
          {clock !== null && (
            <span className={`font-display text-[18px] font-bold ${clock <= HURRY_SECONDS ? 'text-canary' : ''}`}>
              {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}
            </span>
          )}
          <span className="text-steel-dim text-[12px]">
            {Math.min(done + 1, total)}/{total}
            {target && `, ${copy.activity.metres(Math.round(Math.hypot(dx, dz) * METRES_PER_UNIT))}`}
          </span>
        </p>
        <p className="text-[12px]">{voice(status.objective, vibe)}</p>
        {session.plugin.sprintHint && <p className="text-canary text-[11px] font-semibold">{copy.activity.sprint(isTouchDevice)}</p>}
      </div>
      <button type="button" onClick={onQuit} aria-label={copy.activity.quit} title={copy.activity.quit} className="text-steel-dim hover:bg-slate-line grid h-11 w-9 shrink-0 place-items-center rounded-lg">
        ✕
      </button>
    </section>
  );
};
