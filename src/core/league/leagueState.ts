import { createStore } from '../activities/store';
import type { GearId } from './leagueRules';

/** Choices handed to the session (`start(groundLeague, options)`); they live in `session.memory`, so a Canvas remount keeps them */
export interface LeagueOptions {
  highDetail: boolean;
  shadows: boolean;
  team: 'blue' | 'orange';
  slot: number;
  /** For the shots: seconds on the clock (`?clock=`), the gear in hand (`?gear=`), splashing from the start (`?firing=1`), ducked (`?duck=1`) */
  clock?: number;
  gear?: GearId;
  firing?: boolean;
  duck?: boolean;
  /** shots only: kneel once the match is on (`?down=1`), keep three feed lines up (`?feed=demo`) */
  down?: boolean;
  feedDemo?: boolean;
}

/** True while the arena's meshes and colliders are mounted: the curtain opens only then */
export const arenaReady = createStore(false);

/** The curtain between campus and arena (App): it closes, holds while the worlds swap behind it, and opens */
export type CurtainPhase = 'off' | 'closing' | 'held' | 'opening';
