import React from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../core/activities/store';
import { useCopy } from '../core/copy/VibeContext';
import { CAMPUS_LANE, NET_DETAIL, campusNet, campusVia, campusWhere } from '../core/presence/campusNet';

/**
 * How many are on campus right now, this player included, or null when there is nothing to say (never on a channel, `?solo=1`, offline).
 * Everyone held over a reconnect still counts (presence/crowd.ts `hold`), so a hub hand-over never drops the number to 1 and back
 */
export const onlineCount = (s: { on: boolean; others: number; total?: number }): number | null =>
  s.on || s.others > 0 ? Math.max(s.others + 1, s.total ?? 0) : null;
/**
 * When other channels are on campus too (presenceTotal.ts: the hubs' summed total is more than this channel): this channel's own count and
 * the total, for the hint only (the pill itself stays one crisp number on a 360 px strip); else null
 */
export const onlineSplit = (s: { on: boolean; others: number; total?: number }): { here: number; total: number } | null =>
  (s.on || s.others > 0) && (s.total ?? 0) > s.others + 1 ? { here: s.others + 1, total: s.total! } : null;


/** 🟢 18 online, in the top status strip: plain HTML (no draw call), in the strip's own flow so it never overlaps on a 360 px phone */
export const OnlinePill: React.FC = () => {
  const t = useCopy().hud;
  // every hook before the early return: the pill renders nothing off campus and appears on Enter Campus, and a hook first called then
  // is React error #310 ("rendered more hooks than during the previous render"), which blanked the whole page (feat/campus-room)
  const s = useStore(campusNet);
  const via = useStore(campusVia);
  const n = onlineCount(s);
  if (n === null) return null;
  const split = onlineSplit(s);
  // `?net=1` / `?net=do` (a phone test): which network, the room's latency or the channel, and the split; never in a normal game
  const net = NET_DETAIL ? (via.via === 'room' ? t.netRoom(via.ms) : split ? `${t.netPeer(campusWhere().channel)} · ${t.onlineSplit(split.here, split.total)}` : t.netPeer(campusWhere().channel)) : '';
  // a Preview or `?chan=` test lane (campusNet.ts `campusLane`): an amber dot, and the hint says only that lane's players are here
  const said = split ? `${t.onlineHint(n)} (${t.onlineSplit(split.here, split.total)})` : t.onlineHint(n);
  const hint = [said, CAMPUS_LANE ? t.testLane(CAMPUS_LANE) : '', NET_DETAIL && via.why ? t.netWhy(via.why) : ''].filter(Boolean).join('. ');
  return (
    <span className={`hud-strip-item hud-online${CAMPUS_LANE ? ' is-test' : ''}`} role="status" aria-label={hint} title={hint}>
      <span className="hud-online-dot" aria-hidden="true" />
      <span className="hud-online-n">{n}</span>
      <span className="hud-online-word">{net || t.online}</span>
      {/* the read-out again at the bottom for an upright phone (index.css .hud-net-badge), with the fall back's reason code */}
      {net && typeof document !== 'undefined'
        ? createPortal(<span className="hud-net-badge" aria-hidden="true">{via.why ? `${net} · ${via.why}` : net}</span>, document.body)
        : null}
    </span>
  );
};
