/**
 * The World Countdown (docs/NEW_YEAR_PLAN.md): every half hour from Dec 31 15:30 to Jan 1 17:30 IST another clock on Earth turns to the new
 * year, and the campus counts it down. Pure: the marks, who turns at each, and how far the daytime sky dims for the show ("sun gives proxy").
 *
 * A mark is a whole half hour `k` from India's own midnight (0), so its clock is 5.5 - k / 2 hours ahead of UTC. 35 of the 53 marks have
 * somewhere real; at the others no clock on Earth turns, so the last place gets an encore for its latecomers (kind `echo`). India's midnight
 * is not a mark: that is the real countdown (schedule.ts)
 */
export const WORLD = {
  first: -17,
  last: 35,
  /** seconds: the sky starts to dim, is dark as the ten begins, comes back after the fireworks */
  dim: 17,
  ten: 10,
  show: 40,
  back: 8,
  /** the city card stays this long after its midnight */
  card: 7,
} as const;

/** `offset`: hours ahead of UTC on that night (verify asks the browser's own time zone data for each) */
export const WORLD_PLACES = [
  { id: 'kiritimati', offset: 14, tz: 'Pacific/Kiritimati' },
  { id: 'auckland', offset: 13, tz: 'Pacific/Auckland' },
  { id: 'suva', offset: 12, tz: 'Pacific/Fiji' },
  { id: 'sydney', offset: 11, tz: 'Australia/Sydney' },
  { id: 'adelaide', offset: 10.5, tz: 'Australia/Adelaide' },
  { id: 'brisbane', offset: 10, tz: 'Australia/Brisbane' },
  { id: 'darwin', offset: 9.5, tz: 'Australia/Darwin' },
  { id: 'tokyo', offset: 9, tz: 'Asia/Tokyo' },
  { id: 'singapore', offset: 8, tz: 'Asia/Singapore' },
  { id: 'bangkok', offset: 7, tz: 'Asia/Bangkok' },
  { id: 'yangon', offset: 6.5, tz: 'Asia/Yangon' },
  { id: 'dhaka', offset: 6, tz: 'Asia/Dhaka' },
  { id: 'male', offset: 5, tz: 'Indian/Maldives' },
  { id: 'kabul', offset: 4.5, tz: 'Asia/Kabul' },
  { id: 'dubai', offset: 4, tz: 'Asia/Dubai' },
  { id: 'tehran', offset: 3.5, tz: 'Asia/Tehran' },
  { id: 'doha', offset: 3, tz: 'Asia/Qatar' },
  { id: 'cairo', offset: 2, tz: 'Africa/Cairo' },
  { id: 'paris', offset: 1, tz: 'Europe/Paris' },
  { id: 'london', offset: 0, tz: 'Europe/London' },
  { id: 'praia', offset: -1, tz: 'Atlantic/Cape_Verde' },
  { id: 'nuuk', offset: -2, tz: 'America/Nuuk' },
  { id: 'rio', offset: -3, tz: 'America/Sao_Paulo' },
  { id: 'stjohns', offset: -3.5, tz: 'America/St_Johns' },
  { id: 'halifax', offset: -4, tz: 'America/Halifax' },
  { id: 'newyork', offset: -5, tz: 'America/New_York' },
  { id: 'chicago', offset: -6, tz: 'America/Chicago' },
  { id: 'denver', offset: -7, tz: 'America/Denver' },
  { id: 'losangeles', offset: -8, tz: 'America/Los_Angeles' },
  { id: 'anchorage', offset: -9, tz: 'America/Anchorage' },
  { id: 'marquesas', offset: -9.5, tz: 'Pacific/Marquesas' },
  { id: 'honolulu', offset: -10, tz: 'Pacific/Honolulu' },
  { id: 'pagopago', offset: -11, tz: 'Pacific/Pago_Pago' },
  { id: 'baker', offset: -12, tz: 'Etc/GMT+12' },
] as const satisfies ReadonlyArray<{ id: string; offset: number; tz: string }>;
export type WorldPlaceId = (typeof WORLD_PLACES)[number]['id'];

const HALF = 30 * 60e3;
/** Hours India's clock is ahead of UTC */
const HOME = 5.5;

export interface WorldMark {
  /** epoch ms that place's clock turns */
  zero: number;
  place: WorldPlaceId;
  /** `echo`: nobody's clock turns now, the last place is cheered again for its latecomers */
  kind: 'turn' | 'echo';
}

/** The mark `k` half hours from India's midnight at `target`, or null (outside the window, and at India's own midnight) */
export function worldMark(k: number, target: number): WorldMark | null {
  if (!Number.isInteger(k) || k < WORLD.first || k > WORLD.last || k === 0) return null;
  const offset = HOME - k / 2;
  const real = WORLD_PLACES.find((p) => p.offset === offset);
  // the list goes east to west, so the last place whose midnight has passed is the last one still ahead of this clock
  const place = real ?? [...WORLD_PLACES].reverse().find((p) => p.offset > offset);
  return place ? { zero: target + k * HALF, place: place.id, kind: real ? 'turn' : 'echo' } : null;
}
/** Every mark round the midnight at `target`, in order */
export const worldMarks = (target: number): WorldMark[] =>
  Array.from({ length: WORLD.last - WORLD.first + 1 }, (_, i) => worldMark(WORLD.first + i, target)).filter((m): m is WorldMark => m !== null);

/** The mark whose dimming, ten, show or dawn this moment is in */
export function worldMarkAt(ms: number, target: number): WorldMark | null {
  const m = worldMark(Math.floor((ms + WORLD.dim * 1000 - target) / HALF), target);
  return m && ms < m.zero + (WORLD.show + WORLD.back) * 1000 ? m : null;
}
/** The next mark still to come */
export function nextWorldMark(ms: number, target: number): WorldMark | null {
  for (let k = Math.max(WORLD.first, Math.floor((ms - target) / HALF) + 1); k <= WORLD.last; k++) {
    const m = worldMark(k, target);
    if (m) return m;
  }
  return null;
}

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
/** How far the sky has dimmed (0 the day as it is, 1 the show's night) `t` seconds from the mark: down before the ten, back after the show */
export function proxyDim(t: number): number {
  if (t <= -WORLD.dim || t >= WORLD.show + WORLD.back) return 0;
  if (t < -WORLD.ten) return ease((t + WORLD.dim) / (WORLD.dim - WORLD.ten));
  return t <= WORLD.show ? 1 : 1 - ease((t - WORLD.show) / WORLD.back);
}
