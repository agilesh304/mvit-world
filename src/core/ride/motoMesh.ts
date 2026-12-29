import * as THREE from 'three';
import type { GeoBuilder, P2, P3 } from '../world/geo';

/**
 * The motorbike one rides here, by its pieces: a single-cylinder roadster of the old upright kind, no maker's and with no name on it. Round tyres on chrome rims
 * with their spokes, mudguards that follow the wheels, a drop of a tank with a gold line, a stitched saddle on a tail of its own, a dark engine with its fins, a
 * short chrome silencer, a side stand that folds away under a rider.
 * It stands in its own frame (+Z ahead, the ground at 0, its left at +X). What a rider touches is where bicycle.ts `SEATS.moto` has it: the grips at
 * (0.31, 1.03, 0.3), the pegs' tops at 0.33 under a knee's height, the saddle's top at 0.8. `rich` false (Fast): the same machine with fewer corners
 */
export const MOTO_WHEELS = { front: 0.7, rear: -0.62, r: 0.315 } as const;
/** What the side stand turns on, and how far back it folds (world/mountMesh.ts) */
export const MOTO_STAND = { hinge: [0.1, 0.24, -0.1], fold: 1.25 } as const;
/** What colours or shines on a piece; trafficMesh.ts says what each does */
export interface MotoTints { none: number; paint: number; lamp: number; chrome: number }
type Part = (tint: number, hex: string, draw: (b: GeoBuilder) => void, turns?: boolean, spins?: boolean, folds?: boolean) => void;

const BLACK = '#1b1c1f';
const RUBBER = '#141517';
const SADDLE = '#2a1f19';
const CHROME = '#b9bfc4';
/** The engine: cast iron gone dark, its covers a shade lighter */
const IRON = '#33363a';
const CASE = '#565b61';
const ALLOY = '#8d9399';

/** A skin over cross-sections along Z, each [z, half width, bottom, top], rounded all the way round and smooth from one to the next */
function shell(b: GeoBuilder, rows: ReadonlyArray<readonly [number, number, number, number]>, sides: number, square = 2.5): void {
  const at = (k: number, i: number): P3 => {
    const [z, w, y0, y1] = rows[Math.max(0, Math.min(rows.length - 1, k))];
    const a = (i / sides) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = 1 / Math.pow(Math.pow(Math.abs(c), square) + Math.pow(Math.abs(s), square), 1 / square);
    return [c * r * w, (y0 + y1) / 2 + (s * r * (y1 - y0)) / 2, z];
  };
  const [u, v] = [new THREE.Vector3(), new THREE.Vector3()];
  const base = b.vertexCount;
  for (let k = 0; k < rows.length; k++) for (let i = 0; i <= sides; i++) {
    const [p, q, m, n] = [at(k, i + 1), at(k, i - 1), at(k + 1, i), at(k - 1, i)];
    u.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    v.set(m[0] - n[0], m[1] - n[1], m[2] - n[2]);
    u.cross(v).normalize();
    b.vert(at(k, i), [u.x, u.y, u.z], 0, 0);
  }
  const row = sides + 1;
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < sides; i++) {
    const a = base + k * row + i;
    b.tri(a, a + 1, a + row + 1).tri(a, a + row + 1, a + row);
  }
  for (const end of [0, rows.length - 1]) {
    const [z, , y0, y1] = rows[end];
    const n: P3 = [0, 0, end ? 1 : -1];
    const mid = b.vert([0, (y0 + y1) / 2, z], n, 0, 0);
    for (let i = 0; i <= sides; i++) {
      const k = b.vert(at(end, i), n, 0, 0);
      if (i) end ? b.tri(mid, k - 1, k) : b.tri(mid, k, k - 1);
    }
  }
}
/** A ring round the axle at `z`: `R` to the middle of what it is made of, `r` half as thick, `w` half as wide */
function hoop(b: GeoBuilder, z: number, R: number, r: number, w: number, seg: number, sides: number): void {
  const { r: axle } = MOTO_WHEELS;
  const base = b.vertexCount;
  for (let i = 0; i <= seg; i++) for (let k = 0; k <= sides; k++) {
    const [a, t] = [(i / seg) * Math.PI * 2, (k / sides) * Math.PI * 2];
    const n: P3 = [Math.sin(t), Math.cos(t) * Math.sin(a), Math.cos(t) * Math.cos(a)];
    const d = R + Math.cos(t) * r;
    b.vert([Math.sin(t) * w, axle + Math.sin(a) * d, z + Math.cos(a) * d], n, 0, 0);
  }
  const row = sides + 1;
  for (let i = 0; i < seg; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * row + k;
    b.tri(a, a + 1, a + row + 1).tri(a, a + row + 1, a + row);
  }
}
/** A mudguard: an arc `R` round the axle from angle `a0` to `a1` (0 ahead, a quarter turn straight up), rounded across, seen from below too */
function guard(b: GeoBuilder, z: number, R: number, w: number, a0: number, a1: number, seg: number): void {
  const { r: axle } = MOTO_WHEELS;
  const across = [-1, -0.6, 0, 0.6, 1];
  for (const face of [1, -1] as const) {
    const base = b.vertexCount;
    for (let i = 0; i <= seg; i++) for (const c of across) {
      const a = a0 + ((a1 - a0) * i) / seg;
      const d = R - 0.034 * c * c - (face < 0 ? 0.006 : 0);
      const l = Math.hypot(1, c * 0.9);
      b.vert([c * w, axle + Math.sin(a) * d, z + Math.cos(a) * d], [(face * c * 0.9) / l, (face * Math.sin(a)) / l, (face * Math.cos(a)) / l], 0, 0);
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < 4; k++) {
      const p = base + i * 5 + k;
      if (face < 0) b.tri(p, p + 6, p + 1).tri(p, p + 5, p + 6);
      else b.tri(p, p + 1, p + 6).tri(p, p + 6, p + 5);
    }
  }
}
/** A tube along points, round to the eye from six sides on, its joints closed by a ball */
function tube(b: GeoBuilder, pts: readonly P3[], r: number, sides: number): void {
  if (pts.length > 7) return sweep(b, pts, r, sides);
  for (let i = 1; i < pts.length; i++) {
    if (sides < 5) b.bar(pts[i - 1], pts[i], r * 2, sides);
    else rod(b, pts[i - 1], pts[i], r, r, sides);
    if (i < pts.length - 1 && sides > 7) b.ellipsoid(pts[i][0], pts[i][1], pts[i][2], r, r, r, sides, 4);
  }
}
const _up = new THREE.Vector3(0, 1, 0);
/** A smooth round rod, `r0` thick at the first end */
function rod(b: GeoBuilder, from: P3, to: P3, r0: number, r1: number, sides: number, cap = false): void {
  const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const len = dir.length();
  b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...from), new THREE.Quaternion().setFromUnitVectors(_up, dir.normalize()), new THREE.Vector3(1, 1, 1)));
  b.cyl(0, 0, 0, r0, r1, len, sides, { top: cap });
  b.pop();
}
/** One smooth pipe along a line of points, `r` thick: bent, not jointed. Its ends are open */
export function sweep(b: GeoBuilder, pts: readonly P3[], r: number, sides: number): void {
  const [d, u, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const base = b.vertexCount;
  pts.forEach((p, i) => {
    const [a, c] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]];
    d.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    // the first side is square to the line, and is carried along it
    if (!i) u.set(Math.abs(d.x) > 0.8 ? 0 : 1, Math.abs(d.x) > 0.8 ? 1 : 0, 0);
    u.addScaledVector(d, -u.dot(d)).normalize();
    v.crossVectors(d, u);
    for (let k = 0; k <= sides; k++) {
      const [co, si] = [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)];
      const n: P3 = [u.x * co + v.x * si, u.y * co + v.y * si, u.z * co + v.z * si];
      b.vert([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, 0, 0);
    }
  });
  const row = sides + 1;
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * row + k;
    b.tri(a, a + 1, a + row + 1).tri(a, a + row + 1, a + row);
  }
}
/** A line rounded through its points, `n` pieces between each two */
function curve(pts: readonly P3[], n: number): P3[] {
  return new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal').getPoints((pts.length - 1) * n).map((v): P3 => [v.x, v.y, v.z]);
}
/** Something turned on a lathe, lying along X at (y, z) */
function across(b: GeoBuilder, y: number, z: number, x0: number, profile: readonly P2[], sides: number, way: 1 | -1 = 1): void {
  b.pushMatrix(new THREE.Matrix4().makeRotationZ((-way * Math.PI) / 2).setPosition(x0, y, z));
  b.lathe(0, 0, profile, sides);
  b.pop();
}

export function drawMoto(part: Part, T: MotoTints, rich: boolean): void {
  const front: Part = (tint, hex, draw, _turns, spins) => part(tint, hex, draw, true, spins);
  const n = (many: number, few: number) => (rich ? many : few);
  const { front: F, rear: B, r: AXLE } = MOTO_WHEELS;

  // ---- the wheels, each turning on its own axle
  for (const [put, z, wide] of [[front, F, 0.046], [part, B, 0.058]] as const) {
    put(T.none, RUBBER, (b) => hoop(b, z, 0.262, 0.053, wide, n(36, 24), n(7, 4)), undefined, true);
    put(T.chrome, CHROME, (b) => {
      hoop(b, z, 0.206, 0.013, wide * 0.72, n(32, 20), n(4, 3));
      // spokes, crossed, from either end of the hub
      const many = n(16, 6);
      for (let i = 0; i < many; i++) {
        const [a, e] = [(i / many) * Math.PI * 2, (i / many) * Math.PI * 2 + (i % 2 ? 0.36 : -0.36)];
        const s = i % 4 < 2 ? 1 : -1;
        b.bar([s * 0.04, AXLE + Math.sin(e) * 0.045, z + Math.cos(e) * 0.045], [s * 0.008, AXLE + Math.sin(a) * 0.2, z + Math.cos(a) * 0.2], n(0.007, 0.011), 3);
      }
    }, undefined, true);
    put(T.none, ALLOY, (b) => {
      for (const s of [1, -1] as const) across(b, AXLE, z, 0, rich ? [[0.075, 0], [0.075, 0.03], [0.05, 0.05], [0.018, 0.056], [0.018, 0.085], [0, 0.085]] : [[0.075, 0], [0.07, 0.04], [0, 0.07]], n(12, 7), s);
    }, undefined, true);
  }
  // the disc in front, its holes too small to draw
  front(T.chrome, '#8f959a', (b) => across(b, AXLE, F, 0.052, [[0.115, 0], [0.115, 0.007], [0.075, 0.007]], n(28, 14)), true, true);

  // ---- paint: the mudguards, the drop of a tank, the boxes under the saddle
  front(T.paint, '#ffffff', (b) => guard(b, F, 0.345, 0.057, 0.42, 2.8, n(20, 10)));
  part(T.paint, '#ffffff', (b) => {
    guard(b, B, 0.362, 0.078, 0.72, 3.25, n(20, 10));
    shell(b, [[-0.17, 0.05, 0.755, 0.8], [-0.13, 0.088, 0.735, 0.85], [-0.02, 0.132, 0.705, 0.92], [0.1, 0.162, 0.69, 0.965], [0.2, 0.172, 0.685, 0.985], [0.3, 0.158, 0.695, 0.975], [0.38, 0.118, 0.725, 0.94], [0.425, 0.06, 0.775, 0.885]], n(16, 9), 2.35);
    for (const s of [1, -1]) {
      b.push(s * 0.108, 0, 0);
      shell(b, [[-0.5, 0.01, 0.58, 0.69], [-0.45, 0.026, 0.5, 0.725], [-0.3, 0.038, 0.44, 0.735], [-0.17, 0.03, 0.45, 0.72], [-0.13, 0.012, 0.5, 0.67]], n(12, 6), 3);
      b.pop();
    }
    // the tail: what the saddle sits on, from behind the side panels to the lamp
    shell(b, [[-1.0, 0.035, 0.715, 0.765], [-0.95, 0.085, 0.685, 0.79], [-0.8, 0.118, 0.67, 0.79], [-0.6, 0.128, 0.675, 0.775], [-0.42, 0.122, 0.69, 0.765]], n(14, 7), 2.8);
  });
  // a gold line along either side of the tank, and knee pads
  part(T.none, '#d8b25a', (b) => {
    const [y0, y1] = [0.872, 0.886];
    const run: ReadonlyArray<readonly [number, number]> = [[-0.05, 0.1175], [0.04, 0.1425], [0.12, 0.1595], [0.2, 0.166], [0.28, 0.1585], [0.345, 0.134]];
    for (let i = 1; i < run.length; i++) for (const s of [1, -1]) {
      const [p, q] = [run[i - 1], run[i]];
      const f: [P3, P3, P3, P3] = [[s * (q[1] + 0.003), y0, q[0]], [s * (p[1] + 0.003), y0, p[0]], [s * (p[1] - 0.001), y1, p[0]], [s * (q[1] - 0.001), y1, q[0]]];
      if (s > 0) b.quad(...f);
      else b.quad(f[1], f[0], f[3], f[2]);
    }
  });
  part(T.none, BLACK, (b) => {
    for (const s of [1, -1]) b.ellipsoid(s * 0.128, 0.795, 0.0, 0.022, 0.05, 0.1, n(10, 7), 4);
  });

  // ---- the saddle: a dip for the rider, a step up for who sits behind, a pale seam round it
  part(T.none, SADDLE, (b) => shell(b, [[-0.93, 0.06, 0.8, 0.845], [-0.88, 0.112, 0.77, 0.878], [-0.7, 0.138, 0.755, 0.888], [-0.54, 0.146, 0.745, 0.866], [-0.44, 0.15, 0.735, 0.822], [-0.27, 0.146, 0.735, 0.802], [-0.14, 0.106, 0.74, 0.815], [-0.09, 0.055, 0.755, 0.808]], n(14, 7), 2.9));
  if (rich) part(T.none, '#c9b48c', (b) => {
    const seam: P3[] = [[0.06, 0.785, -0.92], [0.121, 0.79, -0.86], [0.146, 0.79, -0.68], [0.153, 0.778, -0.48], [0.151, 0.764, -0.28], [0.108, 0.77, -0.135]];
    for (const s of [1, -1]) for (let i = 1; i < seam.length; i++) b.bar([s * seam[i - 1][0], seam[i - 1][1], seam[i - 1][2]], [s * seam[i][0], seam[i][1], seam[i][2]], 0.007, 3);
  });

  // ---- the frame, the swing arm, the pegs, the chain's case, and what fills the frame under the saddle: the battery, the air box, the inside of the mudguard
  part(T.none, BLACK, (b) => {
    const k = n(8, 4);
    tube(b, [[0, 0.9, 0.4], [0, 0.6, 0.345], [0, 0.29, 0.27], [0, 0.23, 0.1], [0, 0.25, -0.2]], 0.024, k);
    tube(b, [[0, 0.72, 0.3], [0, 0.71, -0.42]], 0.022, k);
    shell(b, [[-0.46, 0.05, 0.5, 0.73], [-0.4, 0.09, 0.42, 0.74], [-0.2, 0.1, 0.4, 0.74], [-0.09, 0.085, 0.44, 0.73], [-0.05, 0.05, 0.5, 0.7]], n(12, 6), 4);
    for (const s of [1, -1]) {
      tube(b, [[s * 0.06, 0.25, -0.18], [s * 0.1, 0.5, -0.36], [s * 0.112, 0.7, -0.62], [s * 0.1, 0.735, -0.92]], 0.015, k);
      tube(b, [[s * 0.075, AXLE, B], [s * 0.08, 0.31, -0.18]], 0.021, k);
      // the pegs: a rider's, their tops at 0.33 (SEATS.moto), on a hanger off the frame, and folded up behind them a passenger's
      tube(b, [[s * 0.09, 0.27, -0.08], [s * 0.125, 0.3, 0.05]], 0.014, k);
      rod(b, [s * 0.12, 0.312, 0.05], [s * 0.27, 0.312, 0.05], 0.018, 0.018, n(10, 5), true);
      rod(b, [s * 0.1, 0.38, -0.42], [s * 0.19, 0.4, -0.44], 0.013, 0.013, n(8, 4), true);
    }
    shell(b, [[-0.66, 0.008, 0.26, 0.37], [-0.6, 0.016, 0.245, 0.385], [-0.2, 0.016, 0.265, 0.375], [-0.14, 0.008, 0.29, 0.35]], 6);
    // the horn, and a bar round the engine for the day it falls over
    b.ellipsoid(0, 0.62, 0.42, 0.045, 0.045, 0.025, n(14, 8), 4);
    for (const s of [1, -1]) tube(b, rich ? curve([[s * 0.03, 0.6, 0.36], [s * 0.19, 0.56, 0.37], [s * 0.235, 0.44, 0.36], [s * 0.19, 0.3, 0.33], [s * 0.03, 0.27, 0.28]], 2) : [[s * 0.03, 0.6, 0.36], [s * 0.21, 0.54, 0.37], [s * 0.21, 0.33, 0.33], [s * 0.03, 0.27, 0.28]], 0.0125, n(7, 3));
  });
  // the side stand: down only under one that is parked, on the side it leans to
  part(T.none, BLACK, (b) => {
    const [x, y, z] = MOTO_STAND.hinge;
    rod(b, [x, y, z], [0.195, 0.034, -0.17], 0.012, 0.01, n(8, 4));
    b.box(0.2, 0.022, -0.175, 0.05, 0.012, 0.045, { bottom: true });
  }, false, false, true);

  // ---- the engine: a finned barrel, the head on it, the round covers low on either side; dark metal, a little light along its edges
  part(T.none, IRON, (b) => {
    const fins = n(7, 4);
    for (let i = 0; i < fins; i++) {
      const y = 0.43 + (i * 0.225) / (fins - 1);
      const w = i > fins - 3 ? 0.215 : 0.19;
      b.box(0, y, 0.11, w, 0.013, w + 0.02, { bottom: true });
    }
    b.box(0, 0.4, 0.11, 0.14, 0.27, 0.15);
  });
  part(T.chrome, CASE, (b) => {
    shell(b, [[-0.2, 0.06, 0.25, 0.42], [-0.14, 0.09, 0.225, 0.45], [0.06, 0.095, 0.215, 0.45], [0.2, 0.085, 0.225, 0.42], [0.25, 0.04, 0.26, 0.38]], n(16, 7), 2.8);
    b.box(0, 0.662, 0.11, 0.125, 0.035, 0.145);
    // the carburettor, between the head and the air box
    rod(b, [0.02, 0.59, 0.03], [0.02, 0.585, -0.07], 0.034, 0.04, n(12, 6));
  });
  part(T.chrome, '#7d848a', (b) => {
    for (const s of [1, -1] as const) {
      across(b, 0.33, 0.085, s * 0.082, [[0.102, 0], [0.1, 0.018], [0.078, 0.03], [0.03, 0.035], [0, 0.036]], n(26, 10), s);
      across(b, 0.335, -0.105, s * 0.078, [[0.066, 0], [0.062, 0.016], [0.03, 0.026], [0, 0.027]], n(18, 7), s);
    }
  });
  // the pipe out of the head, blued by the heat, round under the engine and into a short round silencer that ends by the back axle
  part(T.chrome, '#8f8478', (b) => tube(b, rich ? curve([[-0.03, 0.59, 0.19], [-0.055, 0.6, 0.28], [-0.095, 0.5, 0.345], [-0.12, 0.34, 0.33], [-0.14, 0.235, 0.24], [-0.15, 0.215, 0.1], [-0.155, 0.222, -0.16]], 3) : [[-0.03, 0.59, 0.21], [-0.095, 0.5, 0.345], [-0.12, 0.34, 0.335], [-0.142, 0.235, 0.26], [-0.158, 0.222, -0.16]], 0.021, n(9, 5)));
  part(T.chrome, CHROME, (b) => {
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(-0.158, 0.223, -0.15), new THREE.Quaternion().setFromUnitVectors(_up, new THREE.Vector3(-0.02, 0.1, -0.82).normalize()), new THREE.Vector3(1, 1, 1)));
    b.lathe(0, 0, [[0.022, 0], [0.036, 0.03], [0.05, 0.09], [0.054, 0.2], [0.054, 0.4], [0.048, 0.47], [0.032, 0.53], [0.028, 0.56]], n(20, 9)).pop();
    // the filler cap, and the rail behind the saddle
    b.cyl(0, 0.982, 0.19, 0.036, 0.032, 0.014, n(18, 9));
    tube(b, rich ? curve([[0.135, 0.79, -0.62], [0.138, 0.85, -0.82], [0.11, 0.9, -0.98], [0, 0.91, -1.02], [-0.11, 0.9, -0.98], [-0.138, 0.85, -0.82], [-0.135, 0.79, -0.62]], 2) : [[0.13, 0.79, -0.64], [0.13, 0.86, -0.86], [0.09, 0.9, -1.0], [-0.09, 0.9, -1.0], [-0.13, 0.86, -0.86], [-0.13, 0.79, -0.64]], 0.011, n(7, 4));
    // the shocks: a polished rod
    for (const s of [1, -1]) rod(b, [s * 0.112, 0.35, -0.63], [s * 0.125, 0.71, -0.53], 0.013, 0.013, n(9, 4));
  });
  part(T.none, BLACK, (b) => {
    // their springs, black, and a can on top; the mouth of the silencer
    for (const s of [1, -1]) {
      const [p, q]: [P3, P3] = [[s * 0.112, 0.35, -0.63], [s * 0.125, 0.71, -0.53]];
      const on = (t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      const coils = n(6, 4);
      for (let i = 0; i < coils; i++) {
        const c = on(0.16 + (i / (coils - 1)) * 0.5);
        b.ellipsoid(c[0], c[1], c[2], 0.033, 0.013, 0.033, n(9, 6), 2);
      }
      rod(b, on(0.7), on(0.98), 0.03, 0.027, n(12, 6), true);
    }
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(-0.158 - 0.02 * 0.678, 0.223 + 0.1 * 0.678, -0.15 - 0.82 * 0.678), new THREE.Quaternion().setFromUnitVectors(_up, new THREE.Vector3(-0.02, 0.1, -0.82).normalize()), new THREE.Vector3(1, 1, 1)));
    b.cyl(0, 0, 0, 0.026, 0.026, 0.004, 12).pop();
  });

  // ---- what turns with the bars: the forks in their boots, the wide bars, the lamp in its bowl, the clock, the mirrors
  front(T.chrome, CHROME, (b) => {
    for (const s of [1, -1]) {
      tube(b, [[s * 0.082, 0.62, 0.56], [s * 0.082, 0.985, 0.405]], 0.02, n(9, 6));
      // the stays that hold the mudguard
      b.bar([s * 0.075, AXLE + 0.02, F], [s * 0.066, 0.5, F + 0.27], 0.01, 3).bar([s * 0.075, AXLE + 0.02, F], [s * 0.066, 0.52, F - 0.26], 0.01, 3);
      tube(b, [[s * 0.03, 1.0, 0.385], [s * 0.13, 1.012, 0.38], [s * 0.2, 1.045, 0.345], [s * 0.265, 1.035, 0.315]], 0.0125, n(8, 5));
      // the mirror's stalk, up out of the bar and into its back; the ring round its glass
      tube(b, rich ? curve([[s * 0.225, 1.045, 0.335], [s * 0.245, 1.12, 0.35], [s * 0.29, 1.175, 0.35], [s * 0.325, 1.205, 0.335]], 3) : [[s * 0.225, 1.045, 0.335], [s * 0.26, 1.14, 0.35], [s * 0.325, 1.205, 0.335]], 0.0085, n(7, 4));
      b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.335, 1.225, 0.309));
      b.lathe(0, 0, [[0.052, -0.004], [0.058, 0], [0.059, 0.006], [0.056, 0.01]], n(24, 12)).pop();
      b.bar([s * 0.24, 1.035, 0.36], [s * 0.36, 1.02, 0.325], 0.012, n(6, 4));
    }
    b.box(0, 0.965, 0.405, 0.2, 0.024, 0.075, { bottom: true });
    // the lamp's rim and the clock's
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, [[0.1, -0.012], [0.113, 0.004], [0.115, 0.022], [0.106, 0.038], [0.096, 0.036]], n(32, 16)).pop();
    b.pushMatrix(new THREE.Matrix4().makeRotationX(-0.55).setPosition(0, 1.01, 0.445));
    b.lathe(0, 0, [[0.052, 0], [0.056, 0.03], [0.05, 0.038]], n(18, 10)).pop();
  });
  front(T.none, BLACK, (b) => {
    for (const s of [1, -1]) {
      // gaiters, sliders, grips, the backs of the mirrors
      tube(b, [[s * 0.082, AXLE - 0.01, F + 0.005], [s * 0.082, 0.62, 0.56]], 0.027, n(9, 6));
      tube(b, [[s * 0.262, 1.034, 0.316], [s * 0.385, 1.026, 0.272]], 0.0235, n(9, 6));
      // (bowed forward, away from the rider: from ahead one looks at this, not through it)
      b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.335, 1.225, 0.318));
      b.lathe(0, 0, [[0.057, 0], [0.056, 0.008], [0.04, 0.022], [0.018, 0.029], [0, 0.03]], n(24, 12)).pop();
    }
    b.pushMatrix(new THREE.Matrix4().makeRotationX(-0.55).setPosition(0, 1.01, 0.445));
    b.cyl(0, 0, 0, 0.05, 0.05, 0.034, n(16, 9)).pop();
  });
  front(T.paint, '#ffffff', (b) => {
    // the lamp's bowl
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, [[0.0, -0.165], [0.045, -0.155], [0.085, -0.115], [0.105, -0.05], [0.106, 0.004]], n(28, 14)).pop();
  });
  // the lamp's glass: a clear dome with the sky in it over a dark bowl, its bright middle the bulb's own, a fluted ring between the two
  const lens = (b: GeoBuilder, profile: readonly P2[], sides: number) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, profile, sides).pop();
  };
  front(T.chrome, '#93a4ae', (b) => lens(b, [[0.098, 0.03], [0.09, 0.043], [0.078, 0.053]], n(32, 16)));
  front(T.chrome, '#c3d0d6', (b) => lens(b, [[0.078, 0.053], [0.062, 0.049], [0.05, 0.055]], n(32, 16)));
  front(T.lamp, '#f4ecd2', (b) => lens(b, [[0.05, 0.055], [0.036, 0.062], [0.018, 0.066], [0, 0.067]], n(24, 12)));
  front(T.chrome, '#aebac2', (b) => {
    // the glass of the mirrors, to the rider
    for (const s of [1, -1]) {
      b.pushMatrix(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s * 0.335, 1.225, 0.311));
      b.cyl(0, 0, 0, 0.054, 0.054, 0.002, n(24, 12)).pop();
    }
  });
  // the blinkers: each a short amber glass in a black cup, on a stalk off the forks and off the tail
  const blinker = (b: GeoBuilder, x: number, y: number, z: number, way: 1 | -1, glass: boolean) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX((way * Math.PI) / 2).setPosition(x, y, z));
    if (glass) b.lathe(0, 0, [[0.0235, 0.0], [0.022, 0.01], [0.013, 0.018], [0, 0.02]], n(16, 8));
    else b.lathe(0, 0, [[0, -0.038], [0.014, -0.034], [0.0225, -0.016], [0.0255, 0.004], [0.0235, 0.004]], n(16, 8));
    b.pop();
  };
  front(T.none, BLACK, (b) => { for (const s of [1, -1]) { rod(b, [s * 0.085, 0.885, 0.455], [s * 0.15, 0.885, 0.475], 0.0075, 0.0075, n(7, 4)); blinker(b, s * 0.163, 0.885, 0.485, 1, false); } });
  front(T.none, '#d9780f', (b) => { for (const s of [1, -1]) blinker(b, s * 0.163, 0.885, 0.489, 1, true); });

  // ---- behind: the lamp on its bracket, two more amber ones, the plate
  part(T.none, BLACK, (b) => { for (const s of [1, -1]) { rod(b, [s * 0.06, 0.7, -0.95], [s * 0.132, 0.7, -0.965], 0.0075, 0.0075, n(7, 4)); blinker(b, s * 0.145, 0.7, -0.965, -1, false); } b.box(0, 0.55, -1.005, 0.05, 0.13, 0.02, { bottom: true }); });
  part(T.none, '#d9780f', (b) => { for (const s of [1, -1]) blinker(b, s * 0.145, 0.7, -0.969, -1, true); });
  part(T.chrome, CHROME, (b) => b.ellipsoid(0, 0.7, -0.985, 0.058, 0.05, 0.04, n(18, 9), 6));
  part(T.lamp, '#d02a22', (b) => b.ellipsoid(0, 0.7, -1.01, 0.05, 0.042, 0.03, n(18, 9), 6));
  part(T.none, '#f3f1ea', (b) => b.box(0, 0.5, -1.02, 0.19, 0.1, 0.012, { bottom: true }));
  part(T.none, '#23262b', (b) => b.box(-0.045, 0.53, -1.0275, 0.066, 0.04, 0.004).box(0.045, 0.53, -1.0275, 0.066, 0.04, 0.004));
}
