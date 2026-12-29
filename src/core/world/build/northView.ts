import { SURF, type GeoBuilder, type P2 } from '../geo';
import { FLOOR_H, type BuildingSpec } from '../layout';
import type { CampusContext } from './context';
import { buildBlock } from './neighbours';

/**
 * What the Main Block's back balconies look out on to the north (the user's four clips of December 2026: over the auditorium, over the pond): the college
 * building still going up behind the auditorium, bare concrete on its columns with half its block walls; and past the campus wall the long blue block
 * with a grey one beside it that has no paint yet. All of it is `later` (it moves no tree) and goes into the north hostels' mesh: no draw call.
 */
export const SHELL_SITE = { x0: 30.5, x1: 45.5, z0: -122.5, z1: -106 } as const;
/** Past the north wall, where nobody walks */
export const NORTH_BLOCKS: BuildingSpec[] = [
  { id: 'north-blue', pts: [[-34, -174], [-22, -174], [-22, -168], [-6, -168], [-6, -157.5], [-34, -157.5]], floors: 5, wall: '#5f9db4', accent: '#e4eef0', roof: '#8fa3aa' },
  { id: 'north-grey', pts: [[-4, -172], [18, -172], [18, -158], [-4, -158]], floors: 4, wall: '#b3b1aa', accent: '#7c7a75', roof: '#a19f98' },
];

const RAW = '#a9a69d';
const RAW_DARK = '#8f8c84';
const BLOCKWORK = '#b9b4a8';
const STOREY = 3.1;

function concreteShell(b: GeoBuilder, ctx: CampusContext): void {
  const { x0, x1, z0, z1 } = SHELL_SITE;
  const [cx, cz, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
  // red earth thrown up round it, a heap of gravel, and its raft
  b.mat(SURF.EARTH, '#b98a5c').poly([[x0 - 3, z0 - 2], [x1 + 0.6, z0 - 1.6], [x1 + 0.8, z1 + 1], [x0 + 5, z1 + 2.2], [x0 - 2.4, z1 + 1]], 0.05);
  b.mat(SURF.CONCRETE, RAW_DARK).box(cx, 0, cz, w, 0.35, d);
  // dark inside, under the first slab
  b.mat(SURF.PAINT, '#3c3b38').box(cx, 0.35, cz, w - 5, STOREY - 0.4, d - 5, { top: false });
  b.mat(SURF.CONCRETE, RAW).box(cx, STOREY, cz, w + 0.8, 0.3, d + 0.8, { bottom: true });
  const cols = (n: number, a: number, c: number) => Array.from({ length: n }, (_, i) => a + ((c - a) * i) / (n - 1));
  const [xs, zs] = [cols(5, x0 + 0.3, x1 - 0.3), cols(5, z0 + 0.3, z1 - 0.3)];
  const top = STOREY * 2 + 0.2;
  const edge = (i: number, k: number) => i === 0 || k === 0 || i === 4 || k === 4;
  xs.forEach((x, i) => zs.forEach((z, k) => {
    if (!edge(i, k)) return;
    b.box(x, 0.35, z, 0.42, STOREY - 0.35, 0.42, { top: false });
    b.box(x, STOREY + 0.3, z, 0.38, top - STOREY - 0.3, 0.38, { top: false });
  }));
  // the ring of beams the columns carry, open to the sky, and the rods sticking out of their heads
  for (const x of [xs[0], xs[4]]) b.box(x, top, cz, 0.42, 0.42, d - 0.2, { bottom: true });
  for (const z of [zs[0], zs[4]]) b.box(cx, top, z, w - 0.2, 0.42, 0.42, { bottom: true });
  b.box(cx, top, zs[2], w - 0.6, 0.36, 0.34, { bottom: true });
  b.mat(SURF.PAINT, '#7a4a35');
  for (const x of xs) for (const s of [-0.1, 0.1]) b.bar([x + s, top + 0.4, zs[4]], [x + s, top + 1.05, zs[4]], 0.04, 3);
  // block walls: some bays filled below, a course or two begun above
  b.mat(SURF.CONCRETE, BLOCKWORK);
  for (const [i, h] of [[0, 2.7], [1, 1.2], [3, 2.7]] as const) b.box((xs[i] + xs[i + 1]) / 2, 0.35, z1 - 0.3, xs[1] - xs[0] - 0.4, h, 0.22);
  for (const [k, h] of [[0, 2.7], [1, 2.7], [2, 0.9]] as const) b.box(x0 + 0.3, 0.35, (zs[k] + zs[k + 1]) / 2, 0.22, h, zs[1] - zs[0] - 0.4);
  for (const [i, h] of [[0, 1.1], [1, 2.1], [2, 0.7]] as const) b.box((xs[i] + xs[i + 1]) / 2, STOREY + 0.3, z1 - 0.3, xs[1] - xs[0] - 0.4, h, 0.22);
  b.box(x0 + 0.3, STOREY + 0.3, (zs[2] + zs[3]) / 2, 0.22, 1.6, zs[1] - zs[0] - 0.4);
  // the stair tower at the corner by the auditorium, a slab over its open top
  const [tx, tz] = [x1 - 2, z1 - 2.2];
  b.mat(SURF.CONCRETE, BLOCKWORK).box(tx, 0.35, tz, 3.9, top + 1.4, 3.6, { top: false });
  b.mat(SURF.PAINT, '#4a4844').quad([tx - 1, top + 0.4, tz + 1.82], [tx + 1, top + 0.4, tz + 1.82], [tx + 1, top + 1.6, tz + 1.82], [tx - 1, top + 1.6, tz + 1.82]);
  b.mat(SURF.CONCRETE, RAW);
  for (const [sx, sz] of [[-1.7, -1.5], [1.7, -1.5], [-1.7, 1.5], [1.7, 1.5]]) b.box(tx + sx, top + 1.7, tz + sz, 0.32, 1.3, 0.32, { top: false });
  b.box(tx, top + 3, tz, 4.6, 0.28, 4.3, { bottom: true });
  // sand and gravel beside it
  b.mat(SURF.EARTH, '#c3a06c').lathe(x0 - 1.4, z1 - 5, [[1.5, 0], [0.9, 0.6], [0, 1]], 8);
  b.mat(SURF.CONCRETE, '#8b8d90').lathe(x0 - 1.3, z1 - 9, [[1.4, 0], [0.8, 0.5], [0, 0.85]], 8);

  const pts: P2[] = [[x0 - 0.4, z0 - 0.4], [x1 + 0.4, z0 - 0.4], [x1 + 0.4, z1 + 0.4], [x0 - 0.4, z1 + 0.4]];
  ctx.colliders.prism('building', pts, 0, top + 0.4);
  for (const z of [z1 - 5, z1 - 9]) ctx.colliders.box('prop', x0 - 1.4, z, 2.4, 2.4, 0, 0.9);
  ctx.shade.skirt(pts, 1.8, 0.5, 0.058);
  ctx.pave(pts);
}

export function buildNorthView(ctx: CampusContext): void {
  const b = ctx.chunks.neighboursNorth;
  ctx.later(() => {
    concreteShell(b, ctx);
    for (const s of NORTH_BLOCKS) buildBlock(b, ctx, s);
    // the blue block's front: darker ends without windows, white ledges over every storey, a sky-blue sheet over its lift head
    const h = 5 * FLOOR_H;
    b.mat(SURF.PLASTER, '#4d7f98').box(-31.5, 0, -157.35, 5.2, h + 0.9, 0.5, { back: false });
    b.box(-13.6, 0, -157.35, 3.4, h + 0.9, 0.5, { back: false });
    b.mat(SURF.PLASTER, '#e8eef0');
    for (let f = 1; f < 5; f++) b.box(-31.5, f * FLOOR_H - 0.2, -157.05, 5.3, 0.16, 0.24, { back: false, bottom: true });
    b.mat(SURF.RIBBED, '#3f9bd0').box(-25.4, h + 0.8, -160, 4.4, 1.7, 4);
  });
}
