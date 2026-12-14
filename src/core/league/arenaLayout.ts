import { SPORTS_GROUND_SPEC } from '../world/layout';

/**
 * MVIT Ground League: the 4v4 Sports Day arena, laid out on the real Sports Ground (Phase 1: the place itself).
 *
 * Everything here is in the arena's own frame, the one the blueprints use (tmp_refs/arena-*-half.png): `u` runs the length of the pitch,
 * Blue's tent at -u and Orange's at +u, `v` runs across it (-v is the west touchline, by the red-roofed block). Units are campus units
 * (1.2 m); the blueprints' 60 x 36 m was fitted to the pitch, so the two goals stand where the campus goals already stand.
 *
 *   world x = centre x + v,  world z = centre z - u        (a quarter turn: the pitch runs along z)
 */
export const ARENA = {
  centre: { x: SPORTS_GROUND_SPEC.pitch.x, z: SPORTS_GROUND_SPEC.pitch.z },
  /** rotation.y of the arena frame */
  yaw: Math.PI / 2,
  /** the chalk touch lines: what players think of as the pitch */
  halfU: 21.6,
  halfV: 13.6,
  /** the fest barricade that closes the arena: low boards, and a tall invisible stop above them (thin, so the camera looks over) */
  wall: { u: 22.6, v: 14.6, height: 1.0, block: 6 },
  /** the four floodlight masts, just outside the barricade's corners */
  floodlight: { u: 23.9, v: 15.7, height: 10.5 },
} as const;

export type UV = readonly [number, number];

export const toWorld = (u: number, v: number): [number, number] => [ARENA.centre.x + v, ARENA.centre.z - u];
export const toLocal = (x: number, z: number): [number, number] => [ARENA.centre.z - z, x - ARENA.centre.x];
/** Inside the barricade, at least `margin` from it */
export const inArena = (x: number, z: number, margin = 0): boolean => {
  const [u, v] = toLocal(x, z);
  return Math.abs(u) < ARENA.wall.u - margin && Math.abs(v) < ARENA.wall.v - margin;
};
/** A direction (du, dv) in the arena frame as the player's yaw: they face (-sin yaw, -cos yaw) in world space, and (du, dv) is (dv, -du) there */
export const yawFacing = (du: number, dv: number): number => Math.atan2(-dv, du);

export type Team = 'blue' | 'orange';
export const TEAM_COLOURS: Record<Team, { jersey: string; deep: string; light: string }> = {
  blue: { jersey: '#2f6fd0', deep: '#1d4c97', light: '#cfe0fa' },
  orange: { jersey: '#f07a1c', deep: '#b9520c', light: '#fde0c4' },
};

/**
 * Spawn points B1-B4 and O1-O4, on open shamiana ground in front of each team's tent, facing the other end: far enough out that the full
 * shoulder boom clears the tent poles, and Blue's row on the open lane between the DJ stage and bus 1, so nobody starts wedged against
 * the stage or its speakers with 10+ units of open ground ahead (verify checks it)
 */
export const SPAWNS: Record<Team, Array<{ id: string; u: number; v: number }>> = {
  blue: [-5.6, -4.4, -3.2, -2.0].map((v, i) => ({ id: `B${i + 1}`, u: -13.2, v })),
  orange: [-2.0, -0.7, 0.7, 2.0].map((v, i) => ({ id: `O${i + 1}`, u: 13.2, v })),
};
export function spawnPose(team: Team, slot = 0): { position: [number, number, number]; yaw: number } {
  const s = SPAWNS[team][slot % 4];
  const [x, z] = toWorld(s.u, s.v);
  // Blue looks down the pitch towards +u (world -z: yaw 0); Orange towards -u (world +z: yaw pi)
  return { position: [x, 1.0, z], yaw: team === 'blue' ? 0 : Math.PI };
}

/**
 * The props, one entry each: where they stand and which way they turn (`a`: the angle of their own x axis in the arena frame, from +u
 * towards +v). Builders read their sizes from here, verify checks them, the HUD map draws them
 */
export const PROPS = {
  // ---- Blue half (grids 1-4)
  blueTent: { u: -17.6, v: 0, a: 0, depth: 3.6, width: 6.2, eave: 2.35, peak: 3.3 },
  bleacher: { u: -17.4, v: -10.6, a: -0.72, length: 5.6, tiers: 4, rise: 0.3, tread: 0.55 },
  /** bus 1 and bus 2 share one line, so the roof bridge between them runs straight */
  bus1: { u: -7.0, v: -8.0, a: -0.14 },
  bus2: { u: 6.27, v: -9.87, a: -0.14 },
  busRoof: 2.58,
  /** behind bus 1's rear: the walk up onto the roofs */
  ramp: { length: 6.6, width: 1.5, slices: 18 },
  bridge: { width: 1.3, gap: 5.6, overlap: 0.45 },
  stage: { u: -8.4, v: 1.4, a: -0.42, length: 5.0, depth: 3.6, height: 1.0, steps: 6, stepRun: 0.3, stepWidth: 1.7 },
  crate: { u: 0, v: 0, size: 1.1 },
  nets: [
    { u: -10.0, v: 9.8, a: 0.36, length: 4.8, width: 2.4, height: 2.4 },
    { u: -3.4, v: 11.2, a: 0.24, length: 4.8, width: 2.4, height: 2.4 },
  ],
  tyres: { u: -6.8, v: 7.4 },
  drums: { u: -0.6, v: 10.6 },
  cricket: { u0: -1.2, u1: 8.6, v: 8.4, width: 1.8 },
  // ---- Orange half (grids 5-8)
  orangeTent: { u: 17.6, v: 0, a: 0, depth: 3.6, width: 6.2, eave: 2.35, peak: 3.3 },
  banners: [
    { u: 11.6, v: -12.0, a: 0 },
    { u: 15.3, v: -11.4, a: 0.34 },
    { u: 18.4, v: -9.4, a: 0.86 },
  ],
  waterCans: { u: 11.2, v: -5.4 },
  van: { u: 16.8, v: -5.2, a: -0.78, length: 3.9, width: 1.72, height: 1.62 },
  benches: [
    { u: 6.8, v: -3.4, a: 1.1 },
    { u: 8.4, v: 1.6, a: Math.PI / 2 },
    { u: 7.0, v: 7.4, a: 1.2 },
    { u: 15.0, v: 7.0, a: -1.05 },
  ],
  trunk: { u: 11.0, v: 3.6, a: 0.12 },
  tower: { u: 10.6, v: 9.6, size: 2.4, deck: 1.9, steps: 12, stepRun: 0.3, stepWidth: 1.2 },
  teaCart: { u: 5.8, v: 12.1, a: 0.3 },
  foodStall: { u: 18.4, v: 11.2, a: 0, width: 2.6, depth: 1.9 },
} as const;

/**
 * Phase 2A: hide-and-hit cover. Heights are chosen against the body (1.48 standing, 1.12 crouched): `waist` props hide a crouched player
 * only, `chest` props hide a crouched one fully and a standing one to the shoulders, so you duck to hide and stand to splash
 */
export const COVER = {
  // ---- round the mid circle: four odd shapes, none of them in line, so the crate is a close fight from every side
  flightCase: { u: -2.7, v: 1.9, a: 0.55, length: 1.3, depth: 0.75, height: 1.02 },
  scoreboard: { u: 2.6, v: -2.3, a: 0.45, length: 2.2, depth: 0.22, height: 1.22 },
  speakers: { u: -0.6, v: -3.4, a: 0.2 },
  mats: { u: 1.6, v: 3.3, a: -0.3, length: 1.6, depth: 1.0, height: 0.72 },
  // ---- on the roofs, all on the side that faces the middle, so the walkway stays clear along the other rail. x along the bus, z across
  busRoof: {
    bus1: { ac: { x: 0.6, z: 0.55 }, rack: { x: -2.2, z: 0.55 } },
    bus2: { ac: { x: -0.8, z: 0.55 }, rack: { x: 1.6, z: 0.55 } },
    ac: { length: 1.1, width: 0.8, height: 0.8 },
    rack: { length: 1.0, width: 0.8, height: 0.62 },
  },
  /** bus 2's own way up from Orange's half: a stair of stacked crates out of its front, `steps` rises of 0.2 (as gentle as the stage's) */
  bus2Steps: { steps: 13, run: 0.28, width: 1.4, z: 0.3 },
  /** the DJ stage's front console (stage frame: x along it, +z its front) */
  console: { x: 0, z: 1.42, length: 2.2, depth: 0.34, height: 0.78 },
  /** fest banners tied on the referee tower's rails: the side towards Blue (-u) and the side towards the middle (-v) */
  towerBanners: ['-u', '-v'] as const,
  // ---- the north flank behind the buses
  bisleri: { u: -4.2, v: -12.3, a: 0.1, length: 1.5, depth: 0.6, height: 0.95 },
  chairs: { u: 3.4, v: -12.9, a: -0.1, length: 1.2, depth: 0.6, height: 1.05 },
  /** Orange's water cans become an L of chest-high peek corners: a wall of cans along v, a short leg along u */
  canWall: { u: 12.9, v0: -7.1, v1: -5.6, leg: 0.9, tiers: 3 },
} as const;

/** Colour-Splash drums (gulal buckets) at the choke points: a hit bursts them into a harmless neon cloud. Gone for a while, then back */
export const DRUMS: ReadonlyArray<{ u: number; v: number; colour: string }> = [
  { u: -11.4, v: 5.2, colour: '#ff3fb4' },
  { u: -0.4, v: -6.9, colour: '#3ff07a' },
  { u: 9.0, v: 4.6, colour: '#ffd23f' },
  { u: 15.6, v: 4.6, colour: '#3fc8ff' },
];
export const DRUM = { radius: 0.34, height: 0.9 } as const;

/**
 * Where each bot likes to be when nobody is in sight: one role per seat of the squad (Blue has three bots, the player is the fourth).
 * `h` is the floor height there. Bots walk the arena's walking map (navGrid.ts) to reach them, ramps, bridge and crate stair included
 */
export const ROLE_SPOTS: Record<Team, Array<{ role: string; u: number; v: number; h: number }>> = {
  blue: [
    { role: 'perch', u: -6.0, v: -8.3, h: 2.58 },
    { role: 'mid', u: -3.6, v: 2.6, h: 0 },
    { role: 'flank', u: -1.2, v: 8.0, h: 0 },
  ],
  orange: [
    { role: 'perch', u: 5.4, v: -9.6, h: 2.58 },
    { role: 'tower', u: 10.4, v: 9.4, h: 1.9 },
    { role: 'mid', u: 3.7, v: -1.6, h: 0 },
    { role: 'flank', u: 2.2, v: -12.0, h: 0 },
  ],
};

/** The 8 grids of the blueprints: 2 x 2 per half, numbered 1-4 on Blue's side and 5-8 on Orange's, top row first */
export function gridAt(u: number, v: number): number {
  const half = u < 0 ? 0 : 4;
  const col = Math.abs(u) < ARENA.halfU / 2 ? (u < 0 ? 1 : 0) : u < 0 ? 0 : 1;
  const row = v < 0 ? 0 : 1;
  return half + row * 2 + col + 1;
}

/** Where the player comes back to campus: in front of the match desk on the Sports Ground's west rim, facing the ground */
export const LEAGUE_DESK = { x: 86.1, z: -139.4, rotY: -Math.PI / 2, width: 1.7, depth: 0.7 };
export const LEAGUE_RETURN = { position: [84.7, 1.0, -140.4] as [number, number, number], yaw: -Math.PI / 2 };
/** The desk answers within this reach of the spot in front of it */
export const LEAGUE_SPOT = { x: 85.1, z: -139.4, reach: 2.0 };

/** The swap: the curtain closes, the campus sleeps and the arena wakes behind it, the curtain opens. Seconds */
export const CURTAIN = { close: 0.26, hold: 0.2, open: 0.3 } as const;
export const curtainSeconds = (): number => CURTAIN.close + CURTAIN.hold + CURTAIN.open;

/** The arena's shadow map: fixed on the pitch, tighter than the campus's 52 so the edges are sharper */
export const ARENA_SHADOW = { x: ARENA.centre.x, z: ARENA.centre.z, half: 30 };
