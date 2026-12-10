import {
  COURTYARD_SPEC,
  ENTRANCE_ARCH_SPEC,
  LAMP_POST_POSITIONS,
  OPEN_GROUND_SPEC,
  ROTUNDA_SPEC,
} from './layout';

export type Vec3Tuple = [number, number, number];

export interface BannerSlotAnchor {
  id: string;
  position: Vec3Tuple;
  rotationY: number;
  width: number;
  height: number;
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
}

export const CAMPUS_ANCHORS: CampusAnchors = {
  COURTYARD_CENTER: [...COURTYARD_SPEC.center],
  MAIN_FACADE: {
    position: [ROTUNDA_SPEC.position[0], 0, ROTUNDA_SPEC.position[2] + ROTUNDA_SPEC.radius + 0.5],
    rotationY: 0,
    width: 52,
  },
  MAIN_ROOF_EDGE: [
    [-19.5, 12.4, -0.5],
    [-10.5, 12.4, -7.5],
    [-3.0, 15.2, -12.6],
    [0.0, 15.3, -9.2],
    [3.0, 15.2, -12.6],
    [16.0, 12.4, -9.4],
    [29.5, 12.4, -5.7],
  ],
  FACADE_BANNER_SLOTS: [
    {
      id: 'left-wing-banner',
      position: [-7.0, 6.2, -9.9],
      rotationY: 0.66,
      width: 3.0,
      height: 7.4,
    },
    {
      id: 'right-wing-banner',
      position: [8.2, 6.2, -11.6],
      rotationY: -0.28,
      width: 3.0,
      height: 7.4,
    },
  ],
  OPEN_GROUND_CENTER: [...OPEN_GROUND_SPEC.center],
  ROAD_POLES: LAMP_POST_POSITIONS.map(([x, y, z]) => [x, y + 4.35, z]),
  ENTRANCE_ARCH: {
    position: [...ENTRANCE_ARCH_SPEC.position],
    rotationY: ENTRANCE_ARCH_SPEC.rotationY,
    width: ENTRANCE_ARCH_SPEC.width,
  },
};
