import { Suspense, lazy, type FC } from 'react';
import type { ActivityPlugin, ActivitySceneProps } from '../activities/types';
import { ARENA } from './arenaLayout';

export const GROUND_LEAGUE_ID = 'ground-league';

/** The arena is its own chunk: nobody who never plays downloads it */
const LazyArena = lazy(() => import('./ArenaWorld'));

const LeagueScene: FC<ActivitySceneProps> = (props) => (
  <Suspense fallback={null}>
    <LazyArena {...props} />
  </Suspense>
);

/**
 * MVIT Ground League (Local: Ground-u Gethu Cup): Sports Day 4v4 on the floodlit Sports Ground. Phase 1 is the practice walk: the arena,
 * the scene swap and the HUD. While it runs the campus sleeps (`hibernate`), and App swaps the two behind a curtain.
 * Entered from its lobby (the Campus Board card or the desk on the ground's west rim).
 */
export const groundLeague: ActivityPlugin = {
  id: GROUND_LEAGUE_ID,
  kind: 'arena',
  status: 'open',
  title: { general: 'MVIT Ground League', local: 'Ground-u Gethu Cup' },
  pitch: {
    general: 'Sports Day 4v4 on the floodlit Sports Ground, Team Blue against Team Orange. The practice walk is open: scout the buses, the tower and the DJ stage. Squads and splash gear come next.',
    local: 'Floodlight Sports Ground la 4v4, Blue vs Orange. Ippo practice walk open: bus mela, tower mela, DJ stage ellam suthi paaru. Team, splash gear next varudhu.',
  },
  lobby: 'league',
  hibernate: true,
  Scene: LeagueScene,
  arena: {
    site: { position: [ARENA.centre.x, 0, ARENA.centre.z], rotationY: ARENA.yaw, width: ARENA.wall.u * 2, depth: ARENA.wall.v * 2 },
    teamSizes: [4],
  },
};
