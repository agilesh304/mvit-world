import * as THREE from 'three';
import { GeoBuilder, type Solid } from '../geo';
import { POND_SPEC } from '../layout';
import { buildApjSpace } from './apj';
import { buildAuditorium } from './auditorium';
import { CampusContext, type ChunkId } from './context';
import { buildCanteen } from './canteen';
import { buildCourtyard } from './courtyard';
import { buildFrontCampus } from './frontCampus';
import { buildGate, buildGazebo } from './gate';
import { buildMainBlock } from './mainBlock';
import { buildMassing, type MainBlockGeometry } from './mainBlock/mainBlockLOD';
import { buildNeighbours } from './neighbours';
import { buildNorthView } from './northView';
import { buildNewsStands } from './newsStands';
import { buildProps } from './props';
import { buildSkyline } from './skyline';
import { buildSouth } from './south';
import { buildSurroundings } from './surroundings';
import { buildTerrain, offsetPolygon } from './terrain';
import { buildVipCorner } from './vipCorner';

export const WATER_Y = -0.3;

export interface CampusGeometry {
  /** `mainBlock` is the block near and mid; `mainBlock` below has its far massing and repeated parts */
  chunks: Record<ChunkId, THREE.BufferGeometry>;
  mainBlock: MainBlockGeometry;
  rails: THREE.BufferGeometry;
  shade: THREE.BufferGeometry;
  water: THREE.BufferGeometry;
  collider: THREE.BufferGeometry;
  /** see CampusContext.thin */
  thinCollider: THREE.BufferGeometry;
  solids: readonly Solid[];
  context: CampusContext;
}

/** Water surface in rings: uv.x carries the distance from the shore for the shallows and the lapping line */
function buildWater(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const rings = [0.3, -0.9, -2.2, -4.2].map((d) => offsetPolygon(POND_SPEC.shore, d - 0.6));
  const dist = [0, 1.2, 2.5, 4.5];
  const n = POND_SPEC.shore.length;
  const idx = rings.map((ring, k) => ring.map(([x, z]) => b.vert([x, WATER_Y, z], [0, 1, 0], dist[k], 0)));
  const [cx, , cz] = POND_SPEC.center;
  const c = b.vert([cx, WATER_Y, cz], [0, 1, 0], 9, 0);
  const up = (a: number[], d: number[], i: number) => {
    const j = (i + 1) % n;
    b.tri(a[i], a[j], d[j]).tri(a[i], d[j], d[i]);
  };
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < rings.length - 1; k++) up(idx[k], idx[k + 1], i);
    b.tri(idx[rings.length - 1][i], idx[rings.length - 1][(i + 1) % n], c);
  }
  const g = b.build();
  // Face up whichever way the shoreline was traced
  const p = g.attributes.position;
  const ia = g.index!.array;
  const v = (k: number) => new THREE.Vector3().fromBufferAttribute(p, ia[k]);
  const up0 = v(1).sub(v(0)).cross(v(2).sub(v(0))).y;
  if (up0 < 0) for (let i = 0; i < ia.length; i += 3) [ia[i + 1], ia[i + 2]] = [ia[i + 2], ia[i + 1]];
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}

let cache: CampusGeometry | null = null;

/** Builds the whole static campus once; React remounts and tab resumes reuse the same buffers */
export function buildCampus(): CampusGeometry {
  if (cache) return cache;
  const ctx = new CampusContext();
  buildTerrain(ctx);
  const block = buildMainBlock(ctx);
  buildCourtyard(ctx);
  buildApjSpace(ctx);
  buildGate(ctx);
  buildGazebo(ctx);
  buildVipCorner(ctx);
  buildFrontCampus(ctx);
  buildAuditorium(ctx);
  buildNeighbours(ctx);
  buildProps(ctx);
  buildNewsStands(ctx);
  buildCanteen(ctx);
  // the distant fields, treeline and far blocks (no paving, no colliders: they move no tree)
  buildSurroundings(ctx);
  // the building going up behind the auditorium, the blue block past the north wall (all `later`)
  buildNorthView(ctx);
  // the avenue, the big blocks round it and the village over the main road (all `later`: they move no tree)
  buildSouth(ctx);
  // the main block's mesh in three stretches, so that its draw range can leave out either end: the close-up detail first, the lobby's shell last
  // (the whole room takes its place once you walk in). In that order the walls are there before the shell they hide: no pixel lights it for nothing
  const [fineCount, coreCount, shellCount] = [block.fine, ctx.chunks.mainBlock, block.shell].map((b) => b.triangleCount * 3);
  ctx.chunks.mainBlock = block.fine.append(ctx.chunks.mainBlock).append(block.shell);
  // and the lobby's in two: the room, then what only its mirror image has
  const roomCount = ctx.chunks.lobby.triangleCount * 3;
  ctx.chunks.lobby.append(block.room.outdoors);
  const chunks = Object.fromEntries(Object.entries(ctx.chunks).map(([id, b]) => [id, b.build()])) as Record<ChunkId, THREE.BufferGeometry>;
  const rails = ctx.rails.build();
  rails.deleteAttribute('surf');
  const massing = buildMassing();
  const farCount = massing.triangleCount * 3;
  const mainBlock: MainBlockGeometry = { near: chunks.mainBlock, fineCount, coreCount, shellCount, roomCount, far: massing.append(buildSkyline()).build(), farCount, parts: block.parts };
  cache = { chunks, mainBlock, rails, shade: ctx.shade.build(), water: buildWater(), collider: ctx.colliders.build(), thinCollider: ctx.thin.build(), solids: ctx.solids, context: ctx };
  return cache;
}
