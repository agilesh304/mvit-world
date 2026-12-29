import { CHAT, ROOM_DEPT, chatShape, isNoteId, plainDept, plainName, type ChatRefusal, type RoomLine } from '../core/chat/chatShape';
import { chatBlocked, isScrap } from './chatWords';
import { rest, rpc, sha256Hex, type SupabaseEnv } from './supabase';

/**
 * Campus chat on the server (docs/SUPABASE_PLAN.md), SERVER ONLY: one way in for the room's open chat (`/api/chat/room`) and the private
 * notes (`/api/chat/send`). Nobody has a quota any more. What stays, because the players include school students: the shape (no links,
 * handles or phone numbers), the word list, 3 s between two messages, the block after reports, the switch in `app_config`, and a high daily
 * cap on one (salted, hashed) address, which a whole college may share.
 *
 * It uses the tables `supabase/001_chat.sql` made, row by row, so no new SQL has to be run. A line of the room is a row of `chat_messages`
 * whose department begins with a mark no player can type (`plainDept` drops the `#`): `#l` from the live site, `#p` from a preview deploy.
 * So a private note can never be read as a line of the room, and what is tried out on Preview never shows on the live site.
 */
export interface ChatEnv extends SupabaseEnv {
  CHAT_SALT?: string;
}

export const DEVICE_KEY = /^[A-Za-z0-9_-]{32,64}$/;
const PRODUCTION_HOST = 'mvit-world.pages.dev';

export const ROOM = {
  /** messages one address may send in a day: a college shares one */
  perAddress: 1500,
  /** the room shows this many lines, and none older than this */
  lines: 30,
  hours: 2,
  /** an instance hands the same lines out this long (ms), and asks for the switch this seldom */
  keepMs: 1500,
  switchMs: 30_000,
  /** the same words again within this long are refused (ms) */
  sameMs: 30_000,
  /** a letter or a few, sent this soon after one another, are read as one message */
  scrapMs: 45_000,
} as const;

/** The card's name as the server stores it: never a listed word */
export function cleanName(raw: unknown): string {
  const s = plainName(raw);
  return s && !chatBlocked(s) ? s : 'Student';
}
const cleanDept = (raw: unknown, max: number): string => {
  const s = plainDept(raw, max);
  return chatBlocked(s) ? '' : s;
};
/** The IST day, for the daily hash of an address */
export const istDay = (now: number): string => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
/** The mark of the room's lines on this host */
export const roomMark = (url: string): '#l' | '#p' => (new URL(url).hostname === PRODUCTION_HOST ? '#l' : '#p');
/** A sender as the others know them: the same for all their lines, and no way back to the device */
const whoOf = async (salt: string, device: string): Promise<string> => (await sha256Hex(`${salt}|who|${device}`)).slice(0, 12);

/** What is left of a message without its signs and case, to know the same words again */
const bare = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || s;

let switched: { until: number; on: boolean; slow: number } | null = null;
/** Is the chat on? The row in `app_config`; no answer is off */
async function chatOn(env: ChatEnv, fetcher: typeof fetch, now: number): Promise<boolean> {
  if (switched && now < switched.until) return switched.on;
  const raw = await rpc<{ chat?: { enabled?: unknown; slow?: unknown } }>(env, 'app_config_read', {}, fetcher);
  if (raw === null) return false;
  const slow = Number(raw.chat?.slow);
  switched = { until: now + ROOM.switchMs, on: raw.chat?.enabled === true, slow: slow >= 1 ? Math.min(20, slow) : 1 };
  return switched.on;
}
/** How many times slower everybody is to read (`{"enabled": true, "slow": 3}` in the `chat` row): the brake for a day that runs out of requests */
export const roomSlow = (): number => switched?.slow ?? 1;
const kept = new Map<string, { until: number; lines: RoomLine[]; at: number }>();
/** Verify: forget what this instance keeps */
export const forgetRoom = (): void => {
  switched = null;
  kept.clear();
};

export type Posted = { ok: true; id: string; who: string; name: string; dept: string } | { ok: false; why: ChatRefusal; status?: number };

/** Takes one message in: `room` is the page's URL for a line of the open chat, null for a private note. A refusal never echoes a word */
export async function postNote(request: Request, body: Record<string, unknown> | null, env: ChatEnv, room: string | null, fetcher: typeof fetch, now: number): Promise<Posted> {
  if (!body || typeof body.key !== 'string' || !DEVICE_KEY.test(body.key) || typeof body.text !== 'string') return { ok: false, why: 'busy', status: 400 };
  const salt = env.CHAT_SALT?.trim();
  if (!salt || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return { ok: false, why: 'off' };
  const shaped = chatShape(body.text);
  if (!shaped.ok) return shaped;
  if (chatBlocked(shaped.text)) return { ok: false, why: 'words' };
  if (!(await chatOn(env, fetcher, now))) return { ok: false, why: 'off' };

  const ip = request.headers.get('cf-connecting-ip') ?? '';
  const [device, address] = await Promise.all([sha256Hex(`mvit-chat-device|${body.key}`), sha256Hex(`${salt}|chat|${istDay(now)}|${ip}`)]);
  const [known, day] = await Promise.all([
    rest<{ blocked: boolean; last_at: string | null; last_body: string | null }>(env, `chat_devices?device=eq.${device}&select=blocked,last_at,last_body`, {}, fetcher),
    rest<{ sent: number }>(env, `chat_ip_days?ip_day=eq.${address}&select=sent`, {}, fetcher),
  ]);
  if (!known || !day) return { ok: false, why: 'busy' };
  const was = known[0];
  if (was?.blocked) return { ok: false, why: 'blocked' };
  if (was?.last_at && bare(was.last_body ?? '') === bare(shaped.text) && now - Date.parse(was.last_at) < ROOM.sameMs) return { ok: false, why: 'same' };
  // a word sent a piece at a time: the scraps just before this one are read with it
  if (was?.last_at && isScrap(was.last_body ?? '') && now - Date.parse(was.last_at) < ROOM.scrapMs) {
    const since = encodeURIComponent(new Date(now - ROOM.scrapMs * 2).toISOString());
    const lately = await rest<{ body: string }>(env, `chat_messages?device=eq.${device}&created_at=gte.${since}&select=body&order=created_at.desc&limit=8`, {}, fetcher);
    const rows = (lately ?? []).map((r) => String(r.body));
    const end = rows.findIndex((b) => !isScrap(b));
    if (chatBlocked(shaped.text, (end < 0 ? rows : rows.slice(0, end)).reverse().join(' '))) return { ok: false, why: 'words' };
  }
  const sent = Number(day[0]?.sent) || 0;
  if (sent >= ROOM.perAddress) return { ok: false, why: 'busy' };
  if (!was && !(await rest(env, 'chat_devices?on_conflict=device', { method: 'POST', body: { device }, prefer: 'resolution=ignore-duplicates,return=minimal' }, fetcher))) return { ok: false, why: 'busy' };

  // the turn is taken in one statement: of two sends at once, one finds the time already written
  const before = encodeURIComponent(`(last_at.is.null,last_at.lt."${new Date(now - CHAT.gapMs).toISOString()}")`);
  const turn = await rest(env, `chat_devices?device=eq.${device}&blocked=is.false&or=${before}&select=device`, { method: 'PATCH', body: { last_at: new Date(now).toISOString(), last_body: shaped.text }, prefer: 'return=representation' }, fetcher);
  if (!turn) return { ok: false, why: 'busy' };
  if (!turn.length) return { ok: false, why: 'fast' };

  const name = cleanName(body.name);
  const dept = cleanDept(body.dept, room ? ROOM_DEPT : 12);
  const [row] = await Promise.all([
    rest<{ id: string }>(env, 'chat_messages?select=id', { method: 'POST', body: { device, name, dept: room ? roomMark(room) + dept : dept, body: shaped.text }, prefer: 'return=representation' }, fetcher),
    rest(env, 'chat_ip_days?on_conflict=ip_day', { method: 'POST', body: { ip_day: address, day: istDay(now), sent: sent + 1 }, prefer: 'resolution=merge-duplicates,return=minimal' }, fetcher),
  ]);
  const id = row?.[0]?.id;
  if (!isNoteId(id)) return { ok: false, why: 'busy' };
  if (room) kept.delete(roomMark(room));
  return { ok: true, id, who: await whoOf(salt, device), name, dept };
}

/** The room's newest lines, oldest first; null when the chat is off or the database does not answer */
export async function roomLines(url: string, env: ChatEnv, fetcher: typeof fetch, now: number): Promise<RoomLine[] | null> {
  const salt = env.CHAT_SALT?.trim();
  if (!salt || !(await chatOn(env, fetcher, now))) return null;
  const mark = roomMark(url);
  const have = kept.get(mark);
  if (have && now < have.until) return have.lines.map((l) => ({ ...l, ago: l.ago + Math.round((now - have.at) / 1000) }));
  const since = encodeURIComponent(new Date(now - ROOM.hours * 3600e3).toISOString());
  const rows = await rest<{ id: string; device: string; name: string; dept: string; body: string; created_at: string }>(
    env,
    `chat_messages?select=id,device,name,dept,body,created_at,chat_devices!inner(blocked)&chat_devices.blocked=is.false&hidden=is.false&dept=like.${encodeURIComponent(mark)}*&created_at=gte.${since}&order=created_at.desc&limit=${ROOM.lines}`,
    {},
    fetcher,
  );
  if (!rows) return null;
  const mine = rows.filter((r) => isNoteId(r.id) && typeof r.body === 'string' && typeof r.dept === 'string' && r.dept.startsWith(mark)).slice(0, ROOM.lines);
  const lines = await Promise.all(
    mine.reverse().map(async (r) => ({ id: r.id, who: await whoOf(salt, r.device), name: String(r.name).slice(0, 16), dept: r.dept.slice(2, 12), body: r.body.slice(0, 80), ago: Math.max(0, Math.round((now - Date.parse(r.created_at)) / 1000)) || 0 })),
  );
  kept.set(mark, { until: now + ROOM.keepMs, at: now, lines });
  return lines;
}
