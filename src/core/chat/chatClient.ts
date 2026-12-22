import { createStore } from '../activities/store';
import type { LiveCard } from '../presence/crowd';
import { takeSiteConfig } from '../net/siteConfig';
import { CHAT, chatShape, isNoteId, type ChatRefusal } from './chatShape';

/**
 * The 5-message demo chat on this device (docs/SUPABASE_PLAN.md): the live switch (`/api/config`), the device's own secret, the notes
 * left, the threads of this visit, mute and report. It only ever calls our own `/api/*` (never Supabase), and only an id travels between
 * players (campusNet.ts `sendNote`): the text is fetched from `/api/chat/msg`.
 */

const KEY_STORE = 'mvit-chat-key';
const LEFT_STORE = 'mvit-chat-left';
const MUTE_STORE = 'mvit-muted';
const MAX_MUTED = 100;

/** The live switch: off until `/api/config` says on (and always off where there is no `/api`, as on the dev server) */
export const chatConfig = createStore<{ enabled: boolean; loaded: boolean }>({ enabled: false, loaded: false });
/** How often the switch may be asked again: the server and the browser keep it a minute anyway; a failed ask may retry sooner */
export const CONFIG_RECHECK_MS = 60_000;
const CONFIG_RETRY_MS = 15_000;
let lastAsk = { at: -Infinity, ok: false, busy: false };

/**
 * Ask `/api/config` for the switch: on arrival, and again (at most once a minute; 15 s after a failure) whenever a player's card opens or the
 * tab comes back, so a chat paused and switched on again reaches open tabs without a reload. `now` from outside for verify
 */
export function loadChatConfig(now: number = Date.now()): void {
  if (typeof fetch === 'undefined' || lastAsk.busy) return;
  if (now - lastAsk.at < (lastAsk.ok ? CONFIG_RECHECK_MS : CONFIG_RETRY_MS)) return;
  lastAsk = { at: now, ok: false, busy: true };
  fetch('/api/config', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((c: unknown) => {
      const known = c !== null && typeof c === 'object';
      if (known) takeSiteConfig(c); // the season switches and the top notice travel in the same answer
      lastAsk = { at: lastAsk.at, ok: known, busy: false };
      // a failed ask keeps what the last good one said
      if (known || !chatConfig.get().loaded) chatConfig.set({ enabled: (c as { chat?: { enabled?: unknown } } | null)?.chat?.enabled === true, loaded: true });
    })
    .catch(() => {
      lastAsk = { at: lastAsk.at, ok: false, busy: false };
      if (!chatConfig.get().loaded) chatConfig.set({ enabled: false, loaded: true });
    });
}
/** Verify: forget when the switch was last asked */
export const forgetChatConfigAsk = (): void => {
  lastAsk = { at: -Infinity, ok: false, busy: false };
};
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && chatConfig.get().loaded) loadChatConfig();
  });
}

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** This device's own secret: 24 random bytes, base64url. Never shared with anyone but our server, which keeps only its hash */
export function deviceKey(): string {
  const s = store();
  const old = s?.getItem(KEY_STORE);
  if (old && /^[A-Za-z0-9_-]{32}$/.test(old)) return old;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  s?.setItem(KEY_STORE, key);
  return key;
}

/**
 * Notes this device has left (the server's word; this copy only draws the dots). Nothing saved yet (a device that never sent one) is the full
 * quota: `Number(null)` is 0, which once locked every new player's sheet before their first note
 */
export const savedLeft = (saved: string | null | undefined = store()?.getItem(LEFT_STORE)): number => {
  if (saved === null || saved === undefined || saved.trim() === '') return CHAT.quota;
  const n = Number(saved);
  return Number.isInteger(n) && n >= 0 && n <= CHAT.quota ? n : CHAT.quota;
};
export const chatLeft = createStore<number>(savedLeft());
const setLeft = (n: number) => {
  const left = Math.max(0, Math.min(CHAT.quota, Math.floor(n)));
  store()?.setItem(LEFT_STORE, String(left));
  chatLeft.set(left);
};

/** A note in a thread of this visit */
export interface ChatLine {
  id: string;
  mine: boolean;
  body: string;
  at: number;
}
/** The threads of this visit, by the other player's channel id (nothing of them is kept) */
export const chatThreads = createStore<Record<string, ChatLine[]>>({});
const addLine = (peer: string, line: ChatLine) => {
  const all = chatThreads.get();
  const old = all[peer] ?? [];
  if (old.some((l) => l.id === line.id)) return;
  chatThreads.set({ ...all, [peer]: [...old, line].slice(-20) });
};
const dropLine = (id: string) => {
  const all = chatThreads.get();
  chatThreads.set(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.filter((l) => l.id !== id)])));
};

export type SendResult = { ok: true } | { ok: false; why: ChatRefusal };

/** Sends a note to `peer` (their channel id): the server shapes, filters and counts it; then only its id goes to them, through the hub */
export async function sendChat(peer: string, text: string, card: Pick<LiveCard, 'name' | 'dept'>, relay: (to: string, id: string) => void): Promise<SendResult> {
  if (!chatConfig.get().enabled) return { ok: false, why: 'off' };
  if (chatLeft.get() <= 0) return { ok: false, why: 'quota' };
  const shaped = chatShape(text);
  if (!shaped.ok) return shaped;
  try {
    const res = await fetch('/api/chat/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: deviceKey(), name: card.name, dept: card.dept, text: shaped.text }),
    });
    const r = (await res.json()) as { ok?: boolean; id?: unknown; left?: unknown; why?: unknown };
    if (typeof r.left === 'number') setLeft(r.left);
    if (r.ok === true && isNoteId(r.id)) {
      relay(peer, r.id);
      addLine(peer, { id: r.id, mine: true, body: shaped.text, at: Date.now() });
      return { ok: true };
    }
    if (r.why === 'quota') setLeft(0);
    return { ok: false, why: (typeof r.why === 'string' ? r.why : 'busy') as ChatRefusal };
  } catch {
    return { ok: false, why: 'busy' };
  }
}

/** A note's id arrived for this player: its text from our server, into the thread. Null if it is gone, hidden or the sender is muted */
export async function takeNote(peer: string, card: LiveCard, id: string): Promise<ChatLine | null> {
  if (!isNoteId(id) || isMuted(card)) return null;
  try {
    const res = await fetch(`/api/chat/msg?id=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } });
    const r = (await res.json()) as { ok?: boolean; body?: unknown };
    if (r.ok !== true || typeof r.body !== 'string' || isMuted(card)) return null;
    const line: ChatLine = { id, mine: false, body: r.body.slice(0, 80), at: Date.now() };
    addLine(peer, line);
    return line;
  } catch {
    return null;
  }
}

/** Reports a note: hidden here at once, then told to the server (two devices reporting a sender block them) */
export function reportNote(id: string, reason: 'abuse' | 'contact' | 'spam' | 'other' = 'other'): void {
  if (!isNoteId(id)) return;
  dropLine(id);
  fetch('/api/chat/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: deviceKey(), id, reason }) }).catch(() => {});
}

// ---- mute: by the card (channel ids change every visit), kept on the device
const cardKey = (c: Pick<LiveCard, 'name' | 'dept' | 'colour'>) => `${c.name}|${c.dept}|${c.colour}`;
const savedMuted = (): string[] => {
  try {
    const v: unknown = JSON.parse(store()?.getItem(MUTE_STORE) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-MAX_MUTED) : [];
  } catch {
    return [];
  }
};
export const mutedCards = createStore<string[]>(savedMuted());
export const isMuted = (c: Pick<LiveCard, 'name' | 'dept' | 'colour'> | undefined | null): boolean => !!c && mutedCards.get().includes(cardKey(c));
export function setMuted(c: Pick<LiveCard, 'name' | 'dept' | 'colour'>, on: boolean): void {
  const k = cardKey(c);
  const next = mutedCards.get().filter((x) => x !== k);
  if (on) next.push(k);
  const kept = next.slice(-MAX_MUTED);
  store()?.setItem(MUTE_STORE, JSON.stringify(kept));
  mutedCards.set(kept);
}
