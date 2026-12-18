import * as THREE from 'three';
import { RAIN } from './sheru';

/**
 * Make It Rain: Sheru Bhai's golden attendance passes and coupons, one instanced quad each, ONE draw call while a burst plays (hidden the
 * rest of the time). A pass is a small card with a darker printed band across it; both sides show. 3D, so it is in a selfie's photo.
 * Posed on the CPU by SheruLayer (a few dozen matrices for a few seconds).
 */
const PIECE = { w: 0.17, h: 0.095 } as const;
/** Mostly gold: passes in two golds and cream, a few crimson and green coupons */
const COLOURS = ['#f0c44c', '#f0c44c', '#f7df8c', '#f7df8c', '#f8efd2', '#c8323c', '#5fae6a', '#e8b23a'] as const;

function pieceGeometry(): THREE.BufferGeometry {
  const { w, h } = PIECE;
  const pos: number[] = [];
  const col: number[] = [];
  const quad = (x0: number, y0: number, x1: number, y1: number, z: number, c: number) => {
    pos.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z);
    for (let i = 0; i < 6; i++) col.push(c, c, c);
  };
  quad(-w / 2, -h / 2, w / 2, h / 2, 0, 1);
  // the printed band, a hair in front on both faces
  quad(-w / 2, -h * 0.12, w / 2, h * 0.16, 0.0015, 0.62);
  quad(w / 2, -h * 0.12, -w / 2, h * 0.16, -0.0015, 0.62);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function createRainMesh(): THREE.InstancedMesh {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color('#3b2b0a') });
  material.name = 'sheru-rain';
  const mesh = new THREE.InstancedMesh(pieceGeometry(), material, RAIN.count);
  const c = new THREE.Color();
  for (let i = 0; i < RAIN.count; i++) mesh.setColorAt(i, c.set(COLOURS[i % COLOURS.length]));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'sheru-rain';
  // it flies round the corner only while a burst plays: posed and shown by the layer, never culled by a stale sphere
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** A piece's own random numbers, 0..1, the same every burst */
export function pieceSeed(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
