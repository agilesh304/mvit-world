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

const SECONDS = 5;

function textOf(event: GameEvent, copy: Copy, vibe: Vibe): { title: string; body: string } {
  if (event.type === 'briefing-done') return { title: copy.toasts.briefing.title, body: copy.toasts.briefing.body(event.coins, event.streak, event.attendance) };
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
    setToasts((all) => [...all, ...added].slice(-3));
  }, []);
  const drop = useCallback((k: number) => setToasts((all) => all.filter((t) => t.key !== k)), []);
  return { toasts, push, drop };
}

const ToastItem: React.FC<{ toast: Toast; onDrop: (key: number) => void }> = ({ toast, onDrop }) => {
  // Text is looked up while drawing, so a toast on screen follows the General/Local switch too
  const { copy, vibe } = useVibe();
  const { title, body } = textOf(toast.event, copy, vibe);
  useEffect(() => {
    const id = window.setTimeout(() => onDrop(toast.key), SECONDS * 1000);
    return () => window.clearTimeout(id);
  }, [toast.key, onDrop]);
  return (
    <div className="panel toast-in w-full px-4 py-2.5">
      <p className="font-display text-canary text-[15px] font-bold">{title}</p>
      <p className="text-[13px] leading-snug">{body}</p>
    </div>
  );
};

export const Toasts: React.FC<{ toasts: Toast[]; onDrop: (key: number) => void }> = ({ toasts, onDrop }) => (
  <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] mx-auto flex w-[min(92vw,360px)] flex-col gap-2">
    {toasts.map((t) => (
      <ToastItem key={t.key} toast={t} onDrop={onDrop} />
    ))}
  </div>
);
