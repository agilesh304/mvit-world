import { createStore } from '../activities/store';
import { istDate } from '../data/daily';
import { seeded } from '../data/dailyTasks';
import { dayNumber } from '../data/pressDay';
import type { PressDay } from '../data/types';
import { cleanText } from './crowd';

/**
 * Christmas fortune chits ("chokies") from the tree at APJ Space. Only the fortune's number travels: every screen prints it in its own voice
 * (`festive.chits` in the dictionary), so nobody can send a text of their own. The latest one pulled hangs on the tree for everyone near it
 */
export interface Chit {
  name: string;
  dept: string;
  n: number;
}
/** How many fortunes the dictionary holds, in each voice (verify checks) */
export const CHIT_COUNT = 14;
/** The fortune pinned to the tree */
export const treeChit = createStore<Chit | null>(null);

/** A chit from another browser, checked */
export function readChit(raw: unknown): Chit | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!Number.isInteger(r.n) || (r.n as number) < 0 || (r.n as number) >= CHIT_COUNT) return null;
  return { name: cleanText(r.name, 16) || 'Student', dept: cleanText(r.dept, 10) || 'MVIT', n: r.n as number };
}

/** The campus's fortune for a day in India: the first one out of everybody's box, another one tomorrow */
export const chitOfDay = (day: PressDay): number => ((dayNumber(day) % CHIT_COUNT) + CHIT_COUNT) % CHIT_COUNT;
/** The order the box gives them in on a day: the fortune of the day first, then the rest shuffled by the date, the same on every device */
export function chitOrder(day: PressDay): number[] {
  const first = chitOfDay(day);
  const rest = Array.from({ length: CHIT_COUNT }, (_, i) => i).filter((i) => i !== first);
  const random = seeded(`${day}-chits`);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
}
/** Draws like a real box of chits, filled afresh each day: every fortune once before any comes again, and never the same one twice running */
export class ChitBox {
  private day = '';
  private order: number[] = [];
  private at = 0;
  private last = -1;
  draw(day: PressDay = istDate()): number {
    if (day !== this.day) {
      this.day = day;
      this.order = chitOrder(day);
      this.at = 0;
    }
    let n = this.order[this.at++ % CHIT_COUNT];
    if (n === this.last) n = this.order[this.at++ % CHIT_COUNT]; // yesterday's last one on top of today's box
    this.last = n;
    return n;
  }
}
export const chitBox = new ChitBox();
