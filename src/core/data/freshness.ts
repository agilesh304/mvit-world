import type { Energy, PressDay } from './types';

/**
 * Freshness, 0 to 100: one number that every game on campus shares. Playing wears it down, time, a new day and canteen juices bring it back.
 * Games read steadiness() and aimSway(). Nothing is ever locked: a tired player can play every match, with a hand that wanders a little.
 */
export const FULL_FRESH = 100;
/** Above this a hand is perfectly steady */
export const STEADY_FROM = 60;
/** Empty to full in a little over an hour */
export const RECOVER_PER_MINUTE = 1.5;
/** Largest wander of an aim, in radians, for a player who is completely worn out */
export const MAX_SWAY = (7 * Math.PI) / 180;

export const freshEnergy = (): Energy => ({ level: FULL_FRESH, at: 0, day: null });

/** Freshness at this moment. A new press day starts at full */
export function freshnessAt(energy: Energy, day: PressDay, now: number): number {
  if (energy.day !== day) return FULL_FRESH;
  const minutes = Math.max(0, (now - energy.at) / 60_000);
  return Math.min(FULL_FRESH, Math.max(0, energy.level + minutes * RECOVER_PER_MINUTE));
}

/** Tires (negative) or refreshes (positive) */
export function changeFreshness(energy: Energy, day: PressDay, now: number, by: number): Energy {
  const level = Math.min(FULL_FRESH, Math.max(0, freshnessAt(energy, day, now) + (Number.isFinite(by) ? by : 0)));
  return { level: Math.round(level * 10) / 10, at: Math.round(now), day };
}

/** What a running game knows about the player's condition */
export interface Vitals {
  freshness: number;
  /** A juice is at work: steady, however tired */
  steady: boolean;
}

/** 1 = rock steady, 0 = worn out. The one number for any aim, recoil or balance in any game */
export const steadiness = ({ freshness, steady }: Vitals): number =>
  steady ? 1 : Math.min(1, Math.max(0, (Number.isFinite(freshness) ? freshness : FULL_FRESH) / STEADY_FROM));

/** Slow, readable drift of an aim in radians. A patient player can wait for the moment it swings through the middle */
export const aimSway = (steady: number, seconds: number): number =>
  (1 - Math.min(1, Math.max(0, steady))) * MAX_SWAY * (0.64 * Math.sin(seconds * 1.9) + 0.36 * Math.sin(seconds * 3.3 + 1.3));
