import { createStore } from '../activities/store';
import { visitsHere } from './visits';

/**
 * New Year's lanterns tonight (functions/api/lanterns.ts, supabase/004_lanterns.sql): each wish lantern this player lets go is counted
 * (`POST`), and the Celebrate bar and the HAPPY NEW YEAR card read the total (`GET`, at most every half minute). Only our own `/api/lanterns`
 * is called, never Supabase.
 *
 * `null` until a real total arrives, and it stays `null` (the pill hidden, nothing in the console) where there is no such server (`vite dev`,
 * the headless shots: `visitsHere`) and where 004_lanterns.sql has not been run (`{ lanterns: null }`).
 */
export const lanterns = createStore<number | null>(null);

/** The total from the endpoint's answer: a whole number from 0 up, else null */
export function lanternsOf(body: unknown): number | null {
  const n = body && typeof body === 'object' ? (body as { lanterns?: unknown }).lanterns : null;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

const here = () => typeof fetch !== 'undefined' && typeof location !== 'undefined' && visitsHere(location.hostname, location.search);
let readAt = -1e9;

function ask(method: 'GET' | 'POST'): void {
  fetch('/api/lanterns', { method, headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: unknown) => {
      const n = lanternsOf(body);
      if (n !== null) lanterns.set(Math.max(n, lanterns.get() ?? 0));
    })
    .catch(() => undefined);
}

/** Read the total, at most every 30 s */
export function loadLanterns(now = Date.now()): void {
  if (!here() || now - readAt < 30e3) return;
  readAt = now;
  ask('GET');
}

/** One lantern let go here: counted (Production only, during the party: the endpoint decides) and the total read back */
export function countLantern(): void {
  if (!here()) return;
  readAt = Date.now();
  ask('POST');
}
