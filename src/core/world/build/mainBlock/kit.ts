import * as THREE from 'three';
import { GeoBuilder, type ColliderTag, type P2, type P3 } from '../../geo';
import type { CampusContext } from '../context';
import { LAYOUT, SITE } from './footprint';

const MAROON = '#7d231f';
/** The block's paint: matched by eye to the film (0:50) under the game's own sun. The JSON's codes for these were read off a diagram, and its yellow glows */
export const PAINT = {
  white: '#e9e9e5',
  grey: '#b3bac5',
  yellow: '#dcb558',
  maroon: MAROON,
  /** the same maroon, a shade browner: it lies flat under the whole sky, which would turn it crimson */
  canopy: '#712a23',
  glassDark: '#1f2b33',
  glassReflective: '#44708f',
  screed: LAYOUT.palette.roofScreed,
  pergola: LAYOUT.palette.pergolaWhite,
  steel: '#c9ced3',
  dark: '#15181b',
} as const;
/** Plaster that has stood through monsoons (`seed` of SURF.PLASTER): 1 with this block's ledges across it, 2 without */
export const WEATHER = { ledges: 1, plain: 2 } as const;
/** Polished granite outdoors (`seed` of SURF.GLOSS) */
export const GRANITE = 1;

/**
 * How early a repeated part is dropped with distance. 0: always there while the block has its walls (ledges, beams, posts); 1: small, but it
 * reads from across the courtyard (pergola slats); 2: only close up (balcony rails, brackets)
 */
export type Tier = 0 | 1 | 2;
export interface BlockPart {
  matrix: THREE.Matrix4;
  colour: string;
  tier: Tier;
}

const UP = new THREE.Vector3(0, 1, 0);

/**
 * What the modules build with. Everything is written in metres of the measured plan; the ONE parent transform (`SITE`) sits at the bottom of
 * the matrix stack and nothing else scales. `core` and `fine` end up in one mesh (one draw call), the fine triangles last, so distance can
 * leave them out by drawing a shorter range (mainBlockLOD.ts). `parts` are unit boxes for the one instanced mesh of repeated pieces
 */
export class BlockKit {
  readonly core: GeoBuilder;
  readonly fine = new GeoBuilder();
  readonly parts: BlockPart[] = [];
  private m: THREE.Matrix4;
  private readonly stack: THREE.Matrix4[] = [];

  constructor(readonly ctx: CampusContext) {
    this.core = ctx.chunks.mainBlock;
    const s = SITE.scale;
    this.m = new THREE.Matrix4().compose(new THREE.Vector3(SITE.x, 0, SITE.z), new THREE.Quaternion().setFromAxisAngle(UP, -SITE.turn), new THREE.Vector3(s, s, s));
    for (const g of [this.core, this.fine]) g.pushMatrix(this.m);
  }

  close(): void {
    this.core.pop();
    this.fine.pop();
  }

  /** Runs `draw` in a frame standing at (x, y, z), turned like a three.js rotation.y */
  at(x: number, y: number, z: number, turn: number, draw: () => void): void {
    this.stack.push(this.m);
    this.m = this.m.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    for (const g of [this.core, this.fine]) g.push(x, y, z, turn);
    draw();
    for (const g of [this.core, this.fine]) g.pop();
    this.m = this.stack.pop()!;
  }

  /** A wall's frame: local +x from a to e (left to right as you look at it), +z out of the wall, origin at a */
  onWall(a: P2, e: P2, draw: (length: number) => void): void {
    const [dx, dz] = [e[0] - a[0], e[1] - a[1]];
    this.at(a[0], 0, a[1], Math.atan2(-dz, dx), () => draw(Math.hypot(dx, dz)));
  }

  /** A repeated box, centred at (cx, cz) and standing on y0 */
  box(tier: Tier, colour: string, cx: number, y0: number, cz: number, w: number, h: number, d: number): void {
    const local = new THREE.Matrix4().makeScale(w, h, d).setPosition(cx, y0 + h / 2, cz);
    this.parts.push({ matrix: this.m.clone().multiply(local), colour, tier });
  }

  /** A repeated beam or rail from a to b (its centre line), `w` across and `h` high */
  bar(tier: Tier, colour: string, a: P3, b: P3, w: number, h = w): void {
    const x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const l = x.length();
    if (l < 1e-4) return;
    x.divideScalar(l);
    const z = new THREE.Vector3().crossVectors(x, Math.abs(x.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    const local = new THREE.Matrix4().makeBasis(x.multiplyScalar(l), y.multiplyScalar(h), z.multiplyScalar(w)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.parts.push({ matrix: this.m.clone().multiply(local), colour, tier });
  }

  /** A solid upright prism in the frame of the moment. `thin`: the player stops at it, the follow camera looks past it */
  solid(tag: ColliderTag, pts: readonly P2[], y0: number, y1: number, thin = false): void {
    const v = new THREE.Vector3();
    const flat = pts.map(([x, z]): P2 => {
      v.set(x, 0, z).applyMatrix4(this.m);
      return [v.x, v.z];
    });
    const base = this.m.elements[13];
    (thin ? this.ctx.thin : this.ctx.colliders).prism(tag, flat, base + y0 * SITE.scale, base + y1 * SITE.scale);
  }

  /** The same for a box centred at (cx, cz) */
  solidBox(tag: ColliderTag, cx: number, cz: number, w: number, d: number, y0: number, y1: number, thin = false): void {
    this.solid(tag, [[cx - w / 2, cz - d / 2], [cx - w / 2, cz + d / 2], [cx + w / 2, cz + d / 2], [cx + w / 2, cz - d / 2]], y0, y1, thin);
  }
}

/** The block's one parent transform for a builder of its own: from here on, metres of the plan, `lift` metres over the ground. Close it with `pop()` */
export const pushSite = (b: GeoBuilder, lift = 0): GeoBuilder => b.push(SITE.x, lift * SITE.scale, SITE.z, -SITE.turn, SITE.scale);

/** Vertical quads through an open line, left to right as seen from outside. `centre`: a round line, shaded smooth about that point */
export function sheet(b: GeoBuilder, line: readonly P2[], y0: number, y1: number, o: { centre?: P2; v?: readonly [number, number]; pitch?: number; u0?: number } = {}): number {
  const [v0, v1] = o.v ?? [y0, y1];
  let u = o.u0 ?? 0;
  const radial = (p: P2): P3 => {
    const [cx, cz] = o.centre!;
    const l = Math.hypot(p[0] - cx, p[1] - cz) || 1;
    return [(p[0] - cx) / l, 0, (p[1] - cz) / l];
  };
  for (let i = 0; i < line.length - 1; i++) {
    const [a, c] = [line[i], line[i + 1]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 1e-3) continue;
    // whole panes to a length when a pitch is asked for
    const run = o.pitch ? Math.max(1, Math.round(l / o.pitch)) * o.pitch : l;
    const n = o.centre ? ([radial(a), radial(c), radial(c), radial(a)] as const) : undefined;
    b.quad([a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], [[u, v0], [u + run, v0], [u + run, v1], [u, v1]], n);
    u += run;
  }
  return u;
}

/** Horizontal strip between two lines with the same number of points: the top of a band, or its underside */
export function shelf(b: GeoBuilder, inner: readonly P2[], outer: readonly P2[], y: number, up: boolean): void {
  for (let i = 0; i < inner.length - 1; i++) {
    const [a, c, d, e] = [inner[i], inner[i + 1], outer[i + 1], outer[i]];
    if (up) b.quad([e[0], y, e[1]], [d[0], y, d[1]], [c[0], y, c[1]], [a[0], y, a[1]]);
    else b.quad([a[0], y, a[1]], [c[0], y, c[1]], [d[0], y, d[1]], [e[0], y, e[1]]);
  }
}
