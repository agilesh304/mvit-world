import { GAZEBO_ENTRANCE, GAZEBO_SPEC } from './layout';
import type { P2 } from './geo';

/**
 * Sheru Bhai's VIP corner (an original character: a white lion in a cream three-piece suit). Two places, one red carpet between them:
 * - **the road-side hook** at the gazebo garden's front steps, in the entrance's own frame (`vipAt`, `vipLocal`): his car on the plaza paving
 *   by the kerb, the locked brass Petition Box, brass stanchions either side of the carpet up the steps;
 * - **the VIP lounge** inside the round gazebo, in the lounge's own frame (`loungeAt`, `loungeLocal`): a two-seat velvet sofa at the back
 *   facing down the carpet, Sheru lounging on its left seat with his arm along the back of the open one (a seat, `vip-sofa` in seats.ts),
 *   a gold-trimmed coffee table with samosas and chai, a warm lamp under the dome, one bodyguard by the front columns and one beside the sofa.
 * The carpet runs from the plaza up the steps, turns once on the terrace onto the walk's line and goes straight in to the sofa's feet.
 * Runs all year, Christmas included (not a season). Everything here is plain data: the builder (build/vipCorner.ts) and the layer
 * (SheruLayer.tsx) read it, and verify checks it. Switch the whole corner off with `VIP_ON`.
 */
export const VIP_ON = true;

const E = GAZEBO_ENTRANCE;
/** The entrance's own frame, as the gazebo's front is built (build/gate.ts): origin on the middle of the gap, +x east along the wall, +z out to the road */
export const VIP_ROT = Math.atan2(E.out[0], E.out[1]);
const [c, s] = [Math.cos(VIP_ROT), Math.sin(VIP_ROT)];
export const vipAt = (x: number, z: number): P2 => [E.centre[0] + x * c + z * s, E.centre[1] - x * s + z * c];
/** A world point in that frame */
export const vipLocal = (wx: number, wz: number): P2 => {
  const [dx, dz] = [wx - E.centre[0], wz - E.centre[1]];
  return [dx * c - dz * s, dx * s + dz * c];
};
/** The threshold terrace's top (the steps climb to it) */
export const VIP_TERRACE_Y = 0.3;

/** The red carpet up the steps: its centre line (entrance x), its width, from the plaza (z) to where it turns on the terrace for the gazebo */
export const VIP_CARPET = { x: -0.875, width: 1.1, from: 1.85, turn: -0.3 } as const;
/** Brass stanchions either side of the carpet, local [x, z]: on the terrace's edge, the first tread and two on the plaza; ropes between them */
export const VIP_POST_X = [-1.65, -0.1] as const;
export const VIP_POST_Z = [-0.05, 0.45, 1.2, 1.75] as const;
export const VIP_POSTS: ReadonlyArray<readonly [number, number]> = VIP_POST_X.flatMap((x) => VIP_POST_Z.map((z) => [x, z] as const));
/** The ground under the corner by local z: the terrace (0.3), the two treads, the plaza in front (build/gate.ts builds the steps) */
export const vipGroundY = (z: number): number => (z < 0.15 ? VIP_TERRACE_Y : z < 0.55 ? 0.2 : z < 0.95 ? 0.1 : 0.03);

/** The Petition Box on its stand, local [x, z], facing the road; locked (a brass padlock) */
export const VIP_BOX = { x: -2.55, z: 1.2, face: 0 } as const;

/**
 * His car (world): a long boxy white-and-gold saloon, nose to the steps, parallel to the gate road's kerb on the plaza paving. Half sizes in
 * units; `yaw` as a model's (forward is (sin, cos))
 */
export const VIP_CAR = { x: -32.2, z: 31.75, yaw: 1.89, halfLength: 1.95, halfWidth: 0.82, height: 1.52 } as const;

/** World positions of entrance-frame points, for the layer and verify */
export const vipWorld = (p: { x: number; z: number }): P2 => vipAt(p.x, p.z);
/** A local facing as a world yaw (a model's: forward is (sin, cos)) */
export const vipYaw = (face: number): number => VIP_ROT + face;

// ---------------------------------------------------------------- The lounge, inside the gazebo
const [GX, , GZ] = GAZEBO_SPEC.position;
/** Where the walk in from the gap begins (build/gate.ts `gazeboWalk`): the lounge looks back along it */
const WALK_START = vipAt(0, -2.2);
/** The lounge's frame: origin on the gazebo's centre, +z down the walk towards the gap (the way the sofa faces), +x the sitters' left */
export const LOUNGE_YAW = Math.atan2(WALK_START[0] - GX, WALK_START[1] - GZ);
const [lc, ls] = [Math.cos(LOUNGE_YAW), Math.sin(LOUNGE_YAW)];
export const loungeAt = (x: number, z: number): P2 => [GX + x * lc + z * ls, GZ - x * ls + z * lc];
export const loungeLocal = (wx: number, wz: number): P2 => {
  const [dx, dz] = [wx - GX, wz - GZ];
  return [dx * lc - dz * ls, dx * ls + dz * lc];
};
/** A lounge facing as a world yaw */
export const loungeYaw = (face: number): number => LOUNGE_YAW + face;

/** The gazebo's floors (build/gate.ts buildGazebo): the brick floor inside the columns, the upper and lower plinth rings round it */
export const LOUNGE_FLOOR = 0.29;
const PLINTH: ReadonlyArray<readonly [number, number]> = [[GAZEBO_SPEC.radius + 0.1, LOUNGE_FLOOR], [GAZEBO_SPEC.radius + 0.6, 0.28], [GAZEBO_SPEC.radius + 1.1, 0.14]];
/** The walks' top (gate.ts) */
const WALK_Y = 0.056;

/**
 * The ground the carpet lies on and the rain lands on, anywhere between the plaza and the sofa: the steps and terrace at the gap, the
 * garden's inner step, the walk, then the gazebo's plinth rings and floor
 */
export function vipGroundAt(wx: number, wz: number): number {
  const r = Math.hypot(wx - GX, wz - GZ);
  for (const [radius, y] of PLINTH) if (r < radius) return y;
  const [lx, lz] = vipLocal(wx, wz);
  if (Math.abs(lx) < E.width / 2 + 0.36 && lz > -2.2 && lz < 2.2) return lz < -1.8 ? 0.15 : vipGroundY(lz);
  return WALK_Y;
}

/**
 * The sofa (lounge frame): a two-seater in crimson velvet with gold trim and gold feet, at the back of the gazebo, facing down the carpet.
 * `x`, `z` its middle at the floor; `width` arm to arm, `depth` front to back; `seat` the cushions' top and `back` the backrest's, above the
 * floor. The seats: `seatX` either side of the middle (Sheru on +x, the open one on -x), a sitter's hips `hipZ` forward of the middle
 * (Sheru's `sheruHipZ`: he sits deeper and leans back into the cushion)
 */
export const VIP_SOFA = { x: 0, z: -1.2, width: 1.9, depth: 0.82, seat: 0.42, back: 1.0, arm: 0.62, seatX: 0.4, hipZ: 0.2, sheruHipZ: 0.12 } as const;
/** The open seat beside him, lounge [x, z]: where a player sits (seats.ts `vip-sofa`) */
export const VIP_FREE_SEAT: P2 = [VIP_SOFA.x - VIP_SOFA.seatX, VIP_SOFA.z + VIP_SOFA.hipZ];
/** Sheru's seat, lounge [x, z], and the way the sofa faces (0: down the carpet) */
export const VIP_SHERU = { x: VIP_SOFA.x + VIP_SOFA.seatX, z: VIP_SOFA.z + VIP_SOFA.sheruHipZ, face: 0 } as const;
/** The coffee table in front of him, lounge: a round marble top with a gold rim on a gold pedestal; samosas and two glasses of chai */
export const VIP_TABLE = { x: 0.22, z: 0.32, radius: 0.32, height: 0.44 } as const;
/** Where the carpet ends, lounge z: at the sofa's feet, under the table */
export const VIP_CARPET_END = -0.62;
/** The lamp under the dome: hangs from the ceiling (3.72) to this height, over the lounge's middle */
export const VIP_LAMP = { x: 0, z: -0.45, low: 3.02 } as const;

/** The gazebo's eight columns (buildGazebo): the open bay faces the gap */
const COLUMN_GAP = Math.atan2(E.centre[1] - GZ, E.centre[0] - GX);
export const gazeboColumn = (i: number): P2 => {
  const a = COLUMN_GAP + ((i + 0.5) / 8) * Math.PI * 2;
  return [GX + Math.cos(a) * GAZEBO_SPEC.radius, GZ + Math.sin(a) * GAZEBO_SPEC.radius];
};

/**
 * The bodyguards, world [x, z], the floor under them and the way they face (world yaw): one on the plinth just outside the front column on
 * the open seat's side, facing out down the walk; one beside the sofa at Sheru's end. Neither stands on the carpet's line
 */
export const VIP_GUARDS: ReadonlyArray<{ x: number; z: number; y: number; yaw: number }> = (() => {
  const front = [gazeboColumn(0), gazeboColumn(7)].map((p) => ({ p, l: loungeLocal(...p) })).sort((a, b) => a.l[0] - b.l[0])[0];
  // outside the column: out from the centre and a little further from the carpet
  const [ox, oz] = [front.p[0] - GX, front.p[1] - GZ];
  const out = Math.hypot(ox, oz);
  const [fx, fz] = loungeAt(front.l[0] - 0.22, front.l[1]);
  const a: P2 = [fx + (ox / out) * 0.5, fz + (oz / out) * 0.5];
  const b = loungeAt(VIP_SOFA.x + VIP_SOFA.width / 2 + 0.42, VIP_SOFA.z + 0.18);
  return [
    { x: a[0], z: a[1], y: vipGroundAt(...a), yaw: loungeYaw(-0.25) },
    { x: b[0], z: b[1], y: LOUNGE_FLOOR, yaw: loungeYaw(-0.35) },
  ];
})();

/** Sheru in the world, and his zone's middle (him, the sofa, both bodyguards and the rain) */
export const SHERU_AT: P2 = loungeAt(VIP_SHERU.x, VIP_SHERU.z);
export const LOUNGE_MIDDLE: P2 = loungeAt(0, 0.1);

/** Near this (units, from Sheru) a selfie is "with Sheru": he turns to the lens and poses */
export const SHERU_SELFIE_RANGE = 6;
/** Near this the corner's spot answers (E or a tap): Make It Rain */
export const SHERU_TALK_RANGE = 2.0;

/**
 * How much of the lamp's warmth falls on someone standing here, 0..1 (full under the dome, nothing past the columns): the shaders scale
 * their night warmth by it (`uWarm`), so a couch selfie after dark is lit without a light object
 */
export function loungeWarmth(wx: number, wz: number): number {
  const [lx, lz] = loungeLocal(wx, wz);
  const d = Math.hypot(lx - VIP_LAMP.x, lz - VIP_LAMP.z);
  const t = Math.min(1, Math.max(0, (3.0 - d) / 1.1));
  return VIP_ON ? t * t * (3 - 2 * t) : 0;
}
