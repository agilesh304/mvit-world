import * as THREE from 'three';
import { GeoBuilder, SURF } from '../world/geo';
import { createSurfaceMaterial } from '../world/materials';
import { getHallScreenTexture } from '../world/textures';
import { buildHall, type HallGeometry } from './buildHall';
import { HALL, HALL_ORIGIN, HALL_SCREEN, hallChairs } from './hallLayout';

export interface HallScene {
  group: THREE.Group;
  geometry: HallGeometry;
  /** the stage lights' cones: HallWorld pulses their opacity and colour */
  beams: THREE.MeshBasicMaterial;
  /** the audience, one instance per filled chair; HallWorld bobs them when they cheer */
  crowd: THREE.InstancedMesh;
  /** each audience member's resting matrix and phase, for the cheer */
  seats: Array<{ x: number; z: number; phase: number }>;
  dispose(): void;
}

/** The seats left empty so the camera's own seat (the seat view) and the aisle's ends stay clear */
const SEAT_EYE: [number, number] = [-2.4, 15.6];

/** Which chairs have someone in them: most of the front, fewer at the back, the same every visit */
export function crowdSeats(): Array<{ x: number; z: number; phase: number }> {
  let seed = 2026;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  return hallChairs()
    .filter(([x, z]) => {
      const row = (z - HALL.rows.z0) / HALL.rows.pitch;
      const keep = rand() < 0.78 - row * 0.03;
      return keep && Math.hypot(x - SEAT_EYE[0], z - SEAT_EYE[1]) > 1.3;
    })
    .map(([x, z]) => ({ x, z, phase: rand() * Math.PI * 2 }));
}

const SHIRTS = ['#f2f2f2', '#2d6a9f', '#c0392b', '#f1c40f', '#1f8a5b', '#8e44ad', '#e67e22', '#34495e', '#ff7aa2', '#5fb3d9'];

/** One seated student: a shirt (white, tinted per instance) and a dark head */
function personGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  b.mat(SURF.PAINT, '#ffffff').box(0, 0.5, 0.05, 0.42, 0.55, 0.28);
  b.mat(SURF.PAINT, '#4a3328').box(0, 1.07, 0.03, 0.22, 0.25, 0.22);
  return b.build();
}

/**
 * The auditorium as plain three.js objects (the classroom's pattern: HallWorld mounts it, verify measures it). Five draw calls: the
 * surfaces, the unlit lights, the LED screen, the stage beams (additive) and the audience (instanced). No shadows: the campus's casters all
 * sleep (`hibernate: 'indoor'`). Geometry is cached per tier; materials and GPU buffers are freed on dispose
 */
export function createHallScene({ highDetail }: { highDetail: boolean }): HallScene {
  const geometry = buildHall(highDetail);
  const group = new THREE.Group();
  group.name = 'auditorium';
  group.position.set(...HALL_ORIGIN);
  group.updateMatrix();
  group.matrixAutoUpdate = false;
  const owned: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  const add = <T extends THREE.Mesh>(name: string, mesh: T, order = 0): T => {
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = order;
    group.add(mesh);
    return mesh;
  };
  add('hall-solid', new THREE.Mesh(geometry.solid, own(createSurfaceMaterial(highDetail))));
  add('hall-glow', new THREE.Mesh(geometry.glow, own(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))), 1);
  // the LED screen: its own picture, unlit
  const S = HALL_SCREEN;
  const screenGeo = own(new THREE.PlaneGeometry(S.w, S.h));
  const screen = add('hall-screen', new THREE.Mesh(screenGeo, own(new THREE.MeshBasicMaterial({ map: getHallScreenTexture(), fog: false, toneMapped: false }))), 1);
  screen.position.set(S.x, S.y, S.z);
  screen.updateMatrix();
  // the audience
  const seats = crowdSeats();
  const crowd = new THREE.InstancedMesh(own(personGeometry()), own(new THREE.MeshLambertMaterial({ vertexColors: true })), seats.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  seats.forEach((s, i) => {
    crowd.setMatrixAt(i, m.makeTranslation(s.x, 0, s.z));
    crowd.setColorAt(i, c.set(SHIRTS[i % SHIRTS.length]));
  });
  crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crowd.frustumCulled = false;
  add('hall-crowd', crowd);
  // the beams last, over everything, adding light
  const beams = own(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  add('hall-beams', new THREE.Mesh(geometry.beams, beams), 2);
  group.updateMatrixWorld(true);
  return {
    group,
    geometry,
    beams,
    crowd,
    seats,
    dispose() {
      owned.forEach((o) => o.dispose());
      crowd.dispose();
      geometry.solid.dispose();
      geometry.glow.dispose();
      geometry.beams.dispose();
    },
  };
}
