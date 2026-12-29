import * as THREE from 'three';
import { ColliderSet, pointInPolygon, type P2, type P3, type Solid } from './geo';
import { toBench } from './penBench';
import { SEATS, seatShot, standSpot } from './seats';
import { GAZEBO_SPEC, PARK_SPEC, POND_SPEC, ROAD_SPLINES, WORLD_BOUNDS, inArea, inWalkable, splinePoints, APJ_FACADE_BEDS, APJ_SOUTH_BED, APJ_SPACE_SPEC, APJ_WEDGE_SHRUBS, AVENUE_SPEC, COURTYARD_SPEC, apjPoint, NUMBERED_TREES } from './layout';
import { BACKDROP_TREES, FORECOURT_PALMS, avenueTrees } from './south/avenue';
import { YARD_PALMS } from './south/yard';
import { SIGN_WALL } from './build/gate';
import type { CampusContext } from './build/context';
import { PORCH_SHRUBS } from './build/mainBlock/tower';

/** Canopy bounding sphere used by the follow camera. Filled by createCampusScene() with the trees it plants */
export interface CanopySphere {
  x: number;
  y: number;
  z: number;
  r: number;
  trunkR: number;
  /** where the trunk meets the ground, when the crown leans away from it */
  foot?: readonly [number, number];
}
export const liveCanopies: CanopySphere[] = [];
/** The drawn shrubs as posts (radius, top): a postcard's lens does not stand in one (selfie/postcard.ts) */
export interface ShrubPost {
  x: number;
  z: number;
  r: number;
  top: number;
}
export const liveShrubs: ShrubPost[] = [];
export const shrubPosts = (plan: FoliagePlan): ShrubPost[] => plan.shrubs.map((p) => ({ x: p.x, z: p.z, r: 0.62 * p.s, top: p.y + 0.8 * p.s * p.sy }));

/** Spheres enclosing the rendered crowns at scale 1 (checked against the real geometry by scripts/verify-world) */
export const BROADLEAF_CANOPY = { y: 4.95, r: 2.8 };
export const PALM_CANOPY = { y: 7.1, r: 2.75 };

export interface PlantPlacement {
  x: number;
  z: number;
  s: number;
  rot: number;
  /** leaf tint */
  color: string;
  /** sideways drift per unit of height, [x, z]: coconut palms bow over the avenue */
  lean?: readonly [number, number];
}
export interface FoliagePlan {
  near: PlantPlacement[];
  far: PlantPlacement[];
  palms: PlantPlacement[];
  shrubs: Array<PlantPlacement & { y: number; sy: number }>;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- Geometry

const KIND_WOOD = 0;
const KIND_CARD = 1;
const KIND_FROND = 2;

/** Geometry for the foliage shader: see createFoliageMaterials() for the `leaf` attribute contract */
class LeafBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uvs: number[] = [];
  private col: number[] = [];
  private leaf: number[] = [];
  private idx: number[] = [];

  vert(p: P3, n: P3, uv: P2, c: THREE.Color, leaf: readonly [number, number, number, number]): number {
    this.pos.push(...p);
    const l = Math.hypot(...n) || 1;
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uvs.push(...uv);
    this.col.push(c.r, c.g, c.b);
    this.leaf.push(...leaf);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c);
  }

  /** Camera-facing leaf cluster */
  card(p: P3, n: P3, size: number, spin: number, c: THREE.Color, sway: number): void {
    const corners: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const i = this.pos.length / 3;
    for (const [x, y] of corners) {
      const rx = (x * Math.cos(spin) - y * Math.sin(spin)) * size;
      const ry = (x * Math.sin(spin) + y * Math.cos(spin)) * size;
      this.vert(p, n, [0.25 + x * 0.246, 0.5 + y * 0.492], c, [rx, ry, KIND_CARD, sway]);
    }
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
  }

  /** Tapered limb between two points */
  limb(a: P3, b: P3, r0: number, r1: number, sides: number, c: THREE.Color, sway0: number, sway1: number): void {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = new THREE.Vector3(0, 0, 1).cross(d);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
    u.normalize();
    const v = d.clone().cross(u);
    const base = this.pos.length / 3;
    for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2;
      const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      const nn: P3 = [n.x, n.y, n.z];
      this.vert([a[0] + n.x * r0, a[1] + n.y * r0, a[2] + n.z * r0], nn, [0, 0], c, [0, 0, KIND_WOOD, sway0]);
      this.vert([b[0] + n.x * r1, b[1] + n.y * r1, b[2] + n.z * r1], nn, [0, 0], c, [0, 0, KIND_WOOD, sway1]);
      if (i > 0) {
        const k = base + i * 2;
        this.tri(k - 2, k, k - 1);
        this.tri(k - 1, k, k + 1);
      }
    }
  }

  /** Dark solid inside a crown: stops the sky from showing through the gaps */
  core(cx: number, cy: number, cz: number, rx: number, ry: number, detail: 'ico' | 'octa', c: THREE.Color, sway: number): void {
    const g = detail === 'ico' ? new THREE.IcosahedronGeometry(1, 0) : new THREE.OctahedronGeometry(1, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n: P3 = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = this.vert([cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rx], n, [0, 0], c, [0, 0, KIND_WOOD, sway]);
      if (i % 3 === 2) this.tri(k - 2, k - 1, k);
    }
    g.dispose();
  }

  /** Arching strip carrying the palm frond texture */
  frond(origin: P3, azimuth: number, rise: number, length: number, width: number, droop: number, c: THREE.Color): void {
    const segs = 2;
    const dx = Math.cos(azimuth);
    const dz = Math.sin(azimuth);
    const base = this.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const out = length * t * (1 - 0.18 * droop * t);
      const y = origin[1] + rise * length * t - droop * length * t * t;
      const slope = rise - 2 * droop * t;
      const n: P3 = [-dx * slope, 1, -dz * slope];
      const w = width * (i === 0 ? 0.62 : i === segs ? 0.8 : 1) * 0.5;
      for (const s of [-1, 1]) {
        this.vert([origin[0] + dx * out - dz * w * s, y, origin[2] + dz * out + dx * w * s], n, [0.75 + s * 0.245, 0.02 + t * 0.96], c, [0, 0, KIND_FROND, 0.35 + t * 1.0]);
      }
      if (i > 0) {
        const k = base + i * 2;
        this.tri(k - 2, k - 1, k);
        this.tri(k - 1, k + 1, k);
      }
    }
  }

  build(sphere: { y: number; r: number }): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('leaf', new THREE.Float32BufferAttribute(this.leaf, 4));
    g.setIndex(this.idx);
    // Cards grow in the vertex shader, so the sphere is set by hand instead of computed
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, sphere.y / 2, 0), sphere.y / 2 + sphere.r);
    return g;
  }
}

const BARK = new THREE.Color('#6b5a48');
const PALM_BARK = new THREE.Color('#8b7d6a');
const SHRUB_CORE = new THREE.Color('#5d7a34');
const CORE = new THREE.Color('#2c4620');

/** Leaf cards spread evenly over a lumpy crown; lower and inner ones are darker */
function crown(b: LeafBuilder, count: number, cy: number, rx: number, ry: number, size: number, seed: number, floor = -0.55): void {
  const rand = mulberry32(seed);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * (1 - floor);
    const a = i * 2.39996 + rand() * 0.5;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const k = 0.8 + rand() * 0.24;
    const p: P3 = [Math.cos(a) * r * rx * k, cy + y * ry * k, Math.sin(a) * r * rx * k];
    const light = 0.58 + 0.42 * THREE.MathUtils.smoothstep(y, -0.6, 0.75) + (rand() - 0.5) * 0.1;
    c.setRGB(light, light, light * 0.97);
    b.card(p, [p[0], (p[1] - cy) * 1.15 + 0.55, p[2]], size * (0.86 + rand() * 0.28), rand() * Math.PI * 2, c, 0.7 + rand() * 0.5);
  }
}

export function createNearTreeGeometry(): THREE.BufferGeometry {
  const b = new LeafBuilder();
  b.limb([0, -0.1, 0], [0.12, 2.3, 0.05], 0.27, 0.17, 5, BARK, 0, 0);
  b.limb([0.1, 2.1, 0.05], [0.95, 3.9, 0.35], 0.14, 0.06, 3, BARK, 0, 0.3);
  b.limb([0.1, 2.2, 0.05], [-0.85, 4.0, -0.3], 0.13, 0.05, 3, BARK, 0, 0.3);
  b.core(0, 4.85, 0, 1.3, 1.0, 'ico', CORE, 0.2);
  crown(b, 27, 4.95, 2.0, 1.7, 1.06, 7);
  return b.build(BROADLEAF_CANOPY);
}

export function createFarTreeGeometry(): THREE.BufferGeometry {
  const b = new LeafBuilder();
  b.limb([0, -0.1, 0], [0, 3.6, 0], 0.26, 0.14, 4, BARK, 0, 0);
  b.core(0, 4.9, 0, 1.4, 1.1, 'octa', CORE, 0.2);
  crown(b, 12, 4.95, 1.65, 1.45, 1.45, 11);
  return b.build(BROADLEAF_CANOPY);
}

export function createPalmGeometry(): THREE.BufferGeometry {
  const b = new LeafBuilder();
  const path: P3[] = [[0, -0.1, 0], [0.16, 2.4, 0.05], [0.2, 4.9, 0.02], [0.1, 7.0, -0.04]];
  const radii = [0.27, 0.17, 0.14, 0.12];
  for (let i = 0; i < 3; i++) b.limb(path[i], path[i + 1], radii[i], radii[i + 1], 4, PALM_BARK, i * 0.1, (i + 1) * 0.1);
  const c = new THREE.Color();
  const top: P3 = [0.1, 6.98, -0.04];
  for (let i = 0; i < 11; i++) {
    const upper = i % 2 === 0;
    const l = upper ? 1.0 : 0.82;
    // the older, lower fronds go yellow and brown before they fall
    if (upper) c.setRGB(l, l, l * 0.9);
    else if (i % 4 === 1) c.setRGB(1.5, 1.02, 0.6);
    else c.setRGB(1.12, 0.94, 0.6);
    b.frond(top, (i / 11) * Math.PI * 2 + (upper ? 0 : 0.13), upper ? 0.72 : 0.28, 2.75, 1.15, upper ? 0.72 : 0.82, c);
  }
  return b.build(PALM_CANOPY);
}

/** The same outline for palms in the distance: a three-sided trunk and seven wider fronds */
export function createFarPalmGeometry(): THREE.BufferGeometry {
  const b = new LeafBuilder();
  b.limb([0, -0.1, 0], [0.18, 3.6, 0.04], 0.25, 0.16, 3, PALM_BARK, 0, 0.16);
  b.limb([0.18, 3.6, 0.04], [0.1, 7.0, -0.04], 0.16, 0.12, 3, PALM_BARK, 0.16, 0.3);
  const c = new THREE.Color();
  for (let i = 0; i < 7; i++) {
    const upper = i % 2 === 0;
    const l = upper ? 1.0 : 0.82;
    if (upper) c.setRGB(l, l, l * 0.9);
    else c.setRGB(1.3, 0.98, 0.6);
    b.frond([0.1, 6.98, -0.04], (i / 7) * Math.PI * 2, upper ? 0.72 : 0.28, 2.75, 1.4, upper ? 0.72 : 0.82, c);
  }
  return b.build(PALM_CANOPY);
}

export function createShrubGeometry(): THREE.BufferGeometry {
  const b = new LeafBuilder();
  b.core(0, 0.24, 0, 0.3, 0.26, 'octa', SHRUB_CORE, 0);
  crown(b, 11, 0.34, 0.46, 0.46, 0.36, 23, -0.25);
  return b.build({ y: 0.5, r: 0.95 });
}

// ---------------------------------------------------------------- Placement

function distToSegments(x: number, z: number, pts: readonly P2[], closed: boolean): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    const a = pts[i];
    const e = pts[(i + 1) % pts.length];
    const dx = e[0] - a[0];
    const dz = e[1] - a[1];
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return best;
}

export const distToSolid = (x: number, z: number, s: Solid): number =>
  pointInPolygon(x, z, s.pts) ? 0 : distToSegments(x, z, s.pts, true);

/** The hero view from the gate road down the X = 0 axis stays open */
export const inGateSightline = (x: number, z: number) => Math.abs(x) < 7.6 && z > 11 && z < 30;

/** Leaves move in the wind */
const CANOPY_AIR = 0.3;
/** Would a plant with a crown of this radius hang between the Pen Fight Arena and the camera that looks down on it */
export const inPenBenchView = (px: number, pz: number, crown: number) => {
  const [x, z] = toBench(px, pz);
  return Math.abs(x) < 0.9 + crown && z > -1 && z < 3 + crown;
};
/** Or a bush in front of the low camera that shows the whole arena */
const inArenaView = (px: number, pz: number, crown: number) => {
  const [x, z] = toBench(px, pz);
  return x > -2.6 - crown && x < 2.2 + crown && z > -1 && z < 4.4 + crown;
};
/** Where the camera of a bench stands on an upright and on a wide screen */
const SEAT_CAMERAS = SEATS.map((s) => [seatShot(s, 0.5).position, seatShot(s, 1.6).position]);
/** Or a bush between a bench, the camera behind it and the first steps of the view */
const inSeatView = (px: number, pz: number, crown: number) =>
  SEATS.some((s, i) => {
    const [fx, , fz] = standSpot(s);
    const spots = [[s.x, s.z], [fx, fz], [2 * fx - s.x, 2 * fz - s.z], ...SEAT_CAMERAS[i].flatMap((c) => [[c.x, c.z], [(c.x + s.x) / 2, (c.z + s.z) / 2]])];
    return spots.some(([x, z]) => Math.hypot(px - x, pz - z) < 0.85 + crown);
  });
/** Or a tree whose crown or trunk swallows one of those cameras, or stands between it and the bench */
const onSeatCamera = (p: PlantPlacement): boolean =>
  SEATS.some((s, i) => SEAT_CAMERAS[i].some((c) => [0, 0.35, 0.7].some((t) => {
    const [x, y, z] = [c.x + (s.x - c.x) * t, c.y + (s.top + 0.8 - c.y) * t, c.z + (s.z - c.z) * t];
    const flat = Math.hypot(p.x - x, p.z - z);
    return flat < 0.6 || Math.hypot(flat, BROADLEAF_CANOPY.y * p.s - y) < (BROADLEAF_CANOPY.r + CANOPY_AIR) * p.s + 0.2;
  })));

/**
 * May a plant of this crown radius grow at (x, z)? Crowns clear buildings, trunks clear paving, fences and props.
 * `early` leaves out what was added late (CampusContext.late), as the original groves were rolled without it
 */
export function createSiteTest(ctx: CampusContext, early = false): (x: number, z: number, crownR: number, trunkGap?: number) => boolean {
  const solids = ctx.solids.filter((s) => s.tag !== 'ground' && s.tag !== 'bounds' && !(early && ctx.late.solids.has(s))).concat(early ? ctx.gone.solids : []);
  return (x, z, crownR, trunkGap = 0.75) => {
    if (inGateSightline(x, z) || ctx.isPaved(x, z, trunkGap, early)) return false;
    if (Math.hypot(x, z) < COURTYARD_SPEC.outerRadius + 0.8) return false;
    return solids.every((s) => {
      const need = s.tag === 'building' || s.tag === 'auditorium' || s.tag === 'gate' ? crownR + 0.25 : s.tag === 'prop' || s.tag === 'car' ? 1.4 : 0.9;
      return distToSolid(x, z, s) > need;
    });
  };
}

const LEAF_TINTS = ['#4f7a2c', '#44702a', '#5f8632', '#3b652a', '#6b8434'];
const PALM_TINTS = ['#567f30', '#668a38', '#4a742c'];

/** [x, z, trees, spread] around the walkable campus; full detail */
const GROVES: Array<[number, number, number, number]> = [
  // Between the west fence and the left wing, and round the gazebo garden
  [-28.5, 12.0, 3, 4.0], [-36.0, 11.0, 2, 2.4], [-16.6, 15.0, 2, 2.6], [-32.0, 23.4, 2, 2.6],
  // Shaded verge round the striped lawn, between the outer walk and the compound wall
  [15.6, 9.4, 3, 3.4], [19.0, 5.6, 2, 2.6], [26.0, 11.0, 3, 2.8], [33.0, 11.4, 2, 2.6], [40.6, 11.0, 3, 2.8], [46.2, 9.0, 2, 2.2],
  // Rear court and the strip towards the service road
  [4.0, -44.5, 4, 5.6], [18.0, -42.0, 5, 6.0], [28.0, -55.0, 4, 5.0], [-31.0, -52.0, 5, 6.0], [-38.0, -52.0, 3, 4.0], [0.0, -55.5, 3, 4.5],
  // Round the pond
  [-30.8, -84.0, 5, 5.4], [-34.0, -97.0, 4, 4.6], [-31.0, -113.0, 5, 5.6], [-14.0, -116.0, 4, 4.8], [-3.0, -79.0, 4, 5.4], [-19.0, -78.0, 4, 5.0],
  // Beside the auditorium
  [-10.0, -68.0, 2, 3.0], [8.0, -84.0, 1, 2.4],
  // Central park
  [-13.0, 36.6, 3, 4.0], [-20.6, 47.0, 4, 5.0], [-6.0, 47.4, 3, 3.6], [19.6, 28.0, 3, 4.2], [18.6, 46.0, 2, 3.2], [6.0, 56.0, 3, 3.6], [-12.6, 54.0, 2, 3.0], [14.6, 25.6, 2, 3.0],
];

/** Simple trees outside the walls, seen from a distance */
const FAR_GROVES: Array<[number, number, number, number]> = [
  [-52.5, 12, 3, 6], [-53, -6, 2, 5], [-52, 26, 2, 5], [57.8, -42, 2, 6], [57.6, -80, 3, 9], [57.8, -2, 2, 6], [57.6, 12, 2, 4],
  [-52.4, -70, 2, 7], [-54, -98, 4, 9], [-60, -125, 3, 12], [57, -120, 2, 12], [26, -158, 4, 13], [-10, -162, 3, 11], [-28, -138, 4, 9],
  [66, 40, 3, 7], [86, 22, 2, 5], [-45, 74, 3, 8], [-18, 70, 3, 8], [-30, -180, 3, 14], [66, -182, 2, 12],
  [-92, -20, 3, 16], [-96, -70, 3, 18], [-95, 20, 2, 12], [104, -30, 2, 13], [106, -70, 2, 13], [-84, -150, 2, 18], [110, -150, 2, 18], [62, 96, 3, 10], [-50, 108, 4, 14], [10, 112, 3, 14],
];

/** Coconut and date palms: avenues beside the roads, then loose groups */
const PALM_GROUPS: Array<[number, number, number, number]> = [
  [-24.0, 14.2, 1, 1.5], [-33.6, 16.0, 2, 2.4], [-19.6, 17.0, 1, 1.6], [0.6, 28.5, 0, 1], [10.0, 29.6, 2, 2.4], [-9.0, 30.0, 2, 2.6], [12.8, 55.0, 2, 2.6], [-19.0, 54.6, 2, 3.0],
  [-27.6, -82.0, 2, 3.0], [-5.6, -110.0, 2, 2.6], [-34.0, -105.0, 2, 3.0], [0.6, -69.0, 3, 2.6], [-36.5, 4.0, 1, 1.6],
  [-70, -100, 2, 12], [84, -84, 2, 8], [-72, 100, 2, 12], [92, -140, 2, 12], [0, -176, 2, 14],
];

/**
 * Round the sports ground, planted after everything else with a generator of their own (so that they move no other tree): a dense row of shade
 * trees between the blue-roofed sheds and the earth, more along the shady east edge and the far end, coconut palms on the far edges and the
 * dense green beyond them (drone photo). The lone trees that stood on the plot gave way to the earth (CampusContext.late)
 */
const GROUND_GROVES: Array<[number, number, number, number]> = [
  [88.6, -129.8, 2, 1.8], [95.0, -129.6, 2, 1.8], [101.6, -129.8, 2, 1.8], [108.2, -129.6, 2, 1.8], [114.8, -129.8, 2, 1.8], [121.6, -130.2, 2, 1.8],
  [124.8, -146.0, 2, 2.2], [124.8, -172.0, 2, 2.2], [98.0, -187.0, 3, 2.4], [114.0, -186.8, 2, 2.2],
];
const GROUND_FAR_GROVES: Array<[number, number, number, number]> = [[136, -142, 4, 8], [136, -166, 4, 8], [132, -190, 3, 8], [104, -198, 4, 10], [80, -196, 2, 6]];
const GROUND_PALMS: Array<[number, number, number, number]> = [
  [125.4, -138.0, 2, 1.6], [125.6, -158.0, 2, 1.6], [125.2, -180.0, 2, 1.6], [88.0, -187.4, 2, 1.8], [106.0, -188.0, 1, 1.4],
];

/**
 * The woods the back balconies look out over (the user's clips): mango, neem and coconut right up to the horizon, north and east, all past the walls.
 * Rows of [x, z, length along x, length along z, trees], planted last with a generator of their own
 */
const WOODS: Array<[number, number, number, number, number]> = [
  [-84, -120, 34, 60, 16], [-70, -196, 60, 34, 20], [-14, -190, 44, 20, 14], [24, -228, 90, 24, 22], [78, -214, 50, 26, 12],
  [96, -80, 26, 24, 9], [104, -54, 22, 34, 11], [138, -112, 24, 70, 15], [146, -30, 40, 60, 14], [108, 16, 16, 30, 5],
];
const WOOD_TINTS = ['#38582a', '#41622d', '#2f4f26', '#4c6833', '#56693a'];
const WOOD_PALMS: Array<[number, number, number, number, number]> = [[-40, -190, 90, 20, 7], [60, -200, 80, 20, 6], [97, -64, 12, 60, 6], [58.4, -84, 3, 12, 3], [130, -84, 20, 60, 5]];
/** Creepers, castor and thorn round the pond: [x, z, spread, bushes] */
const SCRUB: Array<[number, number, number, number]> = [
  [-31, -90, 4.6, 9], [-32, -102, 4.6, 10], [-26, -112, 4.8, 11], [-15, -114.5, 4.4, 9], [-6, -108, 3.8, 8], [-24, -83.5, 3.6, 7], [-33, -112, 4, 7], [-20, -120, 6, 9], [-8, -122, 5, 7],
];
const SCRUB_TINTS = ['#35591f', '#406423', '#2e4f1e', '#4d6b2a', '#3b5a28'];

export function buildFoliagePlan(ctx: CampusContext, density = 1): FoliagePlan {
  let rand = mulberry32(42069);
  // The original groves are rolled as before the late additions, so that those move no tree; whatever stands in their way is dropped below
  const canPlant = createSiteTest(ctx, true);
  const canPlantNow = createSiteTest(ctx);
  const near: PlantPlacement[] = [];
  const far: PlantPlacement[] = [];
  const palms: PlantPlacement[] = [];
  const shrubs: FoliagePlan['shrubs'] = [];
  const spaced = (x: number, z: number, gap: number) =>
    [...near, ...far, ...palms].every((p) => Math.hypot(p.x - x, p.z - z) > gap * (p.s + 0.4));

  const scatter = (groves: typeof GROVES, out: PlantPlacement[], r: number, smin: number, smax: number, gap: number, tints: string[], site = canPlant) => {
    for (const [cx, cz, full, spread] of groves) {
      const count = full === 0 ? 0 : Math.max(1, Math.round(full * density));
      for (let i = 0; i < count; i++) {
        const s = smin + rand() * (smax - smin);
        const color = tints[Math.floor(rand() * tints.length)];
        const rot = rand() * Math.PI * 2;
        // Re-roll inside the same grove until the site is clear of paving, fences, buildings and neighbours
        for (let attempt = 0; attempt < 40; attempt++) {
          const a = rand() * Math.PI * 2;
          const d = Math.sqrt(rand()) * spread;
          const x = cx + Math.cos(a) * d;
          const z = cz + Math.sin(a) * d;
          if (!site(x, z, r * s) || !spaced(x, z, gap)) continue;
          out.push({ x, z, s, rot, color });
          break;
        }
      }
    }
  };
  scatter(GROVES, near, BROADLEAF_CANOPY.r * 0.86, 0.72, 1.12, 2.0, LEAF_TINTS);
  scatter(FAR_GROVES, far, BROADLEAF_CANOPY.r * 0.86, 0.9, 1.5, 1.9, LEAF_TINTS);

  // Palm avenues
  const avenue = (road: string, side: number, from: number, to: number, pitch: number) => {
    const spec = ROAD_SPLINES.find((r) => r.id === road)!;
    const path = splinePoints(spec.points, 200);
    let next = from;
    let s = 0;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      s += l;
      if (s < next || s > to) continue;
      next += pitch / Math.max(0.5, density);
      const off = side * (spec.width / 2 + 1.9);
      const x = b[0] - ((b[1] - a[1]) / l) * off + (rand() - 0.5) * 0.5;
      const z = b[1] + ((b[0] - a[0]) / l) * off + (rand() - 0.5) * 0.5;
      const k = 0.78 + rand() * 0.3;
      if (canPlant(x, z, 1.1, 0.3) && spaced(x, z, 1.3)) palms.push({ x, z, s: k, rot: rand() * 6.28, color: PALM_TINTS[Math.floor(rand() * 3)] });
    }
  };
  avenue('north-service-road', -1, 4, 96, 8.4);
  avenue('east-road', 1, 16, 150, 11.5);
  avenue('gate-road', 1, 36, 100, 10.5);
  avenue('west-road', -1, 92, 220, 15);
  // Dense coconut row on the main-block side of the avenue, bowing over the road
  for (let x = 2.6; x < 49; x += 3.0 / Math.max(0.7, density)) {
    const px = x + (rand() - 0.5) * 0.9;
    const pz = AVENUE_SPEC.palmZ + (rand() - 0.5) * 0.7;
    const k = 0.74 + rand() * 0.3;
    const placed: PlantPlacement = { x: px, z: pz, s: k, rot: rand() * 6.28, color: PALM_TINTS[Math.floor(rand() * 3)], lean: [(rand() - 0.5) * 0.1, -0.07 - rand() * 0.1] };
    if (canPlant(px, pz, 1.1, 0.3) && spaced(px, pz, 1.3)) palms.push(placed);
  }
  // Golden shower trees at the courtyard end of the striped lawn
  for (const [x, z] of [[18.4, 3.6], [22.6, 8.4]]) if (canPlant(x, z, 2.0) && spaced(x, z, 1.7)) near.push({ x, z, s: 0.78, rot: x, color: '#b9a62c' });
  scatter(PALM_GROUPS, palms, 1.2, 0.72, 1.1, 1.3, PALM_TINTS);

  // ---- Shrubs: the courtyard ring, planters, croton beds, park edging
  const shrub = (x: number, z: number, y: number, s: number, color: string, sy = 1) =>
    shrubs.push({ x, z, y, s, sy, rot: rand() * 6.28, color });
  const CROTON = ['#a8822a', '#94452a', '#6f8a2e', '#b09a36'];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1;
    shrub(Math.cos(a) * 3.42, Math.sin(a) * 3.42, COURTYARD_SPEC.curbH - 0.1, 0.8 + rand() * 0.2, i % 2 ? '#8b9a32' : '#6d8c30');
  }
  APJ_WEDGE_SHRUBS.forEach(([x, z]) => shrub(x, z, 0.4, 1.7, '#5f8530', 0.95));
  for (let i = 0; i < 9; i++) shrub(SIGN_WALL.x - SIGN_WALL.width / 2 + 0.45 + i * 0.81, SIGN_WALL.z + 0.7, 0.12, 0.62 + rand() * 0.12, CROTON[i % 4]);
  // Strap-leaved plants in the low planter along the right wing
  for (const bed of APJ_FACADE_BEDS) for (let i = 0; i < bed.length - 1; i++) {
    const [a, b] = [bed[i], bed[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      shrub(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.6, 0.72 + rand() * 0.14, k % 2 ? '#7fa83a' : '#6b9634', 1.15);
    }
  }
  // Dark crotons behind the stone benches on the outer walk
  for (let i = 0; i < 13; i++) {
    const a = ((37 + i * 9) * Math.PI) / 180;
    const [x, z] = apjPoint(APJ_SPACE_SPEC.walk[1] + 0.75, a);
    // the outside of the walk is the south bed's lawn now (APJ_SOUTH_BED): the crotons stand on it
    if (!ctx.isPaved(x, z, 0.1)) shrub(x, z, pointInPolygon(x, z, APJ_SOUTH_BED.outline) ? APJ_SPACE_SPEC.lawnLevel + 0.06 : 0.06, 1.25 + rand() * 0.2, ['#6b4a34', '#5f7f30', '#7a4630'][i % 3], 1.2);
  }
  const [gx, , gz] = GAZEBO_SPEC.position;
  for (let i = 0; i < 12; i++) {
    const a = 0.4 + (i / 12) * 2.5;
    const x = gx + Math.cos(a) * 6.7;
    const z = gz + Math.sin(a) * 6.7;
    if (!ctx.isPaved(x, z, 0.2)) shrub(x, z, 0, 0.9 + rand() * 0.3, CROTON[i % 4]);
  }
  const [sx, , sz] = PARK_SPEC.statue;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const x = sx + Math.cos(a) * (PARK_SPEC.plazaRadius + 1.1);
    const z = sz + Math.sin(a) * (PARK_SPEC.plazaRadius + 1.1);
    if (!ctx.isPaved(x, z, 0.1)) shrub(x, z, 0, 0.95 + rand() * 0.3, i % 3 ? '#5f8530' : '#a8772a');
  }
  POND_SPEC.shore.forEach(([x, z], i) => {
    if (i % 3) return;
    const [cx, , cz] = POND_SPEC.center;
    const k = 1.1 + rand() * 0.05;
    shrub(cx + (x - cx) * k, cz + (z - cz) * k, 0, 1.2 + rand() * 0.7, '#5f7f30', 1.3);
  });
  // the two planters beside the main block's steps, clipped round (after the rest: nothing planted before them moves)
  for (const { x, y, z, big } of PORCH_SHRUBS) shrub(x, z, y, big ? 0.6 : 0.47, big ? '#6a8f35' : '#567a2c', big ? 1.05 : 0.95);

  // What the late additions displaced (the lone trees on the plot of the sports ground) gives way, then the sports ground gets its own trees
  const stays = (crown: (p: PlantPlacement) => number, gap: number) => (p: PlantPlacement) => !canPlant(p.x, p.z, crown(p), gap) || canPlantNow(p.x, p.z, crown(p), gap);
  const tree = (p: PlantPlacement) => BROADLEAF_CANOPY.r * 0.86 * p.s;
  for (const [list, keep] of [[near, stays(tree, 0.75)], [far, stays(tree, 0.75)], [palms, stays(() => 1.1, 0.3)]] as const) {
    const kept = list.filter(keep);
    list.splice(0, list.length, ...kept);
  }
  rand = mulberry32(5151);
  scatter(GROUND_GROVES, near, BROADLEAF_CANOPY.r * 0.86, 0.78, 1.12, 2.0, LEAF_TINTS, canPlantNow);
  scatter(GROUND_FAR_GROVES, far, BROADLEAF_CANOPY.r * 0.86, 0.9, 1.5, 1.9, LEAF_TINTS, canPlantNow);
  scatter(GROUND_PALMS, palms, 1.2, 0.72, 1.1, 1.3, PALM_TINTS, canPlantNow);

  // the wild ground round the pond, and the woods past the walls (they stand in nobody's way and move nothing)
  rand = mulberry32(2712);
  for (const [cx, cz, spread, full] of SCRUB) for (let i = 0; i < Math.round(full * density); i++) {
    const [a, d] = [rand() * Math.PI * 2, Math.sqrt(rand()) * spread];
    const [x, z, s] = [cx + Math.cos(a) * d, cz + Math.sin(a) * d, 1.5 + rand() * 1.5];
    if (canPlantNow(x, z, 0.5 * s, 0.5 * s)) shrub(x, z, -0.05, s, SCRUB_TINTS[Math.floor(rand() * 5)], 0.75 + rand() * 0.4);
  }
  for (const [x, z, rx, rz] of POND_SPEC.islets) for (let i = 0; i < 5; i++) shrub(x + (rand() - 0.5) * rx * 1.1, z + (i / 4 - 0.5) * rz * 1.5, -0.12, 1.15 + rand() * 0.5, SCRUB_TINTS[i % 5], 0.8);
  for (const [rows, out] of [[WOODS, far], [WOOD_PALMS, palms]] as const) for (const [x, z, w, d, full] of rows) for (let i = 0; i < Math.round(full * density); i++) {
    const s = out === far ? 1.35 + rand() * 0.9 : 1.1 + rand() * 0.5;
    const [px, pz] = [x + (rand() - 0.5) * w, z + (rand() - 0.5) * d];
    if (inWalkable(px, pz, -4) || !canPlantNow(px, pz, 2.4 * s) || !spaced(px, pz, 1.7)) continue;
    out.push({ x: px, z: pz, s, rot: rand() * 6.28, color: out === far ? WOOD_TINTS[Math.floor(rand() * 5)] : PALM_TINTS[Math.floor(rand() * 3)] });
  }

  // The numbered shade trees on the Black Steps walk (NUMBERED_TREES): planted on purpose, at a fixed size and turn so their painted plates
  // sit on the trunks; a rolled tree or palm crowding one gives way, and nothing else moves
  for (const t of NUMBERED_TREES) {
    for (const [list, room] of [[near, 3.2], [far, 3.2], [palms, 2.2]] as const) {
      const kept = list.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) > room);
      list.splice(0, list.length, ...kept);
    }
  }

  // The avenue down to the Arch Gate: a row on each verge, set out on purpose (south/avenue.ts); what had rolled itself into its way makes room
  const row = avenueTrees(density);
  for (const list of [near, far, palms]) {
    const kept = list.filter((p) => row.every((t) => Math.hypot(p.x - t.x, p.z - t.z) > 5));
    list.splice(0, list.length, ...kept);
  }
  row.forEach(({ bed, ...t }, i) => { if (bed || canPlantNow(t.x, t.z, 1, 0.5)) near.push({ color: LEAF_TINTS[i % LEAF_TINTS.length], ...t, rot: i * 2.4 }); });
  BACKDROP_TREES.forEach((t, i) => far.push({ ...t, rot: i * 1.7, color: LEAF_TINTS[(i * 2) % LEAF_TINTS.length] }));
  YARD_PALMS.forEach(([x, z], i) => { if (density > 0.7 || i % 2 === 0) palms.push({ x, z, s: 0.86 + 0.09 * (i % 3), rot: i * 2.3, color: PALM_TINTS[(i + 1) % 3] }); });
  FORECOURT_PALMS.forEach(([x, z], i) => { if (density > 0.7 || i % 2) palms.push({ x, z, s: 0.92 + 0.08 * (i % 3), rot: i * 1.9, color: PALM_TINTS[i % 3] }); });

  // Trees the player can never get close to use the light model; those the walk to the sports ground now passes get the full one
  for (let i = near.length - 1; i >= 0; i--) {
    const p = near[i];
    if (!inWalkable(p.x, p.z)) far.push(...near.splice(i, 1));
  }
  for (let i = far.length - 1; i >= 0; i--) {
    const p = far[i];
    if (inWalkable(p.x, p.z) && !inArea(WORLD_BOUNDS, p.x, p.z)) near.push(...far.splice(i, 1));
  }
  // after the swap, so a numbered tree on the lawn's edge keeps the full model its plate is fitted to
  for (const t of NUMBERED_TREES) near.push({ x: t.x, z: t.z, s: 1, rot: 0, color: LEAF_TINTS[t.n % LEAF_TINTS.length] });
  // Last, so that no other tree moves: whatever hangs in front of the cameras at the pen fight bench and the seats makes way
  return {
    near: near.filter((p) => !inPenBenchView(p.x, p.z, (BROADLEAF_CANOPY.r + CANOPY_AIR) * p.s) && !onSeatCamera(p)),
    far,
    palms,
    shrubs: shrubs.filter((p) => !inArenaView(p.x, p.z, 0.4 * p.s) && !inSeatView(p.x, p.z, 0.4 * p.s)),
  };
}

/** Solid trunks for the trees and palms the player can reach */
export function createTrunkCollider(plan: FoliagePlan): THREE.BufferGeometry {
  const set = new ColliderSet();
  for (const c of canopiesOf(plan)) set.cyl('tree', c.foot?.[0] ?? c.x, c.foot?.[1] ?? c.z, c.trunkR, 0, 3, 5);
  return set.build();
}

/** Canopy spheres for every plant in or just outside the explorable area */
export function canopiesOf(plan: FoliagePlan): CanopySphere[] {
  const inside = (p: PlantPlacement) => inWalkable(p.x, p.z, -8);
  return [
    ...[...plan.near, ...plan.far].filter(inside).map((p) => ({ x: p.x, y: BROADLEAF_CANOPY.y * p.s, z: p.z, r: BROADLEAF_CANOPY.r * p.s, trunkR: 0.3 * p.s })),
    ...plan.palms.filter(inside).map((p) => ({
      x: p.x + (p.lean?.[0] ?? 0) * PALM_CANOPY.y * p.s, y: PALM_CANOPY.y * p.s, z: p.z + (p.lean?.[1] ?? 0) * PALM_CANOPY.y * p.s,
      r: PALM_CANOPY.r * p.s, trunkR: 0.28 * p.s, foot: [p.x, p.z] as const,
    })),
  ];
}
