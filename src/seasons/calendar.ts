import type { SeasonId } from './types';
import { nyWantsChristmas } from './newYear/schedule';

/**
 * When each season is on, in IST. One table, no React: the season registry, the canteen menu and verify all read it.
 *
 * Christmas runs the whole of December and New Year's Day, the way paper stars stay up outside homes in Pondicherry. To switch a season
 * off early, set its `on` to false here; to look at the campus without it, `?season=default`; to preview it, `?season=christmas`.
 */
export const SEASON_CALENDAR: ReadonlyArray<{ id: SeasonId; on: boolean; from: [number, number]; to: [number, number] }> = [
  { id: 'christmas', on: true, from: [12, 1], to: [1, 1] },
  { id: 'pongal', on: true, from: [1, 12], to: [1, 18] },
];

const SEASON_IDS: SeasonId[] = ['default', 'christmas', 'newyear', 'pongal'];

/** [month, day] in IST */
export function istMonthDay(now: Date = new Date()): [number, number] {
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  return [ist.getUTCMonth() + 1, ist.getUTCDate()];
}

const within = ([m, d]: [number, number], from: [number, number], to: [number, number]): boolean => {
  const at = m * 100 + d;
  const a = from[0] * 100 + from[1];
  const b = to[0] * 100 + to[1];
  return a <= b ? at >= a && at <= b : at >= a || at <= b; // a window that runs over New Year
};

export function seasonOn(now: Date = new Date()): SeasonId {
  const md = istMonthDay(now);
  return SEASON_CALENDAR.find((s) => s.on && within(md, s.from, s.to))?.id ?? 'default';
}

/**
 * `?season=` first, then a friend's wish link (`?xmas=1`, festive.ts), a sleigh preview (`?sleigh=`, christmas/sleighRide.ts) or a New Year
 * preview (`?newyear=1`, `&nycountdown=1`, `&nyshow=N`: newYear/schedule.ts; New Year lives in the Christmas season's meshes), then the calendar
 */
export function requestedSeason(search?: string, now?: Date): SeasonId {
  const params = new URLSearchParams(search ?? (typeof window !== 'undefined' ? window.location.search : ''));
  const raw = params.get('season')?.toLowerCase() as SeasonId | undefined;
  return raw && SEASON_IDS.includes(raw) ? raw : params.get('xmas') === '1' || (params.has('sleigh') && params.get('sleigh') !== '0') || nyWantsChristmas(params.toString()) ? 'christmas' : seasonOn(now);
}
