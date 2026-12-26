import OSM from '../../data/osm/surroundings-roads.json';
import type { P2 } from '../geo';

/**
 * The public roads round the campus, from OpenStreetMap: the baked file (scripts/osm-roads.mjs) laid onto the game's own plan. Nothing is asked
 * of any server. **Only OpenStreetMap's data and what follows from it is in here**; everything placed by hand (blocks, houses, the pond, the
 * avenue's own line) is in shell.ts and avenue.ts, so the two never mix. Credit: `OSM_CREDIT`, on the title screen, in the credits and on the map
 */
export const OSM_CREDIT: string = OSM.attribution;
export const OSM_LINK: string = OSM.copyrightUrl;
export const OSM_WAYS: ReadonlyArray<{ id: number; highway: string; nodes: number[][] }> = OSM.ways;

/** Metres east and north of a point beside the main block */
const ORIGIN = { lon: 79.627, lat: 11.9223 };
const PER_DEG = { lon: 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180), lat: 110574 };
/**
 * Those metres onto the plan: one turn, one scale (0.773 units a metre) and a shift, a least-squares fit of five places both of them have: two
 * corners of the service road, two of the gate road and the Main Gate (at most 4 units off). The game's +z is the compass's east, more or less
 */
const FIT = { a: 0.13874, b: 0.76017, x: -28.528, z: -9.607 };
/**
 * South of the college the survey pictures OSM was traced from drift away from the satellite pictures the campus is measured on: by the main road they lie
 * 7 to 12 units too far out, more towards the west. `by`: how much at each x, read off the user's pictures of 26 Dec 2026. It grows from nothing at
 * `from` to the whole of it at `to` (the main road) and stays that much beyond, so the lanes still start on the road they leave
 */
const DRIFT = { from: 110, to: 195, by: [[-160, 12.6], [-130, 11.8], [-104, 11.1], [-78, 8.6], [-43, 7.1], [-20, 7.6], [3, 9.2], [46, 9.7], [95, 10.6], [160, 12]] as const };
const driftAt = (x: number): number => {
  const { by } = DRIFT;
  const i = Math.min(by.length - 1, Math.max(1, by.findIndex((q) => q[0] >= x)));
  const [a, b] = [by[i - 1], by[i]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
};
export function osmToCampus(lon: number, lat: number): P2 {
  const e = (lon - ORIGIN.lon) * PER_DEG.lon;
  const n = (lat - ORIGIN.lat) * PER_DEG.lat;
  const x = FIT.a * e + FIT.b * n + FIT.x;
  const z = FIT.b * e - FIT.a * n + FIT.z;
  return [x, z - driftAt(x) * Math.min(1, Math.max(0, (z - DRIFT.from) / (DRIFT.to - DRIFT.from)))];
}

/** Where the world's roads stop: under the treeline that closes the horizon (build/surroundings.ts) */
const EDGE = { x: 0, z: -45, r: 338 };
const outBy = ([x, z]: P2): number => Math.hypot(x - EDGE.x, z - EDGE.z) - EDGE.r;

/** The stretches of a line inside the treeline, cut where they cross it */
function inside(line: readonly P2[]): P2[][] {
  const runs: P2[][] = [];
  let run: P2[] = [];
  const cut = (a: P2, b: P2): P2 => {
    let [lo, hi] = [0, 1]; // a is inside, b is not
    for (let i = 0; i < 20; i++) {
      const m = (lo + hi) / 2;
      if (outBy([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]) < 0) lo = m;
      else hi = m;
    }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };
  line.forEach((p, i) => {
    const was = i > 0 ? line[i - 1] : null;
    if (outBy(p) < 0) {
      if (was && outBy(was) >= 0) run.push(cut(p, was));
      run.push(p);
    } else if (was && outBy(was) < 0) {
      run.push(cut(was, p));
      runs.push(run);
      run = [];
    }
  });
  if (run.length > 1) runs.push(run);
  return runs.filter((r) => r.length > 1);
}

/** The road past the Arch Gate, by its OSM id */
export const MAIN_ROAD_WAY = 340086975;
/** The tree avenue's OSM way: not drawn from here (avenue.ts has it, measured closer), but verify holds the two together */
export const AVENUE_WAY = 1335364454;

export interface OsmRoad {
  id: number;
  path: P2[];
  width: number;
  /** 0 a lane, 1 a road, 2 the road past the gate: the higher one is drawn over the lower */
  rank: 0 | 1 | 2;
}
/** How wide each kind is drawn, units */
const WIDTHS: Readonly<Record<string, readonly [number, OsmRoad['rank']]>> = { secondary: [6.4, 1], unclassified: [5.4, 1], service: [4, 0], residential: [3.4, 0] };
/** What the campus already has under another name (ROAD_SPLINES): the way starts or ends with the campus's own road there */
const TRIM: Readonly<Record<number, (line: P2[]) => P2[]>> = {
  // the lane behind the hospital: its last leg is the campus's `medical-road`
  1335364453: (l) => l.slice(0, -1),
  // the college's drive: past its fork it is the end of the `gate-road`; its first leg, round the college's south, is measured closer in shell.ts
  1335364455: (l) => l.slice(1, 4),
};

export const osmLine = (id: number): P2[] => OSM_WAYS.find((w) => w.id === id)!.nodes.map(([lon, lat]) => osmToCampus(lon, lat));

/** Every road that is drawn, lanes first */
export const OSM_ROADS: readonly OsmRoad[] = OSM_WAYS.filter((w) => w.id !== AVENUE_WAY).flatMap((w): OsmRoad[] => {
  const [width, rank] = w.id === MAIN_ROAD_WAY ? ([6.4, 2] as const) : WIDTHS[w.highway];
  const line = osmLine(w.id);
  return inside(TRIM[w.id]?.(line) ?? line).map((path) => ({ id: w.id, path, width, rank }));
}).sort((p, q) => p.rank - q.rank);

/** The middle of the road past the gate at x: its z */
export function mainRoadZ(x: number): number {
  const line = osmLine(MAIN_ROAD_WAY);
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if ((a[0] - x) * (b[0] - x) <= 0) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
  }
  return NaN;
}
