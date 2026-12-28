import type { MountId } from '../ride/drive';
import { SEATS } from '../world/bicycle';

/**
 * Riding doubles: a second player on the carrier over a cycle's back wheel (world/bikeMesh.ts builds the rack), on the back of a scooter's seat or on an
 * auto's bench. No three.js; verify plays it.
 *
 * - **Hopping on**: walking, with a live rider within `HOP.reach` (2.5 m) who is stopped or rolling slowly (`HOP.slow`) and has nobody on
 *   the back yet, the action button offers *Hop on Back* (`hopTarget`).
 * - **Seating**: the passenger sits side-saddle on the carrier, facing the bike's left, as two students ride doubles on a campus cycle. Every
 *   screen places them from the bike *it* draws (`carrierSeat`), never from the passenger's own reports, so the two stay together at any
 *   speed without a frame of lag: the passenger's own screen from the rider it eases (crowd.ts), the rider's from its own bike
 *   (`bikeLive.pose`), everyone else's from their eased rider. The passenger's place travels with the `PILLION` bit (crowd.ts) and the sit
 *   bit; each screen pairs them with the rider whose carrier is nearest the place they report (`pairPillions` in crowd.ts), kept while it holds.
 * - **Never pushed off**: players are solid (personalSpace.ts), but not a rider and their own passenger while they ride together, nor for
 *   `HOP.grace` after (`pillionPair`, `solidOthers`): the step off beside the cycle must not be shoved. Everyone else stays solid.
 * - **Never stuck**: the passenger steps down beside the cycle (`stepOffSpot`) on Dismount, and on their own when the rider gets off, goes
 *   indoors or into a scene (their ride bit drops), leaves the channel, or jumps away (`riderHolds`).
 */
export const HOP = {
  /** a rider this close (units; 2.5 m) can be hopped onto */
  reach: 2.1,
  /** stopped or rolling slowly: at most this, units a second (about 6.5 km/h) */
  slow: 1.5,
  /** the seat glide onto the carrier, seconds */
  glide: 0.35,
  /** a reported passenger counts as on a rider's back within this of the carrier (their reports lag the bike at speed), units */
  match: 3.0,
  /** a pairing holds while the reported place stays this close; a rider who jumps further (a trip by the map) has lost them */
  keep: 4.5,
  /** seconds after riding together that the two are still not kept apart (the step off) */
  grace: 1.5,
  /** the step off: to the bike's left (where the legs hang) and back a little, units */
  off: { side: 0.8, back: 0.35 },
} as const;

/** The carrier's top in the bike's own frame (bikeMesh.ts: the rack at y 0.62, 0.012 thick, centred at `BIKE.rear + 0.02`) */
export const CARRIER = { y: 0.626, z: -0.46 } as const;
/** The back seat of each: its top and how far back; `ahead`: they face the way it goes (an auto's bench), not its left */
const BACK: Record<MountId, { y: number; z: number; ahead?: boolean }> = { cycle: CARRIER, scooter: { y: 0.83, z: -0.62 }, moto: { y: 0.88, z: -0.68 }, auto: { y: 0.68, z: -0.8, ahead: true } };
export const backTop = (kind: MountId): number => BACK[kind].y;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where a rider's bike stands (its own origin, on the ground under the middle of the wheelbase), from the rider's body: as BikeLayer draws it */
export function bikeUnder(x: number, z: number, yaw: number, out: { x: number; z: number }, kind: MountId = 'cycle'): { x: number; z: number } {
  out.x = x + Math.sin(yaw) * SEATS[kind].back;
  out.z = z + Math.cos(yaw) * SEATS[kind].back;
  return out;
}

export interface SeatSpot {
  x: number;
  z: number;
  /** the way the seated passenger faces: the bike's left (on an auto's bench, ahead) */
  yaw: number;
}

/** The passenger's place on the carrier of a bike standing at (bx, bz) with heading `yaw`, side-saddle, facing the bike's left (+X of its frame) */
export function carrierSeat(bx: number, bz: number, yaw: number, out: SeatSpot, kind: MountId = 'cycle'): SeatSpot {
  const back = BACK[kind];
  out.x = bx + Math.sin(yaw) * back.z;
  out.z = bz + Math.cos(yaw) * back.z;
  out.yaw = wrap(yaw + (back.ahead ? 0 : Math.PI / 2));
  return out;
}

/** Where the passenger steps down: beside the carrier on the bike's left (where the legs hang), a little behind it */
export function stepOffSpot(bx: number, bz: number, yaw: number, out: { x: number; z: number }, kind: MountId = 'cycle'): { x: number; z: number } {
  const back = BACK[kind].z - HOP.off.back;
  const side = HOP.off.side + (kind === 'auto' ? 0.35 : 0);
  // the bike's left is +X of its frame: (cos yaw, -sin yaw) on the ground
  out.x = bx + Math.sin(yaw) * back + Math.cos(yaw) * side;
  out.z = bz + Math.cos(yaw) * back - Math.sin(yaw) * side;
  return out;
}

/** What a screen knows of a live rider for the back seat (crowd.ts `LivePerson` fits) */
export interface RiderLike {
  id: string;
  x: number;
  z: number;
  placed: boolean;
  away: boolean;
  ride: boolean;
  /** what they ride */
  mount?: MountId;
  rideOn: number;
  rideSpeed: number;
  pillion: boolean;
  pillionOf: string | null;
}

/** Can someone standing at (x, z) hop onto `p`'s back seat? `taken`: somebody is on it already */
export function canHop(x: number, z: number, p: RiderLike, taken: boolean): boolean {
  return p.placed && !p.away && p.ride && !p.pillion && p.rideOn > 0.9 && p.rideSpeed < HOP.slow && !taken && Math.hypot(p.x - x, p.z - z) < HOP.reach;
}

/** The nearest rider whose back seat is free for someone at (x, z), or null */
export function hopTarget(x: number, z: number, people: Iterable<RiderLike>): string | null {
  const all = [...people];
  let best: string | null = null;
  let bestD = Infinity;
  for (const p of all) {
    const taken = all.some((o) => o.pillion && o.pillionOf === p.id);
    if (!canHop(x, z, p, taken)) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) {
      bestD = d;
      best = p.id;
    }
  }
  return best;
}

/** Is the passenger's rider still riding where they can be sat behind? Gone from the channel, away, off the cycle: no */
export function riderHolds(p: RiderLike | undefined): boolean {
  return Boolean(p && p.placed && !p.away && p.ride && !p.pillion);
}

/**
 * This player on someone's back seat: `on`, the rider's id on the channel (crowd.ts), and the seat as last placed (Player keeps it: the way
 * the body faces, the bike under it) so the step down still knows where the cycle was when the rider has gone
 */
export const pillionLive = {
  on: false,
  rider: '',
  seat: { x: 0, z: 0, yaw: 0 } as SeatSpot,
  bike: { x: 0, y: 0, z: 0, yaw: 0 },
  kind: 'cycle' as MountId,
};

/** The one other body this player is not kept apart from: the rider or passenger they ride with, until `until` (seconds, any clock) */
export const pillionPair = { partner: '', until: -Infinity };

/** Mark `partner` as riding with this player now (and for HOP.grace more) */
export function pairWith(partner: string, now: number): void {
  pillionPair.partner = partner;
  pillionPair.until = now + HOP.grace;
}

/** The others that are solid to this player: everyone but the partner they ride (or just rode) with, into `out` */
export function solidOthers<T extends { id: string }>(people: Iterable<T>, now: number, out: T[]): T[] {
  out.length = 0;
  const skip = now < pillionPair.until ? pillionPair.partner : '';
  for (const p of people) if (!skip || p.id !== skip) out.push(p);
  return out;
}
