import { SURF, type GeoBuilder, type P2, type P3 } from '../geo';
import { BENCHES, BUS_YARD, COLLEGE_BUS, LAMP_POST_POSITIONS, PARKING_LOT, SPORTS_GROUND_SPEC } from '../layout';
import { LEAGUE_DESK } from '../../league/arenaLayout';
import { PATTANI, PATTANI_CAR, PATTANI_CONES } from '../pattani';
import { AVENUE_LAMPS } from '../south/avenue';
import { RIDE_STAND } from '../../ride/stand';
import { parkedVehicle } from '../../ride/trafficMesh';

import { OWN_PAINT } from '../../ride/paint';
import type { CampusContext } from './context';
import { circle } from './terrain';

export const LAMP_HEIGHT = 5.2;

export function wheel(b: GeoBuilder, x: number, z: number, r: number, w: number, side: number, seg = 8): void {
  // Axle along X: outer disc plus tread
  const p = (a: number, dx: number): P3 => [x + dx, r + Math.sin(a) * r, z + Math.cos(a) * r];
  b.mat(SURF.PAINT, '#191a1c');
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    b.quad(p(a0, w / 2), p(a0, -w / 2), p(a1, -w / 2), p(a1, w / 2));
  }
  const face = side * (w / 2);
  const hub = (rr: number, d: number, col: string) => {
    b.mat(SURF.PAINT, col);
    const base = b.vert([x + face + side * d, r, z], [side, 0, 0], 0, 0);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 * -side;
      b.vert([x + face + side * d, r + Math.sin(a) * rr, z + Math.cos(a) * rr], [side, 0, 0], 0, 0);
      if (i > 0) b.tri(base, base + i, base + i + 1);
    }
  };
  hub(r, 0, '#191a1c');
  if (seg > 6) hub(r * 0.58, 0.015, '#a5a9ad');
}

/** Small Indian hatchback, nose towards +Z */
export function car(b: GeoBuilder, colour: string): void {
  const W = 0.72;
  const body: Array<[number, number]> = [[-1.6, 0.3], [-1.66, 0.62], [-1.52, 0.84], [0.72, 0.84], [1.5, 0.68], [1.62, 0.5], [1.58, 0.3]];
  b.mat(SURF.GLOSS, colour);
  for (let i = 0; i < body.length - 1; i++) {
    const [[z0, y0], [z1, y1]] = [body[i], body[i + 1]];
    b.quad([-W, y0, z0], [-W, y1, z1], [W, y1, z1], [W, y0, z0]);
  }
  for (const s of [1, -1]) {
    for (let i = 1; i < body.length - 1; i++) {
      const k = b.vert([s * W, body[0][1], body[0][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i][1], body[i][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i + 1][1], body[i + 1][0]], [s, 0, 0], 0, 0);
      if (s > 0) b.tri(k, k + 1, k + 2);
      else b.tri(k, k + 2, k + 1);
    }
  }
  // Greenhouse
  const g: Array<[number, number]> = [[-1.5, 0.84], [-1.16, 1.26], [0.12, 1.28], [0.78, 0.84]];
  const top = W - 0.12;
  b.mat(SURF.GLOSS, '#1d242a');
  b.quad([-W + 0.02, g[0][1], g[0][0]], [-top, g[1][1], g[1][0]], [top, g[1][1], g[1][0]], [W - 0.02, g[0][1], g[0][0]]);
  b.quad([W - 0.02, g[3][1], g[3][0]], [top, g[2][1], g[2][0]], [-top, g[2][1], g[2][0]], [-W + 0.02, g[3][1], g[3][0]]);
  b.quad([W - 0.02, g[3][1], g[3][0]], [W - 0.02, g[0][1], g[0][0]], [top, g[1][1], g[1][0]], [top, g[2][1], g[2][0]]);
  b.quad([-W + 0.02, g[0][1], g[0][0]], [-W + 0.02, g[3][1], g[3][0]], [-top, g[2][1], g[2][0]], [-top, g[1][1], g[1][0]]);
  b.mat(SURF.GLOSS, colour).quad([-top, g[2][1], g[2][0]], [top, g[2][1], g[2][0]], [top, g[1][1], g[1][0]], [-top, g[1][1], g[1][0]]);
  b.mat(SURF.PAINT, '#f2efe4');
  for (const s of [-1, 1]) b.quad([s * 0.5 - 0.16, 0.54, 1.625], [s * 0.5 + 0.16, 0.54, 1.625], [s * 0.5 + 0.16, 0.68, 1.53], [s * 0.5 - 0.16, 0.68, 1.53]);
  b.mat(SURF.PAINT, '#8c1a1a');
  for (const s of [-1, 1]) b.quad([s * 0.54 + 0.13, 0.6, -1.675], [s * 0.54 - 0.13, 0.6, -1.675], [s * 0.54 - 0.13, 0.78, -1.6], [s * 0.54 + 0.13, 0.78, -1.6]);
  for (const s of [-1, 1]) for (const z of [-1.0, 1.02]) wheel(b, s * (W - 0.08), z, 0.27, 0.18, s, 8);
}

/** Flat round disc facing +Z (dir 1) or -Z (dir -1) */
function discZ(b: GeoBuilder, cx: number, cy: number, cz: number, r: number, dir: number, seg = 10): void {
  const base = b.vert([cx, cy, cz], [0, 0, dir], 0, 0);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2 * dir;
    b.vert([cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz], [0, 0, dir], 0, 0);
    if (i > 0) b.tri(base, base + i, base + i + 1);
  }
}

/** Stroke glyphs for number plates, in a 1 x 1 box (x right, y up) */
const GLYPHS: Record<string, ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = {
  P: [[[0, 0], [0, 1], [1, 1], [1, 0.5], [0, 0.5]]],
  Y: [[[0, 1], [0.5, 0.5], [1, 1]], [[0.5, 0.5], [0.5, 0]]],
  '0': [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]],
  '1': [[[0.25, 0.8], [0.55, 1], [0.55, 0]]],
  B: [[[0, 0], [0, 1], [0.75, 1], [1, 0.82], [1, 0.62], [0.75, 0.5], [0, 0.5]], [[0.75, 0.5], [1, 0.36], [1, 0.14], [0.75, 0], [0, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
};

/** A number plate standing across the car: dir 1 faces the nose (+Z), -1 the tail */
function numberPlate(b: GeoBuilder, text: string, cx: number, cy: number, cz: number, dir: number, paint: string): void {
  const [w, h] = [0.48, 0.1];
  const at = (u: number, v: number, out: number): P3 => [cx + dir * u, cy + v, cz + dir * out];
  b.mat(SURF.PAINT, paint).quad(at(-w / 2, -h / 2, 0), at(w / 2, -h / 2, 0), at(w / 2, h / 2, 0), at(-w / 2, h / 2, 0));
  b.mat(SURF.PAINT, '#141516');
  const [cw, ch, gap, sw] = [0.042, 0.068, 0.014, 0.011];
  const u0 = -(text.length * cw + (text.length - 1) * gap) / 2;
  [...text].forEach((letter, i) => {
    for (const stroke of GLYPHS[letter] ?? []) {
      for (let k = 0; k < stroke.length - 1; k++) {
        const [x0, y0] = [u0 + i * (cw + gap) + stroke[k][0] * cw, -ch / 2 + stroke[k][1] * ch];
        const [x1, y1] = [u0 + i * (cw + gap) + stroke[k + 1][0] * cw, -ch / 2 + stroke[k + 1][1] * ch];
        const l = Math.hypot(x1 - x0, y1 - y0) || 1;
        const [du, dv] = [((x1 - x0) / l) * (sw / 2), ((y1 - y0) / l) * (sw / 2)];
        const [nu, nv] = [-dv, du];
        b.quad(at(x0 - du - nu, y0 - dv - nv, 0.004), at(x1 + du - nu, y1 + dv - nv, 0.004), at(x1 + du + nu, y1 + dv + nv, 0.004), at(x0 - du + nu, y0 - dv + nv, 0.004));
      }
    }
  });
}

/**
 * Prof. Bora's hatchback (pattani.ts): an old-school boxy little two-box in lime green with a matte black bonnet, chrome bumpers and round
 * lamps. Windows down, so his dashboard (and whoever sits on it) can be seen; right-hand drive, with a brass padlock on the driver's door.
 * Nose towards +Z, the driver's side is -X
 */
function pattaniCar(b: GeoBuilder, plate: string): void {
  const W = 0.72;
  const LIME = '#9ccf3c';
  const body: Array<[number, number]> = [[-1.5, 0.3], [-1.56, 0.6], [-1.46, 0.82], [0.6, 0.82], [1.38, 0.7], [1.52, 0.52], [1.5, 0.3]];
  for (let i = 0; i < body.length - 1; i++) {
    const [[z0, y0], [z1, y1]] = [body[i], body[i + 1]];
    // the deck under the open windows is the cabin floor, the next panel the bonnet
    if (i === 2) b.mat(SURF.PAINT, '#3a3632');
    else if (i === 3) b.mat(SURF.PAINT, '#1c1d1c');
    else b.mat(SURF.GLOSS, LIME);
    b.quad([-W, y0, z0], [-W, y1, z1], [W, y1, z1], [W, y0, z0]);
  }
  b.mat(SURF.GLOSS, LIME);
  for (const s of [1, -1]) {
    for (let i = 1; i < body.length - 1; i++) {
      const k = b.vert([s * W, body[0][1], body[0][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i][1], body[i][0]], [s, 0, 0], 0, 0);
      b.vert([s * W, body[i + 1][1], body[i + 1][0]], [s, 0, 0], 0, 0);
      if (s > 0) b.tri(k, k + 1, k + 2);
      else b.tri(k, k + 2, k + 1);
    }
  }
  // Cabin: pillars and a roof, no glass, so the seats and the dashboard show
  const top = W - 0.1;
  const [rearBase, rearRoof, frontRoof, frontBase]: Array<[number, number]> = [[-1.4, 0.82], [-1.22, 1.34], [0.22, 1.36], [0.6, 0.82]];
  b.mat(SURF.GLOSS, LIME).quad([-top, frontRoof[1], frontRoof[0]], [top, frontRoof[1], frontRoof[0]], [top, rearRoof[1], rearRoof[0]], [-top, rearRoof[1], rearRoof[0]]);
  b.mat(SURF.PAINT, '#d9d3c4').quad([-top, rearRoof[1] - 0.02, rearRoof[0]], [top, rearRoof[1] - 0.02, rearRoof[0]], [top, frontRoof[1] - 0.02, frontRoof[0]], [-top, frontRoof[1] - 0.02, frontRoof[0]]);
  b.mat(SURF.GLOSS, LIME);
  for (const s of [-1, 1]) {
    b.bar([s * (W - 0.04), frontBase[1], frontBase[0]], [s * top, frontRoof[1], frontRoof[0]], 0.06, 4);
    b.bar([s * (W - 0.04), 0.82, -0.36], [s * top, 1.35, -0.36], 0.07, 4);
    b.bar([s * (W - 0.04), rearBase[1], rearBase[0]], [s * top, rearRoof[1], rearRoof[0]], 0.12, 4);
  }
  // The tailgate glass, dark as on the other cars
  b.mat(SURF.GLOSS, '#1d242a').quad([W - 0.04, rearBase[1], rearBase[0]], [-W + 0.04, rearBase[1], rearBase[0]], [-top, rearRoof[1], rearRoof[0]], [top, rearRoof[1], rearRoof[0]]);
  // Seats, dashboard and the steering wheel on the right
  b.mat(SURF.PAINT, '#70503a');
  for (const x of [-0.33, 0.33]) b.box(x, 0.82, -0.12, 0.5, 0.1, 0.48).box(x, 0.82, -0.42, 0.5, 0.46, 0.1);
  b.box(0, 0.82, -1.0, 1.3, 0.1, 0.46).box(0, 0.82, -1.27, 1.3, 0.42, 0.1);
  b.mat(SURF.PAINT, '#2e2b28').box(0, 0.82, 0.42, 1.36, 0.13, 0.2);
  b.mat(SURF.PAINT, '#1b1b1c').bar([-0.33, 0.93, 0.38], [-0.33, 1.02, 0.26], 0.035, 3);
  for (let i = 0; i < 7; i++) {
    const ring = (a: number): P3 => [-0.33 + Math.cos(a) * 0.15, 1.04 + Math.sin(a) * 0.14, 0.24 + Math.sin(a) * 0.06];
    b.bar(ring((i / 7) * Math.PI * 2), ring(((i + 1) / 7) * Math.PI * 2), 0.03, 3);
  }
  // Chrome bumpers, a grille, round lamps and the plates: white in front, yellow behind
  b.mat(SURF.GLOSS, '#c8ccd0').box(0, 0.12, 1.5, 1.52, 0.16, 0.14).box(0, 0.12, -1.5, 1.52, 0.16, 0.14);
  b.mat(SURF.PAINT, '#2a2d2f').box(0, 0.33, 1.5, 0.5, 0.12, 0.06);
  for (const s of [-1, 1]) {
    b.mat(SURF.GLOSS, '#c8ccd0');
    discZ(b, s * 0.48, 0.47, 1.527, 0.095, 1);
    b.mat(SURF.PAINT, '#f6f1dc');
    discZ(b, s * 0.48, 0.47, 1.532, 0.075, 1);
    b.mat(SURF.PAINT, '#9c1c1c').quad([s * 0.52 + 0.08, 0.56, -1.546], [s * 0.52 - 0.08, 0.56, -1.546], [s * 0.52 - 0.08, 0.7, -1.505], [s * 0.52 + 0.08, 0.7, -1.505]);
  }
  numberPlate(b, plate, 0, 0.2, 1.573, 1, '#f4f2ea');
  numberPlate(b, plate, 0, 0.2, -1.573, -1, '#f0c22e');
  // The padlock: a chrome hasp on the driver's door and a fat brass lock hanging from it
  const dx = -W - 0.012;
  b.mat(SURF.GLOSS, '#b9bec2').box(dx, 0.56, 0.1, 0.024, 0.05, 0.2);
  b.bar([dx - 0.03, 0.5, 0.06], [dx - 0.03, 0.59, 0.06], 0.018, 3).bar([dx - 0.03, 0.59, 0.06], [dx - 0.03, 0.59, 0.14], 0.018, 3).bar([dx - 0.03, 0.59, 0.14], [dx - 0.03, 0.5, 0.14], 0.018, 3);
  b.mat(SURF.GLOSS, '#c99a2e').box(dx - 0.03, 0.39, 0.1, 0.05, 0.12, 0.11, { bottom: true });
  for (const s of [-1, 1]) for (const z of [-0.96, 0.98]) wheel(b, s * (W - 0.08), z, 0.26, 0.17, s, 8);
}

/** Orange traffic cone with a white band */
function cone(b: GeoBuilder, x: number, z: number): void {
  b.mat(SURF.PAINT, '#e8611c').box(x, 0, z, 0.34, 0.04, 0.34).cyl(x, 0.04, z, 0.14, 0.02, 0.44, 7);
  b.mat(SURF.PAINT, '#f2f0ea').cyl(x, 0.22, z, 0.087, 0.064, 0.09, 7, { top: false });
}

/** College bus: yellow body, dark window band, nose towards +X */
export function bus(b: GeoBuilder, detailed: boolean): void {
  const L = COLLEGE_BUS.length;
  const W = COLLEGE_BUS.width - 0.5;
  b.mat(SURF.GLOSS, '#e9b01c').box(0, 0.42, 0, L, 2.0, W, { bottom: true, top: false });
  b.mat(SURF.PAINT, '#f1efe8').box(0, 2.42, 0, L - 0.1, 0.16, W - 0.1);
  b.mat(SURF.PAINT, '#7a1522').box(0, 0.78, 0, L + 0.02, 0.14, W + 0.02, { top: false });
  const n = detailed ? 7 : 1;
  const span = L - 1.0;
  b.mat(SURF.GLOSS, '#1b2126');
  for (let i = 0; i < n; i++) {
    const x0 = -span / 2 + (span * i) / n + (detailed ? 0.06 : 0);
    const x1 = -span / 2 + (span * (i + 1)) / n - (detailed ? 0.06 : 0);
    b.quad([x0, 1.36, W / 2 + 0.02], [x1, 1.36, W / 2 + 0.02], [x1, 2.14, W / 2 + 0.02], [x0, 2.14, W / 2 + 0.02]);
    b.quad([x1, 1.36, -W / 2 - 0.02], [x0, 1.36, -W / 2 - 0.02], [x0, 2.14, -W / 2 - 0.02], [x1, 2.14, -W / 2 - 0.02]);
  }
  for (const s of [1, -1]) b.quad([s * (L / 2 + 0.02), 1.2, s * (W / 2 - 0.12)], [s * (L / 2 + 0.02), 1.2, -s * (W / 2 - 0.12)], [s * (L / 2 + 0.02), 2.2, -s * (W / 2 - 0.12)], [s * (L / 2 + 0.02), 2.2, s * (W / 2 - 0.12)]);
  b.push(0, 0, 0, Math.PI / 2);
  for (const s of [1, -1]) for (const z of [-L * 0.3, L * 0.32]) wheel(b, s * (W / 2 - 0.1), z, 0.42, 0.24, s, detailed ? 10 : 6);
  b.pop();
}

export function motorbike(b: GeoBuilder, colour: string): void {
  for (const z of [-0.5, 0.52]) {
    b.mat(SURF.PAINT, '#1b1c1e');
    for (const s of [1, -1]) {
      const base = b.vert([s * 0.05, 0.27, z], [s, 0, 0], 0, 0);
      for (let i = 0; i <= 7; i++) {
        const a = (i / 7) * Math.PI * 2 * -s;
        b.vert([s * 0.03, 0.27 + Math.sin(a) * 0.27, z + Math.cos(a) * 0.27], [s, 0, 0], 0, 0);
        if (i > 0) b.tri(base, base + i, base + i + 1);
      }
    }
  }
  b.mat(SURF.GLOSS, colour).box(0, 0.42, 0.16, 0.22, 0.26, 0.46);
  b.mat(SURF.PAINT, '#202225').box(0, 0.56, -0.32, 0.2, 0.1, 0.62);
  b.box(0, 0.18, 0.0, 0.2, 0.26, 0.4);
  b.mat(SURF.PAINT, '#85898d').bar([0, 0.28, 0.54], [0, 0.86, 0.34], 0.06, 3).bar([-0.27, 0.86, 0.32], [0.27, 0.86, 0.32], 0.045, 3);
}

function bench(b: GeoBuilder): void {
  b.mat(SURF.CONCRETE, '#cfc9bd');
  for (const x of [-0.72, 0.72]) b.box(x, 0, 0, 0.16, 0.4, 0.5, { top: false });
  b.mat(SURF.PAINT, '#8a5a34');
  for (const z of [-0.12, 0.16]) b.box(0, 0.4, z, 1.8, 0.06, 0.25);
  b.box(0, 0.62, -0.32, 1.8, 0.32, 0.05);
  // The iron holding the back rest stays 1 cm behind the plank. A bar laid through it at a slant showed as a dark diagonal shard seen from close by:
  // a brace out of the leg, then straight up behind the plank
  b.mat(SURF.PAINT, '#3b4045');
  for (const x of [-0.72, 0.72]) b.bar([x, 0.3, -0.215], [x, 0.6, -BENCH_POST_Z], 0.07, 3).bar([x, 0.58, -BENCH_POST_Z], [x, 0.98, -BENCH_POST_Z], 0.07, 3);
}
/** Depth of the upright behind the back rest: plank back at 0.345, bar reach 0.035, 1 cm of air */
export const BENCH_POST_Z = 0.39;
/** The bench collider reaches past the posts at the back */
const BENCH_BACK = BENCH_POST_Z + 0.06;

export function buildProps(ctx: CampusContext): void {
  const b = ctx.chunks.props;

  const G = SPORTS_GROUND_SPEC;
  const ground = <T,>(list: readonly T[], p: T) => list.includes(p);

  // Street lamps: the arm leans over the nearest road or plaza
  const lamp = (x: number, z: number) => {
    // a square concrete plinth and a yellow band low on the black pole, as along the real walk to the gate (the user's walk video)
    b.mat(SURF.CONCRETE, '#bdb7ab').box(x, 0, z, 0.34, 0.2, 0.34, { bottom: false });
    b.mat(SURF.GLOSS, '#2c3135').cyl(x, 0.2, z, 0.15, 0.12, 0.3, 5, { top: false });
    b.cyl(x, 0.4, z, 0.085, 0.055, LAMP_HEIGHT - 0.4, 4, { top: false });
    b.mat(SURF.PAINT, '#e2b21f').cyl(x, 0.62, z, 0.09, 0.088, 0.2, 4, { top: false });
    b.box(x, LAMP_HEIGHT - 0.05, z, 1.5, 0.08, 0.1, { left: false, right: false });
    b.mat(SURF.LAMP, '#f3eee0');
    for (const s of [-1, 1]) b.box(x + s * 0.62, LAMP_HEIGHT - 0.16, z, 0.5, 0.1, 0.24, { bottom: true, top: false, left: s < 0, right: s > 0 });
    ctx.colliders.cyl('prop', x, z, 0.16, 0, LAMP_HEIGHT, 6);
    ctx.shade.blob(x, z, 0.55, 0.45, 0.1, 6);
    ctx.pave(circle(x, z, 0.8, 6));
  };
  for (const p of LAMP_POST_POSITIONS) if (!ground(G.lamps, p)) lamp(p[0], p[2]);
  ctx.later(() => { for (const p of AVENUE_LAMPS) lamp(p[0], p[1]); });

  const teakBench = (x: number, z: number, rot: number) => {
    b.push(x, 0.06, z, rot);
    bench(b);
    b.pop();
    // From 0.375 in front to past the posts behind, so nobody brushes through an iron upright
    const mid = (0.375 - BENCH_BACK) / 2;
    ctx.colliders.box('prop', x + mid * Math.sin(rot), z + mid * Math.cos(rot), 1.8, 0.375 + BENCH_BACK, 0, 1.0, rot);
    ctx.shade.blob(x, z, 1.15, 0.42, 0.1, 8);
    ctx.pave(circle(x, z, 1.3, 8));
  };
  for (const p of BENCHES) if (!ground(G.benches, p)) teakBench(...p);

  // Parked cars and scooters are their own chunk, dropped from the picture when they are only a few pixels tall
  const v = ctx.chunks.vehicles;
  const PAINTS = ['#eceef0', '#8f9498', '#a3201f', '#26364f', '#dcdcd6', '#3f4347'];
  for (const [x, z, rot, colour] of PARKING_LOT.cars) {
    v.push(x, 0.04, z, rot);
    car(v, PAINTS[colour]);
    v.pop();
    ctx.colliders.box('car', x, z, 1.5, 3.35, 0, 1.4, rot);
    ctx.shade.blob(x, z, 2.1, 0.6, 0.06, 10);
  }
  const BIKES = ['#1d1f22', '#8e1b1b', '#22406e', '#3a3d40'];
  for (const [x, z, rot, count] of PARKING_LOT.bikes) {
    for (let i = 0; i < count; i++) {
      v.push(x + Math.cos(rot) * i * 0.72, 0.04, z - Math.sin(rot) * i * 0.72, rot + 0.12);
      motorbike(v, BIKES[(i * 3 + count) % 4]);
      v.pop();
    }
    const w = (count - 1) * 0.72;
    ctx.colliders.box('car', x + (Math.cos(rot) * w) / 2, z - (Math.sin(rot) * w) / 2, w + 0.7, 1.6, 0, 1.2, rot);
  }

  // Bus line-up at the far end of the bus yard, one parked out on the sand, and one on the rim of the sports ground
  const place = (x: number, z: number, rot: number, detailed: boolean, n = ctx.chunks.neighboursNorth) => {
    n.push(x, 0.03, z, rot);
    bus(n, detailed);
    n.pop();
    ctx.colliders.box('car', x, z, COLLEGE_BUS.length, COLLEGE_BUS.width - 0.3, 0, 2.8, rot);
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const q = (u: number, v: number): P2 => [x + u * c + v * s, z - u * s + v * c];
    ctx.shade.skirt([q(-3.8, -0.9), q(-3.8, 0.9), q(3.8, 0.9), q(3.8, -0.9)], 1.0, 0.65, 0.05);
  };
  for (let i = 0; i < BUS_YARD.count; i++) place(BUS_YARD.x0 + i * BUS_YARD.pitch, BUS_YARD.z, BUS_YARD.rotY, false);
  place(COLLEGE_BUS.position[0], COLLEGE_BUS.position[2], COLLEGE_BUS.rotationY, true);

  // The sports ground: built late, so that its lamps, benches, goals and bus move none of the trees elsewhere (CampusContext.late)
  ctx.later(() => {
    for (const [x, , z] of G.lamps) lamp(x, z);
    for (const p of G.benches) teakBench(...p);
    place(G.bus.position[0], G.bus.position[2], G.bus.rotationY, true, ctx.chunks.neighboursEast);
    // Football goals at both ends: slim posts, so they stop the player without pulling the camera in
    const { x: px, z: pz, hl } = G.pitch;
    const half = 2.6;
    b.mat(SURF.PAINT, '#ece9df');
    for (const k of [-1, 1]) {
      const z = pz + k * hl;
      b.bar([px - half, 0, z], [px - half, 2.1, z], 0.12, 4).bar([px + half, 0, z], [px + half, 2.1, z], 0.12, 4).bar([px - half, 2.1, z], [px + half, 2.1, z], 0.12, 4);
      for (const x of [px - half, px + half]) ctx.thin.cyl('prop', x, z, 0.1, 0, 2.2, 5);
    }
    // The Ground League desk on the west rim, where the footpath arrives: a fest registration table, a trophy and a roll-up banner in the
    // two team colours. It answers as the `league` spot (spots.ts) and opens the lobby
    {
      const D = LEAGUE_DESK;
      b.push(D.x, 0, D.z, D.rotY);
      b.mat(SURF.PAINT, '#f4f1e6').box(0, 0.74, 0, D.width, 0.05, D.depth);
      b.mat(SURF.PAINT, '#1f5fbf').box(-D.width / 4, 0.02, D.depth / 2 - 0.02, D.width / 2, 0.72, 0.03, { top: false, back: false });
      b.mat(SURF.PAINT, '#ee7418').box(D.width / 4, 0.02, D.depth / 2 - 0.02, D.width / 2, 0.72, 0.03, { top: false, back: false });
      b.mat(SURF.PAINT, '#3b4045');
      for (const x of [-D.width / 2 + 0.08, D.width / 2 - 0.08]) b.box(x, 0, -D.depth / 2 + 0.1, 0.05, 0.74, 0.05);
      b.mat(SURF.GLOSS, '#d9a520').cyl(0.45, 0.79, -0.05, 0.08, 0.06, 0.08, 8).lathe(0.45, -0.05, [[0.03, 0.87], [0.05, 0.95], [0.12, 1.02], [0.14, 1.14], [0.0, 1.14]], 10);
      b.mat(SURF.PAINT, '#1f5fbf').box(-0.4, 0.79, -0.05, 0.34, 0.08, 0.26);
      b.mat(SURF.PAINT, '#ee7418').box(-0.4, 0.87, -0.05, 0.34, 0.08, 0.26);
      // the roll-up banner beside the table
      b.mat(SURF.GLOSS, '#c9ced2').box(-D.width / 2 - 0.55, 0, 0, 0.7, 0.06, 0.3);
      b.mat(SURF.PAINT, '#1f5fbf').box(-D.width / 2 - 0.55, 0.06, 0, 0.66, 1.0, 0.02);
      b.mat(SURF.PAINT, '#f4f1e6').box(-D.width / 2 - 0.55, 1.06, 0, 0.66, 0.16, 0.02);
      b.mat(SURF.PAINT, '#ee7418').box(-D.width / 2 - 0.55, 1.22, 0, 0.66, 0.9, 0.02);
      b.pop();
      const c = Math.cos(D.rotY);
      const sn = Math.sin(D.rotY);
      ctx.colliders.box('prop', D.x, D.z, D.width, D.depth, 0, 1.0, D.rotY);
      ctx.thin.box('prop', D.x + (-D.width / 2 - 0.55) * c, D.z - (-D.width / 2 - 0.55) * sn, 0.7, 0.3, 0, 2.12, D.rotY);
      ctx.shade.blob(D.x, D.z, 1.3, 0.4, 0.1, 8);
    }
    // Stumps at both ends of the cricket strip: knee-high, nothing to bump into
    const c = G.cricket;
    b.mat(SURF.PAINT, '#e8dcc0');
    for (const k of [-1, 1]) for (const dx of [-0.11, 0, 0.11]) b.bar([c.x + dx, 0, c.z + k * (c.hl - 1.1)], [c.x + dx, 0.6, c.z + k * (c.hl - 1.1)], 0.04, 3);

    // Prof. Bora's hatchback in West Parking, with its cones. He himself is animated (PattaniLayer)
    const P = PATTANI_CAR;
    v.push(P.x, 0.04, P.z, P.rotY);
    pattaniCar(v, P.plate.front);
    v.pop();
    ctx.colliders.box('car', P.x, P.z, P.halfWidth * 2 + 0.06, P.halfLength * 2 + 0.16, 0, P.height, P.rotY);
    ctx.shade.blob(P.x, P.z, 2.0, 0.6, 0.06, 10);
    for (const [x, z] of PATTANI_CONES) {
      cone(v, x, z);
      ctx.thin.cyl('prop', x, z, 0.15, 0, 0.48, 6);
      ctx.shade.blob(x, z, 0.32, 0.4, 0.07, 6);
    }
    ctx.shade.blob(PATTANI.x, PATTANI.z, 0.5, 0.45, 0.075, 8);

    // The Campus Ride's scooter and auto by the gate wall (core/ride/stand.ts)
    for (const kind of ['scooter', 'auto'] as const) {
      const [x, z, rot] = RIDE_STAND[kind];
      v.push(x, 0.04, z, rot);
      parkedVehicle(v, kind, OWN_PAINT[kind]);
      v.pop();
      ctx.colliders.box('car', x, z, kind === 'auto' ? 1.2 : 0.7, kind === 'auto' ? 2.5 : 1.8, 0, kind === 'auto' ? 1.7 : 1.1, rot);
      ctx.shade.blob(x, z, kind === 'auto' ? 1.35 : 0.9, 0.5, 0.06, 10);
    }
  });

  // Notice board beside the courtyard path
  b.push(-10.9, 0, 4.6, 1.2);
  b.mat(SURF.GLOSS, '#3d4449');
  for (const x of [-0.95, 0.95]) b.box(x, 0, 0, 0.1, 2.1, 0.1);
  b.mat(SURF.PAINT, '#f3efe4').box(0, 0.85, 0, 1.8, 1.1, 0.06);
  b.mat(SURF.PAINT, '#8f1427').box(0, 1.95, 0, 2.1, 0.16, 0.3);
  ['#e6b93c', '#6da4c4', '#d8d2c2', '#c96a52'].forEach((c, i) => {
    const x = -0.62 + i * 0.41;
    b.mat(SURF.PAINT, c).quad([x - 0.16, 1.05 + (i % 2) * 0.12, 0.04], [x + 0.16, 1.05 + (i % 2) * 0.12, 0.04], [x + 0.16, 1.6 + (i % 2) * 0.12, 0.04], [x - 0.16, 1.6 + (i % 2) * 0.12, 0.04]);
  });
  b.pop();
  ctx.colliders.box('prop', -10.9, 4.6, 2.0, 0.3, 0, 2.2, 1.2);
  ctx.shade.blob(-10.9, 4.6, 1.2, 0.35, 0.1, 8);
  ctx.pave(circle(-10.9, 4.6, 1.5, 8));
}
