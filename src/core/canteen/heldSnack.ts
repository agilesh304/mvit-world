import * as THREE from 'three';
import { RigBuilder } from '../world/pattaniRig';
import type { SnackId } from './snacks';

/**
 * What a snack looks like in the hand: a tea glass, a tall juice glass, or something fried on a square of newspaper. Tiny shapes with vertex
 * colours, centred on the palm (the glass stands on it, the paper lies on it). One mesh for the player, its geometry swapped per snack:
 * one draw call while something is held, none otherwise. 1 unit = 1.2 m, so a cutting-chai glass is about 0.075 tall.
 */
const PAPER = '#e7e1d2';
const PRINT = '#b9b2a2';
const GLASS = '#dfe9ea';

function glass(b: RigBuilder, drink: string, tall: boolean, top = drink): void {
  const r = tall ? 0.03 : 0.025;
  const h = tall ? 0.105 : 0.07;
  const base = -0.03;
  // fluted lower part in the drink's colour, a clear band at the rim, the surface just below it
  b.add(new THREE.CylinderGeometry(r, r * 0.82, h * 0.8, 7, 1, true), 0, drink, 0, base + h * 0.4, 0);
  b.add(new THREE.CylinderGeometry(r * 1.03, r, h * 0.2, 7, 1, true), 0, GLASS, 0, base + h * 0.9, 0);
  b.add(new THREE.CircleGeometry(r * 0.97, 7).rotateX(-Math.PI / 2), 0, top, 0, base + h * 0.8, 0);
  b.add(new THREE.CircleGeometry(r * 0.82, 7).rotateX(Math.PI / 2), 0, GLASS, 0, base, 0);
}

function straw(b: RigBuilder, colour: string, h: number): void {
  b.box(0, colour, 0.008, h, -0.006, 0.006, 0.07, 0.006, { rz: -0.25 });
}

/** A square of newspaper on the palm, a little crumpled up at the corners */
function paper(b: RigBuilder): void {
  b.box(0, PAPER, 0, -0.004, 0.01, 0.1, 0.006, 0.085, { ry: 0.3 });
  b.box(0, PRINT, -0.02, -0.0005, 0.0, 0.045, 0.0015, 0.012, { ry: 0.3 });
  b.box(0, PRINT, 0.012, -0.0005, 0.03, 0.035, 0.0015, 0.01, { ry: 0.3 });
}

const BUILDERS: Record<SnackId, (b: RigBuilder) => void> = {
  tea: (b) => glass(b, '#a8693f', false, '#b98055'),
  'fresh-lime': (b) => {
    glass(b, '#d6e6a3', true);
    b.box(0, '#7fae3a', -0.022, 0.072, 0, 0.004, 0.03, 0.03, { rz: 0.4 }); // a wheel of lime on the rim
    straw(b, '#2f9a5a', 0.09);
  },
  'rose-milk': (b) => {
    glass(b, '#f0a3bd', true, '#f6c0d2');
    straw(b, '#ffffff', 0.09);
  },
  sugarcane: (b) => glass(b, '#c4bf63', true, '#ece6c4'),
  samosa: (b) => {
    paper(b);
    b.add(new THREE.ConeGeometry(0.042, 0.06, 3), 0, '#c98a3c', 0, 0.026, 0.008, { rx: 0.15, ry: 0.4 });
  },
  'medu-vada': (b) => {
    paper(b);
    b.add(new THREE.TorusGeometry(0.03, 0.014, 5, 9).rotateX(Math.PI / 2), 0, '#b9772f', 0, 0.012, 0.008);
  },
  'egg-puff': (b) => {
    paper(b);
    b.box(0, '#d9a24a', 0, 0.014, 0.008, 0.075, 0.024, 0.05, { ry: 0.25 });
    b.box(0, '#e8bf6e', 0, 0.027, 0.008, 0.068, 0.004, 0.044, { ry: 0.25 }); // flaky top
  },
  bajji: (b) => {
    paper(b);
    for (const [x, ry] of [[-0.014, 0.35], [0.016, 0.1]] as const) b.add(new THREE.CylinderGeometry(0.012, 0.014, 0.085, 6).rotateZ(Math.PI / 2), 0, '#c2862f', x, 0.012, 0.008 + x, { ry });
  },
  'plum-cake': (b) => {
    paper(b);
    b.box(0, '#5a2e22', 0, 0.018, 0.008, 0.06, 0.034, 0.04, { ry: 0.3 });
    b.box(0, '#3a1c16', 0.012, 0.036, 0.012, 0.012, 0.003, 0.01, { ry: 0.3 }); // a raisin on top
    b.box(0, '#7a4632', 0, 0.035, 0.008, 0.056, 0.002, 0.036, { ry: 0.3 });
  },
};

const cache = new Map<SnackId, THREE.BufferGeometry>();

export function heldSnackGeometry(id: SnackId): THREE.BufferGeometry {
  let g = cache.get(id);
  if (!g) {
    const b = new RigBuilder();
    BUILDERS[id](b);
    g = b.build();
    g.deleteAttribute('part');
    g.deleteAttribute('glow');
    g.computeBoundingSphere();
    cache.set(id, g);
  }
  return g;
}

let phone: THREE.BufferGeometry | null = null;
/**
 * Selfie Mode's phone, in the same mesh (its geometry swapped in while the phone is out, so it has no draw call of its own). Upright, about
 * 7.5 x 15.5 cm; its screen (+Z) faces the hero, the lens and the camera bump face out
 */
export function heldPhoneGeometry(): THREE.BufferGeometry {
  if (!phone) {
    const b = new RigBuilder();
    b.box(0, '#1d2024', 0, 0, 0, 0.062, 0.13, 0.009);
    b.box(0, '#3d4552', 0, 0, -0.0048, 0.056, 0.124, 0.0012);
    b.box(0, '#101214', 0.015, 0.042, -0.0062, 0.02, 0.03, 0.003);
    b.box(0, '#5f86b0', 0, 0.002, 0.0048, 0.055, 0.118, 0.0012);
    phone = b.build();
    phone.deleteAttribute('part');
    phone.deleteAttribute('glow');
    phone.computeBoundingSphere();
  }
  return phone;
}

export const isDrink = (id: SnackId): boolean => id === 'tea' || id === 'fresh-lime' || id === 'rose-milk' || id === 'sugarcane';

/** The player's hand mesh. Hidden until something is held */
export function createHeldSnackMesh(): THREE.Mesh {
  const mesh = new THREE.Mesh(heldSnackGeometry('tea'), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'held-snack';
  mesh.visible = false;
  mesh.frustumCulled = false; // it rides with the player, who is always in view
  return mesh;
}
