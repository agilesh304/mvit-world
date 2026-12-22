import { useLayoutEffect, useRef, useState } from 'react';
import { useCopy } from '../core/copy/VibeContext';
import { useStore, type Store } from '../core/activities/store';

/** Where the pill may stand, in order: under the strip's line (top centre, left, right), else the middle (an upright phone), else the foot */
export const PILL_SPOTS = ['tc', 'tl', 'tr', 'mc', 'bc'] as const;
export type PillSpot = (typeof PILL_SPOTS)[number];
/** What the pill must never cover: anything tapped, and the HUD's blocks (the strip, a duel's top, the kits) */
export const PILL_CLEAR =
  'button, a[href], input, textarea, select, [role="button"], .hud-strip, .hud-minimap, .dduel-top, .dduel-kit, .dodge-pad, [data-hud], .tac-sheet, .squad-side, .toast-in';

type Box = { left: number; top: number; right: number; bottom: number };
const cover = (a: Box, b: Box): number => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** The first spot where the pill covers nothing in `others`, else the one that covers least (pure: verify plays it) */
export function pickSpot(boxAt: (spot: PillSpot) => Box, others: readonly Box[]): PillSpot {
  let best: PillSpot = PILL_SPOTS[0];
  let least = Infinity;
  for (const spot of PILL_SPOTS) {
    const p = boxAt(spot);
    const c = others.reduce((sum, o) => sum + (cover(p, o) > 1 ? cover(p, o) : 0), 0);
    if (c === 0) return spot;
    if (c < least) [best, least] = [spot, c];
  }
  return best;
}

/**
 * "Update available · Tap to reload" (core/pwa/updateCheck.ts found a newer build while the player is busy: campus, a game, a duel, a
 * window). Never reloads by itself; the tap reloads, × hides it until a newer build still. It stands under the strip's line
 * (`--strip-clear`) where it covers nothing tapped (`pickSpot`, looked at again every 1.5 s and on a resize); plain HTML, no backdrop-filter.
 */
export const UpdatePill: React.FC<{ found: Store<string | null> }> = ({ found }) => {
  const copy = useCopy().update;
  const entry = useStore(found);
  const [hidden, setHidden] = useState<string | null>(null);
  const [spot, setSpot] = useState<PillSpot>('tc');
  const ref = useRef<HTMLDivElement>(null);
  const shown = !!entry && hidden !== entry;
  useLayoutEffect(() => {
    if (!shown) return;
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const others: Box[] = [];
      for (const o of Array.from(document.querySelectorAll<HTMLElement>(PILL_CLEAR))) {
        if (el.contains(o) || o.contains(el)) continue;
        const s = getComputedStyle(o);
        if (s.display === 'none' || s.visibility === 'hidden') continue; // a toast fading in (opacity 0) still counts
        const r = o.getBoundingClientRect();
        if (r.width > 2 && r.height > 2) others.push(r);
      }
      const was = el.dataset.spot;
      const pick = pickSpot((at) => {
        el.dataset.spot = at;
        return el.getBoundingClientRect();
      }, others);
      el.dataset.spot = was ?? pick;
      setSpot(pick);
    };
    place();
    // at once when something new mounts (a toast, a duel's bar, a window), batched to one frame; and every 1.5 s for what moved
    let frame = 0;
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(() => ((frame = 0), place()));
    };
    const watch = new MutationObserver(soon);
    watch.observe(document.body, { childList: true, subtree: true });
    const timer = window.setInterval(place, 1500);
    window.addEventListener('resize', place);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
      window.removeEventListener('resize', place);
    };
  }, [shown]);
  if (!shown) return null;
  return (
    <div ref={ref} className="update-pill" data-spot={spot} role="status">
      <button type="button" className="update-pill-go" onClick={() => location.reload()}>
        <span className="update-pill-dot" aria-hidden="true" />
        <span>{copy.found}</span>
        <span className="update-pill-sep" aria-hidden="true">·</span>
        <b>{copy.tap}</b>
      </button>
      <button type="button" className="update-pill-x" aria-label={copy.later} title={copy.later} onClick={() => setHidden(entry)}>
        ×
      </button>
    </div>
  );
};
