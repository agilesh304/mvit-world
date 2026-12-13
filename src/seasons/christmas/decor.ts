import * as THREE from 'three';
import { GeoBuilder, SURF, type P3 } from '../../core/world/geo';
import { FRAME, FRAME_ANGLES, GIFTS, GIFT_RADIUS, LANTERNS, TREE, framePost, sagAt, strandEnds, type LanternSite } from './site';

const BOUGH = ['#1d5a35', '#22663c', '#1a5230'];
const BAUBLES = ['#c22349', '#e8b33a', '#2f6fb3', '#d9dde2', '#c22349', '#2f9b6a'];
const WIRE = '#1b1d1f';

/**
 * A paper star lantern: five papered points front and back round a shallow hub, tassels under the two lower points. The paper is the
 * lamp surface, so it glows after dark with the street lights; the bulb inside is a halo in lights.ts.
 */
export function paperStar(b: GeoBuilder, [x, y, z]: P3, rotationY: number, R: number, [c0, c1]: readonly [string, string], depth = 0.26): void {
  const r = R * 0.43;
  b.push(x, y, z, rotationY);
  const rim = Array.from({ length: 10 }, (_, i): P3 => {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r : R;
    return [Math.cos(a) * d, Math.sin(a) * d, 0];
  });
  const hub = (s: number): P3 => [0, 0, s * depth * R];
  for (let p = 0; p < 5; p++) {
    b.mat(SURF.LAMP, p % 2 ? c1 : c0);
    const tip = rim[p * 2];
    const before = rim[(p * 2 + 9) % 10];
    const after = rim[(p * 2 + 1) % 10];
    b.quad(hub(1), before, tip, after).quad(hub(-1), after, tip, before);
  }
  // tassels from the two lower points
  b.mat(SURF.LAMP, c1);
  for (const p of [2, 3]) {
    const [tx, ty] = rim[p * 2];
    b.bar([tx, ty, 0], [tx * 1.02, ty - R * 0.7, 0], R * 0.05, 3);
  }
  b.pop();
}

/** Five-pointed gold star, two crossed so it reads from every side */
function topStar(b: GeoBuilder, x: number, y: number, z: number): void {
  for (const turn of [0, Math.PI / 2]) paperStar(b, [x, y, z], turn, 0.44, ['#ffd25a', '#ffe08a'], 0.18);
}

/**
 * Everything solid of the Pondicherry Christmas in one geometry, one draw call with the campus surface material:
 * the Starlight Tree with its baubles, gifts and gold star, the dark wires of the light canopy over APJ Space, and the paper stars at the
 * Main Gate, the Small Canteen and the Buddha Courtyard. About 6k triangles.
 */
export function createDecorGeometry(): THREE.BufferGeometry {
  const b = new GeoBuilder();
  const { x, z, base } = TREE;

  // ---- The tree: trunk, six tiers of boughs, each with a soft underside so it never looks hollow from below
  b.mat(SURF.PAINT, '#5b3b24').bar([x, base, z], [x, TREE.tiers[1].y, z], 0.24, 6);
  TREE.tiers.forEach((t, i) => {
    b.mat(SURF.LEAF, BOUGH[i % 3], i);
    b.lathe(x, z, [[0.14, t.y + 0.22], [t.r, t.y], [t.r * 0.86, t.y + 0.1], [t.r * 0.42, t.y + t.h * 0.55], [0, t.y + t.h]], 14);
  });
  // Baubles hang at the lower edge of every tier
  TREE.tiers.forEach((t, i) => {
    const n = 7 - Math.floor(i / 2);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 0.61;
      const rr = t.r * 0.93;
      const s = 0.075 + (i < 2 ? 0.02 : 0);
      b.mat(SURF.GLOSS, BAUBLES[(k + i) % BAUBLES.length]).ellipsoid(x + Math.cos(a) * rr, t.y - s * 0.6, z + Math.sin(a) * rr, s, s, s, 6, 4);
    }
  });
  topStar(b, x, TREE.starY, z);

  // ---- Gifts on the pedestal, under the lowest boughs
  for (const g of GIFTS) {
    const gx = x + Math.cos(g.a) * GIFT_RADIUS;
    const gz = z + Math.sin(g.a) * GIFT_RADIUS;
    b.push(gx, base, gz, -g.a);
    b.mat(SURF.PAINT, g.colour).box(0, 0, 0, g.w, g.h, g.w);
    b.mat(SURF.PAINT, g.ribbon).box(0, 0, 0, g.w + 0.012, g.h + 0.012, 0.05).box(0, 0, 0, 0.05, g.h + 0.012, g.w + 0.012);
    b.pop();
  }

  // ---- The canopy wires: star to every beam, a wire along every beam, and the spiral cords round the posts
  b.mat(SURF.PAINT, WIRE);
  for (const ends of strandEnds()) {
    const SEG = 10;
    for (let i = 0; i < SEG; i++) b.bar(sagAt(ends, i / SEG), sagAt(ends, (i + 1) / SEG), 0.016, 3);
  }
  for (const a of FRAME_ANGLES) {
    for (const r of [FRAME.inner, FRAME.outer]) {
      const [px, pz] = framePost(r, a);
      const TURNS = 4;
      const STEPS = 24;
      let prev: P3 | null = null;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const ang = t * TURNS * Math.PI * 2 + a;
        const p: P3 = [px + Math.cos(ang) * (FRAME.tube / 2 + 0.018), FRAME.foot + 0.12 + t * (FRAME.beam - FRAME.foot - 0.2), pz + Math.sin(ang) * (FRAME.tube / 2 + 0.018)];
        if (prev) b.bar(prev, p, 0.012, 3);
        prev = p;
      }
    }
  }

  // ---- Paper stars round the campus, each on its cord or its trestle
  for (const l of LANTERNS) lantern(b, l);

  return b.build();
}

function lantern(b: GeoBuilder, l: LanternSite): void {
  const [x, y, z] = l.at;
  paperStar(b, l.at, l.rotationY, l.r, l.colours);
  if (l.hook !== undefined) b.mat(SURF.PAINT, '#e9dfc8').bar([x, y + l.r, z], [x, l.hook, z], 0.012, 3);
  else if (l.id === 'courtyard') {
    // the trestle the half-made star stood on (teaser/star.ts), now with a finished star
    b.push(x, 0.06, z, l.rotationY);
    b.mat(SURF.PAINT, '#7b5836');
    for (const s of [-1, 1]) b.bar([s * 0.5, 0, 0.12], [s * 0.1, 1.62, -0.1], 0.06, 3);
    b.bar([0, 0, -0.6], [0, 1.6, -0.12], 0.06, 3).bar([-0.4, 0.52, 0.06], [0.4, 0.52, 0.06], 0.05, 3);
    b.pop();
  } else {
    // a short stand on the signboard
    b.mat(SURF.PAINT, '#2a2d30').bar([x, y - l.r * 1.15, z], [x, y - l.r * 0.3, z], 0.03, 4);
  }
}
