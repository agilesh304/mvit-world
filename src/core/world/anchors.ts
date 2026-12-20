import {
  COURTYARD_SPEC,
  ENTRANCE_ARCH_SPEC,
  LAMP_POST_POSITIONS,
  LEFT_FRONT,
  LEFT_NOSE,
  OPEN_GROUND_SPEC,
  PARAPET_H,
  RIGHT_FRONT_SEGMENTS,
  ROTUNDA_SPEC,
  WING_ROOF_Y,
} from './layout';
import type { P2 } from './geo';
import { SMALL_CANTEEN_SITE } from './newsStands';
import { PEN_BENCH } from './penBench';
import { CAMPUS_BOARD } from './spots';

export type Vec3Tuple = [number, number, number];

export interface BannerSlotAnchor {
  id: string;
  position: Vec3Tuple;
  rotationY: number;
  width: number;
  height: number;
}

/** Level open ground for a match */
export interface ArenaSiteAnchor {
  position: Vec3Tuple;
  rotationY: number;
  width: number;
  depth: number;
}

export interface CampusAnchors {
  COURTYARD_CENTER: Vec3Tuple;
  MAIN_FACADE: {
    position: Vec3Tuple;
    rotationY: number;
    width: number;
  };
  MAIN_ROOF_EDGE: Vec3Tuple[];
  FACADE_BANNER_SLOTS: BannerSlotAnchor[];
  OPEN_GROUND_CENTER: Vec3Tuple;
  ROAD_POLES: Vec3Tuple[];
  ENTRANCE_ARCH: {
    position: Vec3Tuple;
    rotationY: number;
    width: number;
  };
  /** Counter and stall of the Small Canteen, between the auditorium and the blue-roofed shed. Faces rotationY */
  SMALL_CANTEEN: {
    position: Vec3Tuple;
    rotationY: number;
    width: number;
    depth: number;
  };
  /** Where errands and matches are announced, on the veranda wall beside the canteen */
  CAMPUS_BOARD: { position: Vec3Tuple; rotationY: number };
  /** The clay court behind the auditorium: kept free for Stationery Clash Squad, and checked by `npm run verify` */
  CLASH_ARENA: ArenaSiteAnchor;
  /** The stone bench at APJ Space where pens fight: centre of the slab's top */
  PEN_BENCH: ArenaSiteAnchor;
}

const ROOF_EDGE_Y = WING_ROOF_Y + PARAPET_H + 0.05;
const HALO_Y = ROTUNDA_SPEC.lanternTopY + 0.35;

/** Banner centred `s` along a facade segment, standing `out` metres off the wall and facing outwards */
function bannerOn(id: string, a: P2, b: P2, t: number, out = 0.75): BannerSlotAnchor {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / len;
  const dz = (b[1] - a[1]) / len;
  // Outward normal of a wall traversed left-to-right as seen from the courtyard
  const nx = -dz;
  const nz = dx;
  return {
    id,
    position: [a[0] + (b[0] - a[0]) * t + nx * out, 7.2, a[1] + (b[1] - a[1]) * t + nz * out],
    rotationY: Math.atan2(nx, nz),
    width: 3.0,
    height: 8.4,
  };
}

const rightBays = RIGHT_FRONT_SEGMENTS.bays;

export const CAMPUS_ANCHORS: CampusAnchors = {
  COURTYARD_CENTER: [...COURTYARD_SPEC.center],
  MAIN_FACADE: {
    position: [0, 0, ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.canopyRadius],
    rotationY: 0,
    width: 76,
  },
  /** Parapet line from the west nose, over the rotunda halo, to the east end (festoon lights, garlands) */
  MAIN_ROOF_EDGE: [
    [LEFT_NOSE[0], ROOF_EDGE_Y, LEFT_NOSE[1]],
    [(LEFT_NOSE[0] + LEFT_FRONT.start[0]) / 2, ROOF_EDGE_Y, (LEFT_NOSE[1] + LEFT_FRONT.start[1]) / 2],
    [LEFT_FRONT.start[0], ROOF_EDGE_Y, LEFT_FRONT.start[1]],
    [-ROTUNDA_SPEC.haloRadius, HALO_Y, ROTUNDA_SPEC.position[2]],
    // round the halo in eighths: the tower's slanted right face stands further out than the drum, and a chord across a quarter would sag into it
    [-ROTUNDA_SPEC.haloRadius * Math.SQRT1_2, HALO_Y, ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.haloRadius * Math.SQRT1_2],
    [0, HALO_Y, ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.haloRadius],
    [ROTUNDA_SPEC.haloRadius * Math.SQRT1_2, HALO_Y, ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.haloRadius * Math.SQRT1_2],
    [ROTUNDA_SPEC.haloRadius, HALO_Y, ROTUNDA_SPEC.position[2]],
    [RIGHT_FRONT_SEGMENTS.white.a[0], ROOF_EDGE_Y, RIGHT_FRONT_SEGMENTS.white.a[1]],
    ...rightBays.map((s): Vec3Tuple => [s.a[0], ROOF_EDGE_Y, s.a[1]]),
    [RIGHT_FRONT_SEGMENTS.end.b[0], ROOF_EDGE_Y, RIGHT_FRONT_SEGMENTS.end.b[1]],
  ],
  FACADE_BANNER_SLOTS: [
    bannerOn('left-wing-banner', LEFT_NOSE, LEFT_FRONT.start, 0.82),
    bannerOn('right-wing-banner', RIGHT_FRONT_SEGMENTS.white.a, RIGHT_FRONT_SEGMENTS.white.b, 0.55),
    bannerOn('left-wing-outer-banner', LEFT_NOSE, LEFT_FRONT.start, 0.2),
    bannerOn('right-wing-outer-banner', rightBays[4].a, rightBays[4].b, 0.5),
  ],
  OPEN_GROUND_CENTER: [...OPEN_GROUND_SPEC.center],
  ROAD_POLES: LAMP_POST_POSITIONS.map(([x, y, z]) => [x, y + 4.6, z]),
  ENTRANCE_ARCH: {
    position: [...ENTRANCE_ARCH_SPEC.position],
    rotationY: ENTRANCE_ARCH_SPEC.rotationY,
    width: ENTRANCE_ARCH_SPEC.width,
  },
  SMALL_CANTEEN: { ...SMALL_CANTEEN_SITE },
  CAMPUS_BOARD: { position: [...CAMPUS_BOARD.position], rotationY: CAMPUS_BOARD.rotationY },
  CLASH_ARENA: { position: [22, 0, -95], rotationY: 0, width: 18, depth: 8 },
  PEN_BENCH: { position: [PEN_BENCH.x, PEN_BENCH.y, PEN_BENCH.z], rotationY: PEN_BENCH.rotationY, width: PEN_BENCH.width, depth: PEN_BENCH.depth },
};
