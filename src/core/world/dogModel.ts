import * as THREE from 'three';
import { sharedUniforms } from './materials';
import type { DogAnim } from './dogRig';
import type { DogPose } from './dog';
import { LOBBY_LAMPS_GLSL } from './lobbyLamps';

/**
 * Biscuit's body from a model: Quaternius's low-poly dog (CC0, `public/models/dog.glb`, EXT_meshopt_compression + KHR_mesh_quantization),
 * with its Idle and Walking clips. Loaded once, in a chunk of its own (GLTFLoader and the meshopt decoder are not in the main bundle).
 *
 * The file is an FBX export: 100x and 121.5x scales, facing +X, untextured grey. Here it is fitted to the campus (paws on y = 0, facing +Z,
 * `DOG_HEIGHT` to the top of the head, about the old built dog's size) and painted Biscuit's colours as vertex colours: golden tan, a darker
 * saddle and ears, a cream bib, belly and socks, a dark nose. Eyes, a red collar with a gold tag, its ground shadow and the heart over its
 * head are extra parts of the same skinned mesh, each on a bone, so the dog is still ONE draw call however it is posed.
 *
 * The clips give the walk and the idle breathing; DogLayer's moods (sit, lie, crouch, hop, the look, the tail) are laid on top of them by
 * turning bones after the mixer (`poseDogModel`). The model has no jaw or ear bones: a pant is a bob of the head.
 */
export const DOG_MODEL_URL = '/models/dog.glb';
/** Paws to the top of the head, standing (1 unit = 1.2 m): 0.72 m to the head, about 0.53 m to the withers, as the old built dog */
export const DOG_HEIGHT = 0.6;
/** The eyes: over the nose's height, and back from it (units), on the skull just behind the stop */
const EYE_PLACE = { up: 0.002, back: 0.132 };
/** Turns of the walk clip per unit walked, and the fastest it may go: a quick trot at heel, never a blur */
const WALK_PER_UNIT = 0.55;
const WALK_MIN = 0.9;
const WALK_MAX = 3.4;
/** The clip is an amble (a paw sweeps 0.25 units a turn): at a run the legs swing this much wider than the clip's, so it reads as a trot */
const RUN_REACH = 0.7;
/** The walk clip's paws reach this much lower than the idle's (measured): the body is lifted by it while walking */
const WALK_LIFT = 0.03;

const COAT = new THREE.Color('#c98a4a');
const SADDLE = new THREE.Color('#a4652e');
const EARS = new THREE.Color('#7b4422');
const CREAM = new THREE.Color('#f1dfc2');
const MUZZLE = new THREE.Color('#dcaa72');
const NOSE = new THREE.Color('#231a15');
const EYE = new THREE.Color('#1a1310');
const SHINE = new THREE.Color('#f6f1e8');
const COLLAR = new THREE.Color('#b3173d');
const TAG = new THREE.Color('#e3b23c');
const HEART = new THREE.Color('#e8445a');
/** Christmas: a Santa hat on the head bone (part of the same mesh, no extra draw call) */
const HAT_RED = new THREE.Color('#c8202a');
const HAT_TRIM = new THREE.Color('#f4f1ea');
const SHADOW_CORE = new THREE.Color('#26211c');
const SHADOW_RIM = new THREE.Color('#4a4339');

/** The legs' upper and lower bones, whose swing a run widens */
const LEG_SWING = new Set(['Bone014', 'Bone015', 'Bone017', 'Bone018', 'Bone008', 'Bone009', 'Bone011', 'Bone012']);

/** The model's bones by what they are (GLTFLoader strips the dots from `Bone.001`) */
const BONES = {
  hips: 'Bone',
  chest: 'Bone001',
  neck: 'Bone002',
  head: 'Bone003',
  tail: ['Bone004', 'Bone005', 'Bone006', 'Bone007'],
  /** upper, lower, paw: front right and left, back left and right */
  frontR: ['Bone014', 'Bone015', 'Bone016'],
  frontL: ['Bone017', 'Bone018', 'Bone019'],
  backL: ['Bone008', 'Bone009', 'Bone010'],
  backR: ['Bone011', 'Bone012', 'Bone013'],
} as const;

export interface DogModelUniforms {
  uGlint: { value: number };
}

export interface DogModel {
  /** add this to the scene; `poseDogModel` places it */
  root: THREE.Group;
  /** the one draw call */
  mesh: THREE.SkinnedMesh;
  uniforms: DogModelUniforms;
  /** measured once, in campus units: paws to head top, to the withers, nose to rump, the belly's height; triangles drawn */
  size: { height: number; withers: number; length: number; belly: number; triangles: number };
  dispose(): void;
}

interface Rig {
  model: DogModel;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
  bone: Record<string, THREE.Bone>;
  shadow: THREE.Bone;
  heart: THREE.Bone;
  /** where the head's top is in the head bone's own frame, for the heart */
  headTop: THREE.Vector3;
  walkTime: number;
  idleTime: number;
  /** every bone's own place and turn as the file has it: restored before each pose, so what the clips leave alone is not turned twice */
  rest: Array<{ bone: THREE.Bone; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>;
}
const rigs = new WeakMap<DogModel, Rig>();

type GLTFLike = { scene: THREE.Group; animations: THREE.AnimationClip[] };

/** Loads the model (browser): fetch, decode, fit, paint */
export async function loadDogModel(url = DOG_MODEL_URL, opts: DogExtras = {}): Promise<DogModel> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`dog model: ${res.status}`);
  return parseDogModel(await res.arrayBuffer(), opts);
}
/** Seasonal parts: `hat`, a Santa hat for Christmas */
export interface DogExtras {
  hat?: boolean;
}

/** The same from the file's bytes (verify reads it from disk) */
export async function parseDogModel(buffer: ArrayBuffer, { hat = false }: DogExtras = {}): Promise<DogModel> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await new Promise<GLTFLike>((ok, fail) => loader.parse(buffer, '', (g) => ok(g as unknown as GLTFLike), fail));
  return buildDog(gltf, hat);
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _m3 = new THREE.Matrix3();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

function buildDog(gltf: GLTFLike, hat = false): DogModel {
  const scene = gltf.scene;
  let source: THREE.SkinnedMesh | null = null;
  scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh && !source) source = o as THREE.SkinnedMesh;
  });
  if (!source) throw new Error('dog model: no skinned mesh');
  const src = source as THREE.SkinnedMesh;
  const clip = (name: string) => {
    const c = gltf.animations.find((a) => a.name.toLowerCase().endsWith(name));
    if (!c) throw new Error(`dog model: no ${name} clip`);
    return c;
  };
  const idleClip = clip('idle');
  const walkClip = clip('walking');

  // ---- fit: a group that turns the model to face +Z and scales it to the campus; the root above it is placed and turned by the brain
  const root = new THREE.Group();
  root.name = 'dog-root';
  const fit = new THREE.Group();
  fit.name = 'dog-fit';
  root.add(fit);
  fit.add(scene);
  fit.rotation.y = -Math.PI / 2;
  const mixer = new THREE.AnimationMixer(scene);
  mixer.clipAction(idleClip).play();
  mixer.setTime(0);
  root.updateMatrixWorld(true);
  src.skeleton.update();
  const pos = src.geometry.attributes.position as THREE.BufferAttribute;
  const box = new THREE.Box3();
  const rest: THREE.Vector3[] = [];
  for (let i = 0; i < pos.count; i++) {
    src.getVertexPosition(i, _v).applyMatrix4(src.matrixWorld); // skinned, then out of the mesh's frame into the world's (root at the origin)
    rest.push(_v.clone());
    box.expandByPoint(_v);
  }
  const k = DOG_HEIGHT / (box.max.y - box.min.y);
  // the middle of the legs over the origin, paws on the ground
  const legX: number[] = [];
  const legZ: number[] = [];
  for (const name of [BONES.frontR[0], BONES.frontL[0], BONES.backL[0], BONES.backR[0]]) {
    scene.getObjectByName(name)!.getWorldPosition(_v);
    legX.push(_v.x);
    legZ.push(_v.z);
  }
  const mid = new THREE.Vector3((Math.min(...legX) + Math.max(...legX)) / 2, box.min.y, (Math.min(...legZ) + Math.max(...legZ)) / 2);
  fit.scale.setScalar(k);
  fit.position.set(-mid.x * k, -mid.y * k, -mid.z * k);
  root.updateMatrixWorld(true);
  src.skeleton.update();
  for (let i = 0; i < pos.count; i++) src.getVertexPosition(i, rest[i]).applyMatrix4(src.matrixWorld);
  const restN = skinnedNormals(src);

  const bone: Record<string, THREE.Bone> = {};
  for (const b of src.skeleton.bones) bone[b.name] = b;
  const at = (name: string) => bone[name].getWorldPosition(new THREE.Vector3());

  // ---- measures, at the idle's first frame (campus units)
  const fitted = new THREE.Box3().setFromPoints(rest);
  const torso = rest.filter((_, i) => dominant(src, i, [BONES.hips, BONES.chest]));
  const belly = Math.min(...torso.map((p) => p.y));
  const withersAt = at(BONES.chest);
  const withers = Math.max(...rest.filter((p) => Math.abs(p.z - withersAt.z) < 0.04).map((p) => p.y));

  // ---- the parts beyond the model: eyes and nose shine, collar and tag, shadow, heart. Each is built in the dog's frame at this pose and
  // carried back into the mesh's own frame through its bone's bind (so it follows that bone), or onto a bone of its own
  const shadow = new THREE.Bone();
  shadow.name = 'dog-shadow';
  const heart = new THREE.Bone();
  heart.name = 'dog-heart';
  root.add(shadow, heart);
  root.updateMatrixWorld(true);
  const bones = [...src.skeleton.bones, shadow, heart];
  const inverses = [...src.skeleton.boneInverses.map((m) => m.clone()), new THREE.Matrix4(), new THREE.Matrix4()];
  const iShadow = bones.length - 2;
  const iHeart = bones.length - 1;
  const boneIndex = (name: string) => src.skeleton.bones.findIndex((b) => b.name === name);
  /** from the dog's frame at this pose into the mesh's frame, for a vertex that follows bone `i` alone */
  const backTo = (i: number) => _m.multiplyMatrices(bones[i].matrixWorld, inverses[i]).invert().clone();

  const extra = { pos: [] as number[], nrm: [] as number[], col: [] as number[], glow: [] as number[], bone: [] as number[] };
  const addGeometry = (g: THREE.BufferGeometry, place: THREE.Matrix4, toMesh: THREE.Matrix4 | null, i: number, colour: THREE.Color, glow = 0) => {
    const ng = g.index ? g.toNonIndexed() : g;
    ng.applyMatrix4(place);
    if (toMesh) ng.applyMatrix4(toMesh);
    const p = ng.attributes.position;
    const n = ng.attributes.normal;
    for (let v = 0; v < p.count; v++) {
      extra.pos.push(p.getX(v), p.getY(v), p.getZ(v));
      extra.nrm.push(n.getX(v), n.getY(v), n.getZ(v));
      extra.col.push(colour.r, colour.g, colour.b);
      extra.glow.push(glow);
      extra.bone.push(i);
    }
    ng.dispose();
    if (ng !== g) g.dispose();
  };
  const head = boneIndex(BONES.head);
  const neck = boneIndex(BONES.neck);
  const toHead = backTo(head);
  const toNeck = backTo(neck);
  const T = (x: number, y: number, z: number, s = 1, rx = 0, ry = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
  const TS = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(sx, sy, sz));

  // the head, as the model has it: the nose is its most forward point (a small block on the snout's tip); the eyes go on the skull's
  // sides above the snout's bridge, found by casting a ray at the surface the model has there
  const headPts = rest.filter((_, i) => dominant(src, i, [BONES.head]));
  const nose = headPts.reduce((a, p) => (p.z > a.z ? p : a));
  const skullTop = Math.max(...headPts.map((p) => p.y));
  const surface = restSurface(src, rest);
  const ray = new THREE.Raycaster();
  const eyeY = nose.y + EYE_PLACE.up;
  const eyeZ = nose.z - EYE_PLACE.back;
  for (const s of [1, -1] as const) {
    ray.set(new THREE.Vector3(s * 0.4, eyeY, eyeZ), new THREE.Vector3(-s, 0, 0));
    const hit = ray.intersectObject(surface, false)[0];
    if (!hit?.face) continue;
    const n = hit.face.normal.clone().normalize();
    if (n.x * s < 0) n.negate();
    // a dark almond sunk a little into the skull, facing out along the surface, with a bright fleck towards the front
    // turned a little forward of the surface's own facing, as a dog's eyes look ahead
    const facing = n.clone().multiplyScalar(s).add(new THREE.Vector3(0, 0, 0.45)).normalize();
    const look = new THREE.Quaternion().setFromUnitVectors(X, facing);
    const eye = new THREE.Matrix4().compose(hit.point.clone().addScaledVector(n, -0.003), look, new THREE.Vector3(0.009, 0.015, 0.018));
    addGeometry(new THREE.SphereGeometry(1, 8, 6), eye, toHead, head, EYE);
    const fleck = hit.point.clone().addScaledVector(n, 0.004).add(new THREE.Vector3(0, 0.004, 0.005));
    addGeometry(new THREE.SphereGeometry(1, 5, 4), T(fleck.x, fleck.y, fleck.z, 0.0035), toHead, head, SHINE, 1);
  }
  // the nose: a dark cap over the model's nose block
  addGeometry(new THREE.SphereGeometry(1, 8, 5), TS(nose.x, nose.y - 0.005, nose.z - 0.006, 0.018, 0.012, 0.012), toHead, head, NOSE);
  surface.geometry.dispose();
  // Christmas: a Santa hat on the crown, tipped back: the white trim, the red cone, the bobble at its tip
  if (hat) {
    const crown = headPts.reduce((a, p) => (p.y > a.y ? p : a));
    const tilt = -0.55;
    const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(tilt, 0, 0));
    const base = new THREE.Vector3(0, skullTop - 0.012, crown.z - 0.012);
    const along = (d: number) => base.clone().addScaledVector(up, d);
    const cone = along(0.055);
    const tip = along(0.1);
    addGeometry(new THREE.CylinderGeometry(0.05, 0.053, 0.022, 10), T(base.x, base.y, base.z, 1, tilt), toHead, head, HAT_TRIM);
    addGeometry(new THREE.ConeGeometry(0.044, 0.09, 10), T(cone.x, cone.y, cone.z, 1, tilt), toHead, head, HAT_RED);
    addGeometry(new THREE.SphereGeometry(0.017, 6, 4), T(tip.x, tip.y, tip.z), toHead, head, HAT_TRIM);
  }

  // collar: a ring round the neck where it meets the shoulders, a gold tag hanging at the throat
  const neckAt = at(BONES.neck);
  const headAt = at(BONES.head);
  const axis = headAt.clone().sub(neckAt).normalize();
  const ringAt = neckAt.clone().lerp(headAt, 0.34);
  const near = rest.filter((p) => Math.abs(_w.subVectors(p, ringAt).dot(axis)) < 0.045);
  const across = new THREE.Vector3().crossVectors(axis, X).normalize(); // up-and-back across the neck, in its own plane
  let rx = 0.03;
  let ry = 0.03;
  for (const p of near) {
    _w.subVectors(p, ringAt);
    rx = Math.max(rx, Math.abs(_w.x));
    ry = Math.max(ry, Math.abs(_w.dot(across)));
  }
  const ring = new THREE.TorusGeometry(1, 0.11, 4, 12);
  // the torus lies in its own XY plane: turn its axis (Z) onto the neck's
  const ringTurn = new THREE.Quaternion().setFromUnitVectors(Z, axis);
  const ringPlace = new THREE.Matrix4().compose(ringAt, ringTurn, new THREE.Vector3(rx * 1.1, ry * 1.1, 0.11));
  addGeometry(ring, ringPlace, toNeck, neck, COLLAR);
  // the tag at the throat: the ring's lowest point, a small gold disc facing forward
  const throat = new THREE.Vector3(0, -ry * 1.12, 0).applyQuaternion(ringTurn).add(ringAt);
  addGeometry(new THREE.CylinderGeometry(1, 1, 0.25, 8), T(throat.x, throat.y - 0.016, throat.z + 0.006, 0.016, Math.PI / 2 - 0.3), toNeck, neck, TAG, 1);

  // the shadow: an oval under the body on its own bone (the root's: it stays on the ground), dark core and a lighter rim
  const len = fitted.max.z - fitted.min.z;
  addGeometry(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), TS(0, 0, (fitted.max.z + fitted.min.z) / 2 - 0.02, 0.15, 1, len * 0.34), null, iShadow, SHADOW_CORE);
  addGeometry(new THREE.RingGeometry(1, 1.3, 14).rotateX(-Math.PI / 2), TS(0, -0.001, (fitted.max.z + fitted.min.z) / 2 - 0.02, 0.15, 1, len * 0.34), null, iShadow, SHADOW_RIM);
  // the heart over its head when it is happy, lit by uGlint, on a bone placed each frame
  for (const s of [-1, 1]) addGeometry(new THREE.SphereGeometry(0.03, 6, 4), T(s * 0.024, 0.02, 0), null, iHeart, HEART, 2);
  addGeometry(new THREE.ConeGeometry(0.042, 0.06, 6), T(0, -0.016, 0, 1, Math.PI), null, iHeart, HEART, 2);

  // ---- one geometry: the model's own vertices (painted) and the extras
  const g = src.geometry;
  const n = pos.count;
  const m = extra.pos.length / 3;
  const P = new Float32Array((n + m) * 3);
  const N = new Float32Array((n + m) * 3);
  const C = new Float32Array((n + m) * 3);
  const G = new Float32Array(n + m);
  const SI = new Uint16Array((n + m) * 4);
  const SW = new Float32Array((n + m) * 4);
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const si = g.attributes.skinIndex as THREE.BufferAttribute;
  const sw = g.attributes.skinWeight as THREE.BufferAttribute;
  const paint = coatPainter(src, rest, restN, { nose, skullTop, belly, withers, fitted });
  for (let i = 0; i < n; i++) {
    P.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
    N.set([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], i * 3);
    const c = paint(i);
    C.set([c.r, c.g, c.b], i * 3);
    for (let j = 0; j < 4; j++) {
      SI[i * 4 + j] = si.getComponent(i, j);
      SW[i * 4 + j] = sw.getComponent(i, j);
    }
  }
  for (let v = 0; v < m; v++) {
    const o = n + v;
    P.set(extra.pos.slice(v * 3, v * 3 + 3), o * 3);
    N.set(extra.nrm.slice(v * 3, v * 3 + 3), o * 3);
    C.set(extra.col.slice(v * 3, v * 3 + 3), o * 3);
    G[o] = extra.glow[v];
    SI[o * 4] = extra.bone[v];
    SW[o * 4] = 1;
  }
  const index: number[] = [];
  const srcIndex = g.index;
  if (srcIndex) for (let i = 0; i < srcIndex.count; i++) index.push(srcIndex.getX(i));
  else for (let i = 0; i < n; i++) index.push(i);
  for (let v = 0; v < m; v++) index.push(n + v);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(C, 3));
  geometry.setAttribute('glow', new THREE.BufferAttribute(G, 1));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.2);

  const uniforms: DogModelUniforms = { uGlint: { value: 1 } };
  const material = createDogModelMaterial(uniforms);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'dog';
  mesh.frustumCulled = false; // DogLayer hides it by its detail zone
  mesh.castShadow = false; // its own oval is its shadow
  mesh.receiveShadow = true;
  // the model's own mesh steps aside: the new one takes its skeleton (plus the two bones) and is bound with the identity, as the file's
  src.visible = false;
  src.parent?.remove(src);
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  g.dispose();
  (src.material as THREE.Material).dispose();

  const idle = mixer.existingAction(idleClip) ?? mixer.clipAction(idleClip);
  const walk = mixer.clipAction(walkClip);
  idle.play();
  walk.play();
  walk.setEffectiveWeight(0);

  // the heart floats over the head: where the head's top is, in the head bone's frame
  const headBone = bone[BONES.head];
  const top = headPts.reduce((a, p) => (p.y > a.y ? p : a)).clone();
  const headTop = headBone.worldToLocal(top.clone());

  const model: DogModel = {
    root,
    mesh,
    uniforms,
    size: { height: fitted.max.y - fitted.min.y, withers, length: len, belly, triangles: index.length / 3 },
    dispose() {
      mixer.stopAllAction();
      geometry.dispose();
      material.dispose();
      mesh.skeleton.dispose();
    },
  };
  const restOf = src.skeleton.bones.map((b) => ({ bone: b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  rigs.set(model, { model, mixer, idle, walk, bone, shadow, heart, headTop, walkTime: 0, idleTime: 0, rest: restOf });
  return model;
}

/** The model's surface at its rest pose (the dog's frame), to cast rays at */
function restSurface(mesh: THREE.SkinnedMesh, rest: THREE.Vector3[]): THREE.Mesh {
  const g = new THREE.BufferGeometry().setFromPoints(rest);
  if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.updateMatrixWorld(true);
  return m;
}

/** Every vertex's normal as skinned at the current pose, in the world's frame (the root at the origin) */
function skinnedNormals(mesh: THREE.SkinnedMesh): THREE.Vector3[] {
  const nrm = mesh.geometry.attributes.normal;
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  const { bones, boneInverses } = mesh.skeleton;
  const blend = new THREE.Matrix4();
  const one = new THREE.Matrix4();
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < nrm.count; i++) {
    blend.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const w = sw.getComponent(i, j);
      if (!w) continue;
      const b = si.getComponent(i, j);
      one.multiplyMatrices(bones[b].matrixWorld, boneInverses[b]);
      for (let e = 0; e < 16; e++) blend.elements[e] += one.elements[e] * w;
    }
    out.push(new THREE.Vector3(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).applyMatrix3(_m3.setFromMatrix4(blend)).normalize());
  }
  return out;
}

/** Which of these bones carries vertex `i` most */
function dominant(mesh: THREE.SkinnedMesh, i: number, names: readonly string[]): boolean {
  const si = mesh.geometry.attributes.skinIndex;
  const sw = mesh.geometry.attributes.skinWeight;
  let best = -1;
  let weight = 0;
  for (let j = 0; j < 4; j++) {
    const w = sw.getComponent(i, j);
    if (w > weight) {
      weight = w;
      best = si.getComponent(i, j);
    }
  }
  return best >= 0 && names.includes(mesh.skeleton.bones[best].name);
}

/**
 * Biscuit's coat, by where a vertex is on the fitted dog (+Z forward, paws at 0) and which bone carries it: golden tan; a darker saddle down
 * the back and the ears; cream under the chin, down the bib and belly, the socks and the tail's tip; a lighter muzzle with a dark nose
 */
function coatPainter(
  mesh: THREE.SkinnedMesh,
  rest: THREE.Vector3[],
  restN: THREE.Vector3[],
  f: { nose: THREE.Vector3; skullTop: number; belly: number; withers: number; fitted: THREE.Box3 }
): (i: number) => THREE.Color {
  const out = new THREE.Color();
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const isHead = (i: number) => dominant(mesh, i, [BONES.head]);
  const isTail = (i: number) => dominant(mesh, i, BONES.tail);
  const isTip = (i: number) => dominant(mesh, i, [BONES.tail[3]]);
  const isLeg = (i: number) => dominant(mesh, i, [...BONES.frontR, ...BONES.frontL, ...BONES.backL, ...BONES.backR]);
  const front = f.fitted.max.z;
  return (i) => {
    const p = rest[i];
    _v.copy(restN[i]);
    out.copy(COAT);
    if (isHead(i)) {
      // ears: the flaps out to the sides at the top of the skull
      const ear = smooth(0.045, 0.07, Math.abs(p.x)) * smooth(f.skullTop - 0.07, f.skullTop - 0.03, p.y);
      out.lerp(EARS, ear);
      // the muzzle in front of the eyes, lighter; cream under the jaw
      const snout = smooth(f.nose.z - 0.13, f.nose.z - 0.07, p.z) * (1 - ear);
      out.lerp(MUZZLE, snout);
      out.lerp(CREAM, smooth(-0.2, -0.75, _v.y) * (1 - ear) * 0.9);
      return out;
    }
    if (isTail(i)) {
      out.lerp(SADDLE, 0.5 * smooth(0.2, 0.8, _v.y));
      if (isTip(i)) out.lerp(CREAM, 0.85);
      return out;
    }
    if (isLeg(i)) {
      // socks: cream up from the paw; the inner side of the legs a little lighter
      out.lerp(CREAM, smooth(0.13, 0.07, p.y));
      out.lerp(CREAM, 0.35 * smooth(0.3, 0.9, -_v.x * Math.sign(p.x)));
      return out;
    }
    // body: the saddle along the top, the bib down the front of the chest, the belly underneath
    out.lerp(SADDLE, smooth(0.45, 0.9, _v.y) * smooth(f.withers - 0.12, f.withers - 0.02, p.y) * 0.85);
    const bib = smooth(0.25, 0.75, _v.z) * smooth(front - 0.42, front - 0.3, p.z);
    out.lerp(CREAM, bib);
    out.lerp(CREAM, smooth(-0.15, -0.6, _v.y) * smooth(f.belly + 0.1, f.belly + 0.02, p.y));
    return out;
  };
}

/** Lambert with the avatars' sky rim and night warmth, the heart lit by uGlint: the rig dogs' look (pattaniRig.ts), skinned */
function createDogModelMaterial(u: DogModelUniforms): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'dog-model';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float glow;\nvarying float vGlow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = glow;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vGlow;\nuniform vec3 uSkyLight;\nuniform float uNight;\nuniform float uGlint;\nuniform float uWarm;\n${LOBBY_LAMPS_GLSL}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.4 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * (0.16 + uWarm);
          totalEmissiveRadiance += diffuseColor.rgb * lobbyLamps(vViewPosition, vNormal);
          // 1: a catchlight or the tag, a little lit; 2: the heart
          totalEmissiveRadiance += diffuseColor.rgb * (step(0.5, vGlow) * step(vGlow, 1.5) * 0.45 + step(1.5, vGlow) * uGlint * 3.2);
        }`
      );
  };
  material.customProgramCacheKey = () => 'dog-model';
  return material;
}

/** Turn `bone` by `angle` about `axis` (the dog's own frame: +Z forward, +Y up, +X its left), about the bone's own joint */
function turn(rig: Rig, bone: THREE.Bone, axis: THREE.Vector3, angle: number): void {
  if (!angle || !bone.parent) return;
  rig.model.root.getWorldQuaternion(_q);
  bone.parent.getWorldQuaternion(_pq);
  _r.setFromAxisAngle(_v.copy(axis).applyQuaternion(_q), angle);
  bone.quaternion.premultiply(_pq.clone().invert().multiply(_r).multiply(_pq));
}
/** Move `bone` by (dx, dy, dz) in the dog's frame */
function shift(rig: Rig, bone: THREE.Bone, dx: number, dy: number, dz: number): void {
  if (!bone.parent || (!dx && !dy && !dz)) return;
  rig.model.root.getWorldQuaternion(_q);
  bone.parent.updateWorldMatrix(true, false);
  _m.copy(bone.parent.matrixWorld).invert();
  _m3.setFromMatrix4(_m);
  bone.position.add(_v.set(dx, dy, dz).applyQuaternion(_q).applyMatrix3(_m3));
}

/**
 * Poses the model for a frame: the place and heading (DogPose), the walk and idle clips by the stride, and DogLayer's moods on top. `moved`
 * is how far it went since the last pose (the walk's cadence follows it), `dt` the time to animate by
 */
export function poseDogModel(model: DogModel, p: DogPose, a: DogAnim, moved: number, dt: number): void {
  const rig = rigs.get(model);
  if (!rig) return;
  const { root } = model;
  const B = rig.bone;
  const sit = Math.min(1, Math.max(0, p.sit));
  const lie = Math.min(1, Math.max(0, p.lie)) * (1 - sit);
  root.position.set(p.x, p.y, p.z);
  root.rotation.set(0, p.yaw, 0);

  // ---- the clips: walk by the stride, its cadence by the ground covered (a trot at heel is a quicker walk), idle otherwise
  const going = Math.min(1, a.stride) * (1 - Math.max(sit, lie));
  const rate = Math.min(WALK_MAX, Math.max(WALK_MIN, (moved / Math.max(dt, 1e-3)) * WALK_PER_UNIT));
  rig.walkTime += dt * (going > 0.02 ? rate : 1);
  rig.idleTime += dt;
  rig.walk.time = rig.walkTime % rig.walk.getClip().duration;
  rig.idle.time = rig.idleTime % rig.idle.getClip().duration;
  rig.walk.setEffectiveWeight(going);
  rig.idle.setEffectiveWeight(1 - going);
  for (const r of rig.rest) {
    r.bone.position.copy(r.p);
    r.bone.quaternion.copy(r.q);
    r.bone.scale.copy(r.s);
  }
  rig.mixer.update(0);
  // a run reaches further than the clip's amble: each leg's swing away from its rest turn, made wider
  const reach = 1 + RUN_REACH * a.run * going;
  if (reach > 1.001)
    for (const r of rig.rest)
      if (LEG_SWING.has(r.bone.name)) {
        _r.copy(r.q).invert().multiply(r.bone.quaternion);
        const angle = 2 * Math.acos(Math.min(1, Math.max(-1, _r.w)));
        const sinHalf = Math.sqrt(Math.max(0, 1 - _r.w * _r.w));
        if (sinHalf > 1e-5) r.bone.quaternion.copy(r.q).multiply(_r.setFromAxisAngle(_w.set(_r.x, _r.y, _r.z).divideScalar(sinHalf), angle * reach));
      }
  root.updateMatrixWorld(true);

  // ---- the body: a run's bounce and reach, a hop, hiding low, sitting back on the haunches, lying down
  const size = model.size;
  const bounce = Math.abs(Math.sin(rig.walkTime * Math.PI * 2 * 1)) * 0.025 * a.run * going;
  // (the walk clip steps 3 cm lower than the idle stands: lifted by as much, so the paws stay on the ground)
  shift(rig, B[BONES.hips], 0, a.hop + bounce + WALK_LIFT * going - 0.05 * a.crouch - (size.belly + 0.01) * lie - 0.23 * sit, -0.06 * sit);
  // sitting: the body tips up about the hips; lying: level, a little roll onto one side
  turn(rig, B[BONES.hips], X, -0.62 * sit + 0.05 * a.run * Math.sin(rig.walkTime * Math.PI * 2));
  turn(rig, B[BONES.hips], Z, 0.08 * lie);
  turn(rig, B[BONES.chest], X, 0.12 * a.crouch);
  // legs: the front ones stay upright under a sitting dog and reach forward lying down; the back ones fold under it
  for (const leg of [BONES.frontR, BONES.frontL]) {
    turn(rig, B[leg[0]], X, 0.62 * sit - 1.35 * lie);
    turn(rig, B[leg[1]], X, 0.25 * lie);
  }
  for (const leg of [BONES.backL, BONES.backR]) {
    // lying, the hind legs fold flat and splay a little outwards
    const out = leg === BONES.backL ? 1 : -1;
    turn(rig, B[leg[0]], X, -1.25 * sit - 1.5 * lie);
    turn(rig, B[leg[0]], Z, out * 0.3 * lie);
    turn(rig, B[leg[1]], X, 1.9 * sit + 2.3 * lie);
    turn(rig, B[leg[2]], X, -0.9 * sit - 0.9 * lie);
  }
  // the head: looks about, tips up at you, rests low lying down; a pant (no jaw in the model) is a quick bob
  const pant = a.jaw > 0.3 ? Math.sin(rig.idleTime * 13) * 0.05 * a.jaw : 0;
  turn(rig, B[BONES.neck], Y, a.headYaw * 0.4);
  turn(rig, B[BONES.neck], X, (a.headPitch + 0.45 * sit + 0.35 * lie) * 0.4 - 0.15 * lie);
  turn(rig, B[BONES.head], Y, a.headYaw * 0.6);
  turn(rig, B[BONES.head], X, (a.headPitch + 0.45 * sit + 0.35 * lie) * 0.6 + pant);
  turn(rig, B[BONES.head], Z, -a.headTilt);
  // the tail: wags from the base, more at the tip; tucked down between the legs
  rig.model.root.updateMatrixWorld(true);
  turn(rig, B[BONES.tail[0]], X, -(1.3 * a.tuck + 0.8 * lie)); // (a turn up about X lifts the tail: down is negative)
  BONES.tail.forEach((name, i) => turn(rig, B[name], Y, a.wag * (0.35 + 0.2 * i)));

  // ---- the shadow on the ground, smaller in a hop; the heart pops over the head and rises as it fades
  const shrink = 1 - Math.min(0.4, a.hop * 2);
  rig.shadow.position.set(0, 0.012, 0.06 * sit);
  rig.shadow.scale.set(shrink * (1 + 0.15 * lie), 1, shrink * (1 - 0.2 * sit));
  if (a.heart > 0.01) {
    B[BONES.head].updateWorldMatrix(true, false);
    _w.copy(rig.headTop).applyMatrix4(B[BONES.head].matrixWorld);
    root.worldToLocal(_w);
    const pop = a.heart > 0.85 ? 1 + Math.sin(((1 - a.heart) / 0.15) * Math.PI) * 0.4 : Math.min(1, a.heart * 2.5);
    rig.heart.position.set(_w.x, _w.y + 0.12 + 0.18 * (1 - a.heart), _w.z);
    rig.heart.rotation.set(0, a.faceYaw - p.yaw, 0);
    rig.heart.scale.setScalar(pop);
  } else rig.heart.scale.setScalar(0);
  root.updateMatrixWorld(true);
}
