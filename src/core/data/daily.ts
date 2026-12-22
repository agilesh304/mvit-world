import { dayNumber } from './pressDay';
import type { PressDay } from './types';

/**
 * The daily autopilot (docs/DAILY_AUTOPILOT.md): one small edition of The MVIT Daily and one Concept of the Day for each calendar day in
 * India. They live in Supabase (supabase/003_daily_autopilot.sql), written at about 05:47 IST by the GitHub Action (scripts/daily-autopilot.mjs)
 * or by hand from a phone, and come out through our own `/api/daily`. Whatever is missing there is taken from the bank that ships with the
 * app (dailyBank.json), picked by the date alone, so every board has something for every day, on every screen the same, with no network at
 * all. Pure: no fetch, no React, no storage; the Pages Function, the app and verify share it.
 */

export type ConceptSubject = 'AI/ML' | 'DSA' | 'OS' | 'DBMS' | 'CN' | 'ECE' | 'System Design' | 'Placement';
export const CONCEPT_SUBJECTS: readonly ConceptSubject[] = ['AI/ML', 'DSA', 'OS', 'DBMS', 'CN', 'ECE', 'System Design', 'Placement'];

/** One line of tech news, or one of the bank's tips. `url` only for news, always https */
export interface TechByte {
  text: string;
  source: string;
  url?: string;
}
export interface BankConcept {
  id: string;
  subject: ConceptSubject;
  title: string;
  /** two short lines: they fit the classroom wall */
  summary: string;
  tip: string;
  code?: string;
}
export interface BankEdition {
  id: string;
  headline: string;
  subhead: string;
  note: string;
  mood: string;
}
export interface DailyBank {
  /** in the order they are shown, one a day: the eight subjects take turns */
  concepts: BankConcept[];
  editions: BankEdition[];
  /** for one date of every year ('MM-DD'), before the turn of the others */
  dated: Array<BankEdition & { on: string }>;
  /** true things worth a line, for days without fresh headlines */
  bytes: TechByte[];
}

export interface TodayEdition {
  date: PressDay;
  number: number;
  headline: string;
  subhead: string;
  note: string;
  mood: string;
  bytes: TechByte[];
}
export interface TodayConcept {
  date: PressDay;
  subject: ConceptSubject;
  title: string;
  summary: string;
  tip: string;
  code: string;
}
export interface LiveNotice {
  id: string;
  text: string;
}
/** Everything the daily surfaces show on a day */
export interface DailyPack {
  day: PressDay;
  edition: TodayEdition;
  concept: TodayConcept;
  /** announcements for the campus board and the paper's back page, newest first */
  notices: LiveNotice[];
  /** where each came from: Supabase, or the bank */
  from: { edition: 'live' | 'bank'; concept: 'live' | 'bank' };
}

/** The day edition 1 came out */
export const FIRST_EDITION: PressDay = '2026-12-11';
export const BYTES_A_DAY = 3;
export const editionNumber = (day: PressDay): number => Math.max(1, dayNumber(day) - dayNumber(FIRST_EDITION) + 1);

/** The calendar day in India at this moment: it turns at midnight, unlike the press day (pressDay.ts, 7:00 AM) */
export const istDate = (now: Date | number = Date.now()): PressDay => new Date(Number(now) + 5.5 * 3600e3).toISOString().slice(0, 10);

const wrap = (n: number, length: number): number => ((n % length) + length) % length;

/** The bank's three lines for a day, from three parts of the list, so they are never three of a kind */
export function bankBytes(bank: Pick<DailyBank, 'bytes'>, day: PressDay): TechByte[] {
  const step = Math.floor(bank.bytes.length / BYTES_A_DAY);
  return Array.from({ length: BYTES_A_DAY }, (_, k) => bank.bytes[wrap(dayNumber(day) + k * step, bank.bytes.length)]);
}
export function bankEdition(bank: DailyBank, day: PressDay): TodayEdition {
  const e = bank.dated.find((d) => d.on === day.slice(5)) ?? bank.editions[wrap(dayNumber(day), bank.editions.length)];
  return { date: day, number: editionNumber(day), headline: e.headline, subhead: e.subhead, note: e.note, mood: e.mood, bytes: bankBytes(bank, day) };
}
/** One a day down the list, so none comes again before all the others have been */
export function bankConcept(bank: Pick<DailyBank, 'concepts'>, day: PressDay): TodayConcept {
  const c = bank.concepts[wrap(dayNumber(day), bank.concepts.length)];
  return { date: day, subject: c.subject, title: c.title, summary: c.summary, tip: c.tip, code: c.code ?? '' };
}
export const bankPack = (bank: DailyBank, day: PressDay): DailyPack => ({
  day,
  edition: bankEdition(bank, day),
  concept: bankConcept(bank, day),
  notices: [],
  from: { edition: 'bank', concept: 'bank' },
});

// ---------------------------------------------------------------- what comes from outside, checked

/** The longest each text may be; the rest is cut at a word, with an ellipsis */
export const DAILY_MAX = { headline: 90, subhead: 160, note: 260, mood: 24, byte: 120, source: 24, title: 60, summary: 240, tip: 160, code: 80, notice: 160 } as const;

/** One line of plain text: no control or invisible characters, no line breaks, not longer than `max` */
export function dailyText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim();
  const letters = Array.from(s);
  if (letters.length <= max) return s;
  const cut = letters.slice(0, max - 1).join('');
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.]+$/, '')}…`;
}
const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** An https address, or nothing: never `javascript:` or another scheme behind a headline */
export function safeUrl(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 500) return undefined;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
/** A line as `{text, source, url}` or, typed by hand on a phone, a plain string */
function readByte(v: unknown): TechByte | null {
  const r = record(v);
  const text = dailyText(r ? r.text : v, DAILY_MAX.byte);
  if (!text) return null;
  const url = r ? safeUrl(r.url) : undefined;
  return { text, source: dailyText(r?.source, DAILY_MAX.source) || 'Campus Desk', ...(url && { url }) };
}

/** An edition row for `day`, or null when it has no headline or is another day's. Lines it lacks come from the bank */
export function readEdition(raw: unknown, bank: DailyBank, day: PressDay): TodayEdition | null {
  const r = record(raw);
  const headline = dailyText(r?.headline, DAILY_MAX.headline);
  if (!r || !headline || r.edition_date !== day) return null;
  const bytes = (Array.isArray(r.tech_bytes) ? r.tech_bytes : []).map(readByte).filter((b): b is TechByte => b !== null).slice(0, BYTES_A_DAY);
  for (const b of bankBytes(bank, day)) if (bytes.length < BYTES_A_DAY) bytes.push(b);
  const no = Number(r.edition_no);
  return {
    date: day,
    number: Number.isInteger(no) && no > 0 ? no : editionNumber(day),
    headline,
    subhead: dailyText(r.subhead, DAILY_MAX.subhead),
    note: dailyText(r.campus_note, DAILY_MAX.note),
    mood: dailyText(r.mood_tag, DAILY_MAX.mood),
    bytes,
  };
}
/** A concept row for `day`, or null when it is not whole */
export function readConcept(raw: unknown, day: PressDay): TodayConcept | null {
  const r = record(raw);
  const title = dailyText(r?.title, DAILY_MAX.title);
  const summary = dailyText(r?.summary, DAILY_MAX.summary);
  if (!r || !title || !summary || r.concept_date !== day) return null;
  const subject = CONCEPT_SUBJECTS.find((s) => s === r.subject) ?? 'Placement';
  return { date: day, subject, title, summary, tip: dailyText(r.exam_tip, DAILY_MAX.tip), code: dailyText(r.code_or_formula, DAILY_MAX.code) };
}
export function readNotice(raw: unknown): LiveNotice | null {
  const r = record(raw);
  const text = dailyText(r?.message ?? r?.text, DAILY_MAX.notice);
  const id = typeof r?.id === 'number' || typeof r?.id === 'string' ? String(r.id).slice(0, 24) : '';
  return text && id ? { id, text } : null;
}
/** The database's answer (`daily_read`) for a day, whole: each part from the row if it is good, else from the bank */
export function packOf(raw: unknown, bank: DailyBank, day: PressDay): DailyPack {
  const r = record(raw) ?? {};
  const edition = readEdition(r.edition, bank, day);
  const concept = readConcept(r.concept, day);
  const notices = (Array.isArray(r.notices) ? r.notices : [])
    .filter((n) => record(n)?.place !== 'top')
    .map(readNotice)
    .filter((n): n is LiveNotice => n !== null)
    .slice(0, 5);
  return {
    day,
    edition: edition ?? bankEdition(bank, day),
    concept: concept ?? bankConcept(bank, day),
    notices,
    from: { edition: edition ? 'live' : 'bank', concept: concept ? 'live' : 'bank' },
  };
}

/** `/api/daily`'s answer as the app takes it: checked again, so a proxy's or an old build's reply can never blank a board */
export function readPack(raw: unknown): DailyPack | null {
  const r = record(raw);
  const e = record(r?.edition);
  const c = record(r?.concept);
  if (!r || !e || !c || typeof r.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return null;
  const headline = dailyText(e.headline, DAILY_MAX.headline);
  const title = dailyText(c.title, DAILY_MAX.title);
  const summary = dailyText(c.summary, DAILY_MAX.summary);
  const bytes = (Array.isArray(e.bytes) ? e.bytes : []).map(readByte).filter((b): b is TechByte => b !== null).slice(0, BYTES_A_DAY);
  if (!headline || !title || !summary || !bytes.length) return null;
  const from = record(r.from);
  return {
    day: r.day,
    edition: {
      date: r.day,
      number: Number.isInteger(e.number) && (e.number as number) > 0 ? (e.number as number) : editionNumber(r.day),
      headline,
      subhead: dailyText(e.subhead, DAILY_MAX.subhead),
      note: dailyText(e.note, DAILY_MAX.note),
      mood: dailyText(e.mood, DAILY_MAX.mood),
      bytes,
    },
    concept: { date: r.day, subject: CONCEPT_SUBJECTS.find((s) => s === c.subject) ?? 'Placement', title, summary, tip: dailyText(c.tip, DAILY_MAX.tip), code: dailyText(c.code, DAILY_MAX.code) },
    notices: (Array.isArray(r.notices) ? r.notices : []).map(readNotice).filter((n): n is LiveNotice => n !== null).slice(0, 5),
    from: { edition: from?.edition === 'live' ? 'live' : 'bank', concept: from?.concept === 'live' ? 'live' : 'bank' },
  };
}

// ---------------------------------------------------------------- the NEW dots

/** What a board shows, as one short string: the dot is up while this is not the one last read on this device */
export const editionStamp = (e: TodayEdition): string => `${e.date}|${e.headline}`;
export const conceptStamp = (c: TodayConcept): string => `${c.date}|${c.title}`;
