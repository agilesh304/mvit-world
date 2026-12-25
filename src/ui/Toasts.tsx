import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getActivity } from '../core/activities/registry';
import type { LossReason } from '../core/activities/types';
import { snackById } from '../core/canteen/snacks';
import { voice, type Copy, type Vibe } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { penById } from '../core/data/pens';
import type { ProgressEvent } from '../core/data/progressRules';
import type { TwoVoices } from '../core/data/types';
import { TOAST_KEEPS_OFF, toastSpot, type Box } from './toastSpot';

/** Changes to the saved record, plus things that only happen on screen */
export type GameEvent = ProgressEvent | { type: 'activity-lost'; reason: LossReason } | { type: 'say'; title: TwoVoices; body: TwoVoices };

interface Toast {
  key: number;
  event: GameEvent;
}

/** One toast at a time: this long alone, shorter while others wait behind it (the queue keeps the newest few) */
const SECONDS = 4.2;
const SECONDS_QUEUED = 2.2;
const QUEUE = 4;

function textOf(event: GameEvent, copy: Copy, vibe: Vibe): { title: string; body: string } {
  if (event.type === 'briefing-done') return { title: copy.toasts.briefing.title, body: copy.toasts.briefing.body(event.coins) };
  if (event.type === 'task-done') return copy.toasts.task(copy.progress.daily.tasks[event.id], event.coins, event.left);
  if (event.type === 'daily-done') return copy.toasts.daily(event.coins, event.streak, event.attendance);
  if (event.type === 'wear') return copy.toasts.wear(copy.progress.wardrobe.items[event.id].name);
  if (event.type === 'milestone') return copy.toasts.milestone(event.id);
  if (event.type === 'say') return { title: voice(event.title, vibe), body: voice(event.body, vibe) };
  if (event.type === 'activity-lost') return copy.toasts.lost[event.reason];
  if (event.type === 'activity-won') {
    const title = getActivity(event.id)?.title;
    return copy.toasts.won(title ? voice(title, vibe) : event.id, event.seconds, event.coins, event.best);
  }
  if (event.type === 'snack') {
    const snack = snackById(event.id);
    return snack ? { title: copy.toasts.snack(snack.name), body: voice(snack.eaten, vibe) } : { title: event.id, body: '' };
  }
  if (event.type === 'pen') return copy.toasts.pen(voice(penById(event.id).name, vibe));
  if (event.type === 'conduct-bonus') return copy.conduct.bonus(event.coins);
  if (event.type === 'conduct') return { title: copy.conduct.banner[event.reason][0], body: `${event.delta > 0 ? '+' : ''}${event.delta}` };
  return copy.toasts.voted;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const key = useRef(0);
  const push = useCallback((events: GameEvent[]) => {
    const added = events.map((event) => ({ key: ++key.current, event }));
    // the one on screen stays; the queue behind it keeps only the newest
    setToasts((all) => (all.length ? [all[0], ...[...all.slice(1), ...added].slice(-(QUEUE - 1))] : added.slice(-QUEUE)));
  }, []);
  const drop = useCallback((k: number) => setToasts((all) => all.filter((t) => t.key !== k)), []);
  return { toasts, push, drop };
}

const ToastItem: React.FC<{ toast: Toast; queued: boolean; onDrop: (key: number) => void }> = ({ toast, queued, onDrop }) => {
  // Text is looked up while drawing, so a toast on screen follows the General/Local switch too
  const { copy, vibe } = useVibe();
  const { title, body } = textOf(toast.event, copy, vibe);
  useEffect(() => {
    const id = window.setTimeout(() => onDrop(toast.key), (queued ? SECONDS_QUEUED : SECONDS) * 1000);
    return () => window.clearTimeout(id);
  }, [toast.key, queued, onDrop]);
  return (
    <div className="panel toast-in toast-compact w-full py-1.5">
      {/* both wrap, however narrow the place: a toast never loses its end */}
      <p className="font-display text-canary text-[13px] leading-tight font-bold">{title}</p>
      {body && <p className="toast-body text-[12px] leading-snug">{body}</p>}
    </div>
  );
};

/** A window may open or close under a toast: how often the column looks again while it has something to say */
const LOOK_MS = 200;
/** Until a toast has been drawn: two lines of title, two of body */
const GUESS_PX = 76;

/** Puts the column clear of whatever is open (toastSpot.ts); false when there is no room and the toasts have to wait */
function placeColumn(column: HTMLElement): boolean {
  // back to its usual place (the class and index.css) to see whether that is free
  column.classList.remove('is-moved');
  for (const p of ['left', 'right', 'top', 'width']) column.style.removeProperty(p);
  const at = column.getBoundingClientRect();
  const edge = getComputedStyle(column); // its scroll margins are the screen's safe edges (index.css .toast-column)
  const [w, h] = [window.innerWidth, window.innerHeight];
  const usual: Box = { left: at.left, right: at.right, top: at.top, bottom: at.top + Math.max(at.height, GUESS_PX) };
  const room: Box = { left: parseFloat(edge.scrollMarginLeft) || 0, right: w - (parseFloat(edge.scrollMarginRight) || 0), top: Math.min(usual.top, parseFloat(edge.scrollMarginTop) || 0), bottom: h - (parseFloat(edge.scrollMarginBottom) || 0) };
  const open = [...document.querySelectorAll(TOAST_KEEPS_OFF)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  // a standoff's or a toast of chai's shout, or a midnight's last ten seconds, right there: soon over, and nothing is laid across it
  for (const e of document.querySelectorAll('.standoff-shout, .cheers-shout, .ny-ten, .ny-world-place')) {
    const s = e.getBoundingClientRect();
    if (s.width > 0 && s.left < usual.right && s.right > usual.left && s.top < usual.bottom && s.bottom > usual.top) return false;
  }
  const spot = toastSpot(usual, room, open);
  if (spot && spot !== usual) {
    column.classList.add('is-moved');
    column.style.left = `${spot.left}px`;
    column.style.right = 'auto';
    column.style.top = `${spot.top}px`;
    column.style.width = `${spot.right - spot.left}px`;
  }
  return spot !== null;
}

/**
 * One concise toast at a time, top centre; the rest wait their turn (and hurry once something is waiting). The conduct stamp
 * (`children`) sits in the same column right under it, so the two can never overlap. With a window, a drawer or a card open the column keeps
 * to the part of the screen that is free; where a window has all of it, nothing is shown (and no toast's time runs) until it closes
 */
export const Toasts: React.FC<{ toasts: Toast[]; onDrop: (key: number) => void; low?: boolean; stamp?: boolean; children?: React.ReactNode }> = ({ toasts, onDrop, low, stamp = false, children }) => {
  const column = useRef<HTMLDivElement>(null);
  const [wait, setWait] = useState(false);
  const saying = toasts.length > 0 || stamp;
  // on every render of the app, before the picture: a toast that comes with a window open is never seen on it
  useLayoutEffect(() => {
    if (saying && column.current) setWait(!placeColumn(column.current));
  });
  useEffect(() => {
    if (!saying) return;
    const look = () => {
      if (column.current) setWait(!placeColumn(column.current));
    };
    const id = window.setInterval(look, LOOK_MS);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', look);
    };
  }, [saying]);
  return (
  <div
    ref={column}
    role="status"
    aria-live="polite"
    className={`toast-column ${low ? 'is-low' : ''} pointer-events-none fixed inset-x-0 z-[60] mx-auto flex w-[min(88vw,340px)] flex-col items-center gap-2 ${low ? 'top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)]' : 'top-[var(--strip-clear)]'}`}
  >
    {!wait && toasts[0] && <ToastItem key={toasts[0].key} toast={toasts[0]} queued={toasts.length > 1} onDrop={onDrop} />}
    {!wait && children}
  </div>
  );
};
