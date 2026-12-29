import * as THREE from 'three';
import { helmet } from '../ride/helmet';
import { OWN_PAINT } from '../ride/paint';
import { DRIVE_SPECS, type MountId } from '../ride/drive';
import { MOTO_STAND, MOTO_WHEELS } from '../ride/motoMesh';
import { SHINE_PARS, shineUniforms } from '../ride/shine';
import { CHROME, LAMP, pieces, shadeGeometry } from '../ride/trafficMesh';
import { GeoBuilder } from './geo';
import { createGroundShadeMaterial, sharedUniforms } from './materials';

/**
 * Every scooter, auto and motorbike anyone can ride about the campus, in one instanced mesh and one draw call on Fast, and on Full in two (there
 * the motorbike has more to it than both of the others, and they need not carry it): those by the two gates, the player's own under them or
 * where they left it, and the other students'. Built from the Campus Ride's own (ride/trafficMesh.ts) with nobody on them: the riders are the players.
 * Each stands in its own frame (+Z ahead, the ground at 0, its left at +X); a vertex knows which of them it belongs to and whether it turns with the
 * bars, and the shader folds away the one an instance is not
 */
export type MountKind = 'scooter' | 'auto' | 'moto' | 'helmet';
const KINDS: readonly MountKind[] = ['scooter', 'auto', 'moto', 'helmet'];
export const MOUNT_MAX = 26;
/** Farther from the lens than this none is drawn: a dot, and a draw call saved over most of the campus */
export const MOUNT_SEEN = 95;

export function mountGeometry(rich = true, of: readonly MountKind[] = KINDS): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const part: number[] = [];
  const tint: number[] = [];
  KINDS.forEach((kind, k) => {
    if (!of.includes(kind)) return;
    let n = 0;
    const put = (t: number, hex: string, draw: (g: GeoBuilder) => void, turns?: boolean, spins?: boolean, folds?: boolean) => {
      b.mat(0, hex);
      const from = b.vertexCount;
      draw(b);
      for (let i = from; i < b.vertexCount; i++) {
        const [, y, z] = b.at(i);
        // the front wheel is drawn first (three pieces); on a scooter the headset, the grips, the mirrors and the front of the mudguard go with it
        const steers = turns || (n < 3 && kind !== 'moto' && kind !== 'helmet') || (kind === 'scooter' && ((y > 0.868 && z > 0.2) || (z > 0.6 && y < 0.58)));
        // (1: with the bars; 2 more: round its own axle, whichever of the motorbike's two is nearer; 4: the side stand, up while somebody rides)
        part.push(k, (steers ? 1 : 0) + (spins ? 2 : 0) + (folds ? 4 : 0), kind === 'scooter' ? 0.42 : kind === 'moto' ? 0.46 : turns ? 0.5 : 0.98);
        // 1 the paint, 2 a lamp, 3 chrome
        tint.push(t === 1 ? 1 : t === LAMP ? 2 : t === CHROME ? 3 : 0);
      }
      n++;
    };
    if (kind === 'helmet') {
      put(0, '#ffffff', (g) => helmet(g, rich), false);
      return;
    }
    pieces(kind, put, rich);
    // an auto's bars, out of sight behind the glass until someone holds them
    if (kind === 'auto') put(0, '#24262a', (g) => g.bar([-0.31, 0.975, 0.44], [0.31, 0.975, 0.44], 0.03, 5).bar([0, 0.6, 0.58], [0, 0.975, 0.44], 0.035, 5), true);
  });
  const g = b.build();
  g.setAttribute('mountPart', new THREE.Float32BufferAttribute(part, 3));
  g.setAttribute('mountTint', new THREE.Float32BufferAttribute(tint, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  return g;
}

export interface MountMesh {
  mesh: THREE.InstancedMesh;
  /** per instance: which (0 the scooter, 1 the auto, 2 the motorbike; and a half: parked, its stand down), the bars, radians, + to the left, and how far its wheels have turned */
  mount: THREE.InstancedBufferAttribute;
  paint: THREE.InstancedBufferAttribute;
}
export function createMountMesh(shadows: boolean, rich = true, of: readonly MountKind[] = KINDS): MountMesh {
  const geometry = mountGeometry(rich, of);
  const mount = new THREE.InstancedBufferAttribute(new Float32Array(MOUNT_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  const paint = new THREE.InstancedBufferAttribute(new Float32Array(MOUNT_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  geometry.setAttribute('aMount', mount);
  geometry.setAttribute('aPaint', paint);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'mounts';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shineUniforms, { uNight: sharedUniforms.uNight });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 mountPart;
        attribute float mountTint;
        attribute vec3 aMount;
        attribute vec3 aPaint;
        varying float vMountLamp;
        varying float vMountTint;`
      )
      .replace('#include <color_vertex>', '#include <color_vertex>\nvMountLamp = step(1.5, mountTint) * step(mountTint, 2.5);\nvMountTint = mountTint;\nvColor.rgb *= mountTint > 0.5 && mountTint < 1.5 ? aPaint : vec3(1.0);')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 mountPos = position;
        if (mountPart.y > 3.5) {
          // the stand: down to the ground under one that is parked, folded back along the frame under a rider
          if (fract(aMount.x) < 0.1) {
            const vec3 hinge = vec3(${MOTO_STAND.hinge.map((v) => v.toFixed(3)).join(', ')});
            float c = cos(${MOTO_STAND.fold.toFixed(3)}); float s = sin(${MOTO_STAND.fold.toFixed(3)});
            mat2 up = mat2(c, s, -s, c);
            mountPos -= hinge;
            mountPos.x *= 0.25;
            mountPos.yz = up * mountPos.yz;
            mountPos += hinge;
            objectNormal.yz = up * objectNormal.yz;
          }
        } else if (mountPart.y > 1.5) {
          vec2 axle = vec2(${MOTO_WHEELS.r.toFixed(3)}, position.z > 0.0 ? ${MOTO_WHEELS.front.toFixed(3)} : ${MOTO_WHEELS.rear.toFixed(3)});
          float c = cos(aMount.z); float s = sin(aMount.z);
          mat2 roll = mat2(c, s, -s, c);
          mountPos.yz = axle + roll * (mountPos.yz - axle);
          objectNormal.yz = roll * objectNormal.yz;
        }
        if (mod(mountPart.y, 2.0) > 0.5) {
          float c = cos(aMount.y); float s = sin(aMount.y);
          mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
          vec3 pivot = vec3(0.0, 0.0, mountPart.z);
          mountPos = pivot + turn * (mountPos - pivot);
          objectNormal = turn * objectNormal;
        }
        if (abs(mountPart.x - floor(aMount.x + 0.01)) > 0.5) mountPos = vec3(0.0);`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = mountPos;');
    // the sky's bounce, so its shaded side is never a black shape; after dark there is none, but its lamps burn
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying float vMountLamp;\nvarying float vMountTint;\n${SHINE_PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (mix(0.14, 0.05, uNight) + vMountLamp * uNight * 2.2);
        if (vMountTint > 0.5 && (vMountTint < 1.5 || vMountTint > 2.5)) {
          vec3 toEye = normalize(vViewPosition);
          vec4 shine = shineOf(normal, toEye);
          float edge = shineEdge(normal, toEye);
          if (vMountTint > 2.5) {
            totalEmissiveRadiance += diffuseColor.rgb * shine.rgb * 0.85 + vec3(1.0, 0.93, 0.8) * shine.w * 1.6;
            diffuseColor.rgb *= 0.28;
          } else totalEmissiveRadiance += shine.rgb * (0.05 + 0.5 * edge) + vec3(1.0, 0.93, 0.8) * shine.w * 0.9;
        }`);
  };
  material.customProgramCacheKey = () => 'mounts';
  const mesh = new THREE.InstancedMesh(geometry, material, MOUNT_MAX);
  mesh.name = of.includes('scooter') ? 'mounts' : 'motorbikes';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = shadows;
  mesh.count = 0;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return { mesh, mount, paint };
}

const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _one = new THREE.Vector3(1, 1, 1);
const _c = new THREE.Color();
export function placeMount(m: MountMesh, i: number, kind: MountKind, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, steer: number, wheel = 0, parked = false): void {
  if (i >= MOUNT_MAX) return;
  m.mesh.setMatrixAt(i, _m.compose(_pos.set(x, y, z), _rot.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ')), _one));
  m.mount.setXYZ(i, KINDS.indexOf(kind) + (parked ? 0.5 : 0), steer, wheel % (Math.PI * 2));
  _c.set(kind === 'helmet' ? '#ffffff' : OWN_PAINT[kind]);
  m.paint.setXYZ(i, _c.r, _c.g, _c.b);
}

/** The soft oval on the ground under each of them, the cycles' too: a second draw call, while any is near */
export const SHADE_MAX = 40;
export function createMountShade(): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shadeGeometry().clone(), createGroundShadeMaterial(true), SHADE_MAX);
  mesh.name = 'mount-shade';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.count = 0;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}
export function placeShade(mesh: THREE.InstancedMesh, i: number, kind: MountId, x: number, y: number, z: number, yaw: number, over = 0): void {
  if (i >= SHADE_MAX) return;
  const { width, length } = DRIVE_SPECS[kind];
  // on its side it covers more of the road
  _one.set(width + 0.1 + over * 0.7, 1, length + 0.1);
  mesh.setMatrixAt(i, _m.compose(_pos.set(x, y + 0.03, z), _rot.setFromEuler(_e.set(0, yaw, 0, 'YXZ')), _one));
  _one.set(1, 1, 1);
}
