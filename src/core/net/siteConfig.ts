import { createStore } from '../activities/store';
import { readNotice, type LiveNotice } from '../data/daily';
import { takeSeasonModes } from '../../seasons/calendar';

/**
 * What `/api/config` says besides the chat switch (functions/api/config.ts): the seasons held on or off, and the newest announcement for the
 * top line. chatClient.ts asks (once on arrival, then at most once a minute) and hands the whole answer over here. A part that is missing
 * or null, as before supabase/003_daily_autopilot.sql has been run or while Supabase is down, leaves things as they are
 */
export const topNotice = createStore<LiveNotice | null>(null);

export function takeSiteConfig(raw: unknown): void {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (!r.seasons || typeof r.seasons !== 'object') return;
  takeSeasonModes(r.seasons);
  const notice = readNotice(r.notice);
  const now = topNotice.get();
  if (notice?.id !== now?.id || notice?.text !== now?.text) topNotice.set(notice);
}
