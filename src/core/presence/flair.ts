import { createStore } from '../activities/store';
import { SAY_SECONDS } from './crowd';

/** What the player's own student is doing or wearing for a while. The avatar reads it every frame; the campus channel sends it along */
export const santaHat = createStore<boolean>(false);
/** The hero's wardrobe as bits (data/wardrobe.ts `wearBits`), set by App from the saved progress */
export const playerWear = createStore<number>(0);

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
/** The player's own speech bubble: a quick-chat line or a fist bump (an `Act` of crowd.ts) */
export const playerSay = createStore<{ act: number } | null>(null);
let saidAt = -1e9;
let sayTimer = 0;
/** false while the last line has only just gone up */
export function startSay(act: number): boolean {
  if (now() - saidAt < 1.2) return false;
  saidAt = now();
  playerSay.set({ act });
  window.clearTimeout(sayTimer);
  sayTimer = window.setTimeout(() => playerSay.set(null), SAY_SECONDS * 1000);
  return true;
}
/** A student waves back a moment later */
export function npcWavesBack(id: string): void {
  npcWaves[id] = now() + 0.45;
}
export const npcWaveNow = (id: string): number => (id in npcWaves ? waveAmount(now() - npcWaves[id]) : 0);
