import { createStore } from '../activities/store';
import type { Team } from './arenaLayout';
import type { GearId } from './leagueRules';

/**
 * The thin line between a Ground League match (the lazy arena chunk) and the always-loaded player, avatar and HUD. Small on purpose: the
 * player's body reads how to stand and what to hold, the controller reads how fast it may go, the HUD reads the match and writes the buttons.
 */

/** Written by the match every frame, read by the player's avatar (AvatarKit) and the camera (Player) */
export const leagueBody = {
  /** a match is running: the avatar shows the gear and the stance below */
  on: false,
  /** 0 standing .. 1 ducked, as asked; `crouchShown` is how far the avatar has got (the camera follows it down) */
  crouch: 0,
  crouchShown: 0,
  /** kneeling to wipe the colour off */
  down: false,
  gear: 'paper' as GearId,
  /** the carry arm: 1 at the belt, 4.5 held out to aim */
  arm: 1,
  /** how far the rubber band is drawn, 0..1 */
  pull: 0,
  /** the jersey: team colour mixed towards the other team's splash colour by `soak` 0..1 */
  jersey: '#2f6fd0',
  splash: '#ff4fa8',
  soak: 0,
  team: 'blue' as Team,
  /** turn the body this way (radians, the avatar's own heading) while splashing; null: the controller decides */
  face: null as number | null,
};

/** How the controller may move: frozen during the countdown, kneeling and the end card; ducked is slow and never sprints */
export interface LeagueMove {
  frozen: boolean;
  crouch: boolean;
  walk: number;
  run: number;
}
export const leagueMove = createStore<LeagueMove>({ frozen: false, crouch: false, walk: 1, run: 1 });

/** Buttons and keys from the HUD; the match reads and clears the one-shot ones */
export const leagueInput = {
  /** held: the Splash button, F, or the left mouse button on the picture */
  fire: false,
  fireMouse: false,
  crouch: false,
  /** one-shots, counted so a quick double tap is never lost */
  desk: 0,
  gearNext: 0,
  gearPick: null as GearId | null,
  highFive: false,
  again: 0,
};

export interface MatchFeedLine {
  id: number;
  kind: 'soak' | 'highFive' | 'drum' | 'crate';
  who: string;
  whoTeam: Team;
  by: string;
  byTeam: Team;
  gear?: GearId | 'drum';
  /** the player's own part in it: the HUD says "You" in the voice */
  whoYou: boolean;
  byYou: boolean;
}

/** What the HUD shows, refreshed a few times a second (a new object only when something changed) */
export interface MatchView {
  phase: 'countdown' | 'play' | 'over';
  countdown: number;
  clock: number;
  target: number;
  score: Record<Team, number>;
  you: {
    clean: number;
    state: 'play' | 'down' | 'out';
    timer: number;
    lifted: number;
    gear: GearId;
    tank: number;
    balloons: number;
    desks: number;
    deskReady: number;
    boost: number;
    crouch: boolean;
    /** a kneeling teammate within reach: their name */
    canLift: string | null;
    lifting: number;
    /** who is giving you a High-Five while you kneel */
    helper?: string;
  };
  /** splashes of yours that landed: the HUD flashes a marker on each new one */
  landed: number;
  soaked: number;
  crateReady: boolean;
  feed: MatchFeedLine[];
  over: null | {
    winner: Team | 'draw';
    mvp: { name: string; team: Team; tags: number; hits: number; highFives: number; you: boolean };
    you: { tags: number; hits: number; highFives: number; saves: number };
  };
}
export const leagueView = createStore<MatchView | null>(null);
