import * as THREE from 'three';

/** A vertex's bones and shares (up to four) */
export type Weights = ReadonlyArray<readonly [number, number]>;
/** A piece of the 1024 px atlas, y down */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const ATLAS = 1024;

export interface Vertex {
  x: number;
  y: number;
  z: number;
  /** 0..1 across and down the piece's rect */
  u: number;
  v: number;
  /** multiplies the texture: a grey for shade, a colour for a plain piece (linear) */
  tone: number | readonly [number, number, number];
  weights: Weights;
  /** another `partKind` than its grid's: the bare arm below a sleeve */
  kind?: number;
}

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** Rows of numbers keyed by their first one (either way up), read at `k` with straight lines between them */
export function table(rows: ReadonlyArray<readonly number[]>, k: number, col: number): number {
  const up = rows[rows.length - 1][0] > rows[0][0];
  const n = rows.length;
  if (up ? k <= rows[0][0] : k >= rows[0][0]) return rows[0][col];
  if (up ? k >= rows[n - 1][0] : k <= rows[n - 1][0]) return rows[n - 1][col];
  let i = 0;
  while (up ? rows[i + 1][0] < k : rows[i + 1][0] > k) i++;
  return lerp(rows[i][col], rows[i + 1][col], (k - rows[i][0]) / (rows[i + 1][0] - rows[i][0]));
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/**
 * One mesh out of many grids: every part of an avatar (a sleeve, a shoe, the hair) is a grid of rows and columns, closed round or open.
 * Normals are smooth within a part, the seam included; faces are turned outward from the part's own axis.
 */
export class Sculpt {
  readonly pos: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];
  readonly kind: number[] = [];
  readonly si: number[] = [];
  readonly sw: number[] = [];
  readonly index: number[] = [];
  /** a seam's second vertex shares the normal of its first */
  private readonly twin: number[] = [];

  private vertex(p: Vertex, rect: Rect, kind: number, twin = -1): number {
    const i = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    // a pixel inside the rect, so its neighbour never bleeds in along an edge (the head's strip runs the full width: no neighbour)
    const inset = rect.w < ATLAS ? 1.5 : 0;
    this.uv.push((rect.x + inset + p.u * (rect.w - inset * 2)) / ATLAS, 1 - (rect.y + inset + p.v * (rect.h - inset * 2)) / ATLAS);
    if (typeof p.tone === 'number') this.col.push(p.tone, p.tone, p.tone);
    else this.col.push(p.tone[0], p.tone[1], p.tone[2]);
    this.kind.push(p.kind ?? kind);
    let sum = 0;
    for (const [, w] of p.weights) sum += w;
    for (let k = 0; k < 4; k++) {
      this.si.push(p.weights[k]?.[0] ?? 0);
      this.sw.push(k < p.weights.length ? p.weights[k][1] / sum : 0);
    }
    this.twin.push(twin < 0 ? i : twin);
    return i;
  }

  /**
   * `rows` by `cols` cells from `at(row, column)`; `round` joins the last column to the first. `caps` closes the first and last row with a
   * fan (a round grid only). A row whose points all fall together (a pole) leaves no empty triangles behind
   */
  grid(rows: number, cols: number, round: boolean, rect: Rect, kind: number, at: (i: number, j: number) => Vertex, caps: readonly [boolean, boolean] = [false, false], facing?: THREE.Vector3): void {
    const start = this.pos.length / 3;
    const wide = cols + 1;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) this.vertex(at(i, j), rect, kind, round && j === cols ? start + i * wide : -1);
    const first = this.index.length;
    const P = this.pos;
    const read = (i: number, out: THREE.Vector3) => out.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    let out = 0;
    const mid = new THREE.Vector3();
    const tri = (a: number, b: number, c: number) => {
      read(a, _a);
      read(b, _b);
      read(c, _c);
      const cx = (_a.x + _b.x + _c.x) / 3 - mid.x;
      const cy = (_a.y + _b.y + _c.y) / 3 - mid.y;
      const cz = (_a.z + _b.z + _c.z) / 3 - mid.z;
      _b.sub(_a);
      _c.sub(_a);
      _b.cross(_c);
      if (_b.lengthSq() < 1e-16) return;
      out += facing ? _b.dot(facing) : _b.x * cx + _b.y * cy + _b.z * cz;
      this.index.push(a, b, c);
    };
    for (let i = 0; i < rows; i++) {
      mid.set(0, 0, 0);
      for (const r of [i, i + 1]) for (let j = 0; j < cols; j++) mid.add(read(start + r * wide + j, _a));
      mid.multiplyScalar(1 / (cols * 2));
      for (let j = 0; j < cols; j++) {
        const a = start + i * wide + j;
        tri(a, a + wide, a + 1);
        tri(a + 1, a + wide, a + wide + 1);
      }
    }
    if (out < 0) for (let t = first; t < this.index.length; t += 3) [this.index[t + 1], this.index[t + 2]] = [this.index[t + 2], this.index[t + 1]];
    caps.forEach((on, k) => {
      if (!on) return;
      const row = k === 0 ? 0 : rows;
      const next = k === 0 ? 1 : rows - 1;
      const centre = (r: number, o: THREE.Vector3) => {
        o.set(0, 0, 0);
        for (let j = 0; j < cols; j++) o.add(read(start + r * wide + j, _a));
        return o.multiplyScalar(1 / cols);
      };
      const c = centre(row, new THREE.Vector3());
      const axis = c.clone().sub(centre(next, new THREE.Vector3()));
      const edge = at(row, 0);
      const hub = this.vertex({ ...edge, x: c.x, y: c.y, z: c.z, u: 0.5 }, rect, kind);
      for (let j = 0; j < cols; j++) {
        const a = start + row * wide + j;
        read(hub, _a);
        read(a, _b).sub(_a);
        read(a + 1, _c).sub(_a);
        _b.cross(_c);
        if (_b.lengthSq() < 1e-16) continue;
        if (_b.dot(axis) > 0) this.index.push(hub, a, a + 1);
        else this.index.push(hub, a + 1, a);
      }
    });
  }

  /** A closed tube along rings: superellipses of half sizes `hw` along `a` and `hd` along `b` round `c`; column 0 sits at -`b` */
  tube(rings: ReadonlyArray<Ring>, seg: number, rect: Rect, kind: number, weights: (p: THREE.Vector3, ring: number) => Weights, tone: (ring: number, angle: number, p: THREE.Vector3) => Vertex['tone'], caps: readonly [boolean, boolean] = [false, false], flipU = false, strands = 0): void {
    const p = new THREE.Vector3();
    const n = rings.length - 1;
    this.grid(
      n, seg, true, rect, kind,
      (i, j) => {
        const r = rings[i];
        const t = -Math.PI / 2 + (j / seg) * Math.PI * 2;
        const e = 2 / (r.e ?? 2.2);
        const cs = Math.cos(t);
        const sn = Math.sin(t);
        p.copy(r.c).addScaledVector(r.a, r.hw * Math.sign(cs) * Math.abs(cs) ** e).addScaledVector(r.b, (sn < 0 && r.back !== undefined ? r.back : r.hd) * Math.sign(sn) * Math.abs(sn) ** e);
        // hair: the strip of strands, there and back again round the tube
        const turn = (j / seg) * strands;
        const u = strands ? 0.06 + 0.88 * Math.abs(1 - 2 * (turn - Math.floor(turn))) : j / seg;
        return { x: p.x, y: p.y, z: p.z, u: flipU ? 1 - u : u, v: r.v ?? i / n, tone: tone(i, t, p), weights: weights(p, i), kind: r.kind };
      },
      caps
    );
  }

  build(): THREE.BufferGeometry {
    const n = this.pos.length / 3;
    const nor = new Float32Array(n * 3);
    const P = this.pos;
    const I = this.index;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      const ux = P[b] - P[a];
      const uy = P[b + 1] - P[a + 1];
      const uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a];
      const vy = P[c + 1] - P[a + 1];
      const vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) {
        const o = this.twin[I[t + k]] * 3;
        nor[o] += x;
        nor[o + 1] += y;
        nor[o + 2] += z;
      }
    }
    for (let i = 0; i < n; i++) {
      const o = this.twin[i] * 3;
      if (this.twin[i] === i) {
        const l = Math.hypot(nor[o], nor[o + 1], nor[o + 2]) || 1;
        nor[o] /= l;
        nor[o + 1] /= l;
        nor[o + 2] /= l;
      }
    }
    for (let i = 0; i < n; i++) if (this.twin[i] !== i) for (let k = 0; k < 3; k++) nor[i * 3 + k] = nor[this.twin[i] * 3 + k];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('partKind', new THREE.Float32BufferAttribute(this.kind, 1));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.index);
    return g;
  }
}

export interface Ring {
  c: THREE.Vector3;
  /** unit axes of the ring's plane and the half sizes along them (`back`: along -b, when it differs) */
  a: THREE.Vector3;
  b: THREE.Vector3;
  hw: number;
  hd: number;
  back?: number;
  /** superellipse exponent (2 an ellipse, more a rounded box) */
  e?: number;
  /** where the ring sits down its rect, 0..1 */
  v?: number;
  /** another `partKind` than the tube's, for this ring */
  kind?: number;
}
