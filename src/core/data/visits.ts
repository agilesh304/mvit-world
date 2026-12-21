import { createStore } from '../activities/store';

/**
 * The campus visit counter on this device (functions/api/visits.ts, supabase/003_visits.sql): once per browser session it counts this visit
 * (`POST`), and a refresh in the same tab only reads the total (`GET`), so reloading never inflates it. Only our own `/api/visits` is called,
 * never Supabase or a badge service.
 *
 * `null` until a real total arrives, and it stays `null` (the pill hidden, nothing in the console) where there is no such server: `vite dev`
 * and the headless shots never ask (`visitsHere`), and a Supabase without 003_visits.sql answers `{ visits: null }`.
 */
export const visits = createStore<number | null>(null);

const COUNTED = 'mvit-visit-counted';

/** Our Pages hosts (Production and the Preview deploys), or anywhere with `?visits=1` (wrangler pages dev) */
export function visitsHere(host: string, search: string): boolean {
  return host === 'mvit-world.pages.dev' || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host) || new URLSearchParams(search).get('visits') === '1';
}

/** The total from the endpoint's answer: a whole number from 0 up, else null */
export function visitsOf(body: unknown): number | null {
  const n = body && typeof body === 'object' ? (body as { visits?: unknown }).visits : null;
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

const session = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null; // storage blocked: count every load rather than throw
  }
};

let asked = false;
/** Once per page load: count the visit if this tab has not yet, else read the total */
export function loadVisits(): void {
  if (asked || typeof fetch === 'undefined' || typeof location === 'undefined' || !visitsHere(location.hostname, location.search)) return;
  asked = true;
  const store = session();
  const count = store?.getItem(COUNTED) !== '1';
  fetch('/api/visits', { method: count ? 'POST' : 'GET', headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: unknown) => {
      const n = visitsOf(body);
      if (n === null) return;
      // marked only once a count went through: with the counter not set up yet, the next load tries again
      if (count) {
        try {
          store?.setItem(COUNTED, '1');
        } catch {
          // full or blocked: this tab may count again on a reload, which is harmless
        }
      }
      visits.set(n);
    })
    .catch(() => undefined);
}

/** Verify: forget this page load's ask */
export const forgetVisitsAsk = (): void => {
  asked = false;
};

/** `101` → `101`, `12345` → `12,345` */
export const formatVisits = (n: number): string => n.toLocaleString('en-US');
