import { createStore } from '../activities/store';
import { SAY_SECONDS } from './crowd';
import { EMOTE_SECONDS, EmoteGuard, emoteCode, newEmoteShow, type EmoteKind, type EmoteState } from './emotes';

/** What the player's own student is doing or wearing for a while. The avatar reads it every frame; the campus channel sends it along */
export const santaHat = createStore<boolean>(false);
/** On the motorbike: its helmet goes on (ride/helmet.ts), and any hat comes off for it */
export const helmetOn = createStore<boolean>(false);
/** The same hat for as long as a Christmas standoff lasts (presence/emoteHere.ts). Never sent: every screen puts it on by the same rule */
export const standoffHat = createStore<boolean>(false);
/** The player's wardrobe as bits (data/wardrobe.ts `wearBits`), set by App from the saved progress */
export const playerWear = createStore<number>(0);

const now = () => performance.now() / 1000;
/** When the player last raised a hand, in seconds of performance.now() */
export const playerWave = { at: -1e9 };
/** npc id -> when they waved back */
const npcWaves: Record<string, number> = {};
/** Which way the drawn body faces (AvatarKit writes it), whether it sits, and whether its feet are on the ground (Player.tsx writes that) */
export const liveBody = { yaw: 0, sit: 0, grounded: true };
/** The bench the player sits on (its SEATS index, -1 none) and the place on it (App writes it): the others leave that place free */
export const liveSeat = { bench: -1, slot: -1 };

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
/** The player's own speech bubble: a quick-chat line, a phrase, a greeting (an `Act` of crowd.ts) */
export const playerSay = createStore<{ act: number } | null>(null);
/** The player's own last act and when it was said (seconds of performance.now()): greet.ts reads it as it reads everybody's */
export const playerAct = { act: -1, at: -1e9 };
let sayTimer = 0;
/** false while the last line has only just gone up (`force`: a greeting's answer, which never waits) */
export function startSay(act: number, force = false): boolean {
  if (!force && now() - playerAct.at < 1.2) return false;
  playerAct.act = act;
  playerAct.at = now();
  playerSay.set({ act });
  window.clearTimeout(sayTimer);
  sayTimer = window.setTimeout(() => playerSay.set(null), SAY_SECONDS * 1000);
  return true;
}
/** Seconds since the player's own last act */
export const playerActAgo = (): number => now() - playerAct.at;
/** Take the player's greeting back (they walked off): their hand comes down */
export function dropGreeting(): void {
  playerAct.act = -1;
}

/**
 * Where a move together takes the player's own body (LiveLayer works it out each frame, Player follows it): `walk` to the spot (x, z), or
 * only turn to `yaw`. `stepping` while the walk is under way (the legs step, AvatarKit); Player sets `left` when the player walks off
 */
export const greetMove = { on: false, walk: false, x: 0, z: 0, yaw: 0, stepping: false, left: false };

/**
 * The player's own quick reaction (presence/emotes.ts): its code (0 none), the count of presses, when it began and when it ends (seconds of
 * performance.now()); `show` is how the body is in it (AvatarKit steps it). presence/emoteHere.ts turns the body and holds a standoff
 */
export const playerEmote = { code: 0, turn: 0, at: -1e9, until: -1e9, show: newEmoteShow() };
const guard = new EmoteGuard();
/** Seconds until the next reaction may go (the bar rests that long) */
export const emoteRest = (): number => guard.left(now());
/** Start a reaction. false while the last one is too fresh, or after too many in a row (EMOTE_GUARD) */
export function startEmote(kind: EmoteKind): boolean {
  const t = now();
  if (!guard.take(t)) return false;
  dropGreeting();
  playerEmote.code = emoteCode(kind);
  playerEmote.turn = (playerEmote.turn + 1) % 4;
  playerEmote.at = t;
  playerEmote.until = t + EMOTE_SECONDS[kind];
  return true;
}
/** Arms down: walked off, sat down, or its time is up */
export function endEmote(): void {
  playerEmote.code = 0;
}
/** The reaction the player is in now (0 none), and the seconds since it began */
export const emoteNow = (): number => (playerEmote.code && now() < playerEmote.until ? playerEmote.code : 0);
export const emoteAgo = (): number => now() - playerEmote.at;
/** Hold it for at least `seconds` from now (a standoff, its picture) */
export function holdEmote(seconds: number): void {
  if (emoteNow()) playerEmote.until = Math.max(playerEmote.until, now() + seconds);
}
const _sent: EmoteState = { code: 0, turn: 0 };
/** As it travels in the player's place, or null */
export function emoteState(): EmoteState | null {
  _sent.code = emoteNow();
  _sent.turn = playerEmote.turn;
  return _sent.code ? _sent : null;
}
/** A student waves back a moment later */
export function npcWavesBack(id: string): void {
  npcWaves[id] = now() + 0.45;
}
export const npcWaveNow = (id: string): number => (id in npcWaves ? waveAmount(now() - npcWaves[id]) : 0);
