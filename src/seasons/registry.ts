import { requestedSeason, seasonOn } from './calendar';
import { christmasSeason } from './christmas';
import { newYearSeason } from './newYear';
import { pongalSeason } from './pongal';
import { defaultSeason } from './default';
import type { SeasonId, SeasonPlugin } from './types';

const SEASON_PLUGINS: Partial<Record<SeasonId, SeasonPlugin>> = {
  default: defaultSeason,
  christmas: christmasSeason,
  newyear: newYearSeason,
  pongal: pongalSeason,
};

export function registerSeasonPlugin(plugin: SeasonPlugin): void {
  SEASON_PLUGINS[plugin.id] = plugin;
}

/** The season the calendar has on today (seasons/calendar.ts) */
export function inferSeasonFromISTDate(now?: Date): SeasonId {
  return seasonOn(now);
}

export function resolveActiveSeason(search?: string): {
  plugin: SeasonPlugin;
  requestedId: SeasonId;
} {
  const requestedId = requestedSeason(search);
  return { plugin: seasonPlugin(requestedId), requestedId };
}
/** A season's plugin; one without decor of its own would show the campus as it is */
export const seasonPlugin = (id: SeasonId): SeasonPlugin => SEASON_PLUGINS[id] ?? defaultSeason;
