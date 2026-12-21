import React from 'react';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { campusNet } from '../core/presence/campusNet';

/**
 * How many are on campus right now, this player included, or null when there is nothing to say (never on a channel, `?solo=1`, offline).
 * Everyone held over a reconnect still counts (presence/crowd.ts `hold`), so a hub hand-over never drops the number to 1 and back
 */
export const onlineCount = (s: { on: boolean; others: number }): number | null => (s.on || s.others > 0 ? s.others + 1 : null);

/** 🟢 6 online, in the top status strip: plain HTML (no draw call), in the strip's own flow so it never overlaps on a 360 px phone */
export const OnlinePill: React.FC = () => {
  const t = useCopy().hud;
  const n = onlineCount(useStore(campusNet));
  if (n === null) return null;
  return (
    <span className="hud-strip-item hud-online" role="status" aria-label={t.onlineHint(n)} title={t.onlineHint(n)}>
      <span className="hud-online-dot" aria-hidden="true" />
      <span className="hud-online-n">{n}</span>
      <span className="hud-online-word">{t.online}</span>
    </span>
  );
};
