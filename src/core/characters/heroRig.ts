import * as THREE from 'three';
import { HERO_GRIDS, HERO_SHAPE, type HeroGrid } from './heroShape';
import { CARRY, carryArm } from './avatarMesh';
import { sharedUniforms } from '../world/materials';
import { registerDataTexture } from '../world/textures';
import type { MountId } from '../ride/drive';
import { BIKE, SEATS, pedalAt } from '../world/bicycle';
import { bendTo, type Limb } from './twoBone';
import { emotePose, newEmotePose } from './emotePose';
import { LOBBY_LAMPS_GLSL } from '../world/lobbyLamps';

/**
 * The playable hero: one body sculpted from the turnaround (scripts/hero-atlas.py writes its grids of points and the atlas),
 * photo-mapped from the front, side and back views, skinned to 12 bones, one material: one draw call.
 *
 * - Bind pose: arms hanging (the picture's A-pose is turned down about the shoulder, `ARM_REST` left out to the side), legs nearly straight.
 * - UVs: each part (head, torso, each arm, each leg) wraps one cylindrical strip of the atlas, seam on the back's midline. The strips are
 *   baked from the front, side and back views blended by the surface's own normal (scripts/hero-atlas.py), so no view meets another at a
 *   hard cut across a cheek or a sleeve.
 * - The ID, its clip and its straps are pieces of their own, folded away when the ID is off (`uNoId`).
 * - Jersey tint: the shader keys the shirt by its cyan (min(g, b) - r) on the shirt's own parts and recolours it, keeping the folds.
 *   Remote students also get a look preset (skin tone, trousers); the Santa hat is in the mesh, folded away unless worn.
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
const TORSO_RINGS = S.torso as readonly Ring[];
export const HERO_HIP_Y = rowY(880);
const KNEE_Y = rowY(KNEE_ROW);
const NECK_Y = rowY(NECK_ROW);

// ---- parts
const PART = { head: 0, torso: 1, arm: 2, leg: 3, hat: 4, cap: 5, backpack: 6, glasses: 7, badge: 8, lanyard: 9, phone: 10, screen: 11, stick: 12, flash: 13, id: 14, lock: 15, cord: 16 } as const;
/**
 * `partKind` in the shader: 0-2 the body, 3 the Santa hat, then the wardrobe (data/wardrobe.ts), each folded away unless worn; 9-12 Selfie
 * Mode's phone (body, screen, the stick, the flash), folded away unless a selfie is on (the stick: unless it is out). 2.7: the ID (2.75 its straps, which the gold lanyard replaces),
 * folded away when the ID is off; 0.1: the hair's locks, folded away under a hat or a cap
 */
const KIND_OF: Partial<Record<number, number>> = {
  [PART.hat]: 3, [PART.cap]: 4, [PART.backpack]: 5, [PART.glasses]: 6, [PART.badge]: 7, [PART.lanyard]: 8,
  [PART.phone]: 9, [PART.screen]: 10, [PART.stick]: 11, [PART.flash]: 12,
  [PART.id]: 2.7, [PART.cord]: 2.75, [PART.lock]: 0.1,
};
/** The `partKind`s of the selfie's phone and stick */
export const PHONE_KINDS = { phone: 9, screen: 10, stick: 11, flash: 12 } as const;
type Strip = { x: number; y: number; w: number; h: number };
const STRIPS = S.strips as unknown as Record<string, Strip>;

interface Built {
  pos: number[]; // bind positions (arms hanging)
  src: number[]; // where the vertex sat in the picture (A-pose)
  part: number[];
  /** a body vertex's place on its strip (s < 0: none, a flat colour); a hat vertex's colour (1 red, 2 white), or a wardrobe piece's shade (0 to 1) */
  strip: Array<string | null>;
  s: number[];
  t: number[];
  /** the piece's last column's place: a triangle that holds it and column 0 crosses the seam */
  last: number[];
  tone: number[];
  skin: number[]; // 2 bones, 2 weights per vertex
  index: number[];
}

/**
 * Loft rings into a closed tube: each ring is a superellipse round `c` in the plane of `u` (width) and `v` (depth), its columns starting at
 * the back's midline (-v). The hat, the wardrobe and the phone are made this way; the body is `HERO_GRIDS`. `place` turns an A-pose point into its bind
 * position, `bind` gives its two bones and the second one's weight
 */
function loft(
  b: Built,
  part: number,
  rings: ReadonlyArray<{ c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; hw: number; hd: number }>,
  seg: number,
  exponent: number,
  place: (p: THREE.Vector3) => THREE.Vector3,
  bind: (src: THREE.Vector3) => [number, number, number],
  caps: readonly boolean[],
  tone: (ring: number) => number = () => 0
): void {
  const start = b.pos.length / 3;
  const e = 2 / exponent;
  const se = (t: number) => Math.sign(t) * Math.pow(Math.abs(t), e);
  const push = (src: THREE.Vector3, ring: number) => {
    const p = place(src.clone());
    b.pos.push(p.x, p.y, p.z);
    b.src.push(src.x, src.y, src.z);
    b.part.push(part);
    b.strip.push(null);
    b.s.push(-1);
    b.t.push(0);
    b.last.push(2);
    b.tone.push(tone(ring < 0 ? (ring === -1 ? 0 : rings.length - 1) : ring));
    const [i0, i1, w] = bind(src);
    b.skin.push(i0, i1, 1 - w, w);
  };
  rings.forEach((r, i) => {
    for (let j = 0; j < seg; j++) {
      const a = -Math.PI / 2 + (j / seg) * Math.PI * 2;
      push(r.c.clone().addScaledVector(r.u, r.hw * se(Math.cos(a))).addScaledVector(r.v, r.hd * se(Math.sin(a))), i);
    }
  });
  const at = (i: number) => v3(b.src[i * 3], b.src[i * 3 + 1], b.src[i * 3 + 2]);
  const tri = (a: number, c: number, d: number, out: THREE.Vector3) => {
    // wound so the face looks away from the tube's axis (or along the axis for a cap)
    const pa = at(a);
    const n = at(c).sub(pa).cross(at(d).sub(pa));
    if (n.dot(out) >= 0) b.index.push(a, c, d);
    else b.index.push(a, d, c);
  };
  const outward = (ids: number[], ring: number) => ids.reduce((s, i) => s.add(at(i)), v3()).multiplyScalar(1 / ids.length).sub(rings[ring].c);
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = start + i * seg + j;
      const c = start + i * seg + ((j + 1) % seg);
      const d = start + (i + 1) * seg + j;
      const f = start + (i + 1) * seg + ((j + 1) % seg);
      tri(a, c, d, outward([a, c, d], i));
      tri(c, f, d, outward([c, f, d], i));
    }
  ([0, rings.length - 1] as const).forEach((ri, k) => {
    if (!caps[k]) return;
    const r = rings[ri];
    const other = rings[k === 0 ? 1 : rings.length - 2];
    const centre = b.pos.length / 3;
    push(r.c.clone(), k === 0 ? -1 : -2);
    const out = r.c.clone().sub(other.c).normalize();
    for (let j = 0; j < seg; j++) tri(centre, start + ri * seg + j, start + ri * seg + ((j + 1) % seg), out);
  });
}

/**
 * One piece of the body as `scripts/hero-atlas.py` sculpted it. `light`: every other row and column of the pieces that can spare them (the
 * other players' heroes, seen from further off). A row whose points all meet (a tip, a cap) is one point: one triangle a column, not two
 */
function layGrid(b: Built, g: HeroGrid, part: number, light: boolean, place: (p: THREE.Vector3) => THREE.Vector3, bind: (src: THREE.Vector3) => [number, number, number]): void {
  const every = (n: number, last: boolean) => Array.from({ length: n }, (_, i) => i).filter((i) => !light || !g.thin || i % 2 === 0 || (last && i === n - 1));
  const rows = every(g.rows, true);
  const cols = every(g.cols, false);
  const start = b.pos.length / 3;
  const point = (r: number, c: number) => v3(g.p[(r * g.cols + c) * 3], g.p[(r * g.cols + c) * 3 + 1], g.p[(r * g.cols + c) * 3 + 2]).multiplyScalar(1e-4);
  for (const r of rows)
    for (const c of cols) {
      const src = point(r, c);
      const p = place(src.clone());
      b.pos.push(p.x, p.y, p.z);
      b.src.push(src.x, src.y, src.z);
      b.part.push(part);
      b.strip.push(g.strip);
      b.s.push(g.s[c]);
      b.t.push(g.t[r]);
      b.last.push(g.s[cols[cols.length - 1]]);
      b.tone.push(0);
      const [i0, i1, w] = bind(src);
      b.skin.push(i0, i1, 1 - w, w);
    }
  const n = cols.length;
  const shut = rows.map((r) => cols.every((c) => point(r, c).distanceToSquared(point(r, 0)) < 1e-9));
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = start + i * n + j;
      const c = start + i * n + ((j + 1) % n);
      const d = a + n;
      const e = c + n;
      if (!shut[i]) b.index.push(...(g.flip ? [a, d, c] : [a, c, d]));
      if (!shut[i + 1]) b.index.push(...(g.flip ? [c, d, e] : [c, e, d]));
    }
}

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

// ---- the Santa hat: in the same mesh, on the head bone, folded away to a point unless worn (`uHat`), so it costs no draw call
/** [radius, height] rings of the old avatar's hat (avatarMesh.ts), and its colour (1 red, 2 white) */
const HAT_RINGS: ReadonlyArray<readonly [number, number, number]> = [
  [0.146, 0.018, 2], [0.164, 0.044, 2], [0.15, 0.074, 2],
  [0.15, 0.07, 1], [0.118, 0.15, 1], [0.056, 0.235, 1], [0.012, 0.272, 1],
];
const BOBBLE: ReadonlyArray<readonly [number, number]> = [[0.016, 0.256], [0.034, 0.272], [0.034, 0.298], [0.016, 0.314]];
/** Sat on the hero's smaller head: narrower than deep, tipped back as on the old avatar */
const HAT_PLACE = new THREE.Matrix4()
  .makeTranslation(0, 1.398, 0.018)
  .multiply(new THREE.Matrix4().makeRotationX(-0.42))
  .multiply(new THREE.Matrix4().makeScale(0.63, 0.7, 0.78));

// ---- the wardrobe (data/wardrobe.ts): like the hat, in the same mesh, folded away unless worn, so it costs no draw call. Each piece is
// one plain colour from the shader (the cap in the department colour); its shade per vertex rides in `shirtPart`, which no piece uses
/** The cap's crown: [height, half width, half depth] round the head's axis, clear of the head's own rings by a centimetre or more */
const CAP_CROWN: ReadonlyArray<readonly [number, number, number]> = [
  [1.398, 0.092, 0.118], [1.436, 0.091, 0.116], [1.463, 0.084, 0.107], [1.48, 0.068, 0.088], [1.488, 0.038, 0.05],
];
const CAP_Z = 0.02;
/** The peak: a thin oval out over the brow, its front tipped down a little */
const CAP_PEAK = { y: [1.399, 1.406], z: 0.128, hw: 0.084, hd: 0.088, tilt: 0.2 };
/** The backpack, as the old avatar's (`avatarMesh.ts`), its front on the hero's back: [height, half width, half depth] */
const PACK: ReadonlyArray<readonly [number, number, number]> = [
  [0.8, 0.095, 0.052], [0.815, 0.118, 0.066], [0.88, 0.125, 0.072], [1.04, 0.122, 0.071], [1.12, 0.112, 0.064], [1.16, 0.088, 0.047],
];
const PACK_Z = -0.182;
/** A strap: this far out from the middle over the shoulder (`x`), and at its lower end on the chest (`low`); this much air off the shirt */
const STRAP = { x: 0.085, low: 0.104, air: 0.012, thick: 0.005, wide: 0.013 };
/** The press badge (the `press-badge` milestone): a little card clipped on the left chest, [x, y] of its middle, half width and height */
const BADGE = { x: 0.056, y: 1.1, hw: 0.023, hh: 0.017, deep: 0.004, air: 0.004 };
/**
 * The gold lanyard (the `gold-lanyard` milestone): straps in place of the green ones, from under the collar down the chest to the ID's
 * clip. [x, y] down the front, a breath off the shirt (`air`); the ID card itself stays the picture's
 */
const GOLD = { front: [[0.0525, 1.224], [0.042, 1.17], [0.031, 1.12], [0.02, 1.07], [0.01, 1.025], [0.003, 1.0]] as const, air: 0.008, thick: 0.004, wide: 0.009 };
/** The glasses: two rims round the eyes, a bridge and the arms back to the ears */
const SPECS = { x: 0.032, y: 1.3595, z: 0.121, a: 0.0245, b: 0.015, thick: 0.006, wide: 0.005, wrap: 0.3 };

/** The torso's own surface: the front (+1) or the back (-1) at `x` across, at height `y`, from the lofted rings */
function torsoZ(x: number, y: number, side: 1 | -1): number {
  const rs = TORSO_RINGS;
  let i = 0;
  while (i < rs.length - 2 && rs[i + 1][0] > y) i++;
  const t = Math.min(1, Math.max(0, (rs[i][0] - y) / (rs[i][0] - rs[i + 1][0])));
  const [cz, hw, hd] = [3, 2, 4].map((k) => lerp(rs[i][k], rs[i + 1][k], t));
  const e = S.torsoExp;
  const u = Math.min(1, Math.abs(x) / hw);
  return cz + side * hd * Math.pow(1 - Math.pow(u, e), 1 / e);
}

/**
 * A tube along `pts`: each ring across the path, `thick` along the path's normal that is square to `w`, `wide` along `w`
 * (straps lie flat on the body with `w` across them; the glasses' rims face forward with `w` = +Z)
 */
function tube(
  b: Built,
  part: number,
  pts: THREE.Vector3[],
  w: THREE.Vector3,
  thick: number,
  wide: number,
  seg: number,
  bone: number,
  caps: readonly boolean[],
  shade: number
): void {
  const rings = pts.map((c, i) => {
    const along = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    return { c, u: along.clone().cross(w).normalize(), v: w.clone().normalize(), hw: thick, hd: wide };
  });
  loft(b, part, rings, seg, 2, (p) => p, () => [bone, bone, 0], caps, () => shade);
}

function buildWardrobe(b: Built): void {
  const toHead = (): [number, number, number] => [HERO_BONE.head, HERO_BONE.head, 0];
  const toSpine = (): [number, number, number] => [HERO_BONE.spine, HERO_BONE.spine, 0];
  const flat = (cx: number, y: number, cz: number, hw: number, hd: number) => ({ c: v3(cx, y, cz), u: v3(1, 0, 0), v: v3(0, 0, 1), hw, hd });
  const same = (p: THREE.Vector3) => p;

  // cap: the crown (closed below, inside the head), then the peak
  loft(b, PART.cap, CAP_CROWN.map(([y, hw, hd]) => flat(0, y, CAP_Z, hw, hd)), 10, 2.2, same, toHead, [true, true], () => 1);
  const pivot = v3(0, (CAP_PEAK.y[0] + CAP_PEAK.y[1]) / 2, 0.06);
  const tip = (p: THREE.Vector3) => p.sub(pivot).applyAxisAngle(v3(1, 0, 0), CAP_PEAK.tilt).add(pivot);
  loft(b, PART.cap, CAP_PEAK.y.map((y) => flat(0, y, CAP_PEAK.z, CAP_PEAK.hw, CAP_PEAK.hd)), 12, 2.2, tip, toHead, [true, true], () => 0.72);

  // backpack: the bag on the back, then a strap over each shoulder down the chest, a breath off the shirt
  loft(b, PART.backpack, PACK.map(([y, hw, hd]) => flat(0, y, PACK_Z, hw, hd)), 10, 3.2, same, toSpine, [true, true], () => 1);
  for (const s of [-1, 1] as const) {
    const x = s * STRAP.x;
    // over the shoulder, then down the chest, out a little towards the armpit, where it ends (as under the arm to the bag)
    const out = (y: number) => s * lerp(STRAP.x, STRAP.low, smooth(1.17, 1.0, y));
    const onBack = (y: number) => v3(out(y), y, torsoZ(out(y), y, -1) - STRAP.air);
    const onFront = (y: number) => v3(out(y), y, torsoZ(out(y), y, 1) + STRAP.air);
    const pts = [onBack(1.06), onBack(1.17), v3(x, 1.215, -0.082), v3(x, 1.24, -0.035), v3(x, 1.246, 0), v3(x, 1.238, 0.035), v3(x, 1.212, 0.068), onFront(1.15), onFront(1.08), onFront(1.0)];
    tube(b, PART.backpack, pts, v3(1, 0, 0), STRAP.thick, STRAP.wide, 4, HERO_BONE.spine, [true, true], 0.82);
  }

  // glasses: a rim round each eye (its outer side swept back a little with the face), the bridge, the arms to the ears
  const N = 8;
  for (const s of [-1, 1] as const) {
    const cx = s * SPECS.x;
    const rim = Array.from({ length: N + 1 }, (_, i) => {
      const a = ((i % N) / N) * Math.PI * 2;
      const px = cx + SPECS.a * Math.cos(a);
      return v3(px, SPECS.y + SPECS.b * Math.sin(a), SPECS.z - SPECS.wrap * Math.max(0, s * (px - cx)));
    });
    tube(b, PART.glasses, rim, v3(0, 0, 1), SPECS.thick, SPECS.wide, 4, HERO_BONE.head, [false, false], 0);
    const hinge = cx + s * SPECS.a;
    tube(b, PART.glasses, [v3(hinge, SPECS.y + 0.004, SPECS.z - SPECS.wrap * SPECS.a), v3(s * 0.083, SPECS.y + 0.006, 0.075), v3(s * 0.085, SPECS.y + 0.004, 0)], v3(0, 1, 0), 0.004, 0.006, 4, HERO_BONE.head, [true, true], 0);
  }
  const bridge = SPECS.x - SPECS.a + 0.001;
  tube(b, PART.glasses, [v3(-bridge, SPECS.y + 0.006, SPECS.z + 0.001), v3(bridge, SPECS.y + 0.006, SPECS.z + 0.001)], v3(0, 0, 1), 0.004, 0.005, 4, HERO_BONE.head, [true, true], 0);

  /** a flat card facing forward on the chest: two rings stacked along z, nearly square corners */
  const card = (part: number, x: number, y: number, hw: number, hh: number, z: number, deep: number, shade: number) =>
    loft(b, part, [z, z + deep].map((cz) => ({ c: v3(x, y, cz), u: v3(1, 0, 0), v: v3(0, 1, 0), hw, hd: hh })), 8, 8, same, toSpine, [true, true], () => shade);

  // press badge: on the left chest (+x, the hero's left), a breath off the shirt at its most forward point
  const badgeZ = Math.max(...[-1, 0, 1].flatMap((i) => [-1, 1].map((j) => torsoZ(BADGE.x + i * BADGE.hw, BADGE.y + j * BADGE.hh, 1)))) + BADGE.air;
  card(PART.badge, BADGE.x, BADGE.y, BADGE.hw, BADGE.hh, badgeZ, BADGE.deep, 1);

  // gold lanyard: from under the collar down the chest on each side, in the green one's place, meeting at the clip over the ID
  for (const s of [-1, 1] as const) {
    const down = GOLD.front.map(([x, y]) => v3(s * x, y, torsoZ(s * x, y, 1) + GOLD.air));
    tube(b, PART.lanyard, down, v3(1, 0, 0), GOLD.thick, GOLD.wide, 4, HERO_BONE.spine, [true, true], 0.9);
  }
  const clipZ = torsoZ(0, 0.995, 1) + GOLD.air;
  card(PART.lanyard, 0, 0.993, 0.009, 0.011, clipZ, 0.006, 1.25);
}

/**
 * Selfie Mode's phone, held in the P hand: a slim slab across the hand (its long side along the hand's forward, which turns upright when
 * the arm is raised), the screen facing back up the arm to the face, the flash on its back. On the stick it rides `stick` further out along
 * the forearm (the shader moves it, `uStickReach`), at the end of a thin rod from the fist. Half sizes and lengths in units (1.2 m)
 */
export const PHONE = { hw: 0.031, hh: 0.06, deep: 0.009, along: 0.03, stick: 0.36, rod: 0.0065 } as const;

/** The forearm's way down in the bind pose (elbow to palm, P arm): the stick runs along it */
export function heroForearm(): THREE.Vector3 {
  const J = heroJoints();
  return J.pos[HERO_BONE.palmP].clone().sub(J.pos[HERO_BONE.foreP]).normalize();
}

function buildPhone(b: Built): void {
  const J = heroJoints();
  const down = heroForearm();
  // the phone's long side: the hand's forward, square to the arm; its width across both
  const long = v3(0, 0, 1).addScaledVector(down, -down.z).normalize();
  const wide = new THREE.Vector3().crossVectors(down, long).normalize();
  const mid = J.pos[HERO_BONE.palmP].clone().addScaledVector(down, PHONE.along);
  const toPalm = (): [number, number, number] => [HERO_BONE.palmP, HERO_BONE.palmP, 0];
  const same = (p: THREE.Vector3) => p;
  /** a rounded slab in the plane of `wide` and `long`, from `a` to `b` along the arm */
  const slab = (part: number, at: THREE.Vector3, a: number, bb: number, hw: number, hh: number, shade: number) =>
    loft(b, part, [a, bb].map((t) => ({ c: at.clone().addScaledVector(down, t), u: wide, v: long, hw, hd: hh })), 10, 7, same, toPalm, [true, true], () => shade);
  slab(PART.phone, mid, -PHONE.deep / 2, PHONE.deep / 2, PHONE.hw, PHONE.hh, 1);
  // the screen, a breath proud of the face that looks back up the arm
  slab(PART.screen, mid, -PHONE.deep / 2 - 0.0016, -PHONE.deep / 2 + 0.001, PHONE.hw - 0.0035, PHONE.hh - 0.006, 1);
  // the flash and lens on the back, at the top corner
  const corner = mid.clone().addScaledVector(long, PHONE.hh - 0.014).addScaledVector(wide, PHONE.hw - 0.012);
  slab(PART.flash, corner, PHONE.deep / 2 - 0.001, PHONE.deep / 2 + 0.0022, 0.0075, 0.0075, 1);
  // the stick: from inside the fist out to the phone's back on the stick's end
  const from = J.pos[HERO_BONE.palmP].clone().addScaledVector(down, -0.015);
  const to = mid.clone().addScaledVector(down, PHONE.stick + PHONE.deep / 2);
  tube(b, PART.stick, [from, from.clone().lerp(to, 0.5), to], long, PHONE.rod, PHONE.rod, 6, HERO_BONE.palmP, [true, true], 0.9);
}

const cached: { full?: THREE.BufferGeometry; light?: THREE.BufferGeometry } = {};
let cachedJoints: HeroJoints | null = null;

export function heroJoints(): HeroJoints {
  if (!cachedJoints) cachedJoints = joints();
  return cachedJoints;
}

/**
 * The hero's body: non-indexed (each triangle carries its strip UVs; the strips wrap at the back), soles at 0, facing +Z, arms hanging.
 * `light` is the other players' body: the same shape with fewer points
 */
export function getHeroGeometry(light = false): THREE.BufferGeometry {
  const kept = light ? cached.light : cached.full;
  if (kept) return kept;
  const J = heroJoints();
  const b: Built = { pos: [], src: [], part: [], strip: [], s: [], t: [], last: [], tone: [], skin: [], index: [] };
  const same = (p: THREE.Vector3) => p;
  const B = HERO_BONE;

  HERO_GRIDS.forEach((g, i) => {
    if (light && g.lock && i % 2) return;
    const side = g.p[0] < 0 ? -1 : 1;
    // head and neck: the head bone above the neck, the spine below. The locks turn with the head
    if (g.part === 'head') layGrid(b, g, g.lock ? PART.lock : PART.head, light, same, (p) => [B.spine, B.head, smooth(NECK_Y - 0.015, NECK_Y + 0.04, p.y)]);
    // the shirt and the seat of the trousers: the hips below the belt, the spine above (bends for a lean, turns against the legs)
    else if (g.part === 'torso' || g.part === 'hips' || g.part === 'id')
      layGrid(b, g, g.part === 'id' ? (g.strip === 'green' ? PART.cord : PART.id) : g.part === 'hips' ? PART.leg : PART.torso, light, same, (p) => [B.hips, B.spine, smooth(HERO_HIP_Y + 0.02, HERO_HIP_Y + 0.13, p.y)]);
    else if (g.part === 'arm') {
      const sh = J.pos[side < 0 ? B.armN : B.armP];
      const elbow = J.pos[side < 0 ? B.foreN : B.foreP];
      const turn = J.armTurn[side];
      const place = (p: THREE.Vector3) => p.sub(sh).applyAxisAngle(v3(0, 0, 1), turn).add(sh);
      // the elbow: the bend shares out over a few centimetres either side, measured in the bind pose
      layGrid(b, g, PART.arm, light, place, (p) => [side < 0 ? B.armN : B.armP, side < 0 ? B.foreN : B.foreP, smooth(elbow.y + 0.03, elbow.y - 0.03, place(p.clone()).y)]);
    } else {
      // legs and shoes: the thigh above the knee, the shin and the shoe below. A shoe moves in with its ankle and stays flat on the ground
      const thigh = side < 0 ? B.thighN : B.thighP;
      const shin = side < 0 ? B.shinN : B.shinP;
      const ankle = v3(((side < 0 ? S.legs.right : S.legs.left) as readonly Ring[]).reduce((best, r) => (Math.abs(r[0] - 0.09) < Math.abs(best[0] - 0.09) ? r : best))[1], 0.09, 0);
      const slide = legPlace(side, ankle.clone()).x - ankle.x;
      if (g.part === 'shoe') layGrid(b, g, PART.leg, light, (p) => p.setX(p.x + slide), () => [thigh, shin, 1]);
      else layGrid(b, g, PART.leg, light, (p) => legPlace(side, p), (p) =>
          // the top of the thigh gives way to the hips, so the seat bends round when he sits or runs and no edge stands out
          p.y > KNEE_Y + 0.05 ? [B.hips, thigh, smooth(0.735, 0.6, p.y)] : [thigh, shin, smooth(KNEE_Y + 0.035, KNEE_Y - 0.035, p.y)]);
    }
  });
  // the hat and its bobble, folded away unless worn
  const hatRing = (r: number, y: number) => ({ c: v3(0, y, 0), u: v3(1, 0, 0), v: v3(0, 0, 1), hw: r, hd: r });
  const onHead = (p: THREE.Vector3) => p.applyMatrix4(HAT_PLACE);
  const toHead = (): [number, number, number] => [HERO_BONE.head, HERO_BONE.head, 0];
  loft(b, PART.hat, HAT_RINGS.map(([r, y]) => hatRing(r, y)), 8, 2, onHead, toHead, [false, true], (i) => HAT_RINGS[i][2]);
  loft(b, PART.hat, BOBBLE.map(([r, y]) => hatRing(r, y)), 6, 2, onHead, toHead, [true, true], () => 2);
  buildWardrobe(b);
  buildPhone(b);

  // smooth normals on the shared vertices (bind pose), then each triangle's own UVs
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  ig.setIndex(b.index);
  ig.computeVertexNormals();
  const nrm = ig.attributes.normal as THREE.BufferAttribute;
  // the neck and the throat's skin in the collar's V face straight out from the neck's own line, tipped a little up: one skin in one light,
  // with no hard line where the neck goes into the shirt
  const out = new THREE.Vector3();
  const was = new THREE.Vector3();
  for (let i = 0; i < b.part.length; i++) {
    const [x, y, z] = [b.src[i * 3], b.src[i * 3 + 1], b.src[i * 3 + 2]];
    const neck = b.part[i] === PART.head ? smooth(1.25, 1.238, y) : 0;
    const throat = b.strip[i] === 'torso' && z > 0 ? smooth(1.165, 1.195, y) * smooth(0.06, 0.04, Math.abs(x)) : 0;
    const share = Math.max(neck, throat);
    if (!share) continue;
    out.set(x, 0, z + 0.01).normalize().setY(0.35).normalize();
    was.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).lerp(out, share).normalize();
    nrm.setXYZ(i, was.x, was.y, was.z);
  }
  const n = b.index.length;
  const POS = new Float32Array(n * 3);
  const NRM = new Float32Array(n * 3);
  const UV = new Float32Array(n * 2);
  const SHIRT = new Float32Array(n);
  const KIND = new Float32Array(n);
  const SI = new Uint16Array(n * 4);
  const SW = new Float32Array(n * 4);
  const A = S.atlas;
  const flat = (q: Strip): [number, number] => [(q.x + q.w / 2) / A, 1 - (q.y + q.h / 2) / A];
  for (let t = 0; t < n; t += 3) {
    const ids = [b.index[t], b.index[t + 1], b.index[t + 2]];
    const part = b.part[ids[0]];
    const key = b.strip[ids[0]];
    // round each piece: a triangle across its seam takes the strip's far end (s = 1) for its first column's corners
    const sOf = ids.map((i) => b.s[i]);
    if (Math.max(...sOf) >= b.last[ids[0]]) sOf.forEach((v, k) => { if (v === 0) sOf[k] = 1; });
    for (let k = 0; k < 3; k++) {
      const i = ids[k];
      const o = t + k;
      POS.set([b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]], o * 3);
      NRM.set([nrm.getX(i), nrm.getY(i), nrm.getZ(i)], o * 3);
      const st = key ? STRIPS[key] : null;
      const uv = st ? [(st.x + sOf[k] * st.w) / A, 1 - (st.y + b.t[i] * st.h) / A] : flat(part === PART.hat && b.tone[i] === 1 ? STRIPS.red : STRIPS.white);
      UV.set(uv, o * 2);
      // the shirt's own parts (the torso above the belt, the arms down to the cuff); the trousers (under the belt, down to the shoe); the hat
      const y = b.src[i * 3 + 1];
      const worn = KIND_OF[part];
      SHIRT[o] = part === PART.torso ? 1 : part === PART.arm ? smooth(rowY(640), rowY(600), y) : worn && worn > 3 ? b.tone[i] : 0;
      KIND[o] = worn ?? (part === PART.torso ? 2 * (1 - SHIRT[o]) : part === PART.leg ? 2 * smooth(0.085, 0.12, y) : 0);
      SI.set([b.skin[i * 4], b.skin[i * 4 + 1], 0, 0], o * 4);
      SW.set([b.skin[i * 4 + 2], b.skin[i * 4 + 3], 0, 0], o * 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(POS, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(NRM, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('shirtPart', new THREE.BufferAttribute(SHIRT, 1));
  g.setAttribute('partKind', new THREE.BufferAttribute(KIND, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  g.boundingSphere = new THREE.Sphere(v3(0, 0.75, 0), 1.0);
  ig.dispose();
  if (light) cached.light = g;
  else cached.full = g;
  return g;
}

/** The backpack's charcoal, as the old avatar's */
export const PACK_COLOUR = '#39414d';

/** Dress one hero: the Santa hat (over the cap: never both), the wardrobe's bits (data/wardrobe.ts `wearBits`) and the cap's colour */
export function dressHero(u: HeroUniforms, wear: number, hat: boolean, capColour: THREE.ColorRepresentation): void {
  u.uHat.value = hat ? 1 : 0;
  u.uWear.value.set(wear & 1 && !hat ? 1 : 0, wear & 2 ? 1 : 0, wear & 4 ? 1 : 0, wear & 8 ? 1 : 0);
  u.uGoldOn.value = wear & 16 ? 1 : 0;
  u.uCap.value.set(capColour);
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
  /** the jersey (or a remote student's own colour) and how much of it */
  uShirt: { value: THREE.Color };
  uTint: { value: number };
  /** the Santa hat: 1 worn, 0 folded away */
  uHat: { value: number };
  /** the wardrobe, 1 worn or 0 folded away: cap, backpack, glasses, press badge; and the gold lanyard (only with the ID on) */
  uWear: { value: THREE.Vector4 };
  uGoldOn: { value: number };
  /** the cap's colour (the department's), and the backpack's */
  uCap: { value: THREE.Color };
  uPack: { value: THREE.Color };
  /** the press badge's crimson (The MVIT Daily's) and the lanyard's gold */
  uBadge: { value: THREE.Color };
  uGold: { value: THREE.Color };
  /** a look preset: skin tone multiplier, trouser colour and how much of it (remote students, so a crowd is not one face twelve times) */
  uSkinTone: { value: THREE.Color };
  uTrouser: { value: THREE.Color };
  uTrouserMix: { value: number };
  /** the player's own look (data/look.ts, heroLook.ts): the shirt's pattern (WEAVES, 0 plain) and its second colour, the hair's colour and how
   *  much of it, the hair's cut (CUTS, 0 as the picture has it). All 0: the picture as it is */
  uWeave: { value: number };
  uTrim: { value: THREE.Color };
  uHair: { value: THREE.Color };
  uHairMix: { value: number };
  uCut: { value: number };
  /** a lamp's warmth after dark on top of the night's (the local hero under the gazebo's lamp, vipCorner.ts `loungeWarmth`); 0 elsewhere */
  uWarm: { value: number };
  /** Selfie Mode's phone in the hand (1) or folded away (0), on the stick (1), and the shutter's flash (0..1, fading) */
  uPhone: { value: number };
  uStick: { value: number };
  uShutter: { value: number };
  /** how far the phone rides out on the stick, in the bind pose (the same for every hero) */
  uStickReach: { value: THREE.Vector3 };
}
let stickReach: THREE.Vector3 | null = null;

/** One material per hero (its own fade, ID, jersey, hat and look); Lambert, the shared atlas, the avatars' rim and night warmth */
export function createHeroMaterial(): THREE.MeshLambertMaterial & { userData: { hero: HeroUniforms } } {
  const u: HeroUniforms = {
    uFade: { value: 1 },
    uNoId: { value: 0 },
    uShirt: { value: new THREE.Color('#7fb9c6') },
    uTint: { value: 0 },
    uHat: { value: 0 },
    uWear: { value: new THREE.Vector4() },
    uGoldOn: { value: 0 },
    uCap: { value: new THREE.Color('#2d6a9f') },
    uPack: { value: new THREE.Color(PACK_COLOUR) },
    uBadge: { value: new THREE.Color('#b3173d') },
    uGold: { value: new THREE.Color('#e0aa2a') },
    uSkinTone: { value: new THREE.Color(1, 1, 1) },
    uTrouser: { value: new THREE.Color('#1d2330') },
    uTrouserMix: { value: 0 },
    uWeave: { value: 0 },
    uTrim: { value: new THREE.Color('#f1efe8') },
    uHair: { value: new THREE.Color('#24211f') },
    uHairMix: { value: 0 },
    uCut: { value: 0 },
    uWarm: { value: 0 },
    uPhone: { value: 0 },
    uStick: { value: 0 },
    uShutter: { value: 0 },
    uStickReach: { value: (stickReach ??= heroForearm().multiplyScalar(PHONE.stick)) },
  };
  const m = new THREE.MeshLambertMaterial({ map: getAtlas() });
  m.name = 'hero';
  m.userData.hero = u;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sharedUniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float shirtPart;\nattribute float partKind;\nuniform float uNoId;\nuniform float uHat;\nuniform vec4 uWear;\nuniform float uGoldOn;\nuniform float uPhone;\nuniform float uStick;\nuniform vec3 uStickReach;\nuniform float uCut;\nvarying float vShirtPart;\nvarying float vPartKind;\nvarying vec3 vRest;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvShirtPart = shirtPart;\nvPartKind = partKind;\nvRest = position;`)
      // the hat and each piece of the wardrobe, unless worn, fold to one point inside the head: no triangle is drawn
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
        // the hair's cut: the head's own rings above the ears drawn out or in, no triangle added
        if (uCut > 0.5 && partKind < 0.5 && position.y > 1.3) {
          vec3 fromHead = position - vec3(0.0, 1.375, 0.01);
          float crown = smoothstep(1.4, 1.45, position.y);
          float back = smoothstep(0.05, -0.02, position.z) * smoothstep(1.32, 1.37, position.y);
          // (not the ears, which stand at the sides below the hair)
          float hairy = max(crown, back * (1.0 - step(0.058, abs(position.x)) * smoothstep(1.378, 1.366, position.y)));
          if (uCut < 1.5) transformed += normalize(fromHead) * 0.034 * hairy;
          else if (uCut < 2.5) transformed += vec3(0.0, 0.05, 0.022) * crown * smoothstep(-0.09, 0.07, position.z);
          else transformed -= normalize(fromHead) * 0.011 * hairy;
        }
        float wornPiece = partKind < 2.8 ? (1.0 - uNoId) * (partKind > 2.72 ? 1.0 - uGoldOn : 1.0) : partKind < 3.5 ? uHat : partKind < 4.5 ? uWear.x : partKind < 5.5 ? uWear.y : partKind < 6.5 ? uWear.z : partKind < 7.5 ? uWear.w
          : partKind < 8.5 ? uGoldOn * (1.0 - uNoId) : partKind > 10.5 && partKind < 11.5 ? uPhone * uStick : uPhone;
        if ((partKind > 2.5 && wornPiece < 0.5) || (partKind > 0.05 && partKind < 0.15 && uHat + uWear.x > 0.5)) transformed = vec3(0.0, 1.32, 0.0);
        // the phone rides out to the stick's end when the stick is out
        else if (partKind > 8.5 && (partKind < 10.5 || partKind > 11.5)) transformed += uStickReach * uStick;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vShirtPart;\nvarying float vPartKind;\nvarying vec3 vRest;\nuniform float uWeave;\nuniform vec3 uTrim;\nuniform vec3 uHair;\nuniform float uHairMix;\nuniform float uFade;\nuniform vec3 uShirt;\nuniform float uTint;\nuniform vec3 uSkinTone;\nuniform vec3 uTrouser;\nuniform float uTrouserMix;\nuniform vec3 uCap;\nuniform vec3 uPack;\nuniform vec3 uBadge;\nuniform vec3 uGold;\nuniform vec3 uSkyLight;\nuniform float uNight;\nuniform float uWarm;\nuniform float uShutter;\n${LOBBY_LAMPS_GLSL}`
      )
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
          vec3 c = diffuseColor.rgb;
          float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float worn = step(vPartKind, 2.5);
          // the shirt is the cyan of the picture: recoloured to the jersey, its folds and shadows kept
          float shirt = smoothstep(0.02, 0.07, min(c.g, c.b) - c.r) * vShirtPart;
          vec3 cloth = uShirt;
          if (uWeave > 0.5 && vShirtPart > 0.01) {
            // the pattern, in the bind pose's own height and round the body with the picture's strip; it melts into its average far off
            float up = vRest.y;
            float round = vMapUv.x;
            float trim = 0.0;
            if (uWeave < 1.5) {
              float w = fwidth(up) * 14.0;
              trim = mix(smoothstep(-0.12 - w, 0.12 + w, sin(up * 88.0)), 0.5, smoothstep(0.4, 1.4, w));
            } else if (uWeave < 2.5) {
              float w = fwidth(round) * 96.0;
              float s = abs(fract(round * 96.0) - 0.5);
              trim = mix(smoothstep(0.36 - w, 0.36 + w, s), 0.28, smoothstep(0.35, 1.0, w));
            } else if (uWeave < 3.5) {
              float w = max(fwidth(up) * 22.0, fwidth(round) * 24.0);
              float a = step(0.5, fract(up * 11.0)) + step(0.5, fract(round * 24.0));
              trim = mix(a * 0.42, 0.42, smoothstep(0.5, 1.4, w));
            } else if (uWeave < 4.5) {
              trim = smoothstep(1.052, 1.058, up) * smoothstep(1.142, 1.136, up);
            } else if (uWeave < 5.5) {
              trim = smoothstep(-0.003, 0.003, vRest.x);
            } else {
              // a jersey: the sleeves (their strips are the picture's middle row) and the shoulders in the second colour, a line round the chest
              trim = max(smoothstep(1.166, 1.172, up), max(step(vMapUv.y, 0.64), smoothstep(1.03, 1.034, up) * smoothstep(1.05, 1.046, up)));
            }
            cloth = mix(uShirt, uTrim, trim);
          }
          vec3 jersey = cloth * clamp(luma / 0.36, 0.0, 1.7);
          // the trousers' dark denim, recoloured for a look preset
          float denim = clamp(vPartKind * 0.5, 0.0, 1.0) * worn * (1.0 - shirt) * smoothstep(0.16, 0.05, luma);
          // (between the hem and the belt too: the torso's strip is the picture's top row, vMapUv.y over 0.65)
          if (uTrouserMix > 0.0 && worn > 0.5) denim = max(denim, step(0.65, vMapUv.y) * step(0.5, vRest.y) * smoothstep(${(HERO_HIP_Y + 0.125).toFixed(3)}, ${(HERO_HIP_Y + 0.105).toFixed(3)}, vRest.y) * (1.0 - smoothstep(0.02, 0.07, min(c.g, c.b) - c.r)) * smoothstep(0.16, 0.05, luma));
          vec3 trouser = uTrouser * clamp(luma / 0.05, 0.0, 2.2);
          // skin: warm, red over blue, off the shirt and the trousers
          float skin = smoothstep(0.015, 0.06, c.r - c.b) * (1.0 - shirt) * (1.0 - denim) * worn;
          c = mix(c, jersey, shirt * uTint);
          c = mix(c, trouser, denim * uTrouserMix);
          c *= mix(vec3(1.0), uSkinTone, skin);
          if (uHairMix > 0.0 && vRest.y > 1.27 && worn > 0.5) {
            // the hair: what is not skin on the head, but for the face's own (the brows, the eyes, the beard)
            float face = smoothstep(0.03, 0.06, vRest.z) * smoothstep(1.405, 1.394, vRest.y) * smoothstep(0.086, 0.07, abs(vRest.x));
            float hair = (1.0 - smoothstep(0.012, 0.04, c.r - c.b)) * (1.0 - face) * smoothstep(1.29, 1.31, vRest.y);
            c = mix(c, uHair * clamp(pow(luma / 0.05, 0.65), 0.25, 2.4), hair * uHairMix);
          }
          // the wardrobe: one colour each, shaded by the piece's own value (the cap's peak, the straps); the glasses' frames are near black
          if (vPartKind > 3.5) c = vPartKind < 4.5 ? uCap * vShirtPart : vPartKind < 5.5 ? uPack * vShirtPart : vPartKind < 6.5 ? vec3(0.045, 0.04, 0.04) : vPartKind < 7.5 ? uBadge * vShirtPart : vPartKind < 8.5 ? uGold * vShirtPart
            // the phone: graphite body, a dark blue screen (lit below), the stick's brushed grey, the flash's white
            : vPartKind < 9.5 ? vec3(0.075, 0.08, 0.095) : vPartKind < 10.5 ? vec3(0.04, 0.07, 0.13) : vPartKind < 11.5 ? vec3(0.3, 0.31, 0.33) : vec3(0.9, 0.9, 0.86);
          // matte: the picture's studio light is baked in, lifted a touch so the sun's own shading does not darken it twice
          diffuseColor.rgb = c * 1.06;
        }`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSkyLight * (0.06 + 0.3 * rim);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.42) * uNight * (0.16 + uWarm);
          totalEmissiveRadiance += diffuseColor.rgb * lobbyLamps(vViewPosition, vNormal);
          // the phone's screen glows; the shutter flashes it white, and the flash on its back
          if (vPartKind > 9.5 && vPartKind < 10.5) totalEmissiveRadiance += vec3(0.22, 0.4, 0.7) * 0.55 + vec3(1.0, 0.98, 0.94) * uShutter * 2.6;
          if (vPartKind > 11.5) totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * (0.08 + uShutter * 4.0);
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
export function createHeroRig(light = false): HeroRig {
  const J = heroJoints();
  const bones = J.pos.map(() => new THREE.Bone());
  bones.forEach((bone, i) => {
    const p = PARENT[i];
    bone.name = Object.keys(HERO_BONE)[i];
    bone.position.copy(J.pos[i]).sub(p >= 0 ? J.pos[p] : v3());
    if (p >= 0) bones[p].add(bone);
  });
  const material = createHeroMaterial();
  const mesh = new THREE.SkinnedMesh(getHeroGeometry(light), material);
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
  /** Selfie Mode (core/selfie): 0..1 of the phone raised in the left (P) hand, the right arm's pose (0 chill, 1 wave, 2 flex) and how high
   *  the lens is over the face (radians). Not a channel of the old avatar: it only ever overrides the arms and the head */
  selfie?: number;
  selfiePose?: number;
  selfiePitch?: number;
  /** where the phone hand aims, in the hero's own frame (selfieArmTarget): the arm runs out of the picture's bottom edge to the lens */
  selfieHand?: THREE.Vector3 | null;
  /** the lens is not in the hand (a postcard): the left arm hangs as it would, or flexes with the right; how far the head turns to the lens */
  selfieFree?: boolean;
  selfieTurn?: number;
  /** A greeting (presence/greet.ts): 0..1 of the right (N) hand out, and where its palm goes in the hero's own frame (`GREET_HAND` plus the
   *  move's motion). Selfie Mode's arms win over it */
  greet?: number;
  greetHand?: THREE.Vector3 | null;
  /** On a cycle (world/bicycle.ts): 0..1 of the body on the saddle, the crank's turn and the bars' steer. The hips go up onto the saddle,
   *  the feet stay on the pedals (`rideLeg()`), the hands on the grips and the back leans to the bars; a wave takes the left hand off */
  ride?: number;
  rideCrank?: number;
  rideSteer?: number;
  /** what they sit on (world/bicycle.ts `SEATS`): a cycle's pedals, a scooter's footboard, an auto's floor */
  rideKind?: MountId;
  /** A quick reaction (presence/emotes.ts): its code, how far in the body is (0..1) and the seconds since it began. emotePose.ts has the pose;
   *  Selfie Mode's arms win over it, a stride keeps its legs */
  emote?: number;
  emoteW?: number;
  emoteT?: number;
}

/**
 * Selfie Mode's arms, as [shoulder swing (negative forward), twist about the upright, out to the side (+ is out for P, - for N),
 * elbow bend (negative), forearm out]. The phone arm is aimed each frame at `selfieHand` (selfieArm()); this is where it rests without one:
 * forward and a little down, nearly straight
 */
export const SELFIE_ELBOW = -0.12;
export const SELFIE_PHONE = [-1.15, 0.5, 0, SELFIE_ELBOW, 0] as const;
/** A postcard's left arm at rest: a little out from the body, the elbow loose */
export const SELFIE_REST = [0.03, 0, 0.1, -0.16, 0] as const;
/** The other arm: hand on the hip, a wave, a bicep flex with the elbow kept near the body (not out into the people beside). Functions of
 *  the time for the moving ones */
export const SELFIE_FREE: ReadonlyArray<(t: number) => readonly [number, number, number, number, number]> = [
  () => [0.12, 0, -0.5, -0.1, 1.85],
  (t) => [-0.22, 0, -(2.55 + 0.1 * Math.sin(t * 9)), 0, -(0.25 + 0.55 * Math.sin(t * 9))],
  (t) => [-0.62, 0.5, -0.72, -0.2, -2.05 - 0.1 * Math.max(0, Math.sin(t * 3.2))],
];

/** The P (left, carrying) shoulder in the hero's own frame, arms hanging: the phone arm turns about it */
export function heroShoulderP(out: THREE.Vector3): THREE.Vector3 {
  return out.copy(heroJoints().pos[HERO_BONE.armP]);
}

const _w = new THREE.Vector3();
const _e = new THREE.Vector3();
/** Shoulder to palm of the P arm with the elbow bent `elbow` (negative: forward) */
function armReach(elbow: number): THREE.Vector3 {
  const J = heroJoints();
  _e.subVectors(J.pos[HERO_BONE.palmP], J.pos[HERO_BONE.foreP]).applyAxisAngle(X, elbow);
  return _w.subVectors(J.pos[HERO_BONE.foreP], J.pos[HERO_BONE.armP]).add(_e);
}
/** Shoulder to palm with the phone arm's elbow (the reach the arm is aimed with) */
const phoneArm = (): THREE.Vector3 => armReach(SELFIE_ELBOW);
/** The phone arm's length, shoulder to palm */
export const heroArmLength = (): number => phoneArm().length();

const _aim = new THREE.Vector3();
const _mirror = new THREE.Vector3();
/** The phone arm aimed at `target` (the hero's frame): aimArm with the phone's nearly straight elbow */
function selfieArm(target: THREE.Vector3): readonly [number, number, number, number, number] | null {
  return aimArm(phoneArm(), SELFIE_ELBOW, target);
}

/**
 * The N (right) arm's palm on `target` (the hero's frame): the elbow bent just enough for the shoulder-to-palm reach to be the target's
 * distance (as straight as the arm goes when it is further), then aimed as the P arm would be at the mirrored point, and mirrored back (the
 * twist and the turn out change sign). A greeting's hand: a handshake, a fist bump
 */
function greetArm(target: THREE.Vector3): readonly [number, number, number, number, number] | null {
  return reachArm(target, true);
}
/** A palm on `target` (the hero's frame, arms in their rest frame): the P arm, or with `mirrored` the N arm (greetArm()'s way) */
function reachArm(target: THREE.Vector3, mirrored: boolean): readonly [number, number, number, number, number] | null {
  _mirror.set(mirrored ? -target.x : target.x, target.y, target.z);
  const want = _aim.subVectors(_mirror, heroJoints().pos[HERO_BONE.armP]).length();
  // the reach shrinks as the elbow bends: bisect the bend for the wanted reach
  let lo = -2.3;
  let hi = 0;
  if (armReach(hi).length() <= want) lo = hi;
  else
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (armReach(mid).length() < want) lo = mid;
      else hi = mid;
    }
  const r = aimArm(armReach(lo), lo, _mirror);
  return r && mirrored ? [r[0], -r[1], -r[2], r[3], -r[4]] : r;
}

/** The sole under the ball of the foot, standing (a point of the shin's frame): it goes on the pedal */
const FOOT_BALL = { y: 0.0, z: 0.06 } as const;
/**
 * A leg's thigh and knee (setRot's angles: the thigh negative forward, the knee positive bent) for the ball of the foot on `ty, tz` (the
 * hero's frame, y up and z forward), the hip joint `hipY` high: two bones in the leg's own plane, the knee forward. The rest pose's own small
 * angles are allowed for; out of reach, the leg points straight at it
 */
export function rideLeg(hipY: number, ty: number, tz: number): [number, number] {
  const J = heroJoints();
  const hip = J.pos[HERO_BONE.thighP];
  const knee = J.pos[HERO_BONE.shinP];
  const v1y = knee.y - hip.y;
  const v1z = knee.z - hip.z;
  const v2y = FOOT_BALL.y - knee.y;
  const v2z = FOOT_BALL.z - knee.z;
  const L1 = Math.hypot(v1y, v1z);
  const L2 = Math.hypot(v2y, v2z);
  // a direction's angle: 0 straight down, negative forward (as a turn about X by a adds a)
  const ang = (y: number, z: number) => Math.atan2(-z, -y);
  const dy = ty - hipY;
  const dz = tz - hip.z;
  const d = Math.min(L1 + L2 - 1e-4, Math.max(Math.abs(L1 - L2) + 1e-4, Math.hypot(dy, dz)));
  const alpha = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const thighAng = ang(dy, dz) - alpha;
  const ky = hipY - Math.cos(thighAng) * L1;
  const kz = hip.z - Math.sin(thighAng) * L1;
  const shinAng = ang(ty - ky, tz - kz);
  const thigh = thighAng - ang(v1y, v1z);
  return [thigh, shinAng - ang(v2y, v2z) - thigh];
}

/** The ball of a foot after rideLeg() (the hero's frame): verify holds it on the pedal */
export function rideFoot(hipY: number, thigh: number, knee: number): { y: number; z: number } {
  const J = heroJoints();
  const hip = J.pos[HERO_BONE.thighP];
  const k = J.pos[HERO_BONE.shinP];
  const turn = (y: number, z: number, a: number): [number, number] => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const [ay, az] = turn(k.y - hip.y, k.z - hip.z, thigh);
  const [by, bz] = turn(FOOT_BALL.y - k.y, FOOT_BALL.z - k.z, thigh + knee);
  return { y: hipY + ay + by, z: hip.z + az + bz };
}

const _bikeAxis = new THREE.Vector3();
const _bikeHead = new THREE.Vector3();
/**
 * A grip of the bars (side +1 the left, P; -1 the right, N), turned `steer` about the head tube, in the hero's frame (the bike stands
 * its seat's `back` ahead of the body)
 */
export function rideGrip(side: 1 | -1, steer: number, out: THREE.Vector3, kind: MountId = 'cycle'): THREE.Vector3 {
  const { grips, back } = SEATS[kind];
  _bikeHead.set(...BIKE.head.bottom);
  _bikeAxis.set(...BIKE.head.top).sub(_bikeHead).normalize();
  out.set(side * grips[0], grips[1], grips[2]).sub(_bikeHead).applyAxisAngle(_bikeAxis, steer).add(_bikeHead);
  out.z += back;
  return out;
}

/**
 * The P arm, shoulder-to-palm `w` with the elbow at `elbow`, aimed at `target` (the hero's frame): the shoulder's swing about X then the
 * twist about the upright (`setRot`'s order, no turn out), in closed form. The swing brings the arm to the target's height, the twist round
 * to its bearing. Null if it cannot be aimed
 */
function aimArm(w: THREE.Vector3, elbow: number, target: THREE.Vector3): readonly [number, number, number, number, number] | null {
  _aim.subVectors(target, heroJoints().pos[HERO_BONE.armP]);
  const len = _aim.length();
  if (!(len > 1e-4)) return null;
  _aim.divideScalar(len);
  // after the swing s: y = wy cos s - wz sin s, which must be |w| times the aim's height
  const A = w.y;
  const B = -w.z;
  const r = Math.hypot(A, B);
  const k = Math.min(1, Math.max(-1, (w.length() * _aim.y) / r));
  // A cos s + B sin s = r cos(s - atan2(B, A)): the forward (negative) solution
  const base = Math.atan2(B, A);
  const c = Math.acos(k);
  const s1 = base - c;
  const s2 = base + c;
  const swing = Math.abs(wrap(s1 + 1.2)) < Math.abs(wrap(s2 + 1.2)) ? wrap(s1) : wrap(s2);
  const sx = w.x;
  const sz = w.y * Math.sin(swing) + w.z * Math.cos(swing);
  const twist = wrap(Math.atan2(_aim.x, _aim.z) - Math.atan2(sx, sz));
  return Number.isFinite(swing) && Number.isFinite(twist) ? [swing, twist, 0, elbow, 0] : null;
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export const HERO_KICK_SECONDS = 0.62;
/** The kick, as keys over its 0..1: thigh (negative forward), knee (positive bent), lean back, arms flung */
const KICK_KEYS: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [0, 0, 0, 0, 0],
  [0.28, 0.55, 1.5, 0.05, 0.35],
  [0.44, -1.35, 0.15, -0.18, 0.7],
  [0.56, -1.45, 0.08, -0.2, 0.7],
  [0.78, -0.4, 0.5, -0.05, 0.3],
  [1, 0, 0, 0, 0],
];
/** Where in its 0..1 the kick's foot is furthest forward: Oru Kal's strike timing (`KICK.contact` in seconds) follows it, verify checks */
export const HERO_KICK_CONTACT = KICK_KEYS[2][0];
export function kickAt(k: number): [number, number, number, number] {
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

/** The sole sits this far over the pedal's axle (the pedal's own thickness) */
const RIDE_SOLE = 0.012;
const _bar = new THREE.Vector3();
const _emote = newEmotePose();
/**
 * An arm on its grip (side +1 the left, P; -1 the right, N): the grip taken into the arms' rest frame (the hips `hipsY` high, the back bent
 * `forward` about them), then reached as a greeting's hand is
 */
function rideArm(side: 1 | -1, steer: number, hipsY: number, forward: number, kind: MountId): readonly [number, number, number, number, number] | null {
  rideGrip(side, steer, _bar, kind);
  const rest = heroJoints().pos[HERO_BONE.spine].y;
  const y = _bar.y - hipsY;
  const z = _bar.z;
  const c = Math.cos(-forward);
  const s = Math.sin(-forward);
  _bar.set(_bar.x, rest + y * c - z * s, y * s + z * c);
  return reachArm(_bar, side < 0);
}

/** Astride (the motorbike): the elbows out and down, the knees up and ahead, held to the tank; the shoulders go a little with the bars */
const ASTRIDE = { elbow: [0.95, -0.75, -0.3], knee: [0.34, 0.45, 1], turn: 0.45 } as const;
let limbs: { leg: Limb; arm: Limb } | null = null;
const _limb: Limb = { from: new THREE.Vector3(), mid: new THREE.Vector3(), end: new THREE.Vector3(), hinge: 1 };
/** One of the P limbs, or its mirror image */
function limbOf(which: 'leg' | 'arm', side: 1 | -1): Limb {
  if (!limbs) {
    const at = heroJoints().pos;
    const knee = at[HERO_BONE.shinP];
    limbs = {
      leg: { from: at[HERO_BONE.thighP].clone().sub(at[HERO_BONE.hips]), mid: knee.clone().sub(at[HERO_BONE.hips]), end: v3(knee.x, FOOT_BALL.y, FOOT_BALL.z).sub(at[HERO_BONE.hips]), hinge: 1 },
      arm: { from: at[HERO_BONE.armP].clone(), mid: at[HERO_BONE.foreP].clone(), end: at[HERO_BONE.palmP].clone(), hinge: -1 },
    };
  }
  const l = limbs[which];
  for (const k of ['from', 'mid', 'end'] as const) _limb[k].set(l[k].x * side, l[k].y, l[k].z);
  _limb.hinge = l.hinge;
  return _limb;
}
const _pole = new THREE.Vector3();
const _back = new THREE.Quaternion();

/** Pose the hero's bones for one frame */
export function poseHero(rig: HeroRig, p: HeroPose): void {
  const B = rig.bones;
  const J = heroJoints();
  const inEmote = Number.isFinite(p.emoteW) ? Math.min(1, Math.max(0, p.emoteW as number)) * (1 - Math.min(1, Math.max(0, p.selfie || 0))) : 0;
  const em = inEmote > 0 ? emotePose(p.emote ?? 0, p.emoteT ?? 0, _emote) : null;
  const ew = em ? inEmote * inEmote * (3 - 2 * inEmote) : 0;
  // running on the spot (PT Sir!): the reaction's own stride
  const phase = em?.run ? em.run.phase : p.phase;
  const speed = em?.run ? Math.max(p.speed, em.run.speed * ew) : p.speed;
  const own = Number.isFinite(p.amount) ? p.amount : 0;
  const amt = em?.run ? Math.max(own, em.run.amount * ew) : own;
  // the feet of a reaction are planted where its pose has them, unless they are walking
  const planted = em?.feet ? ew * (1 - Math.min(1, own * 1.6)) : 0;
  const run = smooth(4.5, 8, speed) * Math.min(1, amt);
  const sprint = smooth(8.6, 10.4, speed) * Math.min(1, amt);
  const breath = Math.sin(p.time * 1.9 + p.idle);
  const kick = p.kick > 0 && p.kick < 1 ? p.kick : 0;
  const kw = kick ? smooth(0, 0.08, kick) * (1 - smooth(0.88, 1, kick)) : 0;
  const [kThigh, kKnee, kLean, kArms] = kickAt(kick);
  const wave = Math.max(0, p.wave);
  const sit = p.sit;
  const sel = Math.min(1, Math.max(0, Number.isFinite(p.selfie) ? (p.selfie as number) : 0));
  const selfiePose = Math.min(SELFIE_FREE.length - 1, Math.max(0, Math.round(p.selfiePose ?? 0)));
  // on a cycle: the hips up on the saddle and the back bent to the bars (the head kept up), legs and arms aimed below
  const rd = Math.min(1, Math.max(0, Number.isFinite(p.ride) ? (p.ride as number) : 0));
  const crank = Number.isFinite(p.rideCrank) ? (p.rideCrank as number) : 0;
  const steer = Number.isFinite(p.rideSteer) ? (p.rideSteer as number) : 0;
  const kind = p.rideKind ?? 'cycle';
  const seat = SEATS[kind];
  const bob = Math.abs(Math.cos(phase)) * (0.035 + 0.025 * run) * amt - 0.025 * run - 0.03 * kw;
  const hipsY = J.pos[HERO_BONE.hips].y + bob + (OLD_HIP_Y - HERO_HIP_Y) * p.seat + seat.lift * rd + (em ? (em.hop - em.drop) * ew : 0);
  const forward = 0.07 * Math.min(1, amt) + 0.12 * run + 0.14 * sprint + p.lean + kLean * kw + 0.012 * breath * (1 - Math.min(1, amt)) + seat.lean * rd + (em ? em.lean * ew : 0);

  const astride = rd > 0 && !!seat.feet?.x && !em;

  // legs, as the old shader: side +1 is N (-X), -1 is P
  for (const side of [1, -1] as const) {
    const st = Math.sin(phase) * side;
    const ct = Math.cos(phase) * side;
    let thigh = -(0.62 + 0.22 * run + 0.16 * sprint) * st * amt - 1.36 * sit;
    let knee = (0.12 + 0.12 * run + (1.05 + 0.55 * run + 0.35 * sprint) * Math.max(0, ct)) * amt + 1.36 * sit;
    if (rd > 0) {
      // the ball of the foot on its pedal: the left (P) leg on the left pedal, the right on the one half a turn on
      const pedal = pedalAt(crank, side > 0 ? -1 : 1);
      const [t, k] = rideLeg(hipsY, (seat.feet ? seat.feet.y : pedal.y) + RIDE_SOLE, (seat.feet ? seat.feet.z : pedal.z) + seat.back);
      thigh = lerp(thigh, t, rd);
      knee = lerp(knee, k, rd);
    }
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
    if (em && planted > 0) {
      const [t, k] = rideLeg(hipsY, 0, (side > 0 ? em.feet!.right : em.feet!.left) + FOOT_BALL.z);
      thigh = lerp(thigh, t, planted);
      knee = lerp(knee, k, planted);
    } else if (em && em.drop > 0) {
      // the knees take a bounce that has no feet of its own
      const [t, k] = rideLeg(hipsY, 0, FOOT_BALL.z);
      thigh = lerp(thigh, t, ew * (1 - Math.min(1, amt)));
      knee = lerp(knee, k, ew * (1 - Math.min(1, amt)));
    }
    setRot(B[side > 0 ? HERO_BONE.thighN : HERO_BONE.thighP], thigh, 0, em ? -side * em.spread * ew * (1 - Math.min(1, amt)) : 0);
    setRot(B[side > 0 ? HERO_BONE.shinN : HERO_BONE.shinP], knee);
    if (astride && seat.feet?.x) {
      const s = side > 0 ? -1 : 1;
      _bar.set(s * seat.feet.x, seat.feet.y + RIDE_SOLE - hipsY, seat.feet.z + seat.back);
      bendTo(B[side > 0 ? HERO_BONE.thighN : HERO_BONE.thighP], B[side > 0 ? HERO_BONE.shinN : HERO_BONE.shinP], limbOf('leg', s), _bar, _pole.set(s * ASTRIDE.knee[0], ASTRIDE.knee[1], ASTRIDE.knee[2]), rd);
    }
  }

  // arms: the P arm carries and waves (CARRY in avatarMesh.ts)
  for (const side of [1, -1] as const) {
    const st = Math.sin(phase) * side;
    const carryArmSide = side < 0;
    const a = carryArm(carryArmSide ? p.arm : 0);
    // a walk keeps the forward hand low and relaxed (no tray-carry forearm); the run's and sprint's pump is the old value, eased in by `run`
    const fwd = Math.max(0, -st);
    const walkElbow = -(0.14 + (0.18 + 0.12 * fwd) * amt);
    const runElbow = -(0.16 + (0.35 + 0.3 * fwd) * amt);
    const walkSwing = 0.55 * st * amt * (1 - 0.3 * fwd);
    // seated: the upper arm hangs nearly straight, the forearm angles down onto the thigh, turned in so the palm rests face down
    let elbow = lerp(walkElbow, runElbow, run) - (1.0 * run + 0.25 * sprint) - 0.56 * sit;
    let shoulder = lerp(walkSwing, 0.55 * st * amt, run) + (0.25 * run + 0.15 * sprint) * st * amt + 0.03 * breath * (1 - Math.min(1, amt)) - 0.26 * sit;
    elbow = lerp(elbow, -a.elbow, a.hold);
    shoulder = lerp(shoulder, a.shoulder + CARRY.swing * st * amt - 0.5 * sit, a.hold);
    // the carry twist's sense, mirrored for the N arm
    let twist = lerp(-side * 0.5 * sit, a.twist, a.hold);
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
      // relaxed: the elbows stay bent, the swing a counterweight rather than a fling
      // and low: the balance arms angle down and out, a soft bend at the elbow, neither forearm held level
      shoulder = lerp(shoulder, side > 0 ? 0.3 : -0.3, fling * (1 - a.hold));
      out += side * -0.34 * fling;
      elbow = lerp(elbow, side > 0 ? -0.42 : -0.5, fling * (1 - a.hold));
    }
    // the shader's twist turns the hand in across the body about the upright: Y by minus the twist
    twist = -twist;
    const onBars = rd > 0 ? rideArm(side > 0 ? -1 : 1, steer, hipsY, forward, kind) : null;
    if (onBars) {
      // the hands on the grips; a wave lets go of the left one
      const k = rd * (side < 0 ? 1 - Math.min(1, wave) : 1);
      shoulder = lerp(shoulder, onBars[0], k);
      twist = lerp(twist, onBars[1], k);
      out = lerp(out, onBars[2], k);
      elbow = lerp(elbow, onBars[3], k);
      elbowOut = lerp(elbowOut, onBars[4], k);
    }
    const gr = side > 0 && p.greetHand && Number.isFinite(p.greet) ? Math.min(1, Math.max(0, p.greet as number)) : 0;
    const meet = gr > 0 ? greetArm(p.greetHand as THREE.Vector3) : null;
    if (meet) {
      // a greeting: the right hand out to the partner's
      shoulder = lerp(shoulder, meet[0], gr);
      twist = lerp(twist, meet[1], gr);
      out = lerp(out, meet[2], gr);
      elbow = lerp(elbow, meet[3], gr);
      elbowOut = lerp(elbowOut, meet[4], gr);
    }
    if (em && !em.run && !(carryArmSide && wave > 0)) {
      // a quick reaction: both arms are its own (running for it, they are the run's; a wave keeps its hand)
      const to = side > 0 ? em.right : em.left;
      shoulder = lerp(shoulder, to[0], ew);
      twist = lerp(twist, to[1], ew);
      out = lerp(out, to[2], ew);
      elbow = lerp(elbow, to[3], ew);
      elbowOut = lerp(elbowOut, to[4], ew);
    }
    if (sel > 0) {
      // Selfie Mode: the phone in the P hand, the N arm in the chosen pose
      // (a postcard: the P arm is free too. It rests at the side, or mirrors the N arm's flex)
      const free = SELFIE_FREE[selfiePose](p.time);
      const to = side > 0 ? free : p.selfieFree ? (selfiePose === 2 ? [free[0], -free[1], -free[2], free[3], -free[4]] : SELFIE_REST) : (p.selfieHand && selfieArm(p.selfieHand)) || SELFIE_PHONE;
      shoulder = lerp(shoulder, to[0], sel);
      twist = lerp(twist, to[1], sel);
      out = lerp(out, to[2], sel);
      elbow = lerp(elbow, to[3], sel);
      elbowOut = lerp(elbowOut, to[4], sel);
    }
    setRot(B[side > 0 ? HERO_BONE.armN : HERO_BONE.armP], shoulder, twist, out);
    setRot(B[side > 0 ? HERO_BONE.foreN : HERO_BONE.foreP], elbow, 0, elbowOut);
    if (astride && !(gr > 0) && !(sel > 0)) {
      const s = side > 0 ? -1 : 1;
      const rest = J.pos[HERO_BONE.spine];
      _back.setFromAxisAngle(Y, ASTRIDE.turn * steer * rd).multiply(qx.setFromAxisAngle(X, forward)).invert();
      rideGrip(s, steer, _bar, kind);
      _bar.y -= hipsY;
      _bar.applyQuaternion(_back).add(rest);
      bendTo(B[side > 0 ? HERO_BONE.armN : HERO_BONE.armP], B[side > 0 ? HERO_BONE.foreN : HERO_BONE.foreP], limbOf('arm', s), _bar, _pole.set(s * ASTRIDE.elbow[0], ASTRIDE.elbow[1], ASTRIDE.elbow[2]), rd * (side < 0 ? 1 - Math.min(1, wave) : 1));
    }
  }

  // body: the stride's lean and bob, the match's lean and hip turn, the kick's lean back, a rider's lean to the bars
  setRot(B[HERO_BONE.hips], 0, p.hip, 0);
  setRot(B[HERO_BONE.spine], forward, -p.hip + (em ? em.twist * ew : 0) + (astride ? ASTRIDE.turn * steer * rd : 0), 0);
  const look = p.steady ? 0 : Math.sin(p.time * 0.55 + p.idle * 3) * 0.35 * (1 - Math.min(1, amt)) * (1 - Math.min(1, wave)) * (1 - kw) * (1 - ew);
  // the head keeps the eyes level through a sprint's lean; in a selfie it turns to the lens over the left shoulder and tips up to it
  const lensPitch = Number.isFinite(p.selfiePitch) ? (p.selfiePitch as number) : 0;
  setRot(B[HERO_BONE.head], lerp(-0.6 * (0.12 * run + 0.14 * sprint), -0.55 * lensPitch, sel) - 0.75 * seat.lean * rd + (em ? em.nod * ew : 0), lerp(look, p.selfieTurn ?? 0.3, sel) + (em ? em.turn * ew : 0), lerp(0, p.selfieFree ? 0 : 0.06, sel) + (em ? em.tilt * ew : 0));
  B[HERO_BONE.hips].position.set(0, hipsY, 0);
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

const _palmN = new THREE.Vector3();
/** The right (N) palm in the hero's own frame, after poseHero(): the greeting hand (it has no bone of its own: the forearm carries it) */
export function heroGreetHand(rig: HeroRig, out: THREE.Vector3): THREE.Vector3 {
  const J = heroJoints();
  let bone: THREE.Object3D | null = rig.bones[HERO_BONE.foreN];
  _m.identity();
  while (bone && bone !== rig.mesh) {
    bone.updateMatrix();
    _m.premultiply(bone.matrix);
    bone = bone.parent;
  }
  // the P palm mirrored, from the N elbow
  _palmN.set(-J.pos[HERO_BONE.palmP].x, J.pos[HERO_BONE.palmP].y, J.pos[HERO_BONE.palmP].z).sub(J.pos[HERO_BONE.foreN]);
  return out.copy(_palmN).applyMatrix4(_m);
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

/** Ask the player's hero for a kick (K on a keyboard, the Kick button on a phone; Oru Kal's stone listens to the same count). Picked up on the next frame */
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
