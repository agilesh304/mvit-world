import { createStore } from '../activities/store';
import { ROOM_DEPT, chatShape, isNoteId, plainDept, plainName, type ChatRefusal, type RoomLine } from './chatShape';
import { chatConfig, deviceKey, nameMuted, reportNote } from './chatClient';

/**
 * The room's open chat on this device (docs/SUPABASE_PLAN.md): everybody on campus reads the same lines. It only calls our own
 * `/api/chat/room` and asks again every few seconds, so the room Worker carries none of it and needs no change; how often is `askAgain`.
 * No answer is never an error on screen: the lines already here stay, and it asks again later.
 */
export interface RoomSaid extends RoomLine {
  mine: boolean;
  /** when it was sent, by this device's clock (ms) */
  at: number;
}

const WHO_STORE = 'mvit-chat-who';
const HUSH_STORE = 'mvit-muted-room';
const MOST = 40;
/** Somebody's new line hangs over their head this long, and passes by on the closed chat (seconds) */
export const ROOM_BUBBLE = 7;

export const roomLines = createStore<RoomSaid[]>([]);
/** Lines that came while the sheet was closed */
export const roomUnread = createStore(0);
/** The newest line by somebody else, for the ticker on the closed chat */
export const roomFresh = createStore<RoomSaid | null>(null);
/** The last answer: false when the chat could not be read */
export const roomHeard = createStore(true);

const box = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
/** This device as the others know it: the server says so with the first line it takes */
let me = box()?.getItem(WHO_STORE) ?? '';
const savedHush = (): string[] => {
  try {
    const v: unknown = JSON.parse(box()?.getItem(HUSH_STORE) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-100) : [];
  } catch {
    return [];
  }
};
/** The senders muted here */
export const roomHushed = createStore<string[]>(savedHush());
export const setRoomHushed = (who: string, on: boolean): void => {
  const next = [...roomHushed.get().filter((w) => w !== who), ...(on ? [who] : [])].slice(-100);
  box()?.setItem(HUSH_STORE, JSON.stringify(next));
  roomHushed.set(next);
};
export const clearRoomHushed = (): void => {
  box()?.removeItem(HUSH_STORE);
  roomHushed.set([]);
};
/** Is this line kept from the reader? Muted here, or their card is */
export const lineHushed = (l: Pick<RoomSaid, 'who' | 'name' | 'dept' | 'mine'>): boolean => !l.mine && (roomHushed.get().includes(l.who) || nameMuted(l.name, l.dept));

/** The reported lines of this visit: the server may still hand one out for a moment */
const reported = new Set<string>();
export const reportRoomLine = (id: string, reason: 'abuse' | 'contact' | 'spam' | 'other' = 'other'): void => {
  reported.add(id);
  roomLines.set(roomLines.get().filter((l) => l.id !== id));
  if (roomFresh.get()?.id === id) roomFresh.set(null);
  reportNote(id, reason);
};

// ---- what hangs over a head: the last line of each, by the name and department on their plate
const over = new Map<string, { text: string; until: number }>();
const plate = (name: string, dept: string): string => `${plainName(name)}|${plainDept(dept, ROOM_DEPT)}`;
const hang = (l: RoomSaid): void => {
  const until = l.at + ROOM_BUBBLE * 1000;
  if (until > Date.now()) over.set(l.mine ? 'me' : plate(l.name, l.dept), { text: l.body, until });
};
const still = (key: string): string => {
  const b = over.get(key);
  if (!b) return '';
  if (b.until > Date.now()) return b.text;
  over.delete(key);
  return '';
};
/** What this one has just said in the room, or '' */
export const saidOver = (card: { name: string; dept: string }): string => (over.size ? still(plate(card.name, card.dept)) : '');
/** The player's own line, over their own head */
export const saidByMe = (): string => (over.size ? still('me') : '');

const isLine = (l: unknown): l is RoomLine => {
  const r = l as RoomLine;
  return !!r && typeof r === 'object' && isNoteId(r.id) && typeof r.who === 'string' && typeof r.name === 'string' && typeof r.dept === 'string' && typeof r.body === 'string' && typeof r.ago === 'number';
};

let sheetOpen = false;
let first = true;
/** Puts what the server handed out beside what is here: each line once, in the order it was sent */
export function takeRoom(raw: unknown[], now = Date.now()): void {
  const old = roomLines.get();
  const had = new Map(old.map((l) => [l.id, l]));
  const came: RoomSaid[] = [];
  const all = raw.filter(isLine).filter((l) => !reported.has(l.id)).map((l): RoomSaid => {
    const here = had.get(l.id);
    if (here) return here;
    const line = { id: l.id, who: l.who.slice(0, 24), name: l.name.slice(0, 16), dept: l.dept.slice(0, 12), body: l.body.slice(0, 80), ago: l.ago, mine: me !== '' && l.who === me, at: now - Math.max(0, l.ago) * 1000 };
    came.push(line);
    return line;
  });
  if (came.length || all.length < old.length) {
    // (a line of one's own that this answer has not got yet stays)
    const ids = new Set(all.map((l) => l.id));
    const own = old.filter((l) => l.mine && !ids.has(l.id) && now - l.at < 15_000);
    roomLines.set([...all, ...own].sort((a, b) => a.at - b.at).slice(-MOST));
  }
  // what was said before this visit is there to read, but it is no news
  const news = first ? [] : came.filter((l) => !l.mine && !lineHushed(l));
  first = false;
  for (const l of news) hang(l);
  const last = news[news.length - 1];
  if (last && !sheetOpen) {
    roomUnread.set(roomUnread.get() + news.length);
    if (now - last.at < 60_000) roomFresh.set(last);
  }
}

/** Says a line to everybody on campus */
export async function sayInRoom(text: string, card: { name: string; dept: string }): Promise<{ ok: true } | { ok: false; why: ChatRefusal }> {
  if (!chatConfig.get().enabled) return { ok: false, why: 'off' };
  const shaped = chatShape(text);
  if (!shaped.ok) return shaped;
  try {
    const res = await fetch('/api/chat/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: deviceKey(), name: card.name, dept: card.dept, text: shaped.text }) });
    const r = (await res.json()) as { ok?: boolean; why?: unknown; line?: { id?: unknown; who?: unknown; name?: unknown; dept?: unknown } };
    if (r.ok !== true || !r.line || !isNoteId(r.line.id)) return { ok: false, why: (typeof r.why === 'string' ? r.why : 'busy') as ChatRefusal };
    if (typeof r.line.who === 'string' && r.line.who !== me) {
      me = r.line.who;
      box()?.setItem(WHO_STORE, me);
    }
    const line: RoomSaid = { id: r.line.id, who: me, name: String(r.line.name ?? card.name), dept: String(r.line.dept ?? ''), body: shaped.text, ago: 0, mine: true, at: Date.now() };
    if (!roomLines.get().some((l) => l.id === line.id)) roomLines.set([...roomLines.get(), line].slice(-MOST));
    hang(line);
    return { ok: true };
  } catch {
    return { ok: false, why: 'busy' };
  }
}

/**
 * What the reading may cost. Cloudflare's free plan has 100,000 requests a day (from 5:30 in the morning, IST) for the whole account, and the live
 * room may take 80,000 of them (`ROOM_LIMITS`), so the chat is paced by how many are on campus: `least` (ms) while they are few, `each` (ms) for every head
 * once they are many. All of them together then ask about once a second, whether they are ten or sixty. A device that has asked `free` times
 * today slows down from there, up to `most` times
 */
export const PACE = { open: { least: 3000, each: 400 }, talk: { least: 6000, each: 1500 }, quiet: { least: 15_000, each: 2250 }, free: 300, most: 4, giveUp: 300_000 } as const;

/**
 * How long until the room is asked again (ms), or null for not at all: quick while the sheet is open or people are talking, slow when it is
 * quiet, never in a hidden tab, asleep, alone on campus with the sheet closed, or with the chat switched off. `spent`: this device's asks today; `slow`:
 * what the server says (`app_config`, chat.slow), so that everybody can be slowed down without a deploy
 */
export function askAgain(s: { on: boolean; hidden: boolean; asleep: boolean; open: boolean; others: number; sinceLine: number; failed: number; spent?: number; slow?: number }): number | null {
  if (!s.on || s.hidden || s.asleep) return null;
  if (!s.open && s.others <= 0) return null;
  const p = s.open ? PACE.open : s.sinceLine < 90_000 ? PACE.talk : PACE.quiet;
  const worn = Math.min(PACE.most, Math.max(1, (s.spent ?? 0) / PACE.free));
  const pace = Math.round(Math.max(p.least, (s.others + 1) * p.each) * worn * Math.max(1, s.slow ?? 1));
  // a server that does not answer (the day's requests are gone, say) is left alone longer and longer
  return s.failed ? Math.max(pace, Math.min(PACE.giveUp, 5000 * 2 ** Math.min(s.failed, 6))) : pace;
}

const SPENT_STORE = 'mvit-chat-asked';
/** The day the requests are counted in: UTC's, as Cloudflare does */
const spendDay = (now: number): number => Math.floor(now / 86_400_000);
let spent = { day: -1, n: 0 };
/** This device's asks today; `more` adds to them. Kept, so a reload is no way round it */
export function askedToday(now = Date.now(), more = 0): number {
  const day = spendDay(now);
  if (spent.day !== day) {
    const [d, n] = (box()?.getItem(SPENT_STORE) ?? '').split(':').map(Number);
    spent = { day, n: d === day && Number.isFinite(n) && n > 0 ? n : 0 };
  }
  if (more) {
    spent.n += more;
    try {
      box()?.setItem(SPENT_STORE, `${spent.day}:${spent.n}`);
    } catch {
      // a full or shut store: counted for this visit only
    }
  }
  return spent.n;
}

let wake: () => void = () => {};
/** The sheet opens or closes: what is unread is read, and the newest lines are asked for at once */
export function setRoomOpen(on: boolean): void {
  sheetOpen = on;
  if (!on) return;
  roomUnread.set(0);
  roomFresh.set(null);
  wake();
}

/** Listens to the room for as long as the player is in the campus; `state` says how it is with them now. Returns the way to stop */
export function listenToRoom(state: () => { asleep: boolean; others: number }): () => void {
  let timer = 0;
  let asked = -1e9;
  let busy = false;
  let failed = 0;
  let slow = 1;
  let stopped = false;
  const ask = async () => {
    busy = true;
    asked = Date.now();
    askedToday(asked, 1);
    let heard = false;
    try {
      const res = await fetch('/api/chat/room', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
      const r = (await res.json()) as { ok?: boolean; lines?: unknown; slow?: unknown };
      if (stopped) return;
      heard = r.ok === true && Array.isArray(r.lines);
      slow = typeof r.slow === 'number' && r.slow >= 1 ? Math.min(20, r.slow) : 1;
      if (heard) takeRoom(r.lines as unknown[]);
    } catch {
      // asked again later
    } finally {
      busy = false;
      failed = heard ? 0 : failed + 1;
      if (!stopped) roomHeard.set(heard);
    }
  };
  const look = () => {
    if (busy || stopped) return;
    const lines = roomLines.get();
    const wait = askAgain({ on: chatConfig.get().enabled, hidden: typeof document !== 'undefined' && document.hidden, ...state(), open: sheetOpen, sinceLine: Date.now() - (lines[lines.length - 1]?.at ?? 0), failed, spent: askedToday(), slow });
    if (wait !== null && Date.now() - asked >= wait) void ask();
  };
  wake = () => {
    // opening the sheet reads at once, but opening and closing it is no way to ask faster; and a server that is down stays left alone
    if (!failed && Date.now() - asked > PACE.open.least) asked = -1e9;
    look();
  };
  timer = window.setInterval(look, 1000);
  look();
  return () => {
    stopped = true;
    wake = () => {};
    window.clearInterval(timer);
  };
}
/** Verify: as on a new visit */
export const forgetRoomChat = (): void => {
  first = true;
  sheetOpen = false;
  me = '';
  over.clear();
  reported.clear();
  roomLines.set([]);
  roomUnread.set(0);
  roomFresh.set(null);
  roomHeard.set(true);
};
