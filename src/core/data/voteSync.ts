import { VOTE_CARDS, hasHyped, hype, hypeLink, learnHype } from './hype';

/**
 * Votes by way of the site itself (functions/api/votes.ts), so they also reach devices that were never on campus together. It asks on
 * opening, every 5 minutes while the page is looked at, on coming back to the tab only if the last answer is older than FRESH_MS, and right
 * after a vote (always); a vote the server does not know yet is sent again. (The server keeps its summary 5 minutes at the edge: asking
 * more often would mostly hear the same copy.) Where there
 * is no such server (`vite dev`, a static copy) the page itself comes back instead of JSON: it stops asking, and the votes live on this
 * device and on the campus channel as before.
 */
const URL = '/api/votes';
export const EVERY_MS = 300_000;
/** coming back to the tab asks again only when the last answer is older than this (quick tab switches ask nothing) */
export const FRESH_MS = 150_000;
export type Ask = (body?: string) => Promise<{ ok: boolean; json(): Promise<unknown>; headers: { get(name: string): string | null } }>;
export type VoteAnswer = 'synced' | 'offline' | 'absent';

/** One round: what the server knows comes in; what this device voted and the server lacks goes out */
export async function syncVotes(ask: Ask): Promise<VoteAnswer> {
  try {
    const read = async (body?: string): Promise<Record<string, unknown> | null> => {
      const r = await ask(body);
      if (!r.headers.get('content-type')?.includes('json')) return null;
      if (!r.ok) throw new Error('the vote server refused');
      const { book } = (await r.json()) as { book?: Record<string, unknown> };
      learnHype(book);
      return book ?? {};
    };
    const known = await read();
    if (!known) return 'absent';
    const { me } = hype.get();
    const mine = VOTE_CARDS.filter((c) => hasHyped(hype.get(), c));
    const has = (card: string) => Array.isArray(known[card]) && (known[card] as unknown[]).includes(me);
    if (!mine.every(has)) await read(JSON.stringify({ me, cards: mine }));
    return 'synced';
  } catch {
    return 'offline';
  }
}

export function startVoteSync(): () => void {
  let absent = false;
  let busy = false;
  let more = false;
  let lastAt = 0;
  const ask: Ask = (body) => fetch(URL, { method: body ? 'POST' : 'GET', body, headers: body ? { 'content-type': 'application/json' } : undefined, signal: AbortSignal.timeout?.(10_000) });
  const round = async (force = false) => {
    if (absent || document.visibilityState === 'hidden') return;
    if (!force && Date.now() - lastAt < FRESH_MS) return;
    if (busy) {
      more = true; // a vote cast while a round is on its way: one more after it
      return;
    }
    busy = true;
    lastAt = Date.now();
    absent = (await syncVotes(ask)) === 'absent';
    busy = false;
    if (more) {
      more = false;
      void round(true);
    }
  };
  const look = () => void round();
  const timer = window.setInterval(look, EVERY_MS);
  document.addEventListener('visibilitychange', look);
  hypeLink.keep = () => void round(true); // a vote goes out at once
  look();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', look);
    hypeLink.keep = () => {};
  };
}
