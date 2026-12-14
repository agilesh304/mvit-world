import { createStore } from '../activities/store';

/** Choices handed to the session (`start(groundLeague, options)`); they live in `session.memory`, so a Canvas remount keeps them */
export interface LeagueOptions {
  highDetail: boolean;
  shadows: boolean;
  team: 'blue' | 'orange';
  slot: number;
}

/** True while the arena's meshes and colliders are mounted: the curtain opens only then */
export const arenaReady = createStore(false);

/** The curtain between campus and arena (App): it closes, holds while the worlds swap behind it, and opens */
export type CurtainPhase = 'off' | 'closing' | 'held' | 'opening';
