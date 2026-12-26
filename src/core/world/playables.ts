import { APJ_SPACE_SPEC, COURTYARD_SPEC, detectDistrict, type DistrictZone } from './layout';
import { PEN_BENCH } from './penBench';
import { LEAGUE_RETURN, LEAGUE_SPOT } from '../league/arenaLayout';
import { CLASS_DOOR_SPOT } from '../classroom/classroomLayout';
import { RIDE_ARRIVAL, RIDE_STAND } from '../ride/stand';

/**
 * What can be played on campus right now, in one list: the rings on the ground (PlayableLayer.tsx), the dots on the maps (ui/CampusMap.tsx), the
 * Play now list and the first visit's nudge (ui/FirstNudge.tsx) all read it, so none of them can point at something the others do not.
 * Every one of them answers at a spot of its own (spots.ts, or the Christmas tree's layer); nothing here is a promise of things to come
 */
export type PlayableId = 'pens' | 'league' | 'dodge' | 'tree' | 'postcard' | 'rush';

export interface Playable {
  id: PlayableId;
  x: number;
  z: number;
  /** the ground there; null: the layer looks for it once the campus is solid */
  y: number | null;
  /** the ring on the ground */
  ring: number;
  /** the same colour on the ground, on the maps and in the list */
  colour: string;
  /** near enough to say "you are there" */
  reach: number;
  /** where the map sets you down, looking at it: x, y, z of the body's centre, and the view's bearing */
  arrive: readonly [number, number, number];
  yaw: number;
}

/** The view from `from` towards `to`, as the follow camera's bearing */
const facing = (from: readonly [number, number, number], x: number, z: number): number => Math.atan2(from[0] - x, from[2] - z);
const at = (p: Omit<Playable, 'yaw'> & { yaw?: number }): Playable => ({ ...p, yaw: p.yaw ?? facing(p.arrive, p.x, p.z) });

/** The courtyard's photo spot: on the bricks between the gate and the Buddha, where the statue and the red tower stand in one line */
export const POSTCARD_SPOT = { x: 0, z: COURTYARD_SPEC.curbRadius + 3.3, reach: 1.5 } as const;

const [TX, TY, TZ] = APJ_SPACE_SPEC.center;
const PLAYABLES: readonly Playable[] = [
  at({ id: 'pens', x: PEN_BENCH.x, z: PEN_BENCH.z, y: PEN_BENCH.ground, ring: 1.35, colour: '#3d8bff', reach: 3, arrive: [PEN_BENCH.x + (TX - PEN_BENCH.x) * 0.2, PEN_BENCH.ground + 0.95, PEN_BENCH.z + (TZ - PEN_BENCH.z) * 0.2] }),
  at({ id: 'league', x: LEAGUE_SPOT.x, z: LEAGUE_SPOT.z, y: null, ring: 1.15, colour: '#ff5436', reach: LEAGUE_SPOT.reach + 0.6, arrive: LEAGUE_RETURN.position, yaw: LEAGUE_RETURN.yaw }),
  at({ id: 'dodge', x: CLASS_DOOR_SPOT.x, z: CLASS_DOOR_SPOT.z, y: null, ring: 1.05, colour: '#f0c51c', reach: CLASS_DOOR_SPOT.reach + 0.6, arrive: [1.6, 1.0, -9.4] }),
  at({ id: 'rush', x: RIDE_STAND.x, z: RIDE_STAND.z, y: null, ring: 1.1, colour: '#ff8a1f', reach: RIDE_STAND.reach + 0.6, arrive: RIDE_ARRIVAL }),
  at({ id: 'postcard', x: POSTCARD_SPOT.x, z: POSTCARD_SPOT.z, y: null, ring: 0.95, colour: '#ff5fb0', reach: POSTCARD_SPOT.reach + 0.6, arrive: [0, 0.95, POSTCARD_SPOT.z + 2.1] }),
];
const TREE_PLAY: Playable = at({ id: 'tree', x: TX, z: TZ, y: TY + 0.06, ring: 2.5, colour: '#2fc27a', reach: 4, arrive: [24.6, 0.9, -4.6] });

/** Today's list; the tree is on it only while Christmas is up */
export const playablesNow = (christmas: boolean): readonly Playable[] => (christmas ? [...PLAYABLES, TREE_PLAY] : PLAYABLES);

/** The nearest one to a point */
export function nearestPlayable(x: number, z: number, all: readonly Playable[]): { play: Playable; d: number } | null {
  let best: { play: Playable; d: number } | null = null;
  for (const play of all) {
    const d = Math.hypot(play.x - x, play.z - z);
    if (!best || d < best.d) best = { play, d };
  }
  return best;
}

/** The map's way there: the district it stands in, set down beside it instead */
export const travelTo = (p: Playable): DistrictZone => ({ ...detectDistrict(p.x, p.z), teleportPos: [...p.arrive], teleportYaw: p.yaw });

// ---- The first visit's nudge
export const NUDGE = {
  /** seconds after arriving before it shows, and how long it stays at most */
  after: 2.5,
  lasts: 90,
  /** a live player this near is better company than a machine */
  person: 26,
  /** a new target has to be this much nearer, or it stays with the old one (it never flickers between two) */
  hold: 4,
} as const;
const NUDGE_KEY = 'mvit_world_nudged';
export function nudgeSeen(): boolean {
  try {
    return window.localStorage.getItem(NUDGE_KEY) !== null;
  } catch {
    return false;
  }
}
export function markNudge(): void {
  try {
    window.localStorage.setItem(NUDGE_KEY, '1');
  } catch {
    /* private mode: once this visit */
  }
}

export type NudgeTarget = { kind: 'play'; id: PlayableId; x: number; z: number; reach: number } | { kind: 'person'; id: string; name: string; x: number; z: number; reach: number };
/**
 * Where the nudge points: somebody live and near, else the nearest thing to play. `was` keeps its place unless another is clearly nearer.
 * The nearest of all is often the photo spot a few steps in: once there the first thing to do is done, which is all a first minute needs
 */
export function pickNudge(x: number, z: number, all: readonly Playable[], people: Iterable<{ id: string; name: string; x: number; z: number }>, was: NudgeTarget | null): NudgeTarget | null {
  const options: Array<{ t: NudgeTarget; d: number }> = [];
  for (const p of people) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d <= NUDGE.person) options.push({ t: { kind: 'person', id: p.id, name: p.name, x: p.x, z: p.z, reach: 3 }, d: d - NUDGE.hold });
  }
  for (const p of all) options.push({ t: { kind: 'play', id: p.id, x: p.x, z: p.z, reach: p.reach }, d: Math.hypot(p.x - x, p.z - z) });
  if (!options.length) return null;
  options.sort((a, b) => a.d - b.d);
  const same = was && options.find((o) => o.t.kind === was.kind && o.t.id === was.id);
  return same && same.d < options[0].d + NUDGE.hold ? same.t : options[0].t;
}
