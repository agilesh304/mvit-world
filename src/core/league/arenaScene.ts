import * as THREE from 'three';
import { SHADOW_LAYER } from '../scene/shadowCasters';
import { shadowProxy } from '../world/campusScene';
import { createGroundShadeMaterial, createSurfaceMaterial } from '../world/materials';
import { getLeagueTexture } from '../world/textures';
import { buildArena, type ArenaGeometry } from './buildArena';

export interface ArenaSceneOptions {
  highDetail: boolean;
  shadows: boolean;
}

export interface ArenaScene {
  group: THREE.Group;
  geometry: ArenaGeometry;
  /** The glow's clock (crate smoke, pulses) */
  tick(seconds: number): void;
  dispose(): void;
}

/** Floodlight halos, beam pools and the crate's colour smoke: additive, unlit, no light objects (AGENTS.md) */
function createGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 corner;
      attribute vec3 tint;
      attribute vec4 params; // size, billboard, pulse phase (< 0: still), strength
      uniform float uTime;
      varying vec2 vCorner;
      varying vec3 vTint;
      void main() {
        float pulse = params.z < 0.0 ? 1.0 : 0.78 + 0.22 * sin(uTime * 2.3 + params.z);
        vCorner = corner;
        vTint = tint * params.w * pulse;
        vec3 p = position;
        if (params.z >= 0.0 && params.y > 0.5) p.y += sin(uTime * 1.4 + params.z) * 0.14;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        if (params.y > 0.5) mv.xy += corner * params.x;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vCorner;
      varying vec3 vTint;
      void main() {
        float a = 1.0 - smoothstep(0.0, 1.0, length(vCorner));
        gl_FragColor = vec4(vTint * a * a, 1.0);
      }`,
  });
}

/**
 * The arena as plain three.js objects (the campus's pattern: ArenaWorld mounts it, verify measures it). Four meshes in view, one in the
 * shadow pass. Geometry is cached per tier by buildArena; materials and GPU buffers are freed on dispose, and come back on the next match.
 */
export function createArenaScene({ highDetail, shadows }: ArenaSceneOptions): ArenaScene {
  const geometry = buildArena(highDetail);
  const group = new THREE.Group();
  group.name = 'arena';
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

  const solid = add('arena-solid', new THREE.Mesh(geometry.solid, own(createSurfaceMaterial(highDetail))));
  solid.receiveShadow = shadows;

  const atlas = getLeagueTexture();
  const printMaterial = own(new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0.16 }));
  const print = add('arena-print', new THREE.Mesh(geometry.print, printMaterial), 1);
  print.receiveShadow = shadows;

  add('arena-shade', new THREE.Mesh(geometry.shade, own(createGroundShadeMaterial())), 4);

  const glowMaterial = own(createGlowMaterial());
  const glow = add('arena-glow', new THREE.Mesh(geometry.glow, glowMaterial), 7);
  glow.frustumCulled = false; // billboards grow in the shader, past their bounding sphere

  // Only the solid mesh casts: nets and boards would cast as solid sheets
  const proxyGeometry = own(shadowProxy({ arena: geometry.solid }));
  const proxy = add('arena-shadow-proxy', new THREE.Mesh(proxyGeometry, own(new THREE.MeshBasicMaterial())));
  proxy.layers.set(SHADOW_LAYER);
  proxy.castShadow = shadows;
  proxy.visible = shadows;

  return {
    group,
    geometry,
    tick(seconds) {
      glowMaterial.uniforms.uTime.value = seconds;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      // GPU copies only: the cached buffers upload again on the next match
      for (const g of [geometry.solid, geometry.print, geometry.shade, geometry.glow]) g.dispose();
    },
  };
}
