import ROADS from '../data/osm/highway-roads.json';
import type { P2 } from '../world/geo';
import { osmToCampus } from '../world/south/osmRoads';

/**
 * The road out of the campus, true to size: from the Arch Gate along the village road, right onto the service road for some 690 m, the hairpin onto NH332
 * and east past Madagadipet and Thirubuvanai to the old temple of Thiruvandarkoil. The lines are OpenStreetMap's (scripts/osm-highway.mjs), on the
 * campus's own plan, so the gate and the road meet where they do; **what is not mapped is a guess, and written down as one here** (widths, how high
 * the highway climbs over the three underpasses, where the middle can be crossed). No three.js, nothing asked of any server; verify rides it
 *
 * The highway is one line down its middle: `s` along it, `d` beside it (+ to the left of somebody riding east). Its two carriageways, the middle, the
 * rails, the lanes and the traffic are all numbers on that line. The village road and the service road are plain lines with a width
 */
export interface Way {
  id: number;
  highway: string;
  bridge: boolean;
  nodes: number[][];
}
const line = (ways: readonly Way[]): P2[] => {
  const out: P2[] = [];
  for (const w of ways) for (const [lon, lat] of w.nodes) {
    const p = osmToCampus(lon, lat);
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) out.push(p);
  }
  return out;
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** The cross section, units (1 is some 1.3 m): each carriageway has two lanes, slow on the left */
export const ROAD = {
  /** half a carriageway, and how far its lanes' middles are off its own */
  half: 3,
  lane: 1.36,
  /** the painted edge */
  edge: 2.72,
  /** a rail or a parapet stands this far outside the carriageway */
  rail: 0.55,
  /** how far to each side of the middle one can ride: the hedge in the open country, and nearer, the shops (`sideLimit`) */
  limit: 23,
  town: 18.6,
  village: 3.2,
  service: 2.5,
} as const;
/** How high it climbs over a cross road, and how long the climb is (a guess from the clearance such bridges have, not a measurement) */
export const RISE = { high: 4.4, ramp: 112, deck: 7 } as const;

// ---------------------------------------------------------------- the highway's middle
const EAST = line(ROADS.out);
const WEST = line(ROADS.back).reverse();
/** x of a line that only ever goes up in z */
const xAt = (l: readonly P2[], z: number): number => {
  let [lo, hi] = [0, l.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (l[m][1] <= z) lo = m;
    else hi = m;
  }
  return lerp(l[lo][0], l[hi][0], (z - l[lo][1]) / (l[hi][1] - l[lo][1] || 1));
};
const [Z0, Z1] = [Math.max(EAST[0][1], WEST[0][1]), Math.min(EAST[EAST.length - 1][1], WEST[WEST.length - 1][1])];
const STEP = 8;
/** A line's corners rounded: each point the weighted middle of its neighbours */
const round = (v: number[], reach: number): number[] =>
  v.map((_, i) => {
    let [sum, w] = [0, 0];
    const r = Math.min(reach, i, v.length - 1 - i);
    for (let k = -r; k <= r; k++) {
      const g = Math.exp((-2.6 * k * k) / (reach * reach));
      sum += v[i + k] * g;
      w += g;
    }
    return sum / w;
  });
const rows = Math.floor((Z1 - Z0) / STEP);
const midX = round(Array.from({ length: rows + 1 }, (_, i) => (xAt(EAST, Z0 + i * STEP) + xAt(WEST, Z0 + i * STEP)) / 2), 5);
/** From the middle to a carriageway's: as mapped, but never so near that the two would touch */
const gapAt = round(Array.from({ length: rows + 1 }, (_, i) => clamp((xAt(EAST, Z0 + i * STEP) - xAt(WEST, Z0 + i * STEP)) / 2, 4.5, 6.6)), 6);

/** The middle, a point every eight units of z: where, how far along, its gap */
export interface Mid {
  x: number;
  z: number;
  s: number;
  gap: number;
}
export const MID: readonly Mid[] = (() => {
  const out: Mid[] = [];
  let s = 0;
  midX.forEach((x, i) => {
    const z = Z0 + i * STEP;
    if (i) s += Math.hypot(x - midX[i - 1], STEP);
    out.push({ x, z, s, gap: gapAt[i] });
  });
  return out;
})();
export const LENGTH = MID[MID.length - 1].s;

export interface Spot {
  x: number;
  z: number;
  /** the way east here (0 is +z) */
  yaw: number;
  gap: number;
  /** the road over the fields */
  y: number;
}
const yaws: number[] = MID.map((_, i) => {
  const [a, b] = [MID[Math.max(0, i - 1)], MID[Math.min(MID.length - 1, i + 1)]];
  return Math.atan2(b.x - a.x, b.z - a.z);
});
/** Every point is one step of z on, so where `s` falls is nearly where it would on a straight one */
const rowOf = (s: number): number => {
  let i = clamp(Math.floor((s / LENGTH) * (MID.length - 1)), 0, MID.length - 2);
  while (i > 0 && MID[i].s > s) i--;
  while (i < MID.length - 2 && MID[i + 1].s < s) i++;
  return i;
};
export function at(s: number, d = 0, out: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 }): Spot {
  const i = rowOf(s);
  const [a, b] = [MID[i], MID[i + 1]];
  const t = (s - a.s) / (b.s - a.s);
  out.yaw = lerp(yaws[i], yaws[i + 1], t);
  out.gap = lerp(a.gap, b.gap, clamp(t, 0, 1));
  out.x = lerp(a.x, b.x, t) + Math.cos(out.yaw) * d;
  out.z = lerp(a.z, b.z, t) - Math.sin(out.yaw) * d;
  out.y = heightAt(s);
  return out;
}
export interface Along {
  s: number;
  d: number;
}
/** How far along the highway and how far beside its middle a place is */
export function along(x: number, z: number, out: Along = { s: 0, d: 0 }): Along {
  let i = clamp(Math.floor((z - Z0) / STEP), 0, MID.length - 2);
  // (the line leans: twice is more than enough to land on the right piece)
  for (let k = 0; k < 3; k++) {
    const [a, b] = [MID[i], MID[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz);
    const to = clamp(i + Math.floor(t), 0, MID.length - 2);
    if (to === i || k === 2) {
      const yaw = lerp(yaws[i], yaws[i + 1], clamp(t, 0, 1));
      const [mx, mz] = [a.x + dx * t, a.z + dz * t];
      out.s = a.s + (b.s - a.s) * t;
      out.d = (x - mx) * Math.cos(yaw) - (z - mz) * Math.sin(yaw);
      return out;
    }
    i = to;
  }
  return out;
}
const _a: Along = { s: 0, d: 0 };
/** How far along the highway the line z = `z` is */
export const sOf = (z: number): number => along(xAt(EAST, clamp(z, Z0, Z1)) - 4, z, { ..._a }).s;

// ---------------------------------------------------------------- the climbs
/** Where it climbs over a cross road: the middle of each bridge, and half its length */
export const BRIDGES: ReadonlyArray<{ s: number; half: number }> = ROADS.out.filter((w) => w.bridge).map((w) => {
  const l = line([w]);
  const [a, b] = [along(...l[0], { s: 0, d: 0 }).s, along(...l[l.length - 1], { s: 0, d: 0 }).s];
  return { s: (a + b) / 2, half: Math.abs(b - a) / 2 };
});
export function heightAt(s: number): number {
  let y = 0;
  for (const b of BRIDGES) {
    const out = Math.abs(s - b.s) - b.half - RISE.deck;
    if (out < RISE.ramp) y = Math.max(y, RISE.high * (out <= 0 ? 1 : smooth(1 - out / RISE.ramp)));
  }
  return y;
}

// ---------------------------------------------------------------- what stands along it
/** One can ride from here to here: barricades at both ends, the road goes on behind them into the haze */
export const ENDS = { from: sOf(-470), to: sOf(3250) } as const;
/**
 * Where the middle opens and one can go over to the other carriageway: at the service road's own end, by the village roads, and every few hundred metres on
 * level ground between the climbs, never on one (where exactly is a guess: such gaps are not mapped; that there are many is what the owner's film shows)
 */
export const OPENINGS: ReadonlyArray<{ s: number; half: number }> = [-372, -110, 120, 338, 850, 1110, 1385, 2060, 2330, 2604, 2790].map((z) => ({ s: sOf(z), half: 10 }));
export const isOpen = (s: number, more = 0): boolean => OPENINGS.some((o) => Math.abs(s - o.s) < o.half + more);
/** The middle, as the film has it: striped barriers with green blinds between the two, or earth and bushes behind a painted kerb and steel rails */
export const BARRIERS: ReadonlyArray<readonly [number, number]> = [[-1e9, 1330], [2160, 2540], [3085, 3440], [3820, 1e9]];
export const barriered = (s: number): boolean => BARRIERS.some(([a, b]) => s > a && s < b);
/** Where houses and shops stand along it (a guess from where the villages are) */
export const TOWNS: ReadonlyArray<readonly [number, number]> = [[690, 2170], [2650, 3330], [3540, 4470]];
const townAt = (s: number): number => TOWNS.reduce((k, [a, b]) => Math.max(k, Math.min(1, Math.max(0, Math.min(s - a, b - s) / 24))), 0);
export const inTown = (s: number): boolean => townAt(s) >= 1;
/** How far beside the middle one can ride at `s`, to the left (1) or the right: up to the hedge, or the shops */
export const sideLimit = (s: number, side: number): number => lerp(ROAD.limit, side > 0 && s < 1450 ? 21.3 : ROAD.town, townAt(s));
/** The service road's own way onto the highway: no rail, tar from edge to edge */
export const SLIP = { from: sOf(-392), to: sOf(-340) } as const;
export interface Rail {
  side: 1 | -1;
  from: number;
  to: number;
  /** the yellow railing between the service road and the highway */
  fence?: true;
}
/** Steel rails beside the service road, and along every climb on both sides (a parapet over the cross road) */
export const RAILS: readonly Rail[] = (() => {
  const out: Rail[] = [];
  const near = BRIDGES[0].s + BRIDGES[0].half + RISE.deck + RISE.ramp - 24;
  const climb = BRIDGES[0].s - BRIDGES[0].half - RISE.deck - RISE.ramp + 24;
  out.push({ side: 1, from: SLIP.to, to: climb, fence: true }, { side: 1, from: climb, to: near });
  BRIDGES.forEach((b, i) => {
    const reach = b.half + RISE.deck + RISE.ramp - 24;
    if (i) out.push({ side: 1, from: b.s - reach, to: b.s + reach });
    out.push({ side: -1, from: b.s - reach, to: b.s + reach });
  });
  return out;
})();
export const railOff = (gap: number): number => gap + ROAD.half + ROAD.rail;

// ---------------------------------------------------------------- the two roads that lead to it
export interface Road {
  path: P2[];
  /** how far along each point is, and the whole */
  cum: number[];
  length: number;
  half: number;
}
/** A line with its corners rounded, a point every `step` */
function roadOf(raw: readonly P2[], half: number, step = 5, reach = 2, keep: (p: P2) => boolean = () => true): Road {
  const cum0 = [0];
  for (let i = 1; i < raw.length; i++) cum0.push(cum0[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = cum0[cum0.length - 1];
  const n = Math.max(2, Math.round(total / step));
  const even: P2[] = [];
  for (let i = 0, k = 0; i <= n; i++) {
    const s = (total * i) / n;
    while (k < raw.length - 2 && cum0[k + 1] < s) k++;
    const t = (s - cum0[k]) / (cum0[k + 1] - cum0[k] || 1);
    even.push([lerp(raw[k][0], raw[k + 1][0], t), lerp(raw[k][1], raw[k + 1][1], t)]);
  }
  const xs = round(even.map((p) => p[0]), reach);
  const zs = round(even.map((p) => p[1]), reach);
  const path = xs.map((x, i): P2 => [x, zs[i]]).filter(keep);
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return { path, cum, length: cum[cum.length - 1], half };
}

/** The road past the gate, from the gate (east of it a barricade) out to the service road */
const MAIN = line(ROADS.village);
export const VILLAGE: Road = roadOf(MAIN[0][0] < -200 ? [...MAIN].reverse() : MAIN, ROAD.village, 5, 2, ([x]) => x < -14);
/** Where the two meet, and the gate's own mouth onto the road */
export const JUNCTION: P2 = VILLAGE.path[VILLAGE.path.length - 1];
export const MOUTH: { from: P2; to: P2; half: number } = { from: [-37.6, 180], to: [-39.4, 197], half: 3.1 };

/** Beside the highway's own rail, however near it was mapped */
const besideHighway = (raw: readonly P2[], half: number): P2[] =>
  raw.map((p) => {
    const q = along(...p, { s: 0, d: 0 });
    const g = at(q.s).gap;
    const least = railOff(g) + 0.75 + half;
    const r = at(q.s, Math.sign(q.d) * Math.max(Math.abs(q.d), least));
    return [r.x, r.z];
  });
/** The service road, from past the junction north to the hairpin. South of the junction it is shut (`SHUT`) */
const SERVICE_RAW = line(ROADS.service);
const SERVICE_NORTH = SERVICE_RAW[0][1] < 0 ? [...SERVICE_RAW].reverse() : SERVICE_RAW;
/** the last bit is the turn itself: the tar from edge to edge (`SLIP`) has it */
export const SERVICE: Road = roadOf(besideHighway(roadOf(SERVICE_NORTH.filter(([, z]) => z < 330), ROAD.service, 6, 1).path.filter(([, z]) => z > -384), ROAD.service), ROAD.service, 6, 3);
/** Barricades: beyond the gate towards the east, beyond the junction towards the south (z), and at both ends of the highway */
export const SHUT = { east: -21, south: JUNCTION[1] + 26 } as const;

/** How far a place is from a road, and the nearest point of its middle */
export interface Off {
  off: number;
  x: number;
  z: number;
  at: number;
}
export function offRoad(r: Road, x: number, z: number, out: Off = { off: 0, x: 0, z: 0, at: 0 }): Off {
  const { path, cum } = r;
  let best = Infinity;
  // (written out plainly: it is asked for thousands of places when the road is laid, and every frame of a ride)
  for (let i = 1; i < path.length; i++) {
    const [p, q] = [path[i - 1], path[i]];
    const ax = p[0];
    const az = p[1];
    const dx = q[0] - ax;
    const dz = q[1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const px = ax + dx * t;
    const pz = az + dz * t;
    const d = (px - x) * (px - x) + (pz - z) * (pz - z);
    if (d < best) {
      best = d;
      out.x = px;
      out.z = pz;
      out.at = cum[i - 1] + (cum[i] - cum[i - 1]) * t;
    }
  }
  out.off = Math.sqrt(best);
  return out;
}
/** Whether a place is nearer a line than `reach`: what `offRoad` would say, without the sums for all of it that is plainly further away */
export function nearRoad(path: readonly P2[], x: number, z: number, reach: number): boolean {
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1];
    const q = path[i];
    const ax = p[0];
    const az = p[1];
    const bx = q[0];
    const bz = q[1];
    if ((ax < bx ? ax : bx) - x > reach || x - (ax > bx ? ax : bx) > reach || (az < bz ? az : bz) - z > reach || z - (az > bz ? az : bz) > reach) continue;
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const [ex, ez] = [ax + dx * t - x, az + dz * t - z];
    if (Math.sqrt(ex * ex + ez * ez) < reach) return true;
  }
  return false;
}

// ---------------------------------------------------------------- the ride, from the gate
/** Where on a road somebody is who has come `at` units along it */
export function roadAt(r: Road, at: number, out: { x: number; z: number; yaw: number }): { x: number; z: number; yaw: number } {
  const { path, cum } = r;
  let [lo, hi] = [0, cum.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= at) lo = m;
    else hi = m;
  }
  const t = clamp((at - cum[lo]) / (cum[hi] - cum[lo] || 1), 0, 1);
  const way = (i: number) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  const [w0, w1] = [way(lo), way(hi)];
  out.x = lerp(path[lo][0], path[hi][0], t);
  out.z = lerp(path[lo][1], path[hi][1], t);
  out.yaw = w0 + Math.atan2(Math.sin(w1 - w0), Math.cos(w1 - w0)) * t;
  return out;
}
/** The two as one, from a little way past the gate round the corner to the hairpin: what the slow traffic there rides along */
export const LINK: Road = roadOf([...VILLAGE.path.filter(([x]) => x < -52), ...SERVICE.path.filter(([, z]) => z < JUNCTION[1] - 3)], ROAD.service, 4, 3);

/** Where the timer stops: abreast of the temple (which stands 83 m off the road) */
export const TEMPLE: P2 = osmToCampus(79.6570572, 11.9189832);
export const FINISH = sOf(TEMPLE[1] - 14);
/** A metre is so many units (osmToCampus) */
export const PER_METRE = 0.7727;
/** The way out, in units from the gate: village road, service road, highway */
const JOIN = SLIP.from + (SLIP.to - SLIP.from) * 0.4;
const GATE_AT = offRoad(VILLAGE, ...MOUTH.to).at;
const SERVICE_AT = offRoad(SERVICE, ...JUNCTION).at;
export const LEGS = { village: VILLAGE.length - GATE_AT, service: VILLAGE.length - GATE_AT + SERVICE.length - SERVICE_AT } as const;
export const TOTAL = LEGS.service + FINISH - JOIN;
const _o: Off = { off: 0, x: 0, z: 0, at: 0 };
/** Units from the gate along the way out for somebody at (x, z), whichever of the three roads they are on. Behind the gate: 0 */
export function wayAt(x: number, z: number): number {
  const { s, d } = along(x, z, _a);
  const v = offRoad(VILLAGE, x, z, _o);
  const [vOff, vAt] = [v.off, v.at];
  const e = offRoad(SERVICE, x, z, _o);
  const onHighway = Math.abs(d) < railOff(at(s, 0, _spot).gap) + 0.2;
  if ((onHighway && s >= SLIP.from - 80) || z > 330) return LEGS.service + Math.max(0, s - JOIN);
  if (vOff < e.off || x > -300) return Math.max(0, vAt - GATE_AT);
  return LEGS.village + Math.max(0, e.at - SERVICE_AT);
}
const _spot: Spot = { x: 0, z: 0, yaw: 0, gap: 0, y: 0 };
/** And the other way round: the place on the road `way` units from the gate; on the highway so far beside its middle as `beside` says */
export function placeOnWay(way: number, out: { x: number; z: number }, beside?: number): { x: number; z: number } {
  if (way < LEGS.service) {
    const p = way < LEGS.village ? roadAt(VILLAGE, GATE_AT + way, _r) : roadAt(SERVICE, SERVICE_AT + way - LEGS.village, _r);
    out.x = p.x;
    out.z = p.z;
  } else {
    const s = JOIN + way - LEGS.service;
    const p = at(s, beside ?? at(s, 0, _spot).gap + ROAD.half / 2, _spot);
    out.x = p.x;
    out.z = p.z;
  }
  return out;
}
const _r = { x: 0, z: 0, yaw: 0 };

/** The places on the way, by how far from the gate; the last is the finish. Their names are the map's own */
export type PlaceId = 'highway' | 'madagadipet' | 'thirubuvanai' | 'thiruvandarkoil';
export const PLACES: ReadonlyArray<{ id: PlaceId; at: number }> = [
  { id: 'highway', at: LEGS.service },
  { id: 'madagadipet', at: LEGS.service + BRIDGES[0].s - JOIN },
  { id: 'thirubuvanai', at: LEGS.service + BRIDGES[1].s - JOIN },
  { id: 'thiruvandarkoil', at: TOTAL },
];

// ---------------------------------------------------------------- drawn only
/** The service roads that run beside the highway further on, each kept clear of its rail, and the roads that join or cross it */
export const BESIDE: readonly P2[][] = ROADS.beside.map((w) => besideHighway(roadOf(line([w]).filter(([, z]) => z > 330 || w.id === ROADS.beside[0].id), 2.2, 9, 1).path.filter(([, z]) => z < 4300), 2.2));
export const SIDE_ROADS: ReadonlyArray<{ path: P2[]; half: number }> = ROADS.side.map((w) => ({
  path: line([w]),
  half: w.highway === 'primary' ? 3 : w.highway === 'secondary' ? 2.7 : w.highway === 'tertiary' ? 2.4 : 1.8,
}));
/** How far off the middle those beside it are, left and right, a number every eight units of `s` (NaN: none): their tar is tar to ride on too */
const OFF_STEP = 8;
const besideOff = [1, -1].map((side) => {
  const out = new Float32Array(Math.ceil(LENGTH / OFF_STEP) + 1).fill(NaN);
  for (const path of BESIDE) for (let i = 1; i < path.length; i++) {
    const [p, q] = [along(...path[i - 1], { s: 0, d: 0 }), along(...path[i], { s: 0, d: 0 })];
    if (Math.sign(p.d) !== side || Math.sign(q.d) !== side || Math.abs(q.s - p.s) < 0.01) continue;
    for (let k = Math.ceil(Math.min(p.s, q.s) / OFF_STEP); k * OFF_STEP <= Math.max(p.s, q.s); k++) if (k >= 0 && k < out.length) out[k] = lerp(p.d, q.d, (k * OFF_STEP - p.s) / (q.s - p.s));
  }
  return out;
});
export const BESIDE_HALF = 2.1;
export const onBeside = (s: number, d: number): boolean => Math.abs(d - besideOff[d > 0 ? 0 : 1][Math.round(s / OFF_STEP)]) < BESIDE_HALF + 0.3;
