import { createStore } from '../../core/activities/store';
import { istMonthDay } from '../calendar';
import type { SeasonId } from '../types';

/**
 * Christmas week's three activities: Three Santas (the pointing standoff in Santa hats), the Secret Santa Parcel at the Main Block's reception and
 * the Lift Carol. Pure rules and one switch: no React, no three.js, no network, nothing sent to the campus room.
 *
 * On from Dec 24 00:00 to the end of Dec 29 IST, and only on the Christmas campus: from Dec 30 00:00 the reception is New Year's, whatever a
 * link says or Supabase holds on
 */
export const XMAS_FUN = { from: 1224, to: 1229 } as const;

/** Whether they are on. `?xmas=1` or `?season=christmas` shows them on any other day, on Preview and local hosts only */
export function xmasFunOn(season: SeasonId, now: Date, search = '', preview = false): boolean {
  if (season !== 'christmas') return false;
  const [m, d] = istMonthDay(now);
  const at = m * 100 + d;
  if (at >= XMAS_FUN.from && at <= XMAS_FUN.to) return true;
  const q = new URLSearchParams(search);
  return preview && (q.get('xmas') === '1' || q.get('season')?.toLowerCase() === 'christmas');
}
/** On this screen now (App keeps it) */
export const xmasFun = createStore<boolean>(false);
/** The Christmas a moment belongs to, for the stamp on a card */
export const xmasYear = (now: Date = new Date()): number => new Date(now.getTime() + 5.5 * 3600e3).getUTCFullYear();

// ---------------------------------------------------------------- the Secret Santa Parcel

/** Every gift there is. Its words live in the dictionary (`parcel.gifts`), so a link carries one of these ids and never any text */
export const PARCEL_IDS = ['laps', 'samosa', 'bunk', 'chai', 'record', 'chalk', 'slipper', 'attendance', 'charger', 'wifi', 'photo', 'honk', 'seat', 'notes', 'cake', 'lift'] as const;
export type ParcelId = (typeof PARCEL_IDS)[number];
/** Emoji of 2018 at the latest: an older phone draws an empty box for a newer one */
export const PARCEL_ICON: Record<ParcelId, string> = {
  laps: '🏃', samosa: '🥟', bunk: '🎟️', chai: '☕', record: '📓', chalk: '🖍️', slipper: '👡', attendance: '📊', charger: '🔌', wifi: '📶', photo: '🕶️', honk: '📯', seat: '🚌', notes: '📄', cake: '🍰', lift: '🚪',
};
/** It opens on the last of these shakes */
export const PARCEL_SHAKES = 3;

/** A friend's parcel in the address: null when there is none; `id` null when the label is not one of ours */
export function readParcel(search: string): { id: ParcelId | null } | null {
  const raw = new URLSearchParams(search).get('parcel');
  return raw === null ? null : { id: PARCEL_IDS.find((id) => id === raw) ?? null };
}
export const parcelLink = (base: string, id: ParcelId): string => `${base}/?parcel=${id}`;

/** One a day from the box: any but the last one */
export function drawParcel(last: ParcelId | null, random: () => number = Math.random): ParcelId {
  const box = PARCEL_IDS.filter((id) => id !== last);
  return box[Math.min(box.length - 1, Math.max(0, Math.floor(random() * box.length)))];
}

const KEY = 'mvit-parcel';
export interface SavedParcel {
  day: string;
  id: ParcelId;
}
export function readSavedParcel(raw: string | null): SavedParcel | null {
  try {
    const r = JSON.parse(raw ?? 'null') as Partial<SavedParcel> | null;
    const id = PARCEL_IDS.find((k) => k === r?.id);
    return id && typeof r?.day === 'string' ? { day: r.day, id } : null;
  } catch {
    return null;
  }
}
let kept: SavedParcel | null = null;
const lastParcel = (): SavedParcel | null => {
  try {
    return readSavedParcel(window.localStorage.getItem(KEY)) ?? kept;
  } catch {
    return kept; // private browsing: this visit remembers
  }
};
/** The parcel already opened on this day, or null */
export const openedParcel = (day: string): ParcelId | null => {
  const last = lastParcel();
  return last?.day === day ? last.id : null;
};
/** Open the day's one: the same one again if it was opened already */
export function openParcel(day: string): ParcelId {
  const before = openedParcel(day);
  if (before) return before;
  kept = { day, id: drawParcel(lastParcel()?.id ?? null) };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // private browsing
  }
  return kept.id;
}
/** The day in India, "2026-12-25" */
export const parcelDay = (now: Date = new Date()): string => new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
