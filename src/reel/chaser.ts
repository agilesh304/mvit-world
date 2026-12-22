import * as THREE from 'three';
import { HAND_DROP, JOINT, armMatrices } from '../core/world/pattaniRig';
import { PTPART, PT_HIP, PT_SCALE, createPtMesh, ptGestures } from '../core/world/ptRig';
import { MASK_LAYER } from './santaBike';

/**
 * PT Sir after Santa: the game's own PT Sir (ptRig.ts, the same mesh he patrols in), run through his chase pose from the film's clock
 * instead of his brain, so every frame is the same however slowly it is drawn. The "!" stays off: it is the game's sign, not the film's.
 */
export function createChaser(): { mesh: THREE.Mesh; place(t: number, x: number, y: number, z: number, yaw: number, speed: number): void } {
  const rig = createPtMesh();
  rig.mesh.layers.enable(MASK_LAYER);
  const M = rig.uniforms.uParts.value;
  const root = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  return {
    mesh: rig.mesh,
    place(t, x, y, z, yaw, speed) {
      const stride = t * (2 + speed * 1.25);
      const swing = Math.sin(stride) * 0.82;
      const bob = Math.abs(Math.sin(stride)) * 0.07;
      root.compose(at.set(x, y + bob, z), turn.setFromAxisAngle(up, yaw), size.setScalar(PT_SCALE)).multiply(m.makeRotationX(0.24));
      M[PTPART.BODY].copy(root);
      const head = M[PTPART.HEAD].copy(root).multiply(m.makeTranslation(...JOINT.neck)).multiply(m.makeRotationX(-0.16));
      for (const [part, j, tilt] of [[PTPART.BROW_L, JOINT.browL, 0.34], [PTPART.BROW_R, JOINT.browR, -0.34]] as const)
        M[part].copy(head).multiply(m.makeTranslation(j[0], j[1] - 0.012, j[2])).multiply(m.makeRotationZ(tilt));
      M[PTPART.LIDS].copy(head).multiply(m.makeTranslation(JOINT.lids[0], JOINT.lids[1] - 0.005, JOINT.lids[2])).multiply(m.makeScale(1, 0.2, 1));
      const [l, r] = ptGestures().run;
      // the left arm pumps, the right hand shakes a fist at the bike
      armMatrices(root, 1, { ...l!, fwd: l!.fwd - swing }, M[PTPART.UPPER_L], M[PTPART.FORE_L]);
      armMatrices(root, -1, { ...r!, fwd: 2.15 + 0.32 * Math.sin(t * 13), bend: 0.75 }, M[PTPART.UPPER_R], M[PTPART.FORE_R]);
      M[PTPART.LEG_L].copy(root).multiply(m.makeTranslation(PT_HIP[0], PT_HIP[1], 0)).multiply(m.makeRotationX(swing * 1.1));
      M[PTPART.LEG_R].copy(root).multiply(m.makeTranslation(-PT_HIP[0], PT_HIP[1], 0)).multiply(m.makeRotationX(-swing * 1.1));
      M[PTPART.WHISTLE].copy(M[PTPART.FORE_L]).multiply(m.makeTranslation(0, -HAND_DROP + 0.02, 0.05)).multiply(m.makeRotationX(Math.PI / 2));
      M[PTPART.WATCH].makeScale(0, 0, 0);
      M[PTPART.MARK].makeScale(0, 0, 0);
      M[PTPART.SHADOW].compose(at.set(x, y + 0.012, z), turn, size.set(1, 1, 1.25));
    },
  };
}
