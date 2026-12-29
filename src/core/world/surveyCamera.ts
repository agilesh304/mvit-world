import * as THREE from 'three';
import type { CameraShot } from '../controller/cameraShot';
import { LAYOUT, SITE, curveAt, floorY, fromTower, lobby, toCampus, units, wing } from './build/mainBlock/footprint';
import type { P2 } from './geo';

/**
 * Survey cameras for checking the main block against its measurements: `?survey=<name>`, on Preview and the local server only (App.tsx asks
 * `isPreviewHost`). Every one stands at measured metres and goes through the block's own parent transform, so a mistake in that would show too
 */
interface Survey {
  /** the numbers are campus units already, not the main block's metres: south of the junction */
  campus?: true;
  /** world metres, y up */
  from: [number, number, number];
  look: [number, number, number];
  /** vertical */
  fov: number;
  /** straight down with north at the top, like `main_block_plan.png` */
  north?: boolean;
}
const M = LAYOUT.matchCamera2017;
const DEG = Math.PI / 180;
const ahead = ([x, y, z]: number[], bearing: number, down: number, reach = 100): [number, number, number] => [
  x + Math.sin(bearing * DEG) * Math.cos(down * DEG) * reach, y - Math.sin(down * DEG) * reach, z - Math.cos(bearing * DEG) * Math.cos(down * DEG) * reach,
];
const H = LAYOUT.lobby.matchCamera;
/** A point of the lobby: [r, i] metres and the height over its floor */
const inside = (r: number, i: number, h: number): [number, number, number] => { const [x, z] = lobby([r, i]); return [x, floorY(0) + h, z]; };
const drone = inside(H.position[0], H.position[1], H.position[2]);
const lift = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];

export const SURVEYS = {
  /** the 2017 photo's own camera (`matchCamera2017`), 3216 x 2136 */
  match2017: { from: M.position as [number, number, number], look: ahead(M.position, M.lookBearing, M.pitchDownDeg), fov: M.verticalFovDeg },
  /** from straight above, 130 m of ground from top to bottom */
  plan: { from: [-4, 330, -14], look: [-4, 0, -14], fov: 22.5, north: true },
  /** over the Buddha circle, the drone's view of both courtyard walls */
  courtyard: { from: [LAYOUT.ground.buddhaCircle.x + 32, 27, LAYOUT.ground.buddhaCircle.z + 6], look: [4, 11, -5], fov: 62 },
  /** the tower's front from a storey up: the round bay, the flat facet, the V-folds on 3 to 5 */
  tower: { from: lift(fromTower([3, 27]), 15), look: lift(fromTower([0.6, 3]), 14.5), fov: 48 },
  /** up the porch steps to the doors */
  porch: { from: lift(fromTower([4.4, 17.5]), 2.6), look: lift(fromTower([0, 3]), 3.2), fov: 52 },
  /** the stack, the arch and C's roof frame from the ground (the film at 0:50) */
  stack: { from: [30, 1.9, -16], look: lift(curveAt(10), 12.5), fov: 66 },
  /** A's end face, its turret, the prow and the wrapped pergola */
  aEnd: { from: lift(wing('A', [92, -8]), 20), look: lift(wing('A', [44, 4]), 11), fov: 40 },
  /** B and the back of C, from over the car park */
  rear: { from: [-78, 42, -30], look: [-12, 6, 0], fov: 46 },
  /** the drone clip at 0:05, just inside the doors (`lobby.matchCamera`), 16:9 */
  lobby: { from: drone, look: ahead(drone, LAYOUT.lobby.frame.axisBearing + H.yawRightDeg, H.pitchDownDeg), fov: H.verticalFovDeg },
  /** the lobby's left side: slats, benches, the straight balcony (the film at 1:10) */
  lobbyLeft: { from: inside(3.2, 6.6, 1.6), look: inside(-6.5, 12.6, 2.3), fov: 58 },
  /** past the ring in the floor to the mouths of A and B */
  lobbyRing: { from: inside(2.2, 13.2, 1.7), look: inside(-3.4, 23, 1.7), fov: 66 },
  /** A's mouth (1:35), B's with the lifts beside it (6:39, 6:49), and C's (8:45) */
  lobbyA: { from: inside(0.6, 19.4, 1.6), look: inside(-8.5, 14.6, 1.6), fov: 56 },
  lobbyLifts: { from: inside(0.4, 21.6, 1.6), look: inside(-6.6, 28.6, 1.5), fov: 66 },
  lobbyC: { from: inside(-2, 21.6, 1.6), look: inside(7, 20.6, 1.5), fov: 60 },
  /** the glass from outside, up on the porch */
  lobbyGlass: { from: inside(-1.6, -7.5, 1.9), look: inside(1, 12, 2.2), fov: 50 },
  /** south of the junction, where the user's photos were taken from: the drone before the college's front, over its plaza, the hospital's front */
  college: { campus: true, from: [-29, 13.5, 84.5], look: [0, 6.6, 84.5], fov: 62 },
  plaza: { campus: true, from: [-33, 33, 97.5], look: [-8, 2, 86.5], fov: 62 },
  hospital: { campus: true, from: [-6, 9, 86], look: [-42, 7, 101], fov: 58 },
  /** over the gate, up the forecourt: the temple, the garden, the hospital's corner, the avenue going in under its trees */
  forecourt: { campus: true, from: [-39, 26, 186], look: [-37, 0, 146], fov: 62 },
  /** from the main block's balcony along the auditorium's roof */
  hall: { campus: true, from: [-3, 15, -63], look: [40, 3.5, -72], fov: 70 },
  /** where the user's balcony photo was taken, on B's round balcony: the auditorium's slope, the rear of C, the red tower of the back gate */
  balcony: { campus: true, from: [-8.4, 15.8, -55.8], look: [24, 0.5, -56.5], fov: 80 },
  /** the user's clips of December 2026 from the same balconies: over the auditorium's end wall, along its ribs, over the pond to the north */
  hallEnd: { campus: true, from: [-9, 14.4, -56], look: [18, 1.6, -82], fov: 48 },
  ribs: { campus: true, from: [-8, 14.6, -57.5], look: [30, 3.4, -72], fov: 46 },
  pond: { campus: true, from: [-14, 14.4, -54], look: [-13, 5.4, -100], fov: 46 },
  /** the back gate from over the lawn */
  backGate: { campus: true, from: [18.6, 9, -52], look: [26.4, 7.2, -36.6], fov: 62 },
  /** where two of the user's photos of November 2014 were taken: the globe with the rose tower behind it, and the palm lawn with the terracotta frame */
  globe: { campus: true, from: [7.7, 2.2, 36.4], look: [6.2, 3.7, 46], fov: 66 },
  palms: { campus: true, from: [12.6, 2.2, 46.2], look: [28, 4.9, 57.6], fov: 72 },
  /** over the globe towards Nandhini Canteen, straight across from it */
  canteen: { campus: true, from: [9.4, 9, 36], look: [9.4, 1.6, 60], fov: 58 },
  /** the avenue, the gate and what stands either side, from straight above (+z down the picture) */
  south: { campus: true, from: [-30, 200, 118], look: [-30, 0, 117.9], fov: 40 },
} as const satisfies Record<string, Survey>;
export type SurveyId = keyof typeof SURVEYS;

export function surveyShot(name: string | null): CameraShot | null {
  if (!name || !Object.keys(SURVEYS).includes(name)) return null;
  const s: Survey = SURVEYS[name as SurveyId];
  const at = ([x, y, z]: readonly number[]): THREE.Vector3 => {
    if (s.campus) return new THREE.Vector3(x, y, z);
    const [cx, cz] = toCampus([x, z]);
    return new THREE.Vector3(cx, units(y), cz);
  };
  const [position, look] = [at(s.from), at(s.look)];
  // north on the campus: the parent transform turned the plan
  const up = s.north ? new THREE.Vector3(Math.sin(SITE.turn), 0, -Math.cos(SITE.turn)) : new THREE.Vector3(0, 1, 0);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, look, up));
  return { position, quaternion, fov: s.fov, showsPlayer: false, cut: true, snap: true };
}
