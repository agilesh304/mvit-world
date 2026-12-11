import * as THREE from 'three';
import { PENS, type PenId, type PenSpec } from '../../data/pens';
import { GeoBuilder } from '../../world/geo';

const STEEL = '#c9cfd2';
const DARK = '#23282c';
const WHITE = '#f1efe8';

/** Lies along X with the tip at +X, centred like the body in physics.ts. `side` picks the ink of the left or the right player */
function addPen(b: GeoBuilder, spec: PenSpec, side: 0 | 1): void {
  const ink = spec.ink[side];
  const { half: H, radius: R } = spec;
  // Built upright, then laid down: up becomes +X
  b.pushMatrix(new THREE.Matrix4().makeRotationZ(-Math.PI / 2));
  /** Section from a to b, as shares of half the length */
  const part = (hex: string, from: number, to: number, r0: number, r1 = r0, seg = 10, ends = true) =>
    b.mat(0, hex).cyl(0, from * H, 0, r0 * R, r1 * R, (to - from) * H, seg, { top: ends, bottom: ends });
  const clip = (hex: string, from: number, to: number) => {
    b.mat(0, hex).box(0, from * H, R * 1.18, R * 0.5, (to - from) * H, R * 0.22, { bottom: true });
    b.box(0, to * H - R * 0.4, R * 1.0, R * 0.5, R * 0.4, R * 0.5, { bottom: true });
  };
  const build: Record<PenId, () => void> = {
    // Cap on, as in every pen fight
    ballpoint: () => {
      part(DARK, -1, -0.93, 0.78);
      part(WHITE, -0.93, 0.16, 0.88, 0.88, 6);
      part(ink, 0.12, 0.94, 1, 1.0);
      part(ink, 0.94, 1, 0.8, 0.55);
      clip(ink, 0.22, 0.9);
      part(ink, -0.9, -0.82, 0.96);
    },
    gel: () => {
      part(DARK, -1, -0.9, 0.5, 0.6);
      part(ink, -0.9, 0.3, 0.95);
      clip(STEEL, -0.86, -0.3);
      part(WHITE, 0.02, 0.1, 0.99);
      part(DARK, 0.3, 0.76, 1.0);
      for (let i = 0; i < 4; i++) part('#3a4147', 0.35 + i * 0.1, 0.39 + i * 0.1, 1.07);
      part(STEEL, 0.76, 1, 0.82, 0.16);
    },
    metal: () => {
      part(STEEL, -1, -0.86, 0.46);
      part(ink, -0.86, 0.62, 0.97, 1);
      part(DARK, -0.12, -0.06, 1.04);
      part(DARK, -0.02, 0.0, 1.04);
      clip(STEEL, -0.82, -0.2);
      part(STEEL, 0.62, 0.7, 1.05);
      part(ink, 0.7, 0.94, 0.95, 0.4);
      part(STEEL, 0.94, 1, 0.3, 0.14);
    },
    marker: () => {
      part(ink, -1, -0.9, 0.86);
      part(WHITE, -0.9, 0.24, 0.96, 0.96, 12);
      part(ink, -0.66, -0.06, 0.985, 0.985, 12, false);
      part(ink, 0.2, 0.96, 1, 0.98, 12);
      part(ink, 0.96, 1, 0.86, 0.7);
      clip(ink, 0.3, 0.86);
    },
  };
  build[spec.id]();
  b.pop();
}

function finish(b: GeoBuilder): THREE.BufferGeometry {
  const g = b.build();
  g.deleteAttribute('surf');
  g.deleteAttribute('uv');
  return g;
}

export function createPenGeometry(spec: PenSpec, side: 0 | 1): THREE.BufferGeometry {
  const b = new GeoBuilder();
  addPen(b, spec, side);
  return finish(b);
}

/** Three pens left on the bench between matches, as one mesh */
export function createRestingPens(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  for (const [i, side, x, z, turn] of [[0, 0, -0.34, 0.1, 0.5], [0, 1, 0.16, -0.14, 2.2], [3, 0, 0.42, 0.2, 1.1]] as const) {
    b.push(x, PENS[i].radius, z, turn);
    addPen(b, PENS[i], side);
    b.pop();
  }
  return finish(b);
}

let shared: THREE.MeshLambertMaterial | null = null;
export const penMaterial = (): THREE.MeshLambertMaterial => (shared ??= new THREE.MeshLambertMaterial({ vertexColors: true }));
