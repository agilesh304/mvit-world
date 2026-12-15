import { createStore } from '../activities/store';

/** What the player's own student is doing or wearing for a while. The avatar reads it every frame; the campus channel sends it along */
export const santaHat = createStore<boolean>(false);

const now = () => performance.now() / 1000;
/** When the player last raised a hand, in seconds of performance.now() */
export const playerWave = { at: -1e9 };
/** npc id -> when they waved back */
const npcWaves: Record<string, number> = {};
/** Which way the drawn body faces (AvatarKit writes it), and whether it sits */
export const liveBody = { yaw: 0, sit: 0 };

export const WAVE = { up: 0.28, hold: 1.9, down: 0.4 } as const;
/** 0..1 of the raised, waving hand, `t` seconds after it began: eased up, held, eased down */
export function waveAmount(t: number): number {
  if (!(t >= 0)) return 0;
  const s = t < WAVE.up ? t / WAVE.up : t < WAVE.up + WAVE.hold ? 1 : Math.max(0, 1 - (t - WAVE.up - WAVE.hold) / WAVE.down);
  return s * s * (3 - 2 * s);
}
export const waveNow = (): number => waveAmount(now() - playerWave.at);
/** Raise the hand. false while the last wave is still fresh */
export function startWave(): boolean {
  if (now() - playerWave.at < 1.6) return false;
  playerWave.at = now();
  return true;
}
/** A student waves back a moment later */
export function npcWavesBack(id: string): void {
  npcWaves[id] = now() + 0.45;
}
export const npcWaveNow = (id: string): number => (id in npcWaves ? waveAmount(now() - npcWaves[id]) : 0);
