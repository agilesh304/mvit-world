import { createStore } from '../core/activities/store';
import { isPreviewHost } from '../core/net/host';
import { AUTO_MODES, readSeasonModes, type SeasonModes, type SwitchedSeason } from './modes';
import type { SeasonId } from './types';
import { nyPreview, readNyFlags } from './newYear/schedule';
import { PONGAL } from './pongal/days';

/**
 * When each season is on, in IST. One table, no React: the season registry, the canteen menu and verify all read it.
 *
 * Christmas runs from December 1 to the end of December 29; New Year takes the campus over at 00:00 on December 30 and is gone when January 3
 * begins; Pongal has it from 00:00 on January 14 to the end of January 17 (its four days, seasons/pongal/days.ts). All by themselves, every
 * year. To look at the campus without a season, `?season=default`; to preview one, `?season=christmas`.
 *
 * Without a deploy: Supabase's `campus_seasons` (supabase/003_daily_autopilot.sql) can hold any of them on or off, whatever the date. The
 * switches come with `/api/config` (`takeSeasonModes`) and the last ones known are kept on the device, so the next visit starts right.
 */
export const SEASON_CALENDAR: ReadonlyArray<{ id: SwitchedSeason; on: boolean; from: [number, number]; to: [number, number] }> = [
  { id: 'christmas', on: true, from: [12, 1], to: [12, 29] },
  { id: 'newyear', on: true, from: [12, 30], to: [1, 2] },
  { id: 'pongal', on: true, from: PONGAL.from, to: PONGAL.to },
];

const SEASON_IDS: SeasonId[] = ['default', 'christmas', 'newyear', 'pongal'];
/** `?season=` shows these early on Preview and local pages only: on the live site they come by their date, or by the switch */
const PREVIEW_ONLY: readonly SeasonId[] = ['newyear', 'pongal'];

const MODES_KEY = 'mvit-seasons';
const savedModes = (): SeasonModes => {
  try {
    return readSeasonModes(JSON.parse(window.localStorage.getItem(MODES_KEY) ?? 'null'));
  } catch {
    return AUTO_MODES;
  }
};
/** The switches as last heard */
export const seasonModes = createStore<SeasonModes>(typeof window === 'undefined' ? AUTO_MODES : savedModes());
/** The switches from `/api/config`. Without an answer nothing is changed: a short outage never ends an event */
export function takeSeasonModes(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const next = readSeasonModes(raw);
  const now = seasonModes.get();
  if (next.christmas === now.christmas && next.newyear === now.newyear && next.pongal === now.pongal) return;
  try {
    window.localStorage.setItem(MODES_KEY, JSON.stringify(next));
  } catch {
    // private browsing: they are asked for again on the next visit
  }
  seasonModes.set(next);
}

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

/** The season on at a moment, by the calendar and the switches. Christmas and New Year held on together: Christmas, with New Year inside it */
export function seasonOn(now: Date = new Date(), modes: SeasonModes = AUTO_MODES): SeasonId {
  const md = istMonthDay(now);
  return SEASON_CALENDAR.find((s) => modes[s.id] === 'on' || (modes[s.id] === 'auto' && s.on && within(md, s.from, s.to)))?.id ?? 'default';
}

/**
 * `?season=` first, then a friend's wish link (`?xmas=1`, festive.ts: it only ever carries the greeting; it turns Christmas on out of season on
 * Preview and local hosts alone, and never over New Year or Pongal) or a sleigh preview (`?sleigh=`, christmas/sleighRide.ts), then a New Year
 * preview (`?newyear=1`, `&nycountdown=1`, `&nyshow=N`: newYear/schedule.ts), then the switches and the calendar. New Year's previews, Pongal's
 * (`?pongal=1`) and `?season=` with either of them answer on Preview and local hosts only: on the live site they come by their date or by the switch
 */
export function requestedSeason(search?: string, now?: Date, modes: SeasonModes = seasonModes.get(), preview: boolean = isPreviewHost()): SeasonId {
  const params = new URLSearchParams(search ?? (typeof window !== 'undefined' ? window.location.search : ''));
  const raw = params.get('season')?.toLowerCase() as SeasonId | undefined;
  if (raw && SEASON_IDS.includes(raw) && (preview || !PREVIEW_ONLY.includes(raw))) return raw;
  if (preview && params.get('pongal') === '1') return 'pongal';
  const today = seasonOn(now, modes);
  const wish = params.get('xmas') === '1';
  if (wish || (params.has('sleigh') && params.get('sleigh') !== '0')) {
    // New Year's or Pongal's campus stays itself: an old link never brings Christmas back on top of it
    if (nyPreview(readNyFlags(params.toString(), preview))) return 'newyear';
    if (today !== 'default') return today;
    if (preview || !wish) return 'christmas';
  }
  if (nyPreview(readNyFlags(params.toString(), preview))) return 'newyear';
  return today;
}

/** The season on this screen: looked at again when the switches come in and as the date turns (App) */
export const activeSeasonId = createStore<SeasonId>(requestedSeason());
export const refreshSeason = (): void => activeSeasonId.set(requestedSeason());
