import React from 'react';
import { useStore } from '../core/activities/store';
import type { ActivitySession } from '../core/activities/types';
import { voice } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';

export const METRES_PER_UNIT = 1.2;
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
  // a compact timer chip in the corner: arrow, clock, steps and distance on one line, the objective as one short line under it
  return (
    <section
      data-ui-control="true"
      aria-label={voice(session.plugin.title, vibe)}
      title={voice(status.objective, vibe)}
      className="panel pointer-events-auto flex max-w-[200px] items-center gap-2 py-1 pr-0.5 pl-1.5 sm:max-w-[230px]"
    >
      <svg width="22" height="22" viewBox="-14 -14 28 28" className="shrink-0" aria-hidden="true">
        <circle r="13" fill="#1c2328" />
        {target && <path d="M0,-9 L6,6 L0,2.5 L-6,6 Z" fill="#f0c51c" transform={`rotate(${arrowTurn(dx, dz, headingDeg).toFixed(0)})`} />}
      </svg>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="flex items-baseline gap-1.5 whitespace-nowrap tabular-nums">
          {clock !== null && (
            <span className={`font-display text-[15px] font-bold ${clock <= HURRY_SECONDS ? 'text-canary' : ''}`}>
              ⏱ {Math.floor(clock / 60)}:{String(clock % 60).padStart(2, '0')}
            </span>
          )}
          <span className="text-steel-dim text-[11px]">
            {Math.min(done + 1, total)}/{total}
            {target && ` · ${copy.activity.metres(Math.round(Math.hypot(dx, dz) * METRES_PER_UNIT))}`}
          </span>
        </p>
        <p className="line-clamp-3 text-[11px] [@media(max-height:480px)]:hidden">{voice(status.objective, vibe)}</p>
        {session.plugin.sprintHint && <p className="text-canary truncate text-[10px] font-semibold">{copy.activity.sprint(isTouchDevice)}</p>}
      </div>
      <button type="button" onClick={onQuit} aria-label={copy.activity.quit} title={copy.activity.quit} className="text-steel-dim hover:bg-slate-line grid h-9 w-8 shrink-0 place-items-center rounded-lg text-[13px]">
        ✕
      </button>
    </section>
  );
};
