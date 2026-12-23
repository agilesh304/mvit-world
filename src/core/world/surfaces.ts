import * as THREE from 'three';
import { detectTouchDevice } from '../perf/quality';
import { LOBBY_MAP_SIZE, bakeLobby } from './build/mainBlock/lobbyLight';
import { registerDataTexture } from './textures';

/**
 * Procedural surface library, computed on the CPU (no canvas, no downloads), so Android can purge GPU memory
 * without losing pixels: refreshAllProceduralTextures() simply re-uploads the arrays.
 *
 * Layers 0-11 match SURF 0-11 in geo.ts; the rest are the polished things of the main block's lobby and porch (`STONES`). RGB is a tint
 * around 0.5 (multiplied by the vertex colour x2), alpha is height for bump and gloss.
 */
export const SURFACE_LAYERS = 15;
/** Terrazzo, speckled granite, varnished wood with an upright grain: the layers no SURF id of its own stands for */
export const STONES = { terrazzo: 12, granite: 13, wood: 14 } as const;
/** Metres covered by one tile of each layer */
export const SURFACE_TILE_METRES = [4, 7, 6, 5, 4, 2.4, 3.2, 3, 2.2, 1.5, 8, 1.6, 1.2, 1.1, 1.3];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable fractal value noise in 0..1 */
function fbm(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    if (n > size / 2) break;
    const lat = new Float32Array(n * n);
    for (let i = 0; i < lat.length; i++) lat[i] = hash(i % n, (i / n) | 0, seed + o * 17);
    const step = n / size;
    for (let y = 0; y < size; y++) {
      const fy = y * step;
      const y0 = fy | 0;
      let ty = fy - y0;
      ty = ty * ty * (3 - 2 * ty);
      const ra = y0 * n;
      const rb = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = x * step;
        const x0 = fx | 0;
        let tx = fx - x0;
        tx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % n;
        const a = lat[ra + x0];
        const b = lat[ra + x1];
        const c = lat[rb + x0];
        const d = lat[rb + x1];
        out[y * size + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
    }
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

type Texel = [r: number, g: number, b: number, h: number];

/** Running-bond / grid masonry: returns joint mask (1 on the unit, 0 in the joint) and the unit's random value */
function masonry(u: number, v: number, cols: number, rows: number, joint: number, stagger: number, seed: number): [number, number, number] {
  const r = Math.floor(v * rows);
  const fu = u * cols + (r % 2) * stagger;
  const c = ((Math.floor(fu) % cols) + cols) % cols;
  const eu = Math.min(fu - Math.floor(fu), 1 - (fu - Math.floor(fu))) / cols;
  const ev = Math.min(v * rows - r, 1 - (v * rows - r)) / rows;
  const e = Math.min(eu, ev);
  return [smooth(joint * 0.35, joint, e), hash(c, r, seed), hash(c, r, seed + 7)];
}

export function buildSurfaceArrayData(size: number): Uint8Array {
  const data = new Uint8Array(size * size * 4 * SURFACE_LAYERS);
  const nA = fbm(size, 4, 6, 11); // broad, cloudy
  const nB = fbm(size, 16, 5, 29); // medium grain
  const nC = fbm(size, 64, 3, 53); // fine grain
  const at = (n: Float32Array, x: number, y: number) => n[(((y % size) + size) % size) * size + (((x % size) + size) % size)];
  const texel: Texel = [0.5, 0.5, 0.5, 0.5];
  /** `k` random numbers for every cell of an n x n grid, looked up instead of hashed nine times a pixel */
  const grid = (n: number, k: number, seed: number) => {
    const t = new Float32Array(n * n * k);
    for (let i = 0; i < n * n; i++) for (let c = 0; c < k; c++) t[i * k + c] = hash(i % n, (i / n) | 0, seed + c);
    return { n, t };
  };
  const chips = [{ ...grid(104, 6, 71), most: 0.44 }, { ...grid(44, 6, 81), most: 0.5 }];
  const crystals = [{ ...grid(150, 3, 91), w: 0.45 }, { ...grid(64, 3, 95), w: 0.55 }];

  const layers: Array<(u: number, v: number, x: number, y: number, o: Texel) => void> = [
    // 0 paint: almost flat
    (_u, _v, x, y, o) => {
      const l = 0.5 + (at(nA, x, y) - 0.5) * 0.07 + (at(nC, x, y) - 0.5) * 0.04;
      o[0] = o[1] = o[2] = l;
      o[3] = 0.5 + (at(nC, x, y) - 0.5) * 0.2;
    },
    // 1 plaster: trowel mottling and faint vertical rain streaks (v is up the wall)
    (_u, _v, x, y, o) => {
      const streak = at(nB, x * 3, (y / 10) | 0);
      const dirt = smooth(0.56, 0.86, streak) * smooth(0.4, 0.75, at(nA, x, y)) * 0.09;
      const l = 0.5 + (at(nA, x, y) - 0.5) * 0.08 + (at(nC, x, y) - 0.5) * 0.035;
      o[0] = l - dirt;
      o[1] = l - dirt * 1.02;
      o[2] = l - dirt * 1.18;
      o[3] = 0.5 + (at(nB, x, y) - 0.5) * 0.35 + (at(nC, x, y) - 0.5) * 0.25;
    },
    // 2 grass: clumps, dry tips, dark soil gaps
    (_u, _v, x, y, o) => {
      const blade = at(nC, x * 2, (y * 0.5) | 0) * 0.5 + at(nC, (x * 0.5) | 0, y * 2) * 0.5;
      const clump = at(nB, x, y);
      const dry = smooth(0.55, 0.8, at(nA, x + 91, y + 37));
      const l = 0.5 + (blade - 0.5) * 0.42 + (clump - 0.5) * 0.34;
      o[0] = l + dry * 0.07;
      o[1] = l + 0.012 + dry * 0.02;
      o[2] = l - 0.02 - dry * 0.05;
      o[3] = l;
    },
    // 3 asphalt: aggregate, patched areas, hairline cracks
    (_u, _v, x, y, o) => {
      const g = hash(x, y, 3);
      const crack = 1 - smooth(0.0, 0.018, Math.abs(at(nA, x, y) - 0.5)) * 1;
      const l = 0.5 + (g - 0.5) * 0.2 + (at(nA, x + 40, y) - 0.5) * 0.18 - crack * 0.1 * smooth(0.45, 0.7, at(nB, x, y));
      o[0] = l + 0.008;
      o[1] = l;
      o[2] = l - 0.008;
      o[3] = 0.4 + g * 0.35 - crack * 0.25;
    },
    // 4 concrete slabs, 2 m joints
    (u, v, x, y, o) => {
      const [m, r] = masonry(u, v, 2, 2, 0.006, 0, 5);
      const l = 0.5 + (r - 0.5) * 0.07 + (at(nA, x, y) - 0.5) * 0.14 + (at(nC, x, y) - 0.5) * 0.08;
      const k = mix(0.62, 1, m);
      o[0] = l * k + 0.006;
      o[1] = l * k;
      o[2] = l * k - 0.008;
      o[3] = mix(0.15, 0.6 + (at(nC, x, y) - 0.5) * 0.3, m);
    },
    // 5 brick paver, running bond 30 x 15 cm
    (u, v, x, y, o) => {
      const [m, r, r2] = masonry(u, v, 8, 16, 0.006, 0.5, 13);
      const l = 0.5 + (r - 0.5) * 0.2 + (at(nC, x, y) - 0.5) * 0.14 + (at(nA, x, y) - 0.5) * 0.1;
      const k = mix(0.7, 1, m);
      o[0] = (l + 0.012) * k;
      o[1] = (l + (r2 - 0.5) * 0.04) * k;
      o[2] = (l - (r2 - 0.5) * 0.04) * k;
      o[3] = mix(0.12, 0.62 + (r - 0.5) * 0.16, m);
    },
    // 6 sandstone paver, 40 x 20 cm, softer joints
    (u, v, x, y, o) => {
      const [m, r, r2] = masonry(u, v, 8, 16, 0.005, 0.5, 23);
      const l = 0.5 + (r - 0.5) * 0.13 + (at(nC, x, y) - 0.5) * 0.1 + (at(nB, x, y) - 0.5) * 0.08;
      const k = mix(0.8, 1, m);
      o[0] = (l + (r2 - 0.5) * 0.03) * k;
      o[1] = l * k;
      o[2] = (l - (r2 - 0.5) * 0.04) * k;
      o[3] = mix(0.2, 0.6 + (r - 0.5) * 0.12, m);
    },
    // 7 clay roof tile, 30 cm squares, monsoon staining
    (u, v, x, y, o) => {
      const [m, r, r2] = masonry(u, v, 10, 10, 0.005, 0, 31);
      const moss = smooth(0.52, 0.78, at(nA, x, y));
      const l = 0.5 + (r - 0.5) * 0.16 + (at(nC, x, y) - 0.5) * 0.12 - moss * 0.11;
      const k = mix(0.78, 1, m);
      o[0] = l * k;
      o[1] = (l + (r2 - 0.5) * 0.03 + moss * 0.015) * k;
      o[2] = (l + moss * 0.02) * k;
      o[3] = mix(0.2, 0.55, m);
    },
    // 8 stacked slate: thin, irregular ledges
    (u, v, x, y, o) => {
      const warp = v + (at(nB, x, y) - 0.5) * 0.012;
      const rows = 28;
      const row = ((Math.floor(warp * rows) % rows) + rows) % rows;
      const cols = 4 + Math.floor(hash(row, 1, 41) * 3);
      const fu = u * cols + hash(row, 2, 41);
      const cell = ((Math.floor(fu) % cols) + cols) % cols;
      const fv = warp * rows - Math.floor(warp * rows);
      const fx = fu - Math.floor(fu);
      const r = hash(cell, row, 43);
      const edge = smooth(0, 0.22, Math.min(fv, 1 - fv)) * smooth(0, 0.02, Math.min(fx, 1 - fx));
      const l = (0.36 + r * 0.3 + (at(nC, x, y) - 0.5) * 0.16) * mix(0.45, 1, edge);
      const warm = (hash(cell, row, 47) - 0.4) * 0.07;
      o[0] = l + warm;
      o[1] = l + warm * 0.3;
      o[2] = l - warm * 0.3;
      o[3] = edge * (0.35 + r * 0.6);
    },
    // 9 clipped hedge leaves
    (u, v, x, y, o) => {
      const n = 14;
      let best = 0;
      let tone = 0.5;
      const cu = Math.floor(u * n);
      const cv = Math.floor(v * n);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const gx = ((cu + i) % n + n) % n;
        const gy = ((cv + j) % n + n) % n;
        const dx = u * n - (cu + i + hash(gx, gy, 61));
        const dy = v * n - (cv + j + hash(gx, gy, 62));
        const a = hash(gx, gy, 63) * 6.283;
        const ax = (dx * Math.cos(a) + dy * Math.sin(a)) / 0.85;
        const ay = (-dx * Math.sin(a) + dy * Math.cos(a)) / 0.45;
        const d = clamp01(1 - ax * ax - ay * ay) * (0.55 + 0.45 * hash(gx, gy, 64));
        if (d > best) {
          best = d;
          tone = hash(gx, gy, 65);
        }
      }
      const l = 0.22 + smooth(0, 0.5, best) * 0.3 + (tone - 0.5) * 0.14 * best + (at(nC, x, y) - 0.5) * 0.08;
      o[0] = l + (tone - 0.5) * 0.06;
      o[1] = l + 0.015;
      o[2] = l - 0.02;
      o[3] = best;
    },
    // 10 packed earth / sand with tyre-worn patches and pebbles
    (_u, _v, x, y, o) => {
      const peb = smooth(0.72, 0.8, at(nC, x, y));
      const l = 0.5 + (at(nA, x, y) - 0.5) * 0.3 + (at(nB, x, y) - 0.5) * 0.12 + (at(nC, x, y) - 0.5) * 0.12 + peb * 0.05;
      o[0] = l + 0.008;
      o[1] = l;
      o[2] = l - 0.012;
      o[3] = 0.4 + (at(nB, x, y) - 0.5) * 0.4 + peb * 0.3;
    },
    // 11 corrugated sheet: ribs across u, weathering along v
    (u, _v, x, y, o) => {
      const rib = 0.5 - 0.5 * Math.cos(u * 8 * Math.PI * 2);
      const stain = smooth(0.5, 0.8, at(nB, x * 2, (y / 6) | 0));
      const l = 0.36 + rib * 0.17 - stain * 0.05 + (at(nA, x, y) - 0.5) * 0.05;
      o[0] = l + 0.005;
      o[1] = l + stain * 0.006;
      o[2] = l - stain * 0.04;
      o[3] = rib;
    },
    // 12 terrazzo: marble chips of two sizes in a pale cement, ground flat; alpha is how well each takes the polish
    (u, v, x, y, o) => {
      const cement = 0.5 + (at(nB, x, y) - 0.5) * 0.07 + (at(nC, x, y) - 0.5) * 0.07;
      o[0] = cement + 0.006;
      o[1] = cement;
      o[2] = cement - 0.012;
      o[3] = 0.62 + (at(nC, x, y) - 0.5) * 0.3;
      for (const { n, t: g, most } of chips) {
        const cu = Math.floor(u * n);
        const cv = Math.floor(v * n);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const k0 = (((cv + j + n) % n) * n + ((cu + i + n) % n)) * 6;
          const size = g[k0] * most;
          if (size < most * 0.36) continue;
          const dx = u * n - (cu + i + 0.3 + 0.4 * g[k0 + 1]);
          const dy = v * n - (cv + j + 0.3 + 0.4 * g[k0 + 2]);
          if (dx * dx + dy * dy > size * size) continue;
          const c = Math.cos(g[k0 + 3] * 6.283);
          const d = Math.sin(g[k0 + 3] * 6.283);
          const p = dx * c + dy * d;
          const q = (dy * c - dx * d) * (1.2 + 0.8 * g[k0 + 4]);
          // broken stone, not a pebble: three straight edges cut the ellipse
          const e = Math.max(Math.sqrt(p * p + q * q), p * 0.6 + q * 0.95, -p * 0.9 + q * 0.35) / size;
          if (e > 1) continue;
          const k = clamp01((1 - e) * size * 9);
          const t = g[k0 + 5];
          const [cr, cg, cb] = t < 0.4 ? [0.57, 0.56, 0.545] : t < 0.62 ? [0.46, 0.45, 0.44] : t < 0.8 ? [0.53, 0.485, 0.43] : t < 0.93 ? [0.41, 0.395, 0.385] : [0.33, 0.315, 0.305];
          o[0] = mix(o[0], cr, k);
          o[1] = mix(o[1], cg, k);
          o[2] = mix(o[2], cb, k);
          o[3] = mix(o[3], 0.94, k);
        }
      }
    },
    // 13 polished granite: crystals of three kinds packed edge to edge, in cloudy drifts
    (u, v, x, y, o) => {
      let l = 0;
      let warm = 0;
      for (const { n, t: g, w } of crystals) {
        const cu = Math.floor(u * n);
        const cv = Math.floor(v * n);
        let best = 9;
        let t = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const k0 = (((cv + j + n) % n) * n + ((cu + i + n) % n)) * 3;
          const dx = u * n - (cu + i + g[k0]);
          const dy = v * n - (cv + j + g[k0 + 1]);
          const d = dx * dx + dy * dy;
          if (d < best) {
            best = d;
            t = g[k0 + 2];
          }
        }
        // black mica, brown feldspar, pinkish quartz
        l += w * (t < 0.3 ? 0.2 : t < 0.78 ? 0.52 : 0.8);
        warm += w * (t < 0.3 ? 0 : t < 0.78 ? 0.05 : 0.02);
      }
      l = mix(0.5, l, 0.8) * (0.72 + 0.56 * at(nA, x, y)) + (at(nC, x, y) - 0.5) * 0.08;
      o[0] = l + warm;
      o[1] = l;
      o[2] = l - warm * 0.8;
      o[3] = 0.5 + (l - 0.5) * 0.5;
    },
    // 14 varnished wood: long upright grain with darker growth lines, v along it
    (_u, _v, x, y, o) => {
      const bend = (at(nA, x, (y / 3) | 0) - 0.5) * 26;
      const line = at(nB, Math.round(x * 2 + bend), (y / 14) | 0);
      const pore = at(nC, x * 3, (y / 12) | 0);
      const dark = smooth(0.52, 0.72, line);
      const l = 0.53 + (at(nA, x * 2, (y / 5) | 0) - 0.5) * 0.16 - dark * 0.13 + (pore - 0.5) * 0.14;
      o[0] = l + 0.01;
      o[1] = l - dark * 0.02;
      o[2] = l - 0.012 - dark * 0.03;
      o[3] = 0.6 - dark * 0.2;
    },
  ];

  let k = 0;
  for (const draw of layers) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      draw(x / size, y / size, x, y, texel);
      data[k++] = clamp01(texel[0]) * 255;
      data[k++] = clamp01(texel[1]) * 255;
      data[k++] = clamp01(texel[2]) * 255;
      data[k++] = clamp01(texel[3]) * 255;
    }
  }
  return data;
}

const arrays = new Map<number, THREE.DataArrayTexture>();

/** `size` is 512 on desktop and 256 on phones / Low-Spec (21 MB vs 5 MB of GPU memory with mipmaps) */
export function getSurfaceArray(size: 512 | 256): THREE.DataArrayTexture {
  let tex = arrays.get(size);
  if (!tex) {
    tex = new THREE.DataArrayTexture(buildSurfaceArrayData(size), size, size, SURFACE_LAYERS);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = size === 512 && !detectTouchDevice() ? 4 : 2; // a road along the view costs a fetch a step: two on any phone
    tex.needsUpdate = true;
    arrays.set(size, tex);
    registerDataTexture(tex);
  }
  return tex;
}

/** The lobby's light seen from above (mainBlock/lobbyLight.ts): half a megabyte, one level, the same on both settings */
let lobbyMap: THREE.DataTexture | null = null;
export function getLobbyMap(): THREE.DataTexture {
  if (!lobbyMap) {
    lobbyMap = dataTexture(bakeLobby(), LOBBY_MAP_SIZE, LOBBY_MAP_SIZE * 2, false);
    lobbyMap.minFilter = THREE.LinearFilter;
    lobbyMap.generateMipmaps = false;
  }
  return lobbyMap;
}

/** Small tileable noise for clouds and water (R, G, B, A = four independent fields) */
let noiseTex: THREE.DataTexture | null = null;
export function getNoiseTexture(): THREE.DataTexture {
  if (!noiseTex) {
    const size = 128;
    const fields = [fbm(size, 4, 5, 71), fbm(size, 8, 4, 73), fbm(size, 16, 3, 79), fbm(size, 4, 3, 83)];
    const d = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = clamp01((fields[c][i] - 0.5) * 1.5 + 0.5) * 255;
    noiseTex = dataTexture(d, size, size, true);
  }
  return noiseTex;
}

function dataTexture(d: Uint8Array, w: number, h: number, repeat: boolean): THREE.DataTexture {
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  registerDataTexture(t);
  return t;
}

/** Draws soft-edged leaves into an RGBA buffer: RGB = leaf tone, A = coverage */
function stampLeaf(d: Uint8Array, w: number, h: number, cx: number, cy: number, len: number, wid: number, ang: number, tone: number) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const R = Math.ceil(len);
  for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(h - 1, cy + R); y++)
    for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(w - 1, cx + R); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = (dx * c + dy * s) / len; // -1..1 along the leaf
      const v = (-dx * s + dy * c) / (wid * (1 - 0.35 * u));
      const e = 1 - u * u - v * v;
      if (e <= 0) continue;
      const a = clamp01(e * len * 0.35);
      const k = (y * w + x) * 4;
      const l = clamp01(tone + (0.5 - Math.abs(v)) * 0.12 - (Math.abs(v) < 0.1 ? 0.05 : 0) + u * 0.06) * 255;
      d[k] = d[k] * (1 - a) + l * a;
      d[k + 1] = d[k + 1] * (1 - a) + l * a;
      d[k + 2] = d[k + 2] * (1 - a) + l * a * 0.94;
      d[k + 3] = Math.max(d[k + 3], a * 255);
    }
}

/**
 * Foliage atlas, 2 x 1: left half is a round cluster of broad leaves (tree canopies, shrubs), right half is one
 * palm frond with its stem along v.
 */
let foliageTex: THREE.DataTexture | null = null;
export function getFoliageAtlas(): THREE.DataTexture {
  if (foliageTex) return foliageTex;
  const s = 256;
  const w = s * 2;
  const d = new Uint8Array(w * s * 4);
  for (let i = 0; i < w * s; i++) {
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 96; // neutral colour under the transparent texels, so mips do not darken
  }
  let n = 0;
  const rnd = () => hash(++n, 5, 97);
  // Broad-leaf cluster: outer leaves first, brighter ones on top
  for (let layer = 0; layer < 3; layer++) {
    const count = [210, 190, 120][layer];
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * s * [0.42, 0.37, 0.28][layer];
      const len = s * (0.034 + rnd() * 0.022);
      stampLeaf(d, w, s, s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, len, len * 0.46, a + (rnd() - 0.5) * 1.9, 0.3 + layer * 0.12 + rnd() * 0.12);
    }
  }
  // Coconut frond: leaflets sweeping forward off a central stem
  const cx = s * 1.5;
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    const y = s * (0.03 + t * 0.93);
    const reach = s * (0.16 + 0.32 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.16)));
    for (const side of [-1, 1]) {
      const ang = Math.PI / 2 - side * (1.05 - t * 0.55);
      stampLeaf(d, w, s, cx + side * Math.abs(Math.cos(ang)) * reach * 0.5, y + Math.sin(ang) * reach * 0.5, reach * 0.52, s * 0.014, ang, 0.34 + rnd() * 0.16);
    }
  }
  for (let y = 4; y < s - 10; y++) for (let x = -3; x <= 3; x++) {
    const k = (y * w + Math.round(cx) + x) * 4;
    d[k] = 150; d[k + 1] = 146; d[k + 2] = 96; d[k + 3] = 255;
  }
  foliageTex = dataTexture(d, w, s, false);
  return foliageTex;
}

/**
 * Railing cut-outs, alpha only, 8 to a tile. Lower band (v 0..0.46): wrought-iron pickets with a rail near each end and spear tips.
 * Upper band (v 0.54..1): vase-shaped white balusters between a foot rail and a hand rail. The gap keeps the mip levels apart
 */
let railTex: THREE.DataTexture | null = null;
export function getRailingTexture(): THREE.DataTexture {
  if (railTex) return railTex;
  const w = 256;
  const h = 256;
  const cell = w / 8;
  const d = new Uint8Array(w * h * 4);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  /** half the width of a baluster, in cells, at height s (0 foot .. 1 head) */
  const vase = (s: number) =>
    s < 0.08 ? 0.2
    : s < 0.2 ? lerp(0.2, 0.085, (s - 0.08) / 0.12)
    : s < 0.55 ? 0.085 + 0.14 * Math.sin((Math.PI * (s - 0.2)) / 0.35)
    : s < 0.8 ? lerp(0.085, 0.07, (s - 0.55) / 0.25)
    : s < 0.88 ? lerp(0.07, 0.15, (s - 0.8) / 0.08)
    : 0.19;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    const v = (y + 0.5) / h;
    const cu = (((x + 0.5) / cell) % 1);
    let on = false;
    if (v <= 0.46) {
      const t = v / 0.46;
      const bar = Math.abs(cu - 0.469) < 0.1375;
      const rail = (t > 0.0625 && t < 0.156) || (t > 0.797 && t < 0.89);
      const tip = t >= 0.89 && Math.abs(cu - 0.469) > (1 - t) * 1.8;
      on = (bar && !tip) || rail;
    } else if (v >= 0.54) {
      const t = (v - 0.54) / 0.46;
      on = t < 0.05 || t > 0.95 || Math.abs(cu - 0.5) < vase((t - 0.05) / 0.9);
    }
    d[k] = d[k + 1] = d[k + 2] = 255;
    d[k + 3] = on ? 255 : 0;
  }
  railTex = dataTexture(d, w, h, true);
  railTex.wrapT = THREE.ClampToEdgeWrapping;
  return railTex;
}
