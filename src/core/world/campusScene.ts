import * as THREE from 'three';
import { buildCampus } from './build';
import { SIGN_WALL } from './build/gate';
import {
  canopiesOf, createFarTreeGeometry, createNearTreeGeometry, createPalmGeometry, createShrubGeometry, buildFoliagePlan, liveCanopies,
  type FoliagePlan, type PlantPlacement,
} from './foliage';
import { LAMP_POST_POSITIONS } from './layout';
import {
  applyPaletteToUniforms, createFoliageMaterials, createGroundShadeMaterial, createLampPoolMaterial, createRailingMaterial,
  createSkyMaterial, createSurfaceMaterial, createWaterMaterial,
} from './materials';
import type { WorldPalette } from './palette';
import { getSignLetteringTexture } from './textures';

export interface CampusSceneOptions {
  /** Bump detail and the larger texture array */
  highDetail: boolean;
  shadows: boolean;
  treeDensity: number;
}

export interface CampusScene {
  group: THREE.Group;
  plan: FoliagePlan;
  applyPalette(palette: WorldPalette): void;
  dispose(): void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function instance(
  name: string, geometry: THREE.BufferGeometry, material: THREE.Material, plants: Array<PlantPlacement & { y?: number; sy?: number }>
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, plants.length);
  plants.forEach((p, i) => {
    _m.compose(_p.set(p.x, p.y ?? 0, p.z), _q.setFromAxisAngle(UP, p.rot), _s.set(p.s, p.s * (p.sy ?? 1), p.s));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.set(p.color).multiplyScalar(1.3));
  });
  mesh.name = name;
  mesh.computeBoundingSphere();
  return mesh;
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
  // Trees are split north/south of the service road so half of them can be culled
  const north = (p: PlantPlacement) => p.z < -50;
  const south = (p: PlantPlacement) => !north(p);
  const nearTree = createNearTreeGeometry();
  const plants: Array<[string, THREE.BufferGeometry, PlantPlacement[], boolean]> = [
    ['trees-near-south', nearTree, plan.near.filter(south), true],
    ['trees-near-north', nearTree, plan.near.filter(north), true],
    ['trees-far', createFarTreeGeometry(), plan.far, false],
    ['palms', createPalmGeometry(), plan.palms, true],
    ['shrubs', createShrubGeometry(), plan.shrubs, false],
  ];
  for (const [name, geometry, list, casts] of plants) {
    const mesh = own(instance(name, own(geometry), leaf.material, list));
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

  const sky = add(new THREE.Mesh(own(new THREE.SphereGeometry(1, 12, 8)), own(createSkyMaterial())), 10);
  sky.name = 'sky';
  sky.frustumCulled = false;

  const pools = own(new THREE.InstancedMesh(own(new THREE.CircleGeometry(1, 10)), own(createLampPoolMaterial()), LAMP_POST_POSITIONS.length));
  LAMP_POST_POSITIONS.forEach(([x, , z], i) => {
    _m.compose(_p.set(x, 0.11, z), _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), _s.set(5.6, 5.6, 1));
    pools.setMatrixAt(i, _m);
  });
  pools.computeBoundingSphere();
  pools.name = 'lamp-pools';
  add(pools, 6);

  return {
    group,
    plan,
    applyPalette(palette) {
      applyPaletteToUniforms(palette);
      signMaterial.emissiveIntensity = palette.nightFactor * 0.85; // backlit steel letters after dark
      pools.visible = palette.lampBulbIntensity > 0.2;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
    },
  };
}
