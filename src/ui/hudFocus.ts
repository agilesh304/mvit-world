import { useEffect } from 'react';
import { createStore, useStore } from '../core/activities/store';
import { thumbStick } from '../core/controller/sprintStick';

/**
 * Sheet focus: while any interactive sheet is open (demo chat, ⚙ settings, the map, a live player's card, a student's profile, the
 * reaction bar) the thumb stick and the bottom-right action slot step aside, so nothing peeks through or under the sheet. Windows that
 * already stop the player (`busy` in App: the board, the paper, the canteen, the wardrobe on the profile card) hide them anyway.
 *
 * Each sheet registers itself by id while it is open; the focus is on while at least one is. The body also gets `sheet-focus`, which
 * index.css uses for the pieces that are plain HTML outside React's reach (none today, kept for seasonal layers).
 */
const open = new Set<string>();
export const sheetFocus = createStore(false);

function publish() {
  const on = open.size > 0;
  sheetFocus.set(on);
  if (typeof document !== 'undefined') document.body?.classList?.toggle('sheet-focus', on);
}

/** Pure bookkeeping, shared with verify: open or close one sheet and say whether the focus is on */
export function setSheetOpen(id: string, on: boolean): boolean {
  if (on) open.add(id);
  else open.delete(id);
  publish();
  return open.size > 0;
}

/** Register a sheet for as long as `on` is true. A sheet that opens under a moving thumb lets go of the stick first */
export function useSheetFocus(id: string, on = true) {
  useEffect(() => {
    if (!on) return;
    thumbStick.release();
    setSheetOpen(id, true);
    return () => {
      setSheetOpen(id, false);
    };
  }, [id, on]);
}

export const useSheetFocused = () => useStore(sheetFocus);
