/**
 * What one visit tells us, and nothing else (functions/api/telemetry.ts, supabase/004_ops_analytics.sql, the owner's page at /ops). Pure, so
 * the browser, the Pages Function and verify read the same rules: ids from fixed lists, numbers in range, no free text anywhere. There is
 * no name, message, address or place on Earth in it: `vid` is a random id this browser made up for itself, `sid` one for the visit.
 */
export const ZONES = [
  'entrance', 'courtyard', 'lobby', 'main_block', 'gazebo', 'central_park', 'canteen', 'auditorium', 'pond', 'parking', 'bus_yard', 'open_ground', 'classroom', 'league', 'hall',
] as const;
export type ZoneId = (typeof ZONES)[number];

export const ACTIONS = [
  'santas', 'parcel', 'carol', 'sleigh', 'world', 'daily', 'arrears', 'cheers', 'lantern', 'dodge', 'postcard', 'vote', 'league', 'pens', 'stone', 'lap', 'elephant',
] as const;
export type ActionId = (typeof ACTIONS)[number];

/** Where the visit came from: a friend's link of ours, an app that says so, another site, or none of them */
export const ENTRIES = ['parcel', 'wish', 'invite', 'bus', 'whatsapp', 'instagram', 'facebook', 'search', 'other', 'direct'] as const;
export type EntryId = (typeof ENTRIES)[number];

export const DEVICES = ['mobile', 'desktop'] as const;
export const QUALITIES = ['fast', 'full'] as const;
export const VOICES = ['local', 'general'] as const;

export const BEAT = {
  /** the most seconds one visit can count: six hours */
  maxSeconds: 6 * 3600,
  /** the request's body, bytes */
  maxBytes: 1024,
} as const;

export interface Beat {
  sid: string;
  vid: string;
  /** seconds somebody was really there: the tab in front, and a touch, key or mouse within the last minute */
  secs: number;
  zones: ZoneId[];
  actions: ActionId[];
  device: (typeof DEVICES)[number];
  quality: (typeof QUALITIES)[number];
  voice: (typeof VOICES)[number];
  entry: EntryId;
  is_preview: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** The ids of `v` that are on the list, each once */
const known = <T extends string>(v: unknown, list: readonly T[]): T[] => (Array.isArray(v) ? list.filter((id) => v.slice(0, 64).includes(id)) : []);
const oneOf = <T extends string>(v: unknown, list: readonly T[], or: T): T => list.find((id) => id === v) ?? or;

/** A visit's report as it may be stored, or null when it is not one: whatever else was sent is dropped here */
export function readBeat(raw: unknown): Beat | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isUuid(r.sid) || !isUuid(r.vid)) return null;
  const secs = typeof r.secs === 'number' && Number.isFinite(r.secs) ? Math.min(BEAT.maxSeconds, Math.max(0, Math.round(r.secs))) : 0;
  return {
    sid: r.sid, vid: r.vid, secs,
    zones: known(r.zones, ZONES), actions: known(r.actions, ACTIONS),
    device: oneOf(r.device, DEVICES, 'desktop'), quality: oneOf(r.quality, QUALITIES, 'full'), voice: oneOf(r.voice, VOICES, 'general'),
    entry: oneOf(r.entry, ENTRIES, 'other'), is_preview: r.is_preview === true,
  };
}

/** The visit's door: our own links first, then what the browser or its referrer gives away */
export function entryOf(search: string, referrer: string, ua: string, host: string): EntryId {
  const q = new URLSearchParams(search);
  if (q.has('parcel')) return 'parcel';
  if (q.has('from')) return 'wish';
  if (q.has('room') || q.has('duel')) return 'invite';
  if (q.has('bus')) return 'bus';
  const tag = (q.get('utm_source') ?? '').toLowerCase();
  let from = '';
  try {
    from = referrer ? new URL(referrer).hostname.toLowerCase() : '';
  } catch {
    from = '';
  }
  // an Android app that opens a link says `android-app://com.whatsapp/`, whose host is the app's name
  const is = (re: RegExp) => re.test(from) || re.test(tag);
  if (is(/whatsapp|(^|\.)wa\.me$/)) return 'whatsapp';
  if (/\bInstagram \d/.test(ua) || is(/instagram|^ig$/)) return 'instagram';
  if (/\bFBAN\/|\bFBAV\/|\bFB_IAB\//.test(ua) || is(/facebook|(^|\.)fb\.(com|me)$/)) return 'facebook';
  if (is(/(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\./)) return 'search';
  return from && from !== host.toLowerCase() ? 'other' : 'direct';
}
