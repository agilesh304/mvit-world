import * as THREE from 'three';
import { HERO_SHAPE } from './heroShape';
import { CARRY, carryArm } from './avatarMesh';
import { sharedUniforms } from '../world/materials';
import { registerDataTexture } from '../world/textures';

/**
 * The playable hero: one low-poly body lofted from the turnaround's silhouette (scripts/hero-atlas.py writes the rings and the atlas),
 * photo-mapped from the front, side and back views, skinned to 12 bones, one material: one draw call.
 *
 * - Bind pose: arms hanging (the picture's A-pose is turned down about the shoulder, `ARM_REST` left out to the side), legs nearly straight.
 *   UVs are projected from where each vertex sat in the picture, so the texture follows the arm down.
 * - Each triangle takes the view its normal faces (front, back or side; the side view mirrored for the left), and the full-size patches for
 *   the face and the side of the head; the side of the torso takes a patch with the near arm painted out.
 * - `uvAlt` is the front torso with the ID painted out, shown when the ID is off (`uNoId`).
 * - Jersey tint: the shader keys the shirt by its cyan (min(g, b) - r) on the shirt's own parts and recolours it, keeping the folds.
 * - The poses follow the old avatar's shader (`avatarMesh.ts`) value for value: stride, carry channel, wave, sit, lean and hip turn,
 *   with a speed-driven gait on top (walk, run, sprint) and a kick.
 */

type Ring = readonly number[];
const S = HERO_SHAPE;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Bones, in skeleton order. N is the -X side (the hero's right), P the +X side (the arm that carries and waves, as on the old avatar) */
export const HERO_BONE = { hips: 0, spine: 1, head: 2, armN: 3, foreN: 4, armP: 5, foreP: 6, thighN: 7, shinN: 8, thighP: 9, shinP: 10, palmP: 11 } as const;
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 6];

/** How far the hanging arm stays out from the side, radians (clear of the shirt at the elbow) */
const ARM_REST = 0.16;
/** Share of the picture's stance taken out of the legs */
const LEG_STRAIGHTEN = 0.6;
/** The old avatar's hip height: seats place bodies by it (SEATED_LIFT), so a seated hero is lifted by the difference */
const OLD_HIP_Y = 0.71;
/** Where the sleeve's roll ends and the elbow bends, as a row of the picture */
const ELBOW_ROW = 585;
const KNEE_ROW = 1150;
const NECK_ROW = 292;

const rowY = (py: number) => (S.sole - py) * S.K;
const HEAD_RINGS = S.head as readonly Ring[];
const TORSO_RINGS = S.torso as readonly Ring[];
export const HERO_HIP_Y = rowY(880);
const KNEE_Y = rowY(KNEE_ROW);
const NECK_Y = rowY(NECK_ROW);

// ---- parts
const PART = { head: 0, torso: 1, arm: 2, leg: 3 } as const;

interface Built {
  pos: number[]; // posed (bind) positions
  src: number[]; // where the vertex sat in the picture (A-pose), for the UVs
  part: number[];
  skin: number[]; // 2 bones, 2 weights per vertex
  index: number[];
}

/**
 * Loft rings into a closed tube: each ring is a superellipse round `centre` in the plane of `u` (width) and `v` (depth).
 * The rings are A-pose; `place` turns a vertex into its bind position, `bind` gives its two bones and weights
 */
function loft(
  b: Built,
  part: number,
  rings: ReadonlyArray<{ c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; hw: number; hd: number }>,
  seg: number,
  exponent: number,
  place: (p: THREE.Vector3) => THREE.Vector3,
  bind: (src: THREE.Vector3) => [number, number, number],
  caps: [boolean, boolean]
): void {
  const start = b.pos.length / 3;
  const e = 2 / exponent;
  const se = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), e);
  const push = (src: THREE.Vector3) => {
    const p = place(src.clone());
    b.pos.push(p.x, p.y, p.z);
    b.src.push(src.x, src.y, src.z);
    b.part.push(part);
    const [i0, i1, w] = bind(src);
    b.skin.push(i0, i1, 1 - w, w);
  };
  for (const r of rings)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      push(r.c.clone().addScaledVector(r.u, r.hw * se(Math.cos(a))).addScaledVector(r.v, r.hd * se(Math.sin(a))));
    }
  const tri = (a: number, c: number, d: number, outward: THREE.Vector3 | null) => {
    // wound so the face looks away from the tube's axis (or along `outward` for a cap)
    const pa = v3(b.src[a * 3], b.src[a * 3 + 1], b.src[a * 3 + 2]);
    const pc = v3(b.src[c * 3], b.src[c * 3 + 1], b.src[c * 3 + 2]);
    const pd = v3(b.src[d * 3], b.src[d * 3 + 1], b.src[d * 3 + 2]);
    const n = pc.clone().sub(pa).cross(pd.clone().sub(pa));
    let out = outward;
    if (!out) {
      const ring = Math.floor((a - start) / seg);
      out = pa.clone().add(pc).add(pd).multiplyScalar(1 / 3).sub(rings[Math.min(ring, rings.length - 1)].c);
    }
    if (n.dot(out) >= 0) b.index.push(a, c, d);
    else b.index.push(a, d, c);
  };
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = start + i * seg + j;
      const c = start + i * seg + ((j + 1) % seg);
      const d = start + (i + 1) * seg + j;
      const f = start + (i + 1) * seg + ((j + 1) % seg);
      tri(a, c, d, null);
      tri(c, f, d, null);
    }
  ([0, rings.length - 1] as const).forEach((ri, k) => {
    if (!caps[k]) return;
    const r = rings[ri];
    const other = rings[k === 0 ? 1 : rings.length - 2];
    const centre = b.pos.length / 3;
    push(r.c.clone());
    const out = r.c.clone().sub(other.c).normalize();
    for (let j = 0; j < seg; j++) tri(centre, start + ri * seg + j, start + ri * seg + ((j + 1) % seg), out);
  });
}

const horizontal = (r: Ring, dx = 0) => ({ c: v3(r[1] + dx, r[0], r[3]), u: v3(1, 0, 0), v: v3(0, 0, 1), hw: r[2], hd: r[4] });

/** The joints of the bind pose (arms hanging), in the body's own frame: soles at 0, facing +Z */
export interface HeroJoints {
  pos: THREE.Vector3[];
  /** the arm's turn from the picture down to hanging, per side (-1 N, +1 P), radians about Z (angles from straight down, towards +X) */
  armTurn: Record<-1 | 1, number>;
}

function armData(side: -1 | 1) {
  return side < 0 ? S.arms.right : S.arms.left;
}

function joints(): HeroJoints {
  const pos: THREE.Vector3[] = [];
  const armTurn = { [-1]: 0, [1]: 0 } as Record<-1 | 1, number>;
  pos[HERO_BONE.hips] = v3(0, HERO_HIP_Y, 0);
  pos[HERO_BONE.spine] = v3(0, HERO_HIP_Y, 0);
  pos[HERO_BONE.head] = v3(0, NECK_Y, 0.012);
  for (const side of [-1, 1] as const) {
    const a = armData(side);
    const sh = v3(a.shoulder[0], a.shoulder[1], a.rings[1][3]);
    // the picture's arm points from the shoulder to the wrist; hanging, it points down and `ARM_REST` out
    const wrist = (a.rings as readonly Ring[]).reduce((best, r) => (Math.abs(r[0] - a.wristY) < Math.abs(best[0] - a.wristY) ? r : best));
    const now = Math.atan2(wrist[1] - sh.x, -(wrist[0] - sh.y));
    armTurn[side] = side * ARM_REST - now;
    const turn = (p: THREE.Vector3) => p.sub(sh).applyAxisAngle(v3(0, 0, 1), armTurn[side]).add(sh);
    const dir = v3(wrist[1] - sh.x, wrist[0] - sh.y, 0).normalize();
    const elbowA = sh.clone().addScaledVector(dir, (rowY(372) - rowY(ELBOW_ROW)) / Math.abs(dir.y));
    const palmRing = (a.rings as readonly Ring[]).reduce((best, r) => (Math.abs(r[0] - (a.wristY - 0.07)) < Math.abs(best[0] - (a.wristY - 0.07)) ? r : best));
    pos[side < 0 ? HERO_BONE.armN : HERO_BONE.armP] = sh.clone();
    pos[side < 0 ? HERO_BONE.foreN : HERO_BONE.foreP] = turn(elbowA.clone());
    if (side > 0) pos[HERO_BONE.palmP] = turn(v3(palmRing[1], palmRing[0], palmRing[3]));
  }
  for (const side of [-1, 1] as const) {
    const rings = (side < 0 ? S.legs.right : S.legs.left) as readonly Ring[];
    const hip = v3(rings[0][1], HERO_HIP_Y, rings[0][3]);
    pos[side < 0 ? HERO_BONE.thighN : HERO_BONE.thighP] = hip;
    const knee = rings.reduce((best, r) => (Math.abs(r[0] - KNEE_Y) < Math.abs(best[0] - KNEE_Y) ? r : best));
    pos[side < 0 ? HERO_BONE.shinN : HERO_BONE.shinP] = legPlace(side, v3(knee[1], KNEE_Y, knee[3]));
  }
  return { pos, armTurn };
}

/** The legs, turned a little in from the picture's stance about the hip */
function legTurn(side: -1 | 1): number {
  const rings = (side < 0 ? S.legs.right : S.legs.left) as readonly Ring[];
  const top = rings[0];
  const ankle = rings.reduce((best, r) => (Math.abs(r[0] - 0.12) < Math.abs(best[0] - 0.12) ? r : best));
  return -Math.atan2(ankle[1] - top[1], top[0] - ankle[0]) * LEG_STRAIGHTEN;
}
function legPlace(side: -1 | 1, p: THREE.Vector3): THREE.Vector3 {
  const rings = (side < 0 ? S.legs.right : S.legs.left) as readonly Ring[];
  const hip = v3(rings[0][1], HERO_HIP_Y, 0);
  const z = p.z;
  p.sub(hip).applyAxisAngle(v3(0, 0, 1), legTurn(side)).add(hip);
  p.z = z;
  return p;
}

// ---- projection into the atlas
type Region = { x0: number; y0: number; x1: number; y1: number; s: number; ox: number; oy: number };
const R = S.regions as unknown as Record<string, Region>;
type View = 'front' | 'back' | 'side';
/** The picture pixel a point of the A-pose body shows at, in one view */
function pixel(view: View, p: THREE.Vector3): [number, number] {
  const py = S.sole - p.y / S.K;
  if (view === 'front') return [S.fcx + p.x / S.K, py];
  if (view === 'back') return [S.bcx - p.x / S.K, py];
  return [S.scx + p.z / S.K, py];
}
const inside = (r: Region, [x, y]: [number, number], margin = 3) => x >= r.x0 + margin && x <= r.x1 - margin && y >= r.y0 + margin && y <= r.y1 - margin;
function uvOf(r: Region, [x, y]: [number, number]): [number, number] {
  const ax = r.ox + (Math.min(r.x1, Math.max(r.x0, x)) - r.x0) * r.s;
  const ay = r.oy + (Math.min(r.y1, Math.max(r.y0, y)) - r.y0) * r.s;
  return [ax / S.atlas, 1 - ay / S.atlas];
}

let cached: THREE.BufferGeometry | null = null;
let cachedJoints: HeroJoints | null = null;

export function heroJoints(): HeroJoints {
  if (!cachedJoints) cachedJoints = joints();
  return cachedJoints;
}

/** The hero's body: non-indexed (every triangle has the UVs of its own view), soles at 0, facing +Z, bind pose with the arms hanging */
export function getHeroGeometry(): THREE.BufferGeometry {
  if (cached) return cached;
  const J = heroJoints();
  const b: Built = { pos: [], src: [], part: [], skin: [], index: [] };
  const same = (p: THREE.Vector3) => p;

  // head and neck: the head bone above the neck, the spine below
  loft(b, PART.head, HEAD_RINGS.map((r) => horizontal(r)), 10, 2.1, same, (p) => [HERO_BONE.spine, HERO_BONE.head, smooth(NECK_Y - 0.015, NECK_Y + 0.04, p.y)], [true, false]);
  // torso: the hips below the belt, the spine above (bends for a lean, turns against the legs)
  loft(b, PART.torso, TORSO_RINGS.map((r) => horizontal(r)), 12, 2.6, same, (p) => [HERO_BONE.hips, HERO_BONE.spine, smooth(HERO_HIP_Y + 0.02, HERO_HIP_Y + 0.13, p.y)], [true, true]);
  // arms, rings across the arm's own line
  for (const side of [-1, 1] as const) {
    const a = armData(side);
    const rings = a.rings as readonly Ring[];
    const sh = J.pos[side < 0 ? HERO_BONE.armN : HERO_BONE.armP];
    const elbow = J.pos[side < 0 ? HERO_BONE.foreN : HERO_BONE.foreP];
    const turn = J.armTurn[side];
    const place = (p: THREE.Vector3) => p.sub(sh).applyAxisAngle(v3(0, 0, 1), turn).add(sh);
    const tubes = rings.map((r, i) => {
      const next = rings[Math.min(rings.length - 1, i + 1)];
      const prev = rings[Math.max(0, i - 1)];
      const along = v3(next[1] - prev[1], next[0] - prev[0], 0).normalize();
      return { c: v3(r[1], r[0], r[3]), u: v3(-along.y, along.x, 0), v: v3(0, 0, 1), hw: r[2], hd: r[4] };
    });
    // the elbow: the bend shares out over a few centimetres either side, measured in the bind pose
    const upper = side < 0 ? HERO_BONE.armN : HERO_BONE.armP;
    const fore = side < 0 ? HERO_BONE.foreN : HERO_BONE.foreP;
    loft(b, PART.arm, tubes, 7, 2.1, place, (p) => {
      const hung = place(p.clone());
      return [upper, fore, smooth(elbow.y + 0.03, elbow.y - 0.03, hung.y)];
    }, [true, true]);
  }
  // legs and shoes: the thigh above the knee, the shin (and the shoe) below
  for (const side of [-1, 1] as const) {
    const rings = (side < 0 ? S.legs.right : S.legs.left) as readonly Ring[];
    const thigh = side < 0 ? HERO_BONE.thighN : HERO_BONE.thighP;
    const shin = side < 0 ? HERO_BONE.shinN : HERO_BONE.shinP;
    loft(b, PART.leg, rings.map((r) => horizontal(r)), 8, 2.3, (p) => legPlace(side, p), (p) => [thigh, shin, smooth(KNEE_Y + 0.035, KNEE_Y - 0.035, p.y)], [true, true]);
  }

  // smooth normals on the shared vertices, then one set of UVs per triangle
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  ig.setIndex(b.index);
  ig.computeVertexNormals();
  const nrm = ig.attributes.normal as THREE.BufferAttribute;

  const n = b.index.length;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const UV = new Float32Array(n * 2);
  const UV2 = new Float32Array(n * 2);
  const SHIRT = new Float32Array(n);
  const SI = new Uint16Array(n * 4);
  const SW = new Float32Array(n * 4);
  const pa = v3();
  const pb = v3();
  const pc = v3();
  for (let t = 0; t < n; t += 3) {
    const ids = [b.index[t], b.index[t + 1], b.index[t + 2]];
    const src = ids.map((i) => v3(b.src[i * 3], b.src[i * 3 + 1], b.src[i * 3 + 2]));
    const part = b.part[ids[0]];
    // the view this triangle faces in the picture
    const fn = pb.copy(src[1]).sub(src[0]).cross(pc.copy(src[2]).sub(src[0])).normalize();
    const view: View = Math.abs(fn.z) >= Math.abs(fn.x) * 0.85 ? (fn.z >= 0 ? 'front' : 'back') : 'side';
    const px = src.map((p) => pixel(view, p));
    let region = R[view];
    if (view === 'front' && part === PART.head && px.every((q) => inside(R.face, q))) region = R.face;
    if (view === 'side' && part === PART.head && px.every((q) => inside(R.sideHead, q))) region = R.sideHead;
    if (view === 'side' && part === PART.torso && px.every((q) => inside(R.sideTorso, q))) region = R.sideTorso;
    const alt = view === 'front' && part === PART.torso && px.every((q) => inside(R.frontNoId, q)) ? R.frontNoId : region;
    // the shirt's own parts: the torso above the belt and the arms down to the cuff
    for (let k = 0; k < 3; k++) {
      const i = ids[k];
      const o = t + k;
      pa.set(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]);
      P.set([pa.x, pa.y, pa.z], o * 3);
      N.set([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], o * 3);
      UV.set(uvOf(region, px[k]), o * 2);
      UV2.set(uvOf(alt, px[k]), o * 2);
      const y = src[k].y;
      SHIRT[o] = part === PART.torso ? smooth(HERO_HIP_Y + 0.02, HERO_HIP_Y + 0.06, y) : part === PART.arm ? smooth(rowY(640), rowY(600), y) : 0;
      SI.set([b.skin[i * 4], b.skin[i * 4 + 1], 0, 0], o * 4);
      SW.set([b.skin[i * 4 + 2], b.skin[i * 4 + 3], 0, 0], o * 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('uvAlt', new THREE.BufferAttribute(UV2, 2));
  g.setAttribute('shirtPart', new THREE.BufferAttribute(SHIRT, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  g.boundingSphere = new THREE.Sphere(v3(0, 0.75, 0), 1.0);
  ig.dispose();
  cached = g;
  return g;
}

export const HERO_ATLAS_URL = '/textures/hero-atlas.webp';
let atlas: THREE.Texture | null = null;
function getAtlas(): THREE.Texture {
  if (atlas) return atlas;
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.flipY = true;
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = HERO_ATLAS_URL;
  }
  registerDataTexture(tex);
  atlas = tex;
  return tex;
}

export interface HeroUniforms {
  uFade: { value: number };
  uNoId: { value: number };
  uShirt: { value: THREE.Color };
  uTint: { value: number };
}

/** One material per hero (its own fade, ID and jersey); Lambert, the atlas, the avatars' rim and night warmth */
export function createHeroMaterial(): THREE.MeshLambertMaterial & { userData: { hero: HeroUniforms } } {
  const u: HeroUniforms = { uFade: { value: 1 }, uNoId: { value: 0 }, uShirt: { value: new THREE.Color('#7fb9c6') }, uTint: { value: 0 } };
  const m = new THREE.MeshLambertMaterial({ map: getAtlas() });
  m.name = 'hero';
  m.userData.hero = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 uvAlt;\nattribute float shirtPart;\nuniform float uNoId;\nvarying float vShirtPart;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = mix(vMapUv, (mapTransform * vec3(uvAlt, 1.0)).xy, uNoId);\n#endif\nvShirtPart = shirtPart;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vShirtPart;\nuniform float uFade;\nuniform vec3 uShirt;\nuniform float uTint;\nuniform vec3 uSkyLight;\nuniform float uNight;`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        // screen-door fade, as the avatars: no sorting, no blending
        if (uFade < 0.99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= uFade) discard;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          // the shirt is the cyan of the picture: recoloured to the jersey, its folds and shadows kept
          float key = smoothstep(0.02, 0.07, min(diffuseColor.g, diffuseColor.b) - diffuseColor.r) * vShirtPart * uTint;
          float luma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          vec3 jersey = uShirt * clamp(luma / 0.36, 0.0, 1.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, jersey, key);
          // the picture's studio light is baked in: lift it a touch so the sun's own shading does not darken it twice
          diffuseColor.rgb *= 1.12;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.35 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * 0.16;
        }`
      );
  };
  m.customProgramCacheKey = () => 'hero-rig';
  return m as THREE.MeshLambertMaterial & { userData: { hero: HeroUniforms } };
}

export interface HeroRig {
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  uniforms: HeroUniforms;
  dispose(): void;
}

/** One hero: the skinned mesh (one draw call) and its bones; pose it with poseHero() */
export function createHeroRig(): HeroRig {
  const J = heroJoints();
  const bones = J.pos.map(() => new THREE.Bone());
  bones.forEach((bone, i) => {
    const p = PARENT[i];
    bone.name = Object.keys(HERO_BONE)[i];
    bone.position.copy(J.pos[i]).sub(p >= 0 ? J.pos[p] : v3());
    if (p >= 0) bones[p].add(bone);
  });
  const material = createHeroMaterial();
  const mesh = new THREE.SkinnedMesh(getHeroGeometry(), material);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.name = 'player-hero';
  mesh.frustumCulled = false;
  mesh.castShadow = false; // the blob under the feet is its shadow, as for every moving body
  mesh.receiveShadow = true;
  return {
    mesh,
    bones,
    uniforms: material.userData.hero,
    dispose() {
      mesh.skeleton.dispose();
      material.dispose();
    },
  };
}

/** Everything that poses the hero for one frame. The stride, carry, wave, sit, lean and hip channels mean what they mean on the old avatar */
export interface HeroPose {
  /** stride phase (radians) and amount (0 standing, 0.85 walking, 1.25 running) */
  phase: number;
  amount: number;
  /** ground speed, units a second: blends the walk into a run and a sprint */
  speed: number;
  /** knees and hips bent: a seat or a crouch (0..1) */
  sit: number;
  /** a bench under the hero (0..1): lifts the body to the old avatar's seat height */
  seat: number;
  /** the carrying arm (carryPose()/raisedArm(): 0 none .. 4.5 aim) */
  arm: number;
  wave: number;
  /** upper body bent forward at the hips (radians) and the legs turned (radians), Ground League */
  lean: number;
  hip: number;
  /** a kick under way: 0 none, then 0..1 through it */
  kick: number;
  /** seconds, for the idle look and breathing */
  time: number;
  /** this hero's idle phase */
  idle: number;
  /** the head stays still (a match: the eyes are on the aim) */
  steady: boolean;
}

export const HERO_KICK_SECONDS = 0.62;
/** The kick, as keys over its 0..1: thigh (negative forward), knee (positive bent), lean back, arms flung */
const KICK_KEYS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 0, 0, 0],
  [0.28, 0.55, 1.5, 0.05, 0.5],
  [0.44, -1.35, 0.15, -0.2, 1],
  [0.56, -1.45, 0.08, -0.22, 1],
  [0.78, -0.4, 0.5, -0.06, 0.4],
  [1, 0, 0, 0, 0],
];
function kickAt(k: number): [number, number, number, number] {
  for (let i = 1; i < KICK_KEYS.length; i++) {
    const [t1, ...b] = KICK_KEYS[i];
    const [t0, ...a] = KICK_KEYS[i - 1];
    if (k <= t1) {
      const t = smooth(0, 1, (k - t0) / (t1 - t0));
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)];
    }
  }
  return [0, 0, 0, 0];
}

const qx = new THREE.Quaternion();
const qy = new THREE.Quaternion();
const X = v3(1, 0, 0);
const Y = v3(0, 1, 0);
const Z = v3(0, 0, 1);
function setRot(bone: THREE.Bone, x: number, y = 0, z = 0): void {
  // z after y after x, as the old shader turns an arm: swing, then twist, then out to the side
  bone.quaternion.setFromAxisAngle(Z, z).multiply(qy.setFromAxisAngle(Y, y)).multiply(qx.setFromAxisAngle(X, x));
}

/** Pose the hero's bones for one frame */
export function poseHero(rig: HeroRig, p: HeroPose): void {
  const B = rig.bones;
  const J = heroJoints();
  const amt = Number.isFinite(p.amount) ? p.amount : 0;
  const run = smooth(4.5, 8, p.speed) * Math.min(1, amt);
  const sprint = smooth(8.6, 10.4, p.speed) * Math.min(1, amt);
  const breath = Math.sin(p.time * 1.9 + p.idle);
  const kick = p.kick > 0 && p.kick < 1 ? p.kick : 0;
  const kw = kick ? smooth(0, 0.08, kick) * (1 - smooth(0.88, 1, kick)) : 0;
  const [kThigh, kKnee, kLean, kArms] = kickAt(kick);
  const wave = Math.max(0, p.wave);
  const sit = p.sit;

  // legs, as the old shader: side +1 is N (-X), -1 is P
  for (const side of [1, -1] as const) {
    const st = Math.sin(p.phase) * side;
    const ct = Math.cos(p.phase) * side;
    let thigh = -(0.62 + 0.22 * run + 0.16 * sprint) * st * amt - 1.36 * sit;
    let knee = (0.12 + 0.12 * run + (1.05 + 0.55 * run + 0.35 * sprint) * Math.max(0, ct)) * amt + 1.36 * sit;
    if (kw) {
      // the N leg (the hero's right) kicks; the other one bends under the weight
      if (side > 0) {
        thigh = lerp(thigh, kThigh, kw);
        knee = lerp(knee, kKnee, kw);
      } else {
        thigh = lerp(thigh, -0.12, kw);
        knee = lerp(knee, 0.28, kw);
      }
    }
    setRot(B[side > 0 ? HERO_BONE.thighN : HERO_BONE.thighP], thigh);
    setRot(B[side > 0 ? HERO_BONE.shinN : HERO_BONE.shinP], knee);
  }

  // arms: the P arm carries and waves (CARRY in avatarMesh.ts)
  for (const side of [1, -1] as const) {
    const st = Math.sin(p.phase) * side;
    const carryArmSide = side < 0;
    const a = carryArm(carryArmSide ? p.arm : 0);
    let elbow = -(0.16 + (0.35 + 0.3 * Math.max(0, -st)) * amt + 0.75 * sit) - (1.0 * run + 0.25 * sprint);
    let shoulder = (0.55 + 0.25 * run + 0.15 * sprint) * st * amt + 0.03 * breath * (1 - Math.min(1, amt)) - 0.5 * sit;
    elbow = lerp(elbow, -a.elbow, a.hold);
    shoulder = lerp(shoulder, a.shoulder + CARRY.swing * st * amt - 0.5 * sit, a.hold);
    let twist = a.twist * a.hold;
    let out = 0;
    let elbowOut = 0;
    if (carryArmSide && wave > 0) {
      elbow *= 1 - wave;
      elbowOut = wave * (0.25 + 0.55 * Math.sin(p.time * 9));
      shoulder = shoulder * (1 - wave) - 0.22 * wave;
      out = wave * (2.55 + 0.1 * Math.sin(p.time * 9));
    }
    if (kw) {
      // flung for balance: the kicking side's arm back, the other forward and out
      const fling = kArms * kw;
      shoulder = lerp(shoulder, side > 0 ? 0.45 : -0.55, fling * (1 - a.hold));
      out += side * -0.35 * fling;
      elbow = lerp(elbow, side > 0 ? -0.5 : -1.1, fling * (1 - a.hold));
    }
    // the shader's twist turns the hand in across the body about the upright: Y by minus the twist
    twist = -twist;
    setRot(B[side > 0 ? HERO_BONE.armN : HERO_BONE.armP], shoulder, twist, out);
    setRot(B[side > 0 ? HERO_BONE.foreN : HERO_BONE.foreP], elbow, 0, elbowOut);
  }

  // body: the stride's lean and bob, the match's lean and hip turn, the kick's lean back
  const forward = 0.07 * Math.min(1, amt) + 0.12 * run + 0.14 * sprint + p.lean + kLean * kw + 0.012 * breath * (1 - Math.min(1, amt));
  setRot(B[HERO_BONE.hips], 0, p.hip, 0);
  setRot(B[HERO_BONE.spine], forward, -p.hip, 0);
  const look = p.steady ? 0 : Math.sin(p.time * 0.55 + p.idle * 3) * 0.35 * (1 - Math.min(1, amt)) * (1 - Math.min(1, wave)) * (1 - kw);
  // the head keeps the eyes level through a sprint's lean
  setRot(B[HERO_BONE.head], -0.6 * (0.12 * run + 0.14 * sprint), look, 0);
  const bob = Math.abs(Math.cos(p.phase)) * (0.035 + 0.025 * run) * amt - 0.025 * run - 0.03 * kw;
  B[HERO_BONE.hips].position.set(0, J.pos[HERO_BONE.hips].y + bob + (OLD_HIP_Y - HERO_HIP_Y) * p.seat, 0);
}

const _m = new THREE.Matrix4();
/** The carrying palm in the hero's own frame (soles at 0, facing +Z), after poseHero(): the snack and the gear go here */
export function heroHand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
  let bone: THREE.Object3D | null = rig.bones[HERO_BONE.palmP];
  _m.identity();
  while (bone && bone !== rig.mesh) {
    bone.updateMatrix();
    _m.premultiply(bone.matrix);
    bone = bone.parent;
  }
  return out.setFromMatrixPosition(_m);
}

/** Triangles in the hero's one draw call */
export function heroTriangles(): number {
  return getHeroGeometry().attributes.position.count / 3;
}

/** The hero stands in for the 'boy' look unless switched off: `?hero=0` (kept on the device; `?hero=1` turns it back on) */
export const HERO_KEY = 'mvit_world_hero';
export function heroEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const q = new URLSearchParams(window.location.search).get('hero');
    if (q === '0' || q === '1') window.localStorage.setItem(HERO_KEY, q);
    return window.localStorage.getItem(HERO_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Ask the player's hero for a kick (K on a keyboard; Stone Run can call it too). Picked up on the next frame */
export const heroActions = { kick: 0 };
export function heroKick(): void {
  heroActions.kick++;
}
/** For shots: `?kick=0.5` holds the kick at that point of its 0..1 */
export function heldKick(): number | null {
  if (typeof window === 'undefined') return null;
  const v = Number(new URLSearchParams(window.location.search).get('kick'));
  return new URLSearchParams(window.location.search).has('kick') && Number.isFinite(v) ? Math.min(0.999, Math.max(0.001, v)) : null;
}
