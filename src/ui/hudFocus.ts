import { useEffect } from 'react';
import { createStore, useStore } from '../core/activities/store';
import { thumbStick } from '../core/controller/sprintStick';

/**
 * Sheet focus: while any interactive sheet is open (demo chat, ⚙ settings, the map, a live player's card, a student's profile, the
 * reaction bar) the thumb stick and the bottom-right action slot step aside, so nothing peeks through or under the sheet. Windows that
 * already stop the player (`busy` in App: the board, the paper, the canteen, the wardrobe on the profile card) hide them anyway.
 *
 * Each sheet registers itself by id while it is open; the focus is on while at least one is. The body also gets `sheet-focus`, which
 * index.css uses for the pieces that are plain HTML outside React's reach (none today, kept for seasonal layers), and `sheet-<id>` for
 * each open sheet: the cards that stand in the top-left corner (`PERSON_SHEETS`) put the place's name and the chips under them away
 * (index.css `.sheet-live-card .hud-top-loc`), so nothing of the HUD reads through them.
 */
/** The sheets drawn down the left edge, over the place's name and the ID chip: those two step aside while one is open */
export const PERSON_SHEETS = ['live-card', 'profile', 'chat'] as const;
/** The body's classes for the sheets open now (verify) */
export const sheetClasses = (ids: Iterable<string>): string[] => [...ids].map((id) => `sheet-${id}`);
const open = new Set<string>();
export const sheetFocus = createStore(false);

let shown: string[] = [];
function publish() {
  const on = open.size > 0;
  sheetFocus.set(on);
  if (typeof document === 'undefined') return;
  const list = document.body?.classList;
  list?.toggle('sheet-focus', on);
  const next = sheetClasses(open);
  for (const c of shown) if (!next.includes(c)) list?.remove(c);
  for (const c of next) list?.add(c);
  shown = next;
}

/** Pure bookkeeping, shared with verify: open or close one sheet and say whether the focus is on */
export function setSheetOpen(id: string, on: boolean): boolean {
  if (on) open.add(id);
  else open.delete(id);
  publish();
  return open.size > 0;
}

/** Which sheets hold the focus now (verify) */
export const openSheets = (): string[] => [...open];

/**
 * A soft keyboard can leave the page scrolled when it closes (the browser pans the page to keep a focused input above it), which carries
 * the fixed HUD with it, and an `overflow: hidden` root can never be scrolled back by hand. Every sheet with an input calls this when it
 * closes, and the overlay boundary when one fails: the page goes back to where the game draws it
 */
export function resetPageScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    if (window.scrollX || window.scrollY) window.scrollTo?.(0, 0);
    for (const el of [document.scrollingElement, document.documentElement, document.body, document.getElementById?.('root'), document.getElementById?.('root')?.firstElementChild]) {
      if (el && (el.scrollTop || el.scrollLeft)) {
        el.scrollTop = 0;
        el.scrollLeft = 0;
      }
    }
  } catch {
    // best effort: never in the way of closing
  }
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
