import { useEffect, useState } from 'react';
import { useCopy } from '../../core/copy/VibeContext';
import type { ShareOutcome } from '../shareImage';

const COPIED_MS = 3200;

/** A share button's state and its words: `run` makes the picture and hands it out, then the label says how it went for a moment */
export function useShare(idle: string, saved: string): { label: string; busy: boolean; run: (make: () => Promise<ShareOutcome>) => Promise<void> } {
  const t = useCopy().daily;
  const [state, setState] = useState<'idle' | 'busy' | ShareOutcome | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle' || state === 'busy') return;
    const id = window.setTimeout(() => setState('idle'), COPIED_MS);
    return () => window.clearTimeout(id);
  }, [state]);
  const run = async (make: () => Promise<ShareOutcome>) => {
    if (state === 'busy') return;
    setState('busy');
    try {
      setState(await make());
    } catch {
      setState('failed');
    }
  };
  return { label: { idle, busy: t.sharing, shared: t.shared, saved, cancelled: idle, failed: t.shareFailed }[state], busy: state === 'busy', run };
}
