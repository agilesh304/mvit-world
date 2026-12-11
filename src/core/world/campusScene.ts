import * as THREE from 'three';
import { buildCampus } from './build';
import { AUD, DINING } from './build/auditorium';
import { AVENUE_SIGN, CANTEEN_MENU, CANTEEN_SIGN } from './build/canteen';
import { SIGN_WALL } from './build/gate';
import {
  canopiesOf, createFarPalmGeometry, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry, createShrubGeometry, buildFoliagePlan, liveCanopies,
  type FoliagePlan, type PlantPlacement,
} from './foliage';
import { GeoBuilder } from './geo';
import { AUDITORIUM_SPEC, LAMP_POST_POSITIONS } from './layout';
import {
  applyPaletteToUniforms, createFoliageMaterials, createGroundShadeMaterial, createLampPoolMaterial, createRailingMaterial,
  createSkyMaterial, createSurfaceMaterial, createWaterMaterial,
} from './materials';
import type { WorldPalette } from './palette';
import { NEWS_STANDS, SMALL_CANTEEN_SITE, STAND_SIZE, atCanteen } from './newsStands';
import { CAMPUS_BOARD } from './spots';
import { getCanteenTexture, getDiningSignTexture, getNewsTexture, getSignLetteringTexture } from './textures';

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
  /** Cheap per-frame level of detail: light trees and no parked vehicles far from the camera */
  updateDetail(camera: THREE.Vector3): void;
  dispose(): void;
}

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
 * - stall: the same for the canteen and the campus board, a few pixels under the veranda roof from there
 */
const DETAIL_REACH = {
  full: { tree: 36, shrub: 62, vehicle: 48, stall: 70 },
  fast: { tree: 22, shrub: 40, vehicle: 32, stall: 45 },
};
const LOD_BAND = 5;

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

/** Masthead lettering on the front and back of every news stand board */
function standSigns(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const w = STAND_SIZE.width / 2 + 0.03;
  const [y0, y1] = [STAND_SIZE.height - 0.28, STAND_SIZE.height - 0.02];
  const uv = [[0, 0.5], [1, 0.5], [1, 1], [0, 1]] as const;
  for (const { position: [x, y, z], rotationY } of NEWS_STANDS) {
    b.push(x, y, z, rotationY);
    b.quad([-w, y0, -0.1], [w, y0, -0.1], [w, y1, -0.1], [-w, y1, -0.1], uv);
    b.quad([w, y0, -0.2], [-w, y0, -0.2], [-w, y1, -0.2], [w, y1, -0.2], uv);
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
  for (const [id, geometry] of Object.entries(campus.chunks)) {
    // The ground fills most of the screen, so it draws after the buildings that hide it
    const mesh = add(new THREE.Mesh(geometry, surface), id === 'ground' ? 2 : 0);
    mesh.name = `chunk-${id}`;
    mesh.castShadow = shadows && id !== 'ground';
    mesh.receiveShadow = shadows;
  }

  const rails = add(new THREE.Mesh(campus.rails, own(createRailingMaterial())), 1);
  rails.name = 'railings';
  rails.receiveShadow = shadows;

  // ---- Vegetation
  const leaf = createFoliageMaterials();
  own(leaf.material);
  own(leaf.depth);
  const plan = buildFoliagePlan(campus.context, treeDensity);
  // The light trees are split north/south of the service road so half of them can be culled
  const north = (p: PlantPlacement) => p.z < -50;
  const south = (p: PlantPlacement) => !north(p);
  const shrubs: Plant[] = plan.shrubs;
  const farTree = createFarTreeGeometry();
  const trees = [...plan.near, ...plan.far];
  const plants: Array<[string, THREE.BufferGeometry, PlantPlacement[], boolean]> = [
    ['trees-near', createNearTreeGeometry(), plan.near, true],
    ['trees-far-south', farTree, trees.filter(south), true],
    ['trees-far-north', farTree, trees.filter(north), true],
    ['palms-near', createPalmGeometry(), plan.palms, true],
    ['palms-far', createFarPalmGeometry(), plan.palms, true],
    ['shrubs', createShrubGeometry(), shrubs, false],
  ];
  const planted: Record<string, THREE.InstancedMesh> = {};
  for (const [name, geometry, list, casts] of plants) {
    const mesh = own(instance(name, own(geometry), leaf.material, list));
    planted[name] = mesh;
    mesh.castShadow = shadows && casts;
    mesh.receiveShadow = shadows;
    mesh.customDepthMaterial = leaf.depth;
    add(mesh, 1);
  }
  liveCanopies.length = 0;
  liveCanopies.push(...canopiesOf(plan));

  // ---- Contact shade, water, sign, sky
  const shadeMaterial = own(createGroundShadeMaterial());
  const shade = add(new THREE.Mesh(campus.shade, shadeMaterial), 4);
  shade.name = 'contact-shade';
  const blobGeo = own(new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2));
  blobGeo.setAttribute('shade', new THREE.Float32BufferAttribute(Array.from({ length: blobGeo.attributes.position.count }, (_, i) => (i === 0 ? 0.62 : 0)), 1));
  const blobs = [...plan.near, ...plan.far].map((p) => ({ ...p, y: 0.028, s: 2.5 * p.s })).concat(plan.palms.map((p) => ({ ...p, y: 0.028, s: 1.4 * p.s })));
  const treeShade = own(instance('tree-shade', blobGeo, own(createGroundShadeMaterial(true)), blobs));
  treeShade.instanceColor = null;
  add(treeShade, 4);

  const water = add(new THREE.Mesh(campus.water, own(createWaterMaterial())), 3);
  water.name = 'pond';

  const signMaterial = own(new THREE.MeshLambertMaterial({ map: getSignLetteringTexture(), emissive: '#ffe9c8', emissiveMap: getSignLetteringTexture(), emissiveIntensity: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const signW = SIGN_WALL.width - 0.5;
  const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(signW, signW / 4)), signMaterial);
  sign.position.set(SIGN_WALL.x, SIGN_WALL.height * 0.64, SIGN_WALL.z + 0.02);
  sign.name = 'sign-lettering';
  add(sign, 5);

  const diningMaterial = own(new THREE.MeshLambertMaterial({ map: getDiningSignTexture(), emissive: '#ffffff', emissiveMap: getDiningSignTexture(), emissiveIntensity: 0.12 }));
  const dining = add(new THREE.Mesh(own(diningSigns()), diningMaterial));
  dining.name = 'dining-signs';

  const newsMaterial = own(new THREE.MeshLambertMaterial({ map: getNewsTexture(), emissive: '#ffffff', emissiveMap: getNewsTexture(), emissiveIntensity: 0.1 }));
  const news = add(new THREE.Mesh(own(standSigns()), newsMaterial));
  news.name = 'news-signs';

  const canteenMaterial = own(new THREE.MeshLambertMaterial({ map: getCanteenTexture(), emissive: '#ffffff', emissiveMap: getCanteenTexture(), emissiveIntensity: 0.12 }));
  const canteen = add(new THREE.Mesh(own(canteenSigns()), canteenMaterial));
  canteen.name = 'canteen-signs';

  const sky = add(new THREE.Mesh(own(new THREE.SphereGeometry(1, 12, 8)), own(createSkyMaterial())), 10);
  sky.name = 'sky';
  sky.frustumCulled = false;

  const pools = own(new THREE.InstancedMesh(own(new THREE.CircleGeometry(1, 10)), own(createLampPoolMaterial()), LAMP_POST_POSITIONS.length + 1));
  LAMP_POST_POSITIONS.forEach(([x, , z], i) => {
    _m.compose(_p.set(x, 0.11, z), _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), _s.set(5.6, 5.6, 1));
    pools.setMatrixAt(i, _m);
  });
  // Warm light from the canteen bulbs on the corridor, narrow enough to stop at the veranda steps. Its long side runs along the counter (Z)
  const [cx, cz] = atCanteen(0, 1.35);
  _m.compose(_p.set(cx, 0.11, cz), _q, _s.set(1.4, 3.4, 1));
  pools.setMatrixAt(LAMP_POST_POSITIONS.length, _m);
  pools.computeBoundingSphere();
  pools.name = 'lamp-pools';
  add(pools, 6);

  // ---- Level of detail
  const reach = highDetail ? DETAIL_REACH.full : DETAIL_REACH.fast;
  const part = (name: string) => group.children.find((o) => o.name === name) as THREE.Mesh;
  const droppedWhenFar: Array<[THREE.Mesh, THREE.Sphere, number]> = [
    [part('chunk-vehicles'), part('chunk-vehicles').geometry.boundingSphere!, reach.vehicle],
    [part('chunk-canteen'), part('chunk-canteen').geometry.boundingSphere!, reach.stall],
    [canteen, part('chunk-canteen').geometry.boundingSphere!, reach.stall],
  ];
  const isNear = new Array<boolean>(plan.near.length).fill(true);
  const palmNear = new Array<boolean>(plan.palms.length).fill(true);
  const shrubNear = new Array<boolean>(shrubs.length).fill(true);
  let firstDetail = true;
  const lodAt = new THREE.Vector3(Infinity, 0, 0);
  const updateDetail = (camera: THREE.Vector3) => {
    for (const [mesh, sphere, limit] of droppedWhenFar) mesh.visible = camera.distanceTo(sphere.center) - sphere.radius < limit;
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
    const lists: Record<string, Plant[]> = { 'trees-near': [], 'trees-far-south': [], 'trees-far-north': [], 'palms-near': [], 'palms-far': [], shrubs: shrubs.filter((_, i) => shrubNear[i]) };
    plan.palms.forEach((p, i) => lists[palmNear[i] ? 'palms-near' : 'palms-far'].push(p));
    plan.near.forEach((p, i) => lists[isNear[i] ? 'trees-near' : north(p) ? 'trees-far-north' : 'trees-far-south'].push(p));
    for (const p of plan.far) lists[north(p) ? 'trees-far-north' : 'trees-far-south'].push(p);
    for (const [name, list] of Object.entries(lists)) {
      const mesh = planted[name];
      list.forEach((p, i) => placePlant(mesh, i, p));
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  };

  return {
    group,
    plan,
    updateDetail,
    applyPalette(palette) {
      applyPaletteToUniforms(palette);
      signMaterial.emissiveIntensity = palette.nightFactor * 0.85; // backlit steel letters after dark
      diningMaterial.emissiveIntensity = 0.12 + palette.nightFactor * 0.35;
      newsMaterial.emissiveIntensity = 0.1 + palette.nightFactor * 0.5;
      canteenMaterial.emissiveIntensity = 0.12 + palette.nightFactor * 0.6;
      pools.visible = palette.lampBulbIntensity > 0.2;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
