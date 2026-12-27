import { buildCampus } from '../world/build';
import { extraSolids } from '../world/extraSolids';
import { liveCanopies } from '../world/foliage';
import { createGround, type RideGround } from './rideGround';

let ground: RideGround | null = null;
let made = '';
/** The campus under anything's wheels: its own walls, kerbs and paving, the trees as they stand at this level of detail, and what the season has put up */
export function campusGround(): RideGround {
  const now = `${liveCanopies.length} ${extraSolids.version}`;
  if (ground && made === now) return ground;
  const campus = buildCampus();
  made = now;
  ground = createGround({
    solids: campus.solids,
    paved: campus.context.paved,
    trunks: [...liveCanopies.map((c) => ({ x: c.foot?.[0] ?? c.x, z: c.foot?.[1] ?? c.z, trunkR: c.trunkR })), ...extraSolids.list.map((e) => ({ x: e.x, z: e.z, trunkR: e.r }))],
  });
  return ground;
}
