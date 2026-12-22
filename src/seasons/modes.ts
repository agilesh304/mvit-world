/**
 * The season switches of Supabase's `campus_seasons` (supabase/003_daily_autopilot.sql). Pure, so the Pages Function (functions/api/config.ts)
 * and the app (seasons/calendar.ts) read them the same way
 */

/** `auto` leaves a season to the calendar; `on` and `off` hold it, whatever the date */
export type SeasonMode = 'auto' | 'on' | 'off';
export type SwitchedSeason = 'christmas' | 'newyear' | 'pongal';
export type SeasonModes = Readonly<Record<SwitchedSeason, SeasonMode>>;
export const AUTO_MODES: SeasonModes = { christmas: 'auto', newyear: 'auto', pongal: 'auto' };

/** Only the three seasons and the three words; anything else is `auto` */
export function readSeasonModes(raw: unknown): SeasonModes {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const one = (v: unknown): SeasonMode => (v === 'on' || v === 'off' ? v : 'auto');
  return { christmas: one(r.christmas), newyear: one(r.newyear), pongal: one(r.pongal) };
}
