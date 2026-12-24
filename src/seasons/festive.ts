import { createStore } from '../core/activities/store';
import { cleanText } from '../core/presence/crowd';
import { APJ_SPACE_SPEC } from '../core/world/layout';

/**
 * Between a season's layer (inside the Canvas) and App (coins, toasts, the festive card). The layer fills in `light`, App fills in `news`;
 * without a festive season nothing here ever happens.
 */
export type TreasureKind = 'star' | 'cake';
export type FestiveNews = { type: 'lit' } | { type: 'drop'; kind: TreasureKind } | { type: 'caught'; kind: TreasureKind };
/** `at` the tree (the action button offers it), `by` it, or away */
export const festivePlace = createStore<'at' | 'by' | 'away'>('away');
/** `light(true)`: only the glow and the chime, for a friend's star */
export const festive: { light: (quiet?: boolean) => void; news: (n: FestiveNews) => void } = { light: () => {}, news: () => {} };

/** Canteen Coins: the day's first star, and each treasure caught (only so many pay in a day) */
export const FESTIVE_PAY = {
  wish: { id: 'xmas-wish', coins: 10, paidPerDay: 1 },
  catch: { id: 'xmas-catch', coins: 15, paidPerDay: 10 },
  /** New Year (seasons/newYear): the day's first wish lantern */
  lantern: { id: 'ny-lantern', coins: 10, paidPerDay: 1 },
  /** Pongal (seasons/pongal): the day's first shout at the pot */
  pot: { id: 'pongal-pot', coins: 10, paidPerDay: 1 },
} as const;
export const HAT_SECONDS = 240;

// ---- The wish link: ?xmas=1&from=<Name>&dept=<Dept>
export interface FriendWish {
  from: string;
  dept: string;
}
export function wishLink(base: string, name: string, dept: string): string {
  const q = new URLSearchParams({ xmas: '1', from: cleanText(name, 16) || 'A friend', dept: cleanText(dept, 10) || 'MVIT' });
  return `${base}?${q}`;
}
/** Whoever sent the link, cleaned up: a link can say anything */
export function readWish(search: string): FriendWish | null {
  const q = new URLSearchParams(search);
  if (q.get('xmas') !== '1' || !q.has('from')) return null; // `?xmas=1` alone is only the season's preview
  return { from: cleanText(q.get('from'), 16) || 'A friend', dept: cleanText(q.get('dept'), 10) || 'MVIT' };
}

/** Where a friend who opened a wish link arrives: on the plaza's open side, looking at the tree */
const [CX, , CZ] = APJ_SPACE_SPEC.center;
const A = (235 * Math.PI) / 180;
const WX = CX + Math.cos(A) * 4.3;
const WZ = CZ + Math.sin(A) * 4.3;
export const WISH_ARRIVAL = { position: [WX, 1.2, WZ] as [number, number, number], yaw: Math.atan2(-(CX - WX), -(CZ - WZ)) };
