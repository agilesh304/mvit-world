/**
 * Campus chat (docs/SUPABASE_PLAN.md), the room's open chat and the private notes alike: what a message may look like. Pure, shared by the client (instant feedback), the server
 * (`src/server/chatPost.ts`, which decides) and verify. The word filter is NOT here: it lives in `src/server/chatWords.ts`, server only,
 * so the list never ships in the client bundle.
 *
 * A note is at most CHAT.max characters of Latin letters (Tanglish), digits, a little punctuation and a small curated emoji set. Links,
 * handles, emails, contact-seeking ("insta id", "dm me") and phone numbers are refused: the audience includes school students.
 */
export const CHAT = {
  /** characters a message may have (the database's own limit) */
  max: 80,
  /** a sender's notes are at least this far apart (ms), on the server */
  gapMs: 3000,
  /** the hub relays one note per this many ms per guest */
  relayGapMs: 2000,
} as const;

/** The emoji a note may carry, one code point each (a trailing U+FE0F is allowed and dropped) */
export const CHAT_EMOJI = ['😂', '😄', '😅', '🙂', '😎', '😮', '🥳', '🔥', '👍', '👋', '🙏', '🎉', '❤', '💯', '✨', '⭐', '🎄', '🎅', '🎁', '🛷', '☕', '🚲', '📚', '🏏'] as const;
const EMOJI = new Set<string>(CHAT_EMOJI);

export type ChatRefusal = 'empty' | 'long' | 'chars' | 'link' | 'handle' | 'phone' | 'words' | 'fast' | 'same' | 'blocked' | 'off' | 'busy';
export type ChatShape = { ok: true; text: string } | { ok: false; why: ChatRefusal };

/** Spaces tidied, the emoji variation selector dropped, NFC */
export function tidyChat(raw: string): string {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/️/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PLAIN = /^[A-Za-z0-9 .,!?'-]$/;
/** links: a scheme, www, a domain ending straight after a dot (spaced only for .com, so "come in. me too" is fine), "dot com", a short link */
const LINK = /(https?|ftp)\s*:|www\s*\.|\b[a-z0-9-]+\.(com|in|net|org|io|me|co|ly|gg|app|xyz|link|site|online|info|tk|ml)\b|\b[a-z0-9-]+\s*\.\s*com\b|\bdot\s*(com|in|net|org)\b|\b(bit\s*ly|t\s*\.\s*me|wa\s*\.\s*me|linktr)/i;
/** handles and contact-seeking: an @, or asking for or giving an account on another app */
const HANDLE = /@|\b(insta|instagram|ig|snap|snapchat|sc|whatsapp|whatsap|watsapp|wa|telegram|tg|fb|facebook|discord|twitter|x)\s*(id|handle|account|acc|number|no|num|pannu|podu|kudu)\b|\bdm\s*me\b|\bmy\s*(insta|snap|number|num|ph)\b|\b(add|follow)\s*me\b|\bphone\s*(no|num|number)\b/i;

/** Is this a message the campus chat may carry? (the server's word filter comes on top) */
export function chatShape(raw: string): ChatShape {
  const text = tidyChat(raw);
  if (!text) return { ok: false, why: 'empty' };
  const chars = [...text];
  if (chars.length > CHAT.max) return { ok: false, why: 'long' };
  if (HANDLE.test(text)) return { ok: false, why: 'handle' };
  if (LINK.test(text)) return { ok: false, why: 'link' };
  if (chars.some((c) => !PLAIN.test(c) && !EMOJI.has(c))) return { ok: false, why: 'chars' };
  // five digits or more once spaces, dots and dashes go: a phone number in pieces
  if (/\d{5,}/.test(text.replace(/[\s.,'-]/g, ''))) return { ok: false, why: 'phone' };
  return { ok: true, text };
}

/** A note's id as the server issues it (a UUID): the only thing about a note that ever travels between players */
export const NOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isNoteId = (id: unknown): id is string => typeof id === 'string' && NOTE_ID.test(id);

/** Name and department as a message carries them: plain and short. The server stores these, and a bubble finds its player's head by them */
export const plainName = (raw: unknown): string => String(raw ?? '').replace(/[<>\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
export const plainDept = (raw: unknown, max = 12): string => String(raw ?? '').replace(/[^A-Za-z0-9& -]/g, '').trim().slice(0, max);
/** The room's lines give two of the department's twelve letters to their mark (src/server/chatPost.ts) */
export const ROOM_DEPT = 10;

/** One line of the room's open chat, as `GET /api/chat/room` gives it: `who` is the same for one sender, and tells nobody who they are */
export interface RoomLine {
  id: string;
  who: string;
  name: string;
  dept: string;
  body: string;
  /** seconds since it was sent, by the server's clock */
  ago: number;
}
