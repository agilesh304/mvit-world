import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Copy } from '../core/copy/dictionary';
import { useCopy } from '../core/copy/VibeContext';
import type { ProgressEvent } from '../core/data/progressRules';

interface Toast {
  key: number;
  event: ProgressEvent;
}

const SECONDS = 5;

function textOf(event: ProgressEvent, copy: Copy): { title: string; body: string } {
  if (event.type === 'briefing-done') return { title: copy.toasts.briefing.title, body: copy.toasts.briefing.body(event.coins, event.streak, event.attendance) };
  if (event.type === 'milestone') return copy.toasts.milestone(event.id);
  return copy.toasts.voted;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const key = useRef(0);
  const push = useCallback((events: ProgressEvent[]) => {
    const added = events.map((event) => ({ key: ++key.current, event }));
    setToasts((all) => [...all, ...added].slice(-3));
  }, []);
  const drop = useCallback((k: number) => setToasts((all) => all.filter((t) => t.key !== k)), []);
  return { toasts, push, drop };
}

const ToastItem: React.FC<{ toast: Toast; onDrop: (key: number) => void }> = ({ toast, onDrop }) => {
  // Text is looked up while drawing, so a toast on screen follows the General/Local switch too
  const { title, body } = textOf(toast.event, useCopy());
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
