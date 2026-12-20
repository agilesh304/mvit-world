import type { SpotAction } from '../core/world/spots';

/**
 * The bottom-right contextual action slot (pure, shared with verify). Whatever is near competes for **one** primary button and **at most
 * one** compact secondary chip, by rank:
 *
 *   1. `spot`  a place or thing that answers to E (board, seat, bus, auditorium doors, ground game, sleigh...)
 *   2. `talk`  the nearest student (their profile)
 *   3. `meet`  a live player in wave range: their card (handshake, fist bump, selfie together, Message, Mute)
 *   4. `wave`  a quick wave at whoever is in wave range
 *
 * The primary is the first of these that exists. The secondary is the next `meet` or `wave` after it, never a second place: a live player's
 * card already holds the wave, the lines and the message, so two chips for one person are never needed. Keys keep working for everything
 * (E, F, T), whatever the slot shows.
 */
export type SlotKind = 'spot' | 'talk' | 'meet' | 'wave';

export interface SlotInput {
  spot: SpotAction | null;
  /** first name of the nearest student, if one is close enough to talk to */
  talk: string | null;
  /** who is in wave range, and whether they are a live player */
  wave: { kind: 'live' | 'npc'; name: string } | null;
}

export interface SlotPick {
  primary: SlotKind | null;
  secondary: SlotKind | null;
}

export function actionSlot({ spot, talk, wave }: SlotInput): SlotPick {
  const ranked: SlotKind[] = [];
  if (spot) ranked.push('spot');
  if (talk) ranked.push('talk');
  if (wave?.kind === 'live') ranked.push('meet');
  if (wave) ranked.push('wave');
  const primary = ranked[0] ?? null;
  const secondary = ranked.slice(1).find((k) => k === 'meet' || k === 'wave') ?? null;
  return { primary, secondary };
}
