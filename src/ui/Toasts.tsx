import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getActivity } from '../core/activities/registry';
import type { LossReason } from '../core/activities/types';
import { snackById } from '../core/canteen/snacks';
import { voice, type Copy, type Vibe } from '../core/copy/dictionary';
import { useVibe } from '../core/copy/VibeContext';
import { penById } from '../core/data/pens';
import type { ProgressEvent } from '../core/data/progressRules';
import type { TwoVoices } from '../core/data/types';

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
    <div className="panel toast-in toast-compact w-full px-3 py-1.5">
      {/* a toast with a body keeps its title to one line; a title alone (a one-line notice) may wrap rather than lose its end */}
      <p className={`font-display text-canary text-[13px] leading-tight font-bold ${body ? 'truncate' : ''}`}>{title}</p>
      {body && <p className="toast-body text-[12px] leading-snug">{body}</p>}
    </div>
  );
};

/**
 * One concise toast at a time, top centre; the rest wait their turn (and hurry once something is waiting). The conduct stamp
 * (`children`) sits in the same column right under it, so the two can never overlap
 */
export const Toasts: React.FC<{ toasts: Toast[]; onDrop: (key: number) => void; low?: boolean; children?: React.ReactNode }> = ({ toasts, onDrop, low, children }) => (
  <div
    role="status"
    aria-live="polite"
    className={`toast-column ${low ? 'is-low' : ''} pointer-events-none fixed inset-x-0 z-[60] mx-auto flex w-[min(88vw,340px)] flex-col items-center gap-2 ${low ? 'top-[calc(max(0.75rem,env(safe-area-inset-top))+96px)]' : 'top-[var(--strip-clear)]'}`}
  >
    {toasts[0] && <ToastItem key={toasts[0].key} toast={toasts[0]} queued={toasts.length > 1} onDrop={onDrop} />}
    {children}
  </div>
);
