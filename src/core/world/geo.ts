import * as THREE from 'three';

export type P2 = readonly [number, number];
/** Where each kind of railing lives in the railing texture (v range): iron pickets, white balusters */
export const RAIL_BANDS = { picket: [0, 0.46], baluster: [0.54, 1] } as const;
export type P3 = readonly [number, number, number];

/**
 * Surface ids understood by the campus surface shader (see materials.ts). 0-11 are layers of the generated
 * texture array (surfaces.ts); the rest are drawn procedurally from the UVs.
 */
export const SURF = {
  PAINT: 0,
  PLASTER: 1,
  GRASS: 2,
  ASPHALT: 3,
  CONCRETE: 4,
  BRICK: 5,
  PAVER: 6,
  ROOF: 7,
  STONE: 8,
  LEAF: 9,
  EARTH: 10,
  RIBBED: 11,
  /** Recessed sliding windows. u = metres along the wall, v = 0..1 over the opening, seed = window id */
  WINDOW: 12,
  /** Rotunda curtain wall. u, v in metres */
  CURTAIN: 13,
  /** Photovoltaic strip. u = along the strip in metres, v = 0..1 across */
  SOLAR: 14,
  /** Complete neighbour facade drawn by the shader. u, v in metres from the wall's lower corner */
  FACADE: 15,
  /** Glows at night with the lamp colour */
  LAMP: 16,
  /** Painted metal / car bodies: smooth and slightly reflective */
  GLOSS: 17,
  /** Fish-scale cobbles of the APJ plaza. u, v in metres */
  FAN: 18,
  /** Anything inside the main block's lobby: lit by the room's own lamps, not by the sun. seed = its finish (`FINISH` in mainBlock/lobby.ts) */
  INDOOR: 19,
  /** Metal composite panels (the main block's maroon): smooth, with fine upright joints every `seed` units of u. seed 0 = no joints */
  PANEL: 20,
  /** The highway's own three (materials.ts, `road`): concrete slabs with their joints and tyre marks. u = off the carriageway's middle, v = along it */
  SLAB: 21,
  /** Black and white paint: seed 0 upright (kerbs), 1 slanted (barriers), 2 chequered (parapets), 3 slanted black and yellow. u = along, v = up */
  STRIPE: 22,
  /** A house front with everything on it: shutters, shops, windows, sunshades. u, v from its lower corner; seed = its number * 4 + what is below: 0 windows, 1 shops, 2 a showroom's glass, 3 a door */
  HOUSE: 23,
} as const;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export interface BoxFaces {
  top?: boolean;
  bottom?: boolean;
  /** +Z, -Z, +X, -X */
  front?: boolean;
  back?: boolean;
  right?: boolean;
  left?: boolean;
}

/** Signed area in the XZ plane; positive = counter-clockwise seen from above (+Y), with +Z pointing down the page */
export function polygonArea(pts: readonly P2[]): number {
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j][1] * pts[i][0] - pts[i][1] * pts[j][0];
  return s / 2;
}

export function pointInPolygon(x: number, z: number, pts: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

/** Accumulates geometry with position, normal, uv (metres), vertex colour and (surface id, seed) */
export class GeoBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private uvs: number[] = [];
  private col: number[] = [];
  private srf: number[] = [];
  private idx: number[] = [];
  private m = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private stack: THREE.Matrix4[] = [];
  private r = 1;
  private g = 1;
  private b = 1;
  private surf = 0;
  private seed = 0;

  get triangleCount(): number {
    return this.idx.length / 3;
  }

  /** Where vertex `i` came to stand */
  at(i: number): P3 {
    return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
  }
  get vertexCount(): number {
    return this.pos.length / 3;
  }

  /** Current material: surface id + colour (+ seed) for everything added next */
  mat(surf: number, hex: string, seed = 0): this {
    _c.set(hex);
    this.r = _c.r;
    this.g = _c.g;
    this.b = _c.b;
    this.surf = surf;
    this.seed = seed;
    return this;
  }

  push(x: number, y: number, z: number, rotY = 0, scale = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
        new THREE.Vector3(scale, scale, scale)
      )
    );
    this.nm.getNormalMatrix(this.m);
    return this;
  }

  pushMatrix(m: THREE.Matrix4): this {
    this.stack.push(this.m.clone());
    this.m.multiply(m);
    this.nm.getNormalMatrix(this.m);
    return this;
  }

  pop(): this {
    this.m.copy(this.stack.pop()!);
    this.nm.getNormalMatrix(this.m);
    return this;
  }

  vert(p: P3, n: P3, u: number, v: number): number {
    _p.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    _n.set(n[0], n[1], n[2]).applyMatrix3(this.nm).normalize();
    this.pos.push(_p.x, _p.y, _p.z);
    this.nor.push(_n.x, _n.y, _n.z);
    this.uvs.push(u, v);
    this.col.push(this.r, this.g, this.b);
    this.srf.push(this.surf, this.seed);
    return this.pos.length / 3 - 1;
  }

  tri(a: number, b: number, c: number): this {
    this.idx.push(a, b, c);
    return this;
  }

  /** Quad a-b-c-d, counter-clockwise seen from its front. UVs default to metres (or pass four corners) */
  quad(a: P3, b: P3, c: P3, d: P3, uv?: readonly [P2, P2, P2, P2], n?: readonly [P3, P3, P3, P3]): this {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const w = _a.length();
    const h = _b.length();
    const t = uv ?? ([[0, 0], [w, 0], [w, h], [0, h]] as const);
    _a.cross(_b);
    if (_a.lengthSq() < 1e-12) _a.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(_b);
    _a.normalize();
    const f: P3 = [_a.x, _a.y, _a.z];
    const i = this.vert(a, n ? n[0] : f, t[0][0], t[0][1]);
    this.vert(b, n ? n[1] : f, t[1][0], t[1][1]);
    this.vert(c, n ? n[2] : f, t[2][0], t[2][1]);
    this.vert(d, n ? n[3] : f, t[3][0], t[3][1]);
    return this.tri(i, i + 1, i + 2).tri(i, i + 2, i + 3);
  }

  /** The same quad with its corners darkened by `k` (1 = unshaded): soft contact shade baked in, at no extra triangle */
  quadShaded(a: P3, b: P3, c: P3, d: P3, k: readonly [number, number, number, number], uv?: readonly [P2, P2, P2, P2]): this {
    const at = this.pos.length / 3;
    this.quad(a, b, c, d, uv);
    k.forEach((f, i) => { for (let j = 0; j < 3; j++) this.col[(at + i) * 3 + j] *= f; });
    return this;
  }

  /** Everything `o` holds, added after what is here */
  append(o: GeoBuilder): this {
    const from = this.pos.length / 3;
    const add = (to: number[], more: readonly number[], shift = 0) => { for (const v of more) to.push(v + shift); };
    add(this.pos, o.pos);
    add(this.nor, o.nor);
    add(this.uvs, o.uvs);
    add(this.col, o.col);
    add(this.srf, o.srf);
    add(this.idx, o.idx, from);
    return this;
  }

  /** Box centred at (cx, cz) standing on y0. The bottom face is skipped unless asked for */
  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, faces: BoxFaces = {}): this {
    const { top = true, bottom = false, front = true, back = true, right = true, left = true } = faces;
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y1 = y0 + h;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    if (front) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (back) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (right) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (left) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return this;
  }

  /** Square bar between two points */
  bar(a: P3, b: P3, size: number, sides = 4): this {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    if (len < 1e-5) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len));
    this.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(a[0], a[1], a[2]), q, new THREE.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, size / 2, size / 2, len, sides, { top: false, flat: true, phase: Math.PI / 4 });
    return this.pop();
  }

  /** Flat polygon facing up at height y (any winding); `down` turns it over (a ceiling, a soffit). `uv`: another way to lay its texture than along x and z */
  poly(pts: readonly P2[], y: number, holes: ReadonlyArray<readonly P2[]> = [], down = false, uv: (x: number, z: number) => P2 = (x, z) => [x, -z]): this {
    const contour = pts.map(([x, z]) => new THREE.Vector2(x, -z));
    const holeV = holes.map((h) => h.map(([x, z]) => new THREE.Vector2(x, -z)));
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    holeV.forEach((h) => { if (!THREE.ShapeUtils.isClockWise(h)) h.reverse(); });
    const faces = THREE.ShapeUtils.triangulateShape(contour, holeV);
    const all = [contour, ...holeV].flat();
    const base = this.pos.length / 3;
    for (const p of all) this.vert([p.x, y, -p.y], [0, down ? -1 : 1, 0], ...uv(p.x, -p.y));
    for (const [a, b, c] of faces) down ? this.tri(base + a, base + c, base + b) : this.tri(base + a, base + b, base + c);
    return this;
  }

  /** Vertical walls around a polygon; `outward` false turns them inside out (courtyards, parapet backs) */
  walls(pts: readonly P2[], y0: number, y1: number, outward = true, closed = true, vOffset = 0): this {
    const ccw = polygonArea(pts) > 0;
    const ring = ccw === outward ? pts : [...pts].reverse();
    const n = closed ? ring.length : ring.length - 1;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]],
        [[s, vOffset], [s + len, vOffset], [s + len, vOffset + y1 - y0], [s, vOffset + y1 - y0]]);
      s += len;
    }
    return this;
  }

  prism(pts: readonly P2[], y0: number, y1: number): this {
    return this.walls(pts, y0, y1).poly(pts, y1);
  }

  /** Disc or ring sector facing up. Angles: x = cos, z = sin */
  ring(cx: number, cz: number, r0: number, r1: number, y: number, seg: number, a0 = 0, a1 = Math.PI * 2): this {
    const base = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = a0 + ((a1 - a0) * i) / seg;
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.vert([cx + c * r0, y, cz + s * r0], [0, 1, 0], a * r1, r0);
      this.vert([cx + c * r1, y, cz + s * r1], [0, 1, 0], a * r1, r1);
      if (i < seg) {
        const k = base + i * 2;
        if (r0 > 1e-4) this.tri(k, k + 2, k + 1);
        this.tri(k + 1, k + 2, k + 3);
      }
    }
    return this;
  }

  /** Cylinder / cone standing on y0 */
  cyl(
    cx: number, y0: number, cz: number, rBottom: number, rTop: number, h: number, seg: number,
    o: { top?: boolean; bottom?: boolean; inside?: boolean; flat?: boolean; a0?: number; a1?: number; phase?: number; vBase?: number } = {}
  ): this {
    const { top = true, bottom = false, inside = false, flat = false, phase = 0, vBase = 0 } = o;
    const a0 = (o.a0 ?? 0) + phase;
    const a1 = (o.a1 ?? Math.PI * 2) + phase;
    const rMax = Math.max(rBottom, rTop);
    const slope = (rBottom - rTop) / h;
    const sgn = inside ? -1 : 1;
    for (let i = 0; i < seg; i++) {
      const t0 = a0 + ((a1 - a0) * i) / seg;
      const t1 = a0 + ((a1 - a0) * (i + 1)) / seg;
      const tm = (t0 + t1) / 2;
      const p = (t: number, r: number, y: number): P3 => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
      const nn = (t: number): P3 => [Math.cos(flat ? tm : t) * sgn, slope * sgn, Math.sin(flat ? tm : t) * sgn];
      const [s, e] = inside ? [t0, t1] : [t1, t0]; // counter-clockwise from the visible side
      this.quad(p(s, rBottom, y0), p(e, rBottom, y0), p(e, rTop, y0 + h), p(s, rTop, y0 + h),
        [[-s * rMax, vBase], [-e * rMax, vBase], [-e * rMax, vBase + h], [-s * rMax, vBase + h]], [nn(s), nn(e), nn(e), nn(s)]);
    }
    if (top && rTop > 1e-4) this.ring(cx, cz, 0, rTop, y0 + h, seg, a0, a1);
    if (bottom) {
      const base = this.pos.length / 3;
      this.vert([cx, y0, cz], [0, -1, 0], 0, 0);
      for (let i = 0; i <= seg; i++) {
        const t = a0 + ((a1 - a0) * i) / seg;
        this.vert([cx + Math.cos(t) * rBottom, y0, cz + Math.sin(t) * rBottom], [0, -1, 0], Math.cos(t), Math.sin(t));
        if (i > 0) this.tri(base, base + i, base + i + 1);
      }
    }
    return this;
  }

  /** Surface of revolution from [radius, y] points, bottom to top, with smooth normals */
  lathe(cx: number, cz: number, profile: readonly P2[], seg: number, sx = 1, sz = 1): this {
    const normals = profile.map((_, i) => {
      const a = profile[Math.max(0, i - 1)];
      const b = profile[Math.min(profile.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as const;
    });
    const base = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      profile.forEach(([r, y], k) =>
        this.vert([cx + c * r * sx, y, cz + s * r * sz], [(normals[k][0] * c) / sx, normals[k][1], (normals[k][0] * s) / sz], -t * 2, y)
      );
    }
    const m = profile.length;
    for (let i = 0; i < seg; i++) for (let k = 0; k < m - 1; k++) {
      const a = base + i * m + k;
      const b = a + m;
      if (profile[k][0] > 1e-4) this.tri(a, a + 1, b);
      if (profile[k + 1][0] > 1e-4) this.tri(a + 1, b + 1, b);
    }
    return this;
  }

  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, seg = 8, rings = 5): this {
    const profile: P2[] = Array.from({ length: rings + 1 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.PI * i) / rings;
      return [Math.max(0, Math.cos(a) * rx), cy + Math.sin(a) * ry] as const;
    });
    return this.lathe(cx, cz, profile, seg, 1, rz / rx);
  }

  /** Flat strip along a polyline. v = metres along, u = metres across */
  ribbon(path: readonly P2[], width: number, y: number, offset = 0): this {
    const base = this.pos.length / 3;
    let s = 0;
    path.forEach(([x, z], i) => {
      const [px, pz] = path[Math.max(0, i - 1)];
      const [nx, nz] = path[Math.min(path.length - 1, i + 1)];
      const l = Math.hypot(nx - px, nz - pz) || 1;
      const rx = -(nz - pz) / l; // right-hand side of the direction of travel
      const rz = (nx - px) / l;
      if (i > 0) s += Math.hypot(x - px, z - pz);
      const o0 = offset - width / 2;
      const o1 = offset + width / 2;
      this.vert([x + rx * o0, y, z + rz * o0], [0, 1, 0], 0, s);
      this.vert([x + rx * o1, y, z + rz * o1], [0, 1, 0], width, s);
      if (i > 0) {
        const k = base + i * 2;
        this.tri(k - 2, k - 1, k + 1).tri(k - 2, k + 1, k);
      }
    });
    return this;
  }

  /** Extrude a low wall / kerb / hedge with a rectangular section along a polyline */
  wallAlong(path: readonly P2[], width: number, y0: number, h: number, closed = false): this {
    const pts = closed ? [...path, path[0]] : path;
    const off = (side: number): P2[] =>
      pts.map(([x, z], i) => {
        const p = closed && i === 0 ? pts[pts.length - 2] : pts[Math.max(0, i - 1)];
        const n = closed && i === pts.length - 1 ? pts[1] : pts[Math.min(pts.length - 1, i + 1)];
        const l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
        return [x - ((n[1] - p[1]) / l) * side, z + ((n[0] - p[0]) / l) * side] as const;
      });
    const L = off(-width / 2);
    const R = off(width / 2);
    const y1 = y0 + h;
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      const uv = (v: number): [P2, P2, P2, P2] => [[s, 0], [s + len, 0], [s + len, v], [s, v]];
      this.quad([R[i][0], y0, R[i][1]], [R[i + 1][0], y0, R[i + 1][1]], [R[i + 1][0], y1, R[i + 1][1]], [R[i][0], y1, R[i][1]], uv(h));
      this.quad([L[i + 1][0], y0, L[i + 1][1]], [L[i][0], y0, L[i][1]], [L[i][0], y1, L[i][1]], [L[i + 1][0], y1, L[i + 1][1]], uv(h));
      this.quad([R[i][0], y1, R[i][1]], [R[i + 1][0], y1, R[i + 1][1]], [L[i + 1][0], y1, L[i + 1][1]], [L[i][0], y1, L[i][1]], uv(width));
      s += len;
    }
    if (!closed) {
      const e = pts.length - 1;
      this.quad([L[0][0], y0, L[0][1]], [R[0][0], y0, R[0][1]], [R[0][0], y1, R[0][1]], [L[0][0], y1, L[0][1]]);
      this.quad([R[e][0], y0, R[e][1]], [L[e][0], y0, L[e][1]], [L[e][0], y1, L[e][1]], [R[e][0], y1, R[e][1]]);
    }
    return this;
  }

  /** Hipped roof over a rectangle */
  hipRoof(cx: number, y0: number, cz: number, w: number, d: number, h: number): this {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const ridge = Math.max(0, (w - d) / 2);
    const a: P3 = [cx - ridge, y0 + h, cz];
    const b: P3 = [cx + ridge, y0 + h, cz];
    this.quad([x0, y0, z1], [x1, y0, z1], b, a);
    this.quad([x1, y0, z0], [x0, y0, z0], a, b);
    this.quad([x1, y0, z1], [x1, y0, z0], b, b);
    this.quad([x0, y0, z0], [x0, y0, z1], a, a);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    const n = this.pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.srf, 2));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export type ColliderTag =
  | 'ground' | 'bounds' | 'building' | 'fence' | 'gate' | 'prop' | 'low' | 'auditorium' | 'car' | 'tree' | 'water'
  /** stops whoever is on foot; wheels go through (the way out onto the highway) */
  | 'feet';

/** One convex-footprint solid: an upright prism. Kept as data so layout checks can query it without triangles */
export interface Solid {
  tag: ColliderTag;
  pts: P2[];
  y0: number;
  y1: number;
}

/** Collects the solids that block the player. Every builder adds its colliders next to the geometry they match */
export class ColliderSet {
  readonly solids: Solid[] = [];

  prism(tag: ColliderTag, pts: readonly P2[], y0: number, y1: number): this {
    this.solids.push({ tag, pts: pts.map((p) => [p[0], p[1]] as const), y0, y1 });
    return this;
  }

  /** Box centred at (cx, cz), rotated like a three.js rotation.y */
  box(tag: ColliderTag, cx: number, cz: number, w: number, d: number, y0: number, y1: number, rotY = 0): this {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const p = (x: number, z: number): P2 => [cx + x * c + z * s, cz - x * s + z * c];
    return this.prism(tag, [p(-w / 2, -d / 2), p(-w / 2, d / 2), p(w / 2, d / 2), p(w / 2, -d / 2)], y0, y1);
  }

  cyl(tag: ColliderTag, cx: number, cz: number, r: number, y0: number, y1: number, seg = 10): this {
    const k = 1 / Math.cos(Math.PI / seg); // circumscribed, so the mesh never pokes out of its collider
    return this.prism(tag, Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * Math.PI * 2;
      return [cx + Math.cos(a) * r * k, cz + Math.sin(a) * r * k] as const;
    }), y0, y1);
  }

  /** Thick wall along a polyline, with square overlaps at the joints */
  path(tag: ColliderTag, path: readonly P2[], width: number, y0: number, y1: number): this {
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, z0] = path[i];
      const [x1, z1] = path[i + 1];
      this.box(tag, (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + width, width, y0, y1, Math.atan2(-(z1 - z0), x1 - x0));
    }
    return this;
  }

  blocked(x: number, y: number, z: number): Solid | null {
    for (const s of this.solids) if (s.tag !== 'ground' && y > s.y0 && y < s.y1 && pointInPolygon(x, z, s.pts)) return s;
    return null;
  }

  build(): THREE.BufferGeometry {
    const b = new GeoBuilder();
    for (const s of this.solids) {
      b.walls(s.pts, s.y0, s.y1).poly(s.pts, s.y1);
      if (s.y0 > 0.5) {
        b.walls(s.pts, s.y0, s.y0 + 0.01, false); // keeps beams closed enough for the capsule sweep
        b.poly(s.pts, s.y0); // and an underside, so a ray from below (Ground League's camera under the roof bridge) meets the deck
      }
    }
    const g = b.build();
    g.deleteAttribute('uv');
    g.deleteAttribute('color');
    g.deleteAttribute('surf');
    return g;
  }
}
