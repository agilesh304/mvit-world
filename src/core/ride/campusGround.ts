import { buildCampus } from '../world/build';
import { extraSolids } from '../world/extraSolids';
import { liveCanopies } from '../world/foliage';
import { AVENUE_ANNEX } from '../world/layout';
import { createGround, type RideGround } from './rideGround';

let ground: RideGround | null = null;
let shut: RideGround | null = null;
const EDGE = AVENUE_ANNEX.maxZ;
let made = '';
/**
 * The campus under anything's wheels: its own walls, kerbs and paving, the trees as they stand at this level of detail, and what the season has put up. It ends
 * at the main road, but for whoever rides out there (`open`: ride/mount.ts, which knows whether there is a road)
 */
export function campusGround(open = false): RideGround {
  const now = `${liveCanopies.length} ${extraSolids.version}`;
  if (ground && shut && made === now) return open ? ground : shut;
  const campus = buildCampus();
  made = now;
  const all = createGround({
    solids: campus.solids.filter((s) => s.tag !== 'bounds' || s.pts.some(([, z]) => z < EDGE - 1)),
    paved: campus.context.paved,
    trunks: [...liveCanopies.map((c) => ({ x: c.foot?.[0] ?? c.x, z: c.foot?.[1] ?? c.z, trunkR: c.trunkR })), ...extraSolids.list.map((e) => ({ x: e.x, z: e.z, trunkR: e.r }))],
  });
  ground = all;
  shut = {
    ...all,
    walls(x, z, r, out) {
      const n = all.walls(x, z, r, out);
      if (z + r <= EDGE) return n;
      const w = (out[n] ??= { nx: 0, nz: 0, depth: 0 });
      [w.nx, w.nz, w.depth] = [0, -1, z + r - EDGE];
      return n + 1;
    },
    free: (x, z, r, over) => z + r <= EDGE && all.free(x, z, r, over),
  };
  return open ? ground : shut;
}
