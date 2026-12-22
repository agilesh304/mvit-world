import { SURF, type GeoBuilder, type P2, type P3 } from '../../core/world/geo';

/**
 * The kolams, drawn as flat geometry instead of a picture: crisp from a step away and from the drone, no texture and no draw call of their own.
 * Every part lies a hair over the one under it (`LAYER`) and is drawn after it (base, white, colour, detail), so nothing flickers; the whole
 * stack stays under two centimetres over the bricks, so shoes and the soft shadow under them (0.02 over the soles) lie on it, not in it.
 */
export const LAYER = 0.0021;
const UP: P3 = [0, 1, 0];
export const KOLAM_INK = {
  /** kaavi: the red ochre wash a festival kolam is drawn on */
  kaavi: '#8a3527',
  white: '#fffaf0',
  magenta: '#e2307a',
  pink: '#ff9cc4',
  orange: '#f58418',
  yellow: '#ffcf33',
  green: '#2f9a45',
  leaf: '#8ed05a',
  blue: '#1f7fd1',
  sky: '#8fd6ff',
} as const;

/** A line `w` wide on the ground, along `pts`; `closed` joins its end to its start */
export function stroke(b: GeoBuilder, pts: readonly P2[], w: number, y: number, closed = false): void {
  const n = pts.length;
  const last = closed ? n : n - 1;
  let from: [number, number] | null = null;
  for (let i = 0; i <= last; i++) {
    const p = pts[i % n];
    const before = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const after = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const l = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const rx = (-(after[1] - before[1]) / l) * (w / 2);
    const rz = ((after[0] - before[0]) / l) * (w / 2);
    const at: [number, number] = [b.vert([p[0] - rx, y, p[1] - rz], UP, 0, i * w), b.vert([p[0] + rx, y, p[1] + rz], UP, w, i * w)];
    if (from) b.tri(from[0], from[1], at[1]).tri(from[0], at[1], at[0]);
    from = at;
  }
}
/** A filled round dot */
const dot = (b: GeoBuilder, x: number, z: number, r: number, y: number, seg = 10) => b.ring(x, z, 0, r, y, seg);

/** A petal or a leaf pointing out along bearing `a`, from `r0` to `r1`, `h` wide either side: round towards the middle, pointed at the tip */
export function petal(a: number, r0: number, r1: number, h: number, steps: number): P2[] {
  const side = (s: 1 | -1, i: number): P2 => {
    const t = i / steps;
    const along = r0 + (r1 - r0) * t;
    const out = s * h * Math.sin(Math.PI * Math.pow(t, 0.72));
    return [Math.cos(a) * along - Math.sin(a) * out, Math.sin(a) * along + Math.cos(a) * out];
  };
  const up = Array.from({ length: steps + 1 }, (_, i) => side(1, i));
  const back = Array.from({ length: steps - 1 }, (_, i) => side(-1, steps - 1 - i));
  return [...up, ...back];
}

/** The big festival kolam, `R` across its half: lotus and mango leaves on red ochre, a sikku chain round the photo spot, the sun in the middle */
export function bigKolam(b: GeoBuilder, x: number, z: number, R: number, y: number, fine: boolean): void {
  const K = KOLAM_INK;
  const steps = fine ? 9 : 6;
  const [L1, L2, L3, L4] = [1, 2, 3, 4].map((k) => y + k * LAYER);
  b.push(x, 0, z);
  const fill = (hex: string) => b.mat(SURF.PAINT, hex);
  fill(K.kaavi).ring(0, 0, 0, R, y, fine ? 72 : 44);
  // the rim: a white line, then beads of flower powder between two of them
  fill(K.white).ring(0, 0, R * 0.965, R, L1, fine ? 72 : 44);
  b.ring(0, 0, R * 0.83, R * 0.848, L1, fine ? 72 : 44);
  const beads = 32;
  for (let i = 0; i < beads; i++) {
    const a = ((i + 0.5) / beads) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a) * R * 0.906, Math.sin(a) * R * 0.906];
    dot(b.mat(SURF.PAINT, K.white), cx, cz, R * 0.043, L1, fine ? 10 : 7);
    dot(b.mat(SURF.PAINT, [K.yellow, K.magenta, K.sky, K.orange][i % 4]), cx, cz, R * 0.029, L2, fine ? 10 : 7);
  }
  // eight lotus petals, eight mango leaves between them
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const g = a + Math.PI / N;
    fill(K.white).poly(petal(g, R * 0.46, R * 0.822, R * 0.088, steps), L1);
    fill(K.green).poly(petal(g, R * 0.485, R * 0.795, R * 0.064, steps), L2);
    fill(K.leaf).poly(petal(g, R * 0.53, R * 0.735, R * 0.026, steps), L3);
    fill(K.white).poly(petal(a, R * 0.42, R * 0.828, R * 0.158, steps), L1 + LAYER * 0.45);
    fill(i % 2 ? K.orange : K.magenta).poly(petal(a, R * 0.445, R * 0.797, R * 0.131, steps), L2 + LAYER * 0.45);
    fill(i % 2 ? K.yellow : K.pink).poly(petal(a, R * 0.5, R * 0.715, R * 0.066, steps), L3 + LAYER * 0.45);
    dot(fill(K.white), Math.cos(a) * R * 0.555, Math.sin(a) * R * 0.555, R * 0.018, L4 + LAYER * 0.45, 7);
  }
  // the sikku chain: two waves that cross and close round every pulli
  const loops = 16;
  const per = fine ? 8 : 5;
  for (const s of [1, -1])
    stroke(
      fill(K.white),
      Array.from({ length: loops * per }, (_, i): P2 => {
        const a = (i / (loops * per)) * Math.PI * 2;
        const r = R * (0.414 + s * 0.036 * Math.sin((a * loops) / 2));
        return [Math.cos(a) * r, Math.sin(a) * r];
      }),
      R * 0.0125,
      L1,
      true
    );
  for (let i = 0; i < loops; i++) {
    const a = ((i + 0.5) / loops) * Math.PI * 2;
    dot(fill(K.yellow), Math.cos(a) * R * 0.414, Math.sin(a) * R * 0.414, R * 0.0135, L2, 7);
  }
  // Surya in the middle: sixteen rays, a golden face, a red pottu
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const long = i % 2 === 0;
    fill(K.white).poly(petal(a, R * 0.1, R * (long ? 0.33 : 0.27), R * 0.034, 4), L1);
    fill(long ? K.orange : K.yellow).poly(petal(a, R * 0.11, R * (long ? 0.305 : 0.247), R * 0.022, 4), L2);
  }
  dot(fill(K.white), 0, 0, R * 0.135, L3, 20);
  dot(fill(K.yellow), 0, 0, R * 0.115, L4, 20);
  dot(fill('#c8202f'), 0, 0, R * 0.032, L4 + LAYER, 10);
  b.pop();
}

/**
 * The way a sikku kolam's line runs round one pulli: `joined` says which of its four sides (east, south, west, north) lead on to a neighbour.
 * Towards a joined side the line heads for its middle at 45 degrees and crosses there; round the others it keeps a circle. Each piece runs from
 * one joined side to the next, so the pieces of neighbouring pullis meet end to end
 */
export function sikkuPieces(joined: readonly boolean[], steps: number): P2[][] {
  const open = joined.flatMap((j, i) => (j ? [i] : []));
  const radius = (a: number): number => {
    let off = Math.PI;
    for (const i of open) off = Math.min(off, Math.abs(Math.atan2(Math.sin(a - (i * Math.PI) / 2), Math.cos(a - (i * Math.PI) / 2))));
    return off < Math.PI / 4 ? 0.5 / (Math.cos(off) + Math.sin(off)) : Math.SQRT1_2 / 2;
  };
  const run = (from: number, turn: number): P2[] => {
    const n = Math.max(2, Math.round((turn / (Math.PI / 4)) * steps));
    return Array.from({ length: n + 1 }, (_, i): P2 => {
      const a = from + (turn * i) / n;
      const r = radius(a);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  };
  if (!open.length) return [run(0, Math.PI * 2)];
  return open.map((side, k) => {
    const next = open[(k + 1) % open.length];
    const quarters = (next - side + 4) % 4 || 4;
    return run((side * Math.PI) / 2, (quarters * Math.PI) / 2);
  });
}

/** A small sikku kolam: a diamond of pullis (1, 3, 5, 3, 1) and the one line that loops round them all, on a round of red ochre */
export function sikkuKolam(b: GeoBuilder, x: number, z: number, R: number, y: number, fine: boolean): void {
  const K = KOLAM_INK;
  const has = (i: number, j: number) => Math.abs(i) + Math.abs(j) <= 2;
  const s = R / 2.95;
  b.push(x, 0, z, Math.PI / 4);
  b.mat(SURF.PAINT, K.kaavi).ring(0, 0, 0, R, y, fine ? 40 : 26);
  b.mat(SURF.PAINT, K.white).ring(0, 0, R * 0.95, R, y + LAYER, fine ? 40 : 26);
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      if (!has(i, j)) continue;
      const joined = [has(i + 1, j), has(i, j + 1), has(i - 1, j), has(i, j - 1)];
      b.mat(SURF.PAINT, K.white);
      for (const piece of sikkuPieces(joined, fine ? 4 : 2)) stroke(b, piece.map(([px, pz]): P2 => [(i + px) * s, (j + pz) * s]), s * 0.105, y + LAYER);
      dot(b.mat(SURF.PAINT, (i + j) % 2 ? K.magenta : K.yellow), i * s, j * s, s * 0.13, y + LAYER, 8);
    }
  b.pop();
}
