import { GAZEBO_ENTRANCE } from './layout';
import type { P2 } from './geo';

/**
 * Sheru Bhai's VIP corner (an original character: a white lion in a cream three-piece suit) at the gazebo garden's front steps: his car on
 * the plaza paving by the kerb, a red carpet up the steps between brass stanchions, a locked brass Petition Box, and a reception line on
 * the threshold terrace: Sheru himself beside the carpet's head, a bodyguard across from him and one at his shoulder. The carpet stays the
 * way in: you walk up it between them (verify walks the steps' lane down the carpet and the ramp's beside it). Runs all year, Christmas included (not a season). Everything here is plain data: the builder
 * (build/vipCorner.ts) and the layer (SheruLayer.tsx) read it, and verify checks it. Switch the whole corner off with `VIP_ON`.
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

/** The red carpet's centre line (local x), its width, and how far it runs: from the terrace (local z, negative) out onto the plaza */
export const VIP_CARPET = { x: -0.875, width: 1.1, from: -1.55, to: 1.85 } as const;
/** Brass stanchions either side of the carpet, local [x, z]: on the terrace's edge, the first tread and two on the plaza; ropes between them */
export const VIP_POST_X = [-1.65, -0.1] as const;
export const VIP_POST_Z = [-0.05, 0.45, 1.2, 1.75] as const;
export const VIP_POSTS: ReadonlyArray<readonly [number, number]> = VIP_POST_X.flatMap((x) => VIP_POST_Z.map((z) => [x, z] as const));
/** The ground under the corner by local z: the terrace (0.3), the two treads, the plaza in front (build/gate.ts builds the steps) */
export const vipGroundY = (z: number): number => (z < 0.15 ? VIP_TERRACE_Y : z < 0.55 ? 0.2 : z < 0.95 ? 0.1 : 0.03);

/** Where the people stand, local [x, z], and the way they face (local, 0 = out to the road) */
export const VIP_SHERU = { x: -0.22, z: -0.9, face: -0.3 } as const;
export const VIP_GUARDS: ReadonlyArray<{ x: number; z: number; face: number }> = [
  { x: -2.0, z: -0.85, face: 0.3 },
  { x: 0.42, z: -0.5, face: -0.15 },
];

/** The Petition Box on its stand, local [x, z], facing the road; locked (a brass padlock) */
export const VIP_BOX = { x: -2.55, z: 1.2, face: 0 } as const;

/**
 * His car (world): a long boxy white-and-gold saloon, nose to the steps, parallel to the gate road's kerb on the plaza paving. Half sizes in
 * units; `yaw` as a model's (forward is (sin, cos))
 */
export const VIP_CAR = { x: -32.2, z: 31.75, yaw: 1.89, halfLength: 1.95, halfWidth: 0.82, height: 1.52 } as const;

/** World positions, for the layer and verify */
export const vipWorld = (p: { x: number; z: number }): P2 => vipAt(p.x, p.z);
/** A local facing as a world yaw (a model's: forward is (sin, cos)) */
export const vipYaw = (face: number): number => VIP_ROT + face;

/** Near this (units, from Sheru) a selfie is "with Sheru": he turns to the lens and poses */
export const SHERU_SELFIE_RANGE = 6;
/** Near this the corner's spots answer (E or a tap): talk to Sheru, Make It Rain */
export const SHERU_TALK_RANGE = 2.6;
