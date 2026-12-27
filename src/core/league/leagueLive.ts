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
  dash: 0,
  gearNext: 0,
  gearPick: null as GearId | null,
  highFive: false,
  again: 0,
};

/**
 * The aim during a match. Mouse (pointer lock or a drag), the right-hand touch area and a thumb dragged on Splash all add look here; Player
 * takes it every frame into the shooter camera (tpsCamera.ts). The touch aim help adds its pull here too
 */
export const leagueAim = {
  /** radians still to turn: yaw to the left (as camYaw grows) and pitch downwards */
  yaw: 0,
  pitch: 0,
  /** radians the hand itself turned since MatchScene last looked (the sticky aim gives way to it) */
  hand: 0,
  /** precision zoom held: the right mouse button or the Zoom button */
  zoom: false,
  /** written by Player: the zoom as shown (0..1), the aim pitch, and whether the shooter camera has the picture */
  zoomShown: 0,
  aimPitch: 0,
  on: false,
  /** the pitch the aim starts at after a move (the shots set it with `&pitch=`) */
  startPitch: 0.06,
};

/** Radians per pixel: a locked mouse is fine-grained, a drag and a thumb have less room to move in; zoomed, every hand is steadier */
export const AIM_SPEED = { locked: 0.0023, drag: 0.0055, touch: 0.0072, zoomed: 0.55 } as const;

/** Turn the aim by a hand's movement in pixels (right and down positive, as on the screen) */
export function lookBy(dx: number, dy: number, kind: keyof Omit<typeof AIM_SPEED, 'zoomed'>): void {
  if (!Number.isFinite(dx + dy)) return;
  const k = AIM_SPEED[kind] * (leagueAim.zoom ? AIM_SPEED.zoomed : 1);
  leagueAim.yaw -= dx * k;
  leagueAim.pitch += dy * k * 0.85;
  leagueAim.hand += Math.hypot(dx, dy) * k;
}

/** The mouse on a laptop: `off` until the first click, `locked` while the pointer is captured, `blocked` when the browser says no (drag to aim) */
export type PointerLockState = 'off' | 'locked' | 'blocked';
export const pointerLock = createStore<PointerLockState>('off');

/** Splashes that landed on the player, for the HUD's direction arcs: the bearing of the thrower from the view, radians (0 ahead, positive right) */
export interface IncomingSplash {
  id: number;
  angle: number;
}

export interface MatchFeedLine {
  id: number;
  kind: 'soak' | 'highFive' | 'drum' | 'crate' | 'crateReady';
  who: string;
  whoTeam: Team;
  by: string;
  byTeam: Team;
  gear?: GearId | 'drum';
  /** the player's own part in it: the HUD says "You" in the voice */
  whoYou: boolean;
  byYou: boolean;
  /** shots only: stays up without fading */
  hold?: boolean;
  /** how long it stays, seconds (the fade runs over this) */
  seconds?: number;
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
    /** 0..1 per gear: ready again (the band drawn, the tank, the next balloon) */
    ready: Record<GearId, number>;
    /** a gear asked for that the match has not handed over yet (a countdown, a kneel) */
    picking: GearId | null;
    desks: number;
    deskReady: number;
    /** 0..1: the next dash (combatFeel.ts) */
    dashReady: number;
    boost: number;
    crouch: boolean;
    /** precision zoom held */
    zoom: boolean;
    /** the sticky aim is locked on someone: the crosshair turns orange */
    locked: boolean;
    /** a kneeling teammate within reach: their name */
    canLift: string | null;
    lifting: number;
    /** who is giving you a High-Five while you kneel */
    helper?: string;
  };
  /** splashes of yours that landed: the HUD flashes a marker on each new one */
  landed: number;
  /** splashes on you in the last moment, with where they came from */
  incoming: IncomingSplash[];
  soaked: number;
  feed: MatchFeedLine[];
  over: null | {
    winner: Team | 'draw';
    mvp: { name: string; team: Team; tags: number; hits: number; highFives: number; you: boolean };
    you: { tags: number; hits: number; highFives: number; saves: number };
  };
}
export const leagueView = createStore<MatchView | null>(null);
