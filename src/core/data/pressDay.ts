import type { PressDay } from './types';

export const PRESS_HOUR_IST = 7;
const HOUR = 3600e3;
const DAY = 24 * HOUR;
/** India is UTC+5:30 all year, so the press day is simply a shifted UTC date */
const SHIFT = (5.5 - PRESS_HOUR_IST) * HOUR;

/** The edition day at this moment: before 7:00 AM IST it is still yesterday's paper */
export function pressDay(now: Date = new Date()): PressDay {
  return new Date(now.getTime() + SHIFT).toISOString().slice(0, 10);
}

/** Milliseconds until the next 7:00 AM IST */
export function msToNextPress(now: Date = new Date()): number {
  const t = now.getTime() + SHIFT;
  return DAY - (((t % DAY) + DAY) % DAY);
}

export function isPressDay(v: unknown): v is PressDay {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
}

export const dayNumber = (day: PressDay): number => Math.round(Date.parse(day) / DAY);
/** Whole days from a to b; negative if b is earlier */
export const daysBetween = (a: PressDay, b: PressDay): number => dayNumber(b) - dayNumber(a);

/** "TUE 22 DEC", for the poster on a news stand */
export const formatStandDate = (day: PressDay): string =>
  new Date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '').toUpperCase();

export function formatPressDay(day: PressDay, weekday = true): string {
  return new Date(day).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(weekday ? { weekday: 'long' } : {}) });
}
