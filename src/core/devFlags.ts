import { isPreviewHost } from './net/host';

/**
 * Prototypes parked behind a URL flag: built and verified, but not offered to ordinary players until they are rebuilt.
 * - `?play=hall`: the MVIT Auditorium interior and the Hype Stage (core/auditorium). On foot the auditorium's doors keep their vote tease;
 *   the hall waits for its spectator-show rebuild.
 * - `?cricket=1`: Gully Cricket: Super Over (activities/superOver), its spot at the batter's stumps and its board card. It waits for a
 *   real 3D rebuild (batter, bowler, bat, fielders).
 * Both on Preview and local hosts only (`preview`).
 *
 * Read once at load. Pure `devFlagsOf` so verify can check both ways without a browser.
 */
export interface DevFlags {
  hall: boolean;
  cricket: boolean;
}

export const devFlagsOf = (search: string, preview = true): DevFlags => {
  const q = new URLSearchParams(search);
  return { hall: preview && q.get('play') === 'hall', cricket: preview && q.get('cricket') === '1' };
};

export const DEV_FLAGS: DevFlags = devFlagsOf(typeof location === 'undefined' ? '' : location.search, isPreviewHost());
