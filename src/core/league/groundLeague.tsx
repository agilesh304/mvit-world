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
 * MVIT Ground League (Local: Ground-u Gethu Cup): Sports Day 4v4 on the floodlit Sports Ground. Phase 2A is a local match: you and
 * three Blue bots against four Orange bots, a splash-off to 15 or three minutes (MatchScene, leagueMatch, leagueBots). While it runs the campus sleeps (`hibernate`), and App swaps the two behind a curtain.
 * Entered from its lobby (the Campus Board card or the desk on the ground's west rim).
 */
export const groundLeague: ActivityPlugin = {
  id: GROUND_LEAGUE_ID,
  kind: 'arena',
  status: 'open',
  title: { general: 'MVIT Ground League', local: 'Ground-u Gethu Cup' },
  pitch: {
    general: 'Sports Day on the floodlit Sports Ground: pick a 4v4, 2v2 or 1v1, invite friends with a room code, and bots fill any empty seat. Paper flicks, ink-filled squeeze bottles and water balloons, duck behind cover, first to 15 splashes.',
    local: 'Floodlight Sports Ground la 4v4, 2v2 illa 1v1: room code anuppi friends ah koopdu, kaali seat la bots varum. Paper Shot, Bisleri la ink squirt, water balloon; cover pinnaadi kuninju, 15 splash first ah eduthavanga win.',
  },
  lobby: 'league',
  hibernate: 'skyline',
  Scene: LeagueScene,
  arena: {
    site: { position: [ARENA.centre.x, 0, ARENA.centre.z], rotationY: ARENA.yaw, width: ARENA.wall.u * 2, depth: ARENA.wall.v * 2 },
    teamSizes: [4],
  },
};
