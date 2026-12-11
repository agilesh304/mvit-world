import type React from 'react';
import type { ActivityReward } from '../data/progressRules';
import type { TwoVoices } from '../data/types';
import type { CampusNPC } from '../npcs/mockRoster';
import type { ArenaSiteAnchor } from '../world/anchors';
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
  /** Shown on the board card, in seconds */
  timeLimit?: number;
  /** Mounted inside the Canvas while the activity runs. Required for `open` plugins */
  Scene?: React.FC<ActivitySceneProps>;
  /** Extra HUD over the standard card, for example a scoreboard or a weapon slot */
  Overlay?: React.FC<{ session: ActivitySession }>;
  /** For kind 'arena' */
  arena?: ArenaSpec;
}

export interface ArenaSpec {
  site: ArenaSiteAnchor;
  /** Players per side: [1, 4] is 1v1 and 4v4 */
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
export type ActivityResult = { outcome: 'won'; seconds: number } | { outcome: 'lost'; reason: LossReason };

export interface ActivitySceneProps {
  session: ActivitySession;
  /** A window covers the campus: clocks stand still */
  paused: boolean;
  playerPosRef: React.MutableRefObject<{ x: number; y: number; z: number }>;
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  /** A short message on screen, such as a thank-you */
  say: (title: TwoVoices, body: TwoVoices) => void;
  teleport: (position: [number, number, number], yaw: number) => void;
  onFinish: (result: ActivityResult) => void;
}
