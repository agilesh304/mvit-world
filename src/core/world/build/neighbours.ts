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

/** Upright disc or arch segment facing +Z, with UVs in metres */
function disc(b: GeoBuilder, x: number, y: number, z: number, r: number, seg: number, a0 = 0, a1 = Math.PI * 2): void {
  const c = b.vert([x, y, z], [0, 0, 1], x, y);
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg;
    const k = b.vert([x + Math.cos(a) * r, y + Math.sin(a) * r, z], [0, 0, 1], x + Math.cos(a) * r, y + Math.sin(a) * r);
    if (i > 0) b.tri(c, k - 1, k);
  }
}

/** Local frame of a block's west front: +X runs north to south along the wall, +Z points at the campus */
function westFront(b: GeoBuilder, s: BuildingSpec, draw: (half: number, h: number) => void): void {
  const { x0, z0, z1 } = bounds(s.pts);
  b.push(x0, 0, (z0 + z1) / 2, -Math.PI / 2);
  draw((z1 - z0) / 2, s.floors * FLOOR_H);
  b.pop();
}

/** Twin stair towers with blue glass, stepped grey crown and the round lattice emblem (auditorium clip, July 2026 stills) */
function twinTowerFront(b: GeoBuilder, s: BuildingSpec): void {
  westFront(b, s, (half, h) => {
    const BLUE = '#1f62b4';
    for (const k of [-1, 1]) {
      const x = k * (half - 2);
      b.mat(SURF.PLASTER, '#f4eedd').box(x, 0, 0.25, 4.6, h + 1.5, 0.5, { back: false, top: false });
      b.mat(SURF.GLOSS, BLUE).quad([x - 0.8, 3.2, 0.53], [x + 0.8, 3.2, 0.53], [x + 0.8, h - 1.1, 0.53], [x - 0.8, h - 1.1, 0.53]);
      disc(b, x, h + 0.25, 0.53, 0.78, 12);
    }
    // Rust-red sunshade over every storey
    b.mat(SURF.PAINT, '#a8513c');
    for (let f = 0; f < s.floors; f++) b.box(0, f * FLOOR_H + 2.06, 0.3, (half - 4.5) * 2, 0.12, 0.6, { back: false, left: false, right: false, bottom: true });
    // Grey entrance bay
    b.mat(SURF.PLASTER, '#b9c0c2').box(0, 0, 0.6, 3.4, FLOOR_H * 2.4, 1.2, { back: false });
    b.mat(SURF.PAINT, '#1f2426').quad([-1.1, 0, 1.22], [1.1, 0, 1.22], [1.1, 2.3, 1.22], [-1.1, 2.3, 1.22]);
    // Crown: merlons stepping up to a shallow gable
    b.mat(SURF.PLASTER, '#aeb6b8');
    const panel = (x0: number, x1: number, y0: number, y1: number) => {
      b.quad([x0, h - 0.4, 0.36], [x1, h - 0.4, 0.36], [x1, h + y1, 0.36], [x0, h + y0, 0.36]);
      b.quad([x1, h, -0.1], [x0, h, -0.1], [x0, h + y0, -0.1], [x1, h + y1, -0.1]);
      b.quad([x0, h + y0, 0.36], [x1, h + y1, 0.36], [x1, h + y1, -0.1], [x0, h + y0, -0.1]);
    };
    panel(-8.2, -6.2, 1.5, 1.6);
    panel(-5.7, 0, 1.9, 2.9);
    panel(0, 5.7, 2.9, 1.9);
    panel(6.2, 8.2, 1.6, 1.5);
    // Emblem: white ring, lattice and mast
    const [ey, R] = [h + 2.75, 1.5];
    b.mat(SURF.PAINT, '#f6f6f2');
    for (let i = 0; i < 16; i++) {
      const p = (r: number, n: number): [number, number, number] => [Math.cos((n / 16) * Math.PI * 2) * r, ey + Math.sin((n / 16) * Math.PI * 2) * r, 0.5];
      b.quad(p(R - 0.14, i), p(R, i), p(R, i + 1), p(R - 0.14, i + 1));
    }
    for (const t of [-0.8, -0.27, 0.27, 0.8]) {
      const c = Math.sqrt(R * R - t * t);
      b.quad([t - 0.05, ey - c, 0.5], [t + 0.05, ey - c, 0.5], [t + 0.05, ey + c, 0.5], [t - 0.05, ey + c, 0.5]);
      b.quad([-c, ey + t - 0.05, 0.5], [c, ey + t - 0.05, 0.5], [c, ey + t + 0.05, 0.5], [-c, ey + t + 0.05, 0.5]);
    }
    b.mat(SURF.PAINT, '#59666c').bar([0, ey - R - 0.9, 0.52], [0, ey + R + 0.9, 0.52], 0.12, 4);
  });
}

/** Yellow end pavilions, terracotta eaves, and a hipped centre with a tall arch of blue glass */
function archedGlassFront(b: GeoBuilder, s: BuildingSpec): void {
  westFront(b, s, (half, h) => {
    const YELLOW = '#ecc44c';
    const CLAY = '#b06650';
    const arch = (x: number, y0: number, spring: number, r: number, z: number, seg: number) => {
      b.quad([x - r, y0, z], [x + r, y0, z], [x + r, spring, z], [x - r, spring, z], [[x - r, y0], [x + r, y0], [x + r, spring], [x - r, spring]]);
      disc(b, x, spring, z, r, seg, 0, Math.PI);
    };
    for (const k of [-1, 1]) {
      const x = k * (half - 4.2);
      b.mat(SURF.PLASTER, YELLOW).box(x, 0, 0.7, 8.4, h + 0.9, 1.4, { back: false });
      b.mat(SURF.GLOSS, '#33424a');
      for (const dx of [-2.3, 2.3]) for (const f of [0, 1, 2]) arch(x + dx, f * FLOOR_H + 0.8, f * FLOOR_H + 1.6, 0.62, 1.43, 5);
      // Clay-tiled eaves between the pavilions and the centre
      const [a, e] = k < 0 ? [-half + 8.4, -6.6] : [6.6, half - 8.4];
      b.mat(SURF.ROOF, CLAY).quad([a, h - 0.2, 1.5], [e, h - 0.2, 1.5], [e, h + 1.1, -0.2], [a, h + 1.1, -0.2]);
    }
    b.mat(SURF.PLASTER, '#ead8b6').box(0, 0, 1.1, 13.2, h + 1.6, 2.2, { back: false, top: false });
    b.box(0, h, -5, 13.2, 1.6, 10, { front: false, top: false });
    b.mat(SURF.ROOF, CLAY).hipRoof(0, h + 1.6, -3.9, 14.8, 13.6, 3.4);
    b.mat(SURF.PLASTER, '#f6edd8');
    arch(0, 0, 5.6, 3.7, 2.22, 12);
    b.mat(SURF.CURTAIN, '#ffffff', 55);
    arch(0, 0.2, 5.6, 3.3, 2.25, 12);
  });
}

/** North face: a tall strip of dark blue glass in a rose tower, and a white portico over the doors. +X runs west to east along the wall, +Z points at the park */
function roseGlassFront(b: GeoBuilder, ctx: CampusContext, s: BuildingSpec): void {
  const { x0, x1, z0 } = bounds(s.pts);
  const h = s.floors * FLOOR_H;
  const mid = (x0 + x1) / 2;
  // The tower: a rose-coloured fin that stands 0.7 proud, with the glass strip set into its face
  const tx = x0 + (x1 - x0) * 0.72;
  b.mat(SURF.PLASTER, '#d6a79b').box(tx, 0, z0 - 0.35, 3.6, h + 1.2, 0.7, { back: false });
  b.mat(SURF.GLOSS, '#1b3a63').quad([tx + 1.0, 1.0, z0 - 0.72], [tx - 1.0, 1.0, z0 - 0.72], [tx - 1.0, h + 0.4, z0 - 0.72], [tx + 1.0, h + 0.4, z0 - 0.72]);
  ctx.colliders.box('building', tx, z0 - 0.35, 3.6, 0.7, 0, h + 1.2);
  // The portico: a white slab on four slim columns, over the doors
  const [px, pz, pw, pd] = [mid - 2, z0 - 1.5, 7.2, 3.0];
  b.mat(SURF.PLASTER, '#f6f3ea').box(px, 3.3, pz, pw, 0.3, pd, { bottom: true });
  for (const dx of [-pw / 2 + 0.5, pw / 2 - 0.5]) for (const dz of [-pd / 2 + 0.35, pd / 2 - 0.35]) {
    b.cyl(px + dx, 0, pz + dz, 0.22, 0.22, 3.3, 8, { top: false });
    ctx.colliders.cyl('prop', px + dx, pz + dz, 0.22, 0, 3.4, 6);
  }
  b.mat(SURF.PLASTER, '#cfc8bb').box(px, 0, pz, pw - 0.4, 0.12, pd - 0.3);
  b.mat(SURF.PAINT, '#1f2426').quad([px - 1.4, 0.12, z0 + 0.02], [px + 1.4, 0.12, z0 + 0.02], [px + 1.4, 2.5, z0 + 0.02], [px - 1.4, 2.5, z0 + 0.02]);
}

/** A plain block from its footprint: windows drawn by the shader, a parapet, a roof with its stair head, its collider and its shade */
export function buildBlock(b: GeoBuilder, ctx: CampusContext, s: BuildingSpec): void {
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
  if (s.landmark === 'twinTower') twinTowerFront(b, s);
  if (s.landmark === 'roseGlass') ctx.later(() => roseGlassFront(b, ctx, s));
  if (s.landmark === 'archedGlass') {
    archedGlassFront(b, s);
    // The yellow end pavilions and the arched centre stand proud of the footprint, and the walk to the sports ground passes them
    const half = (z1 - z0) / 2;
    ctx.later(() => {
      for (const k of [-1, 1]) ctx.colliders.box('building', x0 - 0.7, cz + k * (half - 4.2), 1.4, 8.4, 0, h + 0.9);
      ctx.colliders.box('building', x0 - 1.1, cz, 2.2, 13.2, 0, h + 1.6);
    });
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
  for (const s of [...HOSTEL_BLOCKS, ...NORTH_HOSTEL_BLOCKS, ...OTHER_BLOCKS]) buildBlock(ctx.chunks[chunkOf(s.pts)], ctx, s);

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
