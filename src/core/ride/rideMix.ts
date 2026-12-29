import type { EngineId, HornId } from './rideSynth';

/**
 * How loud everything on a ride is against everything else, in one place (rideSound.ts plays it, verify holds it). The rule: an engine is company, not the
 * whole song, and the horn or the bell is always well over it, on a phone's small speaker too
 */
export const MIX = {
  /** an engine at its idle, and what an open throttle and high revs add to it */
  engine: { scooter: { idle: 0.36, gas: 0.12, rev: 0.13 }, auto: { idle: 0.38, gas: 0.13, rev: 0.12 }, moto: { idle: 0.36, gas: 0.13, rev: 0.13 } } satisfies Record<EngineId, { idle: number; gas: number; rev: number }>,
  /** how bright it is, Hz: shut, and what the throttle and the revs open */
  tone: { shut: 2100, gas: 3200, rev: 1200 },
  /** kicked awake, and switched off */
  start: 0.48,
  stop: 0.45,
  /** a phone's speaker has nothing under some 300 Hz: over `hz` the ride comes up by so many dB there, and not at all on anything bigger */
  shelf: { hz: 420, small: 4, big: 0 },
  horn: { cycle: 1, scooter: 1.15, auto: 1.3, moto: 1.15, car: 0.95, bus: 0.95 } satisfies Record<HornId, number>,
  /** while your own horn sounds the engine and the music step back: what is left of the engine, how deep the music dips */
  hush: { engine: 0.4, music: 0.6 },
  /** the music under a running engine */
  duck: 0.3,
} as const;

export const engineLevel = (id: EngineId, gas: number, rev: number): number => MIX.engine[id].idle + MIX.engine[id].gas * gas + MIX.engine[id].rev * Math.min(1, rev);
export const engineTone = (gas: number, rev: number): number => MIX.tone.shut + MIX.tone.gas * gas + MIX.tone.rev * rev;
