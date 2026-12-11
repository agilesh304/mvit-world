import { useCallback, useRef, useState } from 'react';
import { createStore } from './store';
import type { ActivityPlugin, ActivityResult, ActivitySession, ActivityStatus } from './types';

/** One activity at a time. Starting another replaces the first without a result */
export function useActivity(onEnd: (plugin: ActivityPlugin, result: ActivityResult) => void) {
  const [session, setSession] = useState<ActivitySession | null>(null);
  const live = useRef<ActivitySession | null>(null); // the truth between two renders, so a result can never count twice
  const notify = useRef(onEnd);
  notify.current = onEnd;

  const finish = useCallback((result: ActivityResult) => {
    const ended = live.current;
    if (!ended) return;
    live.current = null;
    setSession(null);
    notify.current(ended.plugin, result);
  }, []);

  const start = useCallback(
    /** `options` are the choices made in the lobby; the Scene finds them in session.memory.options */
    (plugin: ActivityPlugin, options?: unknown) => {
      if (plugin.status !== 'open' || !plugin.Scene) return;
      live.current = { nonce: Date.now(), plugin, status: createStore<ActivityStatus | null>(null), memory: { options } };
      setSession(live.current);
    },
    []
  );

  return { session, start, finish };
}
