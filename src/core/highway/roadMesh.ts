import type * as THREE from 'three';
import { GeoBuilder, SURF, type P2, type P3 } from '../world/geo';
import {
  BESIDE, BESIDE_HALF, BRIDGES, ENDS, FINISH, JUNCTION, LENGTH, OPENINGS, RAILS, ROAD, SERVICE, SHUT, SIDE_ROADS, SLIP, TEMPLE, TOWNS, BARRIERS, VILLAGE, along, at, barriered, heightAt, inTown, isOpen, nearRoad, offRoad, railOff, roadAt, sideLimit,
  type Road, type Spot,
} from './route';
import { inCampus } from './clear';
import { lane, wallFlowers } from './lane';
import { OVER, SMALL, overD } from './prints';
import { LAMPS, SIGNS, STONES, VILLAGE_BOARD } from './roadside';
import { MASTS, POLES, SHOPS_FROM, TOWN, type House } from './town';

/**
 * The highway as it is drawn, a piece (`CHUNK` long) at a time, on one material (materials.ts, `road`), after the owner's film of the real one: pale concrete
 * slabs, black and white kerbs, slanted stripes on the barriers and chequered ones on the parapets, green blinds, bushes between steel rails, lamps with two
 * arms, a village's shops and houses at the footpath's edge, hedges in the open country, the woods a field away. What a wheel meets is in roadGround.ts, on the
 * same numbers. `rich` false (Fast) leaves the small things out
 */
export const CHUNK = 160;
export const CHUNKS = Math.ceil(LENGTH / CHUNK);
const ROW = 10;
/** How far the tar shoulder reaches beside the slabs through a village */
const SHOULDER = 2.6;
/** Paint on a road that wheels have been over */
const WORN = '#c4c0b3';
const SLAB = '#a39c90';
const WHITE = '#efece2';
const EARTH = '#a39277';
const WALL = '#b7b2a6';
const LEAF = ['#3f6a2c', '#4b7632', '#37602a'] as const;
/** The campus draws its own roads as far as this from its middle (south/osmRoads.ts) */
const CAMPUS_ROADS = 326;
const _p: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
const pt = (s: number, d: number, y: number): P3 => {
  at(s, d, _p);
  return [_p.x, y, _p.z];
};
const gapAt = (s: number): number => at(s, 0, _p).gap;
const wave = (a: number): number => Math.sin(a * 1.7) * 0.5 + Math.sin(a * 0.61 + 1.3) * 0.5;

type On = number | ((s: number) => number);
const val = (v: On, s: number): number => (typeof v === 'number' ? v : v(s));
/** A flat strip from `d0` to `d1` (to the left), row by row; `u`: what is written there for the shader instead of how far off the middle it is */
function flat(b: GeoBuilder, rows: readonly number[], d0: On, d1: On, y0: On, y1: On = y0, u?: readonly [number, number]): void {
  let was = -1;
  for (const s of rows) {
    const [a, e] = [val(d0, s), val(d1, s)];
    const i = b.vert(pt(s, a, val(y0, s)), [0, 1, 0], u?.[0] ?? a, s);
    b.vert(pt(s, e, val(y1, s)), [0, 1, 0], u?.[1] ?? e, s);
    if (was >= 0) b.tri(was, i, i + 1).tri(was, i + 1, was + 1);
    was = i;
  }
}
/** An upright strip along `d`, seen from its left (`way` 1) or its right */
function upright(b: GeoBuilder, rows: readonly number[], d: On, y0: On, y1: On, way: 1 | -1): void {
  for (let i = 1; i < rows.length; i++) {
    const [s, e] = way > 0 ? [rows[i], rows[i - 1]] : [rows[i - 1], rows[i]];
    const [l0, l1] = [val(d, s), val(d, e)];
    const [h, k] = [val(y1, s) - val(y0, s), val(y1, e) - val(y0, e)];
    b.quad(pt(s, l0, val(y0, s)), pt(e, l1, val(y0, e)), pt(e, l1, val(y1, e)), pt(s, l0, val(y1, s)), [[s, 0], [e, 0], [e, k], [s, h]]);
  }
}
/** Slabs along a plain road, their joints counted from its middle */
function layRoad(b: GeoBuilder, path: readonly P2[], half: number, y: number): void {
  let [was, s] = [-1, 0];
  path.forEach(([x, z], i) => {
    const [p, n] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
    const [lx, lz] = [(n[1] - p[1]) / l, -(n[0] - p[0]) / l];
    if (i) s += Math.hypot(x - p[0], z - p[1]);
    const k = b.vert([x - lx * half, y, z - lz * half], [0, 1, 0], -half, s);
    b.vert([x + lx * half, y, z + lz * half], [0, 1, 0], half, s);
    if (was >= 0) b.tri(was, k, k + 1).tri(was, k + 1, was + 1);
    was = k;
  });
}
/** A line beside a plain road's middle, `off` to its left */
const beside2 = (path: readonly P2[], off: number): P2[] => path.map(([x, z], i) => {
  const [p, n] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
  const l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
  return [x + ((n[1] - p[1]) / l) * off, z - ((n[0] - p[0]) / l) * off];
});
/** An upright face along a line of points, seen from its left (`way` 1) or its right; u runs along it */
function face(b: GeoBuilder, path: readonly P2[], y0: number, y1: number, way: 1 | -1): void {
  let s = 0;
  for (let i = 1; i < path.length; i++) {
    const [p, q] = [path[i - 1], path[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [a, e, u, v] = way > 0 ? [q, p, s + l, s] : [p, q, s, s + l];
    b.quad([a[0], y0, a[1]], [e[0], y0, e[1]], [e[0], y1, e[1]], [a[0], y1, a[1]], [[u, 0], [v, 0], [v, y1 - y0], [u, y1 - y0]]);
    s += l;
  }
}

const TRIMS = ['#efe9da', '#a7584a', '#e9e3d2', '#5f7f8c', '#cfa45a'] as const;
/** One of the village's (town.ts), its front along +z of its own frame */
function house(b: GeoBuilder, h: House, rich: boolean): void {
  const [w, d] = [h.w / 2, h.deep / 2];
  const H = h.shed ? 2.35 : h.floors * 2.5;
  const y0 = -0.02;
  const wall = (a: P3, e: P3, seed: number) => {
    const long = Math.hypot(e[0] - a[0], e[2] - a[2]);
    b.mat(SURF.HOUSE, h.shed ? '#8b8d8c' : h.paint, seed).quad([a[0], y0, a[2]], [e[0], y0, e[2]], [e[0], H, e[2]], [a[0], H, a[2]], [[0, 0], [long, 0], [long, H], [0, H]]);
  };
  b.push(h.x, 0, h.z, h.yaw);
  wall([-w, 0, d], [w, 0, d], h.id * 4 + h.below);
  if (h.shed) b.mat(SURF.PAINT, '#7d8285');
  const side = (a: P3, e: P3) => (h.shed ? b.quad([a[0], 0, a[2]], [e[0], 0, e[2]], [e[0], H, e[2]], [a[0], H, a[2]]) : wall(a, e, h.id * 4 + 400));
  side([w, 0, d], [w, 0, -d]);
  side([-w, 0, -d], [-w, 0, d]);
  if (h.shed) {
    // a sheet of tin, falling to the back and out over the front
    b.mat(SURF.PAINT, h.awning ?? '#8d9296').quad([-w - 0.2, H + 0.42, d + 1.3], [w + 0.2, H + 0.42, d + 1.3], [w + 0.2, H, -d], [-w - 0.2, H, -d]);
    b.quad([w + 0.2, H + 0.4, d + 1.3], [-w - 0.2, H + 0.4, d + 1.3], [-w - 0.2, H - 0.02, -d], [w + 0.2, H - 0.02, -d]);
    b.mat(SURF.PAINT, '#6d6257');
    for (const e of [1, -1]) b.box(e * (w - 0.1), 0, d + 1.1, 0.1, H + 0.4, 0.1, { top: false });
    b.pop();
    return;
  }
  // the roof with its wall round it, a tank, and what juts out over the shop
  const top = H + 0.46;
  b.mat(SURF.PLASTER, TRIMS[h.id % TRIMS.length]);
  b.quad([-w - 0.05, H, d + 0.06], [w + 0.05, H, d + 0.06], [w + 0.05, top, d + 0.06], [-w - 0.05, top, d + 0.06]);
  b.quad([w + 0.05, H, d + 0.06], [w + 0.05, H, -d], [w + 0.05, top, -d], [w + 0.05, top, d + 0.06]).quad([-w - 0.05, H, -d], [-w - 0.05, H, d + 0.06], [-w - 0.05, top, d + 0.06], [-w - 0.05, top, -d]);
  b.mat(SURF.CONCRETE, '#a29a8b').quad([-w - 0.05, top - 0.01, d + 0.06], [w + 0.05, top - 0.01, d + 0.06], [w + 0.05, top - 0.01, -d], [-w - 0.05, top - 0.01, -d]);
  if (h.tank && rich) b.mat(SURF.PAINT, '#22252a').cyl(w * 0.4, top, -d * 0.35, 0.62, 0.56, 1.15, 8);
  if (h.awning) {
    b.mat(SURF.PAINT, h.awning).quad([-w + 0.1, 1.86, d + 1.7], [w - 0.1, 1.86, d + 1.7], [w - 0.1, 2.12, d + 0.02], [-w + 0.1, 2.12, d + 0.02]);
    b.mat(SURF.PAINT, '#7f8487').quad([w - 0.1, 1.84, d + 1.7], [-w + 0.1, 1.84, d + 1.7], [-w + 0.1, 2.1, d + 0.02], [w - 0.1, 2.1, d + 0.02]);
    if (rich) for (const e of [1, -1]) b.mat(SURF.PAINT, '#6d6257').box(e * (w - 0.2), 0, d + 1.6, 0.07, 1.86, 0.07, { top: false });
  } else if (h.floors > 1 && rich) {
    // a balcony along the first floor
    b.mat(SURF.PLASTER, TRIMS[(h.id + 2) % TRIMS.length]).box(0, 2.42, d + 0.55, h.w * 0.62, 0.12, 1.1, { bottom: true, back: false }).box(0, 2.54, d + 1.06, h.w * 0.62, 0.55, 0.07);
  }
  b.pop();
}
/** A mast of the telephone people: four legs, laced, red and white by turns */
function mast(b: GeoBuilder, x: number, z: number, high: number): void {
  b.push(x, 0, z);
  const n = 7;
  const at4 = (i: number): P3[] => {
    const [r, y] = [1.35 - (1.0 * i) / n, (high * i) / n];
    return [[r, y, r], [-r, y, r], [-r, y, -r], [r, y, -r]];
  };
  for (let i = 0; i < n; i++) {
    const [lo, hi] = [at4(i), at4(i + 1)];
    b.mat(SURF.PAINT, i % 2 ? '#e6e3da' : '#b8372c');
    for (let k = 0; k < 4; k++) {
      b.bar(lo[k], hi[k], 0.11, 3).bar(lo[k], hi[(k + 1) % 4], 0.06, 3);
    }
  }
  b.mat(SURF.PAINT, '#d9d9d4');
  for (const a of [0.3, 2.4, 4.5]) b.box(Math.cos(a) * 0.55, high - 2.4, Math.sin(a) * 0.55, 0.3, 1.7, 0.3, { bottom: true });
  b.pop();
}
function cow(b: GeoBuilder, x: number, z: number, yaw: number, tone: number): void {
  b.push(x, 0.18, z, yaw).mat(SURF.PAINT, tone < 0.4 ? '#a5673a' : tone < 0.75 ? '#e0d8c8' : '#5d4634');
  b.ellipsoid(0, 0.86, 0, 0.3, 0.34, 0.72, 7, 4).ellipsoid(0, 1.12, 0.92, 0.13, 0.15, 0.27, 6, 3).bar([0, 0.95, 0.55], [0, 1.12, 0.86], 0.26, 5);
  for (const e of [1, -1]) for (const f of [0.46, -0.46]) b.box(e * 0.17, 0, f, 0.11, 0.7, 0.13, { top: false });
  b.mat(SURF.PAINT, '#cfc6ae').bar([0.08, 1.24, 0.84], [0.2, 1.42, 0.86], 0.04, 3).bar([-0.08, 1.24, 0.84], [-0.2, 1.42, 0.86], 0.04, 3);
  b.pop();
}
/** A barricade of the kind that stands before a shut road: two striped boards on legs, across `yaw` */
function barricade(b: GeoBuilder, x: number, z: number, yaw: number, wide: number): void {
  b.push(x, 0, z, yaw);
  const n = Math.max(1, Math.round(wide / 2.3));
  for (let i = 0; i < n; i++) {
    const cx = (i - (n - 1) / 2) * 2.4;
    b.mat(SURF.PAINT, '#d8d4c8').box(cx - 0.95, 0, 0, 0.07, 1.02, 0.42).box(cx + 0.95, 0, 0, 0.07, 1.02, 0.42);
    for (const y of [0.42, 0.78]) for (let k = 0; k < 6; k++) b.mat(SURF.PAINT, k % 2 ? '#c23a2c' : '#efe9d9').box(cx - 0.9 + k * 0.36, y, 0, 0.36, 0.24, 0.06, { top: k % 2 === 0, left: k === 0, right: k === 5 });
  }
  b.pop();
}

const beside = BESIDE.map((path) => path.map((p) => ({ p, s: along(...p, { s: 0, d: 0 }).s })));
const crossings = SIDE_ROADS.map((r) => ({ ...r, on: r.path.map((p) => along(...p, { s: 0, d: 0 })) }));
/** Where a road goes through the hedge `d` off the middle at about `s` */
const crossed = (x: number, z: number, room: number): (typeof crossings)[number] | null => crossings.find((c) => nearRoad(c.path, x, z, c.half + room)) ?? null;

/** Piece `k` of it, from `k * CHUNK` on */
export function roadChunk(k: number, rich = true): THREE.BufferGeometry {
  const steps = chunkSteps(k, rich);
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}
/** The same a little at a time, so laying it ahead of a rider never costs a frame: whoever asks goes on with it as long as the frame has time (HighwayLayer.tsx) */
export function* chunkSteps(k: number, rich = true): Generator<void, THREE.BufferGeometry> {
  const b = new GeoBuilder();
  const [from, to] = [k * CHUNK, Math.min(LENGTH - 1, (k + 1) * CHUNK)];
  const inside = (s: number) => s > from && s < to;
  const cuts = [from, to, ...OPENINGS.flatMap((o) => [o.s - o.half, o.s + o.half]), SLIP.from, SLIP.to, ...RAILS.flatMap((r) => [r.from, r.to]), ...BRIDGES.flatMap((r) => [r.s - r.half, r.s + r.half]), ...TOWNS.flat(), ...BARRIERS.flat()];
  const rows = [...new Set([...Array.from({ length: Math.ceil((to - from) / ROW) }, (_, i) => from + i * ROW), ...cuts.filter((s) => s >= from && s <= to)])].sort((p, q) => p - q);
  /** the rows from `a` to `e`, cut there */
  const span = (a: number, e: number): number[] => (e <= from || a >= to ? [] : [Math.max(a, from), ...rows.filter((s) => s > a && s < e), Math.min(e, to)]);
  const runs = (keep: (s: number) => boolean): number[][] => {
    const out: number[][] = [];
    let run: number[] = [];
    for (let i = 1; i < rows.length; i++) {
      if (keep((rows[i - 1] + rows[i]) / 2)) run.length ? run.push(rows[i]) : run.push(rows[i - 1], rows[i]);
      else if (run.length) {
        out.push(run);
        run = [];
      }
    }
    if (run.length) out.push(run);
    return out;
  };
  const h = heightAt;
  const open = (s: number) => isOpen(s);
  const slip = (s: number) => s > SLIP.from && s < SLIP.to;
  /** level ground between the shops */
  const village = (s: number) => inTown(s) && h(s) < 0.05;
  const over = (s: number) => BRIDGES.some((q) => Math.abs(s - q.s) < q.half);

  // ---- the two carriageways and their paint
  for (const w of [1, -1] as const) {
    const lane = (d: number) => (s: number) => w * (gapAt(s) + d);
    const strip = (r: readonly number[], d0: number, d1: number, y: On, u?: readonly [number, number]) => flat(b, r, lane(w > 0 ? d0 : d1), lane(w > 0 ? d1 : d0), y, y, u);
    b.mat(SURF.EARTH, EARTH);
    for (const r of runs((s) => !village(s))) strip(r, ROAD.half - 0.05, ROAD.half + ROAD.rail + 0.3, (s) => h(s) + 0.02);
    // through a village a tar shoulder runs along the slabs, then rough grass, then a paved strip before the shops' footpath (materials.ts `shadeShoulder`)
    b.mat(SURF.SLAB, WHITE, 2);
    for (const r of runs(inTown)) {
      const out = (s: number) => w * (sideLimit(s, w) + 0.5);
      const wide = (s: number) => sideLimit(s, w) + 0.5 - gapAt(s) - ROAD.half - SHOULDER;
      const near = lane(ROAD.half + SHOULDER);
      const mid = w * wide((r[0] + r[r.length - 1]) / 2);
      // (over the campus's own field, which lies at 0)
      if (w > 0) flat(b, r, near, out, 0.009, 0.009, [20 - mid, 20]);
      else flat(b, r, out, near, 0.009, 0.009, [20, 20 + mid]);
    }
    for (const r of runs(village)) {
      if (w > 0) flat(b, r, lane(ROAD.half - 0.05), lane(ROAD.half + SHOULDER), (s) => h(s) + 0.022, 0.01, [0, SHOULDER]);
      else flat(b, r, lane(ROAD.half + SHOULDER), lane(ROAD.half - 0.05), 0.01, (s) => h(s) + 0.022, [SHOULDER, 0]);
    }
    b.mat(SURF.SLAB, SLAB);
    strip(rows, -ROAD.half, ROAD.half, (s) => h(s) + 0.035, [-ROAD.half, ROAD.half]);
    const line = (s: number) => h(s) + 0.047;
    b.mat(SURF.PAINT, WHITE);
    for (const r of runs((s) => !(w > 0 && slip(s)))) strip(r, ROAD.edge - 0.07, ROAD.edge + 0.07, line);
    for (const r of runs((s) => !open(s))) strip(r, -ROAD.edge - 0.07, -ROAD.edge + 0.07, line);
    for (let s = Math.ceil(from / 6) * 6; s + 2.4 < to; s += 6) strip([s, s + 2.4], -0.065, 0.065, line);
    // thin bars across it a little before each opening, for whoever comes that way
    if (rich) for (const o of OPENINGS) for (let i = 0; i < 5; i++) {
      const s = o.s - w * (o.half + 15 + i * 0.62);
      if (inside(s)) strip([s, s + 0.13], -ROAD.edge + 0.15, ROAD.edge - 0.15, line);
    }
    // a painted kerb along its outer edge in a village, low enough to roll over
    for (const r of runs((s) => inTown(s) && !(w > 0 && slip(s)) && h(s) < 0.3 && !RAILS.some((q) => q.side === w && s > q.from && s < q.to))) {
      b.mat(SURF.STRIPE, WHITE);
      upright(b, r, lane(ROAD.half + 0.12), (s) => h(s) + 0.02, (s) => h(s) + 0.1, w > 0 ? -1 : 1);
      strip(r, ROAD.half + 0.12, ROAD.half + 0.32, (s) => h(s) + 0.1);
    }

    yield;
    // ---- what is outside them: the foot of a climb runs out into the field, a higher one stands on a wall
    const side = (r: readonly number[], d0: number, d1: number, y0: On, y1: On) => flat(b, r, lane(w > 0 ? d0 : d1), lane(w > 0 ? d1 : d0), w > 0 ? y0 : y1, w > 0 ? y1 : y0);
    b.mat(SURF.EARTH, EARTH);
    const skirt = ROAD.half + ROAD.rail;
    for (const r of runs((s) => h(s) < 0.7 && !village(s))) side(r, skirt + 0.28, skirt + 2.5, (s) => h(s) + 0.02, 0.004);
    b.mat(SURF.CONCRETE, WALL);
    for (const r of runs((s) => h(s) > 0.45 && !over(s))) upright(b, r, lane(skirt + 0.3), -0.05, (s) => h(s) + 0.03, w);
    // the deck over the cross road
    for (const r of runs(over)) {
      upright(b, r, lane(skirt + 0.3), (s) => h(s) - 0.75, (s) => h(s) + 0.03, w);
    }
    yield;
    // ---- rails; where it is high, a parapet
    for (const q of RAILS) {
      if (q.side !== w) continue;
      const r = span(q.from, q.to);
      if (r.length < 2) continue;
      if (q.fence) {
        // what the yellow railing stands on (prints.ts)
        b.mat(SURF.STRIPE, WHITE);
        for (const [d, face2] of [[skirt - 0.14, w > 0 ? -1 : 1], [skirt + 0.14, w]] as const) upright(b, r, lane(d), 0, (s) => h(s) + 0.16, face2);
        b.mat(SURF.CONCRETE, '#bdb6a6');
        strip(r, skirt - 0.14, skirt + 0.14, (s) => h(s) + 0.16);
        continue;
      }
      const mid = (i: number) => h((r[i - 1] + r[i]) / 2) > 1;
      for (let i = 1; i < r.length; i++) {
        const two = [r[i - 1], r[i]];
        if (mid(i)) {
          b.mat(SURF.STRIPE, WHITE, 2);
          upright(b, two, lane(skirt - 0.1), h, (s) => h(s) + 0.72, w > 0 ? -1 : 1);
          upright(b, two, lane(skirt + 0.12), h, (s) => h(s) + 0.72, w);
          b.mat(SURF.CONCRETE, '#c9c3b4');
          strip(two, skirt - 0.1, skirt + 0.12, (s) => h(s) + 0.72);
          continue;
        }
        b.mat(SURF.PAINT, '#b4babc');
        for (const face of [1, -1] as const) {
          upright(b, two, lane(skirt - 0.02), (s) => h(s) + 0.44, (s) => h(s) + 0.6, face);
          upright(b, two, lane(skirt - 0.02), (s) => h(s) + 0.28, (s) => h(s) + 0.44, face);
        }
        b.mat(SURF.PAINT, '#8f9698');
        for (let s = Math.ceil(two[0] / 5) * 5; s < two[1]; s += 5) {
          const p = pt(s, lane(skirt + 0.1)(s), h(s) - 0.05);
          b.push(...p, _p.yaw).box(0, 0, 0, 0.12, 0.66, 0.1, { bottom: false }).pop();
        }
      }
    }
  }
  yield;
  // the hairpin's own tar
  if (span(SLIP.from, SLIP.to).length > 1) {
    b.mat(SURF.SLAB, SLAB);
    flat(b, span(SLIP.from, SLIP.to), (s) => gapAt(s) + ROAD.half - 0.1, (s) => Math.min(17, gapAt(s) + ROAD.half + 9.2), 0.03);
  }
  // ---- under each deck: its soffit, the two walls it rests on, and nobody rides through
  for (const q of BRIDGES) {
    if (q.s < from || q.s >= to) continue;
    const edge = railOff(gapAt(q.s)) + 0.3;
    const ends = [q.s - q.half, q.s + q.half];
    const y = h(q.s) - 0.75;
    b.mat(SURF.CONCRETE, '#8f8b81').quad(pt(ends[0], edge, y), pt(ends[1], edge, y), pt(ends[1], -edge, y), pt(ends[0], -edge, y));
    b.mat(SURF.CONCRETE, WALL).quad(pt(ends[0], edge, -0.05), pt(ends[0], -edge, -0.05), pt(ends[0], -edge, y), pt(ends[0], edge, y));
    b.quad(pt(ends[1], -edge, -0.05), pt(ends[1], edge, -0.05), pt(ends[1], edge, y), pt(ends[1], -edge, y));
    for (const w of [1, -1]) {
      const [x, , z] = pt(q.s, w * (edge - 0.4), 0);
      barricade(b, x, z, _p.yaw + Math.PI / 2, q.half * 2 - 1);
    }
  }
  yield;
  // ---- the middle: a striped barrier to each side with green blinds behind it, or a painted kerb, earth and bushes between two rails; slabs where one can cross
  const kerb = (s: number) => gapAt(s) - ROAD.half;
  const walled = (s: number) => barriered(s) && !open(s);
  for (const r of [...runs((s) => !open(s) && barriered(s)), ...runs((s) => !open(s) && !barriered(s))]) {
    b.mat(SURF.EARTH, '#8f7f58');
    // (the barriers' leaning foot stands on its edge)
    const wide = (s: number) => kerb(s) - (barriered((r[0] + r[r.length - 1]) / 2) ? 0.2 : 0);
    flat(b, r, (s) => -wide(s), wide, (s) => h(s) + 0.17);
  }
  for (const w of [1, -1] as const) {
    yield;
    const off = (d: number) => (s: number) => w * (kerb(s) - d);
    const up = (y: number) => (s: number) => h(s) + y;
    for (const r of runs((s) => !open(s) && !barriered(s))) {
      b.mat(SURF.STRIPE, WHITE);
      upright(b, r, off(0), up(0.02), up(0.19), w);
      b.mat(SURF.CONCRETE, '#bdb6a6');
      if (w > 0) flat(b, r, off(0.24), off(0), up(0.19));
      else flat(b, r, off(0), off(0.24), up(0.19));
      // the steel rail a hand behind it
      b.mat(SURF.PAINT, '#a9b0b3');
      upright(b, r, off(0.42), up(0.46), up(0.6), w);
      b.mat(SURF.PAINT, '#878e91');
      upright(b, r, off(0.46), up(0.6), up(0.74), w);
      if (rich) upright(b, r, off(0.5), up(0.46), up(0.74), w > 0 ? -1 : 1);
      b.mat(SURF.PAINT, '#777e81');
      for (let s = Math.ceil(r[0] / 5) * 5; s < r[r.length - 1]; s += rich ? 5 : 10) {
        const p = pt(s, off(0.56)(s), h(s) + 0.1);
        b.push(...p, _p.yaw).box(0, 0, 0, 0.09, 0.62, 0.12, { bottom: false }).pop();
      }
    }
    for (const r of runs(walled)) {
      b.mat(SURF.STRIPE, WHITE, 1);
      for (let i = 1; i < r.length; i++) {
        const [s, e] = w > 0 ? [r[i], r[i - 1]] : [r[i - 1], r[i]];
        // its foot leans, its top stands straighter
        for (const [d0, y0, d1, y1] of [[0, 0.02, 0.17, 0.3], [0.17, 0.3, 0.27, 0.84]] as const) {
          b.quad(pt(s, off(d0)(s), h(s) + y0), pt(e, off(d0)(e), h(e) + y0), pt(e, off(d1)(e), h(e) + y1), pt(s, off(d1)(s), h(s) + y1), [[s, y0], [e, y0], [e, y1], [s, y1]]);
        }
      }
      b.mat(SURF.CONCRETE, '#bdb6a6');
      if (w > 0) flat(b, r, off(0.44), off(0.27), up(0.84));
      else flat(b, r, off(0.27), off(0.44), up(0.84));
      upright(b, r, off(0.44), up(0.15), up(0.84), w > 0 ? -1 : 1);
    }
    // the blinds that keep the others' lamps out of one's eyes: plates that lean, each on its own foot
    const every = rich ? 3.4 : 6.8;
    b.mat(SURF.PAINT, '#4fa283');
    for (let s = Math.ceil(from / every) * every; s < to; s += every) {
      if (!walled(s) || isOpen(s, 1)) continue;
      const p = pt(s, off(0.36)(s), h(s) + 0.84);
      b.push(...p, _p.yaw + 0.5);
      const [a, e, t, k2]: P3[] = [[-0.15, 0, 0], [0.15, 0, 0], [0.15, 0.68, 0.16], [-0.15, 0.68, 0.16]];
      b.quad(a, e, t, k2).quad(e, a, k2, t).pop();
    }
  }
  for (const o of OPENINGS) {
    const r = span(o.s - o.half, o.s + o.half);
    if (r.length < 2) continue;
    b.mat(SURF.SLAB, SLAB);
    flat(b, r, (s) => -kerb(s) - 0.05, (s) => kerb(s) + 0.05, (s) => h(s) + 0.034);
    for (const [s, w] of [[o.s - o.half, 1], [o.s + o.half, -1]] as const) if (s >= from && s <= to) {
      // its nose, black and yellow; white arrow heads on the ground before it
      const [K, top] = [kerb(s), barriered(s - w) ? 0.84 : 0.4];
      b.mat(SURF.STRIPE, WHITE, 3).quad(pt(s, K * w, 0.02), pt(s, -K * w, 0.02), pt(s, -K * w, top), pt(s, K * w, top), [[0, 0], [K * 2, 0], [K * 2, top], [0, top]]);
      b.quad(pt(s - w * 0.4, -K * w, 0.15), pt(s - w * 0.4, K * w, 0.15), pt(s - w * 0.4, K * w, top), pt(s - w * 0.4, -K * w, top), [[0, 0], [K * 2, 0], [K * 2, top], [0, top]]);
      b.mat(SURF.CONCRETE, '#bdb6a6').quad(pt(s, K * w, top), pt(s, -K * w, top), pt(s - w * 0.4, -K * w, top), pt(s - w * 0.4, K * w, top));
      b.mat(SURF.PAINT, WHITE);
      for (let i = 0; i < 3; i++) for (const e of [1, -1]) {
        const q = s + w * (1.1 + i * 1.5);
        const tip: P3[] = [pt(q + w * 1.1, 0, 0.049), pt(q + w * 0.6, 0, 0.049), pt(q, e * K * 0.86, 0.049), pt(q + w * 0.5, e * K * 0.86, 0.049)];
        if (e * w > 0) b.quad(tip[0], tip[3], tip[2], tip[1]);
        else b.quad(tip[0], tip[1], tip[2], tip[3]);
      }
    }
  }
  yield;
  // bushes, each its own size; on Fast a clipped hedge in their place
  if (rich) for (let s = Math.ceil(from / 3.1) * 3.1; s < to; s += 3.1) {
    if (isOpen(s, 5)) continue;
    const n = Math.sin(s * 12.9898) * 43758.5453;
    const f = n - Math.floor(n);
    if (barriered(s) ? f < 0.55 : f < 0.12) continue;
    const [r, y] = [Math.min(kerb(s) - 0.6, 0.5 + f * 0.45), 0.42 + 0.5 * f];
    const p = pt(s, (f - 0.5) * Math.max(0, kerb(s) - 0.7 - r), h(s) + 0.1);
    b.mat(SURF.LEAF, LEAF[Math.floor(f * 97) % 3]).push(...p, _p.yaw).ellipsoid(0, y * 0.8, 0, r, y, r * (1.05 + f * 0.6), 6, 3);
    if (f > 0.8) b.mat(SURF.LEAF, f > 0.9 ? '#c4527e' : '#d9b548').ellipsoid(r * 0.3, y * 1.45, 0.1, r * 0.5, y * 0.4, r * 0.6, 5, 2);
    b.pop();
  } else for (let s = Math.ceil(from / 8) * 8; s < to; s += 8) {
    if (OPENINGS.some((o) => Math.abs(s - o.s) < o.half + 9) || barriered(s)) continue;
    const y = 0.75 + 0.16 * wave(s);
    b.mat(SURF.LEAF, LEAF[Math.floor(s / 8) % 3]);
    const wide = Math.min(0.62, kerb(s) - 0.5);
    const r = [s, s + 6.2];
    flat(b, r, -wide, wide, (q) => h(q) + y);
    for (const w of [1, -1] as const) upright(b, r, w * (wide + 0.06), (q) => h(q) + 0.15, (q) => h(q) + y, w);
    b.quad(pt(s, wide, h(s) + 0.15), pt(s, -wide, h(s) + 0.15), pt(s, -wide, h(s) + y), pt(s, wide, h(s) + y));
    b.quad(pt(r[1], -wide, h(r[1]) + 0.15), pt(r[1], wide, h(r[1]) + 0.15), pt(r[1], wide, h(r[1]) + y), pt(r[1], -wide, h(r[1]) + y));
  }
  yield;
  // ---- lamps in the middle by the villages
  for (const s of LAMPS) {
    if (!inside(s)) continue;
    const p = pt(s, 0, h(s) + 0.1);
    b.push(...p, _p.yaw).mat(SURF.PAINT, '#9aa1a3').cyl(0, 0, 0, 0.09, 0.05, 6.6, 5, { top: false });
    for (const w of [1, -1]) {
      b.mat(SURF.PAINT, '#9aa1a3').bar([0, 6.5, 0], [w * 1.9, 6.95, 0], 0.07, 3);
      b.mat(SURF.PAINT, '#e8e4d2').box(w * 2.1, 6.88, 0, 0.62, 0.09, 0.24, { bottom: true });
    }
    b.pop();
  }
  // ---- a stone every kilometre
  for (const q of STONES) {
    if (!inside(q.s)) continue;
    b.push(q.x, 0, q.z, q.yaw).mat(SURF.PAINT, '#eeeade').box(0, 0, 0, 0.42, 0.5, 0.16, { top: false });
    b.mat(SURF.PAINT, '#e8b81f').box(0, 0.5, 0, 0.42, 0.2, 0.16).pop();
  }
  // ---- both ends are shut
  for (const s of [ENDS.from - 0.5, ENDS.to + 0.5]) if (inside(s)) for (const w of [1, -1]) {
    const [x, , z] = pt(s, w * gapAt(s), 0);
    barricade(b, x, z, _p.yaw, 6.4);
  }
  // ---- chequers across the road, abreast of the temple
  if (inside(FINISH)) for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
    b.mat(SURF.PAINT, (i + j) % 2 ? '#26272a' : '#f1eee4');
    const [s, d] = [FINISH + j * 0.5, gapAt(FINISH) - ROAD.edge + (i * ROAD.edge) / 6];
    flat(b, [s, s + 0.5], d, d + ROAD.edge / 6, 0.05);
  }
  // ---- what the signs hang on (their faces: prints.ts)
  for (const q of SIGNS) {
    if (!inside(q.s)) continue;
    const p = at(q.s, q.d);
    b.push(p.x, p.y, p.z, p.yaw + (q.way > 0 ? Math.PI : 0)).mat(SURF.PAINT, '#8e9597');
    if (q.over) {
      // the board hangs to its right, over the lanes
      const reach = Math.abs(q.d - overD(q.s, q.way));
      const [low, high] = [OVER.low + 0.25, OVER.low + OVER.high - 0.3];
      b.cyl(0, 0, 0, 0.17, 0.13, high + 0.3, 7);
      for (const y of [low, high]) b.bar([0, y, -0.06], [reach + OVER.wide / 2, y, -0.06], 0.13, 4);
      b.mat(SURF.PAINT, '#7b8284').box(reach, OVER.low, 0, OVER.wide + 0.06, OVER.high, 0.08, { bottom: true });
    } else {
      const low = q.id === 'left' ? 0.95 : SMALL.low;
      b.cyl(0, 0, 0, 0.045, 0.045, low + SMALL.side, 5, { top: false });
      if (q.id === 'left') b.mat(SURF.STRIPE, WHITE, 3).quad([-0.24, 0.42, 0.05], [0.24, 0.42, 0.05], [0.24, 0.92, 0.05], [-0.24, 0.92, 0.05], [[0, 0], [0.48, 0], [0.48, 0.5], [0, 0.5]]);
    }
    b.pop();
  }
  yield;
  // ---- the villages
  for (const q of TOWN.houses) if (q.s >= from && q.s < to) {
    house(b, q, rich);
    yield;
  }
  for (const q of TOWN.yards) {
    if (q.s < from || q.s >= to) continue;
    const line2: P2[] = [q.a, q.b];
    b.mat(SURF.PLASTER, q.paint);
    for (const way of [1, -1] as const) face(b, line2, -0.02, 1.45, way);
    b.ribbon(line2, 0.24, 1.46);
    if (!q.flowers) continue;
    const L = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
    const n = Math.ceil(L / (rich ? 2.2 : 5));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const f = Math.sin(q.s + i * 2.4);
      b.push(q.a[0] + (q.b[0] - q.a[0]) * t, 1.55, q.a[1] + (q.b[1] - q.a[1]) * t);
      b.mat(SURF.LEAF, LEAF[i % 3]).ellipsoid(0, 0, 0, (L / n) * 0.62, 0.42 + 0.1 * f, 0.6, 6, 3);
      if (rich) b.mat(SURF.LEAF, i % 3 ? '#cb4f86' : '#e28aa9').ellipsoid(0.2 * f, 0.18, 0, (L / n) * 0.4, 0.3, 0.56, 5, 2);
      b.pop();
    }
  }
  if (rich) for (const q of TOWN.cows) if (inside(q.s)) cow(b, q.x, q.z, q.yaw, q.tone);
  for (const q of MASTS) if (inside(q.s)) mast(b, q.x, q.z, q.high);
  for (const q of POLES) {
    if (!inside(q.s)) continue;
    b.push(q.x, 0, q.z, q.yaw).mat(SURF.CONCRETE, '#b5afa2').cyl(0, 0, 0, 0.13, 0.09, 6.4, 5, { top: false }).mat(SURF.PAINT, '#6c7072').box(0, 5.9, 0, 1.5, 0.09, 0.09).pop();
    if (!rich || !q.next) continue;
    b.mat(SURF.PAINT, '#34373a');
    const d = -(sideLimit(q.s, -1) + 0.9);
    for (const e of [0.62, -0.62]) for (let i = 0; i < 3; i++) {
      const sag = (t: number) => 6.02 - 0.55 * (1 - (2 * t - 1) ** 2);
      b.bar(pt(q.s + i * 10, d + e, sag(i / 3)), pt(q.s + i * 10 + 10, d + e, sag((i + 1) / 3)), 0.03, 3);
    }
  }
  yield;
  // ---- the hedge that ends it on both sides, but for the roads that go through (shut; the village road is not); in a village the shops' footpath
  for (const w of [1, -1] as const) {
    for (let i = 1; i < rows.length; i++) {
      if (i % 6 === 0) yield;
      const two = [rows[i - 1], rows[i]];
      const m = (two[0] + two[1]) / 2;
      const [x, , z] = pt(m, w * (sideLimit(m, w) + 0.5), 0);
      if (m < ENDS.from - 30 || m > ENDS.to + 30 || offRoad(VILLAGE, x, z).off < 9.6) continue;
      const road = crossed(x, z, 4.6);
      if (road) {
        if (crossed(x, z, 0)) barricade(b, x, z, _p.yaw + Math.PI / 2, road.half * 2 + 1.5);
        continue;
      }
      if (inTown(two[0]) && inTown(two[1])) {
        const edge = (more: number) => (s: number) => w * (sideLimit(s, w) + 0.16 + more);
        b.mat(SURF.STRIPE, WHITE);
        upright(b, two, edge(0), -0.03, 0.18, w > 0 ? -1 : 1);
        b.mat(SURF.PAVER, '#a89a84');
        flat(b, two, w > 0 ? edge(0) : edge(3.6), w > 0 ? edge(3.6) : edge(0), 0.18);
        continue;
      }
      b.mat(SURF.LEAF, LEAF[(Math.floor(m / ROW) + (w > 0 ? 1 : 0)) % 3]);
      const top = (s: number) => 1.35 + 0.4 * wave(s * 0.21 + w);
      const line = (s: number) => w * (sideLimit(s, w) + 0.5 + 0.25 * wave(s * 0.33));
      for (const face of [1, -1] as const) upright(b, two, line, -0.03, top, face);
    }
    yield;
    // ---- the woods a field away
    b.mat(SURF.LEAF, w > 0 ? '#35562a' : '#2f4f27');
    const off = (s: number) => w * (142 + 26 * wave(s * 0.012 + w) + 5 * wave(s * 0.07));
    const wood = Array.from({ length: Math.round((to - from) / 20) + 1 }, (_, i) => Math.min(to, from + i * 20));
    for (let i = 1; i < wood.length; i++) {
      const two = [wood[i - 1], wood[i]];
      const [x, , z] = pt((two[0] + two[1]) / 2, off(two[0]), 0);
      if (inCampus(x, z, 50) || crossed(x, z, 5)) continue;
      const top = (s: number) => 8.6 + 1.9 * wave(s * 0.29 + w) + 0.9 * wave(s * 0.8);
      upright(b, two, off, -0.03, top, w > 0 ? -1 : 1);
    }
  }
  yield;
  // ---- the lesser roads: beside it, and those that join or cross it
  for (const line of beside) {
    yield;
    const path = line.filter((q) => q.s >= from - 9 && q.s < to + 9).map((q) => q.p);
    if (path.length > 1) {
      b.mat(SURF.EARTH, EARTH).ribbon(path, 5.4, 0.017);
      b.mat(SURF.ASPHALT, '#8d877c').ribbon(path, BESIDE_HALF * 2, 0.03);
      b.mat(SURF.PAINT, WHITE);
      if (rich) for (const e of [1, -1]) b.ribbon(beside2(path, e * 1.85), 0.1, 0.042);
    }
  }
  for (const c of crossings) {
    let run: P2[] = [];
    const lay = () => {
      if (run.length > 1) {
        b.mat(SURF.EARTH, EARTH).ribbon(run, c.half * 2 + 1.4, 0.012);
        b.mat(SURF.ASPHALT, '#76726a').ribbon(run, c.half * 2, 0.024);
      }
      run = [];
    };
    // each piece of it belongs to the chunk its first end is in
    for (let i = 0; i + 1 < c.path.length; i++) {
      if (c.on[i].s >= from && c.on[i].s < to) {
        if (!run.length) run.push(c.path[i]);
        run.push(c.path[i + 1]);
      } else lay();
    }
    lay();
  }
  yield;
  // ---- the old temple (its outline only: a stone hall and a low stepped tower inside a wall, till there is a picture of it)
  if (inside(FINISH)) {
    at(FINISH, 0, _p);
    b.push(TEMPLE[0], 0, TEMPLE[1], _p.yaw);
    b.mat(SURF.PLASTER, '#b9a98a');
    b.box(0, 0, 8.6, 25, 1.7, 0.5).box(0, 0, -8.6, 25, 1.7, 0.5).box(12.5, 0, 0, 0.5, 1.7, 17.2).box(-12.5, 0, 5.4, 0.5, 1.7, 6.4).box(-12.5, 0, -5.4, 0.5, 1.7, 6.4);
    b.mat(SURF.PLASTER, '#a99a7e').box(-1.4, 0, 0, 11.4, 3, 6.6).box(5.6, 0, 0, 5.4, 3.8, 5.4);
    b.mat(SURF.PLASTER, '#b3a487').box(-1.4, 3, 0, 11.9, 0.3, 7.1, { bottom: true }).box(5.6, 3.8, 0, 5.9, 0.34, 5.9, { bottom: true });
    [[4.4, 1.2], [3.5, 1.1], [2.6, 1]].reduce((y, [w, t]) => (b.box(5.6, y, 0, w, t, w), y + t), 4.14);
    b.mat(SURF.PLASTER, '#bdae90').ellipsoid(5.6, 7.9, 0, 1.25, 0.95, 1.25, 8, 5).cyl(5.6, 8.7, 0, 0.14, 0.02, 0.7, 5);
    b.pop();
  }
  return b.build();
}

let link: { rich: boolean; g: THREE.BufferGeometry } | null = null;
/** Built ahead of its first showing (prepare.ts); whoever asks for it has it, and builds the next one themselves */
export function readyLink(rich: boolean): void {
  link ??= { rich, g: linkGeometry(rich) };
}
export function takeLink(rich: boolean): THREE.BufferGeometry {
  const kept = link;
  link = null;
  if (kept?.rich === rich) return kept.g;
  kept?.g.dispose();
  return linkGeometry(rich);
}
/** The way from the gate to the hairpin, one mesh: the village road past what the campus draws of it, the service road, their verges and hedges, the barricade east of the gate */
export function linkGeometry(rich = true): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const village = VILLAGE.path.filter(([x, z]) => Math.hypot(x, z + 45) > CAMPUS_ROADS);
  const out: P2[] = [...village, [JUNCTION[0] - 1.5, JUNCTION[1] - 0.4]];
  b.mat(SURF.EARTH, EARTH).ribbon(out.filter(([x]) => x > SHOPS_FROM - 3), 9.6, 0.022);
  // between the shops: grass and worn earth beside the tar, and a paved strip before their footpaths, as on the highway
  {
    const between = out.filter(([x]) => x < SHOPS_FROM + 4);
    b.ribbon(between, 7.4, 0.02);
    b.mat(SURF.SLAB, WHITE, 2);
    // (their kerb stands 9.3 off the middle)
    for (const w of [1, -1] as const) {
      let [was, s] = [-1, 0];
      const [near, far] = [beside2(between, w * 3), beside2(between, w * 10.6)];
      between.forEach((p, i) => {
        if (i) s += Math.hypot(p[0] - between[i - 1][0], p[1] - between[i - 1][1]);
        const [l, r] = w > 0 ? [far, near] : [near, far];
        const u = (q: typeof near) => (q === far ? 21.3 : 13.7);
        const k = b.vert([r[i][0], 0.012, r[i][1]], [0, 1, 0], u(r), s);
        b.vert([l[i][0], 0.012, l[i][1]], [0, 1, 0], u(l), s);
        if (was >= 0) b.tri(was, k, k + 1).tri(was, k + 1, was + 1);
        was = k;
      });
    }
  }
  b.ribbon(SERVICE.path, 7.6, 0.017);
  // worn tar through the village, slabs on the service road, both with a broken line down the middle
  b.mat(SURF.SLAB, SLAB);
  layRoad(b, SERVICE.path, ROAD.service, 0.036);
  // (over the campus's own plain tar too, from the gate on: worn, patched, sand blown in from its edges, its lines painted on by the shader)
  b.mat(SURF.SLAB, '#6f6c66', 1);
  layRoad(b, [...VILLAGE.path.filter(([x]) => x < SHUT.east - 0.5), out[out.length - 1]], ROAD.village + 0.12, 0.0475);
  b.mat(SURF.PAINT, WHITE);
  const dash = (r: Road, a: number, e: number, y: number) => {
    const p = { x: 0, z: 0, yaw: 0 };
    for (let s = a; s < e; s += 5) {
      roadAt(r, s, p);
      b.push(p.x, y, p.z, p.yaw).quad([-0.06, 0, 1], [0.06, 0, 1], [0.06, 0, -1], [-0.06, 0, -1]).pop();
    }
  };
  dash(SERVICE, 4, SERVICE.length - 6, 0.05);
  // a zebra where the two meet, and before it a stop line
  {
    const p = roadAt(VILLAGE, VILLAGE.length - 5.4, { x: 0, z: 0, yaw: 0 });
    b.mat(SURF.PAINT, WORN).push(p.x, 0.062, p.z, p.yaw);
    for (let i = -4; i <= 4; i++) b.quad([i * 0.62 - 0.155, 0, 0.8], [i * 0.62 + 0.155, 0, 0.8], [i * 0.62 + 0.155, 0, -0.8], [i * 0.62 - 0.155, 0, -0.8]);
    b.quad([-2.75, 0, -1.55], [-0.1, 0, -1.55], [-0.1, 0, -1.71], [-2.75, 0, -1.71]).pop();
  }
  // the service road's painted kerb on the shops' side
  const kerb = beside2(SERVICE.path.filter(([, z]) => z < JUNCTION[1] - 9 && z > -330), ROAD.service + 0.25);
  const outer = Math.abs(along(...kerb[4], { s: 0, d: 0 }).d) > Math.abs(along(...SERVICE.path[4], { s: 0, d: 0 }).d) ? kerb : beside2(SERVICE.path.filter(([, z]) => z < JUNCTION[1] - 9 && z > -330), -ROAD.service - 0.25);
  b.mat(SURF.STRIPE, WHITE);
  for (const way of [1, -1] as const) face(b, outer, 0, 0.09, way);
  b.ribbon(outer, 0.05, 0.09);
  // the green board over the end of the village road
  b.push(VILLAGE_BOARD.x, 0, VILLAGE_BOARD.z, VILLAGE_BOARD.yaw).mat(SURF.PAINT, '#8e9597');
  for (const e of [1, -1]) b.cyl(e * VILLAGE_BOARD.half, 0, 0, 0.16, 0.14, 6.1, 7);
  for (const y of [4.75, 6]) b.bar([-VILLAGE_BOARD.half, y, 0], [VILLAGE_BOARD.half, y, 0], 0.13, 4);
  b.mat(SURF.PAINT, '#3f6f5a').box(0, 4.6, 0, 6.44, 1.6, 0.1, { bottom: true }).pop();
  // hedges by the fields west of the last houses, as far out as one can go there (roadGround.ts STRAY)
  const p = VILLAGE.path;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, e] = [p[i], p[i + 1]];
    if (a[0] > -176 || e[0] < -309) continue;
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
    for (const w of [1, -1]) {
      const off = (x: number) => w * (Math.min(9, 5.2 + (-165 - x) * 0.1) + 0.45);
      if (a[0] < SHOPS_FROM + 2) {
        // before the shops a footpath's painted kerb
        const q2 = ([x, z]: P2, o: number): P2 => [x - ((e[1] - a[1]) / l) * w * o, z + ((e[0] - a[0]) / l) * w * o];
        const at2 = Math.min(9, 5.2 + (-165 - a[0]) * 0.1) + 0.3;
        b.mat(SURF.STRIPE, WHITE);
        for (const way of [1, -1] as const) face(b, [q2(a, at2), q2(e, at2)], -0.03, 0.18, way);
        b.mat(SURF.PAVER, '#a89a84').ribbon([q2(a, at2 + 1.1), q2(e, at2 + 1.1)], 2.2, 0.17);
        continue;
      }
      const q = ([x, z]: P2): P2 => [x - ((e[1] - a[1]) / l) * off(x), z + ((e[0] - a[0]) / l) * off(x)];
      const [s, t] = [q(a), q(e)];
      if (w > 0) {
        // on one side the long compound wall, on the other a hedge in flower
        b.mat(SURF.PLASTER, '#d5cfc0');
        for (const way of [1, -1] as const) face(b, [s, t], -0.03, 1.75, way);
        b.mat(SURF.CONCRETE, '#b3ac9c').ribbon([s, t], 0.34, 1.76);
        // its foot in the red earth's own colour, as they paint them
        b.mat(SURF.PLASTER, '#a65a41');
        face(b, [s, t].map(([x, z], k): P2 => [x + (((k ? t : s)[0] - (k ? e : a)[0]) / -off(x)) * w * 0.012, z + (((k ? t : s)[1] - (k ? e : a)[1]) / -off(x)) * w * 0.012]), -0.03, 0.5, 1);
        wallFlowers(b, s, t, i, rich);
        continue;
      }
      const [y0, y1] = [1.5 + 0.3 * wave(i + w), 1.5 + 0.3 * wave(i + 1 + w)];
      // it is no clipped box: heads of leaves out of its top and front, some of them all in flower
      for (let n = 0; n < (rich ? 7 : 2); n++) {
        const f = (n + 0.5) / (rich ? 7 : 2);
        const odd = Math.sin((i * 7 + n) * 12.9) * 0.5 + 0.5;
        const [px, pz] = [s[0] + (t[0] - s[0]) * f, s[1] + (t[1] - s[1]) * f];
        const r = (rich ? 0.52 : 0.9) + odd * 0.22;
        b.mat(SURF.LEAF, LEAF[(i + n) % 3]).ellipsoid(px, 1.32 + odd * 0.35, pz, r, 0.46, 0.5, 7, 4);
        // the colour comes in patches, here thick, there none
        const bloom = Math.sin(i * 2.3 + n * 1.9) + Math.sin(i * 0.7);
        if (bloom < 0.35) continue;
        b.mat(SURF.LEAF, Math.sin(i * 0.52) > 0.3 ? '#f4cc3e' : '#e0578f');
        for (let k = 0; k < (rich ? 3 : 1); k++) {
          const u = Math.sin(n * 7.1 + k * 2.4 + i);
          b.ellipsoid(px + u * 0.42, 1.18 + odd * 0.3 + 0.32 * Math.cos(k * 2.1 + n), pz - 0.3 - 0.12 * Math.abs(u), 0.2 + 0.1 * odd, 0.17 + 0.08 * odd, 0.16, 6, 3);
        }
      }
      b.mat(SURF.LEAF, LEAF[(i + (w > 0 ? 1 : 0)) % 3]);
      b.quad([s[0], -0.03, s[1]], [t[0], -0.03, t[1]], [t[0], y1, t[1]], [s[0], y0, s[1]]).quad([t[0], -0.03, t[1]], [s[0], -0.03, s[1]], [s[0], y0, s[1]], [t[0], y1, t[1]]);
    }
  }
  lane(b, rich);
  // the village goes on to the east; one rides west
  const east = p.reduce((n, q, i) => (Math.abs(q[0] - SHUT.east) < Math.abs(p[n][0] - SHUT.east) ? i : n), 1);
  const [a, e] = [p[east - 1] ?? p[east], p[east + 1]];
  barricade(b, SHUT.east + 0.6, p[east][1], Math.atan2(e[0] - a[0], e[1] - a[1]), 8);
  return b.build();
}
