import { defaultSeason } from './default';
import type { SeasonId, SeasonPlugin } from './types';

const SEASON_PLUGINS: Partial<Record<SeasonId, SeasonPlugin>> = {
  default: defaultSeason,
};

export function registerSeasonPlugin(plugin: SeasonPlugin): void {
  SEASON_PLUGINS[plugin.id] = plugin;
}

export function inferSeasonFromISTDate(): SeasonId {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);

  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1);

  if (month === 12 && day >= 18 && day <= 27) return 'christmas';
  if ((month === 12 && day >= 28) || (month === 1 && day <= 3)) return 'newyear';
  if (month === 1 && day >= 12 && day <= 18) return 'pongal';
  return 'default';
}

export function resolveActiveSeason(search?: string): {
  plugin: SeasonPlugin;
  requestedId: SeasonId;
} {
  const params = new URLSearchParams(
    search ?? (typeof window !== 'undefined' ? window.location.search : '')
  );
  const raw = params.get('season')?.toLowerCase() as SeasonId | undefined;
  const validIds: SeasonId[] = ['default', 'christmas', 'newyear', 'pongal'];
  const requestedId: SeasonId = raw && validIds.includes(raw) ? raw : inferSeasonFromISTDate();

  const plugin = SEASON_PLUGINS[requestedId] ?? defaultSeason;
  return { plugin, requestedId };
}
