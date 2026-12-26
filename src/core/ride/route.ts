import * as THREE from 'three';

/**
 * Where the Campus Ride goes: one endless line over the campus's own roads, so the player, the traffic and the goals are all a distance along it
 * and an offset to its side. From the Arch Gate up the avenue, once round the campus (the Main Gate first, or the West Parking first, turn and turn
 * about), back down the avenue and round before the gate. Every point is on the paved way: verify walks the whole line against everything solid.
 * Campus units, the ground at y 0; `off` is to the right of the way you ride (keep left: the near lane is negative)
 */
export type StationId = 'arch' | 'plaza' | 'mainGate' | 'apj' | 'eastRoad' | 'auditorium' | 'canteen' | 'parking' | 'nandhini';

type P = readonly [number, number];

/** Up the middle of the avenue, from the junction down to the forecourt (south/avenue.ts AVENUE_LINE) */
const AVENUE: readonly P[] = [[-32.6, 54], [-28.7, 65.5], [-26.6, 74], [-26.2, 82], [-26.2, 98], [-26.3, 110], [-27.2, 121], [-29.8, 131], [-33.2, 139.5]];
/** Round before the gate, in the forecourt: down its left, round the palm's planter on the campus's side, and up again */
const TURN: readonly P[] = [
  [-36.1, 147], [-36.78, 151.21], [-36.79, 154.63], [-37.04, 156.84], [-39.13, 159.15], [-41.22, 159.7], [-43.71, 158.97], [-45.3, 156.82], [-45.45, 155.22], [-44.94, 153.42], [-42.43, 150.71], [-41.35, 145.96],
  [-37.9, 143.2],
];
/** Once round, by the Main Gate first: gate road, east road, the avenue before the canteen, west road */
const ROUND: readonly P[] = [
  [-33.4, 46.5], [-30.6, 39.6], [-25.4, 34], [-17.5, 28.2], [-9.5, 21.7], [0, 18.8], [10, 18], [28, 17.1], [40, 16.9], [47.6, 16.2], [52.4, 11.6], [53.7, 3], [53.9, -20], [53.9, -26], [53.2, -46],
  [53, -55.6], [50, -60.5], [45, -61.7], [36, -61.5], [10, -61.4], [-20, -61.4], [-35, -61.4], [-44, -58.6], [-46.7, -50], [-46.5, -24], [-45.6, -2], [-42.8, 16], [-38.4, 30.5], [-34.6, 44],
];

/** The places a goal can stand: beside which point of the road */
export const STATIONS: Record<StationId, P> = {
  arch: [-35.6, 144.8],
  plaza: [-26.2, 86],
  nandhini: [-29.6, 62.8],
  mainGate: [0, 18.8],
  apj: [31, 17],
  eastRoad: [53.9, -14],
  auditorium: [33, -61.4],
  canteen: [3, -61.4],
  parking: [-46.6, -32],
};

/** Units between two samples of the line */
export const ROUTE_STEP = 0.5;
/** How far a rider may go to either side of the middle; round the turn at the gate there is less room */
export const SIDE = { road: 2.05, turn: 1.1 } as const;

export interface RoutePoint {
  x: number;
  z: number;
  /** heading: x = sin, z = cos */
  yaw: number;
  /** how sharply it bends here, 1 / radius, + to the left of the way you ride */
  bend: number;
  side: number;
}
export interface Goal {
  /** distance along the route */
  s: number;
  station: StationId;
}
export interface Route {
  length: number;
  xs: Float32Array;
  zs: Float32Array;
  yaws: Float32Array;
  bends: Float32Array;
  sides: Float32Array;
  goals: Goal[];
  /** the middles of the turns at the gate, distances along the route */
  turns: number[];
}

/** Evenly spaced points along a smooth line through `pts` */
function sample(pts: readonly P[]): P[] {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = pts.length * 24;
  return curve.getSpacedPoints(Math.round(curve.getLength() / ROUTE_STEP)).map((p) => [p.x, p.z] as const);
}

/** Which stations are worth a goal on each way round, in the order you come by them */
const ON_ROUND: Record<'gate' | 'west', readonly StationId[]> = {
  gate: ['mainGate', 'apj', 'eastRoad', 'auditorium', 'canteen', 'parking'],
  west: ['parking', 'canteen', 'auditorium', 'eastRoad', 'apj', 'mainGate'],
};

/**
 * `laps` whole laps (a lap is some 610 units, three quarters of a minute's ride), the first by the Main Gate. `random` picks the goals: the first is always
 * the Main Gate (the 8:30 attendance), then some of the places on the way, 60 to 170 units apart
 */
export function buildRoute(laps: number, random: () => number): Route {
  const pts: P[] = [...TURN.slice(10)];
  for (let i = 0; i < laps; i++) {
    const round = i % 2 === 0 ? ROUND : [...ROUND].reverse();
    pts.push(...[...AVENUE].reverse(), ...round, ...AVENUE, ...TURN);
  }
  const line = sample(pts);
  const n = line.length;
  const r: Route = {
    length: (n - 1) * ROUTE_STEP, xs: new Float32Array(n), zs: new Float32Array(n), yaws: new Float32Array(n), bends: new Float32Array(n), sides: new Float32Array(n), goals: [], turns: [],
  };
  line.forEach(([x, z], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n - 1, i + 1)]];
    r.xs[i] = x;
    r.zs[i] = z;
    r.yaws[i] = Math.atan2(b[0] - a[0], b[1] - a[1]);
    r.sides[i] = z > 146.5 ? SIDE.turn : SIDE.road;
  });
  for (let i = 0; i < n; i++) {
    const [a, b] = [r.yaws[Math.max(0, i - 3)], r.yaws[Math.min(n - 1, i + 3)]];
    r.bends[i] = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / (6 * ROUTE_STEP);
  }
  // the room eases in and out, never a step
  for (let pass = 0; pass < 6; pass++) for (let i = 1; i < n - 1; i++) r.sides[i] = Math.min(r.sides[i], (r.sides[i - 1] + r.sides[i] + r.sides[i + 1]) / 3);

  // where the route comes by each station, in order
  const from = (s: number, [x, z]: P, within: number): number => {
    let best = -1;
    let d = 9;
    for (let i = Math.max(0, Math.floor(s / ROUTE_STEP)); i < n && i * ROUTE_STEP < s + within; i++) {
      const e = Math.hypot(r.xs[i] - x, r.zs[i] - z);
      if (e < d) {
        d = e;
        best = i;
      } else if (best >= 0 && e > d + 6) break;
    }
    return best < 0 ? -1 : best * ROUTE_STEP;
  };
  let s = 0;
  const passes: Goal[] = [];
  for (let lap = 0; lap < laps; lap++) {
    const order: StationId[] = [...(lap > 0 ? (['plaza', 'nandhini'] as const) : []), ...ON_ROUND[lap % 2 === 0 ? 'gate' : 'west'], 'nandhini', 'plaza', 'arch'];
    for (const station of order) {
      const at = from(s, STATIONS[station], 520);
      if (at < 0) continue;
      passes.push({ s: at, station });
      s = at + 2;
    }
  }
  let last = 0;
  let first = true;
  for (let i = 0; i < passes.length; i++) {
    const p = passes[i];
    const gap = p.s - last;
    if (first) {
      if (p.station !== 'mainGate') continue;
      first = false;
    } else if (gap < 62) continue;
    // a place near enough is skipped now and then, never so that the next leg grows past 170
    else if (gap < 120 && random() < 0.35 && passes[i + 1] && passes[i + 1].s - last < 170) continue;
    r.goals.push(p);
    last = p.s;
  }
  for (let i = 1; i < n - 1; i++) if (r.zs[i] > 154 && r.zs[i] >= r.zs[i - 1] && r.zs[i] > r.zs[i + 1]) r.turns.push(i * ROUTE_STEP);
  return r;
}

const turned = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** The middle of the road at `s` */
export function pointAt(r: Route, s: number, out: RoutePoint): RoutePoint {
  const f = Math.max(0, Math.min(r.xs.length - 1.001, s / ROUTE_STEP));
  const i = Math.floor(f);
  const t = f - i;
  out.x = r.xs[i] + (r.xs[i + 1] - r.xs[i]) * t;
  out.z = r.zs[i] + (r.zs[i + 1] - r.zs[i]) * t;
  out.yaw = turned(r.yaws[i], r.yaws[i + 1], t);
  out.bend = r.bends[i] + (r.bends[i + 1] - r.bends[i]) * t;
  out.side = r.sides[i] + (r.sides[i + 1] - r.sides[i]) * t;
  return out;
}
export const newRoutePoint = (): RoutePoint => ({ x: 0, z: 0, yaw: 0, bend: 0, side: SIDE.road });

/** `off` to the right of the way (x = sin yaw, z = cos yaw; its right is -cos yaw, sin yaw) */
export const beside = (p: { x: number; z: number; yaw: number }, off: number): [number, number] => [p.x - Math.cos(p.yaw) * off, p.z + Math.sin(p.yaw) * off];

/**
 * How far an oncoming vehicle is from the turn at the gate, if it is in it (`TURN_REACH`): nobody comes round that corner the wrong way, they come in and
 * go out through the Arch Gate instead, straight on from the edge of the turn. null: on the road like everyone
 */
export const TURN_REACH = 26;
export function throughGate(r: Route, s: number): { edge: number; beyond: number } | null {
  for (const t of r.turns) {
    const d = s - t;
    if (Math.abs(d) < TURN_REACH) return { edge: t + Math.sign(d || 1) * TURN_REACH, beyond: TURN_REACH - Math.abs(d) };
  }
  return null;
}
