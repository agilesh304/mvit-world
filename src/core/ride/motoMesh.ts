import * as THREE from 'three';
import type { GeoBuilder, P2, P3 } from '../world/geo';

/**
 * The motorbike one rides here, by its pieces: a single-cylinder roadster of the old upright kind, no maker's and with no name on it. Round tyres on chrome rims
 * with their spokes, mudguards that follow the wheels, a drop of a tank with a gold line, a stitched saddle, an engine with its fins, one long chrome silencer.
 * It stands in its own frame (+Z ahead, the ground at 0, its left at +X). What a rider touches is where bicycle.ts `SEATS.moto` has it: the grips at
 * (0.31, 1.03, 0.3), the pegs at 0.33, the saddle's top at 0.8. `rich` false (Fast): the same machine with fewer corners
 */
export const MOTO_WHEELS = { front: 0.7, rear: -0.62, r: 0.315 } as const;
/** What colours or shines on a piece; trafficMesh.ts says what each does */
export interface MotoTints { none: number; paint: number; lamp: number; chrome: number }
type Part = (tint: number, hex: string, draw: (b: GeoBuilder) => void, turns?: boolean, spins?: boolean) => void;

const BLACK = '#1b1c1f';
const RUBBER = '#141517';
const SADDLE = '#2a1f19';
const CHROME = '#d3d8dc';
const ALLOY = '#a7adb2';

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
/** A tube along points, its joints closed by a ball */
function tube(b: GeoBuilder, pts: readonly P3[], r: number, sides: number): void {
  for (let i = 1; i < pts.length; i++) {
    b.bar(pts[i - 1], pts[i], r * 2, sides);
    if (i < pts.length - 1 && sides > 7) b.ellipsoid(pts[i][0], pts[i][1], pts[i][2], r, r, r, sides, 3);
  }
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
    put(T.none, RUBBER, (b) => hoop(b, z, 0.262, 0.053, wide, n(24, 13), n(7, 4)), undefined, true);
    put(T.chrome, CHROME, (b) => {
      hoop(b, z, 0.206, 0.013, wide * 0.72, n(20, 10), n(4, 3));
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
  front(T.chrome, '#aeb4b9', (b) => across(b, AXLE, F, 0.052, [[0.115, 0], [0.115, 0.007], [0.075, 0.007]], n(20, 12)), true, true);

  // ---- paint: the mudguards, the drop of a tank, the boxes under the saddle
  front(T.paint, '#ffffff', (b) => guard(b, F, 0.345, 0.057, 0.42, 2.8, n(14, 7)));
  part(T.paint, '#ffffff', (b) => {
    guard(b, B, 0.362, 0.078, 0.72, 3.25, n(14, 7));
    shell(b, [[-0.17, 0.05, 0.755, 0.8], [-0.13, 0.088, 0.735, 0.85], [-0.02, 0.132, 0.705, 0.92], [0.1, 0.162, 0.69, 0.965], [0.2, 0.172, 0.685, 0.985], [0.3, 0.158, 0.695, 0.975], [0.38, 0.118, 0.725, 0.94], [0.425, 0.06, 0.775, 0.885]], n(16, 9), 2.35);
    for (const s of [1, -1]) {
      b.push(s * 0.108, 0, 0);
      shell(b, [[-0.44, 0.012, 0.5, 0.6], [-0.4, 0.03, 0.455, 0.665], [-0.28, 0.04, 0.435, 0.69], [-0.17, 0.03, 0.455, 0.67], [-0.14, 0.012, 0.5, 0.62]], n(10, 5), 3);
      b.pop();
    }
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

  // ---- the frame, the swing arm, the pegs, the stand, the chain's case
  part(T.none, BLACK, (b) => {
    const k = n(6, 4);
    tube(b, [[0, 0.9, 0.4], [0, 0.6, 0.345], [0, 0.29, 0.27], [0, 0.23, 0.1], [0, 0.25, -0.2]], 0.024, k);
    tube(b, [[0, 0.72, 0.3], [0, 0.71, -0.42]], 0.022, k);
    for (const s of [1, -1]) {
      tube(b, [[s * 0.05, 0.25, -0.18], [s * 0.09, 0.7, -0.4], [s * 0.1, 0.76, -0.86]], 0.014, k);
      tube(b, [[s * 0.075, AXLE, B], [s * 0.08, 0.31, -0.18]], 0.019, k);
      b.bar([s * 0.1, 0.33, -0.02], [s * 0.255, 0.33, -0.02], 0.036, k).bar([s * 0.1, 0.38, -0.42], [s * 0.22, 0.38, -0.42], 0.03, k);
    }
    shell(b, [[-0.66, 0.008, 0.26, 0.37], [-0.6, 0.016, 0.245, 0.385], [-0.2, 0.016, 0.265, 0.375], [-0.14, 0.008, 0.29, 0.35]].map((r) => [r[0], r[1], r[2], r[3]] as const), 6);
    b.bar([-0.09, 0.25, -0.12], [-0.17, 0.05, -0.2], 0.02, 4);
    // the carburettor's mouth and the horn
    b.ellipsoid(0.03, 0.57, -0.06, 0.05, 0.05, 0.075, 8, 5).ellipsoid(0, 0.62, 0.42, 0.045, 0.045, 0.025, 9, 4);
  });

  // ---- the engine: a finned barrel, the head on it, the round covers low on either side
  part(T.none, ALLOY, (b) => {
    const fins = n(7, 3);
    for (let i = 0; i < fins; i++) {
      const y = 0.43 + (i * 0.215) / (fins - 1);
      const w = i > fins - 3 ? 0.215 : 0.19;
      b.box(0, y, 0.11, w, 0.012, w + 0.02, { bottom: true });
    }
    b.box(0, 0.4, 0.11, 0.135, 0.27, 0.145);
    shell(b, [[-0.2, 0.06, 0.25, 0.42], [-0.14, 0.09, 0.225, 0.45], [0.06, 0.095, 0.215, 0.45], [0.2, 0.085, 0.225, 0.42], [0.25, 0.04, 0.26, 0.38]], n(12, 6), 3);
  });
  part(T.chrome, CHROME, (b) => {
    for (const s of [1, -1] as const) {
      across(b, 0.33, 0.085, s * 0.085, [[0.102, 0], [0.1, 0.022], [0.078, 0.04], [0.03, 0.047], [0, 0.048]], n(18, 8), s);
      across(b, 0.335, -0.105, s * 0.08, [[0.066, 0], [0.062, 0.02], [0.03, 0.032], [0, 0.033]], n(14, 6), s);
    }
    b.box(0, 0.652, 0.11, 0.12, 0.035, 0.14);
    // the pipe out of the head, round under the engine and into one long silencer, a little up to the back
    tube(b, [[-0.03, 0.59, 0.21], [-0.06, 0.585, 0.29], [-0.095, 0.5, 0.345], [-0.12, 0.34, 0.335], [-0.142, 0.235, 0.26], [-0.152, 0.215, 0.12], [-0.158, 0.225, -0.2]], 0.021, n(8, 5));
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(-0.158, 0.223, -0.17), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.02, 0.11, -0.82).normalize()), new THREE.Vector3(1, 1, 1)));
    b.lathe(0, 0, [[0.022, 0], [0.047, 0.09], [0.05, 0.62], [0.043, 0.72], [0.034, 0.76]], n(14, 7)).pop();
    // the shocks' springs and the rail behind the saddle
    for (const s of [1, -1]) {
      const [p, q]: [P3, P3] = [[s * 0.105, 0.35, -0.63], [s * 0.118, 0.72, -0.52]];
      b.bar(p, q, 0.026, n(6, 4));
      const coils = n(5, 3);
      for (let i = 0; i < coils; i++) {
        const t = 0.22 + (i / (coils - 1)) * 0.56;
        b.ellipsoid(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, 0.032, 0.015, 0.032, n(7, 5), n(3, 2));
      }
    }
    tube(b, [[0.13, 0.79, -0.64], [0.13, 0.86, -0.86], [0.09, 0.9, -1.0], [-0.09, 0.9, -1.0], [-0.13, 0.86, -0.86], [-0.13, 0.79, -0.64]], 0.011, n(6, 4));
    // the filler cap, and a bar round the engine for the day it falls over
    b.cyl(0, 0.982, 0.19, 0.036, 0.032, 0.014, n(14, 8));
    tube(b, [[0.03, 0.6, 0.36], [0.2, 0.56, 0.37], [0.235, 0.44, 0.36], [0.2, 0.3, 0.32], [0.03, 0.28, 0.28]], 0.012, n(5, 3));
    tube(b, [[-0.03, 0.6, 0.36], [-0.2, 0.56, 0.37], [-0.235, 0.44, 0.36], [-0.2, 0.3, 0.32], [-0.03, 0.28, 0.28]], 0.012, n(5, 3));
  });
  part(T.none, BLACK, (b) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX(-1.44).setPosition(-0.1765, 0.3245, -0.925));
    b.cyl(0, 0, 0, 0.03, 0.03, 0.008, 10).pop();
  });

  // ---- what turns with the bars: the forks in their boots, the wide bars, the lamp in its bowl, the clock, the mirrors
  front(T.chrome, CHROME, (b) => {
    for (const s of [1, -1]) {
      tube(b, [[s * 0.082, 0.62, 0.56], [s * 0.082, 0.985, 0.405]], 0.02, n(9, 6));
      // the stays that hold the mudguard
      b.bar([s * 0.075, AXLE + 0.02, F], [s * 0.066, 0.5, F + 0.27], 0.01, 3).bar([s * 0.075, AXLE + 0.02, F], [s * 0.066, 0.52, F - 0.26], 0.01, 3);
      tube(b, [[s * 0.03, 1.0, 0.385], [s * 0.13, 1.012, 0.38], [s * 0.2, 1.045, 0.345], [s * 0.265, 1.035, 0.315]], 0.0125, n(8, 5));
      tube(b, [[s * 0.215, 1.045, 0.335], [s * 0.245, 1.14, 0.335], [s * 0.315, 1.215, 0.32]], 0.0068, n(5, 3));
      b.bar([s * 0.24, 1.035, 0.36], [s * 0.36, 1.02, 0.325], 0.012, 4);
    }
    b.box(0, 0.965, 0.405, 0.2, 0.024, 0.075, { bottom: true });
    // the lamp's rim and the clock's
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, [[0.1, -0.01], [0.112, 0.008], [0.108, 0.03], [0.096, 0.034]], n(24, 11)).pop();
    b.pushMatrix(new THREE.Matrix4().makeRotationX(-0.55).setPosition(0, 1.01, 0.445));
    b.lathe(0, 0, [[0.052, 0], [0.056, 0.03], [0.05, 0.038]], n(18, 10)).pop();
  });
  front(T.none, BLACK, (b) => {
    for (const s of [1, -1]) {
      // gaiters, sliders, grips, the backs of the mirrors
      tube(b, [[s * 0.082, AXLE - 0.01, F + 0.005], [s * 0.082, 0.62, 0.56]], 0.027, n(9, 6));
      tube(b, [[s * 0.262, 1.034, 0.316], [s * 0.385, 1.026, 0.272]], 0.0235, n(9, 6));
      b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.33, 1.245, 0.325));
      b.lathe(0, 0, [[0.0, -0.03], [0.035, -0.022], [0.062, -0.002], [0.064, 0.012]], n(18, 8)).pop();
    }
    b.pushMatrix(new THREE.Matrix4().makeRotationX(-0.55).setPosition(0, 1.01, 0.445));
    b.cyl(0, 0, 0, 0.05, 0.05, 0.034, n(16, 9)).pop();
  });
  front(T.paint, '#ffffff', (b) => {
    // the lamp's bowl
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, [[0.0, -0.165], [0.045, -0.155], [0.085, -0.115], [0.105, -0.05], [0.106, 0.004]], n(20, 9)).pop();
  });
  front(T.lamp, '#fff6d8', (b) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.05).setPosition(0, 0.893, 0.565));
    b.lathe(0, 0, [[0.097, 0.026], [0.075, 0.042], [0.035, 0.05], [0, 0.052]], n(20, 9)).pop();
  });
  front(T.chrome, '#e6ebee', (b) => {
    // the glass of the mirrors, to the rider
    for (const s of [1, -1]) {
      b.pushMatrix(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s * 0.33, 1.245, 0.3125));
      b.cyl(0, 0, 0, 0.057, 0.057, 0.002, n(18, 10)).pop();
    }
  });
  front(T.none, '#e88a1a', (b) => { for (const s of [1, -1]) b.ellipsoid(s * 0.165, 0.9, 0.47, 0.032, 0.03, 0.036, n(9, 6), 4); });

  // ---- behind: the lamp on its bracket, two more amber ones, the plate
  part(T.none, '#e88a1a', (b) => { for (const s of [1, -1]) b.ellipsoid(s * 0.145, 0.685, -0.965, 0.03, 0.028, 0.034, n(9, 6), 4); });
  part(T.chrome, CHROME, (b) => b.bar([-0.13, 0.685, -0.955], [0.13, 0.685, -0.955], 0.014, 4).ellipsoid(0, 0.7, -0.972, 0.058, 0.052, 0.04, n(12, 8), 5));
  part(T.lamp, '#d02a22', (b) => b.ellipsoid(0, 0.7, -1.0, 0.048, 0.042, 0.028, n(12, 8), 5));
  part(T.none, '#f3f1ea', (b) => b.box(0, 0.5, -1.035, 0.2, 0.115, 0.012, { bottom: true }));
  part(T.none, '#23262b', (b) => b.box(-0.045, 0.535, -1.0425, 0.07, 0.045, 0.004).box(0.045, 0.535, -1.0425, 0.07, 0.045, 0.004));
}
