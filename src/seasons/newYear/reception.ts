import { nyLive, type NyPhase } from './schedule';

/**
 * Who has the Main Block's reception. One answer for the desk's tag, its button and its window, so two seasons can never share it: New Year's
 * paper from the second Dec 30 begins (IST), the Secret Santa Parcel only while New Year is not on
 */
export type Reception = 'parcel' | 'daily' | null;
export const receptionOf = (christmasWeek: boolean, phase: NyPhase): Reception => (nyLive(phase) ? 'daily' : christmasWeek ? 'parcel' : null);

/** The 2027 resolutions at the desk. Their words are the dictionary's (`tomorrow.picks`) */
export const RESOLUTION_IDS = ['class855', 'arrears', 'gym', 'record', 'attendance', 'canteen', 'sleep', 'code', 'bench', 'reels', 'placement', 'bus'] as const;
export type ResolutionId = (typeof RESOLUTION_IDS)[number];
/** Emoji of 2018 at the latest: an older phone draws an empty box for a newer one */
export const RESOLUTION_ICON: Record<ResolutionId, string> = {
  class855: '⏰', arrears: '💯', gym: '💪', record: '📓', attendance: '📈', canteen: '🥟', sleep: '😴', code: '💻', bench: '🙋', reels: '📵', placement: '👔', bus: '🚌',
};

const KEY = 'mvit-resolution';
export function savedResolution(): ResolutionId | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return RESOLUTION_IDS.find((id) => id === raw) ?? null;
  } catch {
    return null;
  }
}
export function saveResolution(id: ResolutionId): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // private browsing: this visit has it on screen
  }
}

/** The date over tomorrow's paper: tomorrow by the clock in India, and never before Jan 1 of the new year */
export function paperDate(ms: number, year: number): Date {
  const ist = new Date(ms + 5.5 * 3600e3);
  const tomorrow = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1);
  const first = Date.UTC(year, 0, 1);
  const after = tomorrow - first;
  return new Date(after >= 0 && after < 30 * 864e5 ? tomorrow : first);
}
