import * as THREE from 'three';
import { SURF, type GeoBuilder, type P2 } from '../geo';
import { BLUE_SHEDS, FLOOR_H, HOSTEL_BLOCKS, NORTH_HOSTEL_BLOCKS, OTHER_BLOCKS, type BuildingSpec } from '../layout';
import type { CampusContext, ChunkId } from './context';

const _c = new THREE.Color();
/** Accent colour packed into the seed attribute (sRGB bytes), read back by shadeFacade */
export function packColor(hex: string): number {
  const v = _c.set(hex).getHex(THREE.SRGBColorSpace);
  return v;
}

function bounds(pts: readonly P2[]) {
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

function block(b: GeoBuilder, ctx: CampusContext, s: BuildingSpec): void {
  const h = s.floors * FLOOR_H;
  const seed = packColor(s.accent);
  b.mat(SURF.FACADE, s.wall, seed).walls(s.pts, 0, h);
  const { x0, x1, z0, z1 } = bounds(s.pts);
  const holes: P2[][] = [];
  if (s.well) {
    const [cx, cz, w] = s.well;
    const hole: P2[] = [[cx - w / 2, cz - w / 2], [cx + w / 2, cz - w / 2], [cx + w / 2, cz + w / 2], [cx - w / 2, cz + w / 2]];
    b.walls(hole, 0, h, false);
    b.mat(SURF.PLASTER, '#e9e5dc').wallAlong(hole, 0.3, h, 0.7, true);
    holes.push(hole);
  }
  b.mat(SURF.ROOF, s.roof).poly(s.pts, h, holes);
  b.mat(SURF.PLASTER, '#f0ede6').wallAlong(s.pts, 0.34, h, s.teal ? 0.3 : 0.85, true);
  // Stair head and water tanks break up the skyline
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (s.teal) {
    b.mat(SURF.RIBBED, s.roof).hipRoof(cx, h + 0.35, cz, x1 - x0 + 1.6, z1 - z0 + 1.6, 4.2);
  } else {
    const [rx, rz] = s.well ? [s.well[0], z0 + (s.well[1] - s.well[2] / 2 - z0) / 2] : [cx, cz];
    b.mat(SURF.PLASTER, '#f0ede6').box(rx, h, rz, 5, 2.4, 3.6);
    b.mat(SURF.PLASTER, '#dcd8ce').box(rx, h + 2.4, rz, 5.6, 0.2, 4.2);
    b.mat(SURF.PAINT, '#25282b').cyl(rx + 4.6, h, rz, 0.8, 0.75, 1.5, 7);
  }
  if (s.turrets) {
    for (const [x, z] of [[x0 + 2, z0 + 2], [x1 - 2, z0 + 2], [x0 + 2, z1 - 2], [x1 - 2, z1 - 2]]) {
      b.mat(SURF.PLASTER, s.wall).box(x, h, z, 4.6, 1.5, 4.6, { top: false });
      b.mat(SURF.ROOF, '#a65a48').hipRoof(x, h + 1.5, z, 5.6, 5.6, 1.9);
    }
  }
  if (s.solar) {
    for (let z = z0 + 4.2; z < z1 - 3; z += 2.6) {
      if (s.well && Math.abs(z - s.well[1]) < s.well[2] / 2 + 2) continue;
      const [a, e] = [x0 + 5, x1 - 5];
      b.mat(SURF.SOLAR, '#ffffff', z).quad([a, h + 0.4, z + 0.8], [e, h + 0.4, z + 0.8], [e, h + 1.1, z - 0.8], [a, h + 1.1, z - 0.8], [[0, 0], [e - a, 0], [e - a, 1], [0, 1]]);
    }
  }
  if (s.pergola) {
    b.mat(SURF.PLASTER, '#f4f1ea');
    for (let x = x0 + 1; x <= x1 - 1; x += 4.6) for (const z of [z0 + 0.8, z0 + 4.4]) b.box(x, h, z, 0.35, 2.3, 0.35, { top: false });
    for (const z of [z0 + 0.8, z0 + 4.4]) b.box(cx, h + 2.3, z, x1 - x0 - 1, 0.35, 0.4, { bottom: true });
    for (let x = x0 + 1; x <= x1 - 1; x += 2.3) b.box(x, h + 2.6, z0 + 2.6, 0.2, 0.24, 5, { bottom: true });
  }
  ctx.colliders.prism('building', s.pts, 0, h);
  ctx.shade.skirt(s.pts, 2.2, 0.55, 0.058);
  ctx.pave(s.pts);
}

export function buildNeighbours(ctx: CampusContext): void {
  const chunkOf = (pts: readonly P2[]): ChunkId => {
    const { x0, x1, z0, z1 } = bounds(pts);
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    if (cz > 21) return 'neighboursSouth';
    return cx > 40 ? 'neighboursEast' : 'neighboursNorth';
  };
  for (const s of [...HOSTEL_BLOCKS, ...NORTH_HOSTEL_BLOCKS, ...OTHER_BLOCKS]) block(ctx.chunks[chunkOf(s.pts)], ctx, s);

  for (const [x, z, w, d, h] of BLUE_SHEDS) {
    const pts: P2[] = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
    const b = ctx.chunks[x > 40 ? 'neighboursEast' : 'neighboursNorth'];
    b.mat(SURF.RIBBED, '#d8d9d6').walls(pts, 0, h);
    const rise = Math.min(w, d) * 0.16;
    const [hx, hz] = [w / 2 + 0.4, d / 2 + 0.4];
    b.mat(SURF.RIBBED, '#3c79ad');
    b.push(x, h, z, d > w ? 0 : Math.PI / 2);
    const [sx, sz] = d > w ? [hx, hz] : [hz, hx];
    b.quad([0, rise, sz], [sx, 0, sz], [sx, 0, -sz], [0, rise, -sz]);
    b.quad([-sx, 0, sz], [0, rise, sz], [0, rise, -sz], [-sx, 0, -sz]);
    b.mat(SURF.RIBBED, '#d8d9d6');
    for (const k of [1, -1]) {
      const i = b.vert([-k * sx, 0, k * (sz - 0.4)], [0, 0, k], 0, 0);
      b.vert([k * sx, 0, k * (sz - 0.4)], [0, 0, k], 2 * sx, 0);
      b.vert([0, rise, k * (sz - 0.4)], [0, 0, k], sx, rise);
      b.tri(i, i + 1, i + 2);
    }
    b.pop();
    ctx.colliders.prism('building', pts, 0, h + rise);
    ctx.shade.skirt(pts, 1.4, 0.5, 0.058);
    ctx.pave(pts);
  }
}
