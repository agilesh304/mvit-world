import * as THREE from 'three';

/**
 * An arm or a leg bent to a place in all three directions: the upper bone and the lower one turned so that the limb's end is on `to`, its elbow or knee out
 * towards `pole`. The motorbike's rider sits by it (knees either side of the tank, soles on the pegs, elbows out), alike left and right by its own making;
 * everything else keeps the older solvers, which swing a limb in one plane only. Everything in the frame of the upper bone's parent, at rest
 */
export interface Limb {
  /** at rest: the upper joint, the middle one, the end */
  from: THREE.Vector3;
  mid: THREE.Vector3;
  end: THREE.Vector3;
  /** which way its hinge goes: 1 a knee, -1 an elbow */
  hinge: 1 | -1;
}
const X = new THREE.Vector3(1, 0, 0);
const [_a, _b, _d, _p, _k, _n, _o] = Array.from({ length: 7 }, () => new THREE.Vector3());
const [_m, _r] = [new THREE.Matrix4(), new THREE.Matrix4()];
const [_upper, _lower] = [new THREE.Quaternion(), new THREE.Quaternion()];
/** The turn that takes direction `was`, hinge along X, to direction `is`, hinge along `axis` */
function turn(was: THREE.Vector3, is: THREE.Vector3, axis: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const frame = (dir: THREE.Vector3, h: THREE.Vector3, m: THREE.Matrix4) => {
    _o.copy(h).addScaledVector(dir, -h.dot(dir)).normalize();
    return m.makeBasis(_o, dir, _p.crossVectors(_o, dir));
  };
  frame(is, axis, _m);
  frame(was, X, _r);
  return out.setFromRotationMatrix(_m.multiply(_r.transpose()));
}
/** `k`: how much of it, over the pose the two bones are in; 1 is all of it */
export function bendTo(upper: THREE.Object3D, lower: THREE.Object3D, limb: Limb, to: THREE.Vector3, pole: THREE.Vector3, k: number): void {
  _a.subVectors(limb.mid, limb.from);
  _b.subVectors(limb.end, limb.mid);
  const [l1, l2] = [_a.length(), _b.length()];
  _d.subVectors(to, limb.from);
  const far = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 0.01, _d.length()));
  _d.normalize();
  const c = Math.min(1, Math.max(-1, (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far)));
  // the middle joint, off the straight line towards the pole
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  _k.copy(_d).multiplyScalar(c * l1).addScaledVector(_p, Math.sqrt(1 - c * c) * l1);
  _d.multiplyScalar(far).sub(_k).normalize();
  _k.normalize();
  _n.crossVectors(_k, _d).multiplyScalar(limb.hinge).normalize();
  if (!Number.isFinite(_n.x + _k.x + _d.x) || _n.lengthSq() < 0.5) return;
  turn(_a.normalize(), _k, _n, _upper);
  turn(_b.normalize(), _d, _n, _lower).premultiply(_o4.copy(_upper).invert());
  if (k >= 1) {
    upper.quaternion.copy(_upper);
    lower.quaternion.copy(_lower);
  } else {
    upper.quaternion.slerp(_upper, k);
    lower.quaternion.slerp(_lower, k);
  }
}
const _o4 = new THREE.Quaternion();
