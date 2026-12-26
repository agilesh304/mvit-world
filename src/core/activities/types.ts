import type React from 'react';
import type { Vitals } from '../data/freshness';
import type { ActivityReward, MatchPayout } from '../data/progressRules';
import type { MatchReport, PlayerProgress, PressDay, TwoVoices } from '../data/types';
import type { CampusNPC } from '../npcs/mockRoster';
import type { ArenaSiteAnchor } from '../world/anchors';
import type { CampusShell } from '../world/campusScene';
import type { WindowId } from '../world/spots';
import type { Store } from './store';

/**
 * An activity is anything a player can start on campus: an errand, a timed run, a Clash Squad match. Like a season, it plugs in from
 * outside: add a plugin to registry.ts, and the board, the HUD card, the minimap marker, the rewards and the saved record follow.
 *
 *   board -> start -> Scene runs inside the Canvas, publishes `status` -> Scene calls onFinish(result) -> host pays the reward
 */
export interface ActivityPlugin {
  id: string;
  kind: 'errand' | 'arena';
  /** `soon` plugins are announced on the board and cannot be started */
  status: 'open' | 'soon';
  title: TwoVoices;
  pitch: TwoVoices;
  reward?: ActivityReward;
  /** Started in person, somewhere on campus: the board says where, and has no Start button for it */
  startsAt?: TwoVoices;
  /** Shown on the board card, in seconds */
  timeLimit?: number;
  /** Mounted inside the Canvas while the activity runs. Required for `open` plugins */
  Scene?: React.FC<ActivitySceneProps>;
  /** Extra HUD over the standard card, for example a scoreboard or a weapon slot */
  Overlay?: React.FC<ActivityOverlayProps>;
  /** Window that asks for choices (rival, pen) before the start. The board opens it instead of starting right away */
  lobby?: WindowId;
  /** The card reminds how to sprint (Shift or R on a keyboard, the stick's edge on a phone): for runs against the clock */
  sprintHint?: boolean;
  /** The activity has the whole screen: the player waits, the campus HUD and the touch controls step aside */
  immersive?: boolean;
  /** For kind 'arena' */
  arena?: ArenaSpec;
  /**
   * A scene of its own: while it runs the campus sleeps. Its people, guards, dog and seasonal decor unmount, its chunks hide but for the
   * shell named (`skyline`: Ground League, the terrain, trees and sky round the Sports Ground; `indoor`: a room, nothing of the campus at
   * all; `campus`, the Campus Ride: all of it, only its people and extras away), and App swaps the two worlds behind a curtain
   */
  hibernate?: CampusShell;
}

export interface ArenaSpec {
  site: ArenaSiteAnchor;
  /** Players per side: [1, 4] is 1v1 and 4v4; empty for a place of its own with no sides (the classroom) */
  teamSizes: number[];
}

/** What every running activity tells the HUD and the minimap */
export interface ActivityStatus {
  objective: TwoVoices;
  done: number;
  total: number;
  secondsLeft: number | null;
  /** Where to go next, in world units */
  target: { x: number; z: number } | null;
}

export interface ActivitySession {
  /** Changes with every start, so a restart never inherits state */
  nonce: number;
  plugin: ActivityPlugin;
  status: Store<ActivityStatus | null>;
  /** Survives a remount of the Canvas (Android tab resume). A Scene keeps its run here, not in React state */
  memory: Record<string, unknown>;
}

export type LossReason = 'time' | 'travel' | 'quit';
/** `left`: closed without a result, such as a match whose result is already paid */
export type ActivityResult = { outcome: 'won'; seconds: number } | { outcome: 'lost'; reason: LossReason } | { outcome: 'left' };

/** The player's condition, the same for every game. Read it with steadiness() and aimSway() from core/data/freshness.ts */
export interface ActivityHealth {
  vitals: Vitals;
  /** Playing costs freshness: call it a little at a time, such as after each round */
  tire: (amount: number) => void;
}

export interface ActivityOverlayProps {
  session: ActivitySession;
  vitals: Vitals;
  progress: PlayerProgress;
  day: PressDay;
  player: { name: string; color: string };
  isTouchDevice: boolean;
  onFinish: (result: ActivityResult) => void;
  /** Back to the window given as `lobby` */
  onLobby: () => void;
}

export interface ActivitySceneProps extends ActivityHealth {
  session: ActivitySession;
  /** A window covers the campus: clocks stand still */
  paused: boolean;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  /** A short message on screen, such as a thank-you */
  say: (title: TwoVoices, body: TwoVoices) => void;
  /** `snap` puts the camera there at once, for jumps across the campus */
  teleport: (position: [number, number, number], yaw: number, snap?: boolean) => void;
  /** Books a finished match and returns what it paid. The session goes on, for a rematch. null = the record could not be reached */
  onMatch: (report: MatchReport) => MatchPayout | null;
  onFinish: (result: ActivityResult) => void;
}
