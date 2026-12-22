/**
 * `?reel=santa` / `?reel=xmas`: the two Beta promo reels (`reel/beta.ts` has the films, loaded only when asked for). This little file is all
 * the ordinary game carries: which hosts may show them, and the staging each shot starts from.
 */
export type BetaReel = 'santa' | 'xmas';

/** Never on the live site: a player who types the flag there gets the ordinary game */
export const reelAllowed = (host: string): boolean => host.toLowerCase() !== 'mvit-world.pages.dev';

export function betaReel(search: string, host: string): BetaReel | null {
  const r = new URLSearchParams(search).get('reel');
  return (r === 'santa' || r === 'xmas') && reelAllowed(host) ? r : null;
}

/** Each shot's staging: where the player waits, out of the picture (the sun's shadow square follows them: `at=x,z,yaw`), and the hour, IST */
export const STAGING: Record<BetaReel, ReadonlyArray<{ id: string; at: string; time: string }>> = {
  santa: [
    { id: 'hook', at: '-6,16.5,3.14', time: '19:18' },
    { id: 'gate', at: '3,16.5,3.14', time: '19:18' },
    { id: 'courtyard', at: '0,-7,3.14', time: '19:18' },
    { id: 'tower', at: '0,-7,3.14', time: '19:18' },
    { id: 'card', at: '0,-7,3.14', time: '19:18' },
  ],
  xmas: [
    { id: 'courtyard', at: '0,-7,3.14', time: '19:34' },
    { id: 'tree', at: '30.5,-13.5,0', time: '19:34' },
  ],
};

/** The full staging query of a shot (`&shot=N`), laid under whatever the address already asks for (`&time=20:30` still wins) */
export function reelQuery(search: string, reel: BetaReel): string {
  const q = new URLSearchParams(search);
  const shots = STAGING[reel];
  const shot = shots[Math.max(0, Math.min(shots.length - 1, Math.floor(Number(q.get('shot')) || 0)))];
  const stage: Record<string, string> = {
    autospawn: '1', solo: '1', nosound: '1', cine: '1', ultra: '1', lowspec: '0', id: '1',
    season: 'christmas',
    // one Santa at a time: his sleigh is away for the ride, and stands by the tree for the wish
    sleigh: reel === 'santa' ? '0' : 'parked',
    at: shot.at,
    time: shot.time,
  };
  for (const [k, v] of Object.entries(stage)) if (!q.has(k)) q.set(k, v);
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':')}`;
}
