import { requestedSeason, seasonOn } from './calendar';
import { christmasSeason } from './christmas';
import { defaultSeason } from './default';
import type { SeasonId, SeasonPlugin } from './types';

const SEASON_PLUGINS: Partial<Record<SeasonId, SeasonPlugin>> = {
  default: defaultSeason,
  christmas: christmasSeason,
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
  const plugin = SEASON_PLUGINS[requestedId] ?? defaultSeason;
  return { plugin, requestedId };
}
