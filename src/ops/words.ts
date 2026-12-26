import type { ActionId, EntryId, ZoneId } from '../core/telemetry/shape';
import type { OpsSummary } from '../core/telemetry/summary';

/** The words and sums of /ops (main.ts draws it). Pure */
export const ZONE_NAMES: Readonly<Record<ZoneId, string>> = {
  entrance: 'Main Gate', courtyard: 'Buddha courtyard', lobby: 'Main Block lobby', main_block: 'Main Block front', gazebo: 'Gazebo', central_park: 'Central Park', canteen: 'Small Canteen',
  auditorium: 'Auditorium', pond: 'Pond', parking: 'Parking', bus_yard: 'Bus yard', open_ground: 'Open Ground', classroom: 'Classroom', league: 'Ground League', hall: 'Auditorium stage',
};
export const ACTION_NAMES: Readonly<Record<ActionId, string>> = {
  santas: 'Three Santas', parcel: 'Secret Santa', carol: 'Lift Carol', sleigh: 'Sleigh ride', world: 'World Countdown', daily: 'Tomorrow\u2019s Daily', arrears: 'Arrear Clearance', cheers: 'Chai Cheers',
  lantern: 'Lantern', dodge: 'Bench Dodge', postcard: 'Postcard', vote: 'Hype vote', league: 'Ground League', pens: 'Pen fight', stone: 'Oru Kal', lap: 'PT lap', elephant: 'Lost elephant',
};
export const ENTRY_NAMES: Readonly<Record<EntryId, string>> = {
  parcel: 'Secret Santa link', wish: 'New Year wish link', invite: 'Room invite', bus: 'Bus card link', whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', search: 'Search', other: 'Another site', direct: 'Typed or saved',
};
export const TIMES_NAMES = ['1 visit', '2 visits', '3\u20134 visits', '5+ visits'] as const;

export const count = (n: number): string => n.toLocaleString('en-IN');
export const visits = (n: number): string => `${count(n)} ${n === 1 ? 'visit' : 'visits'}`;
/** 45 s, 3 m 34 s, 1 h 5 m */
export function spell(secs: number): string {
  const s = Math.max(0, Math.round(secs));
  if (s < 60) return `${s} s`;
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} m ${s % 60} s` : `${s / 60} m`;
  const m = Math.floor((s % 3600) / 60);
  return m ? `${Math.floor(s / 3600)} h ${m} m` : `${Math.floor(s / 3600)} h`;
}
export const share = (n: number, of: number): number => (of > 0 ? Math.round((n / of) * 100) : 0);
export const hourName = (h: number): string => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
/** 9 PM to 10 PM */
export const hourSpan = (h: number): string => `${hourName(h)} to ${hourName((h + 1) % 24)}`;
/** The busiest hour, the first of equals; null when nobody came */
export function peakOf(hours: readonly number[]): number | null {
  const most = Math.max(0, ...hours);
  return most > 0 ? hours.indexOf(most) : null;
}
/** A round number at or above `n` for the top of the axis, halved cleanly by the line under it */
export function roundUp(n: number): number {
  if (n <= 2) return 2;
  const ten = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 6, 8, 10].map((k) => k * ten).find((v) => v >= n) ?? 10 * ten;
}
/** When a visit began, on India's clock */
export const whenIst = (at: string): string =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(at));

export interface Kpi {
  label: string;
  value: string;
  note: string;
}
export function kpis(s: OpsSummary): Kpi[] {
  return [
    { label: 'Sessions', value: count(s.sessions), note: 'visits to campus' },
    { label: 'Unique viewers', value: count(s.visitors), note: 'different browsers' },
    { label: 'Repeat viewers', value: `${share(s.repeat, s.visitors)}%`, note: `${count(s.repeat)} came back` },
    { label: 'Median time', value: spell(s.medianSecs), note: 'really playing' },
    { label: 'Deep visits', value: count(s.deep), note: `3 min or more, ${share(s.deep, s.sessions)}%` },
  ];
}
