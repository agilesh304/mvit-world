import type { Copy } from '../copy/dictionary';
import type { Landmark } from '../world/seats';
import type { DayPart } from './dayPart';

/** A line and where it stands in the dictionary, which is also the name of its voice clip */
export interface Line {
  text: string;
  group: DayPart | 'any';
  index: number;
}

/** The lines of a bench, those about this hour first. Both voices take turns in the same order, so a switch of language keeps the place */
export function linesFor(copy: Copy, landmark: Landmark, part: DayPart): Line[] {
  const all = copy.scenic.lines[landmark];
  const now = all[part].map((text, index): Line => ({ text, group: part, index }));
  const any = all.any.map((text, index): Line => ({ text, group: 'any', index }));
  const out: Line[] = [];
  for (let i = 0; i < Math.max(now.length, any.length); i++) out.push(...[now[i], any[i]].filter(Boolean));
  return out;
}

/** Seconds: before the first line, a line on screen (longer lines stay longer), and the quiet after it */
export const FIRST_LINE = 2.6;
export const QUIET = 5.5;
export const readingTime = (text: string): number => Math.min(9, 3.6 + text.length * 0.055);
