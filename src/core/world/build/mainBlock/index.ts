import { GeoBuilder } from '../../geo';
import type { CampusContext } from '../context';
import { backGateSolids, buildBackGate } from './backGate';
import { buildFacades, rearSolids } from './facade';
import { OUTLINE, WALL_TOP, toCampus, units } from './footprint';
import { BlockKit, type BlockPart } from './kit';
import { drawLobby, lobbySolids, type LobbyApart } from './lobby';
import { HEIGHTS } from './lobbyPlan';
import { buildMaroonStack } from './maroonStack';
import { buildPergola, buildProw } from './pergola';
import { buildRoof } from './roof';
import { buildStairTurrets } from './stairTurret';
import { buildTower } from './tower';

/**
 * The MVIT main block (A, B and C wings and the entrance tower), as measured: every dimension comes out of
 * `docs/main-block-spec/main_block_layout.json` through footprint.ts and lobbyPlan.ts. Static geometry goes into the `mainBlock` chunk (one draw
 * call), the repeated boxes come back as `parts` (one instanced draw call), and the close-up detail as `fine`, which joins the chunk's end.
 * The lobby is built twice: its light `shell` joins the same chunk, behind everything else, and the whole room is the `lobby` chunk, with its
 * polished floor apart (`lobbyFloor`) and `room`, the stretches the floor's mirror image shows or leaves out (`LobbyApart`)
 */
export function buildMainBlock(ctx: CampusContext): { shell: GeoBuilder; room: LobbyApart; fine: GeoBuilder; parts: BlockPart[] } {
  const k = new BlockKit(ctx);
  buildFacades(k);
  buildTower(k);
  buildMaroonStack(k);
  buildPergola(k);
  buildProw(k);
  buildStairTurrets(k);
  buildBackGate(k);
  buildRoof(k);
  k.close();
  const shell = new GeoBuilder();
  drawLobby(shell, false);
  const room = { floor: ctx.chunks.lobbyFloor, outdoors: new GeoBuilder() };
  drawLobby(ctx.chunks.lobby, true, room);
  // Below level 3 the lobby is cut out of the walls that stop you (lobby.ts); over it the block is solid
  lobbySolids(k, ctx);
  ctx.later(() => {
    rearSolids(k);
    backGateSolids(k, ctx);
  });
  ctx.colliders.prism('building', OUTLINE.map(toCampus), units(HEIGHTS.floor + HEIGHTS.top), units(WALL_TOP));
  ctx.shade.skirt(OUTLINE.map(toCampus), 2.4, 0.62, 0.085);
  return { shell, room, fine: k.fine, parts: k.parts.sort((a, b) => a.tier - b.tier) };
}
