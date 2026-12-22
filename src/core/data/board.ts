import { createStore } from '../activities/store';
import { deviceKey } from '../chat/chatClient';

/**
 * Last Bench Dodge's global scorecard on this device (functions/api/board/*, supabase/002_nextgen.sql): the Top 10 of today and of all time,
 * and a run sent after each knockout. Only our own `/api/board/*` is called, never Supabase.
 *
 * Asked only on our Pages hosts (or with `?board=1` for wrangler pages dev): no request in `vite dev` or the headless shots. A server
 * without the board (`{ rows: null }`, a failure, a timeout) leaves both lists `null`: the card simply shows no global part, and the
 * Personal Best (dodgeBest.ts, this device) works as ever, offline too.
 */
export interface BoardRow {
  rank: number;
  name: string;
  dept: string;
  score: number;
}
export type BoardScope = 'today' | 'all';
export interface BoardState {
  /** undefined: not asked yet; null: no board here (hidden) */
  today?: BoardRow[] | null;
  all?: BoardRow[] | null;
  /** a Preview deploy: runs are checked, never kept */
  preview: boolean;
  /** this device's last run beat the all-time #1 (as the board stood when the run began) */
  newTop: boolean;
}
export const dodgeBoard = createStore<BoardState>({ preview: false, newTop: false });

/** Our Pages hosts (Production and the Preview deploys), or anywhere with `?board=1` */
export function boardHere(host: string, search: string): boolean {
  return host === 'mvit-world.pages.dev' || /^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host) || new URLSearchParams(search).get('board') === '1';
}
const here = (): boolean => typeof fetch !== 'undefined' && typeof location !== 'undefined' && boardHere(location.hostname, location.search);
export const boardPreview = (host: string): boolean => host !== 'mvit-world.pages.dev';

/** The rows from the endpoint's answer, checked: a list of at most 10, or null */
export function boardRowsOf(body: unknown): BoardRow[] | null {
  const rows = body && typeof body === 'object' ? (body as { rows?: unknown }).rows : null;
  if (!Array.isArray(rows)) return null;
  return rows.slice(0, 10).flatMap((r, i) => {
    const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    if (!Number.isInteger(o.score) || (o.score as number) < 0) return [];
    return [{ rank: i + 1, name: typeof o.name === 'string' ? o.name.slice(0, 16) : '', dept: typeof o.dept === 'string' ? o.dept.slice(0, 12) : '', score: o.score as number }];
  });
}

/** The all-time #1's score as known now (0: none) */
export const topScore = (s: BoardState = dodgeBoard.get()): number => (s.all && s.all.length ? s.all[0].score : 0);

const ASK_MS = 4000;
async function ask(url: string, init?: RequestInit): Promise<unknown> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), ASK_MS) : 0;
  try {
    const res = await fetch(url, { ...init, signal: ctl?.signal, credentials: 'same-origin' });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Both lists, fresh (the server keeps them 30 s at the edge) */
export async function loadBoard(): Promise<void> {
  if (!here()) return;
  const [today, all] = await Promise.all([ask('/api/board/top?game=dodge&scope=today'), ask('/api/board/top?game=dodge&scope=all')]);
  dodgeBoard.set({ ...dodgeBoard.get(), today: boardRowsOf(today), all: boardRowsOf(all), preview: boardPreview(location.hostname) });
}

/**
 * A finished run: "New Global #1!" when it beats the all-time #1 as the board stood, then the run goes to the server (Production keeps it,
 * Preview only checks it) and the lists are read again
 */
export async function sendDodgeRun(run: { score: number; secs: number; close: number; blocks: number }, who: { name: string; dept: string }): Promise<void> {
  if (!here() || !(run.score > 0)) return;
  const before = dodgeBoard.get();
  const known = before.all !== undefined && before.all !== null;
  dodgeBoard.set({ ...before, newTop: known && run.score > topScore(before) });
  const key = deviceKey();
  await ask('/api/board/submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ game: 'dodge', key, name: who.name, dept: who.dept, score: Math.floor(run.score), secs: Math.round(run.secs * 100) / 100, close: run.close, blocks: run.blocks }),
  });
  await loadBoard();
}
