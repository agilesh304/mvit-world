import { COVER, DODGE, MOVE } from '../core/classroom/rules';
import { chatBlocked } from './chatWords';

/**
 * Last Bench Dodge's global scorecard, the rules without a network (functions/api/board/*, verify). SERVER ONLY: it imports the word list.
 *
 * A run is checked against what the game's own rules (core/classroom/rules.ts) make possible before it is kept: landings come no sooner
 * than `DODGE.opening` and then no closer than `MIN_GAP`, at most three throws at once, so a score past `maxScoreFor(seconds)` cannot be
 * real; close calls never outnumber the dodges, and the notebook (two charges, unlocked at 15) saves a handful at most.
 */
export const BOARD = {
  /** the game's id in board_scores (supabase/002_nextgen.sql) and in the endpoints' `?game=` */
  game: 'bench-dodge',
  param: 'dodge',
  maxScore: 5000,
  maxSecs: 3600,
  /** the top lists are kept at the edge this long */
  keepS: 30,
  top: 10,
} as const;

/** The quickest two landings can follow each other (rules.ts planNext: the pace's floor, never closer than a move and its slack) */
export const MIN_GAP = Math.max(DODGE.gap.to * (1 - DODGE.gap.spread / 2), MOVE.across + DODGE.margin + 0.05);
/** The most a run of `secs` seconds can score: every landing at the quickest, three throws each */
export const maxScoreFor = (secs: number): number => (!(secs >= DODGE.opening) ? 0 : 3 * (Math.floor((secs - DODGE.opening) / MIN_GAP) + 1));

export interface DodgeRun {
  score: number;
  secs: number;
  close: number;
  blocks: number;
}
export type RunWhy = 'shape' | 'implausible';

const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** A run as it came from a page: its numbers in range and possible under the rules, or why not */
export function checkRun(raw: Record<string, unknown>): { ok: true; run: DodgeRun } | { ok: false; why: RunWhy } {
  const { score, secs, close, blocks } = raw;
  if (!int(score, 1, BOARD.maxScore) || typeof secs !== 'number' || !Number.isFinite(secs) || secs < 0 || secs > BOARD.maxSecs || !int(close, 0, BOARD.maxScore) || !int(blocks, 0, COVER.charges * 3)) return { ok: false, why: 'shape' };
  if (score > maxScoreFor(secs) || close > score || blocks > score || (blocks > 0 && score < COVER.unlockAt)) return { ok: false, why: 'implausible' };
  return { ok: true, run: { score, secs, close, blocks } };
}

/** The name the board shows: letters, digits and a little punctuation, 16 at most; missing or a listed word reads "Explorer" */
export function boardName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.slice(0, 64).replace(/[^\p{L}\p{M}\p{N} .&'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() : '';
  return s && !chatBlocked(s) ? s : 'Explorer';
}
/** The department tag: letters, digits, & and dashes, 12 at most */
export const boardDept = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/[^A-Za-z0-9& -]/g, '').trim().slice(0, 12) : '');

export interface BoardRow {
  rank: number;
  name: string;
  dept: string;
  score: number;
}
/** Rows as Postgres sent them (`board_top`), checked again and ranked; null if the answer is not a list */
export function readBoardRows(raw: unknown): BoardRow[] | null {
  if (!Array.isArray(raw)) return null;
  const rows: BoardRow[] = [];
  for (const r of raw.slice(0, BOARD.top)) {
    const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    if (!int(o.score, 0, BOARD.maxScore)) continue;
    rows.push({ rank: rows.length + 1, name: boardName(o.name), dept: boardDept(o.dept), score: o.score });
  }
  return rows;
}
