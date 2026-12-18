import type { MilestoneId, PlayerProgress, WardrobeRecord } from './types';
import type { ProgressResult } from './progressRules';

/**
 * Things the hero can wear (characters/heroRig.ts builds each into the same mesh as the Santa hat, folded away unless worn: no draw
 * call). Bought with Canteen Coins or given by a milestone. Pure rules, like progressRules.ts.
 * `bit` is what the campus channel carries (LiveCard.wear), so other players see it: never renumber one.
 */
export type WearId = 'cap' | 'backpack' | 'glasses' | 'press-badge' | 'gold-lanyard';

export interface Wearable {
  id: WearId;
  bit: number;
  /** Canteen Coins; absent for one that only a milestone gives */
  price?: number;
  milestone?: MilestoneId;
}

export const WEARABLES: readonly Wearable[] = [
  { id: 'cap', bit: 1, price: 80 },
  { id: 'backpack', bit: 2, price: 120 },
  { id: 'glasses', bit: 4, milestone: 'reader-glasses' },
  // the milestones that once said "you can wear it in a later update"
  { id: 'press-badge', bit: 8, milestone: 'press-badge' },
  { id: 'gold-lanyard', bit: 16, milestone: 'gold-lanyard' },
];
/** Every bit a card may carry */
export const WEAR_MASK = WEARABLES.reduce((m, w) => m | w.bit, 0);

export const isWearId = (v: unknown): v is WearId => WEARABLES.some((w) => w.id === v);
export const wearableById = (id: WearId): Wearable => WEARABLES.find((w) => w.id === id)!;
export const emptyWardrobe = (): WardrobeRecord => ({ owned: [], worn: [] });

/** Bought, or its milestone reached */
export const ownsWear = (p: PlayerProgress, id: WearId): boolean => {
  const w = wearableById(id);
  return p.wardrobe.owned.includes(id) || (w.milestone !== undefined && Boolean(p.milestones[w.milestone]));
};
export const wearing = (p: PlayerProgress, id: WearId): boolean => p.wardrobe.worn.includes(id) && ownsWear(p, id);

/** The worn things as the campus channel's bits */
export const wearBits = (p: PlayerProgress): number => WEARABLES.reduce((m, w) => (wearing(p, w.id) ? m | w.bit : m), 0);

/** Buys it and puts it on. Nothing happens, and no event is sent, if it is owned already, not for sale or the coins do not cover it */
export function buyWear(p: PlayerProgress, id: WearId): ProgressResult {
  const w = wearableById(id);
  if (ownsWear(p, id) || !(w.price && w.price > 0) || p.coins < w.price) return { next: p, events: [] };
  return {
    next: { ...p, coins: p.coins - w.price, wardrobe: { owned: [...p.wardrobe.owned, id], worn: [...p.wardrobe.worn.filter((x) => x !== id), id] } },
    events: [{ type: 'wear', id }],
  };
}

/** Puts on or takes off something owned */
export function toggleWear(p: PlayerProgress, id: WearId): ProgressResult {
  if (!ownsWear(p, id)) return { next: p, events: [] };
  const on = p.wardrobe.worn.includes(id);
  return { next: { ...p, wardrobe: { ...p.wardrobe, worn: on ? p.wardrobe.worn.filter((x) => x !== id) : [...p.wardrobe.worn, id] } }, events: [] };
}

export function parseWardrobe(raw: unknown): WardrobeRecord {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown): WearId[] => (Array.isArray(v) ? [...new Set(v.filter(isWearId))] : []);
  return { owned: list(r.owned), worn: list(r.worn) };
}
