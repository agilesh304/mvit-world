import * as THREE from 'three';
import { GeoBuilder, SURF, type P2, type P3 } from '../world/geo';
import { sharedUniforms } from '../world/materials';
import type { TrafficKind } from './rideRules';

/**
 * Everything on the road during a Campus Ride: scooters with a helmeted rider, green-and-yellow autos, hatchbacks, the college bus, motorcycles and
 * cycles. One instanced mesh and so one draw call per kind on the road (at most six, all on one material: the campus's own people and animals are
 * away while someone rides), plus one for the soft ovals under them. Each stands in its own frame: +Z ahead, the ground at 0, its left at +X.
 * `iPaint` colours the body, `iShirt` the rider
 */
export const TRAFFIC_KINDS: readonly TrafficKind[] = ['scooter', 'auto', 'car', 'bus', 'bike', 'cycle', 'lorry'];
/** The player's own, from behind, and at most sixteen others */
export const RIDE_VEHICLES_MAX = 17;

/** `lamp`: glows after dark */
const TINT = { none: 0, paint: 1, shirt: 2, lamp: 3 } as const;
const TYRE = '#17181b';
const DARK = '#24262a';
const STEEL = '#8b9198';
const GLASS = '#26323b';
const SKINS = ['#b9835a', '#9c6a45', '#c69068', '#8a5a3a'] as const;

/** `turns`: it goes with the bars (only the motorbike says so: the other two are told apart by where a piece is, world/mountMesh.ts) */
type Part = (tint: number, hex: string, draw: (b: GeoBuilder) => void, turns?: boolean) => void;

/** A limb or a tube between two points, `r0` thick at the first */
function limb(b: GeoBuilder, a: P3, c: P3, r0: number, r1: number, sides = 5): void {
  const dir = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const len = dir.length();
  if (len < 1e-4) return;
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...a), q, new THREE.Vector3(1, 1, 1)));
  b.cyl(0, 0, 0, r0, r1, len, sides, { top: false });
  b.pop();
}

/** A wheel standing in the YZ plane: tread and two faces, the hub lighter */
function wheel(part: Part, x: number, z: number, r: number, w: number, seg: number, hub = STEEL): void {
  part(TINT.none, TYRE, (b) => {
    for (let i = 0; i < seg; i++) {
      const [a0, a1] = [(i / seg) * Math.PI * 2, ((i + 1) / seg) * Math.PI * 2];
      const p = (a: number, dx: number): P3 => [x + dx, r + Math.sin(a) * r, z + Math.cos(a) * r];
      const n = (a: number): P3 => [0, Math.sin(a), Math.cos(a)];
      b.quad(p(a0, -w / 2), p(a0, w / 2), p(a1, w / 2), p(a1, -w / 2), undefined, [n(a0), n(a0), n(a1), n(a1)]);
    }
  });
  for (const [rr, hex, out] of [[r, TYRE, 0], [r * 0.6, hub, 0.006]] as const) part(TINT.none, hex, (b) => {
    for (const s of [1, -1]) {
      const mid = b.vert([x + s * (w / 2 + out), r, z], [s, 0, 0], 0, 0);
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 * -s;
        b.vert([x + s * (w / 2 + out), r + Math.sin(a) * rr, z + Math.cos(a) * rr], [s, 0, 0], 0, 0);
        if (i > 0) b.tri(mid, mid + i, mid + i + 1);
      }
    }
  });
}

/** A body made of cross-sections along Z: each [z, half width, bottom, top]; its ends closed */
function hull(b: GeoBuilder, rows: ReadonlyArray<readonly [number, number, number, number]>, x = 0): void {
  for (let i = 0; i < rows.length - 1; i++) {
    const [z0, w0, a0, t0] = rows[i];
    const [z1, w1, a1, t1] = rows[i + 1];
    b.quad([x + w0, a0, z0], [x + w0, t0, z0], [x + w1, t1, z1], [x + w1, a1, z1]);
    b.quad([x - w1, a1, z1], [x - w1, t1, z1], [x - w0, t0, z0], [x - w0, a0, z0]);
    b.quad([x + w0, t0, z0], [x - w0, t0, z0], [x - w1, t1, z1], [x + w1, t1, z1]);
  }
  const [f, r] = [rows[rows.length - 1], rows[0]];
  b.quad([x - f[1], f[2], f[0]], [x + f[1], f[2], f[0]], [x + f[1], f[3], f[0]], [x - f[1], f[3], f[0]]);
  b.quad([x + r[1], r[2], r[0]], [x - r[1], r[2], r[0]], [x - r[1], r[3], r[0]], [x + r[1], r[3], r[0]]);
}

/** Someone riding: seated at (y, z), hands on the grips, feet at `feet`. `helmet`: its colour is the paint's; a cyclist goes without */
function rider(part: Part, o: { y: number; z: number; grips: P3; feet: P3; lean: number; helmet: boolean; pack: string | null; skin: string; trousers: string }): void {
  const { y, z, lean } = o;
  const neck: P3 = [0, y + 0.52, z + lean];
  part(TINT.shirt, '#ffffff', (b) => {
    // the back: narrower at the waist, round at the shoulders
    const rows: ReadonlyArray<readonly [number, number, number]> = [[0, 0.15, 0.105], [0.24, 0.17, 0.115], [0.42, 0.195, 0.11], [0.52, 0.1, 0.07]];
    const ring = (k: number, i: number): P3 => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const [h, w, d] = rows[k];
      return [Math.cos(a) * w, y + h, z + lean * (h / 0.52) + Math.sin(a) * d];
    };
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
      const n: P3 = [Math.cos(a), k === 2 ? 0.9 : 0.05, Math.sin(a)];
      b.quad(ring(k, i + 1), ring(k, i), ring(k + 1, i), ring(k + 1, i + 1), undefined, [n, n, n, n]);
    }
    for (const s of [1, -1]) limb(b, [s * 0.185, y + 0.44, z + lean * 0.86], [s * (o.grips[0] * 0.72 + 0.09), y + 0.25, z + lean + 0.13], 0.056, 0.05);
  });
  part(TINT.none, o.skin, (b) => {
    for (const s of [1, -1]) {
      limb(b, [s * (o.grips[0] * 0.72 + 0.09), y + 0.25, z + lean + 0.13], [s * o.grips[0], o.grips[1] + 0.02, o.grips[2] - 0.02], 0.043, 0.034);
      b.ellipsoid(s * o.grips[0], o.grips[1] + 0.02, o.grips[2], 0.045, 0.036, 0.045, 5, 3);
    }
    b.cyl(0, neck[1] - 0.03, neck[2], 0.05, 0.05, 0.1, 5, { top: false });
    if (!o.helmet) b.ellipsoid(0, neck[1] + 0.17, neck[2] + 0.02, 0.095, 0.12, 0.105, 7, 5);
  });
  if (o.helmet) {
    part(TINT.paint, '#ffffff', (b) => b.ellipsoid(0, neck[1] + 0.18, neck[2] + 0.015, 0.128, 0.14, 0.145, 8, 6));
    part(TINT.none, '#101418', (b) => b.ellipsoid(0, neck[1] + 0.165, neck[2] + 0.062, 0.115, 0.058, 0.115, 9, 4));
  } else part(TINT.none, '#171412', (b) => b.ellipsoid(0, neck[1] + 0.215, neck[2] - 0.008, 0.106, 0.098, 0.115, 7, 4));
  part(TINT.none, o.trousers, (b) => {
    for (const s of [1, -1]) {
      const knee: P3 = [s * (Math.abs(o.feet[0]) + 0.05), Math.max(y + 0.02, o.feet[1] + 0.38), o.feet[2] + 0.02];
      limb(b, [s * 0.09, y + 0.06, z + 0.02], knee, 0.082, 0.064);
      limb(b, knee, [s * o.feet[0], o.feet[1] + 0.05, o.feet[2] - 0.06], 0.062, 0.045);
    }
  });
  part(TINT.none, '#e8e6df', (b) => {
    for (const s of [1, -1]) b.box(s * o.feet[0], o.feet[1], o.feet[2] - 0.02, 0.085, 0.075, 0.23);
  });
  if (o.pack) part(TINT.none, o.pack, (b) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.atan2(lean, 0.52)).setPosition(0, y + 0.12, z + lean * 0.2 - 0.17));
    hull(b, [[-0.1, 0.12, 0.02, 0.34], [-0.05, 0.15, 0, 0.4], [0.07, 0.15, 0, 0.4]]);
    b.pop();
  });
}

function scooter(part: Part, parked = false): void {
  wheel(part, 0, 0.62, 0.235, 0.1, 10);
  wheel(part, 0, -0.56, 0.235, 0.11, 10);
  part(TINT.paint, '#ffffff', (b) => {
    // the rear: side panels swelling under the seat, pulled in at the tail
    hull(b, [[-0.86, 0.09, 0.5, 0.7], [-0.72, 0.17, 0.34, 0.76], [-0.42, 0.2, 0.28, 0.75], [-0.12, 0.17, 0.26, 0.68], [0.0, 0.15, 0.24, 0.32]]);
    // the footboard and the front apron rising to the headset
    hull(b, [[-0.02, 0.16, 0.22, 0.3], [0.34, 0.17, 0.22, 0.29]]);
    const apron = (y: number, z: number, w: number): [P3, P3] => [[w, y, z], [-w, y, z]];
    const rows = [apron(0.28, 0.38, 0.19), apron(0.5, 0.44, 0.22), apron(0.78, 0.42, 0.18), apron(0.9, 0.38, 0.11)];
    for (let i = 0; i < 3; i++) {
      const [l0, r0] = rows[i];
      const [l1, r1] = rows[i + 1];
      const f = (p: P3): P3 => [p[0] * 0.82, p[1], p[2] + 0.12];
      b.quad(f(r0), f(l0), f(l1), f(r1)).quad(l0, r0, r1, l1).quad(l0, l1, f(l1), f(l0)).quad(r1, r0, f(r0), f(r1));
    }
    // the front mudguard and the headset with its lamp
    hull(b, [[0.42, 0.06, 0.44, 0.5], [0.62, 0.075, 0.48, 0.55], [0.82, 0.06, 0.4, 0.46]]);
    hull(b, [[0.26, 0.15, 0.93, 1.0], [0.38, 0.17, 0.88, 1.03], [0.5, 0.11, 0.9, 0.99]]);
  });
  part(TINT.none, DARK, (b) => {
    hull(b, [[-0.74, 0.12, 0.75, 0.83], [-0.4, 0.155, 0.74, 0.83], [-0.02, 0.12, 0.68, 0.77]]);
    b.bar([-0.33, 0.98, 0.3], [-0.16, 0.98, 0.34], 0.055, 5).bar([0.33, 0.98, 0.3], [0.16, 0.98, 0.34], 0.055, 5);
    for (const s of [1, -1]) {
      b.bar([s * 0.19, 1.0, 0.35], [s * 0.3, 1.2, 0.33], 0.016, 3);
      b.box(s * 0.32, 1.17, 0.33, 0.13, 0.09, 0.03);
    }
    b.box(0.13, 0.2, -0.56, 0.05, 0.09, 0.5);
  });
  part(TINT.lamp, '#fff6d8', (b) => b.box(0, 0.91, 0.5, 0.17, 0.07, 0.03));
  part(TINT.lamp, '#c42420', (b) => b.box(0, 0.56, -0.87, 0.15, 0.09, 0.03));
  part(TINT.none, '#f3f1ea', (b) => b.box(0, 0.38, -0.84, 0.2, 0.1, 0.015));
  if (!parked) rider(part, { y: 0.82, z: -0.3, grips: [0.27, 0.99, 0.31], feet: [0.12, 0.3, 0.16], lean: 0.08, helmet: true, pack: '#2c4a66', skin: SKINS[0], trousers: '#2b3445' });
}

/** The Bengaluru auto: green below, a yellow hood, one wheel in front, open sides, the driver in khaki */
function auto(part: Part, parked = false): void {
  wheel(part, 0, 0.98, 0.25, 0.12, 9);
  for (const s of [1, -1]) wheel(part, s * 0.5, -0.72, 0.25, 0.13, 9);
  part(TINT.paint, '#ffffff', (b) => {
    // the tub: floor to the seat line behind, a low sill at the doors, the nose narrowing over the front wheel
    hull(b, [[-1.22, 0.5, 0.36, 0.98], [-1.1, 0.56, 0.3, 1.02], [-0.42, 0.57, 0.28, 0.92]]);
    hull(b, [[-0.42, 0.57, 0.28, 0.42], [0.42, 0.54, 0.28, 0.42]]);
    hull(b, [[0.4, 0.54, 0.28, 0.9], [0.62, 0.5, 0.28, 0.94], [0.95, 0.34, 0.4, 0.86], [1.2, 0.17, 0.5, 0.74]]);
    hull(b, [[0.78, 0.11, 0.42, 0.56], [1.0, 0.13, 0.46, 0.58], [1.24, 0.1, 0.36, 0.44]]);
  });
  part(TINT.none, '#f2c011', (b) => {
    // the hood: round over the top, down the back
    const arch: P2[] = [[0.57, 0.92], [0.57, 1.44], [0.48, 1.66], [0.26, 1.75], [-0.26, 1.75], [-0.48, 1.66], [-0.57, 1.44], [-0.57, 0.92]];
    const z = [-1.14, -0.46, 0.5];
    for (let i = 1; i < arch.length - 2; i++) for (let k = 0; k < 2; k++) {
      const [a, c] = [arch[i], arch[i + 1]];
      b.quad([a[0], a[1], z[k + 1]], [a[0], a[1], z[k]], [c[0], c[1], z[k]], [c[0], c[1], z[k + 1]]);
    }
    for (const s of [1, -1]) {
      const [x, y0, y1] = [s * 0.57, 0.92, 1.44];
      const q: [P3, P3, P3, P3] = [[x, y0, -0.5], [x, y0, -1.14], [x, y1, -1.14], [x, y1, -0.46]];
      if (s > 0) b.quad(...q);
      else b.quad(q[1], q[0], q[3], q[2]);
    }
    b.quad([0.57, 0.96, -1.14], [-0.57, 0.96, -1.14], [-0.57, 1.44, -1.14], [0.57, 1.44, -1.14]);
    b.quad([0.57, 1.44, -1.14], [-0.57, 1.44, -1.14], [-0.26, 1.75, -1.14], [0.26, 1.75, -1.14]);
    // and its round corners
    b.quad([0.57, 1.44, -1.14], [0.26, 1.75, -1.14], [0.48, 1.66, -1.14], [0.48, 1.66, -1.14]);
    b.quad([-0.57, 1.44, -1.14], [-0.48, 1.66, -1.14], [-0.26, 1.75, -1.14], [-0.26, 1.75, -1.14]);
  });
  part(TINT.none, '#2b2a26', (b) => {
    // under the hood: its dark lining, and the bench behind
    b.quad([0.55, 1.42, -1.12], [0.55, 1.42, 0.5], [-0.55, 1.42, 0.5], [-0.55, 1.42, -1.12]);
    b.box(0, 0.42, -0.85, 1.04, 0.26, 0.44).box(0, 0.6, -1.05, 1.04, 0.5, 0.1);
    b.box(0, 0.42, 0.12, 0.46, 0.3, 0.3);
    for (const s of [1, -1]) b.bar([s * 0.5, 0.92, 0.6], [s * 0.52, 1.46, 0.48], 0.045, 4).bar([s * 0.56, 0.42, -0.44], [s * 0.56, 1.46, -0.46], 0.035, 4);
  });
  part(TINT.none, GLASS, (b) => b.quad([-0.47, 0.95, 0.605], [0.47, 0.95, 0.605], [0.49, 1.42, 0.5], [-0.49, 1.42, 0.5]));
  part(TINT.lamp, '#fff6d8', (b) => { for (const s of [1, -1]) b.box(s * 0.36, 0.72, 0.8, 0.13, 0.13, 0.1); });
  part(TINT.lamp, '#c42420', (b) => { for (const s of [1, -1]) b.box(s * 0.43, 0.58, -1.23, 0.11, 0.13, 0.03); });
  part(TINT.none, '#f2c011', (b) => b.box(0, 0.46, -1.24, 0.36, 0.13, 0.02));
  part(TINT.none, '#1b1b1b', (b) => b.box(0, 0.79, -1.235, 0.7, 0.13, 0.02));
  if (parked) return;
  // the driver, by his shirt and a head over the bar: the hood hides the rest
  part(TINT.none, '#a98d55', (b) => hull(b, [[0.0, 0.17, 0.72, 1.2], [0.2, 0.19, 0.72, 1.22]]));
  part(TINT.none, SKINS[1], (b) => {
    b.ellipsoid(0, 1.34, 0.12, 0.09, 0.115, 0.1, 6, 4);
    for (const s of [1, -1]) limb(b, [s * 0.2, 1.12, 0.12], [s * 0.24, 0.98, 0.46], 0.045, 0.035, 4);
  });
  part(TINT.none, '#171412', (b) => b.ellipsoid(0, 1.385, 0.09, 0.1, 0.09, 0.105, 6, 4));
}

/** A hatchback, its glass dark */
function car(part: Part): void {
  for (const s of [1, -1]) for (const z of [-1.06, 1.06]) wheel(part, s * 0.64, z, 0.29, 0.19, 9);
  part(TINT.paint, '#ffffff', (b) => {
    hull(b, [[-1.68, 0.66, 0.3, 0.7], [-1.62, 0.72, 0.26, 0.92], [-0.5, 0.75, 0.24, 0.95], [0.72, 0.75, 0.24, 0.93], [1.5, 0.7, 0.26, 0.74], [1.68, 0.6, 0.3, 0.56]]);
    b.quad([0.56, 1.42, 0.12], [0.56, 1.44, -1.02], [-0.56, 1.44, -1.02], [-0.56, 1.42, 0.12]);
  });
  part(TINT.none, GLASS, (b) => {
    const [r0, r1, f1, f0]: P2[] = [[-1.58, 0.92], [-1.02, 1.44], [0.12, 1.42], [0.86, 0.92]];
    const [w, t] = [0.72, 0.56];
    b.quad([w, r0[1], r0[0]], [-w, r0[1], r0[0]], [-t, r1[1], r1[0]], [t, r1[1], r1[0]]);
    b.quad([-w, f0[1], f0[0]], [w, f0[1], f0[0]], [t, f1[1], f1[0]], [-t, f1[1], f1[0]]);
    b.quad([w, f0[1], f0[0]], [w, r0[1], r0[0]], [t, r1[1], r1[0]], [t, f1[1], f1[0]]);
    b.quad([-w, r0[1], r0[0]], [-w, f0[1], f0[0]], [-t, f1[1], f1[0]], [-t, r1[1], r1[0]]);
  });
  part(TINT.paint, '#ffffff', (b) => { for (const s of [1, -1]) b.bar([s * 0.735, 0.93, -0.4], [s * 0.575, 1.43, -0.42], 0.075, 4).box(s * 0.82, 0.96, 0.62, 0.15, 0.11, 0.09); });
  part(TINT.lamp, '#fff6d8', (b) => { for (const s of [1, -1]) b.box(s * 0.47, 0.54, 1.62, 0.26, 0.12, 0.08); });
  part(TINT.lamp, '#c42420', (b) => { for (const s of [1, -1]) b.box(s * 0.56, 0.66, -1.67, 0.2, 0.15, 0.05); });
  part(TINT.none, '#1c1e21', (b) => b.box(0, 0.34, 1.66, 0.8, 0.13, 0.05).box(0, 0.3, -1.68, 1.2, 0.13, 0.05));
  part(TINT.none, '#f3f1ea', (b) => b.box(0, 0.5, -1.7, 0.42, 0.11, 0.02).box(0, 0.37, 1.69, 0.42, 0.1, 0.02));
}

/** The college bus: yellow with the maroon line, as the ones in the bus bay, nose ahead */
function bus(part: Part): void {
  const [L, W] = [7.1, 1.96];
  for (const s of [1, -1]) for (const z of [-2.1, 2.3]) wheel(part, s * (W / 2 - 0.13), z, 0.42, 0.26, 10);
  // its own colour is the college's yellow (`PAINTS`); on the highway they come in others
  part(TINT.paint, '#ffffff', (b) => hull(b, [[-L / 2, W / 2 - 0.05, 0.42, 2.38], [-L / 2 + 0.1, W / 2, 0.36, 2.46], [L / 2 - 0.16, W / 2, 0.36, 2.46], [L / 2, W / 2 - 0.07, 0.42, 2.32]]));
  part(TINT.none, '#f3f1ea', (b) => b.box(0, 2.44, 0, W - 0.16, 0.1, L - 0.3));
  part(TINT.none, '#7a1522', (b) => {
    for (const s of [1, -1]) {
      const x = s * (W / 2 + 0.012);
      const q: [P3, P3, P3, P3] = [[x, 0.86, L / 2 - 0.16], [x, 0.86, -L / 2 + 0.1], [x, 1.04, -L / 2 + 0.1], [x, 1.04, L / 2 - 0.16]];
      if (s > 0) b.quad(...q);
      else b.quad(q[1], q[0], q[3], q[2]);
    }
    b.box(0, 0.86, -L / 2 - 0.005, W - 0.12, 0.18, 0.02);
  });
  part(TINT.none, GLASS, (b) => {
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) {
      const x = s * (W / 2 + 0.014);
      const z1 = 2.92 - i * 1.02;
      const z0 = z1 - 0.86;
      const q: [P3, P3, P3, P3] = [[x, 1.34, z1], [x, 1.34, z0], [x, 2.12, z0], [x, 2.12, z1]];
      if (s > 0) b.quad(...q);
      else b.quad(q[1], q[0], q[3], q[2]);
    }
    b.quad([-0.82, 1.2, L / 2 + 0.012], [0.82, 1.2, L / 2 + 0.012], [0.82, 2.14, L / 2 + 0.006], [-0.82, 2.14, L / 2 + 0.006]);
    b.quad([0.76, 1.42, -L / 2 - 0.012], [-0.76, 1.42, -L / 2 - 0.012], [-0.76, 2.1, -L / 2 - 0.012], [0.76, 2.1, -L / 2 - 0.012]);
  });
  part(TINT.lamp, '#fff6d8', (b) => { for (const s of [1, -1]) b.box(s * 0.68, 0.62, L / 2, 0.26, 0.18, 0.05); });
  part(TINT.lamp, '#c42420', (b) => { for (const s of [1, -1]) b.box(s * 0.78, 0.6, -L / 2 - 0.01, 0.18, 0.24, 0.05); });
  part(TINT.none, '#1c1e21', (b) => b.box(0, 0.34, L / 2 + 0.02, W - 0.1, 0.16, 0.08).box(0, 0.34, -L / 2 - 0.02, W - 0.1, 0.16, 0.08));
  for (const s of [1, -1]) part(TINT.none, DARK, (b) => b.bar([s * 0.95, 1.95, L / 2 - 0.1], [s * 1.12, 1.9, L / 2 + 0.16], 0.03, 3).box(s * 1.14, 1.62, L / 2 + 0.17, 0.14, 0.32, 0.05));
}

function motorbike(part: Part): void {
  for (const z of [0.66, -0.62]) wheel(part, 0, z, 0.29, 0.09, 11);
  part(TINT.paint, '#ffffff', (b) => {
    hull(b, [[-0.02, 0.09, 0.72, 0.84], [0.14, 0.15, 0.68, 0.94], [0.36, 0.12, 0.7, 0.9]]);
    hull(b, [[-0.86, 0.05, 0.74, 0.8], [-0.6, 0.09, 0.6, 0.76], [-0.3, 0.1, 0.56, 0.72]]);
    hull(b, [[0.42, 0.05, 0.58, 0.62], [0.66, 0.06, 0.61, 0.66], [0.9, 0.045, 0.5, 0.55]]);
  });
  part(TINT.none, DARK, (b) => {
    hull(b, [[-0.78, 0.1, 0.77, 0.85], [-0.36, 0.14, 0.74, 0.83], [0.0, 0.1, 0.76, 0.84]]);
    b.box(0, 0.28, 0.04, 0.24, 0.34, 0.36);
    b.bar([-0.33, 1.04, 0.28], [0.33, 1.04, 0.28], 0.04, 5);
    for (const s of [1, -1]) b.bar([s * 0.2, 1.04, 0.3], [s * 0.3, 1.2, 0.3], 0.016, 3).ellipsoid(s * 0.32, 1.22, 0.3, 0.06, 0.045, 0.02, 6, 3);
  });
  part(TINT.none, STEEL, (b) => {
    for (const s of [1, -1]) b.bar([s * 0.07, 0.3, 0.66], [s * 0.07, 1.0, 0.36], 0.04, 5).bar([s * 0.08, 0.3, -0.62], [s * 0.1, 0.72, -0.5], 0.035, 4);
    b.bar([0.13, 0.26, 0.2], [0.15, 0.36, -0.78], 0.075, 6);
  });
  part(TINT.lamp, '#fff6d8', (b) => b.ellipsoid(0, 0.92, 0.47, 0.095, 0.095, 0.06, 8, 4));
  part(TINT.lamp, '#c42420', (b) => b.box(0, 0.74, -0.87, 0.13, 0.08, 0.03));
  part(TINT.none, '#f3f1ea', (b) => b.box(0, 0.54, -0.84, 0.19, 0.11, 0.015));
  rider(part, { y: 0.84, z: -0.24, grips: [0.29, 1.05, 0.27], feet: [0.17, 0.3, 0.1], lean: 0.13, helmet: true, pack: '#1f1f24', skin: SKINS[2], trousers: '#33383f' });
}

function cycle(part: Part): void {
  for (const z of [0.55, -0.53]) wheel(part, 0, z, 0.33, 0.035, 12, '#9aa0a5');
  part(TINT.paint, '#ffffff', (b) => {
    b.bar([0, 0.6, -0.17], [0, 0.72, 0.34], 0.042, 5).bar([0, 0.28, -0.05], [0, 0.55, 0.39], 0.046, 5).bar([0, 0.28, -0.05], [0, 0.78, -0.2], 0.042, 5);
    b.bar([0, 0.33, -0.53], [0, 0.6, -0.17], 0.03, 4).bar([0, 0.33, -0.53], [0, 0.28, -0.05], 0.03, 4).bar([0, 0.33, 0.55], [0, 0.96, 0.32], 0.036, 4);
  });
  part(TINT.none, DARK, (b) => {
    b.box(0, 0.8, -0.22, 0.13, 0.05, 0.22).bar([-0.25, 0.98, 0.26], [0.25, 0.98, 0.26], 0.03, 4).box(0, 0.64, -0.55, 0.13, 0.015, 0.3).box(0, 0.24, -0.05, 0.3, 0.02, 0.07);
  });
  rider(part, { y: 0.84, z: -0.2, grips: [0.22, 0.99, 0.25], feet: [0.12, 0.2, 0.0], lean: 0.16, helmet: false, pack: '#8d2f2f', skin: SKINS[3], trousers: '#5a5348' });
}

/** A goods lorry, as they come down any highway here: a round-shouldered painted cab with a board over its brow, a high boarded body in a colour of its own */
function lorry(part: Part): void {
  const [L, W] = [7.4, 2.02];
  for (const s of [1, -1]) for (const z of [-2.35, -1.45, 2.45]) wheel(part, s * (W / 2 - 0.15), z, 0.44, 0.27, 10, '#a3473a');
  part(TINT.none, DARK, (b) => b.box(0, 0.5, -0.2, 0.9, 0.24, L - 1).box(0, 0.4, L / 2 - 0.02, W - 0.1, 0.24, 0.12).box(0, 0.42, -L / 2 + 0.05, W - 0.2, 0.12, 0.1));
  part(TINT.paint, '#ffffff', (b) => {
    hull(b, [[1.95, W / 2 - 0.04, 0.6, 2.3], [2.2, W / 2 - 0.02, 0.56, 2.42], [3.3, W / 2 - 0.05, 0.56, 2.36], [L / 2 - 0.16, W / 2 - 0.08, 0.58, 1.5], [L / 2, W / 2 - 0.16, 0.62, 1.3]]);
    b.box(0, 2.38, 2.75, W - 0.3, 0.34, 0.5);
  });
  part(TINT.none, GLASS, (b) => {
    b.quad([-0.82, 1.52, L / 2 - 0.145], [0.82, 1.52, L / 2 - 0.145], [0.84, 2.24, 3.385], [-0.84, 2.24, 3.385]);
    for (const s of [1, -1]) {
      const x = s * (W / 2 + 0.004);
      const q: [P3, P3, P3, P3] = [[x, 1.45, 3.2], [x, 1.45, 2.3], [x, 2.14, 2.3], [x, 2.14, 3.16]];
      if (s > 0) b.quad(...q);
      else b.quad(q[1], q[0], q[3], q[2]);
    }
  });
  // the body: boards between posts, open to the sky, a tarpaulin tied down over the load
  part(TINT.shirt, '#d6cfc2', (b) => hull(b, [[-L / 2 + 0.04, W / 2, 0.86, 2.36], [1.82, W / 2, 0.86, 2.36]]));
  part(TINT.none, '#4c463c', (b) => {
    for (const s of [1, -1]) {
      for (let i = 0; i <= 6; i++) b.box(s * (W / 2 + 0.02), 0.84, -L / 2 + 0.1 + i * 0.9, 0.07, 1.56, 0.08);
      for (const y of [1.24, 1.8]) b.box(s * (W / 2 + 0.012), y, -0.92, 0.03, 0.05, 5.4);
    }
    for (const x of [-0.6, 0, 0.6]) b.box(x, 0.84, -L / 2 + 0.02, 0.07, 1.54, 0.05);
  });
  part(TINT.none, '#5c6b4a', (b) => hull(b, [[-L / 2 + 0.06, W / 2 - 0.06, 2.3, 2.44], [-L / 2 + 0.5, W / 2 - 0.12, 2.3, 2.72], [1.4, W / 2 - 0.12, 2.3, 2.74], [1.8, W / 2 - 0.06, 2.3, 2.46]]));
  part(TINT.none, '#f2c011', (b) => b.box(0, 0.6, -L / 2 - 0.01, W - 0.2, 0.2, 0.03).box(0, 0.68, L / 2 + 0.01, 0.5, 0.12, 0.02));
  part(TINT.lamp, '#fff6d8', (b) => { for (const s of [1, -1]) b.box(s * 0.7, 0.78, L / 2 + 0.01, 0.22, 0.2, 0.05); });
  part(TINT.lamp, '#c42420', (b) => { for (const s of [1, -1]) b.box(s * 0.8, 0.84, -L / 2 - 0.02, 0.2, 0.16, 0.05); });
  for (const s of [1, -1]) part(TINT.none, DARK, (b) => b.bar([s * 0.95, 2.05, 3.3], [s * 1.16, 2.0, 3.45], 0.03, 3).box(s * 1.18, 1.6, 3.46, 0.14, 0.42, 0.05));
}

/**
 * The motorbike anyone can take (never on the road with somebody else on it: they are `motorbike`): a round lamp, a long tank with its knee pads, a big single
 * standing up between the down-tube and the saddle, two shocks, one long silencer. No maker's name, and nobody's shape in particular
 */
function moto(part: Part): void {
  const front: Part = (tint, hex, draw) => part(tint, hex, draw, true);
  wheel(front, 0, 0.7, 0.315, 0.1, 14, '#c3c8cc');
  wheel(part, 0, -0.62, 0.315, 0.12, 14, '#c3c8cc');
  for (const z of [0.7, -0.62]) (z > 0 ? front : part)(TINT.none, '#25272b', (b) => { for (const s of [1, -1]) b.box(s * 0.058, 0.315 - 0.085, z, 0.012, 0.17, 0.17).box(s * 0.05, 0.315 - 0.03, z, 0.05, 0.06, 0.06); });
  part(TINT.paint, '#ffffff', (b) => {
    // the tank, its tail between the knees; the side covers; the mudguard over the back wheel
    hull(b, [[-0.13, 0.085, 0.74, 0.84], [-0.02, 0.135, 0.7, 0.93], [0.16, 0.165, 0.68, 0.98], [0.32, 0.145, 0.69, 0.965], [0.42, 0.075, 0.74, 0.89]]);
    hull(b, [[-0.46, 0.115, 0.47, 0.7], [-0.24, 0.14, 0.44, 0.72], [-0.1, 0.105, 0.48, 0.7]]);
    hull(b, [[-1.04, 0.055, 0.56, 0.61], [-0.88, 0.07, 0.67, 0.72], [-0.62, 0.075, 0.7, 0.76], [-0.42, 0.07, 0.62, 0.7]]);
  });
  part(TINT.none, '#efe3c4', (b) => {
    // a cream line along each side of the tank
    for (const s of [1, -1]) {
      const q: [P3, P3, P3, P3] = [[s * 0.168, 0.86, 0.16], [s * 0.14, 0.85, -0.02], [s * 0.14, 0.885, -0.02], [s * 0.168, 0.9, 0.16]];
      const r: [P3, P3, P3, P3] = [[s * 0.149, 0.86, 0.32], [s * 0.168, 0.86, 0.16], [s * 0.168, 0.9, 0.16], [s * 0.149, 0.895, 0.32]];
      for (const p of [q, r]) if (s > 0) b.quad(...p);
      else b.quad(p[1], p[0], p[3], p[2]);
    }
  });
  part(TINT.none, DARK, (b) => {
    // the saddle, the knee pads, the frame's tubes, the pegs
    hull(b, [[-0.9, 0.1, 0.79, 0.88], [-0.62, 0.15, 0.76, 0.875], [-0.4, 0.155, 0.74, 0.815], [-0.2, 0.125, 0.74, 0.8], [-0.08, 0.09, 0.75, 0.83]]);
    b.bar([0, 0.88, 0.38], [0, 0.3, 0.3], 0.05, 5).bar([0, 0.3, 0.3], [0, 0.27, -0.2], 0.05, 5).bar([0, 0.7, -0.1], [0, 0.3, -0.24], 0.05, 5);
    for (const s of [1, -1]) b.bar([s * 0.085, 0.315, -0.62], [s * 0.08, 0.33, -0.2], 0.04, 4).bar([s * 0.1, 0.33, 0], [s * 0.23, 0.33, 0], 0.035, 5).bar([s * 0.1, 0.36, -0.42], [s * 0.2, 0.36, -0.42], 0.03, 4);
    b.ellipsoid(0, 0.34, 0.04, 0.115, 0.13, 0.2, 10, 6);
  });
  part(TINT.none, '#9da4aa', (b) => {
    // the engine: fins one over the other, the covers either side
    for (let i = 0; i < 5; i++) b.box(0, 0.455 + i * 0.045, 0.12, 0.2 - i * 0.008, 0.024, 0.22 - i * 0.01);
    b.box(0, 0.45, 0.12, 0.13, 0.24, 0.15);
    for (const s of [1, -1]) b.ellipsoid(s * 0.09, 0.33, 0.05, 0.045, 0.095, 0.13, 9, 5);
    // the shocks, the grab rail, and the silencer with its pipe
    for (const s of [1, -1]) b.bar([s * 0.105, 0.34, -0.64], [s * 0.115, 0.7, -0.5], 0.05, 6);
    b.bar([0.12, 0.78, -0.72], [0.1, 0.86, -0.98], 0.022, 4).bar([-0.12, 0.78, -0.72], [-0.1, 0.86, -0.98], 0.022, 4).bar([-0.1, 0.86, -0.98], [0.1, 0.86, -0.98], 0.022, 4);
    b.bar([-0.05, 0.56, 0.22], [-0.11, 0.4, 0.34], 0.045, 6).bar([-0.11, 0.4, 0.34], [-0.14, 0.24, 0.2], 0.045, 6).bar([-0.14, 0.24, 0.2], [-0.16, 0.25, -0.2], 0.05, 6).bar([-0.16, 0.25, -0.2], [-0.175, 0.33, -0.98], 0.085, 8);
    b.cyl(0, 0.975, 0.16, 0.035, 0.03, 0.016, 8);
  });
  front(TINT.none, STEEL, (b) => {
    for (const s of [1, -1]) b.bar([s * 0.08, 0.315, 0.7], [s * 0.08, 0.98, 0.4], 0.045, 6);
    b.bar([-0.2, 1.0, 0.37], [0.2, 1.0, 0.37], 0.03, 5);
    for (const s of [1, -1]) b.bar([s * 0.2, 1.0, 0.37], [s * 0.27, 1.03, 0.31], 0.03, 5).bar([s * 0.2, 1.02, 0.35], [s * 0.3, 1.22, 0.32], 0.014, 4);
  });
  front(TINT.paint, '#ffffff', (b) => hull(b, [[0.42, 0.05, 0.6, 0.64], [0.56, 0.065, 0.65, 0.695], [0.76, 0.068, 0.655, 0.7], [0.96, 0.052, 0.555, 0.6]]));
  front(TINT.none, DARK, (b) => {
    b.ellipsoid(0, 0.925, 0.5, 0.115, 0.115, 0.13, 11, 7).ellipsoid(0, 1.03, 0.42, 0.075, 0.035, 0.06, 9, 4);
    for (const s of [1, -1]) b.bar([s * 0.265, 1.03, 0.315], [s * 0.38, 1.03, 0.28], 0.05, 7).ellipsoid(s * 0.32, 1.24, 0.32, 0.066, 0.05, 0.022, 9, 4);
  });
  front(TINT.none, '#d5dade', (b) => b.ellipsoid(0, 0.925, 0.56, 0.112, 0.112, 0.075, 12, 6));
  front(TINT.lamp, '#fff6d8', (b) => b.ellipsoid(0, 0.925, 0.585, 0.096, 0.096, 0.06, 11, 5));
  front(TINT.none, '#e88a1a', (b) => { for (const s of [1, -1]) b.ellipsoid(s * 0.18, 0.93, 0.44, 0.035, 0.032, 0.03, 6, 4); });
  part(TINT.lamp, '#c42420', (b) => b.ellipsoid(0, 0.72, -1.0, 0.05, 0.045, 0.035, 8, 4));
  part(TINT.none, '#f3f1ea', (b) => b.box(0, 0.5, -1.045, 0.2, 0.115, 0.015));
}

/** One standing on the campus with nobody on it, drawn into the campus's own vehicles at the builder's current place */
export function parkedVehicle(b: GeoBuilder, kind: 'scooter' | 'auto', paint: string): void {
  const c = new THREE.Color();
  (kind === 'scooter' ? scooter : auto)((tint, hex, draw) => {
    b.mat(tint === TINT.paint ? SURF.GLOSS : SURF.PAINT, tint === TINT.paint ? `#${c.set(paint).multiply(new THREE.Color(hex)).getHexString()}` : hex);
    draw(b);
  }, true);
}

/** The same two by the piece, for whoever gives them bars that turn (world/mountMesh.ts): each piece in order, `tint` 1 where the paint goes */
export function pieces(kind: 'scooter' | 'auto' | 'moto', part: Part): void {
  if (kind === 'moto') moto(part);
  else (kind === 'scooter' ? scooter : auto)(part, true);
}
/** Which of the tints glows after dark (world/mountMesh.ts) */
export const LAMP = TINT.lamp;

const BUILD: Record<TrafficKind, (part: Part) => void> = { scooter, auto, car, bus, bike: motorbike, cycle, lorry };

const geometries: Partial<Record<TrafficKind, THREE.BufferGeometry>> = {};
let shades: THREE.BufferGeometry | null = null;

/** Built once a kind; `rideTint`: what colours a vertex */
export function trafficGeometry(kind: TrafficKind): THREE.BufferGeometry {
  const ready = geometries[kind];
  if (ready) return ready;
  const b = new GeoBuilder();
  const tint: number[] = [];
  BUILD[kind]((t, hex, draw) => {
    b.mat(0, hex);
    draw(b);
    while (tint.length < b.vertexCount) tint.push(t);
  });
  const g = b.build();
  g.setAttribute('rideTint', new THREE.Float32BufferAttribute(tint, 1));
  g.deleteAttribute('uv');
  g.deleteAttribute('surf');
  return (geometries[kind] = g);
}

/** Body colours by kind: indexes come from the rules (`Traffic.paint`, `.shirt`) */
export const PAINTS: Record<TrafficKind, readonly string[]> = {
  scooter: ['#c8322f', '#2f6fb8', '#e8e6e0', '#31343a', '#1f8f86', '#e2a51e'],
  auto: ['#1f7d42', '#1f7d42', '#23894a', '#1b1d1f', '#1f7d42', '#17683a'],
  car: ['#e9e8e4', '#b4b8bc', '#8f2420', '#2c4f7c', '#4a4d52', '#d9d2c0'],
  bus: ['#ecb41d', '#ecb41d', '#ecb41d', '#ecb41d', '#ecb41d', '#ecb41d'],
  bike: ['#1c1e22', '#a3211c', '#24508c', '#31343a', '#d9d9d6', '#3f5a34'],
  cycle: ['#c8322f', '#2f6fb8', '#1c1e22', '#2f8f4a', '#e2a51e', '#7a3fa0'],
  lorry: ['#c96a1e', '#2b5fa8', '#b5272a', '#d8a51c', '#2f7a4c', '#d9d4c6'],
};
/** The buses of the highway: the college's yellow is one of many there */
export const HIGHWAY_BUSES: readonly string[] = ['#2f7f6d', '#b8322c', '#e7e2d4', '#2b62ab', '#ecb41d', '#5e8f3c'];
export const SHIRTS: readonly string[] = ['#e9e6dc', '#4f86c6', '#d66a4a', '#7fa65a', '#c9a13b', '#8a6fb0'];

interface Kind {
  mesh: THREE.InstancedMesh;
  paint: THREE.InstancedBufferAttribute;
  shirt: THREE.InstancedBufferAttribute;
}
export interface RideTraffic {
  group: THREE.Group;
  kinds: Record<TrafficKind, Kind>;
  shade: THREE.InstancedMesh;
  /** how many stand in this frame's picture so far */
  placed: number;
}

/** The soft oval under a vehicle, one unit wide and long (world/mountMesh.ts lays it under what is ridden about the campus too) */
export function shadeGeometry(): THREE.BufferGeometry {
  if (shades) return shades;
  // a rounded oblong, one unit wide and long: dark in the middle, nothing at the rim
  const g = new THREE.BufferGeometry();
  const pos: number[] = [0, 0, 0];
  const shade: number[] = [0.78];
  const idx: number[] = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const p = 0.5 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 0.25);
    pos.push(c * p * 0.62, 0, s * p * 0.8, c * p * 1.2, 0, s * p * 1.12);
    shade.push(0.7, 0);
    const [a0, a1, b0, b1] = [1 + i * 2, 2 + i * 2, 1 + ((i + 1) % n) * 2, 2 + ((i + 1) % n) * 2];
    idx.push(0, b0, a0, a0, b0, b1, a0, b1, a1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(idx);
  return (shades = g);
}

export function createTraffic(shadeMaterial: THREE.Material, shadows: boolean): RideTraffic {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'ride-traffic';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rideTint;\nattribute vec3 iPaint;\nattribute vec3 iShirt;\nvarying float vRideLamp;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvRideLamp = step(2.5, rideTint);\nvColor.rgb *= rideTint < 0.5 || rideTint > 2.5 ? vec3(1.0) : rideTint < 1.5 ? iPaint : iShirt;');
    shader.uniforms.uNight = sharedUniforms.uNight;
    // the sky's bounce on paint and glass, so a car seen from its shaded side is never a black shape; after dark the lamps burn
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vRideLamp;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.16 + vRideLamp * uNight * 2.2);');
  };
  material.customProgramCacheKey = () => 'ride-traffic';
  const group = new THREE.Group();
  group.name = 'ride-traffic';
  const kinds = {} as Record<TrafficKind, Kind>;
  for (const kind of TRAFFIC_KINDS) {
    const g = trafficGeometry(kind).clone();
    const paint = new THREE.InstancedBufferAttribute(new Float32Array(RIDE_VEHICLES_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const shirt = new THREE.InstancedBufferAttribute(new Float32Array(RIDE_VEHICLES_MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPaint', paint);
    g.setAttribute('iShirt', shirt);
    const mesh = new THREE.InstancedMesh(g, material, RIDE_VEHICLES_MAX);
    mesh.name = `ride-${kind}`;
    mesh.frustumCulled = false;
    mesh.castShadow = false; // the sun's map is the standing world's; each has its oval
    mesh.receiveShadow = shadows;
    mesh.count = 0;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    kinds[kind] = { mesh, paint: paint as THREE.InstancedBufferAttribute, shirt: shirt as THREE.InstancedBufferAttribute };
    group.add(mesh);
  }
  const shade = new THREE.InstancedMesh(shadeGeometry(), shadeMaterial, RIDE_VEHICLES_MAX);
  shade.name = 'ride-shade';
  shade.frustumCulled = false;
  shade.renderOrder = 4;
  shade.count = 0;
  shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(shade);
  return { group, kinds, shade, placed: 0 };
}

const _m = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** A new frame: the road is empty until each is placed */
export function clearTraffic(t: RideTraffic): void {
  t.placed = 0;
  for (const kind of TRAFFIC_KINDS) t.kinds[kind].mesh.count = 0;
}

/** One more on the road: a vehicle of `kind` at (x, z), its nose at `yaw`, leaning `roll`, grown in to `scale`; `w`, `l` its shade's size; `ground`: the road under it */
export function placeVehicle(t: RideTraffic, kind: TrafficKind, x: number, y: number, z: number, yaw: number, roll: number, pitch: number, scale: number, paint: string, shirt: string, w: number, l: number, ground = 0): void {
  if (t.placed >= RIDE_VEHICLES_MAX) return;
  const s = Math.max(1e-4, scale);
  const k = t.kinds[kind];
  const i = k.mesh.count++;
  _rot.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
  k.mesh.setMatrixAt(i, _m.compose(_pos.set(x, y, z), _rot, _s.set(s, s, s)));
  _c.set(paint);
  k.paint.setXYZ(i, _c.r, _c.g, _c.b);
  _c.set(shirt);
  k.shirt.setXYZ(i, _c.r, _c.g, _c.b);
  _rot.setFromEuler(_e.set(0, yaw, 0, 'YXZ'));
  t.shade.setMatrixAt(t.placed++, _m.compose(_pos.set(x, ground + 0.03, z), _rot, _s.set((w + 0.16) * s, 1, (l + 0.1) * s)));
}

/** All of them placed */
export function showTraffic(t: RideTraffic): void {
  for (const kind of TRAFFIC_KINDS) {
    const { mesh, paint, shirt } = t.kinds[kind];
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) continue;
    mesh.instanceMatrix.needsUpdate = true;
    paint.needsUpdate = true;
    shirt.needsUpdate = true;
  }
  t.shade.count = t.placed;
  t.shade.visible = t.placed > 0;
  t.shade.instanceMatrix.needsUpdate = true;
}

export function disposeTraffic(t: RideTraffic): void {
  for (const kind of TRAFFIC_KINDS) {
    t.kinds[kind].mesh.geometry.dispose();
    t.kinds[kind].mesh.dispose();
  }
  (t.kinds.scooter.mesh.material as THREE.Material).dispose();
  (t.shade.material as THREE.Material).dispose();
  t.shade.dispose();
}
