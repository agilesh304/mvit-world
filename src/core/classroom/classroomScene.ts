import * as THREE from 'three';
import { createSurfaceMaterial } from '../world/materials';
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
  add('class-solid', new THREE.Mesh(geometry.solid, own(createSurfaceMaterial(highDetail))));
  group.updateMatrixWorld(true);
  return {
    group,
    geometry,
    dispose() {
      owned.forEach((o) => o.dispose());
      // GPU copies only: the cached buffers upload again on the next visit
      geometry.solid.dispose();
    },
  };
}
