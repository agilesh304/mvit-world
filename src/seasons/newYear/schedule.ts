/**
 * New Year on campus (docs/NEW_YEAR_PLAN.md): when everything happens, in IST, from one clock every screen shares. Pure: no React,
 * no three.js, no network, so verify plays every moment of it.
 *
 * - off until Dec 30 00:00: Christmas has the campus to itself (seasons/calendar.ts)
 * - `eve` Dec 30 00:00 on: the 2027 bulbs, lanterns, crackers, cheers; mini-shows at night only (18:00 to 05:59); the countdown chip from
 *   23:00 on Dec 31
 * - `countdown` the last 60 s of the year: the Red Tower's halo ring counts down, the 10-to-1 overlay from 23:59:50
 * - `midnight` Jan 1 00:00:00 to 00:03:00: HAPPY NEW YEAR and the grand show
 * - `day1` to Jan 2 23:59:59: everything but the countdown, mini-shows at night
 * - off from Jan 3 00:00
 *
 * The year shown is computed (the Jan 1 that follows), so this reads 2027 now and works next year too.
 *
 * Over it runs the World Countdown (world.ts): a show at every half hour from Dec 31 15:30 to Jan 1 17:30, by day too, with its own ten.
 */
import { WORLD, WORLD_PLACES, nextWorldMark, worldMark, worldMarkAt, type WorldMark, type WorldPlaceId } from './world';

export const NEW_YEAR_ON = true;

export type NyPhase = 'off' | 'eve' | 'countdown' | 'midnight' | 'day1';

const IST = 5.5 * 3600e3;
const MIN = 60e3;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const NY = {
  /** on this many days before Jan 1 00:00 (from Dec 30 00:00), and this many after it (to the end of Jan 2) */
  before: 2,
  after: 2,
  /** the countdown chip shows from 23:00 */
  chipFrom: HOUR,
  /** the halo ring counts the last minute, the overlay the last ten seconds */
  ring: 60,
  ten: 10,
  /** the grand show and the HAPPY NEW YEAR card */
  grand: 180,
  card: 8,
  /** mini-shows: every 15 minutes, 40 seconds long */
  every: 15,
  show: 40,
  /** the "I was here at midnight" postcard stamp is given from midnight for this long, seconds */
  stamp: 600,
  /** at this many seconds to midnight (23:55) whoever is in the main block's lobby is asked to step outside */
  lobby: 300,
} as const;

/** Jan 1 00:00:00 IST of the New Year this moment belongs to: December's points at the coming one, January's at the one just begun */
export function nyTarget(ms: number): number {
  const ist = new Date(ms + IST);
  const y = ist.getUTCFullYear() + (ist.getUTCMonth() === 0 ? 0 : 1);
  return Date.UTC(y, 0, 1) - IST;
}
/** The year that midnight begins */
export const nyYear = (ms: number): number => new Date(nyTarget(ms) + IST).getUTCFullYear();

/** The phase by the calendar alone */
export function nyPhaseAt(ms: number): NyPhase {
  if (!NEW_YEAR_ON) return 'off';
  const t = nyTarget(ms);
  const d = ms - t;
  if (d >= NY.after * DAY || d < -NY.before * DAY) return 'off';
  if (d >= NY.grand * 1000) return 'day1';
  if (d >= 0) return 'midnight';
  if (d >= -NY.ring * 1000) return 'countdown';
  return 'eve';
}
/** The phases when the party is on (lanterns, crackers, cheers, the 2027 bulbs) */
export const nyLive = (p: NyPhase): boolean => p === 'eve' || p === 'countdown' || p === 'midnight' || p === 'day1';

/** Seconds to midnight (0 after it) */
export const nySecondsLeft = (ms: number): number => Math.max(0, (nyTarget(ms) - ms) / 1000);

export interface ShowSlot {
  /** epoch ms the show began */
  start: number;
  seconds: number;
  grand: boolean;
}

/** The World Countdown's mark at this moment, if one begins now (never India's own midnight) */
const worldBeginsAt = (start: number): WorldMark | null => worldMark((start - nyTarget(start)) / (30 * MIN), nyTarget(start));

/** IST hour of a moment */
const istHour = (ms: number): number => new Date(ms + IST).getUTCHours();

/**
 * Whether a mini-show begins at this quarter hour (a whole multiple of 15 minutes): at night only (18:00 to 05:45), on every night New Year is
 * on, as fireworks look weak on a bright sky. The one at 23:45 on Dec 31 is skipped so midnight stays special. A World Countdown mark has
 * its show at any hour: by day the sky dims for it (core/scene/proxySky.ts).
 * `preview`: any quarter hour of any day (`?newyear=1` outside the dates)
 */
export function showBeginsAt(start: number, preview = false): boolean {
  if (start % (NY.every * MIN) !== 0) return false;
  if (preview) return true;
  const t = nyTarget(start);
  const d = start - t;
  if (d < -NY.before * DAY || d >= NY.after * DAY || d === 0 || d === -NY.every * MIN) return false;
  if (worldBeginsAt(start)) return true;
  const h = istHour(start);
  return h >= 18 || h < 6;
}

/** The show playing at this moment, if any: the grand one at midnight, else the quarter hour's mini-show */
export function showAt(ms: number, preview = false): ShowSlot | null {
  const t = nyTarget(ms);
  if (ms >= t && ms < t + NY.grand * 1000 && (preview || nyPhaseAt(ms) === 'midnight')) return { start: t, seconds: NY.grand, grand: true };
  const start = Math.floor(ms / (NY.every * MIN)) * NY.every * MIN;
  if (ms - start < NY.show * 1000 && showBeginsAt(start, preview)) return { start, seconds: NY.show, grand: false };
  return null;
}
/** When the next show begins, within the next day (for the chip), or null */
export function nextShow(ms: number, preview = false): number | null {
  const t = nyTarget(ms);
  if (ms < t && t - ms < NY.every * MIN && (preview || nyPhaseAt(ms) === 'eve' || nyPhaseAt(ms) === 'countdown')) return t;
  let start = Math.ceil(ms / (NY.every * MIN)) * NY.every * MIN;
  for (let i = 0; i < 4 * 24; i++, start += NY.every * MIN) if (showBeginsAt(start, preview)) return start;
  return null;
}

/** The next clock on Earth to turn, for the chip: only by the calendar (a preview day has none) */
export const nextWorld = (m: NyMoment): WorldMark | null => (m.live && !m.preview ? nextWorldMark(m.now, nyTarget(m.now)) : null);

// ---------------------------------------------------------------- the shells of a show, the same on every screen

/** mulberry32: a small seeded PRNG */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 peony (a ball), 1 ring (a flat halo), 2 willow (gold that falls long), 3 palm (a few heavy arms) */
export type ShellPattern = 0 | 1 | 2 | 3;
export interface Shell {
  /** seconds after the show's start the shell leaves the ground */
  launch: number;
  /** seconds it climbs before it bursts (always `SHELL_RISE`) */
  rise: number;
  /** where it bursts */
  x: number;
  y: number;
  z: number;
  /** burst colour, 0..1 */
  rgb: [number, number, number];
  pattern: ShellPattern;
  /** how wide it opens, world units */
  size: number;
}

/**
 * Where a show bursts: over the campus core, so somebody at any celebration spot has some of it in the sky whichever way they face (the
 * sky look tilts the follow camera up while a show plays: core/controller/skyLook.ts). The Red Tower gets the most
 */
export const SHOW_SKY = {
  sites: [
    { x: 0, z: -24, w: 4 }, // over and behind the Red Tower
    { x: 30, z: -14, w: 2 }, // over APJ Space and the Main Block's east wing
    { x: -22, z: -10, w: 2 }, // over the west wing
    { x: 8, z: 22, w: 1.5 }, // over the gate road, for the courtyard and the park
    { x: 16, z: 44, w: 1 }, // over Central Park
  ],
  spread: 9,
  y: [26, 44] as const,
  /** never lower than this: the Red Tower's top is at 19.45 */
  floor: 22,
  /** at most this many bursts begin in any one second (photosensitivity) */
  perSecond: 3,
} as const;

const PALETTE: Array<[number, number, number]> = [
  [1, 0.32, 0.36], // crimson
  [1, 0.78, 0.3], // marigold
  [0.36, 0.62, 1], // blue
  [0.42, 1, 0.55], // green
  [1, 0.95, 0.85], // white gold
  [0.86, 0.45, 1], // violet
  [1, 0.55, 0.2], // saffron
];

/** Every shell of the show that began at `start` (epoch ms): seeded by its start minute, so two screens get the same show */
export function showShells(start: number, grand: boolean): Shell[] {
  const rnd = mulberry32(Math.floor(start / MIN) * 2654435761);
  const seconds = grand ? NY.grand : NY.show;
  const out: Shell[] = [];
  const total = SHOW_SKY.sites.reduce((n, s) => n + s.w, 0);
  const site = () => {
    let r = rnd() * total;
    for (const s of SHOW_SKY.sites) if ((r -= s.w) <= 0) return s;
    return SHOW_SKY.sites[0];
  };
  // a calm opening, a build, and for the grand show a finale in its last 25 seconds; never more than `perSecond` in a second
  let t = 0.6;
  while (t < seconds - 3) {
    const finale = grand && t > seconds - 25;
    const rate = finale ? 2.8 : grand ? 1.5 + Math.min(0.9, t / 90) : 1.1 + 0.5 * Math.sin((t / seconds) * Math.PI);
    const s = site();
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * SHOW_SKY.spread;
    const pattern = (rnd() < 0.15 ? 2 : rnd() < 0.3 ? 1 : rnd() < 0.15 ? 3 : 0) as ShellPattern;
    out.push({
      launch: t,
      // the fairy-lights shader flies every trail for the same 1.5 s
      rise: 1.5,
      x: s.x + Math.cos(a) * r,
      y: Math.max(SHOW_SKY.floor, SHOW_SKY.y[0] + rnd() * (SHOW_SKY.y[1] - SHOW_SKY.y[0])),
      z: s.z + Math.sin(a) * r,
      rgb: pattern === 2 ? [1, 0.8, 0.42] : PALETTE[Math.floor(rnd() * PALETTE.length)],
      pattern,
      size: pattern === 2 ? 9 : pattern === 1 ? 7 : 6 + rnd() * 3,
    });
    t += Math.max(1 / SHOW_SKY.perSecond + 0.01, (0.55 + rnd() * 0.9) / rate);
  }
  return out;
}
export const SHELL_RISE = 1.5;
/** How long a burst stays in the sky after it opens, seconds */
export const burstLife = (p: ShellPattern): number => (p === 2 ? 3.6 : 2.4);

// ---------------------------------------------------------------- the clock and the preview flags

/**
 * `?newyear=1` live whatever the date (the New Year season, or inside Christmas with `&season=christmas`), `0` off. `&nycountdown=1`: the
 * clock starts at Dec 31 23:59:30 on load, so the halo ring, the 10-to-1, HAPPY NEW YEAR and the grand show play within half a minute (pair
 * with `?time=23:59` for a night sky); `&nycountdown=300` starts it that many seconds before midnight instead. `&world=tokyo` (a place of
 * world.ts, `echo` or `rehearsal`): that countdown is on 30 s after arrival and every 90 s; `&worldat=S` holds it S seconds from its
 * midnight (shots). `&midnight=1`: the midnight postcard stamp at any hour. `&nyshow=N`: a mini-show plays from its second N on arrival and again every minute, to watch it;
 * `&nyfreeze=1` also holds it at that second (shots). Never kept on the device, and only on Preview and local hosts (`preview`): the live site
 * goes by the date and by Supabase's switch
 */
export interface NyFlags {
  force: 'on' | 'off' | null;
  /** seconds before midnight the clock starts at, 0 for the real clock */
  countdown: number;
  show: number | null;
  freeze: boolean;
  world: WorldPlaceId | 'echo' | 'rehearsal' | null;
  worldAt: number | null;
  midnight: boolean;
}
export function readNyFlags(search: string, preview = true): NyFlags {
  const q = new URLSearchParams(preview ? search : '');
  const raw = q.get('newyear');
  const force = raw === '0' ? 'off' : raw === '1' || q.get('season')?.toLowerCase() === 'newyear' ? 'on' : null;
  const n = Number(q.get('nyshow'));
  const show = q.has('nyshow') && Number.isFinite(n) ? Math.min(NY.show - 1, Math.max(0, n)) : null;
  const left = Number(q.get('nycountdown'));
  const countdown = !Number.isFinite(left) || left <= 0 ? 0 : left === 1 ? 30 : Math.min(3600, left);
  const w = q.get('world')?.toLowerCase();
  const world = w === 'echo' || w === 'rehearsal' ? w : (WORLD_PLACES.find((p) => p.id === w)?.id ?? null);
  const hold = Number(q.get('worldat') || NaN);
  const midnight = q.get('midnight') === '1';
  const on = force === 'on' || (force === null && (countdown > 0 || show !== null || world !== null || midnight));
  return {
    force: on ? 'on' : force,
    countdown: on ? countdown : 0,
    show: on ? show : null,
    freeze: on && show !== null && q.get('nyfreeze') === '1',
    world: on ? world : null,
    worldAt: on && world && Number.isFinite(hold) ? Math.max(-WORLD.dim, Math.min(WORLD.show + WORLD.back, hold)) : null,
    midnight: on && midnight,
  };
}
/** Whether the flags ask for the New Year season */
export const nyPreview = (f: NyFlags): boolean => f.force === 'on';

/** A World Countdown under way: `t` seconds from its midnight (negative before it). A `rehearsal` is this screen's own, asked of PT Sir */
export interface WorldNow {
  kind: WorldMark['kind'] | 'rehearsal';
  /** null for a rehearsal */
  place: WorldPlaceId | null;
  zero: number;
  t: number;
}
/** How far off a real show or countdown must be for PT Sir to have time for a rehearsal, seconds */
export const REHEARSAL = { clear: 80, lead: 20 } as const;

/** What a screen shows at a moment: the phase, the show, the seconds to midnight, the year */
export interface NyMoment {
  phase: NyPhase;
  live: boolean;
  /** the New Year's own clock, epoch ms (shifted by `&nycountdown`) */
  now: number;
  show: ShowSlot | null;
  /** seconds into the show */
  showT: number;
  secondsLeft: number;
  year: number;
  preview: boolean;
  /** the World Countdown under way, if any */
  world: WorldNow | null;
  /** seconds the midnight stamp is still given for, 0 outside 00:00 to 00:10 on Jan 1 */
  stamp: number;
}

/**
 * One screen's New Year clock: the real time (plus the server's offset, core/net/serverClock.ts), moved by the flags. `loadMs`: the real time
 * the page opened, so `&nycountdown=1` and `&nyshow=N` count from arrival
 */
export class NyClock {
  /** a rehearsal's midnight on this clock (`NyMoment.now`), asked for on this screen; null for none */
  rehearsal: number | null = null;

  constructor(
    readonly flags: NyFlags,
    readonly loadMs: number
  ) {}

  private worldNow(now: number, since: number, preview: boolean): WorldNow | null {
    const f = this.flags;
    const until = (WORLD.show + WORLD.back) * 1000;
    if (this.rehearsal !== null && now < this.rehearsal + until) return now >= this.rehearsal - REHEARSAL.lead * 1000 ? { kind: 'rehearsal', place: null, zero: this.rehearsal, t: (now - this.rehearsal) / 1000 } : null;
    if (f.world) {
      const t = f.worldAt ?? (((since / 1000) % 90) - 30);
      const kind = f.world === 'echo' || f.world === 'rehearsal' ? f.world : 'turn';
      const zero = f.worldAt === null ? this.loadMs + 30e3 + Math.floor(since / 90e3) * 90e3 : this.loadMs;
      return t < -WORLD.dim || t >= WORLD.show + WORLD.back ? null : { kind, place: kind === 'rehearsal' ? null : kind === 'echo' ? 'newyork' : (f.world as WorldPlaceId), zero, t };
    }
    const mark = preview ? null : worldMarkAt(now, nyTarget(now + WORLD.dim * 1000));
    return mark && { ...mark, t: (now - mark.zero) / 1000 };
  }

  /** Whether a rehearsal fits before anything real: no show or countdown on, none within `REHEARSAL.clear` seconds */
  canRehearse(m: NyMoment): boolean {
    if (!m.live || m.show || m.world || m.phase === 'countdown' || m.phase === 'midnight') return false;
    const next = Math.min(nextShow(m.now, m.preview) ?? Infinity, m.phase === 'eve' && !m.preview ? nyTarget(m.now) : Infinity);
    return next - m.now > REHEARSAL.clear * 1000;
  }

  /** `mode`: Supabase's switch (seasons/calendar.ts), `on` or `off` whatever the date; this page's own flags go first */
  at(realMs: number, mode: 'auto' | 'on' | 'off' = 'auto'): NyMoment {
    const f = this.flags;
    const force = f.force ?? (mode === 'auto' ? null : mode);
    const since = realMs - this.loadMs;
    const now = f.countdown ? nyTarget(Date.UTC(new Date(this.loadMs + IST).getUTCFullYear(), 11, 15)) - f.countdown * 1000 + since : realMs;
    let phase = force === 'off' ? 'off' : nyPhaseAt(now);
    const preview = force === 'on' && !nyLive(phase);
    if (preview) phase = 'eve';
    const live = nyLive(phase);
    let show = live ? showAt(now, preview) : null;
    let showT = show ? (now - show.start) / 1000 : 0;
    if (live && f.show !== null) {
      // `&nyshow=N`: a mini-show from its second N, again every minute (held at N with `&nyfreeze=1`)
      const into = f.freeze ? f.show : f.show + ((since / 1000) % 60);
      if (into < NY.show) {
        const start = Math.floor(this.loadMs / MIN) * MIN;
        show = { start, seconds: NY.show, grand: false };
        showT = into;
      } else if (!show?.grand) show = null;
    }
    const world = live && phase !== 'countdown' && phase !== 'midnight' ? this.worldNow(now, since, preview) : null;
    if (world && world.t >= 0 && world.t < NY.show) {
      show = { start: world.zero, seconds: NY.show, grand: false };
      showT = world.t;
    }
    const after = (now - nyTarget(now)) / 1000;
    const stamp = !live ? 0 : f.midnight ? NY.stamp : !preview && after >= 0 && after < NY.stamp ? NY.stamp - after : 0;
    return { phase, live, now, show, showT, secondsLeft: nySecondsLeft(now), year: nyYear(now), preview, world, stamp };
  }
}
