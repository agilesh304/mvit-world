import React from 'react';
import { useStore } from '../../core/activities/store';
import { useCopy } from '../../core/copy/VibeContext';
import { ptSightState } from '../../core/world/ptSight';

/**
 * PT Sir's state for the HUD (App works it out from ptSir.ts): `patrol` while a meter below 50 has him on his rounds, `night` for the Night
 * Duty patrol after his hours, `rounds` all through Arrear Clearance, `chase` while he whistles or runs. null once the meter is back to 50, after an escape (his cooldown) or a lap
 */
export type PtWarning = 'patrol' | 'night' | 'chase' | 'rounds' | null;

/** The warning under the ID chip: a pulsing pill, red while he chases. Not a button: it only tells */
export const PtWarningChip: React.FC<{ warning: PtWarning; isTouchDevice: boolean }> = ({ warning, isTouchDevice }) => {
  const t = useCopy().pt.warning;
  const hidden = useStore(ptSightState) === 'hidden';
  if (!warning) return null;
  const text = warning === 'chase' ? (hidden ? t.hidden : t.chase(isTouchDevice)) : t[warning];
  return (
    <div role="status" aria-live="polite" aria-label={`${t.label}: ${text}`} className={`pt-warning pt-warning-${warning}`}>
      <span className="pt-warning-dot" aria-hidden="true" />
      <span className="pt-warning-icon" aria-hidden="true">
        {warning === 'night' ? '🌙' : '📣'}
      </span>
      <span className="pt-warning-text">{text}</span>
    </div>
  );
};
