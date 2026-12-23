import * as THREE from 'three';

/**
 * The avatar's joints: hips, spine, chest, neck, head; upper arm, forearm, hand and fingers; thigh, shin, foot and toes. One skeleton for
 * every silhouette, soles at 0, facing +Z, arms hanging. N is the -X side (the avatar's right), P the +X side (the arm that carries and
 * waves). The shoulders, elbows, hips and knees sit where the first hero had them, so every pose made for it still lands.
 */
export const HERO_BONE = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  armN: 5, foreN: 6, handN: 7, fingN: 8, indexN: 9,
  armP: 10, foreP: 11, handP: 12, fingP: 13, indexP: 14, palmP: 15,
  thighN: 16, shinN: 17, footN: 18, toeN: 19,
  thighP: 20, shinP: 21, footP: 22, toeP: 23,
  tail: 24,
} as const;
const B = HERO_BONE;
export const BONE_PARENT: readonly number[] = [
  -1, B.hips, B.spine, B.chest, B.neck,
  B.chest, B.armN, B.foreN, B.handN, B.handN,
  B.chest, B.armP, B.foreP, B.handP, B.handP, B.handP,
  B.hips, B.thighN, B.shinN, B.footN,
  B.hips, B.thighP, B.shinP, B.footP,
  B.head,
];

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const HERO_HIP_Y = 0.6284;
/** Where the ponytail and the braid are tied */
export const TAIL_AT = v3(0, 1.43, -0.108);
/** The hand's own directions in the bind pose (P side): down the forearm, across the knuckles to the thumb, out of the back of the hand */
export const HAND_WRIST = 0.72;

/** The joints of the bind pose, in HERO_BONE's order */
export interface HeroJoints {
  pos: THREE.Vector3[];
}
let cached: HeroJoints | null = null;
export function heroJoints(): HeroJoints {
  if (cached) return cached;
  const pos: THREE.Vector3[] = [];
  pos[B.hips] = v3(0, HERO_HIP_Y, 0);
  pos[B.spine] = v3(0, HERO_HIP_Y, 0);
  pos[B.chest] = v3(0, 0.93, -0.012);
  pos[B.neck] = v3(0, 1.205, -0.008);
  pos[B.head] = v3(0, 1.2535, 0.004);
  pos[B.tail] = TAIL_AT.clone();
  for (const s of [-1, 1] as const) {
    const at = (n: number, p: number, v: THREE.Vector3) => {
      pos[s < 0 ? n : p] = v.set(v.x * s, v.y, v.z);
    };
    const elbow = v3(0.2036, 0.9082, -0.0259);
    const palm = v3(0.2241, 0.6769, 0.0535);
    const down = palm.clone().sub(elbow);
    const wrist = elbow.clone().addScaledVector(down, HAND_WRIST);
    const { along, across } = handFrame();
    const knuckle = wrist.clone().addScaledVector(along, 0.076);
    at(B.armN, B.armP, v3(0.1616, 1.1685, -0.0259));
    at(B.foreN, B.foreP, elbow);
    at(B.handN, B.handP, wrist);
    at(B.fingN, B.fingP, knuckle.clone().addScaledVector(across, -0.01));
    at(B.indexN, B.indexP, knuckle.clone().addScaledVector(across, 0.026));
    if (s > 0) pos[B.palmP] = palm.clone();
    at(B.thighN, B.thighP, v3(0.0819, HERO_HIP_Y, 0.0052));
    at(B.shinN, B.shinP, v3(0.0978, 0.3402, -0.0106));
    at(B.footN, B.footP, v3(0.1, 0.078, -0.028));
    at(B.toeN, B.toeP, v3(0.107, 0.02, 0.066));
  }
  cached = { pos };
  return cached;
}

/** The turn of an elbow (setRot's angle, negative bends it) that lays the forearm in line with the upper arm: in the bind pose it hangs a little bent */
export const ELBOW_STRAIGHT = Math.atan2(0.0535 + 0.0259, 0.9082 - 0.6769);

/** The P hand's axes in the bind pose: `along` the fingers, `across` to the thumb's side (forward), `back` out of the back of the hand */
export function handFrame(): { along: THREE.Vector3; across: THREE.Vector3; back: THREE.Vector3 } {
  const along = v3(0.2241 - 0.2036, 0.6769 - 0.9082, 0.0535 + 0.0259).normalize();
  const across = v3(0, 0, 1).addScaledVector(along, -along.z).normalize();
  const back = new THREE.Vector3().crossVectors(across, along).normalize();
  if (back.x < 0) back.negate();
  return { along, across, back };
}
