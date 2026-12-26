import * as THREE from 'three';
import { ColliderSet, GeoBuilder, RAIL_BANDS, pointInPolygon, type P2, type Solid } from '../geo';

/** Spatial chunks: each becomes one mesh (one draw call) and is frustum-culled on its own */
export type ChunkId = 'ground' | 'mainBlock' | 'lobby' | 'lobbyFloor' | 'courtyard' | 'apj' | 'auditorium' | 'canteen' | 'neighboursEast' | 'neighboursSouth' | 'neighboursNorth' | 'props' | 'vehicles';

/** Flat translucent shapes that ground objects on the terrain: building skirts and tree blobs */
export class ShadeBuilder {
  private pos: number[] = [];
  private shade: number[] = [];
  private idx: number[] = [];

  private v(x: number, y: number, z: number, s: number): number {
    this.pos.push(x, y, z);
    this.shade.push(s);
    return this.pos.length / 3 - 1;
  }

  /** Dark band hugging a wall footprint and fading outwards */
  skirt(pts: readonly P2[], width: number, strength: number, y = 0.07, closed = true): this {
    let area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += pts[j][1] * pts[i][0] - pts[i][1] * pts[j][0];
    const out = area > 0 ? 1 : -1;
    const n = pts.length;
    const normal = (i: number): P2 => {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(-(b[1] - a[1]) / l) * out, ((b[0] - a[0]) / l) * out];
    };
    const base = this.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const p = normal((i + n - 1) % n);
      const q = normal(i);
      const m: P2 = [p[0] + q[0], p[1] + q[1]];
      const l = Math.hypot(m[0], m[1]) || 1;
      const k = Math.min(1.8, 2 / Math.max(0.6, l)) / l; // mitre, capped at sharp corners
      this.v(pts[i][0], y, pts[i][1], strength);
      this.v(pts[i][0] + m[0] * k * width, y, pts[i][1] + m[1] * k * width, 0);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = base + i * 2;
      const b = base + ((i + 1) % n) * 2;
      if (out > 0) this.idx.push(a, a + 1, b + 1, a, b + 1, b);
      else this.idx.push(a, b + 1, a + 1, a, b, b + 1);
    }
    return this;
  }

  blob(x: number, z: number, r: number, strength: number, y = 0.075, seg = 8): this {
    const c = this.v(x, y, z, strength);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      this.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0);
    }
    for (let i = 0; i < seg; i++) this.idx.push(c, c + 1 + ((i + 1) % seg), c + 1 + i);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('shade', new THREE.Float32BufferAttribute(this.shade, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export class CampusContext {
  readonly chunks: Record<ChunkId, GeoBuilder> = {
    ground: new GeoBuilder(),
    mainBlock: new GeoBuilder(),
    lobby: new GeoBuilder(),
    lobbyFloor: new GeoBuilder(),
    courtyard: new GeoBuilder(),
    apj: new GeoBuilder(),
    auditorium: new GeoBuilder(),
    canteen: new GeoBuilder(),
    neighboursEast: new GeoBuilder(),
    neighboursSouth: new GeoBuilder(),
    neighboursNorth: new GeoBuilder(),
    props: new GeoBuilder(),
    vehicles: new GeoBuilder(),
  };
  /** Picket panels: uv.x in tiles of 8 pickets, uv.y 0..1 */
  readonly rails = new GeoBuilder();
  readonly colliders = new ColliderSet();
  /** Slim posts and truss legs: they stop the player, but the follow camera looks past them instead of jumping in front */
  readonly thin = new ColliderSet();
  readonly shade = new ShadeBuilder();
  /** Areas where nothing may grow: roads, plazas, courts. Foliage placement tests against these */
  readonly paved: Array<readonly P2[]> = [];
  /**
   * Paving and solids added after the trees of the campus were first rolled (the sports ground). The original groves are planted as if these were
   * not there, then the finished plan is filtered against them: adding a place no longer moves every tree on campus (foliage.ts)
   */
  readonly late = { paved: new Set<readonly P2[]>(), solids: new Set<Solid>() };
  /**
   * The other way round: blocks that are no longer there, but were when those trees were first rolled (south/shell.ts FORMER_BLOCKS). Only the early
   * site test still sees them, so taking a stand-in away moves no tree either
   */
  readonly gone: { paved: Array<readonly P2[]>; solids: Solid[] } = { paved: [], solids: [] };

  get solids(): Solid[] {
    return [...this.colliders.solids, ...this.thin.solids];
  }

  pave(...areas: Array<readonly P2[]>): this {
    this.paved.push(...areas);
    return this;
  }

  /** Build something as `late`: whatever it paves or makes solid is remembered there */
  later(build: () => void): this {
    const [p, c, t] = [this.paved.length, this.colliders.solids.length, this.thin.solids.length];
    build();
    for (const a of this.paved.slice(p)) this.late.paved.add(a);
    for (const s of [...this.colliders.solids.slice(c), ...this.thin.solids.slice(t)]) this.late.solids.add(s);
    return this;
  }

  /** Is (x, z) paved? With `early`, only what was paved before the late additions counts */
  isPaved(x: number, z: number, margin = 0, early = false): boolean {
    const t = margin * 0.7071;
    const probes: P2[] = margin
      ? [[x, z], [x + margin, z], [x - margin, z], [x, z + margin], [x, z - margin], [x + t, z + t], [x - t, z + t], [x + t, z - t], [x - t, z - t]]
      : [[x, z]];
    const covers = (area: readonly P2[]) => probes.some(([px, pz]) => pointInPolygon(px, pz, area));
    return this.paved.some((area) => !(early && this.late.paved.has(area)) && covers(area)) || (early && this.gone.paved.some(covers));
  }

  /** A cut-out band along a path: 8 iron pickets per tile of `pitch`, or 8 white balusters (pitch about 2.2 for one every 0.27) */
  railing(path: readonly P2[], y0: number, h: number, pitch = 0.95, band: keyof typeof RAIL_BANDS = 'picket'): this {
    const [v0, v1] = RAIL_BANDS[band];
    for (let i = 0; i < path.length - 1; i++) {
      const [a, b] = [path[i], path[i + 1]];
      const tiles = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / pitch));
      this.rails.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + h, b[1]], [a[0], y0 + h, a[1]], [[0, v0], [tiles, v0], [tiles, v1], [0, v1]]);
    }
    return this;
  }
}
