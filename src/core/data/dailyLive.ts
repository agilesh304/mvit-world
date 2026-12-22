import { createStore } from '../activities/store';
import { bankPack, conceptStamp, editionStamp, istDate, readPack, type DailyBank, type DailyPack } from './daily';
import { isPressDay } from './pressDay';
import type { PressDay } from './types';

/**
 * Today's edition, concept and notices on this screen (docs/DAILY_AUTOPILOT.md): at once from the bank that ships with the app, then from our
 * own `/api/daily` when it answers. Asked for on arrival, when the tab comes back and when India's date turns, at most every ten minutes.
 * A failed or odd answer changes nothing: the boards keep what they show. `?day=YYYY-MM-DD` (testing) stays with the bank for that day.
 */
export const daily = createStore<DailyPack | null>(null);
export const DAILY_RECHECK_MS = 10 * 60_000;
const DAILY_RETRY_MS = 60_000;

const SEEN = { edition: 'mvit-daily-seen', concept: 'mvit-concept-seen' } as const;
const savedSeen = (key: string): string => {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
/** What was last read on this device; the NEW dots compare it with today's (daily.ts stamps) */
export const seenEdition = createStore<string>(typeof window === 'undefined' ? '' : savedSeen(SEEN.edition));
export const seenConcept = createStore<string>(typeof window === 'undefined' ? '' : savedSeen(SEEN.concept));
const mark = (key: string, store: typeof seenEdition, stamp: string) => {
  if (store.get() === stamp) return;
  store.set(stamp);
  try {
    window.localStorage.setItem(key, stamp);
  } catch {
    // private browsing: the dot is back on the next visit
  }
};
/** The paper was opened, the board was read */
export const markEditionSeen = (): void => {
  const p = daily.get();
  if (p) mark(SEEN.edition, seenEdition, editionStamp(p.edition));
};
export const markConceptSeen = (): void => {
  const p = daily.get();
  if (p) mark(SEEN.concept, seenConcept, conceptStamp(p.concept));
};
export const editionIsNew = (p: DailyPack | null, seen: string): boolean => !!p && editionStamp(p.edition) !== seen;
export const conceptIsNew = (p: DailyPack | null, seen: string): boolean => !!p && conceptStamp(p.concept) !== seen;

let bank: Promise<DailyBank> | null = null;
/** The bank loads on first use, so it never slows the first frame */
export const loadBank = (): Promise<DailyBank> => (bank ??= import('./dailyBank.json').then((m) => m.default as unknown as DailyBank));

let last = { at: -Infinity, ok: false, busy: false, day: '' };
/** Asks for today's pack if it is time to. `now` from outside for verify */
export async function refreshDaily(fixed: PressDay | null = null, now: number = Date.now()): Promise<void> {
  const day = fixed ?? istDate(now);
  if (daily.get()?.day !== day) {
    try {
      const b = await loadBank();
      if (daily.get()?.day !== day) daily.set(bankPack(b, day));
    } catch (e) {
      console.warn('The daily bank could not be loaded', e);
    }
  }
  if (fixed || last.busy || typeof fetch === 'undefined') return;
  if (last.day === day && now - last.at < (last.ok ? DAILY_RECHECK_MS : DAILY_RETRY_MS)) return;
  last = { at: now, ok: false, busy: true, day };
  try {
    const res = await fetch('/api/daily', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
    const type = res.headers.get('content-type') ?? '';
    const pack = res.ok && type.includes('json') ? readPack(await res.json()) : null;
    if (pack) {
      last.ok = true;
      // the server's date is the right one, even on a phone whose clock is wrong
      if (JSON.stringify(pack) !== JSON.stringify(daily.get())) daily.set(pack);
    }
  } catch {
    // offline, or no `/api` (the dev server): the bank's pack stays
  } finally {
    last.busy = false;
  }
}
/** Verify: forget the last ask and what is shown */
export const forgetDaily = (): void => {
  last = { at: -Infinity, ok: false, busy: false, day: '' };
  daily.set(null);
};

/** Keeps the boards on today while the page is open; returns the stop */
export function watchDaily(override: string | null): () => void {
  const fixed = isPressDay(override) ? override : null;
  const look = () => {
    if (document.visibilityState === 'visible') void refreshDaily(fixed);
  };
  look();
  if (fixed) return () => {};
  const timer = window.setInterval(look, 60_000); // cheap: it only asks when ten minutes or a date have gone by
  document.addEventListener('visibilitychange', look);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', look);
  };
}
