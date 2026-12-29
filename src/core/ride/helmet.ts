import * as THREE from 'three';
import { GeoBuilder, type P2, type P3 } from '../world/geo';
import { SHINE_PARS, shineUniforms } from './shine';


/**
 * The helmet that goes with the motorbike: nobody rides it without one. Made round a head whose neck is at the origin and whose face looks to +Z: an open one,
 * white with a blue band over it, a black edge round the face, a small peak, and before the face a curved visor of smoked glass one sees the rider through
 * (nothing of it crosses the mouth or the eyes). On the player it hangs from the head's own bone (AvatarKit.tsx); on the other students it is one more thing of the
 * mounts' mesh (world/mountMesh.ts), without the glass, so it costs no draw call
 */
const C = { y: 0.142, z: 0.002, w: 0.128, h: 0.15, d: 0.146 } as const;
/** Where the head's bone is on the machine, in its frame, the OG's and the figures' (measured off their own poses, verify-highway.checks.ts) */
export const HEAD_ON_MOTO = { og: { y: 1.371, z: 0.07 }, figure: { y: 1.39, z: 0.016 } } as const;

/** The face's opening: this far round to either side, from under the jaw up to the brow (radians); its corners are round */
const FACE = { wide: 1.12, brow: 0.5, foot: -0.92 } as const;
const on = (t: number, a: number, k = 1): P3 => [Math.sin(t) * C.w * Math.cos(a) * k, C.y + Math.sin(a) * C.h * k, C.z + Math.cos(t) * C.d * Math.cos(a) * k];
const out = (p: P3, way = 1): P3 => {
  const n: P3 = [p[0] / C.w ** 2, (p[1] - C.y) / C.h ** 2, (p[2] - C.z) / C.d ** 2];
  const l = Math.hypot(...n) / way;
  return [n[0] / l, n[1] / l, n[2] / l];
};
/** Where the shell begins, `t` round from the face: at the nape and the cheeks low, over the face at the brow */
const edgeAt = (t: number): number => {
  const past = Math.abs(t) / FACE.wide;
  if (past >= 1) return FACE.foot + 0.16 * Math.min(1, (Math.abs(t) - FACE.wide) / 1.2);
  // a rounded corner: level over the eyes, then quickly down
  return FACE.foot + (FACE.brow - FACE.foot) * Math.pow(1 - Math.pow(past, 7), 0.5);
};
/** A sheet over the head between two edges, seen from outside (`way` 1) or inside */
function sheet(b: GeoBuilder, ts: readonly number[], low: (t: number) => number, high: (t: number) => number, rows: number, k: number, way: 1 | -1): void {
  const base = b.vertexCount;
  for (const t of ts) for (let i = 0; i <= rows; i++) {
    const p = on(t, low(t) + ((high(t) - low(t)) * i) / rows, k);
    b.vert(p, out(p, way), 0, 0);
  }
  const m = rows + 1;
  for (let j = 0; j + 1 < ts.length; j++) for (let i = 0; i < rows; i++) {
    const a = base + j * m + i;
    if (way > 0) b.tri(a, a + m, a + m + 1).tri(a, a + m + 1, a + 1);
    else b.tri(a, a + m + 1, a + m).tri(a, a + 1, a + m + 1);
  }
}
const CROWN = Math.PI / 2 - 0.001;

/** `rich` false (Fast): fewer corners */
export function helmet(b: GeoBuilder, rich = true): void {
  // columns round it, closer together at the corners of the opening
  const half = rich ? [0, 0.3, 0.6, 0.85, 0.98, 1.05, 1.1, 1.12, 1.35, 1.65, 2.0, 2.4, 2.8, Math.PI] : [0, 0.5, 0.95, 1.12, 1.6, 2.3, Math.PI];
  const ts = [...half.slice(1).reverse().map((t) => -t), ...half];
  b.mat(0, '#f0eee7');
  sheet(b, ts, edgeAt, () => CROWN, rich ? 9 : 5, 1, 1);
  // its lining, seen past the cheeks
  b.mat(0, '#25272b');
  sheet(b, ts, edgeAt, () => 1.1, rich ? 3 : 2, 0.955, -1);
  // the band over the crown
  b.mat(0, '#1e479c');
  for (const side of [0, Math.PI]) {
    const w = rich ? [-0.3, 0, 0.3] : [-0.3, 0.3];
    sheet(b, w.map((t) => side + t), () => (side ? -0.1 : 0.62), () => CROWN - 0.06, rich ? 7 : 4, 1.016, 1);
  }
  // the edge all round, black rubber
  b.mat(0, '#1b1d20');
  const rim = (t: number, d: number, k: number): P3 => on(t, edgeAt(t) + d, k);
  for (let j = 0; j + 1 < ts.length; j++) {
    const [t, u] = [ts[j], ts[j + 1]];
    b.quad(rim(t, 0, 0.95), rim(u, 0, 0.95), rim(u, 0, 1.02), rim(t, 0, 1.02));
    b.quad(rim(t, 0, 1.02), rim(u, 0, 1.02), rim(u, 0.055, 1.02), rim(t, 0.055, 1.02));
  }
  // a small peak over the brow, and the studs the glass turns on
  const peak: P2[] = [-0.95, -0.5, 0, 0.5, 0.95].map((t) => [t, 0.036 * Math.cos(t * 1.5) + 0.004]);
  for (let j = 0; j + 1 < peak.length; j++) {
    const at = (i: number, far: boolean): P3 => {
      const p = on(peak[i][0], 0.56, 1.01);
      const l = Math.hypot(p[0], p[2]);
      return far ? [p[0] * (1 + peak[i][1] / l), p[1] + 0.004, p[2] * (1 + peak[i][1] / l)] : p;
    };
    b.quad(at(j, false), at(j, true), at(j + 1, true), at(j + 1, false)).quad(at(j + 1, false), at(j + 1, true), at(j, true), at(j, false));
  }
  for (const s of [1, -1]) b.ellipsoid(s * 0.127, C.y + 0.03, C.z + 0.02, 0.008, 0.016, 0.016, rich ? 10 : 6, 4);
}
/** The visor: a bubble of glass before the face, from the brow to the chin */
function glass(b: GeoBuilder): void {
  const ts = Array.from({ length: 17 }, (_, i) => -1.24 + (i / 16) * 2.48);
  const low = (t: number) => -0.62 + 0.42 * Math.pow(Math.abs(t) / 1.24, 3);
  b.mat(0, '#26333d');
  // (its inside is not drawn: one never looks out through it from there)
  sheet(b, ts, low, () => 0.52, 6, 1.075, 1);
}

let made: THREE.BufferGeometry | null = null;
export function helmetMesh(): THREE.Mesh {
  if (!made) {
    const b = new GeoBuilder();
    helmet(b);
    const solid = b.vertexCount;
    glass(b);
    made = b.build();
    // how much one sees of each: the shell all, the glass a third (it is drawn last, over the face)
    const rgb = made.attributes.color;
    const rgba = new Float32Array(rgb.count * 4);
    for (let i = 0; i < rgb.count; i++) rgba.set([rgb.getX(i), rgb.getY(i), rgb.getZ(i), i < solid ? 1 : 0.34], i * 4);
    made.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    made.deleteAttribute('uv');
    made.deleteAttribute('surf');
  }
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, emissive: '#ffffff', emissiveIntensity: 0 });
  // the sky's bounce, as on the machine under it; the glass and the lacquer have the sky in them
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shineUniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHINE_PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.1;
        {
          vec3 toEye = normalize(vViewPosition);
          vec4 shine = shineOf(normal, toEye);
          float edge = shineEdge(normal, toEye);
          float pane = step(diffuseColor.a, 0.9);
          totalEmissiveRadiance += shine.rgb * mix(0.03 + 0.25 * edge, 0.16 + 0.6 * edge, pane) + vec3(1.0, 0.95, 0.85) * shine.w * mix(0.5, 1.6, pane);
          diffuseColor.a = min(1.0, diffuseColor.a + pane * (edge * 0.45 + shine.w * 0.5));
        }`);
  };
  material.customProgramCacheKey = () => 'helmet';
  const mesh = new THREE.Mesh(made, material);
  mesh.name = 'player-helmet';
  mesh.frustumCulled = false;
  mesh.visible = false;
  // over the face behind it
  mesh.renderOrder = 1;
  return mesh;
}
