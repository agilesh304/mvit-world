import * as THREE from 'three';
import { compileLater, isCompiled } from '../perf/compileLater';
import { detailView, tagZone, zoneDrawn, type ZoneSpec } from '../perf/detailZones';
import { SHADOW_LAYER } from '../scene/shadowCasters';
import { buildCampus } from './build';
import { AUD, DINING } from './build/auditorium';
import { AVENUE_SIGN, CANTEEN_MENU, CANTEEN_SIGN } from './build/canteen';
import { SIGN_WALL } from './build/gate';
import { BLOCK_REACH, blockDistance, blockLevel, blockLod, blockRange, createParts, partCount, partsCaster, type BlockLevel } from './build/mainBlock/mainBlockLOD';
import { toCampus, units } from './build/mainBlock/footprint';
import { LOBBY_FLOOR } from './build/mainBlock/lobby';
import { southSigns } from './build/southSigns';
import { GLASS_LINES, LOBBY_LIGHT, inLobby } from './build/mainBlock/lobbyPlan';
import { lobbyGlass, lobbySigns } from './build/mainBlock/lobbySigns';
import {
  BROADLEAF_CANOPY, PALM_CANOPY, canopiesOf, createFarPalmGeometry, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry, createShrubGeometry, buildFoliagePlan, liveCanopies, liveShrubs, shrubPosts,
  type FoliagePlan, type PlantPlacement,
} from './foliage';
import { GeoBuilder, SURF } from './geo';
import { AUDITORIUM_SPEC, LAMP_POST_POSITIONS, ROAD_SIGNS } from './layout';
import { AVENUE_LAMPS, isSouth } from './south/avenue';
import { LOUNGE_FLOOR, VIP_LAMP, VIP_ON, loungeAt } from './vipCorner';
import {
  applyPaletteToUniforms, createFoliageMaterials, createGroundOverlayMaterial, createRailingMaterial,
  LOBBY_REACH, createLobbyMaterial, createPartsMaterial, createSignMaterial, createSkyMaterial, createSurfaceMaterial, createWaterMaterial,
} from './materials';
import type { WorldPalette } from './palette';
import { NEWS_STANDS, SMALL_CANTEEN_SITE, STAND_POSTER, STAND_SIZE, atCanteen } from './newsStands';
import { CAMPUS_BOARD } from './spots';
import { isHandheld } from '../perf/quality';
import { NEWS_SHEET, getCanteenTexture, getDiningSignTexture, getLobbyTexture, getNewsTexture, getRoadSignTexture, getSignLetteringTexture, getSouthSignTexture } from './textures';

export interface CampusSceneOptions {
  /** Bump detail, the larger texture array, and full models further out (DETAIL_REACH) */
  highDetail: boolean;
  shadows: boolean;
  treeDensity: number;
}

export interface CampusScene {
  group: THREE.Group;
  plan: FoliagePlan;
  applyPalette(palette: WorldPalette): void;
  /** Cheap per-frame level of detail: light trees and no parked vehicles far from the camera (zones read `detailView` for Drone view) */
  updateDetail(camera: THREE.Vector3): void;
  /**
   * After `updateDetail`, every few frames until it says false: hands the lobby's meshes to the GPU one by one as their shaders are ready, drawing
   * none of their triangles, so the step through its doors uploads nothing
   */
  warm(): boolean;
  /** Refill the shadow-only tree meshes for the square the sun's shadow camera covers (Lookdev calls it before each redraw) */
  refreshShadows(camera: THREE.OrthographicCamera): void;
  /**
   * A scene of its own has the screen: the campus sleeps, and only the shell named stays drawn (`CAMPUS_SHELLS`). `skyline` (Ground League)
   * keeps the terrain, the east blocks and sheds, trees and palms, their contact shade and the sky round the Sports Ground; `indoor` (a
   * room) keeps nothing. null wakes it, putting back exactly what was drawn before
   */
  setHibernate(shell: CampusShell | null): void;
  dispose(): void;
}

/** What the campus keeps drawn while Ground League has the screen: the shell of MVIT round the arena */
export const SKYLINE_SHELL: ReadonlySet<string> = new Set(['chunk-ground', 'chunk-neighboursEast', 'trees-near', 'trees-far', 'palms-near', 'palms-far', 'shadow-trees', 'shadow-palms', 'contact-shade', 'sky']);
/**
 * How much of the campus a sleeping scene keeps: `skyline` round an outdoor arena, `indoor` none at all (a closed room, no sky), `campus` all of it,
 * awake as ever (the Campus Ride runs through it; only the people, animals and seasonal extras App and CampusWorld mount are away), `road` the sky
 * and nothing under it: far down the highway (core/highway), where the haze has had the rest
 */
export type CampusShell = 'skyline' | 'indoor' | 'campus' | 'road';
export const CAMPUS_SHELLS: Readonly<Record<Exclude<CampusShell, 'campus'>, ReadonlySet<string>>> = { skyline: SKYLINE_SHELL, indoor: new Set(), road: new Set(['sky']) };

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Distance from the camera at which things become simpler, for each setting of the graphics switch.
 * - tree: the full model gives way to the 40-triangle one
 * - shrub: knee-high, so past this a pixel or two against the grass
 * - vehicle: parked cars and scooters are dropped when the nearest of them is further away
 * - lobby: what is printed in the main block's lobby, from the edge of the room: from there it is a few pixels behind glass
 * - south: the names south of the junction (the Arch Gate, the hospital, the college, the shops), from the edge of the sphere round them all
 * - stall: the same for the canteen and the campus board, a few pixels under the veranda roof from there
 */
const DETAIL_REACH = {
  full: { tree: 36, shrub: 62, vehicle: 48, stall: 70, sign: 60, lobby: 26, south: 40 },
  fast: { tree: 22, shrub: 40, vehicle: 32, stall: 45, sign: 40, lobby: 18, south: 25 },
};
/**
 * With the camera in the lobby, these far corners of the campus are not drawn (nor the trees past the service road): none of them can be seen
 * through its glass. The courtyard, the trees before it, the seasons' props and whoever is out there stay
 */
export const UNSEEN_FROM_LOBBY: readonly string[] = ['chunk-auditorium', 'chunk-canteen', 'chunk-vehicles', 'chunk-neighboursEast', 'pond'];
/** And with the glass front out of the picture too (`GLASS_BOXES`), nothing of the outdoors at all: the closed corridors have no window to look out of */
export const OUTDOORS: readonly string[] = [
  ...UNSEEN_FROM_LOBBY, 'chunk-ground', 'chunk-courtyard', 'chunk-props', 'railings', 'trees-near', 'trees-far', 'palms-near', 'palms-far', 'shrubs', 'contact-shade', 'sky',
];
/**
 * From down the avenue (`isSouth`, south/avenue.ts), the campus behind you: the main block is its far massing, with plain silhouettes of the tall ones
 * among these in the same mesh (build/skyline.ts). The gazebo, the Black Steps and the globe are in `chunk-props` and stay: they close the view
 */
export const UNSEEN_FROM_SOUTH: readonly string[] = ['chunk-courtyard', 'chunk-auditorium', 'chunk-canteen', 'chunk-vehicles', 'chunk-neighboursEast', 'pond'];
/** The lobby's glass, a box round each of its stretches (it turns back along both sides), a little fat: the camera turns after this frame's view is taken */
const GLASS_BOXES: readonly THREE.Box3[] = [GLASS_LINES.left, GLASS_LINES.right].flatMap((line) => {
  const pts = line.map(toCampus);
  return pts.slice(1).map((e, i) => new THREE.Box3().setFromPoints([new THREE.Vector3(pts[i][0], -1, pts[i][1]), new THREE.Vector3(e[0], LOBBY_LIGHT.top + 1, e[1])]).expandByVector(new THREE.Vector3(0.4, 0, 0.1)));
});
/** The open doorway between the two halves */
GLASS_BOXES[0].union(new THREE.Box3(new THREE.Vector3(LOBBY_LIGHT.door.x - LOBBY_LIGHT.door.half, -1, LOBBY_LIGHT.glass - 0.1), new THREE.Vector3(LOBBY_LIGHT.door.x + LOBBY_LIGHT.door.half, LOBBY_LIGHT.top + 1, LOBBY_LIGHT.glass + 0.1)));
const _ray = new THREE.Vector3();
/**
 * The follow camera a step behind the doors as you walk in: everything it sees, it sees through the glass front. True when the picture's four
 * corners all pass the glass inside the front, above its floor, and none far enough to the side to leave by the glass there
 */
export function seesOnlyIn(camera: THREE.Vector3, frustum: THREE.Frustum | null): boolean {
  const { door, floor, glass } = LOBBY_LIGHT;
  if (!frustum || camera.z < glass || camera.z > glass + 2) return false;
  const [right, left, bottom, top, far] = frustum.planes;
  for (const side of [right, left]) for (const level of [bottom, top]) {
    _ray.crossVectors(side.normal, level.normal);
    if (_ray.dot(far.normal) > 0) _ray.negate(); // the far plane faces the camera
    if (Math.abs(_ray.x) > -1.8 * _ray.z) return false; // out again through the glass at the side
    const t = (glass - camera.z) / _ray.z;
    const y = camera.y + _ray.y * t;
    if (Math.abs(camera.x + _ray.x * t - door.x) > units(3.5) || y < floor || y > floor + units(3)) return false;
  }
  return true;
}
/** Follow camera and player in one place: the whole lobby is drawn while the player is in it and the camera no further off than this */
const LOBBY_NEAR = 14;
/** From the porch as well, right outside the doors: there you look straight in, and the real room with its floor takes the shell's place */
const LOBBY_PEEK = { full: 11, fast: 7 };
/** Below this height a triangle casts nothing you would notice (paint, kerb tops, flat paving): left out of the shadow proxy */
const FLAT = 0.12;
const LOD_BAND = 5;

/**
 * Light chunks that are on screen in nearly every wide view anyway share one mesh (`chunk-props`): one draw call in place of four. The rest
 * stay apart: big enough for culling to pay, kept by a shell (`neighboursEast`), or dropped with distance (`canteen`, `vehicles`).
 */
const JOINED_CHUNKS: readonly string[] = ['props', 'apj', 'neighboursNorth', 'neighboursSouth'];

/**
 * The printed signs, one mesh and one draw call (`createSignMaterial`): the order of their textures, glows and `aSheet` numbers. The first two have
 * cut-out letters. The lobby's glass is in it too, and last, so that it is laid over everything printed behind it
 */
export const SIGN_SHEETS = ['lettering', 'south', 'dining', 'news', 'canteen', 'road', 'lobby', 'glass'] as const;
export type SignSheet = (typeof SIGN_SHEETS)[number];

type Plant = PlantPlacement & { y?: number; sy?: number };

function placePlant(mesh: THREE.InstancedMesh, i: number, p: Plant): void {
  _m.compose(_p.set(p.x, p.y ?? 0, p.z), _q.setFromAxisAngle(UP, p.rot), _s.set(p.s, p.s * (p.sy ?? 1), p.s));
  if (p.lean) {
    _m.elements[4] += p.lean[0] * p.s;
    _m.elements[6] += p.lean[1] * p.s;
  }
  mesh.setMatrixAt(i, _m);
  mesh.setColorAt(i, _c.set(p.color).multiplyScalar(1.3));
}

function instance(
  name: string, geometry: THREE.BufferGeometry, material: THREE.Material, plants: Plant[]
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, plants.length);
  plants.forEach((p, i) => placePlant(mesh, i, p));
  mesh.name = name;
  mesh.computeBoundingSphere();
  return mesh;
}

/** The zone of a geometry in world space, from its bounding sphere: drawn within `reach` of the camera */
function zoneOf(g: THREE.BufferGeometry, reach: ZoneSpec['reach'], skyline = false): ZoneSpec {
  if (!g.boundingSphere) g.computeBoundingSphere();
  const { center: { x, y, z }, radius } = g.boundingSphere!;
  return { x, y, z, radius, reach, skyline };
}

/**
 * All static architecture as one depth-only caster for the shadow pass (shadowCasters.ts): one call where the ten chunks took up to ten.
 * Positions only. Lamp glass and anything lying flat on the ground are left out; they cast nothing worth a triangle.
 */
export function shadowProxy(chunks: Record<string, THREE.BufferGeometry>): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [id, g] of Object.entries(chunks)) {
    if (id === 'ground' || id === 'lobby' || id === 'lobbyFloor') continue;
    const P = g.attributes.position;
    const S = g.attributes.surf as THREE.BufferAttribute | undefined;
    const I = g.index!;
    const at = new Int32Array(P.count).fill(-1);
    const from = g.drawRange.start; // the main block casts without its close-up detail and without the lobby's shell
    const end = Math.min(I.count, from + g.drawRange.count);
    for (let i = from; i < end; i += 3) {
      const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)];
      if (S && t.every((v) => S.getX(v) === SURF.LAMP)) continue;
      if (Math.max(...t.map((v) => P.getY(v))) < FLAT) continue;
      for (const v of t) {
        if (at[v] < 0) {
          at[v] = pos.length / 3;
          pos.push(P.getX(v), P.getY(v), P.getZ(v));
        }
        idx.push(at[v]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The same buffers under a draw range of their own */
function viewOf(g: THREE.BufferGeometry, count: number, start = 0): THREE.BufferGeometry {
  const v = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) v.setAttribute(name, a);
  v.setIndex(g.index);
  if (!g.boundingSphere) g.computeBoundingSphere();
  v.boundingSphere = g.boundingSphere;
  v.setDrawRange(start, count);
  return v;
}

/** Round the first `count` indices only: a view must not be drawn for what it leaves out */
function sphereOf(g: THREE.BufferGeometry, count: number): THREE.Sphere {
  const box = new THREE.Box3();
  const at = [...new Set(Array.from(g.index!.array.slice(0, count) as Uint16Array))].map((i) => _p.fromBufferAttribute(g.attributes.position, i).clone());
  const s = new THREE.Sphere(box.setFromPoints(at).getCenter(new THREE.Vector3()));
  for (const p of at) s.radius = Math.max(s.radius, s.center.distanceTo(p));
  return s;
}

/** Several geometries as one, with the attributes named (every part must have them) and, for the signs, each part's number in `aSheet` */
function join(parts: readonly THREE.BufferGeometry[], names: readonly string[], numbered = false): THREE.BufferGeometry {
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const g = new THREE.BufferGeometry();
  for (const name of names) {
    const size = parts[0].attributes[name].itemSize;
    const all = new Float32Array(count * size);
    let at = 0;
    for (const p of parts) {
      all.set(p.attributes[name].array, at);
      at += p.attributes[name].array.length;
    }
    g.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  const idx: number[] = [];
  const sheet = new Float32Array(numbered ? count : 0);
  let from = 0;
  parts.forEach((p, k) => {
    for (const i of p.index!.array) idx.push(from + i);
    if (numbered) sheet.fill(k, from, from + p.attributes.position.count);
    from += p.attributes.position.count;
  });
  if (numbered) g.setAttribute('aSheet', new THREE.BufferAttribute(sheet, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/**
 * Building skirts, every tree's ground blob and, last in the index, the lamps' pools of light, in one mesh (the blobs and the pools were an
 * instanced draw call each). `shadeCount`: how much of the index is shade, all there is to draw by day
 */
function groundOverlay(skirts: THREE.BufferGeometry, blobs: Plant[], pools: readonly THREE.Matrix4[]): { geometry: THREE.BufferGeometry; shadeCount: number } {
  const SEG = 6;
  const P = skirts.attributes.position;
  const pos = Array.from(P.array as Float32Array);
  const shade = Array.from(skirts.attributes.shade.array as Float32Array);
  const idx = Array.from(skirts.index!.array as Uint32Array);
  for (const b of blobs) {
    const c = pos.length / 3;
    pos.push(b.x, b.y!, b.z);
    shade.push(0.62);
    for (let i = 0; i < SEG; i++) {
      const a = b.rot + (i / SEG) * Math.PI * 2;
      pos.push(b.x + Math.cos(a) * b.s, b.y!, b.z - Math.sin(a) * b.s);
      shade.push(0);
    }
    for (let i = 0; i < SEG; i++) idx.push(c, c + 1 + i, c + 1 + ((i + 1) % SEG));
  }
  const shadeCount = idx.length;
  const pool = new Array<number>(pos.length).fill(0);
  const disc = new THREE.CircleGeometry(1, 10);
  const D = disc.attributes.position;
  for (const m of pools) {
    const c = pos.length / 3;
    for (let i = 0; i < D.count; i++) {
      pos.push(..._p.fromBufferAttribute(D, i).applyMatrix4(m).toArray());
      pool.push(D.getX(i), D.getY(i), 1);
      shade.push(0);
    }
    for (const i of disc.index!.array) idx.push(c + i);
  }
  disc.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.setAttribute('pool', new THREE.Float32BufferAttribute(pool, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return { geometry: g, shadeCount };
}

/** The steel letters on the gate's sign wall */
function gateLettering(): THREE.BufferGeometry {
  const w = SIGN_WALL.width - 0.5;
  return new THREE.PlaneGeometry(w, w / 4).translate(SIGN_WALL.x, SIGN_WALL.height * 0.64, SIGN_WALL.z + 0.02);
}

/** Door sign and banner on the dining hall wall, facing down the corridor (-X) */
function diningSigns(): THREE.BufferGeometry {
  const { position: [ax, , az], scale: s } = AUDITORIUM_SPEC;
  const x = ax + (DINING.x0 - 0.06) * s;
  const pos: number[] = [];
  const uv: number[] = [];
  const plate = (z0: number, z1: number, y0: number, y1: number, v0: number, v1: number) => {
    const i = pos.length / 3;
    for (const [z, y, u, v] of [[z0, y0, 0, v0], [z1, y0, 1, v0], [z1, y1, 1, v1], [z0, y1, 0, v1]]) {
      pos.push(x, y * s, az + z * s);
      uv.push(u, v);
    }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const idx: number[] = [];
  const door = AUD.veranda.floorY + 2.22;
  plate(DINING.doorZ - 0.8, DINING.doorZ + 0.8, door, door + 0.22, 0.75, 1);
  plate(AUD.veranda.wallZ + 0.1, DINING.z1, DINING.h + 0.02, DINING.h + 1.0, 0, 0.75);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 0 ? -1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Masthead lettering on the front and back of every news stand board, and today's headline on the board over it */
function standSigns(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const w = STAND_SIZE.width / 2 + 0.03;
  const [y0, y1] = [STAND_SIZE.height - 0.28, STAND_SIZE.height - 0.02];
  const corners = ([u0, v0, u1, v1]: readonly [number, number, number, number]) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
  const uv = corners(NEWS_SHEET.mast);
  const { width: pw, y0: p0, y1: p1 } = STAND_POSTER;
  const poster = corners(NEWS_SHEET.poster);
  for (const { position: [x, y, z], rotationY } of NEWS_STANDS) {
    b.push(x, y, z, rotationY);
    b.quad([-pw / 2, p0, -0.1], [pw / 2, p0, -0.1], [pw / 2, p1, -0.1], [-pw / 2, p1, -0.1], poster);
    b.quad([pw / 2, p0, -0.2], [-pw / 2, p0, -0.2], [-pw / 2, p1, -0.2], [pw / 2, p1, -0.2], poster);
    b.quad([-w, y0, -0.1], [w, y0, -0.1], [w, y1, -0.1], [-w, y1, -0.1], uv);
    b.quad([w, y0, -0.2], [-w, y0, -0.2], [-w, y1, -0.2], [w, y1, -0.2], uv);
    b.pop();
  }
  const g = b.build();
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}

/** The printed faces of the entry-road boards: the front of each, and a plain grey back. Faces float 3 cm off the geometry's board */
function roadSigns(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const uv = {
    speed: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]],
    plastic: [[0.5, 0], [1, 0], [1, 1], [0.5, 1]],
    back: [[0.995, 0.005], [0.995, 0.005], [0.995, 0.005], [0.995, 0.005]],
  } as const;
  for (const s of ROAD_SIGNS) {
    b.push(s.x, 0, s.z, s.facing);
    const [w, y0, y1] = [s.width / 2, s.bottom, s.bottom + s.height];
    b.quad([-w, y0, 0.03], [w, y0, 0.03], [w, y1, 0.03], [-w, y1, 0.03], uv[s.id === 'speed' ? 'speed' : 'plastic']);
    b.quad([w, y0, -0.03], [-w, y0, -0.03], [-w, y1, -0.03], [w, y1, -0.03], uv.back);
    b.pop();
  }
  const g = b.build();
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}

/** Lettering of the canteen signboard, its menu and the campus board: one mesh, one texture */
function canteenSigns(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const plate = (x: number, y: number, z: number, w: number, h: number, [u0, v0, u1, v1]: readonly number[]) =>
    b.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  b.push(...SMALL_CANTEEN_SITE.position, SMALL_CANTEEN_SITE.rotationY);
  plate(0, CANTEEN_SIGN.bottom, CANTEEN_SIGN.z, CANTEEN_SIGN.width, CANTEEN_SIGN.height, [0, 0.75, 1, 1]);
  plate(CANTEEN_MENU.x, CANTEEN_MENU.bottom, CANTEEN_MENU.z, CANTEEN_MENU.width, CANTEEN_MENU.height, [0, 0, 0.5, 0.75]);
  b.pop();
  plate(AVENUE_SIGN.x, AVENUE_SIGN.bottom, AVENUE_SIGN.z, AVENUE_SIGN.width, AVENUE_SIGN.height, [0, 0.75, 1, 1]);
  b.push(...CAMPUS_BOARD.position, CAMPUS_BOARD.rotationY);
  plate(0, CAMPUS_BOARD.bottom, 0.085, CAMPUS_BOARD.width, CAMPUS_BOARD.height, [0.5, 0, 1, 0.75]);
  b.pop();
  const g = b.build();
  g.deleteAttribute('color');
  g.deleteAttribute('surf');
  return g;
}

/**
 * The static campus as plain three.js objects. CampusWorld mounts it with <primitive>, scripts/verify-world measures it, and
 * the offline renderer draws it, so all three always see the same scene.
 */
export function createCampusScene({ highDetail, shadows, treeDensity }: CampusSceneOptions): CampusScene {
  const campus = buildCampus();
  const group = new THREE.Group();
  group.name = 'campus';
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  const add = (mesh: THREE.Mesh, order = 0) => {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };

  const surface = own(createSurfaceMaterial(highDetail));
  const blockSurface = own(createSurfaceMaterial(highDetail, 'block'));
  const porchSurface = own(createSurfaceMaterial(highDetail, 'porch'));
  const groundSurface = own(createSurfaceMaterial(highDetail, 'ground'));
  const groundGlow = own(createSurfaceMaterial(highDetail, 'groundGlow'));
  const chunks: Record<string, THREE.BufferGeometry> = { ...campus.chunks };
  const joined = own(join(JOINED_CHUNKS.map((id) => chunks[id]), ['position', 'normal', 'uv', 'color', 'surf']));
  for (const id of JOINED_CHUNKS) delete chunks[id];
  chunks[JOINED_CHUNKS[0]] = joined;
  // The main block's mesh is this scene's own view of the shared buffers: its draw range is the level of detail (mainBlockLOD.ts)
  const block = campus.mainBlock;
  const blockNear = viewOf(block.near, Infinity);
  blockNear.setDrawRange(...blockRange(block, 'mid', true));
  /** From far off its massing alone; from down the avenue the rest of the campus's silhouettes as well */
  const blockFar = viewOf(block.far, block.farCount);
  blockFar.boundingSphere = sphereOf(block.far, block.farCount);
  const blockSkyline = viewOf(block.far, Infinity);
  chunks.mainBlock = blockNear;
  // The lobby in three (`updateLobby` shows them together): the room; under its floor its mirror image upside down, only where the room leaves the
  // floor in sight; the polished floor blended over that. All three before the ground and the block, which the floor hides from above
  const { floor: floorY } = LOBBY_LIGHT;
  const { lobbyFloor, lobby } = chunks;
  delete chunks.lobbyFloor;
  delete chunks.lobby;
  const inside: Array<[string, THREE.BufferGeometry, 'room' | 'mirror' | 'floor']> = [['chunk-lobby', viewOf(lobby, block.roomCount), 'room'], ['lobby-floor', lobbyFloor, 'floor']];
  if (highDetail) inside.splice(1, 0, ['lobby-mirror', viewOf(lobby, Infinity), 'mirror']); // Smooth's floor works its reflections out for itself
  inside.forEach(([name, geometry, is], i) => {
    const mesh = add(new THREE.Mesh(geometry, own(createLobbyMaterial(highDetail, is))), i - 4);
    mesh.name = name;
    compileLater(mesh);
    // about the terrazzo itself, or a bright crack shows along the walls
    if (is === 'mirror') mesh.matrix.makeScale(1, -1, 1).setPosition(0, 2 * (floorY + units(LOBBY_FLOOR)), 0);
  });
  for (const [id, geometry] of Object.entries(chunks)) {
    // The ground fills most of the screen, so it draws after the buildings that hide it
    const mesh = add(new THREE.Mesh(geometry, id === 'ground' ? groundSurface : surface), id === 'ground' ? 2 : 0);
    mesh.name = `chunk-${id}`;
    mesh.receiveShadow = shadows; // the shadow proxy below casts for every chunk but the lobby, which has its own light
  }
  // never drawn: BootCompile finds the shaders for near the doors on them, and until it has them ready the campus's own do
  const spares = ([['spare-ground', chunks.ground, groundGlow], ['spare-block', chunks.mainBlock, blockSurface], ['spare-porch', chunks.courtyard, porchSurface]] as const).map(([name, geometry, material]) => {
    const spare = add(new THREE.Mesh(geometry, material));
    spare.name = name;
    spare.receiveShadow = shadows;
    spare.visible = false;
    compileLater(spare);
    return spare;
  });
  const blockParts = add(own(createParts(block.parts, own(createPartsMaterial(highDetail))))) as THREE.InstancedMesh;
  own(blockParts.geometry);
  blockParts.name = 'main-block-parts';
  blockParts.receiveShadow = shadows;
  const casting = partsCaster(block.parts.slice(0, partCount(block.parts, 'mid', highDetail)));
  const proxy = add(new THREE.Mesh(own(shadowProxy({ ...chunks, blockParts: casting })), own(new THREE.MeshBasicMaterial())));
  blockNear.setDrawRange(...blockRange(block, 'mid', false)); // cast first, then drawn with the lobby's shell
  proxy.name = 'shadow-proxy';
  proxy.layers.set(SHADOW_LAYER);
  proxy.castShadow = shadows;
  proxy.visible = shadows;

  const rails = add(new THREE.Mesh(campus.rails, own(createRailingMaterial())), 1);
  rails.name = 'railings';
  rails.receiveShadow = shadows;

  // ---- Vegetation
  const leaf = createFoliageMaterials(highDetail);
  own(leaf.material);
  own(leaf.depth);
  const plan = buildFoliagePlan(campus.context, treeDensity);
  // The light trees past the service road come last in their list: from the lobby only those before it are drawn (`showFar`)
  const north = (p: PlantPlacement) => p.z < -50;
  const shrubs: Plant[] = plan.shrubs;
  const farTree = createFarTreeGeometry();
  const nearTree = createNearTreeGeometry();
  const palm = createPalmGeometry();
  const farPalm = createFarPalmGeometry();
  const trees = [...plan.near, ...plan.far];
  const plants: Array<[string, THREE.BufferGeometry, PlantPlacement[]]> = [
    ['trees-near', nearTree, plan.near],
    ['trees-far', farTree, trees],
    ['palms-near', palm, plan.palms],
    ['palms-far', farPalm, plan.palms],
    ['shrubs', createShrubGeometry(), shrubs],
  ];
  const planted: Record<string, THREE.InstancedMesh> = {};
  for (const [name, geometry, list] of plants) {
    const mesh = own(instance(name, own(geometry), leaf.material, list));
    planted[name] = mesh;
    mesh.receiveShadow = shadows;
    add(mesh, 1);
  }
  // Shadow casters for the plants: one model for every tree the sun's square covers, whatever the camera's level of detail, refilled
  // only when the map is redrawn. Two calls in place of five, and a far tree's shadow no longer changes shape when it turns near.
  // High casts the full model; Smooth the far one (12 crown cards, not 27), which is what it draws past 22 units anyway: on a phone the
  // redraw is the frame's spike
  const shadowPlants: Array<[THREE.InstancedMesh, PlantPlacement[], { y: number; r: number }]> = (
    [['shadow-trees', highDetail ? nearTree : farTree, trees, BROADLEAF_CANOPY], ['shadow-palms', highDetail ? palm : farPalm, plan.palms, PALM_CANOPY]] as const
  ).map(([name, geometry, list, canopy]) => {
    const mesh = own(instance(name, geometry, leaf.material, list));
    mesh.layers.set(SHADOW_LAYER);
    mesh.castShadow = shadows;
    mesh.visible = shadows;
    mesh.customDepthMaterial = leaf.depth;
    mesh.count = 0;
    add(mesh, 1);
    return [mesh, list, canopy];
  });
  liveCanopies.length = 0;
  liveCanopies.push(...canopiesOf(plan));
  liveShrubs.length = 0;
  liveShrubs.push(...shrubPosts(plan));

  // ---- Contact shade, water, sign, sky
  const blobs = [...plan.near, ...plan.far].map((p) => ({ ...p, y: 0.028, s: 2.5 * p.s })).concat(plan.palms.map((p) => ({ ...p, y: 0.028, s: 1.4 * p.s })));
  _q.setFromAxisAngle(_p.set(1, 0, 0), -Math.PI / 2);
  const pool = (x: number, y: number, z: number, w: number, l: number) => new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(w, l, 1));
  const pools = [...LAMP_POST_POSITIONS.map(([x, , z]) => [x, z]), ...AVENUE_LAMPS].map(([x, z]) => pool(x, 0.11, z, 5.6, 5.6));
  // Warm light from the canteen bulbs on the corridor, narrow enough to stop at the veranda steps. Its long side runs along the counter (Z)
  const [cx, cz] = atCanteen(0, 1.35);
  pools.push(pool(cx, 0.11, cz, 1.4, 3.4));
  // The lamp under the gazebo's dome (Sheru Bhai's lounge): a warm pool on its floor, the sofa and the carpet's end inside it
  if (VIP_ON) {
    const [px, pz] = loungeAt(VIP_LAMP.x, VIP_LAMP.z);
    pools.push(pool(px, LOUNGE_FLOOR + 0.012, pz, 2.5, 2.5));
  }
  const flat = groundOverlay(campus.shade, blobs, pools);
  const shade = add(new THREE.Mesh(own(flat.geometry), own(createGroundOverlayMaterial())), 4);
  shade.name = 'contact-shade';

  const water = add(new THREE.Mesh(campus.water, own(createWaterMaterial())), 3);
  water.name = 'pond';

  // Every printed sign in one mesh. First of the blended things (their order is above the solid ones'), so steam and lights pass in front
  const sheets: Record<SignSheet, THREE.BufferGeometry> = {
    lettering: gateLettering(), south: southSigns(), dining: diningSigns(), news: standSigns(), canteen: canteenSigns(), road: roadSigns(), lobby: lobbySigns(), glass: lobbyGlass(),
  };
  const { material: signMaterial, glow: signGlow, shown: signShown } = createSignMaterial([
    getSignLetteringTexture(), getSouthSignTexture(), getDiningSignTexture(), getNewsTexture(), getCanteenTexture(), getRoadSignTexture(), getLobbyTexture(highDetail && !isHandheld()), getLobbyTexture(highDetail && !isHandheld()),
  ], SIGN_SHEETS.indexOf('lobby'), SIGN_SHEETS.indexOf('dining'));
  own(signMaterial);
  const signs = add(new THREE.Mesh(own(join(SIGN_SHEETS.map((k) => sheets[k]), ['position', 'normal', 'uv'], true)), signMaterial), -1);
  signs.name = 'signs';

  const sky = add(new THREE.Mesh(own(new THREE.SphereGeometry(1, 12, 8)), own(createSkyMaterial())), 10);
  sky.name = 'sky';
  sky.frustumCulled = false;

  // ---- Level of detail
  const reach = highDetail ? DETAIL_REACH.full : DETAIL_REACH.fast;
  const part = (name: string) => group.children.find((o) => o.name === name) as THREE.Mesh;
  const stall = zoneOf(campus.chunks.canteen, reach.stall);
  // Zones (perf/detailZones.ts): the same rule as every layer's props
  const zoned: Array<[THREE.Mesh, ZoneSpec]> = [
    [part('chunk-vehicles'), zoneOf(campus.chunks.vehicles, reach.vehicle)],
    [part('chunk-canteen'), stall],
  ];
  // The signs share a mesh, so each sheet comes and goes on its own (`shown`); the news stands' always show. The gate's lettering is a
  // landmark from the drone
  const sheetZones: Partial<Record<SignSheet, ZoneSpec>> = {
    lettering: zoneOf(sheets.lettering, reach.sign, true), south: zoneOf(sheets.south, reach.south), dining: zoneOf(sheets.dining, reach.sign), canteen: stall, road: zoneOf(sheets.road, reach.sign),
    lobby: zoneOf(sheets.lobby, reach.lobby), glass: zoneOf(sheets.glass, reach.sign),
  };
  signs.userData.sheets = { zones: sheetZones, glow: signGlow, shown: signShown };
  for (const [mesh, spec] of zoned) tagZone(mesh, spec);
  const view = { camera: new THREE.Vector3(), focus: detailView.focus, drone: false, fast: !highDetail };
  /** The shell kept while asleep; null when awake */
  let keep: ReadonlySet<string> | null = null;
  let lampsOn = false;
  /** The lamps' pools of light only while the lamps are on, and never round a sleeping campus's arena */
  const showPools = () => shade.geometry.setDrawRange(0, lampsOn && !keep ? Infinity : flat.shadeCount);
  let dark = false;
  const awake = new Map<THREE.Object3D, boolean>();
  const isNear = new Array<boolean>(plan.near.length).fill(true);
  const palmNear = new Array<boolean>(plan.palms.length).fill(true);
  const shrubNear = new Array<boolean>(shrubs.length).fill(true);
  let firstDetail = true;
  const lodAt = new THREE.Vector3(Infinity, 0, 0);
  const blockMesh = part('chunk-mainBlock');
  const blockReach = highDetail ? BLOCK_REACH.full : BLOCK_REACH.fast;
  const blockAt = new THREE.Vector3(Infinity, 0, 0);
  let blockIs: BlockLevel | null = null;
  /** The player is down the avenue (`isSouth`: a band keeps it from flickering), and whether the block's mesh is dressed for that */
  let south = false;
  let blockSouth = false;
  /** Near, mid or far: the same mesh object throughout, so there is never a moment with two blocks or none */
  const room = inside.map(([name]) => part(name));
  for (const m of room) m.visible = false;
  const unseen = UNSEEN_FROM_LOBBY.map(part);
  const behind = UNSEEN_FROM_SOUTH.map(part);
  let roomIs = false;
  let cameraIn = false;
  let playerIn = false;
  /** The whole lobby in place of its shell, and with the camera inside, the far campus left out */
  /** The camera is near the doors (LOBBY_REACH) */
  let doorsNear = false;
  /** The lobby's shell is shaded in full only near the doors, and not with the real room in its place */
  const blockWears = (level: BlockLevel): THREE.Material => (level === 'far' || !doorsNear ? surface : roomIs ? porchSurface : blockSurface);
  const ROOM_FIRST = room.map((m) => m.renderOrder);
  const updateLobby = (camera: THREE.Vector3) => {
    cameraIn = inLobby(camera.x, camera.y, camera.z, cameraIn);
    const p = detailView.focus;
    playerIn = inLobby(p.x, p.y, p.z, playerIn);
    const { door, glass } = LOBBY_LIGHT;
    const out = camera.z - glass;
    const peek = out > -0.5 && Math.hypot(camera.x - door.x, out) < (highDetail ? LOBBY_PEEK.full : LOBBY_PEEK.fast) + (roomIs ? 0.5 : 0) && camera.y < LOBBY_LIGHT.top;
    const now = cameraIn || (playerIn && p.distanceTo(camera) < LOBBY_NEAR) || peek;
    // from inside, the room hides the campus and is drawn first; from the porch the walls hide the room, so it waits for them (and still comes
    // before the ground, which its floor hides)
    room.forEach((m, i) => {
      m.visible = now && !keep;
      m.renderOrder = cameraIn ? ROOM_FIRST[i] : 1 + (i + 1) * 0.1;
    });
    if (now === roomIs) return;
    roomIs = now;
    if (blockIs) blockNear.setDrawRange(...blockRange(block, blockIs, roomIs));
  };
  const outdoors = OUTDOORS.map(part);
  const far = planted['trees-far'];
  /** The far trees before the service road, first in the mesh, and the sphere round them; then all of them */
  const farOf = { south: 0, all: 0, southSphere: new THREE.Sphere(), allSphere: new THREE.Sphere() };
  const showFar = () => {
    const near = cameraIn && !keep;
    far.count = near ? farOf.south : farOf.all;
    far.boundingSphere = near ? farOf.southSphere : farOf.allSphere;
  };
  let hiding: readonly THREE.Mesh[] = [];
  const hideOnly = (next: readonly THREE.Mesh[]) => {
    for (const m of hiding) if (!next.includes(m) && !zoned.some(([z]) => z === m)) m.visible = !(m instanceof THREE.InstancedMesh) || m.count > 0;
    for (const m of next) m.visible = false;
    hiding = next;
  };
  const hideUnseen = (camera: THREE.Vector3) => {
    if (keep) return;
    showFar();
    const f = detailView.frustum;
    const shut = cameraIn ? f !== null && !GLASS_BOXES.some((b) => f.intersectsBox(b)) : roomIs && seesOnlyIn(camera, f);
    hideOnly(shut ? outdoors : cameraIn ? unseen : south ? behind : []);
  };
  const updateBlock = (camera: THREE.Vector3) => {
    if (!Number.isFinite(camera.x + camera.y + camera.z)) return;
    south = isSouth(camera.z, detailView.focus.z, south);
    if (blockIs && !blockLod.force && south === blockSouth && blockAt.distanceToSquared(camera) < 1) return;
    blockAt.copy(camera);
    const level = blockLod.force ?? (south ? 'far' : blockLevel(blockDistance(camera.x, camera.y, camera.z), blockIs ?? 'mid', blockReach));
    if (level === blockIs && south === blockSouth) return;
    blockIs = level;
    blockSouth = south;
    blockMesh.geometry = level !== 'far' ? blockNear : south ? blockSkyline : blockFar;
    blockNear.setDrawRange(...blockRange(block, level, roomIs));
    blockParts.count = partCount(block.parts, level, highDetail);
    blockParts.visible = !keep && level !== 'far';
  };
  /** After dark the lobby lights the paving and planters at its doors: only near them do those wear a shader that knows about it */
  const glowing: Array<[THREE.Mesh, THREE.Material, THREE.Material]> = [
    [part('chunk-ground'), groundSurface, groundGlow], [part('chunk-courtyard'), surface, porchSurface], [part('chunk-props'), surface, porchSurface],
  ];
  let glowIs = false;
  const updateDoors = (camera: THREE.Vector3) => {
    const { door, floor, glass } = LOBBY_LIGHT;
    doorsNear = spares.every(isCompiled) && Math.hypot(camera.x - door.x, camera.y - floor, camera.z - glass) < LOBBY_REACH + (doorsNear ? 3 : 0);
    const now = doorsNear && dark;
    if (now === glowIs) return;
    glowIs = now;
    for (const [mesh, away, near] of glowing) mesh.material = now ? near : away;
  };
  const refresh = (camera: THREE.Vector3) => {
    view.camera.copy(camera);
    view.drone = detailView.drone;
    for (const [mesh, spec] of zoned) mesh.visible = !keep && zoneDrawn(spec, view);
    SIGN_SHEETS.forEach((k, i) => { signShown[i] = !sheetZones[k] || zoneDrawn(sheetZones[k], view) ? 1 : 0; });
    updateDoors(camera);
    updateLobby(camera);
    updateBlock(camera);
    if (blockIs) blockMesh.material = blockWears(blockIs);
    if (!Number.isFinite(camera.x + camera.y + camera.z) || lodAt.distanceToSquared(camera) < 9) return;
    lodAt.copy(camera);
    let changed = false;
    for (const [list, state, height, limit] of [[plan.near, isNear, 4, reach.tree], [plan.palms, palmNear, 5, reach.tree], [shrubs, shrubNear, 0, reach.shrub]] as const) {
      list.forEach((p, i) => {
        // the band stops plants on the edge from flickering between the two models
        const now = Math.hypot(p.x - camera.x, height - camera.y, p.z - camera.z) < limit + (state[i] ? LOD_BAND : 0);
        if (now !== state[i]) changed = true;
        state[i] = now;
      });
    }
    if (!changed && !firstDetail) return; // nothing crossed its line: no buffer is touched
    firstDetail = false;
    const beyond: Plant[] = [];
    const lists: Record<string, Plant[]> = { 'trees-near': [], 'trees-far': [], 'palms-near': [], 'palms-far': [], shrubs: shrubs.filter((_, i) => shrubNear[i]) };
    plan.palms.forEach((p, i) => lists[palmNear[i] ? 'palms-near' : 'palms-far'].push(p));
    plan.near.forEach((p, i) => (isNear[i] ? lists['trees-near'] : north(p) ? beyond : lists['trees-far']).push(p));
    for (const p of plan.far) (north(p) ? beyond : lists['trees-far']).push(p);
    farOf.south = lists['trees-far'].length;
    lists['trees-far'].push(...beyond);
    for (const [name, list] of Object.entries(lists)) {
      const mesh = planted[name];
      list.forEach((p, i) => placePlant(mesh, i, p));
      mesh.count = list.length;
      mesh.visible = list.length > 0 && (!keep || keep.has(name));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
      if (mesh !== far) continue;
      farOf.all = list.length;
      farOf.allSphere.copy(mesh.boundingSphere!);
      mesh.count = farOf.south;
      mesh.boundingSphere = farOf.southSphere;
      mesh.computeBoundingSphere();
      showFar();
    }
  };

  const updateDetail = (camera: THREE.Vector3) => {
    refresh(camera);
    hideUnseen(camera);
  };

  const _frustum = new THREE.Frustum();
  const _sphere = new THREE.Sphere();
  const _proj = new THREE.Matrix4();
  const refreshShadows = (camera: THREE.OrthographicCamera) => {
    if (!shadows) return;
    _frustum.setFromProjectionMatrix(_proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const [mesh, list, canopy] of shadowPlants) {
      let n = 0;
      for (const p of list) {
        // trunk foot to crown top
        _sphere.center.set(p.x, (canopy.y + canopy.r) * 0.5 * p.s, p.z);
        _sphere.radius = (canopy.y + canopy.r) * 0.55 * p.s + canopy.r * p.s;
        if (_frustum.intersectsSphere(_sphere)) placePlant(mesh, n++, p);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  };

  const setHibernate = (shell: CampusShell | null) => {
    const next = shell && shell !== 'campus' ? CAMPUS_SHELLS[shell] : null;
    if (next === keep) return;
    if (next) {
      // the picture is saved once, on falling asleep: a change of shell while asleep hides from that same picture
      if (!keep) {
        hideOnly([]);
        awake.clear();
        for (const o of group.children) awake.set(o, o.visible);
      }
      keep = next;
      for (const [o, v] of awake) o.visible = v && next.has(o.name);
      showPools();
      showFar();
      return;
    }
    keep = null;
    for (const [o, v] of awake) o.visible = v;
    awake.clear();
    showPools();
    // plants and zones look again from wherever the camera is now
    firstDetail = true;
    lodAt.set(Infinity, 0, 0);
    blockIs = null;
  };

  // A mesh's buffers go to the GPU when it is first drawn: for the lobby that was three quarters of a megabyte on the step through its doors
  let lent: { mesh: THREE.Mesh; start: number; count: number } | null = null;
  let warmed = 0;
  const warm = (): boolean => {
    if (lent) {
      lent.mesh.geometry.setDrawRange(lent.start, lent.count);
      lent.mesh.frustumCulled = true;
      lent = null;
      warmed++;
    }
    const mesh = room[warmed];
    if (!mesh) return false;
    if (mesh.visible) warmed++; // it is being drawn already
    else if (!keep && isCompiled(mesh)) {
      const { start, count } = mesh.geometry.drawRange;
      lent = { mesh, start, count };
      mesh.geometry.setDrawRange(start, 0);
      mesh.frustumCulled = false;
      mesh.visible = true; // for this frame: `updateLobby` hides it again on the next
    }
    return true;
  };

  return {
    group,
    plan,
    updateDetail,
    warm,
    refreshShadows,
    setHibernate,
    applyPalette(palette) {
      applyPaletteToUniforms(palette);
      const n = palette.nightFactor;
      // in SIGN_SHEETS order: the letters are backlit steel after dark (warm), the road boards reflective sheeting catching a lamp, the lobby's
      // prints are seen by its own lamps at any hour
      [n * 0.85, 0.04 + n * 0.6, 0.12 + n * 0.35, 0.1 + n * 0.5, 0.12 + n * 0.6, 0.08 + n * 0.2, 0.92 - n * 0.1, 0].forEach((k, i) => signGlow[i].set(i ? '#ffffff' : '#ffe9c8').multiplyScalar(k));
      lampsOn = palette.lampBulbIntensity > 0.2;
      dark = n > 0.01;
      showPools();
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
