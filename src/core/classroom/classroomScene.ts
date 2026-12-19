import * as THREE from 'three';
import { createSurfaceMaterial } from '../world/materials';
import { getClassroomTexture } from '../world/textures';
import { buildClassroom, type ClassroomGeometry } from './buildClassroom';
import { CLASS_ORIGIN } from './classroomLayout';

export interface ClassroomSceneOptions {
  highDetail: boolean;
}

export interface ClassroomScene {
  group: THREE.Group;
  geometry: ClassroomGeometry;
  dispose(): void;
}

/**
 * The classroom as plain three.js objects (the campus's and the arena's pattern: ClassroomWorld mounts it, verify measures it). No shadows
 * are cast or received: the room's light is baked into its colours, and the campus's shadow casters all sleep (`hibernate: 'indoor'`).
 * Geometry is cached per tier by buildClassroom; materials and GPU buffers are freed on dispose and come back on the next visit.
 */
export function createClassroomScene({ highDetail }: ClassroomSceneOptions): ClassroomScene {
  const geometry = buildClassroom(highDetail);
  const group = new THREE.Group();
  group.name = 'classroom';
  group.position.set(...CLASS_ORIGIN);
  group.updateMatrix();
  group.matrixAutoUpdate = false;
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  const add = (name: string, mesh: THREE.Mesh, order = 0) => {
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  const atlas = getClassroomTexture(highDetail);
  add('class-solid', new THREE.Mesh(geometry.solid, own(createSurfaceMaterial(highDetail))));
  // the prints take the room's light, with a little of their own so a board never sinks into the wall's shade
  const print = own(new THREE.MeshLambertMaterial({ map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0.22 }));
  add('class-print', new THREE.Mesh(geometry.print, print), 1);
  // what gives light is drawn unlit and unfogged: the tubes, the daylight beyond the grilles, the Digital Board's screen
  add('class-glow', new THREE.Mesh(geometry.glow, own(new THREE.MeshBasicMaterial({ map: atlas, fog: false }))), 1);
  // the player's own bench, in its own frame so the game can tumble it; it shares the solid material's program
  const bench = add('class-bench-own', new THREE.Mesh(geometry.own, own(createSurfaceMaterial(highDetail))));
  bench.position.set(...geometry.ownAt);
  bench.updateMatrix();
  group.updateMatrixWorld(true);
  return {
    group,
    geometry,
    dispose() {
      owned.forEach((o) => o.dispose());
      // GPU copies only: the cached buffers upload again on the next visit
      geometry.solid.dispose();
      geometry.print.dispose();
      geometry.glow.dispose();
      geometry.own.dispose();
    },
  };
}
