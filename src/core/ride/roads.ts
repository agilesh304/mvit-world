import * as THREE from 'three';

/**
 * The campus's roads for the Campus Ride: a small network of lines down the middle of everything one can ride along. The player is never tied to it:
 * it tells the arrow which way to point (`wayTo`, `cueOf`), gives the traffic its rounds (`circuits`) and says where the goals stand. Campus units, the
 * ground at y 0; a heading is x = sin, z = cos, and a bigger one is further to the left. Keep left. Verify walks every line against everything solid
 */
export type StationId = 'arch' | 'plaza' | 'mainGate' | 'apj' | 'eastRoad' | 'auditorium' | 'canteen' | 'parking' | 'nandhini' | 'porch';

type P = readonly [number, number];
export const turnTo = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------------------------------------------------------------- the lines
/** Where lines meet: the junction by the Black Steps, the canteen road's mouth, the forecourt, before the Arch Gate, the Main Gate, the West Parking... */
const J: P = [-33.6, 45.5];
const N: P = [-29.6, 62.8];
const F: P = [-33.2, 139.5];
const A: P = [-41.22, 159.7];
const G: P = [0, 18.8];
const W: P = [-46.6, -30];
const C: P = [0, 7.4];
const B: P = [0, -7.6];
const K: P = [6.6, 39.7];
const Q: P = [2.2, 48.3];
const S: P = [10.6, 48.7];

/** Up the avenue from the junction down to the forecourt (south/avenue.ts AVENUE_LINE) */
const AVENUE: readonly P[] = [N, [-28.7, 65.5], [-26.6, 74], [-26.2, 82], [-26.2, 98], [-26.3, 110], [-27.2, 121], [-29.8, 131], F];
/** Round before the gate: down its left, round the palm's planter on the campus's side, and up again */
const TURN: readonly P[] = [F, [-36.1, 147], [-36.78, 151.21], [-36.79, 154.63], [-37.04, 156.84], [-39.13, 159.15], A];
const TURN_BACK: readonly P[] = [A, [-43.71, 158.97], [-45.3, 156.82], [-45.45, 155.22], [-44.94, 153.42], [-42.43, 150.71], [-41.35, 145.96], [-37.9, 143.2], F];
const GATE_ROAD: readonly P[] = [J, [-30.6, 39.6], [-25.4, 34], [-17.5, 28.2], [-9.5, 21.7], G];
/** East past APJ Space, the east road, the avenue before the canteen, down to the West Parking */
const ROUND: readonly P[] = [
  G, [10, 18], [28, 17.1], [40, 16.9], [47.6, 16.2], [52.4, 11.6], [53.7, 3], [53.9, -20], [53.9, -26], [53.2, -46], [53, -55.6], [50, -60.5], [45, -61.7], [36, -61.5], [10, -61.4], [-20, -61.4], [-35, -61.4], [-44, -58.6],
  [-46.7, -50], W,
];
const WEST_ROAD: readonly P[] = [W, [-46.5, -24], [-45.6, -2], [-42.8, 16], [-38.4, 30.5], [-35.2, 41], J];

/** `half`: how far to either side of the middle is road; `lane`: where to keep, left of the middle (0: too narrow for sides) */
interface Line {
  half: number;
  lane: number;
  pts: readonly P[];
}
const ROAD = { half: 2.4, lane: 1.2 } as const;
const WALK = { half: 1.3, lane: 0 } as const;
const LINES: readonly Line[] = [
  { ...ROAD, pts: [J, [-32.6, 54], N] },
  { ...ROAD, pts: AVENUE },
  { half: 1.5, lane: 0, pts: TURN },
  { half: 1.5, lane: 0, pts: TURN_BACK },
  { ...ROAD, pts: GATE_ROAD },
  { ...ROAD, pts: ROUND },
  { ...ROAD, pts: WEST_ROAD },
  // in between the parked cars
  { half: 1.8, lane: 0, pts: [W, [-42, -29.8], [-36.4, -29.6]] },
  // through the Main Gate, and round the Buddha to the Main Block's steps, by either side
  { ...WALK, pts: [G, [0, 13], C] },
  { ...WALK, pts: [C, [4.6, 5.2], [6.9, 0], [5.2, -5], B] },
  { ...WALK, pts: [C, [-4.6, 5.2], [-6.9, 0], [-5.2, -5], B] },
  // Central Park's walk down to the globe, round it, and on to Nandhini Canteen or out to the avenue
  { ...WALK, pts: [G, [2.6, 23], [5, 30], [6.4, 36], K] },
  { ...WALK, pts: [K, [2.4, 41.6], [1.2, 45], Q] },
  { ...WALK, pts: [K, [10.8, 41.6], [12, 45], S] },
  { ...WALK, pts: [Q, [4.2, 49.8], [6.6, 50.4], [9, 49.8], S] },
  { ...WALK, pts: [S, [10.4, 52], [10.2, 57.2]] },
  { ...WALK, pts: [Q, [-1.2, 52.6], [-3.6, 57.2], [-7, 61.4], [-12, 63], [-20, 63.5], N] },
];

/** The places a goal can stand: beside which point of the roads */
export const STATIONS: Record<StationId, P> = {
  arch: [-36.4, 148.6],
  plaza: [-26.2, 86],
  nandhini: [10.2, 56.6],
  mainGate: [2, 18.66],
  porch: [0, -7.6],
  apj: [31, 17],
  eastRoad: [53.9, -14],
  auditorium: [33, -61.4],
  canteen: [3, -61.4],
  parking: [-37.4, -29.6],
};
export const STATION_IDS = Object.keys(STATIONS) as StationId[];

export interface Road extends Line {
  id: number;
  a: number;
  b: number;
  length: number;
  xs: Float32Array;
  zs: Float32Array;
  yaws: Float32Array;
}
/** A place on the network: which road, how far along */
export interface OnRoad {
  road: number;
  s: number;
  /** how far off its middle */
  off: number;
}
export interface Station extends OnRoad {
  id: StationId;
  x: number;
  z: number;
  yaw: number;
  half: number;
}
export interface RoadNet {
  roads: Road[];
  nodes: P[];
  stations: Record<StationId, Station>;
}

/** Units between two samples of a road, and of a circuit */
export const ROAD_STEP = 1;
export const CIRCUIT_STEP = 0.5;

function evenly(pts: readonly P[], step: number, closed = false): { xs: Float32Array; zs: Float32Array; yaws: Float32Array; length: number } {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
  curve.arcLengthDivisions = pts.length * 24;
  const length = curve.getLength();
  const n = Math.max(2, Math.round(length / step));
  const at = curve.getSpacedPoints(n);
  const [xs, zs, yaws] = [new Float32Array(n + 1), new Float32Array(n + 1), new Float32Array(n + 1)];
  at.forEach((p, i) => {
    xs[i] = p.x;
    zs[i] = p.z;
    const [a, b] = closed ? [at[(i - 1 + n) % n], at[(i + 1) % n]] : [at[Math.max(0, i - 1)], at[Math.min(n, i + 1)]];
    yaws[i] = Math.atan2(b.x - a.x, b.z - a.z);
  });
  return { xs, zs, yaws, length };
}

let net: RoadNet | null = null;
/** The whole network, sampled once */
export function campusRoads(): RoadNet {
  if (net) return net;
  const nodes: P[] = [];
  const nodeOf = (p: P): number => {
    const i = nodes.findIndex((q) => q[0] === p[0] && q[1] === p[1]);
    return i >= 0 ? i : nodes.push(p) - 1;
  };
  const roads = LINES.map((l, id): Road => ({ ...l, id, a: nodeOf(l.pts[0]), b: nodeOf(l.pts[l.pts.length - 1]), ...evenly(l.pts, ROAD_STEP) }));
  net = { roads, nodes, stations: {} as Record<StationId, Station> };
  const at: Spot = newSpot();
  for (const id of STATION_IDS) {
    const on = nearestRoad(net, STATIONS[id][0], STATIONS[id][1]);
    spotAt(net.roads[on.road], on.s, at);
    net.stations[id] = { ...on, id, x: at.x, z: at.z, yaw: at.yaw, half: net.roads[on.road].half + 0.5 };
  }
  return net;
}

export interface Spot {
  x: number;
  z: number;
  yaw: number;
}
export const newSpot = (): Spot => ({ x: 0, z: 0, yaw: 0 });

/** The middle of a road (or a circuit) at `s` along it */
export function spotAt(r: { xs: Float32Array; zs: Float32Array; yaws: Float32Array; length: number }, s: number, out: Spot): Spot {
  const n = r.xs.length - 1;
  const f = Math.max(0, Math.min(n - 1e-4, (s / r.length) * n));
  const i = Math.floor(f);
  const t = f - i;
  out.x = r.xs[i] + (r.xs[i + 1] - r.xs[i]) * t;
  out.z = r.zs[i] + (r.zs[i + 1] - r.zs[i]) * t;
  out.yaw = r.yaws[i] + turnTo(r.yaws[i], r.yaws[i + 1]) * t;
  return out;
}
/** `off` to the right of a heading (x = sin yaw, z = cos yaw; its right is -cos yaw, sin yaw) */
export const beside = (p: Spot, off: number): [number, number] => [p.x - Math.cos(p.yaw) * off, p.z + Math.sin(p.yaw) * off];

/** The nearest place on any road; `stay`: a road to keep to unless another is clearly nearer (where two meet the arrow does not flicker) */
export function nearestRoad(n: RoadNet, x: number, z: number, stay = -1): OnRoad {
  let best: OnRoad = { road: 0, s: 0, off: Infinity };
  let least = Infinity;
  for (const r of n.roads) {
    const bias = r.id === stay ? 1.2 : 0;
    const last = r.xs.length - 1;
    for (let i = 0; i < last; i++) {
      const [ax, az] = [r.xs[i], r.zs[i]];
      const [dx, dz] = [r.xs[i + 1] - ax, r.zs[i + 1] - az];
      // too far for its nearest point to win: the next few are no nearer
      const far = Math.hypot(ax - x, az - z);
      if (far > least + 14) {
        i += Math.min(10, Math.floor((far - least - 2) / ROAD_STEP / 1.2));
        continue;
      }
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d - bias < least) {
        least = d - bias;
        best = { road: r.id, s: ((i + t) / last) * r.length, off: d };
      }
    }
  }
  return best;
}

/** One stretch of a way: along road `road` from `s0` to `s1` (backwards when s1 < s0) */
export interface Stretch {
  road: number;
  s0: number;
  s1: number;
}
export interface Way {
  stretches: Stretch[];
  length: number;
}
/** Turning round costs this much way: the arrow rather sends you on round the campus than back, when it is about as far */
const ROUND_ABOUT = 26;

/** The shortest way from one place to another for someone heading `yaw` (null: either way is as good) */
export function wayTo(n: RoadNet, from: OnRoad, to: OnRoad, yaw: number | null): Way {
  const r = n.roads[from.road];
  spotAt(r, from.s, _at);
  const facing = yaw === null ? 0 : Math.cos(turnTo(_at.yaw, yaw));
  /** leaving along the road (+1) or against it (-1) */
  const start = (dir: 1 | -1) => (facing * dir < -0.35 ? ROUND_ABOUT : 0);
  const cost = n.nodes.map(() => Infinity);
  const by = n.nodes.map((): Stretch | null => null);
  const before = n.nodes.map(() => -1);
  const done = n.nodes.map(() => false);
  cost[r.b] = r.length - from.s + start(1);
  by[r.b] = { road: r.id, s0: from.s, s1: r.length };
  if (from.s + start(-1) < cost[r.a]) {
    cost[r.a] = from.s + start(-1);
    by[r.a] = { road: r.id, s0: from.s, s1: 0 };
  }
  for (let k = 0; k < n.nodes.length; k++) {
    let at = -1;
    for (let i = 0; i < cost.length; i++) if (!done[i] && Number.isFinite(cost[i]) && (at < 0 || cost[i] < cost[at])) at = i;
    if (at < 0) break;
    done[at] = true;
    for (const e of n.roads) {
      if (e.a !== at && e.b !== at) continue;
      const other = e.a === at ? e.b : e.a;
      if (cost[at] + e.length < cost[other]) {
        cost[other] = cost[at] + e.length;
        by[other] = e.a === at ? { road: e.id, s0: 0, s1: e.length } : { road: e.id, s0: e.length, s1: 0 };
        before[other] = at;
      }
    }
  }
  const goal = n.roads[to.road];
  let end = -1;
  let least = Infinity;
  let last: Stretch | null = null;
  if (from.road === to.road) {
    least = Math.abs(to.s - from.s) + start(to.s >= from.s ? 1 : -1);
    last = { road: r.id, s0: from.s, s1: to.s };
  }
  for (const [node, s0, d] of [[goal.a, 0, to.s], [goal.b, goal.length, goal.length - to.s]] as const)
    if (cost[node] + d < least) {
      least = cost[node] + d;
      end = node;
      last = { road: goal.id, s0, s1: to.s };
    }
  const stretches: Stretch[] = [last!];
  for (let i = end; i >= 0; i = before[i]) stretches.unshift(by[i]!);
  return { stretches, length: stretches.reduce((sum, t) => sum + Math.abs(t.s1 - t.s0), 0) };
}
const _at = newSpot();

/** The first `reach` units of a way as points, one a unit; `yaw` is the way you go, whichever way the road was drawn */
export interface Track {
  n: number;
  xs: Float32Array;
  zs: Float32Array;
  yaws: Float32Array;
  halves: Float32Array;
  lanes: Float32Array;
  /** the whole way's length, further than the track may reach */
  length: number;
}
export const TRACK_MOST = 90;
export const newTrack = (): Track => ({ n: 0, xs: new Float32Array(TRACK_MOST + 1), zs: new Float32Array(TRACK_MOST + 1), yaws: new Float32Array(TRACK_MOST + 1), halves: new Float32Array(TRACK_MOST + 1), lanes: new Float32Array(TRACK_MOST + 1), length: 0 });
export function trackOf(n: RoadNet, way: Way, out: Track): Track {
  out.n = 0;
  out.length = way.length;
  let next = 0;
  let gone = 0;
  for (const t of way.stretches) {
    const len = Math.abs(t.s1 - t.s0);
    const dir = t.s1 >= t.s0 ? 1 : -1;
    const r = n.roads[t.road];
    while (next <= gone + len && out.n <= TRACK_MOST) {
      spotAt(r, t.s0 + (next - gone) * dir, _at);
      out.xs[out.n] = _at.x;
      out.zs[out.n] = _at.z;
      out.yaws[out.n] = dir > 0 ? _at.yaw : _at.yaw + Math.PI;
      out.halves[out.n] = r.half;
      out.lanes[out.n] = r.lane;
      out.n++;
      next++;
    }
    gone += len;
    if (out.n > TRACK_MOST) break;
  }
  return out;
}

// ---------------------------------------------------------------- the arrow
/** What the direction indicator shows: a turn and how far off it is; `road`: back to the road, `angle` where that is from where you look (+ left) */
export type CueKind = 'straight' | 'left' | 'right' | 'bear-left' | 'bear-right' | 'back' | 'road' | 'here';
export interface Cue {
  kind: CueKind;
  metres: number;
  angle: number;
}
const CUE = { ahead: 70, bear: 0.55, turn: 1.05, back: 2.05, off: 5.2 } as const;
const DEG = Math.PI / 180;

/** What comes next on the way for someone at (x, z) heading `yaw`, `off` the middle of the road by so much */
export function cueOf(t: Track, x: number, z: number, yaw: number, off: number): Cue {
  const metres = Math.round(t.length);
  const at = Math.min(t.n - 1, 5);
  // where the way goes on, from here
  const toWay = turnTo(yaw, Math.atan2(t.xs[at] - x, t.zs[at] - z));
  if (off > CUE.off) return { kind: 'road', metres: Math.round(off), angle: toWay };
  if (t.length < 6) return { kind: 'here', metres, angle: 0 };
  const facing = turnTo(yaw, t.yaws[Math.min(t.n - 1, 3)]);
  if (Math.abs(facing) > CUE.back) return { kind: 'back', metres: 0, angle: facing };
  // in the middle of a turn: it is now
  if (Math.abs(facing) > 48 * DEG && Math.abs(toWay) > 26 * DEG) return { kind: facing > 0 ? 'left' : 'right', metres: 0, angle: facing };
  const last = Math.min(t.n - 1, CUE.ahead);
  for (let i = 0; i + 4 <= last; i++) {
    const end = Math.min(t.n - 1, i + 13);
    const all = turnTo(t.yaws[i], t.yaws[end]);
    if (Math.abs(all) < CUE.bear) continue;
    // it begins where the road first bends, and it is as much of a turn as it comes to
    let from = i;
    while (from < end && Math.abs(turnTo(t.yaws[i], t.yaws[from])) < 0.16) from++;
    let most = all;
    for (let k = end; k <= Math.min(t.n - 1, i + 22); k++) {
      const a = turnTo(t.yaws[i], t.yaws[k]);
      if (Math.sign(a) === Math.sign(all) && Math.abs(a) > Math.abs(most)) most = a;
    }
    const left = most > 0;
    return { kind: Math.abs(most) < CUE.turn ? (left ? 'bear-left' : 'bear-right') : left ? 'left' : 'right', metres: Math.max(0, from - 1), angle: most };
  }
  return { kind: 'straight', metres, angle: 0 };
}

// ---------------------------------------------------------------- the traffic's rounds
/** A closed round the traffic keeps to, `both`: there are people going either way about it */
export interface Circuit {
  length: number;
  xs: Float32Array;
  zs: Float32Array;
  yaws: Float32Array;
  /** how sharply it bends, 1 / radius, + to the left */
  bends: Float32Array;
  both: boolean;
}
let rounds: Circuit[] | null = null;
export function circuits(): Circuit[] {
  if (rounds) return rounds;
  const loop = [...GATE_ROAD.slice(1), ...ROUND.slice(1, -1), ...WEST_ROAD.slice(0, -2)];
  const down: P[] = [J, [-32.6, 54], ...AVENUE, ...TURN.slice(1), ...TURN_BACK.slice(1), ...[...AVENUE.slice(0, -1)].reverse(), [-32.6, 54], J];
  const all: Array<{ pts: readonly P[]; both: boolean }> = [
    // round the campus one way or the other, then down to the Arch Gate and back
    { pts: [...down, ...loop, [-35.2, 41]], both: false },
    { pts: [...down, [-35.2, 41], ...[...loop].reverse()], both: false },
    // and only round and round, sharp left at the junction
    { pts: [...loop, [-36.4, 36.6], [-34.2, 40.2]], both: true },
  ];
  return (rounds = all.map(({ pts, both }) => {
    const line = evenly(pts, CIRCUIT_STEP, true);
    const n = line.xs.length - 1;
    const bends = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) bends[i] = turnTo(line.yaws[(i - 3 + n) % n], line.yaws[(i + 3) % n]) / ((6 * line.length) / n);
    return { ...line, bends, both };
  }));
}
/** The bend at `s` */
export const bendAt = (c: Circuit, s: number): number => c.bends[Math.max(0, Math.min(c.bends.length - 1, Math.round((s / c.length) * (c.bends.length - 1))))];
