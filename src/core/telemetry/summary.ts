import { ACTIONS, DEVICES, ENTRIES, QUALITIES, VOICES, ZONES, type ActionId, type EntryId, type ZoneId } from './shape';

/** What /ops shows (supabase/004_ops_analytics.sql `get_ops_summary` counts it, functions/api/ops-stats.ts hands it on). Pure */
export interface OpsVisit {
  /** six letters made from the visitor's random id: the same student twice reads the same, and says nothing more */
  who: string;
  at: string;
  secs: number;
  zones: ZoneId[];
  actions: ActionId[];
  device: (typeof DEVICES)[number];
  quality: (typeof QUALITIES)[number];
  voice: (typeof VOICES)[number];
  entry: EntryId;
}
export type Count<T extends string = string> = { id: T; n: number };
export interface OpsSummary {
  sessions: number;
  visitors: number;
  /** visitors who came at least twice in this stretch of days */
  repeat: number;
  medianSecs: number;
  /** visits of three minutes and more */
  deep: number;
  /** visits begun in each hour of the day in India, 0 to 23 */
  hours: number[];
  /** visitors who came once, twice, 3 or 4 times, 5 times or more */
  times: [number, number, number, number];
  zones: Count<ZoneId>[];
  actions: Count<ActionId>[];
  entries: Count<EntryId>[];
  devices: Count[];
  qualities: Count[];
  voices: Count[];
  recent: OpsVisit[];
}
export type OpsScope = 'live' | 'preview';
/** `why`: the figures are real, or there are none yet because the database is not set up here (`setup`) or did not answer (`down`) */
export interface OpsReply {
  why: 'ok' | 'setup' | 'down';
  summary: OpsSummary | null;
}
export const OPS_DAYS = [1, 7, 30, 90] as const;
export const DEEP_SECS = 180;

const whole = (v: unknown, most = 1e9): number => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(most, Math.max(0, Math.round(n))) : 0;
};
/** `{ lobby: 12 }` as a list, the most first, ids off the list dropped */
const counts = <T extends string>(raw: unknown, list: readonly T[]): Count<T>[] => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return list.map((id) => ({ id, n: whole(r[id]) })).filter((c) => c.n > 0).sort((a, b) => b.n - a.n);
};
const has = <T extends string>(v: unknown, list: readonly T[]): T[] => (Array.isArray(v) ? list.filter((id) => v.includes(id)) : []);

/** The database's answer as the page may use it, or null if it is not one */
export function readSummary(raw: unknown): OpsSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !('sessions' in raw)) return null;
  const r = raw as Record<string, unknown>;
  const hours = Array.isArray(r.hours) ? r.hours : [];
  const times = Array.isArray(r.times) ? r.times : [];
  return {
    sessions: whole(r.sessions), visitors: whole(r.visitors), repeat: whole(r.repeat), medianSecs: whole(r.median_secs), deep: whole(r.deep),
    hours: Array.from({ length: 24 }, (_, h) => whole(hours[h])),
    times: [whole(times[0]), whole(times[1]), whole(times[2]), whole(times[3])],
    zones: counts(r.zones, ZONES), actions: counts(r.actions, ACTIONS), entries: counts(r.entries, ENTRIES),
    devices: counts(r.devices, DEVICES), qualities: counts(r.qualities, QUALITIES), voices: counts(r.voices, VOICES),
    recent: (Array.isArray(r.recent) ? r.recent : []).slice(0, 20).flatMap((v): OpsVisit[] => {
      const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
      if (typeof o.who !== 'string' || !/^[0-9a-f]{6}$/.test(o.who) || typeof o.at !== 'string' || !Number.isFinite(Date.parse(o.at))) return [];
      return [{
        who: o.who, at: o.at, secs: whole(o.secs), zones: has(o.zones, ZONES), actions: has(o.actions, ACTIONS),
        device: DEVICES.find((d) => d === o.device) ?? 'desktop', quality: QUALITIES.find((d) => d === o.quality) ?? 'full', voice: VOICES.find((d) => d === o.voice) ?? 'general',
        entry: ENTRIES.find((d) => d === o.entry) ?? 'other',
      }];
    }),
  };
}

/** Made-up figures, the same ones every time, for looking at the page before the database exists. The page says so in large letters */
export function demoSummary(now: number): OpsSummary {
  let seed = 2027;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hours = [14, 6, 3, 1, 0, 2, 5, 12, 21, 17, 19, 24, 33, 38, 22, 18, 26, 41, 52, 67, 88, 96, 71, 34];
  const sessions = hours.reduce((a, b) => a + b, 0);
  const some = <T>(list: readonly T[], p: number) => list.filter(() => rand() < p);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const c = <T extends string>(o: Partial<Record<T, number>>, list: readonly T[]) => counts(o, list);
  return {
    sessions, visitors: 468, repeat: 131, medianSecs: 214, deep: 402, hours, times: [337, 74, 39, 18],
    zones: c({ entrance: 702, courtyard: 588, lobby: 391, main_block: 366, central_park: 241, gazebo: 228, canteen: 203, classroom: 144, league: 121, auditorium: 88, pond: 61, parking: 54, bus_yard: 47, open_ground: 32 }, ZONES),
    actions: c({ postcard: 214, parcel: 187, dodge: 139, league: 118, santas: 96, vote: 83, carol: 71, sleigh: 66, pens: 38, stone: 29, lap: 21, elephant: 12 }, ACTIONS),
    entries: c({ direct: 291, whatsapp: 176, instagram: 128, parcel: 61, wish: 24, invite: 17, search: 9, other: 4 }, ENTRIES),
    devices: c({ mobile: 561, desktop: 149 }, DEVICES), qualities: c({ fast: 533, full: 177 }, QUALITIES), voices: c({ local: 298, general: 412 }, VOICES),
    recent: Array.from({ length: 20 }, (_, i) => ({
      who: Math.floor(rand() * 0xffffff).toString(16).padStart(6, '0'), at: new Date(now - (i * 7 + 2 + rand() * 5) * 60e3).toISOString(), secs: Math.round(20 + rand() * rand() * 1500),
      zones: ['entrance' as ZoneId, ...some(ZONES.slice(1), 0.25)], actions: some(ACTIONS, 0.14), device: rand() < 0.8 ? 'mobile' as const : 'desktop' as const, quality: rand() < 0.75 ? 'fast' as const : 'full' as const,
      voice: rand() < 0.42 ? 'local' as const : 'general' as const, entry: pick<EntryId>(['direct', 'direct', 'whatsapp', 'instagram', 'parcel']),
    })),
  };
}
