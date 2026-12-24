import { createStore } from '../../core/activities/store';
import { isPreviewHost } from '../../core/net/host';
import { serverNow } from '../../core/net/serverClock';
import { seasonModes } from '../calendar';
import { NyClock, REHEARSAL, readNyFlags, type NyMoment, type NyPhase } from './schedule';
import type { NyFire, NySpot } from './sky';

/**
 * Between New Year's layer (NewYearLayer.tsx, inside the Canvas) and App (the Celebrate bar, coins, toasts, the acts sent to everyone near).
 * App decides whether something may be lit and where; the layer flies it. Without the season nothing here ever happens.
 */
export const nyFlags = readNyFlags(typeof window !== 'undefined' ? window.location.search : '', isPreviewHost());
export const nyClock = new NyClock(nyFlags, typeof window !== 'undefined' ? Date.now() : 0);
/** This moment of New Year, by the server's clock (core/net/serverClock.ts), the preview flags and Supabase's switch */
export const nyMoment = (): NyMoment => nyClock.at(serverNow(), seasonModes.get().newyear);

/** The year the fairy-lights mesh builds New Year's instances for, or 0 for none (outside Dec 30 to Jan 2, without a flag or the switch) */
export function nyMeshYear(): number {
  const m = nyMoment();
  return m.phase === 'off' ? 0 : m.year;
}

/** The phase, for App and the HUD: checked once a second, and only a change is told */
export const nyPhase = createStore<NyPhase>('off');
let ticking = 0;
export function watchNyPhase(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!ticking) {
    const tick = () => nyPhase.set(nyMoment().phase);
    tick();
    ticking = window.setInterval(tick, 1000);
  }
  return () => {
    window.clearInterval(ticking);
    ticking = 0;
  };
}

/** The celebration spot this player stands in while the party is on (the action slot offers 🎆 Celebrate there), or null */
export const nyHere = createStore<NySpot['id'] | null>(null);

/** This screen's own player: the sparkler in hand (LiveLayer packs it into the place, crowd.ts SPARKLER) and when it was lit */
export const nyLocal = { sparkler: false, sparklerAt: 0 };
/** The sparkler shown on the Celebrate bar */
export const nySparkler = createStore(false);

/** `mega`: the great rocket over a Chai Cheers clink (cheers.ts), out of the rockets' own slots */
export type NyLaunch = NyFire | 'mega';
export type NyNews = { type: 'show'; grand: boolean; world: boolean } | { type: 'midnight' };

/**
 * The layer fills these in. `launch` flies one from a place (a lantern from over the head, a cracker on the ground, a rocket up from its
 * foot), `own` when this screen's player lit it (the sky look, the sound up close); `sparkle` lights or puts out this player's sparkler.
 * App fills in `news`: a show begins, midnight; and `cheered`: somebody near raised a glass
 */
export const newYear: {
  launch: (kind: NyLaunch, x: number, y: number, z: number, own: boolean) => void;
  sparkle: (on: boolean) => void;
  news: (n: NyNews) => void;
  cheered: (id: string, x: number, z: number) => void;
} = { launch: () => {}, sparkle: () => {}, news: () => {}, cheered: () => {} };

/** PT Sir's rehearsal on this screen: its midnight in `REHEARSAL.lead` seconds. false when something real is on or too close */
export function rehearse(): boolean {
  const m = nyMoment();
  if (!nyClock.canRehearse(m)) return false;
  nyClock.rehearsal = m.now + REHEARSAL.lead * 1000;
  return true;
}
