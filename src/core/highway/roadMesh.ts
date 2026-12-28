import type * as THREE from 'three';
import { GeoBuilder, SURF, type P2, type P3 } from '../world/geo';
import {
  BESIDE, BRIDGES, ENDS, FINISH, JUNCTION, LENGTH, OPENINGS, RAILS, ROAD, SERVICE, SHUT, SIDE_ROADS, SLIP, TEMPLE, VILLAGE, along, at, heightAt, offRoad, railOff, type Spot,
} from './route';
import { LAMPS, STONES, inCampus } from './roadside';

/**
 * The highway as it is drawn, a piece (`CHUNK` long) at a time, on the campus's own ground material: tar and paint, the middle with its kerb and hedge, rails,
 * the walls under each climb, the hedges that end it, the woods a field away. What a wheel meets is in roadGround.ts, on the same numbers. Plain on
 * purpose: the real shops, boards and trees come with the owner's own pictures (Step 2), and until then nothing here pretends to be one
 */
export const CHUNK = 160;
export const CHUNKS = Math.ceil(LENGTH / CHUNK);
const ROW = 10;
const TAR = '#626366';
const EARTH = '#a98a62';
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
/** A flat strip from `d0` to `d1` (to the left), row by row */
function flat(b: GeoBuilder, rows: readonly number[], d0: On, d1: On, y0: On, y1: On = y0): void {
  let was = -1;
  for (const s of rows) {
    const [a, e] = [val(d0, s), val(d1, s)];
    const i = b.vert(pt(s, a, val(y0, s)), [0, 1, 0], a, s);
    b.vert(pt(s, e, val(y1, s)), [0, 1, 0], e, s);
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
const crossings = SIDE_ROADS.map((r) => ({ ...r, road: { path: r.path, cum: r.path.map((_, i) => i), length: 0, half: r.half }, on: r.path.map((p) => along(...p, { s: 0, d: 0 })) }));
/** Where a road goes through the hedge `d` off the middle at about `s` */
const crossed = (x: number, z: number, room: number): (typeof crossings)[number] | null => crossings.find((c) => offRoad(c.road, x, z).off < c.half + room) ?? null;

/** Piece `k` of it, from `k * CHUNK` on */
export function roadChunk(k: number): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const [from, to] = [k * CHUNK, Math.min(LENGTH - 1, (k + 1) * CHUNK)];
  const inside = (s: number) => s > from && s < to;
  const cuts = [from, to, ...OPENINGS.flatMap((o) => [o.s - o.half, o.s + o.half]), SLIP.from, SLIP.to, ...RAILS.flatMap((r) => [r.from, r.to]), ...BRIDGES.flatMap((r) => [r.s - r.half, r.s + r.half])];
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
  const open = (s: number) => OPENINGS.some((o) => Math.abs(s - o.s) < o.half);
  const slip = (s: number) => s > SLIP.from && s < SLIP.to;
  const over = (s: number) => BRIDGES.some((q) => Math.abs(s - q.s) < q.half);

  // ---- the two carriageways and their paint
  for (const w of [1, -1] as const) {
    const lane = (d: number) => (s: number) => w * (gapAt(s) + d);
    const strip = (r: readonly number[], d0: number, d1: number, y: On) => flat(b, r, lane(w > 0 ? d0 : d1), lane(w > 0 ? d1 : d0), y);
    b.mat(SURF.EARTH, EARTH);
    strip(rows, ROAD.half - 0.05, ROAD.half + ROAD.rail + 0.3, (s) => h(s) + 0.02);
    b.mat(SURF.ASPHALT, TAR);
    strip(rows, -ROAD.half, ROAD.half, (s) => h(s) + 0.035);
    const line = (s: number) => h(s) + 0.047;
    b.mat(SURF.PAINT, '#e9e6da');
    for (const r of runs((s) => !(w > 0 && slip(s)))) strip(r, ROAD.edge - 0.055, ROAD.edge + 0.055, line);
    b.mat(SURF.PAINT, '#d9a93a');
    for (const r of runs((s) => !open(s))) strip(r, -ROAD.edge - 0.055, -ROAD.edge + 0.055, line);
    b.mat(SURF.PAINT, '#e9e6da');
    for (let s = Math.ceil(from / 5) * 5; s + 2.4 < to; s += 5) strip([s, s + 2.4], -0.055, 0.055, line);

    // ---- what is outside them: the foot of a climb runs out into the field, a higher one stands on a wall
    const side = (r: readonly number[], d0: number, d1: number, y0: On, y1: On) => flat(b, r, lane(w > 0 ? d0 : d1), lane(w > 0 ? d1 : d0), w > 0 ? y0 : y1, w > 0 ? y1 : y0);
    b.mat(SURF.EARTH, EARTH);
    const skirt = ROAD.half + ROAD.rail;
    for (const r of runs((s) => h(s) < 0.7)) side(r, skirt + 0.28, skirt + 2.5, (s) => h(s) + 0.02, 0.004);
    b.mat(SURF.CONCRETE, WALL);
    for (const r of runs((s) => h(s) > 0.45 && !over(s))) upright(b, r, lane(skirt + 0.3), -0.05, (s) => h(s) + 0.03, w);
    // the deck over the cross road
    for (const r of runs(over)) {
      upright(b, r, lane(skirt + 0.3), (s) => h(s) - 0.75, (s) => h(s) + 0.03, w);
    }
    // ---- rails; where it is high, a parapet
    for (const q of RAILS) {
      if (q.side !== w) continue;
      const r = span(q.from, q.to);
      if (r.length < 2) continue;
      const mid = (i: number) => h((r[i - 1] + r[i]) / 2) > 2.4;
      for (let i = 1; i < r.length; i++) {
        const two = [r[i - 1], r[i]];
        if (mid(i)) {
          b.mat(SURF.CONCRETE, '#cfcabd');
          upright(b, two, lane(skirt - 0.1), h, (s) => h(s) + 0.66, w > 0 ? -1 : 1);
          upright(b, two, lane(skirt + 0.12), h, (s) => h(s) + 0.66, w);
          strip(two, skirt - 0.1, skirt + 0.12, (s) => h(s) + 0.66);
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
  // the hairpin's own tar
  if (span(SLIP.from, SLIP.to).length > 1) {
    b.mat(SURF.ASPHALT, TAR);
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
  // ---- the middle: a kerb, dry grass, a clipped hedge; tar where one can turn
  const kerb = (s: number) => gapAt(s) - ROAD.half;
  for (const r of runs((s) => !open(s))) {
    b.mat(SURF.EARTH, '#8f8a55');
    flat(b, r, (s) => -kerb(s), kerb, (s) => h(s) + 0.17);
    b.mat(SURF.CONCRETE, '#cdc8ba');
    for (const w of [1, -1] as const) upright(b, r, (s) => w * kerb(s), (s) => h(s) + 0.02, (s) => h(s) + 0.18, w);
  }
  for (const o of OPENINGS) {
    const r = span(o.s - o.half, o.s + o.half);
    if (r.length < 2) continue;
    b.mat(SURF.ASPHALT, TAR);
    flat(b, r, (s) => -kerb(s) - 0.05, (s) => kerb(s) + 0.05, (s) => h(s) + 0.034);
    b.mat(SURF.CONCRETE, '#cdc8ba');
    for (const [s, w] of [[o.s - o.half, 1], [o.s + o.half, -1]] as const) if (s >= from && s <= to) b.quad(pt(s, kerb(s) * w, 0.02), pt(s, -kerb(s) * w, 0.02), pt(s, -kerb(s) * w, 0.18), pt(s, kerb(s) * w, 0.18));
  }
  for (let s = Math.ceil(from / 8) * 8; s < to; s += 8) {
    if (OPENINGS.some((o) => Math.abs(s - o.s) < o.half + 9) || h(s) > 1.6) continue;
    const y = 0.75 + 0.16 * wave(s);
    b.mat(SURF.LEAF, LEAF[Math.floor(s / 8) % 3]);
    const wide = Math.min(0.62, kerb(s) - 0.5);
    const r = [s, s + 6.2];
    flat(b, r, -wide, wide, (q) => h(q) + y);
    for (const w of [1, -1] as const) upright(b, r, w * (wide + 0.06), (q) => h(q) + 0.15, (q) => h(q) + y, w);
    b.quad(pt(s, wide, h(s) + 0.15), pt(s, -wide, h(s) + 0.15), pt(s, -wide, h(s) + y), pt(s, wide, h(s) + y));
    b.quad(pt(r[1], -wide, h(r[1]) + 0.15), pt(r[1], wide, h(r[1]) + 0.15), pt(r[1], wide, h(r[1]) + y), pt(r[1], -wide, h(r[1]) + y));
  }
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
  // ---- the hedge that ends it on both sides, but for the roads that go through (shut; the village road is not)
  for (const w of [1, -1] as const) {
    for (let i = 1; i < rows.length; i++) {
      const two = [rows[i - 1], rows[i]];
      const m = (two[0] + two[1]) / 2;
      const [x, , z] = pt(m, w * (ROAD.limit + 0.5), 0);
      if (m < ENDS.from - 30 || m > ENDS.to + 30 || offRoad(VILLAGE, x, z).off < 9.6) continue;
      const road = crossed(x, z, 4.6);
      if (road) {
        if (crossed(x, z, 0)) barricade(b, x, z, _p.yaw + Math.PI / 2, road.half * 2 + 1.5);
        continue;
      }
      b.mat(SURF.LEAF, LEAF[(Math.floor(m / ROW) + (w > 0 ? 1 : 0)) % 3]);
      const top = (s: number) => 1.35 + 0.4 * wave(s * 0.21 + w);
      const line = (s: number) => w * (ROAD.limit + 0.5 + 0.25 * wave(s * 0.33));
      for (const face of [1, -1] as const) upright(b, two, line, -0.03, top, face);
    }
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
  // ---- the lesser roads: beside it, and those that join or cross it
  for (const line of beside) {
    const path = line.filter((q) => q.s >= from - 9 && q.s < to + 9).map((q) => q.p);
    if (path.length > 1) {
      b.mat(SURF.EARTH, EARTH).ribbon(path, 5.4, 0.012);
      b.mat(SURF.ASPHALT, '#76726a').ribbon(path, 4.2, 0.03);
    }
  }
  for (const c of crossings) {
    let run: P2[] = [];
    const lay = () => {
      if (run.length > 1) {
        b.mat(SURF.EARTH, EARTH).ribbon(run, c.half * 2 + 1.4, 0.008);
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

/** The way from the gate to the hairpin, one mesh: the village road past what the campus draws of it, the service road, their verges and hedges, the barricade east of the gate */
export function linkGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const village = VILLAGE.path.filter(([x, z]) => Math.hypot(x, z + 45) > CAMPUS_ROADS);
  const out: P2[] = [...village, [JUNCTION[0] - 1.5, JUNCTION[1] - 0.4]];
  b.mat(SURF.EARTH, EARTH).ribbon(out, 9.6, 0.022);
  b.ribbon(SERVICE.path, 7.6, 0.014);
  b.mat(SURF.ASPHALT, TAR).ribbon(SERVICE.path, ROAD.service * 2, 0.036);
  b.ribbon(out, ROAD.village * 2, 0.046);
  // hedges by the fields west of the last houses, as far out as one can go there (roadGround.ts STRAY)
  const p = VILLAGE.path;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, e] = [p[i], p[i + 1]];
    if (a[0] > -176 || e[0] < -309) continue;
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
    for (const w of [1, -1]) {
      const off = (x: number) => w * (Math.min(9, 5.2 + (-165 - x) * 0.1) + 0.45);
      const q = ([x, z]: P2): P2 => [x - ((e[1] - a[1]) / l) * off(x), z + ((e[0] - a[0]) / l) * off(x)];
      const [s, t] = [q(a), q(e)];
      const [y0, y1] = [1.2 + 0.3 * wave(i + w), 1.2 + 0.3 * wave(i + 1 + w)];
      b.mat(SURF.LEAF, LEAF[(i + (w > 0 ? 1 : 0)) % 3]);
      b.quad([s[0], -0.03, s[1]], [t[0], -0.03, t[1]], [t[0], y1, t[1]], [s[0], y0, s[1]]).quad([t[0], -0.03, t[1]], [s[0], -0.03, s[1]], [s[0], y0, s[1]], [t[0], y1, t[1]]);
    }
  }
  // the village goes on to the east; one rides west
  const east = p.reduce((n, q, i) => (Math.abs(q[0] - SHUT.east) < Math.abs(p[n][0] - SHUT.east) ? i : n), 1);
  const [a, e] = [p[east - 1] ?? p[east], p[east + 1]];
  barricade(b, SHUT.east + 0.6, p[east][1], Math.atan2(e[0] - a[0], e[1] - a[1]), 8);
  return b.build();
}
