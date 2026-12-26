import type { P2 } from '../../geo';
import SURVEY from '../../../../../docs/main-block-spec/main_block_layout.json';

/**
 * Every dimension of the main block that was set BY EYE, in one place. The raw survey, `docs/main-block-spec/main_block_layout.json`, is never edited:
 *
 * - `TUNED`: the survey says one thing, the photographs another. Written `path: [survey, now]`, so what was moved, and how far, can be read off
 * - `EYE`: outside, things the survey leaves open. Measured in the 2017 photo by projecting the plan through the survey's own `matchCamera2017`
 * - `EST`: the same for the lobby, read off the film
 *
 * `LAYOUT` is the survey with `TUNED` laid over it. Everything else (walls, collision, the minimap, taps, light map, survey cameras, verify) reads that,
 * so nothing can move without its solid moving along. To go back to the survey, delete the line. Metres, in the JSON's own frames
 */
export const TUNED: Record<string, readonly [survey: unknown, now: unknown]> = {
  // ================================================================ Outside, against the 2017 photo
  // ---------------- A wing
  // The end face is 1.5 m narrower than surveyed and stands 1 m further out. Beside the stair turret the wall steps back 1.7 m, and the turret backs
  // on to a short block. The inner courtyard wall stands 0.6 m further forward, which hides the edge of the tower's glass as it does in the photo
  'wings.A.footprint_uv': [
    [[6, 27], [34.5, 27], [34.5, 22.5], [40.5, 22.5], [40.5, 12.5], [47.5, 12], [47.5, -1.5], [25, -1.5], [25, 3], [6, 3]],
    [[6, 27], [34.5, 27], [34.5, 22.5], [40.5, 22.5], [40.5, 17], [45.2, 17], [45.2, 13.65], [46.8, 13.65], [46.8, 10.05], [48.5, 10.05], [48.5, -1.5], [25, -1.5], [25, 2.4], [6, 2.4]],
  ],
  // The turret is slimmer (4.7 m across, not 5.6) and stands clear of the yellow front, to its left: it was 30 pixels off in the photo
  'wings.A.stairTurret.u': [45.5, 46.5],
  'wings.A.stairTurret.v': [14.6, 16],
  'wings.A.stairTurret.r': [2.8, 2.35],
  // The end face's three pilasters and two windows, narrowed to match. The small square windows moved to the wall that steps back (facade.ts)
  'facades.A_end_southeast.sequence': [
    [['wall_smallSquareWindow', 1.6], ['yellow', 1.6], ['window', 5.2], ['yellow', 1.5], ['window', 3.0], ['yellow', 1.6]],
    [['yellow', 1.55], ['window', 4.5], ['yellow', 1.25], ['window', 2.65], ['yellow', 1.6]],
  ],
  // The courtyard front, 1 m longer: a narrower first window, and the grey pier a little nearer to the corner
  'facades.A_courtyard_outer.sequence': [
    [['yellow', 1.4], ['windowSmall', 2.2], ['post', 0.6], ['window', 4.0], ['wall', 0.4], ['greyPier', 3.4], ['window', 3.9], ['yellow', 1.2], ['window', 4.0], ['yellow', 1.4]],
    [['yellow', 0.45], ['windowSmall', 1.2], ['post', 1.05], ['window', 4.45], ['wall', 0.55], ['greyPier', 3.4], ['wall', 0.75], ['window', 4.4], ['yellow', 1.2], ['window', 4.65], ['yellow', 1.4]],
  ],
  // The pergola goes with the walls under it: it ends over the first pilaster, on fewer and stouter posts
  'pergolaA.runsCourtyardSide': [22.5, 23.5],
  'pergolaA.wrapsEndFace': [13.5, 11.55],
  'pergolaA.postSpacing': [3.6, 4.7],

  // ---------------- The maroon stack on C
  // It stands out 1.6 m further than surveyed at both ends (its lean was right), hangs a metre lower and sits a hand nearer to Y3. The survey's own bands
  // and openings add up to this height, not to the one it gives
  'maroonStack.projectionAtTop': [2.9, 4.5],
  'maroonStack.projectionAtBottom': [1.9, 3.5],
  'maroonStack.bottomY': [4.6, 3.45],
  'maroonStack.topY': [21.0, 20.8],
  'maroonStack.bandHeight': [1.6, 1.65],
  'facades.C_curved_east.s_centres.MAROON': [13.0, 12.9],

  // ---------------- The tower
  // A thinner disc, a touch lower and smaller inside its steel halo, on slimmer columns
  'levels.towerDiscTopY': [27.5, 27.3],
  'tower.discRadius': [7.0, 6.6],
  'tower.discThickness': [0.9, 0.7],
  'tower.columnRadius': [0.45, 0.4],
  // The canopy is a flat, thin crescent: 0.8 m deep at its lip, not 1.1, wider and not so far out (its middle, off the tower's axis, is EYE.canopy)
  'tower.canopy.topY': [5.2, 4.9],
  'tower.canopy.width': [19, 20],
  'tower.canopy.outerRadiusFromCentre': [9.0, 8.3],

  // ---------------- The rooms on the roofs: nearly twice as tall, both in the photo and from the drone
  'wings.B.roofRoomH': [3.2, 5.6],
  'wings.C.roofRoomH': [3.0, 5.5],

  // ================================================================ The lobby, against the film
  // 6:39 and 6:49: the granite is 5.5 m wide, not 7.5, and runs right up to the corner of B's corridor, with no yellow strip between them
  'lobby.lifts.at_B_uv': [[[22, 3.5], [22, 11]], [[22, 6.15], [22, 11.7]]],
  // 1:10: the slats run the whole way from the round column to the left wall
  'lobby.slatScreen.line': [[[-5.0, 14.1], [-7.6, 11.5]], [[-5.0, 14.1], [-9.6, 9.5]]],
  // 1:10 and 1:35: the blue-grey columns are stouter beside the people who stand next to them
  'lobby.innerColumns.diameter': [0.6, 0.68],
};

/** Outside, by eye from the 2017 photo (and the drone's first ten seconds). Metres, unless a name says otherwise */
export const EYE = {
  /** After Y7 C's front turns away by this much, then runs on this far to Y8. The JSON's note says about 30 degrees, but its own footprint turns by 60, and
   *  the photo shows nothing past Y7, which 30 degrees could not hide */
  fold: { deg: 60, step: 5.0 },
  /** Y7 ends the curve: it is wider than its neighbours */
  lastPilaster: 1.6,
  /** A's grey pier stands well out of the wall: its side catches the light in the photo */
  greyPier: 1.15,
  /** The canopy's middle in the tower's frame, and how far round it goes (degrees): from A's wall to the recess beside C */
  canopy: { x: 0.9, z: 0.9, from: 157, to: -6 },
  /** The white hoop over the stack: a flat ribbon, as deep as a walkway. Middle along the curve, half its width, how deep, how thick */
  arch: { s: 12.3, half: 2.1, deep: 1.1, thick: 0.42 },
  /** The pergola's posts are broad blades that taper upwards: half their width at the foot and at the beam */
  post: { foot: 0.52, head: 0.36 },
  /** A's turret: its openings look 60 degrees off the wing's line (radians: half their width, and the porthole's distance), the top one is taller, and a
   *  last band closes it under the roof */
  turretA: { off: 60, half: 0.66, porthole: 0.42, top: 3.4, crown: [23.0, 24.1] as P2 },
  /**
   * The back gate, on C's long rear wall to the avenue: a red tower of open balconies over it. Where it stands and how big it is come off the satellite
   * picture (8.2 pixels to the metre), its bands and openings off the photo taken from B's round balcony (December 2026). `s` along the wall from the
   * corner with the wing that reaches out to the avenue; `foot` and `top` of the red part, `corner` its two outer posts, and in every storey the opening
   * runs from `sill` to `head` over the floor. Trees hide its lowest storey in every picture: the posts going down to the ground, the raised porch, the
   * steps and the doors are plain guesses. TODO: verify with a photo from the ground
   */
  backGate: { s: 7.3, width: 3.4, depth: 5.0, corner: 0.75, foot: 4.2, top: 21.1, sill: 0.85, head: 3.1, door: { half: 1.15, head: 2.5, light: 0.55 }, tread: 0.62 },
  /** The blind white shaft on the same wall, with one narrow slit to a floor */
  shaft: { s: 13.7, width: 2.6, proud: 1.3, slit: [0.3, 1.0] as P2 },
  /** C's rear has broad white piers from the ground to the parapet: how wide, how far out, and how far apart on each of its walls (footprint.ts C_REAR) */
  rearPier: { width: 1.4, proud: 0.55, pitch: { long: 5.3, side: 3.4, end: 3.6, north: 3.7 } },
  /** The stair's head on A's roof, beside the turret and as tall ([u, v]; its door looks inwards) */
  roofRoomA: { uv: [[46.8, 13.65], [43.6, 13.65], [43.6, 10.05], [46.8, 10.05]] as readonly P2[], h: 5.45 },
} as const;

/** The JSON leaves these open, so they are read off the film and `lobby_plan.png` by eye. Replace them when somebody measures (spec, section 8) */
export const EST = {
  /** where the lobby's left wall turns (the plan's dashed line, [r, i]) */
  leftCorner: [-9, 8] as P2,
  /** how far down each wing you can walk before its closed doors (its u). The real corridors go on for 30 m and more */
  mouthA: 13,
  mouthB: 30,
  mouthC: 10.4,
  // TODO: verify C corridor alignment. Nobody has measured where C's corridor leaves the lobby: it is laid along C's axis from the wall behind the name
  // wall, half a metre wider than B's, and its near corner is cut off at an angle (8:45)
  corridorC: { v: [-18.0, -14.6] as P2, from: 2.6, angled: 1.7 },
  /** the glazed door and window in the wall just before C's mouth (8:45, on the left), metres back from that corner and wide */
  glazed: { back: 0.5, w: 1.9 },
  /** the two lifts: centres along v 2.75 m apart, the cut through the stone, its steel jambs and head panel, the pier between them (6:49) */
  lifts: { v: [7.3, 10.05] as P2, door: 1.1, head: 2.34, jamb: 0.125, panel: 0.24, pier: 0.97, depth: 1.35 },
  /** the service window in B's right-hand wall, metres from the wall's near end */
  serviceWindow: { s: 7.3, w: 0.95, h: [0.98, 2.05] as P2 },
  /** the pair of doors that closes each corridor: how wide the two leaves are together, how high they and the glass over them go (their style is 8:45's) */
  doors: { w: 1.7, head: 2.1, top: 2.68, rail: 1.0 },
  /** the framed plate over them, as big as the glass over the doors lets it be, so the wing and its rooms can be read on a phone */
  plaque: { w: 1.1, h: 0.445 },
  wall: 0.25,
  /** underside of level 3's floor over the open middle */
  slab: 0.35,
  deskDepth: 0.85,
  /** the wing signs: a third larger than life and right up under the ceiling (the JSON measured the real ones 0.3 m lower), so that every room on them
   *  can be read on a phone and none hangs in front of a window or a door */
  sign: { width: 1.5, height: 0.682, top: 3.1 },
  /** the benches' far sides, one set for each of `benches.blocks`: long angled blocks, along the desk on the right and along the slats on the left (1:10, 1:14) */
  benchBacks: [[[6.75, 5.95], [7.05, 6.95]], [[5.6, 4.6], [6.45, 5.75]], [[-4.6, 13.1], [-7.9, 9.8], [-7.3, 8.8]], [[-4.5, 10.75], [-6.6, 8.65], [-6.3, 7.0]]] as ReadonlyArray<readonly P2[]>,
  /** one more block nearer to the doors on the left, and the raised back step on the one behind it (1:10) */
  benchNear: [[-4.3, 5.4], [-4.2, 6.6], [-4.55, 7.0], [-6.0, 5.95], [-5.5, 4.95]] as readonly P2[],
  benchStep: { at: [[-4.62, 10.52], [-6.5, 8.64], [-6.43, 8.05], [-4.6, 9.88]] as readonly P2[], h: 0.72 },
} as const;

type Json = { [key: string]: Json } | Json[] | string | number | null;
/** The survey with every line of `TUNED` laid over it */
export const LAYOUT: typeof SURVEY = (() => {
  const out = JSON.parse(JSON.stringify(SURVEY)) as Json;
  for (const [path, [, now]] of Object.entries(TUNED)) {
    const keys = path.split('.');
    const last = keys.pop()!;
    const parent = keys.reduce<Json>((o, k) => (o as Record<string, Json>)[k], out) as Record<string, Json>;
    parent[last] = now as Json;
  }
  return out as unknown as typeof SURVEY;
})();
