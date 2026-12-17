import type { TaskId } from './dailyTasks';

/**
 * For the few tasks whose moment does not pass through a progress rule (sitting on a bench, a Ground League final whistle): the scene
 * says so here and App books it with `task()` of useProgress. Tasks that already go through a rule (a win, a purchase, a conduct
 * reason) are booked inside the rule's own call in hooks.ts, not here.
 */
type Listener = (id: TaskId) => void;
const listeners = new Set<Listener>();

export function signalTask(id: TaskId): void {
  for (const l of listeners) l(id);
}

export function onTaskSignal(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
