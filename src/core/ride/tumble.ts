import { DRIVE, type MountId } from './drive';

/**
 * The rider's own two seconds after going over, seen from outside: down with the machine, out from beside it on their knees, up, a good laugh at themselves
 * while the dust comes off, and back on. Nobody is ever hurt. Pure, from the seconds since the fall, for this player's body (AvatarKit) and everyone else's
 */
export interface Tumble {
  /** still (or again) on the seat */
  seat: boolean;
  /** how far they stand off from it, 0..1, and where to: across (+ to the left) and along, units */
  off: number;
  x: number;
  z: number;
  /** on their knees 0..1; laughing it off 0..1, and for how long */
  crouch: number;
  laugh: number;
  laughT: number;
}
export const newTumble = (): Tumble => ({ seat: true, off: 0, x: 0, z: 0, crouch: 0, laugh: 0, laughT: 0 });
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function tumbleAt(fall: number, side: 1 | -1, kind: MountId, out: Tumble): Tumble {
  const { lie, up } = DRIVE.fall;
  const away = smooth(0.18, 0.55, fall) * (1 - smooth(up - 0.3, up - 0.02, fall));
  out.seat = !(fall > 0.2 && fall < up - 0.2);
  out.off = away;
  // out behind a scooter, which lies out to its side; an auto lies the other way: out over the top of it
  out.x = away * (kind === 'auto' ? -side * 1.15 : side * 0.75);
  out.z = away * (kind === 'auto' ? 0.1 : -1.05);
  out.crouch = smooth(0.2, 0.5, fall) * (1 - smooth(lie - 0.35, lie, fall));
  out.laugh = smooth(lie - 0.15, lie + 0.1, fall) * (1 - smooth(up - 0.35, up - 0.12, fall));
  out.laughT = Math.max(0, fall - lie + 0.15);
  return out;
}
