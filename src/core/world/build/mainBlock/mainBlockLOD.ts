import * as THREE from 'three';
import { GeoBuilder, SURF, pointInPolygon, type P2, type P3 } from '../../geo';
import {
  A_WALLS, COLUMNS, C_REAR, C_WALLS, HALO_METRES, LAYOUT, OUTLINE, PROW, ROOF_ROOM_OUTLINES, ROOF_Y, STACK_S, TOWER_FRONT, TOWER_TURN, TURRETS, WALL_LINE, WALL_TOP, Y8, YELLOW_S,
  curveAt, dist, floorY, frontBay, offWall, toCampus, units,
} from './footprint';
import { RED } from './backGate';
import { RAISED_TOP } from './facade';
import { PAINT, pushSite, sheet, type BlockPart } from './kit';
import { solarPanel, solarRows } from './roof';
import { EYE } from './mainBlockOverrides';
import { LEVELS, canopyRim } from './tower';

/**
 * The block's three distances (spec, section 6: near under 60 m, mid to 150 m, far beyond), measured to its nearest wall. Smooth comes down
 * sooner. `GAP` keeps a camera that rests on a line from flickering between two of them.
 * - near: every triangle and every repeated part
 * - mid: the same mesh drawn without its first triangles (`fine`), and without rails and brackets (Smooth also without the pergola's slats)
 * - far: a massing of a few hundred triangles in place of both, its storeys drawn by the shader
 */
export type BlockLevel = 'near' | 'mid' | 'far';
export const BLOCK_REACH = {
  full: { near: units(60), far: units(150) },
  fast: { near: units(26), far: units(110) },
} as const;
const GAP = units(10);
/** A survey picture from far away wants the block itself, not its far massing (`?survey=`, with `&lod=mid|far|auto`) */
export const blockLod: { force: BlockLevel | null } = { force: null };

export interface MainBlockGeometry {
  /** the fine detail (`fineCount` indices), then walls, glass, tower and roofs (`coreCount`), then the lobby's shell (`shellCount`) */
  near: THREE.BufferGeometry;
  fineCount: number;
  coreCount: number;
  shellCount: number;
  /** how much of the `lobby` chunk is the room itself; the rest only its mirror image shows */
  roomCount: number;
  /** the far massing (`farCount` indices), then the rest of the campus as plain boxes, for the views from down the avenue (build/skyline.ts) */
  far: THREE.BufferGeometry;
  farCount: number;
  /** unit boxes, the parts that stay longest first */
  parts: readonly BlockPart[];
}

const EDGE = OUTLINE.map(toCampus);
/** How far a camera is from the block: 0 over its roofs, else to its nearest wall, with whatever it is above the parapet */
export function blockDistance(x: number, y: number, z: number): number {
  let flat = 0;
  if (!pointInPolygon(x, z, EDGE)) {
    flat = Infinity;
    EDGE.forEach((a, i) => {
      const e = EDGE[(i + 1) % EDGE.length];
      const [dx, dz] = [e[0] - a[0], e[1] - a[1]];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      flat = Math.min(flat, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    });
  }
  return Math.hypot(flat, Math.max(0, y - units(WALL_TOP)));
}

export function blockLevel(d: number, was: BlockLevel, reach: { near: number; far: number }): BlockLevel {
  if (d < reach.near + (was === 'near' ? GAP : 0)) return 'near';
  return d > reach.far - (was === 'far' ? GAP : 0) ? 'far' : 'mid';
}

export const partCount = (parts: readonly BlockPart[], level: BlockLevel, high: boolean): number =>
  level === 'far' ? 0 : level === 'near' ? parts.length : parts.filter((p) => p.tier <= (high ? 1 : 0)).length;

/** Which stretch of `near`'s index is drawn: the fine detail only close up, the lobby's shell unless the whole room is there in its place */
export function blockRange(g: Pick<MainBlockGeometry, 'fineCount' | 'coreCount' | 'shellCount'>, level: BlockLevel, room: boolean): [start: number, count: number] {
  const start = level === 'near' ? 0 : g.fineCount;
  return [start, g.fineCount + g.coreCount + (room ? 0 : g.shellCount) - start];
}

/** The repeated parts as one instanced mesh: one draw call for every ledge, beam, slat, post, rail and leg of the block */
export function createParts(parts: readonly BlockPart[], material: THREE.Material): THREE.InstancedMesh {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.deleteAttribute('uv');
  // baked: undersides darker, and a little shade on the upright faces
  const n = box.attributes.normal;
  const shade = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) shade.fill(n.getY(i) < -0.5 ? 0.74 : n.getY(i) > 0.5 ? 1 : 0.96, i * 3, i * 3 + 3);
  box.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const mesh = new THREE.InstancedMesh(box, material, parts.length);
  const c = new THREE.Color();
  parts.forEach((p, i) => {
    mesh.setMatrixAt(i, p.matrix);
    mesh.setColorAt(i, c.set(p.colour));
  });
  mesh.computeBoundingSphere();
  return mesh;
}

/** The same boxes as plain triangles, positions only, for the shared shadow caster */
export function partsCaster(parts: readonly BlockPart[]): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const P = box.attributes.position;
  const pos = new Float32Array(parts.length * P.count * 3);
  const idx: number[] = [];
  const v = new THREE.Vector3();
  parts.forEach((p, k) => {
    for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(p.matrix).toArray(pos, (k * P.count + i) * 3);
    for (const i of box.index!.array) idx.push(k * P.count + i);
  });
  box.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** The far massing: the same plan and heights from the same JSON, its windows drawn by the neighbours' façade shader */
export function buildMassing(): GeoBuilder {
  const b = new GeoBuilder();
  pushSite(b);
  // the shader's storey is 2.75 units high: v is stretched a hair so that ours fall on it
  const v = (y: number) => ((y - LAYOUT.levels.plinthY) / LAYOUT.levels.floorToFloor) * 2.75;
  const accent = (hex: string) => parseInt(hex.slice(1), 16);
  const wall = (a: P2, e: P2, y0: number, y1: number) => {
    const u = Math.max(1, Math.round(units(dist(a, e)) / 3.1)) * 3.1;
    b.mat(SURF.FACADE, PAINT.white, accent(PAINT.white)).quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]], [[0, v(y0)], [u, v(y0)], [u, v(y1)], [0, v(y1)]]);
  };
  const plain = (a: P2, e: P2, y0: number, y1: number, colour: string) => b.mat(SURF.PAINT, colour).quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]]);
  const roofLine = floorY(5) - 0.2;
  for (let i = 0; i < WALL_LINE.length - 1; i++) {
    const [a, e] = [WALL_LINE[i], WALL_LINE[i + 1]];
    if (dist(a, e) > 5) wall(a, e, 0, roofLine);
    else plain(a, e, 0, roofLine, PAINT.white);
    plain(a, e, roofLine, WALL_TOP, PAINT.white);
  }
  /** A pilaster or pier standing out of a wall between s0 and s1 */
  const strip = (a: P2, e: P2, s0: number, s1: number, proud: number, colour: string, y0 = 0, y1 = WALL_TOP) => {
    const [p, q, r, t] = [offWall(a, e, s0, 0), offWall(a, e, s0, proud), offWall(a, e, s1, proud), offWall(a, e, s1, 0)];
    plain(p, q, y0, y1, colour);
    plain(q, r, y0, y1, colour);
    plain(r, t, y0, y1, colour);
    b.quad([q[0], y1, q[1]], [r[0], y1, r[1]], [t[0], y1, t[1]], [p[0], y1, p[1]]);
  };
  const F = LAYOUT.facades.C_curved_east;
  for (const s of YELLOW_S) strip(curveAt(s - 0.6), curveAt(s + 0.6), 0, F.pilasterWidth, F.pilasterProjection, PAINT.yellow);
  strip(offWall(Y8, curveAt(YELLOW_S[6]), 0.6, 0), Y8, 0, 1.2, -F.pilasterProjection, PAINT.yellow);
  strip(C_WALLS.greyReturn.a, C_WALLS.greyReturn.e, 0, dist(C_WALLS.greyReturn.a, C_WALLS.greyReturn.e), 0.05, PAINT.grey);
  strip(curveAt(STACK_S - 1.7), curveAt(STACK_S + 1.7), 0, 3.4, LAYOUT.maroonStack.projectionAtTop, PAINT.maroon, LAYOUT.maroonStack.bottomY, LAYOUT.maroonStack.topY);
  // round the back: the red tower over the back gate, and the shaft beside it
  const R = EYE.backGate;
  strip(C_REAR.long.a, C_REAR.long.e, R.s, R.s + R.width, R.depth, RED, R.foot, R.top);
  strip(C_REAR.long.a, C_REAR.long.e, EYE.shaft.s, EYE.shaft.s + EYE.shaft.width, EYE.shaft.proud, PAINT.white);
  for (const [w, seq] of [[A_WALLS.outer, LAYOUT.facades.A_courtyard_outer.sequence], [A_WALLS.end, LAYOUT.facades.A_end_southeast.sequence]] as const) {
    let s = 0;
    for (const [kind, width] of seq as Array<[string, number]>) {
      if (kind === 'yellow') strip(w.a, w.e, s, s + width, s === 0 && w === A_WALLS.outer ? 0.05 : F.pilasterProjection, PAINT.yellow);
      if (kind === 'greyPier') strip(w.a, w.e, s, s + width, 0.2, PAINT.grey);
      s += width;
    }
  }
  b.mat(SURF.PAINT, PAINT.maroon).walls(PROW, 0, LAYOUT.maroonProw.topY).poly(PROW, LAYOUT.maroonProw.topY);

  // Roofs
  b.mat(SURF.PAINT, PAINT.screed).poly(OUTLINE, ROOF_Y + 0.6);
  // paler than a panel's own glass: from this far they mirror the sky
  b.mat(SURF.PAINT, '#4b5a74');
  for (const row of solarRows()) b.quad(...solarPanel(row));
  b.mat(SURF.PAINT, PAINT.white);
  for (const { pts, h } of ROOF_ROOM_OUTLINES) b.prism(pts, ROOF_Y, ROOF_Y + h);
  const { a: ia, e: ie } = A_WALLS.inner;
  const l = dist(ia, ie);
  b.prism([offWall(ia, ie, l - 3.7, 0), ie, offWall(ia, ie, l, -4.5), offWall(ia, ie, l - 3.7, -4.5)], WALL_TOP, RAISED_TOP);
  b.prism([[-1, -9.4], [-5, -9.4], [-5, -5.4], [-1, -5.4]], ROOF_Y, 27);
  for (const t of TURRETS) b.cyl(t.p[0], 0, t.p[1], t.r, t.r, t.top, 10);
  // Pergola and C's roof frame, as their long lines
  const P = LAYOUT.pergolaA;
  const mid = (P.undersideY + P.topY) / 2;
  const beam = (p: P2, q: P2, y0 = mid, y1 = mid, size = 0.6) => b.bar([p[0], y0, p[1]], [q[0], y1, q[1]], size * 1.2);
  b.mat(SURF.PAINT, PAINT.pergola);
  for (const [w, from] of [[A_WALLS.outer, 0], [A_WALLS.end, dist(A_WALLS.end.a, A_WALLS.end.e) - P.wrapsEndFace]] as const) {
    const len = dist(w.a, w.e);
    for (const d of [0, -P.depth]) beam(offWall(w.a, w.e, from, d), offWall(w.a, w.e, len, d));
    for (let s = from; s <= len; s += P.postSpacing * 2) { const p = offWall(w.a, w.e, s, 0); b.bar([p[0], WALL_TOP, p[1]], [p[0], mid, p[1]], 0.6); }
  }
  const LV = LAYOUT.levels;
  const [h0, h1] = [EYE.arch.s - EYE.arch.half + 0.2, EYE.arch.s + EYE.arch.half - 0.2];
  beam(curveAt(0), curveAt(h0), LV.pergolaC_beamY_at_Y1, LV.pergolaC_beamY_at_Y1 - 0.4, 0.45);
  beam(curveAt(h1), curveAt(YELLOW_S[5]), LV.pergolaC_beamY_at_Y1 - 0.3, LV.pergolaC_beamY_at_Y7 - 0.8, 0.45);
  beam(curveAt(YELLOW_S[5]), curveAt(YELLOW_S[6]), LV.pergolaC_beamY_at_Y7 - 0.8, LV.pergolaC_beamY_at_Y7 - 0.2, 0.45);
  for (const i of [0, 1, 3, 4, 5, 6]) { const p = curveAt(YELLOW_S[i]); b.bar([p[0], WALL_TOP, p[1]], [p[0], LV.pergolaC_beamY_at_Y1 + (i > 2 ? (i - 3) * 0.6 : -0.2), p[1]], 0.45); }
  const [aa, ae] = [curveAt(h0), curveAt(h1)];
  const hoop: P3[] = [[aa[0], WALL_TOP, aa[1]]];
  for (let i = 0; i <= 6; i++) {
    const t = (1 - Math.cos((i / 6) * Math.PI)) / 2;
    hoop.push([aa[0] + (ae[0] - aa[0]) * t, LV.pergolaC_archTopY - 2.1 + Math.sin((i / 6) * Math.PI) * 1.9, aa[1] + (ae[1] - aa[1]) * t]);
  }
  hoop.push([ae[0], WALL_TOP, ae[1]]);
  for (let i = 0; i < hoop.length - 1; i++) b.bar(hoop[i], hoop[i + 1], 0.6);

  // The tower
  b.push(0, 0, 0, TOWER_TURN);
  const T = LAYOUT.tower;
  const line = [...TOWER_FRONT.left.slice(0, 2), ...frontBay(T.drumRadius, 4), ...TOWER_FRONT.right.slice(1)];
  const cuts = [T.canopy.undersideY, ...LEVELS.flatMap((lv) => [...lv.y]), T.glassRangesY.L6[0]];
  for (let i = 0; i < cuts.length - 1; i++) {
    if (i % 2 === 0) b.mat(SURF.PAINT, PAINT.maroon);
    else b.mat(SURF.CURTAIN, PAINT.glassDark, i);
    sheet(b, line, cuts[i], cuts[i + 1], { v: [0, 2.74], pitch: 0.92 });
  }
  b.mat(SURF.PAINT, '#2a2320');
  sheet(b, line, 0, T.canopy.undersideY);
  // white at the back, where it stands out of the roofs
  const rear: P2[] = [line[line.length - 1], [6, -4], [-6, -4], line[0]];
  b.mat(SURF.PAINT, PAINT.white).poly([...line, [6, -4], [-6, -4]], T.glassRangesY.L6[0]);
  sheet(b, rear, ROOF_Y, T.glassRangesY.L6[0]);
  const top = LAYOUT.levels.towerDiscTopY;
  b.mat(SURF.CURTAIN, '#6d93ab', 77).cyl(0, T.glassRangesY.L6[0], 0, 4.9, 4.9, top - T.discThickness - T.glassRangesY.L6[0], 12, { top: false });
  b.mat(SURF.PAINT, PAINT.maroon).cyl(0, top - T.discThickness, 0, T.discRadius, T.discRadius, T.discThickness, 18, { bottom: true });
  b.mat(SURF.PAINT, '#d9d4cd').ring(0, 0, 0, T.discRadius - 0.28, top + 0.02, 18);
  for (const [x, z] of COLUMNS) b.cyl(x, 0, z, T.columnRadius, T.columnRadius, top - T.discThickness, 6, { top: false });
  b.mat(SURF.PAINT, PAINT.steel).ring(0, 0, T.haloRingRadius - 0.2, T.haloRingRadius + 0.1, HALO_METRES, 24);
  const rim = canopyRim(0, 12);
  b.mat(SURF.PAINT, PAINT.canopy);
  sheet(b, rim, T.canopy.undersideY, T.canopy.topY);
  b.poly([...rim, [9, -0.3], [-6.6, 0.8]], T.canopy.topY);
  b.pop();
  b.pop();
  return b;
}
