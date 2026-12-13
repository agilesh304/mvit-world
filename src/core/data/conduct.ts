import type { ProgressEvent, ProgressResult } from './progressRules';
import { isPressDay } from './pressDay';
import type { ConductRecord, PlayerProgress, PressDay } from './types';

/**
 * Campus Conduct ("Discipline Meter" in Local): one number from 0 to 100, starting at 75, that the guards, the gate and a few students react to.
 * Pure rules, like progressRules.ts: nothing here touches storage or the scene. Every reason has a fixed change and, where farming or
 * piling on would be possible, a daily limit. The meter never ends a game: low is a different flavour of campus, not a fail state.
 */
export const CONDUCT_START = 75;
export const CONDUCT_MAX = 100;
/** From here up: Model Student. Guards salute and the gate pays a small daily bonus */
export const CONDUCT_HIGH = 85;
/** Below this: On Watch. Guards look harder and students tease */
export const CONDUCT_LOW = 40;
/** Canteen Coins the gate pays a Model Student once a day */
export const MODEL_BONUS_COINS = 10;

export type ConductTier = 'high' | 'mid' | 'low';
export type ConductReason =
  /** put the ID on when the gate guard asked */
  | 'gate-id'
  /** finished the morning briefing of The MVIT Daily */
  | 'paper'
  /** brought Kutty back to Prof. Bora */
  | 'kutty'
  /** played a pen fight to the end */
  | 'fair-play'
  /** walked past the gate guard without the ID */
  | 'gate-skip'
  /** took the ID off inside campus */
  | 'unhook'
  /** took it off right in front of a guard */
  | 'unhook-seen'
  /** honked Prof. Bora's horn again and again */
  | 'horn-spam'
  /** a guard caught you inside his cone without your ID */
  | 'caught'
  /** shared a canteen snack with Biscuit, the canteen dog */
  | 'dog-fed'
  /** ran PT Sir's redemption lap of the Sports Ground in time */
  | 'lap';

/** `floor`: the meter ends at least this high (the lap clears a bad record: from 10 it lifts to 55, not 35) */
export const CONDUCT_RULES: Record<ConductReason, { delta: number; perDay?: number; floor?: number }> = {
  'gate-id': { delta: 5, perDay: 1 },
  paper: { delta: 3, perDay: 1 },
  kutty: { delta: 5, perDay: 2 },
  'fair-play': { delta: 1, perDay: 3 },
  'gate-skip': { delta: -10 },
  unhook: { delta: -2, perDay: 1 },
  'unhook-seen': { delta: -5, perDay: 3 },
  'horn-spam': { delta: -3, perDay: 3 },
  caught: { delta: -5, perDay: 6 },
  'dog-fed': { delta: 2, perDay: 1 },
  lap: { delta: 25, perDay: 1, floor: 55 },
};

export function emptyConduct(): ConductRecord {
  return { score: CONDUCT_START, day: null, counts: {}, idDay: null, bonusDay: null };
}

export const conductTier = (score: number): ConductTier => (score >= CONDUCT_HIGH ? 'high' : score < CONDUCT_LOW ? 'low' : 'mid');

/** The ID counts as worn only on the day it was put on: every morning starts at the gate again */
export const idWornOn = (p: PlayerProgress, day: PressDay): boolean => p.conduct.idDay === day;

/** How often a reason has counted today */
const countToday = (c: ConductRecord, day: PressDay, reason: ConductReason): number => (c.day === day ? (c.counts[reason] ?? 0) : 0);

/**
 * Applies one reason. Past its daily limit, or on a clock set back, nothing changes and no event is sent. At 0 or 100 the count is still
 * kept (so the limit holds) but the event reports a change of 0
 */
export function changeConduct(p: PlayerProgress, day: PressDay, reason: ConductReason): ProgressResult {
  const c = p.conduct;
  const rule = CONDUCT_RULES[reason];
  if (c.day && day < c.day) return { next: p, events: [] };
  const n = countToday(c, day, reason);
  if (rule.perDay !== undefined && n >= rule.perDay) return { next: p, events: [] };
  const score = Math.min(CONDUCT_MAX, Math.max(0, c.score + rule.delta, rule.floor ?? 0));
  const counts = c.day === day ? { ...c.counts, [reason]: n + 1 } : { [reason]: 1 };
  const next: PlayerProgress = { ...p, conduct: { ...c, score, day, counts } };
  const events: ProgressEvent[] = [{ type: 'conduct', reason, delta: score - c.score, score }];
  return { next, events };
}

/** Clips the ID on. `reason` adds the conduct that goes with it (the gate check) */
export function wearId(p: PlayerProgress, day: PressDay, reason?: ConductReason): ProgressResult {
  if (p.conduct.day && day < p.conduct.day) return { next: p, events: [] };
  const worn: PlayerProgress = idWornOn(p, day) ? p : { ...p, conduct: { ...p.conduct, idDay: day } };
  if (!reason) return { next: worn, events: [] };
  const r = changeConduct(worn, day, reason);
  return r.next === worn ? { next: worn, events: [] } : r;
}

/** Unhooks the ID. Inside campus that costs a little, in front of a guard more; outside the gate it is free */
export function removeId(p: PlayerProgress, day: PressDay, where: 'outside' | 'inside' | 'seen'): ProgressResult {
  if (!idWornOn(p, day)) return { next: p, events: [] };
  const off: PlayerProgress = { ...p, conduct: { ...p.conduct, idDay: null } };
  if (where === 'outside') return { next: off, events: [] };
  const r = changeConduct(off, day, where === 'seen' ? 'unhook-seen' : 'unhook');
  return r.next === off ? { next: off, events: [] } : r;
}

/** A Model Student saluted at the gate collects a few coins, once a day */
export function claimModelBonus(p: PlayerProgress, day: PressDay): ProgressResult {
  const c = p.conduct;
  if (conductTier(c.score) !== 'high' || c.bonusDay === day || (c.bonusDay && day < c.bonusDay)) return { next: p, events: [] };
  return {
    next: { ...p, coins: p.coins + MODEL_BONUS_COINS, conduct: { ...c, bonusDay: day } },
    events: [{ type: 'conduct-bonus', coins: MODEL_BONUS_COINS }],
  };
}

const REASONS = Object.keys(CONDUCT_RULES) as ConductReason[];

/** Repairs whatever was stored. A save from before the meter starts at 75 */
export function parseConduct(raw: unknown): ConductRecord {
  const out = emptyConduct();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (typeof r.score === 'number' && Number.isFinite(r.score)) out.score = Math.min(CONDUCT_MAX, Math.max(0, Math.round(r.score)));
  if (isPressDay(r.day)) {
    out.day = r.day;
    for (const [k, v] of Object.entries((r.counts ?? {}) as Record<string, unknown>)) {
      if (REASONS.includes(k as ConductReason) && typeof v === 'number' && Number.isFinite(v) && v > 0) out.counts[k] = Math.min(99, Math.floor(v));
    }
  }
  if (isPressDay(r.idDay)) out.idDay = r.idDay;
  if (isPressDay(r.bonusDay)) out.bonusDay = r.bonusDay;
  return out;
}
