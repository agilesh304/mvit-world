/**
 * Where a toast goes so that it never lies on an open window, drawer or card (Toasts.tsx measures, this decides). Pure: verify plays it
 * for every screen.
 */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Everything a toast keeps off: windows, drawers and the cards that open over the campus. Not the layers that have the whole screen for a scene */
export const TOAST_KEEPS_OFF =
  '.tac-panel, [role="dialog"]:not(.cutscene):not(.hud-edit), [role="alertdialog"], .duel-bar, .live-card, .person-card, .chat-sheet, .settings-drawer, .map-panel, .spawn-panel, .squad-panel, .festive-card';

/** Room between a toast and what is open */
export const TOAST_GAP = 10;
/** Narrower than this a toast is a column of single words: it goes elsewhere, or waits */
export const TOAST_MIN = 200;

const hits = (a: Box, b: Box, gap: number): boolean => a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;

/**
 * `usual`: the toast in its usual place, `room`: the screen inside its safe edges, `open`: what is open. Its usual place when that is free;
 * else beside what is open (left, then right), as near the middle as it can be and narrower if it must; else under or over it; else null:
 * a window has the whole screen, and the toast waits until it is closed
 */
export function toastSpot(usual: Box, room: Box, open: readonly Box[]): Box | null {
  if (!open.some((o) => hits(usual, o, TOAST_GAP))) return usual;
  const width = usual.right - usual.left;
  const height = usual.bottom - usual.top;
  // only what stands at the toast's height narrows the free strips beside it
  const beside = open.filter((o) => o.top < usual.bottom + TOAST_GAP && o.bottom > usual.top - TOAST_GAP);
  const strips: Array<[number, number]> = [
    [room.left, Math.min(...beside.map((o) => o.left)) - TOAST_GAP],
    [Math.max(...beside.map((o) => o.right)) + TOAST_GAP, room.right],
  ];
  for (const [from, to] of strips) {
    const w = Math.min(width, to - from);
    if (w < Math.min(TOAST_MIN, width)) continue;
    const left = Math.min(Math.max(usual.left, from), to - w);
    return { left, right: left + w, top: usual.top, bottom: usual.bottom };
  }
  const under = Math.max(...open.map((o) => o.bottom)) + TOAST_GAP;
  if (under + height <= room.bottom) return { ...usual, top: under, bottom: under + height };
  const over = Math.min(...open.map((o) => o.top)) - TOAST_GAP;
  if (over - height >= room.top) return { ...usual, top: over - height, bottom: over };
  return null;
}
