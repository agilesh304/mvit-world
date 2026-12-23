import type { GeoBuilder } from '../../geo';
import type { CampusContext } from '../context';
import { buildFacades } from './facade';
import { GROUND_OUTLINE, LAYOUT, OUTLINE, WALL_TOP, toCampus, units } from './footprint';
import { BlockKit, type BlockPart } from './kit';
import { buildMaroonStack } from './maroonStack';
import { buildPergola, buildProw } from './pergola';
import { buildRoof } from './roof';
import { buildStairTurrets } from './stairTurret';
import { buildTower } from './tower';

/**
 * The MVIT main block (A, B and C wings and the entrance tower), as measured: every dimension comes out of
 * `docs/main-block-spec/main_block_layout.json` through footprint.ts. Static geometry goes into the `mainBlock` chunk (one draw call), the
 * repeated boxes come back as `parts` (one instanced draw call), and the close-up detail as `fine`, which joins the chunk's end
 */
export function buildMainBlock(ctx: CampusContext): { fine: GeoBuilder; parts: BlockPart[] } {
  const k = new BlockKit(ctx);
  buildFacades(k);
  buildTower(k);
  buildMaroonStack(k);
  buildPergola(k);
  buildProw(k);
  buildStairTurrets(k);
  buildRoof(k);
  k.close();
  // Two prisms stop you: the ground floor, with the porch's open corners and the two doorways cut into it, and everything over the canopy
  const under = units(LAYOUT.tower.canopy.undersideY);
  ctx.colliders.prism('building', GROUND_OUTLINE.map(toCampus), 0, under);
  ctx.colliders.prism('building', OUTLINE.map(toCampus), under, units(WALL_TOP));
  ctx.shade.skirt(OUTLINE.map(toCampus), 2.4, 0.62, 0.085);
  return { fine: k.fine, parts: k.parts.sort((a, b) => a.tier - b.tier) };
}
