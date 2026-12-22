import { betaReel, reelQuery } from './flag';

/**
 * Imported first in main.tsx: `?reel=santa` / `?reel=xmas` (Preview and local copies only) becomes the full staging query before any other
 * module reads the address (`CINE`, quality, the season). Without the flag, and always on the live site, `REEL` is null and nothing happens.
 */
export const REEL = typeof window === 'undefined' ? null : betaReel(window.location.search, window.location.hostname);

if (REEL) window.history.replaceState(null, '', window.location.pathname + reelQuery(window.location.search, REEL));

/** `&ss=1.5`: drawn this many times larger and scaled down in the recorder (the film's antialiasing). Null: the game's own resolution */
export const REEL_DPR: number | null = REEL ? Math.max(0.5, Math.min(3, Number(new URLSearchParams(window.location.search).get('ss')) || 1)) : null;
