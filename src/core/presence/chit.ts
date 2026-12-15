import { createStore } from '../activities/store';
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

/** Draws like a real box of chits: every fortune once before any comes again, and never the same one twice running */
export class ChitBox {
  private left: number[] = [];
  private last = -1;
  draw(random: () => number = Math.random): number {
    if (!this.left.length) this.left = Array.from({ length: CHIT_COUNT }, (_, i) => i);
    let i = Math.min(this.left.length - 1, Math.floor(random() * this.left.length));
    if (this.left[i] === this.last) i = (i + 1) % this.left.length;
    this.last = this.left.splice(i, 1)[0];
    return this.last;
  }
}
export const chitBox = new ChitBox();
