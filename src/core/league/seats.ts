import type { Team } from './arenaLayout';

/**
 * Seats of a Ground League match and of its lobby: who sits where, and which of them the match fields. Pure, so the lobby (which loads with
 * the app), the match and verify all read it the same way.
 */
export interface Seat {
  team: Team;
  slot: number;
}

/**
 * The seats a match puts on the pitch, in athlete id order: Blue's slots, then Orange's. With bots off only the real players' seats count,
 * so a 4v4 room of three plays 2v1 or 1v2. Every screen of a room works its athlete ids out from here
 */
export function seatsOf(s: { teamSize: number; humans: ReadonlyArray<Seat>; bots?: boolean }): Seat[] {
  const all = (['blue', 'orange'] as const).flatMap((team) => Array.from({ length: s.teamSize }, (_, slot) => ({ team, slot })));
  return s.bots === false ? all.filter((x) => s.humans.some((h) => sameSeat(h, x))) : all;
}
/** The athlete id of a seat in a match, -1 when nobody plays there */
export const athleteAt = (s: Parameters<typeof seatsOf>[0], seat: Seat): number => seatsOf(s).findIndex((x) => sameSeat(x, seat));
export const sameSeat = (a: Seat, b: Seat): boolean => a.team === b.team && a.slot === b.slot;

/** A member without a seat: the room is bigger than the mode. They watch the lobby until a seat opens */
export const BENCH: Seat = { team: 'blue', slot: -1 };
export const validSeat = (seat: Seat, teamSize: number): boolean =>
  (seat.team === 'blue' || seat.team === 'orange') && Number.isInteger(seat.slot) && seat.slot >= 0 && seat.slot < teamSize;

/**
 * Everyone in a seat the mode has, one each. Who already sits in one keeps it (the host first: the host always plays); the others take the
 * first free seat of their own side, then of the other; whoever is left over waits on the bench
 */
export function reseat<M extends Seat & { host: boolean }>(members: readonly M[], teamSize: number): M[] {
  const taken: Seat[] = [];
  const free = (seat: Seat) => validSeat(seat, teamSize) && !taken.some((t) => sameSeat(t, seat));
  const placed = new Map<M, Seat>();
  const put = (m: M, seat: Seat) => {
    placed.set(m, seat);
    taken.push(seat);
  };
  const find = (m: M): Seat | undefined => {
    const sides: Team[] = m.team === 'orange' ? ['orange', 'blue'] : ['blue', 'orange'];
    return sides.flatMap((team) => Array.from({ length: teamSize }, (_, slot) => ({ team, slot }))).find(free);
  };
  for (const m of members) if (m.host) put(m, free(m) ? { team: m.team, slot: m.slot } : (find(m) ?? { team: 'blue', slot: 0 }));
  for (const m of members) if (!placed.has(m) && free(m)) put(m, { team: m.team, slot: m.slot });
  for (const m of members) {
    if (placed.has(m)) continue;
    const seat = find(m);
    if (seat) put(m, seat);
  }
  return members.map((m) => ({ ...m, ...(placed.get(m) ?? BENCH) }));
}

/** Member `id` moves to `seat` if the mode has it and nobody sits there; otherwise the list comes back as it was */
export function takeSeat<M extends Seat & { id: string }>(members: readonly M[], id: string, seat: Seat, teamSize: number): readonly M[] {
  if (!validSeat(seat, teamSize) || members.some((m) => sameSeat(m, seat)) || !members.some((m) => m.id === id)) return members;
  return members.map((m) => (m.id === id ? { ...m, team: seat.team, slot: seat.slot } : m));
}
