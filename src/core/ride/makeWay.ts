import { bikeLive, ownKind } from '../world/bicycle';
import { DRIVE_SPECS } from './drive';

/**
 * Students do not get ridden over, they step aside: whoever stands in the way of what the player rides goes a pace to the nearer side as it comes, and
 * back again when it has passed. An offset on top of where they stand, kept for each of them; nobody is ever touched
 */
export interface Aside {
  x: number;
  z: number;
  /** how fast they step just now, units a second */
  pace: number;
}
export const newAside = (): Aside => ({ x: 0, z: 0, pace: 0 });
/** How far ahead (in seconds of its pace, and at least) they notice; the room they leave beside it; how quick to go, how slow to come back */
export const WAY = { ahead: 0.75, least: 2.2, room: 0.5, go: 11, back: 2.2, most: 1.7 } as const;

/** One frame for one of them standing at (x, z) without it */
export function makeWay(a: Aside, x: number, z: number, dt: number): Aside {
  let [tx, tz] = [0, 0];
  if (bikeLive.on && dt > 0) {
    const { me } = bikeLive;
    const spec = DRIVE_SPECS[ownKind()];
    const [dx, dz] = [x - me.x, z - me.z];
    const pace = Math.hypot(me.vx, me.vz);
    const reach = spec.length / 2 + Math.max(WAY.least, pace * WAY.ahead);
    if (dx * dx + dz * dz < reach * reach) {
      // the way it goes (standing: the way it points)
      const [fx, fz] = pace > 0.6 ? [me.vx / pace, me.vz / pace] : [Math.sin(me.yaw), Math.cos(me.yaw)];
      const along = dx * fx + dz * fz;
      const across = dx * fz - dz * fx;
      const room = spec.width / 2 + WAY.room - Math.abs(across);
      if (room > 0 && along > -(spec.length / 2 + 0.3) && along < (pace > 0.6 ? reach : spec.length / 2 + 0.4)) {
        const side = across >= 0 ? 1 : -1;
        const step = Math.min(WAY.most, room);
        tx = fz * side * step;
        tz = -fx * side * step;
      }
    }
  }
  const k = 1 - Math.exp(-(tx || tz ? WAY.go : WAY.back) * Math.max(0, dt));
  const [mx, mz] = [(tx - a.x) * k, (tz - a.z) * k];
  a.x += mx;
  a.z += mz;
  a.pace = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
  if (!tx && !tz && Math.abs(a.x) + Math.abs(a.z) < 1e-3) a.x = a.z = a.pace = 0;
  return a;
}
