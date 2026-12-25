import { isPreviewHost } from '../net/host';
import { BEAT, entryOf, isUuid, type ActionId, type Beat, type EntryId, type ZoneId } from './shape';

/**
 * What this visit tells `/api/telemetry` (shape.ts has every field; the owner reads it at /ops): once on arriving, then every minute while the
 * tab is in front and something is new, and once more by `sendBeacon` as it goes away. One small request to our own site, nothing awaited,
 * nothing drawn, and every failure swallowed: the game never knows whether anybody listened.
 *
 * No name, message or place: a random id kept in this browser (`mvit-visitor`) tells a second visit from a second student, that is all. A
 * refresh in the same tab goes on with the same visit (`mvit-visit`, sessionStorage), up to half an hour later.
 *
 * Off everywhere but our own Pages hosts, for automated browsers (`navigator.webdriver`: verify's and the shots' headless runs) and on staged
 * pages (`?autospawn`, `?cine`). `?telemetry=1` on a Preview turns it on for one of those, to test it.
 */
export const TRACK = {
  beatMs: 60_000,
  /** without a touch, a key or the mouse for this long, nobody is there: the seconds stop */
  idleMs: 60_000,
  /** a visit in the same tab goes on if the last word of it is no older than this */
  keepMs: 30 * 60_000,
} as const;

export function trackingHere(host: string, search: string, automated: boolean): boolean {
  if (host !== 'mvit-world.pages.dev' && !/^[a-z0-9-]+\.mvit-world\.pages\.dev$/.test(host)) return false;
  const q = new URLSearchParams(search);
  if (isPreviewHost(host) && q.get('telemetry') === '1') return true;
  return !automated && !(isPreviewHost(host) && q.has('autospawn')) && !q.has('cine') && !q.has('teaser');
}

/** Seconds somebody was there, from the moments told to it. Pure but for its own count */
export class ActiveClock {
  secs = 0;
  private last: number;
  private touched: number;
  constructor(now: number, secs = 0) {
    this.last = this.touched = now;
    this.secs = secs;
  }
  touch(now: number): void {
    // back after a pause: the pause itself is not counted
    if (now - this.touched > TRACK.idleMs) this.tick(now, true);
    this.touched = now;
  }
  /** Count up to now: only while the tab was in front, and no further than `idleMs` past the last touch */
  tick(now: number, visible: boolean): void {
    if (visible) this.secs += Math.max(0, Math.min(now, this.touched + TRACK.idleMs) - this.last) / 1000;
    this.last = Math.max(this.last, now);
  }
}

interface Kept {
  sid: string;
  at: number;
  secs: number;
  zones: ZoneId[];
  actions: ActionId[];
  entry: EntryId;
}
/** The visit this tab was on, if it is young enough to go on with */
export function readKept(raw: string | null, now: number): Kept | null {
  try {
    const k = JSON.parse(raw ?? 'null') as Partial<Kept> | null;
    if (!k || !isUuid(k.sid) || typeof k.at !== 'number' || !(now - k.at < TRACK.keepMs) || typeof k.secs !== 'number') return null;
    return { sid: k.sid, at: k.at, secs: k.secs, zones: k.zones ?? [], actions: k.actions ?? [], entry: k.entry ?? 'direct' };
  } catch {
    return null;
  }
}

const zones = new Set<ZoneId>();
const actions = new Set<ActionId>();
const about = { quality: 'fast' as Beat['quality'], voice: 'general' as Beat['voice'], device: 'desktop' as Beat['device'] };
let running = false;

/** Somewhere the player has been. Safe to call from anywhere, any number of times */
export const trackZone = (id: ZoneId): void => void zones.add(id);
/** Something the player did */
export const trackAction = (id: ActionId): void => void actions.add(id);
/** The settings the visit is played with, as they are now */
export const trackSettings = (now: Partial<typeof about>): void => void Object.assign(about, now);

const store = (which: 'localStorage' | 'sessionStorage'): Storage | null => {
  try {
    return window[which];
  } catch {
    return null; // storage blocked: every visit is a new visitor
  }
};
function uuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('');
}
function visitorId(): string {
  const s = store('localStorage');
  try {
    const old = s?.getItem('mvit-visitor');
    if (isUuid(old)) return old;
  } catch {
    // unreadable: a new one
  }
  const id = uuid();
  try {
    s?.setItem('mvit-visitor', id);
  } catch {
    // full or blocked: only this visit has it
  }
  return id;
}

/** On arriving on campus. Returns the end of it */
export function startTracking(): () => void {
  if (running || typeof window === 'undefined' || typeof fetch === 'undefined') return () => {};
  const { hostname, search } = window.location;
  if (!trackingHere(hostname, search, navigator.webdriver === true)) return () => {};
  running = true;
  const tab = store('sessionStorage');
  let raw: string | null = null;
  try {
    raw = tab?.getItem('mvit-visit') ?? null;
  } catch {
    raw = null;
  }
  const kept = readKept(raw, Date.now());
  const vid = visitorId();
  const sid = kept?.sid ?? uuid();
  const entry = kept?.entry ?? entryOf(search, document.referrer, navigator.userAgent, hostname);
  kept?.zones.forEach((z) => zones.add(z));
  kept?.actions.forEach((a) => actions.add(a));
  const clock = new ActiveClock(Date.now(), kept?.secs ?? 0);
  const visible = () => document.visibilityState !== 'hidden';
  let sent = '';

  const report = (last: boolean) => {
    clock.tick(Date.now(), true);
    const beat: Beat = { sid, vid, secs: Math.min(BEAT.maxSeconds, Math.round(clock.secs)), zones: [...zones], actions: [...actions], ...about, entry, is_preview: isPreviewHost(hostname) };
    const body = JSON.stringify(beat);
    if (body === sent) return; // nobody there since the last one: nothing to say
    sent = body;
    try {
      tab?.setItem('mvit-visit', JSON.stringify({ sid, at: Date.now(), secs: clock.secs, zones: beat.zones, actions: beat.actions, entry } satisfies Kept));
    } catch {
      // private browsing: a refresh is a new visit
    }
    try {
      if (last && navigator.sendBeacon?.('/api/telemetry', new Blob([body], { type: 'application/json' }))) return;
      void fetch('/api/telemetry', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: last, credentials: 'same-origin' }).catch(() => undefined);
    } catch {
      // never the game's problem
    }
  };
  const touched = () => clock.touch(Date.now());
  const turned = () => {
    if (visible()) clock.tick(Date.now(), false); // the time away does not count
    else report(true);
  };
  const leaving = () => {
    if (visible()) report(true);
  };
  const hands = ['pointerdown', 'pointermove', 'keydown', 'touchmove', 'wheel'] as const;
  for (const e of hands) window.addEventListener(e, touched, { passive: true, capture: true });
  document.addEventListener('visibilitychange', turned);
  window.addEventListener('pagehide', leaving);
  const timer = window.setInterval(() => visible() && report(false), TRACK.beatMs);
  report(false);
  return () => {
    running = false;
    window.clearInterval(timer);
    for (const e of hands) window.removeEventListener(e, touched, { capture: true });
    document.removeEventListener('visibilitychange', turned);
    window.removeEventListener('pagehide', leaving);
  };
}
