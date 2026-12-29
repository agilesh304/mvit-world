import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { sharedUniforms } from '../world/materials';
import { SHINE_PARS, shineUniforms } from './shine';
import { sweep } from './motoMesh';
import { OWN_PAINT } from './paint';
import { proceduralTexture } from '../world/textures';
import { DRIVE_SPECS, type MountId } from './drive';

/**
 * What the rider sees of their own vehicle in first person: the scooter's headset with its dial, grips, levers and chrome mirrors, or the auto's
 * bars, dashboard, pillars and hood edge with a marigold string, or the motorbike's bars behind two clocks, its bolted yoke and the long tank under the eyes, or a cycle's chrome bars with the bell, the brake levers, the basket with a college bag in it
 * and the rider's knees going round; and the rider's own two hands on the grips. One mesh, one draw call; the shader keeps the vehicle asked for. It stands in the lens's own frame (+X right, +Y up, +Z towards you), the middle of the bars at the origin, and is placed
 * at draw time (`cockpitMatrix`), so it can never lag behind the picture. It is squeezed into the first hundredth of the depth range:
 * always in front of the road, never cut by a car that passes close.
 *
 * `cockpit` per vertex: which vehicle (0 scooter, 1 auto, 2 all of them, 3 cycle, 4 motorbike), how it moves (`MOVE`), what colours it (`TINT`), what is drawn on it (`FACE`).
 * The motorbike's mirrors are tinted glass with the real sky, the horizon and the ground's tone in them (`glass`: they tip as it leans), not a picture; its clocks have numbers: the speed, and the revs with the boost round them.
 * `cockpitSpan`: how far a vertex goes with the edges of the picture: the auto's pillars stand at the sides on a phone and on a laptop
 */
const MOVE = { still: 0, bars: 1, swing: 2, knee: 3 } as const;
const TINT = { none: 0, paint: 1, skin: 2, sleeve: 3 } as const;
const FACE = { none: 0, dial: 1, mirror: 2, chrome: 3, gloss: 4, glass: 5, clock: 6, revs: 7 } as const;
const BOTH = 2;
const CYCLE = 3;
const MOTO = 4;
const DARK = '#1d1f23';
const RUBBER = '#26282c';
const STEEL = '#b4bac0';

let geometry: THREE.BufferGeometry | null = null;

type Opt = { v: number; move?: number; tint?: number; face?: number; hex?: string; span?: readonly [number, number] };

export function cockpitGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const b = new GeoBuilder();
  const info: number[] = [];
  const spans: number[] = [];
  const part = ({ v, move = MOVE.still, tint = TINT.none, face = FACE.none, hex = '#ffffff', span = [0, 0] }: Opt, draw: () => void) => {
    b.mat(0, hex);
    draw();
    while (info.length < b.vertexCount * 4) {
      info.push(v, move, tint, face);
      spans.push(span[0], span[1]);
    }
  };
  const limb = (from: P3, to: P3, r0: number, r1: number, sides = 8, cap = false) => {
    const dir = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...from), q, new THREE.Vector3(1, 1, 1)));
    b.cyl(0, 0, 0, r0, r1, len, sides, { top: cap });
    b.pop();
  };
  const between = (a: P3, c: P3, t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t];
  /** a disc facing `n`, its place on itself in the uv (-1..1) */
  const disc = (at: P3, rx: number, ry: number, tilt: number, turn: number, seg: number, square = 0) => {
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const mid = b.vert([0, 0, 0], [0, 0, 1], 0, 0);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const p = square ? 1 / Math.pow(Math.pow(Math.abs(c), square) + Math.pow(Math.abs(s), square), 1 / square) : 1;
      b.vert([c * p * rx, s * p * ry, 0], [0, 0, 1], c * p, s * p);
      if (i > 0) b.tri(mid, mid + i, mid + i + 1);
    }
    b.pop();
  };

  /** a rounded ring in the plane of its frame, `R` to the middle of its wire, squeezed upright by `flat` */
  const ring = (R: number, r: number, seg: number, flat = 1) => {
    const base = b.vertexCount;
    const sides = 8;
    for (let i = 0; i <= seg; i++) for (let k = 0; k <= sides; k++) {
      const [a, t] = [(i / seg) * Math.PI * 2, (k / sides) * Math.PI * 2];
      const d = R + Math.cos(t) * r;
      b.vert([Math.cos(a) * d, Math.sin(a) * d * flat, Math.sin(t) * r], [Math.cos(t) * Math.cos(a), Math.cos(t) * Math.sin(a), Math.sin(t)], 0, 0);
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < sides; k++) {
      const a = base + i * (sides + 1) + k;
      b.tri(a, a + sides + 1, a + sides + 2).tri(a, a + sides + 2, a + 1);
    }
  };

  // ---------------------------------------------------------------- the scooter
  const S = { v: 0, move: MOVE.bars };
  // the headset: a broad painted cowl sloping away, narrower at the grips
  part({ ...S, tint: TINT.paint, face: FACE.gloss }, () => {
    const rows: ReadonlyArray<readonly [number, number, number, number]> = [[-0.215, 0.026, 0.03, 0.012], [-0.16, 0.046, 0.062, 0.006], [-0.08, 0.06, 0.088, 0], [0, 0.064, 0.096, -0.002], [0.08, 0.06, 0.088, 0], [0.16, 0.046, 0.062, 0.006], [0.215, 0.026, 0.03, 0.012]];
    const n = 9;
    const at = (k: number, i: number): [P3, P3] => {
      const [x, h, d, z] = rows[k];
      const a = (i / n) * Math.PI * 2;
      return [[x, -0.012 + Math.sin(a) * h, z - 0.02 + Math.cos(a) * d], [0, Math.sin(a), Math.cos(a)]];
    };
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) {
      const [[a, na], [c, nc], [d, nd], [e, ne]] = [at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)];
      b.quad(a, c, d, e, undefined, [na, nc, nd, ne]);
    }
  });
  part({ ...S, hex: '#f3ead2' }, () => {
    for (const x of [-0.105, 0.105]) for (let i = 0; i < 4; i++) {
      const at = (k: number, dx: number): P3 => { const a = 0.15 + k * 0.36; return [x + dx, -0.012 + Math.sin(a) * 0.0578, -0.019 + Math.cos(a) * 0.0832]; };
      b.quad(at(i, -0.007), at(i, 0.007), at(i + 1, 0.007), at(i + 1, -0.007));
    }
  });
  // the dial's housing standing up from it, with a visor, and the dial
  part({ ...S, hex: DARK }, () => {
    b.ellipsoid(0, 0.08, -0.046, 0.094, 0.062, 0.05, 14, 6);
    b.box(-0.135, 0.024, 0.036, 0.03, 0.016, 0.02).box(0.135, 0.024, 0.036, 0.03, 0.016, 0.02);
  });
  part({ ...S, hex: '#cfd4d8' }, () => disc([0, 0.0855, 0.0035], 0.0805, 0.0495, -0.3, 0, 26, 3));
  part({ ...S, face: FACE.dial }, () => disc([0, 0.0863, 0.0052], 0.0755, 0.0445, -0.3, 0, 26, 3));
  // grips, bar ends and levers, swept back a little
  const grip = (s: number): [P3, P3] => [[s * 0.2, 0.004, 0.004], [s * 0.36, 0.0, 0.045]];
  part({ ...S, hex: RUBBER }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(a, c, 0.021, 0.0205, 9, true);
      limb(between(a, c, 0.02), between(a, c, 0.1), 0.027, 0.027, 9);
    }
  });
  part({ ...S, hex: STEEL }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(between(a, c, 0.98), between(a, c, 1.05), 0.0225, 0.0225, 9, true);
      b.bar([s * 0.19, 0.012, -0.03], [s * 0.26, 0.004, -0.045], 0.013, 5).bar([s * 0.26, 0.004, -0.045], [s * 0.355, -0.008, -0.005], 0.011, 5);
    }
  });
  // the mirrors: a steel stalk, a round-cornered head, the glass a hair before it
  part({ ...S, hex: STEEL }, () => {
    for (const s of [1, -1]) b.bar([s * 0.155, 0.03, -0.03], [s * 0.2, 0.12, -0.05], 0.0105, 6).bar([s * 0.2, 0.12, -0.05], [s * 0.262, 0.17, -0.05], 0.0105, 6);
  });
  part({ ...S, hex: DARK }, () => {
    for (const s of [1, -1]) {
      b.push(s * 0.287, 0.2, -0.052, -s * 0.2);
      b.ellipsoid(0, 0, 0, 0.075, 0.053, 0.022, 14, 6);
      b.pop();
    }
  });
  part({ ...S, face: FACE.mirror }, () => {
    for (const s of [1, -1]) disc([s * 0.287 - s * 0.0042, 0.2, -0.0305], 0.0665, 0.0455, 0, -s * 0.2, 20, 2.6);
  });
  // the college ID card on its lanyard, over the left mirror's stalk: it swings with every bend
  part({ v: 0, move: MOVE.swing, hex: '#12908a' }, () => b.bar([-0.203, 0.118, -0.04], [-0.212, 0.052, -0.036], 0.0055, 4).bar([-0.203, 0.118, -0.04], [-0.196, 0.052, -0.036], 0.0055, 4));
  part({ v: 0, move: MOVE.swing, hex: '#f7f5ee' }, () => b.box(-0.204, -0.012, -0.036, 0.046, 0.066, 0.003, { bottom: true }));
  part({ v: 0, move: MOVE.swing, hex: '#12908a' }, () => b.box(-0.204, 0.039, -0.0358, 0.046, 0.015, 0.0036));
  part({ v: 0, move: MOVE.swing, hex: '#b98a62' }, () => b.box(-0.215, 0.01, -0.0358, 0.015, 0.021, 0.0036));
  part({ v: 0, move: MOVE.swing, hex: '#8f979c' }, () => b.box(-0.194, 0.024, -0.0358, 0.018, 0.004, 0.0036).box(-0.194, 0.014, -0.0358, 0.018, 0.004, 0.0036));

  // ---------------------------------------------------------------- the auto
  const A = { v: 1, move: MOVE.bars };
  part({ ...A, hex: RUBBER }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(a, c, 0.023, 0.0225, 9, true);
    }
  });
  part({ ...A, hex: '#3a3d42' }, () => {
    limb([-0.21, 0.004, 0.004], [0.21, 0.004, 0.004], 0.0145, 0.0145, 8);
    b.ellipsoid(0, -0.01, -0.012, 0.1, 0.04, 0.05, 12, 6);
    for (const s of [1, -1]) b.bar([s * 0.19, 0.012, -0.03], [s * 0.26, 0.004, -0.045], 0.013, 5).bar([s * 0.26, 0.004, -0.045], [s * 0.355, -0.008, -0.005], 0.011, 5);
  });
  // the dashboard: green, with the dial's round housing and a tray; it stays put as the bars turn
  const D = { v: 1, move: MOVE.still };
  const dash: ReadonlyArray<readonly [number, number, string, number]> = [[-1, -0.12, '#ffffff', 1], [-0.04, -0.2, '#ffffff', 1], [0.044, -0.262, '#ffffff', 1], [0.045, -0.255, '#0f4f2e', 0], [0.058, -0.262, '#0f4f2e', 0], [0.0585, -0.264, '#ffffff', 1], [0.064, -0.4, '#ffffff', 1]];
  for (let i = 0; i < dash.length - 1; i++) {
    const [[y0, z0, , p0], [y1, z1, hex, p1]] = [dash[i], dash[i + 1]];
    const at = b.vertexCount;
    const l = Math.hypot(y1 - y0, z1 - z0) || 1;
    const n: P3 = [0, -(z1 - z0) / l, (y1 - y0) / l];
    for (const [sx, y, z] of [[-1.4, y0, z0], [1.4, y0, z0], [1.4, y1, z1], [-1.4, y1, z1]] as const) part({ ...D, tint: p0 && p1 ? TINT.paint : TINT.none, hex: p0 && p1 ? '#ffffff' : hex === '#ffffff' ? '#0f4f2e' : hex, span: [sx, 0] }, () => b.vert([0, y, z], n, 0, 0));
    b.tri(at, at + 1, at + 2).tri(at, at + 2, at + 3);
  }
  part({ ...D, hex: DARK }, () => b.ellipsoid(0, 0.082, -0.27, 0.088, 0.07, 0.05, 14, 6).box(-0.3, 0.056, -0.3, 0.15, 0.085, 0.07));
  part({ ...D, hex: '#cfd4d8' }, () => disc([0, 0.09, -0.221], 0.0755, 0.0555, -0.3, 0, 26, 2.6));
  part({ ...D, face: FACE.dial }, () => disc([0, 0.0908, -0.2193], 0.0705, 0.0505, -0.3, 0, 26, 2.6));
  // the fare meter on the tray, its flag up
  part({ ...D, hex: '#f2c011' }, () => b.box(-0.3, 0.066, -0.264, 0.128, 0.064, 0.004).bar([-0.24, 0.14, -0.3], [-0.2, 0.19, -0.3], 0.014, 4));
  part({ ...D, hex: '#3a0d0b' }, () => b.box(-0.3, 0.082, -0.2615, 0.096, 0.034, 0.004));
  part({ ...D, hex: '#ff5a3c' }, () => {
    for (let i = 0; i < 4; i++) b.box(-0.33 + i * 0.02, 0.089, -0.259, 0.012, 0.004, 0.002).box(-0.33 + i * 0.02, 0.106, -0.259, 0.012, 0.004, 0.002);
  });
  // the pillars and the hood's edge go with the picture's own edges
  for (const s of [1, -1]) {
    part({ ...D, hex: '#1b1d20', span: [s, 0] }, () => b.bar([0, 0.02, -0.34], [0, 0.021, -0.34], 0.05, 5));
    // each end of the pillar has its own span: up at the hood it stands at the top edge
    const i0 = b.vertexCount;
    part({ ...D, hex: '#1b1d20', span: [s, 0] }, () => {
      b.vert([-0.024, 0.02, -0.33], [0, 0, 1], 0, 0);
      b.vert([0.024, 0.02, -0.33], [0, 0, 1], 0, 0);
    });
    part({ ...D, hex: '#1b1d20', span: [s * 0.93, 1] }, () => {
      b.vert([0.022, 0.02, -0.26], [0, 0, 1], 0, 0);
      b.vert([-0.022, 0.02, -0.26], [0, 0, 1], 0, 0);
    });
    b.tri(i0, i0 + 1, i0 + 2).tri(i0, i0 + 2, i0 + 3);
  }
  const across = (hex: string, y0: number, y1: number, z0: number, z1: number, n: P3 = [0, 0, 1]) => {
    const i = b.vertexCount;
    part({ ...D, hex, span: [-1.3, 1] }, () => b.vert([0, y0, z0], n, 0, 0));
    part({ ...D, hex, span: [1.3, 1] }, () => b.vert([0, y0, z0], n, 0, 0));
    part({ ...D, hex, span: [1.3, 1] }, () => b.vert([0, y1, z1], n, 0, 0));
    part({ ...D, hex, span: [-1.3, 1] }, () => b.vert([0, y1, z1], n, 0, 0));
    b.tri(i, i + 1, i + 2).tri(i, i + 2, i + 3);
  };
  across('#f2c011', 0, 0.034, -0.26, -0.255);
  across('#1b1d20', 0.034, 0.4, -0.255, 0.1, [0, -1, 0]);
  // marigolds on a string along the hood's edge, orange and yellow in turn, and a lemon with chillies in the middle of it
  for (let i = 0; i <= 20; i++) {
    const t = -1 + i / 10;
    const loop = Math.abs(Math.sin(t * Math.PI * 1.5));
    part({ ...D, move: MOVE.swing, hex: i % 2 ? '#f59a16' : '#ffc928', span: [t, 1] }, () => b.ellipsoid(0, -0.012 - 0.05 * loop, -0.25, 0.017, 0.0155, 0.014, 6, 4));
  }
  part({ ...D, move: MOVE.swing, hex: '#2c2c2c', span: [0.34, 1] }, () => b.bar([0, 0, -0.25], [0, -0.13, -0.25], 0.004, 3));
  part({ ...D, move: MOVE.swing, hex: '#e8dc3a', span: [0.34, 1] }, () => b.ellipsoid(0, -0.075, -0.25, 0.017, 0.02, 0.017, 7, 5));
  part({ ...D, move: MOVE.swing, hex: '#2f8f3a', span: [0.34, 1] }, () => {
    for (let i = 0; i < 4; i++) b.bar([(i % 2 ? 1 : -1) * 0.004, -0.098 - i * 0.007, -0.25], [(i % 2 ? 1 : -1) * 0.03, -0.118 - i * 0.007, -0.246], 0.008, 4);
  });

  // ---------------------------------------------------------------- the cycle
  const C = { v: CYCLE, move: MOVE.bars };
  // the bars: one chrome tube from the stem out, up and back to the grips
  const tube = (s: number): P3[] => [[0, -0.034, -0.07], [s * 0.05, -0.03, -0.068], [s * 0.105, 0.0, -0.05], [s * 0.155, 0.01, -0.02], [s * 0.205, 0.004, 0.005]];
  part({ ...C, hex: '#d5dade' }, () => {
    for (const s of [1, -1]) {
      const t = tube(s);
      for (let i = 0; i < t.length - 1; i++) limb(t[i], t[i + 1], 0.0135, 0.0135, 8);
      for (const p of t.slice(1, -1)) b.ellipsoid(p[0], p[1], p[2], 0.0136, 0.0136, 0.0136, 8, 4);
      // the brake levers, long and thin, a finger's reach before the grips
      b.bar([s * 0.185, -0.006, -0.02], [s * 0.225, -0.02, -0.048], 0.012, 5).bar([s * 0.225, -0.02, -0.048], [s * 0.352, -0.024, -0.012], 0.0095, 5);
    }
    b.ellipsoid(0, -0.034, -0.07, 0.024, 0.021, 0.021, 10, 5);
  });
  // the stem and the head of the frame, in its own paint
  part({ ...C, tint: TINT.paint }, () => limb([0, -0.05, -0.068], [0, -0.3, -0.13], 0.018, 0.021, 9));
  part({ ...C, hex: RUBBER }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(a, c, 0.0205, 0.02, 9, true);
      limb(between(a, c, 0.0), between(a, c, 0.06), 0.0245, 0.0245, 9);
      limb(between(a, c, 0.94), between(a, c, 1.03), 0.0245, 0.0245, 9, true);
      // the brake cables, a loop each down to the wheel
      const loop: P3[] = [[s * 0.185, -0.004, -0.022], [s * 0.14, 0.03, -0.085], [s * 0.075, 0.018, -0.13], [s * 0.028, -0.07, -0.135], [s * 0.012, -0.2, -0.13]];
      for (let i = 0; i < loop.length - 1; i++) b.bar(loop[i], loop[i + 1], 0.0055, 4);
    }
  });
  // the bell by the left thumb: a chrome dome on a dark foot, with its lever
  part({ ...C, hex: DARK }, () => limb([-0.142, 0.008, -0.03], [-0.142, 0.026, -0.031], 0.017, 0.015, 9));
  part({ ...C, hex: '#eef2f4' }, () => b.ellipsoid(-0.142, 0.036, -0.031, 0.031, 0.02, 0.031, 14, 7));
  part({ ...C, hex: '#9aa2a8' }, () => b.ellipsoid(-0.142, 0.056, -0.031, 0.006, 0.004, 0.006, 7, 4).bar([-0.142, 0.02, -0.004], [-0.174, 0.024, 0.012], 0.008, 4));
  // a little speedometer on the stem
  part({ ...C, hex: DARK }, () => b.push(0, 0.006, -0.062, 0).ellipsoid(0, 0, 0, 0.044, 0.018, 0.038, 14, 5).pop());
  part({ ...C, face: FACE.dial }, () => disc([0, 0.026, -0.056], 0.037, 0.031, -0.95, 0, 22));
  // the basket over the front wheel, a college bag and the lab record in it
  const rim = { y: 0.004, x: 0.165, near: -0.125, far: -0.345 };
  const foot = { y: -0.165, x: 0.135, near: -0.145, far: -0.315 };
  part({ ...C, hex: '#aab2b8' }, () => {
    const ring = (o: typeof rim, y: number, r: number) => {
      const c: P3[] = [[-o.x, y, o.near], [o.x, y, o.near], [o.x, y, o.far], [-o.x, y, o.far]];
      for (let i = 0; i < 4; i++) b.bar(c[i], c[(i + 1) % 4], r, 4);
    };
    ring(rim, rim.y, 0.0105);
    ring({ ...rim, x: 0.153, near: -0.132, far: -0.334 }, -0.06, 0.0055);
    ring(foot, foot.y, 0.0055);
    for (let i = 0; i <= 8; i++) {
      const t = -1 + i / 4;
      for (const side of ['near', 'far'] as const) b.bar([rim.x * t, rim.y, rim[side]], [foot.x * t, foot.y, foot[side]], 0.005, 3);
    }
    for (let i = 1; i < 5; i++) for (const s of [1, -1]) {
      const t = i / 5;
      b.bar([s * rim.x, rim.y, rim.near + (rim.far - rim.near) * t], [s * foot.x, foot.y, foot.near + (foot.far - foot.near) * t], 0.005, 3);
    }
  });
  part({ ...C, hex: '#1d6f78' }, () => b.ellipsoid(-0.03, -0.055, -0.235, 0.098, 0.066, 0.076, 12, 7).bar([-0.075, 0.004, -0.2], [-0.02, 0.022, -0.235], 0.011, 5).bar([-0.02, 0.022, -0.235], [0.03, 0.002, -0.255], 0.011, 5));
  part({ ...C, hex: '#123f46' }, () => b.box(-0.03, -0.03, -0.166, 0.09, 0.045, 0.012));
  part({ ...C, hex: '#f1e9d6' }, () => {
    b.push(0.1, -0.07, -0.235, 0.12);
    b.box(0, 0.025, 0, 0.03, 0.15, 0.11, { bottom: true });
    b.pop();
  });
  part({ ...C, hex: '#a8232c' }, () => {
    b.push(0.118, -0.07, -0.235, 0.12);
    b.box(0, 0.026, 0, 0.006, 0.154, 0.114, { bottom: true });
    b.pop();
  });
  // the knees, up and down with the pedals
  part({ v: CYCLE, move: MOVE.knee, hex: '#2c3445' }, () => {
    for (const s of [1, -1]) {
      b.ellipsoid(s * 0.093, -0.155, 0.05, 0.05, 0.046, 0.05, 11, 7);
      limb([s * 0.093, -0.158, 0.06], [s * 0.088, -0.31, 0.34], 0.049, 0.07, 10);
      limb([s * 0.093, -0.17, 0.035], [s * 0.088, -0.5, -0.02], 0.042, 0.036, 9);
    }
  });

  // ---------------------------------------------------------------- the motorbike: a café racer's cockpit (the user's picture): two clocks, a bolted yoke, the long tank running back under the eyes
  const M = { v: MOTO, move: MOVE.bars };
  const curve = (pts: readonly P3[], n: number): P3[] => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal').getPoints(n).map((q): P3 => [q.x, q.y, q.z]);
  const wire = (pts: readonly P3[], r: number, sides: number) => sweep(b, pts, r, sides);
  const frame = (at: P3, tilt: number, draw: () => void) => {
    b.pushMatrix(new THREE.Matrix4().makeRotationX(tilt).setPosition(...at));
    draw();
    b.pop();
  };
  part({ ...M, hex: '#aab1b7', face: FACE.chrome }, () => wire([...curve([[-0.215, 0.006, 0.008], [-0.165, 0.008, -0.014], [-0.115, -0.014, -0.034], [-0.065, -0.034, -0.044], [0, -0.038, -0.046], [0.065, -0.034, -0.044], [0.115, -0.014, -0.034], [0.165, 0.008, -0.014], [0.215, 0.006, 0.008]], 34)], 0.0125, 14));
  // the yoke: a dark plate over the forks, waisted, with a lip
  part({ ...M, hex: '#22252a', face: FACE.gloss }, () => {
    b.ellipsoid(0, -0.062, -0.028, 0.062, 0.017, 0.05, 24, 8);
    for (const s of [1, -1]) b.ellipsoid(s * 0.084, -0.06, -0.04, 0.036, 0.019, 0.036, 20, 8);
    b.ellipsoid(0, -0.066, -0.036, 0.105, 0.013, 0.028, 24, 6);
  });
  part({ ...M, hex: '#17191c' }, () => {
    for (const s of [1, -1]) {
      // a round housing for the switches by each grip, and the rubber its cables go into
      limb([s * 0.18, 0.011, -0.007], [s * 0.216, 0.005, 0.008], 0.024, 0.026, 18, true);
      limb([s * 0.1802, 0.011, -0.007], [s * 0.17, 0.012, -0.012], 0.024, 0.017, 18, true);
      limb([s * 0.195, -0.004, -0.002], [s * 0.19, -0.034, -0.012], 0.013, 0.009, 10);
    }
    // the lower half of the bridge
    b.ellipsoid(0, -0.092, -0.06, 0.105, 0.016, 0.036, 24, 8);
  });
  part({ ...M, hex: '#c9ced3', face: FACE.chrome }, () => {
    for (const s of [1, -1]) {
      // fork caps, the bars' clamps, a block on each bar with its two bolts
      b.cyl(s * 0.086, -0.045, -0.04, 0.0245, 0.0235, 0.007, 24);
      b.box(s * 0.05, -0.052, -0.045, 0.026, 0.03, 0.032);
      b.push(s * 0.145, -0.02, -0.022, s * 0.45);
      b.box(0, 0, 0, 0.026, 0.038, 0.034, { bottom: true });
      b.pop();
    }
  });
  part({ ...M, hex: '#b8893f', face: FACE.chrome }, () => { for (const s of [1, -1]) b.cyl(s * 0.086, -0.038, -0.04, 0.0155, 0.0145, 0.006, 20); });
  part({ ...M, hex: '#3b4048', face: FACE.chrome }, () => {
    for (const s of [1, -1]) {
      b.cyl(s * 0.086, -0.032, -0.04, 0.0085, 0.008, 0.007, 6, { flat: true });
      for (const z of [-0.0525, -0.0375]) b.cyl(s * 0.05, -0.022, z, 0.0045, 0.0042, 0.004, 6, { flat: true });
      b.push(s * 0.145, 0.018, -0.022, s * 0.45);
      for (const z of [-0.009, 0.009]) b.cyl(0, 0, z, 0.0042, 0.004, 0.003, 6, { flat: true });
      b.pop();
    }
    // the big nut on the steering head
    b.cyl(0, -0.047, -0.02, 0.0235, 0.022, 0.006, 24);
    b.cyl(0, -0.041, -0.02, 0.0165, 0.0155, 0.011, 6, { flat: true });
  });
  // the key in its lock, a leather strap on it
  part({ ...M, hex: '#d5dade', face: FACE.chrome }, () => { b.cyl(0.02, -0.035, -0.062, 0.0105, 0.01, 0.014, 16); b.box(0.02, -0.021, -0.062, 0.013, 0.014, 0.003); });
  part({ ...M, hex: '#8a4a26' }, () => wire(curve([[0.02, -0.012, -0.06], [0.006, -0.018, -0.045], [-0.016, -0.03, -0.018], [-0.026, -0.038, 0.004]], 8), 0.0052, 6));
  // switches: a grey rocker and the horn on the left, the red kill switch on the right
  part({ ...M, hex: '#8b9197' }, () => b.box(-0.198, 0.03, 0.004, 0.014, 0.009, 0.012).box(-0.19, 0.012, 0.024, 0.01, 0.008, 0.008));
  part({ ...M, hex: '#d2301f' }, () => b.box(0.197, 0.031, 0.002, 0.021, 0.011, 0.014));
  part({ ...M, hex: '#e8ebed' }, () => b.box(0.19, 0.012, 0.0245, 0.009, 0.008, 0.007));
  // the brake fluid's pot by the right clock
  part({ ...M, hex: '#9a6420', face: FACE.gloss }, () => b.cyl(0.128, 0.004, -0.052, 0.0165, 0.0165, 0.024, 20));
  part({ ...M, hex: '#1b1d20', face: FACE.gloss }, () => b.cyl(0.128, 0.028, -0.052, 0.0185, 0.018, 0.009, 20));
  part({ ...M, hex: RUBBER }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(a, c, 0.0205, 0.0195, 14, true);
      limb(between(a, c, 0.0), between(a, c, 0.045), 0.0265, 0.0265, 16, true);
      // ribs to hold on to
      for (let i = 0; i < 7; i++) limb(between(a, c, 0.12 + i * 0.12), between(a, c, 0.16 + i * 0.12), 0.0222, 0.0222, 12);
      // the clutch's cable and the brake's hose, a loop each round before the clocks and down past the lamp
      wire(curve([[s * 0.178, 0.004, -0.03], [s * 0.158, 0.03, -0.085], [s * 0.118, 0.012, -0.135], [s * 0.085, -0.12, -0.14]], 12), 0.0036, 6);
      wire(curve([[s * 0.19, -0.03, -0.012], [s * 0.165, -0.075, -0.02], [s * 0.12, -0.105, -0.05]], 8), 0.0042, 6);
    }
  });
  part({ ...M, hex: '#c3c9ce', face: FACE.chrome }, () => {
    for (const s of [1, -1]) {
      const [a, c] = grip(s);
      limb(between(a, c, 0.99), between(a, c, 1.05), 0.0225, 0.0185, 14, true);
      // the levers, one to each hand, with a ball at the end
      wire(curve([[s * 0.182, 0.012, -0.024], [s * 0.215, 0.008, -0.05], [s * 0.28, 0.0, -0.045], [s * 0.35, -0.01, -0.012]], 8), 0.0052, 8);
      b.ellipsoid(s * 0.35, -0.01, -0.012, 0.0075, 0.0075, 0.0075, 10, 6);
    }
  });
  // the lamp's back, low before the yoke
  part({ ...M, tint: TINT.paint, face: FACE.gloss }, () => b.ellipsoid(0, -0.055, -0.15, 0.1, 0.085, 0.07, 26, 12));
  // the two clocks side by side in chrome rings: the speed on the left, the revs on the right
  const DIAL = { x: 0.0545, y: 0.036, z: -0.088, r: 0.046, tilt: -0.62 } as const;
  for (const s of [-1, 1]) {
    const at: P3 = [s * DIAL.x, DIAL.y, DIAL.z];
    part({ ...M, hex: '#15171a', face: FACE.gloss }, () => frame(at, DIAL.tilt, () => { b.ellipsoid(0, 0, -0.012, DIAL.r + 0.004, DIAL.r + 0.004, 0.03, 30, 10); }));
    part({ ...M, hex: '#dfe4e7', face: FACE.chrome }, () => frame([at[0], at[1] + 0.0095, at[2] + 0.0135], DIAL.tilt, () => ring(DIAL.r + 0.0012, 0.0036, 40)));
    part({ ...M, face: s < 0 ? FACE.clock : FACE.revs }, () => disc([at[0], at[1] + 0.0105, at[2] + 0.0148], DIAL.r, DIAL.r, DIAL.tilt, 0, 44));
  }
  // two small lights between them: neutral, and the high beam
  part({ ...M, hex: '#3fd07a' }, () => b.ellipsoid(0, 0.012, -0.062, 0.0045, 0.0045, 0.003, 8, 4));
  part({ ...M, hex: '#5aa7ff' }, () => b.ellipsoid(0, 0.075, -0.112, 0.0045, 0.0045, 0.003, 8, 4));
  // round mirrors out past the hands on straight stalks: under the horizon, clear of the road ahead
  const MIRROR = { x: 0.34, y: 0.142, z: -0.05, r: 0.052 } as const;
  part({ ...M, hex: '#bcc3c8', face: FACE.chrome }, () => {
    for (const s of [1, -1]) {
      wire(curve([[s * 0.2, 0.022, -0.004], [s * 0.212, 0.044, -0.022], [s * 0.262, 0.088, -0.05], [s * (MIRROR.x - 0.02), MIRROR.y - 0.012, MIRROR.z - 0.012]], 12), 0.0046, 9);
      b.cyl(s * 0.2, 0.012, -0.004, 0.0085, 0.0075, 0.014, 6, { flat: true });
      b.push(s * MIRROR.x, MIRROR.y, MIRROR.z + 0.014, -s * 0.22);
      ring(MIRROR.r + 0.0008, 0.003, 34, 0.94);
      b.pop();
    }
  });
  part({ ...M, hex: DARK }, () => {
    for (const s of [1, -1]) {
      b.push(s * MIRROR.x, MIRROR.y, MIRROR.z, -s * 0.22);
      b.ellipsoid(0, 0, 0, MIRROR.r, MIRROR.r * 0.94, 0.015, 32, 6);
      b.pop();
    }
  });
  part({ ...M, face: FACE.glass }, () => {
    for (const s of [1, -1]) disc([s * MIRROR.x - s * 0.003, MIRROR.y, MIRROR.z + 0.0155], MIRROR.r - 0.0008, (MIRROR.r - 0.0008) * 0.94, 0, -s * 0.22, 40);
  });

  // the tank, from the yoke back between the knees until the picture ends: it stays where it is while the bars turn
  const T = { v: MOTO, move: MOVE.still };
  const TANK = { z0: -0.022, z1: 0.66 } as const;
  const along = (keys: ReadonlyArray<readonly [number, number]>, t: number): number => {
    const i = Math.max(1, keys.findIndex((k) => k[0] >= t));
    const [[t0, v0], [t1, v1]] = [keys[i - 1], keys[i]];
    const u = Math.min(1, (t - t0) / (t1 - t0));
    return v0 + (v1 - v0) * u * u * (3 - 2 * u);
  };
  const wide = (t: number) => along([[0, 0.076], [0.08, 0.094], [0.3, 0.12], [0.62, 0.134], [1, 0.12]], t) * Math.min(1, 0.35 + 0.65 * Math.sqrt(Math.min(1, t / 0.07)));
  const crest = (t: number) => along([[0, -0.094], [0.07, -0.084], [0.24, -0.078], [0.6, -0.094], [1, -0.142]], t);
  /** the skin at `t` from front to back and `a` round it (0 the right edge, PI the left), lifted by `up` */
  const skinAt = (t: number, a: number, up = 0): P3 => {
    const pow = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.84);
    return [pow(Math.cos(a)) * (wide(t) + up), crest(t) - 0.12 + pow(Math.sin(a)) * (0.12 + up), TANK.z0 + (TANK.z1 - TANK.z0) * t];
  };
  const skinNormal = (t: number, a: number): P3 => {
    const [p, q, r, w] = [skinAt(Math.min(1, t + 0.004), a), skinAt(Math.max(0, t - 0.004), a), skinAt(t, Math.min(Math.PI, a + 0.02)), skinAt(t, Math.max(0, a - 0.02))].map((v) => new THREE.Vector3(...v));
    const n = p.sub(q).cross(r.sub(w)).normalize();
    return n.x * Math.cos(a) + n.y * Math.sin(a) < 0 ? [-n.x, -n.y, -n.z] : [n.x, n.y, n.z];
  };
  const loft = (t0: number, t1: number, rows: number, a0: number, a1: number, seg: number, up = 0) => {
    const base = b.vertexCount;
    for (let i = 0; i <= rows; i++) for (let k = 0; k <= seg; k++) {
      const [t, a] = [t0 + ((t1 - t0) * i) / rows, a0 + ((a1 - a0) * k) / seg];
      b.vert(skinAt(t, a, up), skinNormal(t, a), 0, 0);
    }
    for (let i = 0; i < rows; i++) for (let k = 0; k < seg; k++) {
      const q = base + i * (seg + 1) + k;
      b.tri(q, q + seg + 2, q + seg + 1).tri(q, q + 1, q + seg + 2);
    }
  };
  part({ ...T, tint: TINT.paint, face: FACE.gloss }, () => {
    loft(0, 1, 26, 0, Math.PI, 26);
    // its rounded nose
    const nose = b.vert([0, crest(0) - 0.05, TANK.z0 - 0.012], [0, 0.3, -0.95], 0, 0);
    for (let k = 0; k <= 26; k++) b.vert(skinAt(0, (k / 26) * Math.PI), [0, 0.3, -0.95], 0, 0);
    for (let k = 0; k < 26; k++) b.tri(nose, nose + 1 + k, nose + 2 + k);
  });
  // two gold lines down either side
  part({ ...T, hex: '#d9b25c' }, () => {
    for (const a of [0.52, Math.PI - 0.56]) loft(0.1, 0.98, 18, a, a + 0.04, 1, 0.0008);
    for (const a of [0.64, Math.PI - 0.655]) loft(0.12, 0.97, 18, a, a + 0.015, 1, 0.0008);
  });
  // the filler: a chrome ring on six screws, the dark lid with its lock and its hinge
  const CAP_T = 0.235;
  const capAt = skinAt(CAP_T, Math.PI / 2);
  const onTank = (draw: () => void) => frame([0, capAt[1] - 0.002, capAt[2]], 0.02, draw);
  part({ ...T, hex: '#2a2d32', face: FACE.gloss }, () => onTank(() => b.cyl(0, 0, 0, 0.0475, 0.0465, 0.007, 36)));
  part({ ...T, hex: '#d3d8dc', face: FACE.chrome }, () => onTank(() => { b.cyl(0, 0.007, 0, 0.0445, 0.0425, 0.005, 36); b.cyl(0, 0.0172, 0.002, 0.0115, 0.0105, 0.003, 20); b.box(0, 0.0165, 0.022, 0.011, 0.004, 0.024); b.box(0, 0.0165, 0.0335, 0.026, 0.0045, 0.007); }));
  part({ ...T, hex: '#17191c', face: FACE.gloss }, () => onTank(() => { b.lathe(0, 0, [[0.034, 0.012], [0.032, 0.0155], [0.02, 0.0172], [0, 0.0175]], 32); }));
  part({ ...T, hex: '#50565d' }, () => onTank(() => { for (let i = 0; i < 6; i++) b.cyl(Math.cos((i / 6) * Math.PI * 2 + 0.5) * 0.0387, 0.012, Math.sin((i / 6) * Math.PI * 2 + 0.5) * 0.0387, 0.0028, 0.0026, 0.0016, 6, { flat: true }); b.box(0, 0.0202, 0.002, 0.0022, 0.0012, 0.011); }));

  // ---------------------------------------------------------------- the motorbike's rider: tan leather gloves closed round the grips, long cuffs, the arms from low outside, elbows out
  for (const s of [1, -1]) {
    const [a, c] = grip(s);
    const palm = between(a, c, 0.54);
    const wrist: P3 = [palm[0] + s * 0.022, palm[1] - 0.012, palm[2] + 0.06];
    const elbow: P3 = [palm[0] + s * 0.17, palm[1] - 0.25, palm[2] + 0.27];
    const on = (k: number): P3 => between([palm[0], palm[1] + 0.024, palm[2] - 0.006], wrist, k);
    part({ ...M, hex: '#8c4d28' }, () => {
      // the back of the hand, from the knuckles to the wrist
      b.ellipsoid(...on(0.26), 0.041, 0.0185, 0.031, 18, 10);
      b.ellipsoid(...on(0.55), 0.0335, 0.0205, 0.032, 18, 10);
      for (let i = 0; i < 4; i++) {
        const k = between(a, c, 0.31 + i * 0.155);
        const r = i === (s > 0 ? 3 : 0) ? 0.0092 : 0.0106;
        // over the grip, down its far side and in under it
        const bend = curve([[k[0], k[1] + 0.029, k[2] + 0.014], [k[0], k[1] + 0.0325, k[2] - 0.008], [k[0], k[1] + 0.017, k[2] - 0.0295], [k[0], k[1] - 0.012, k[2] - 0.0275], [k[0], k[1] - 0.026, k[2] - 0.008]], 7);
        wire(bend, r, 8);
      }
      // the thumb, round the inner end from below
      const thumb = curve([[palm[0] - s * 0.026, palm[1] + 0.004, palm[2] + 0.036], [palm[0] - s * 0.05, palm[1] - 0.004, palm[2] + 0.027], [palm[0] - s * 0.06, palm[1] - 0.02, palm[2] + 0.006]], 5);
      wire(thumb, 0.0113, 9);
      b.ellipsoid(...thumb[thumb.length - 1], 0.011, 0.011, 0.011, 10, 6);
      // the long cuff, wider towards the elbow
      limb(between(wrist, elbow, -0.05), between(wrist, elbow, 0.12), 0.0285, 0.0335, 18);
      limb(between(wrist, elbow, 0.12), between(wrist, elbow, 0.38), 0.0335, 0.046, 18);
    });
    // padded knuckles, ribs over the back of the hand, the strap round the wrist and the cuff's edge, in darker leather
    part({ ...M, hex: '#55290f' }, () => {
      for (let i = 0; i < 4; i++) {
        const k = between(a, c, 0.31 + i * 0.155);
        b.ellipsoid(k[0], k[1] + 0.0335, k[2] + 0.004, 0.0118, 0.0108, 0.0165, 12, 7);
      }
      for (let i = 0; i < 3; i++) {
        const m = on(0.42 + i * 0.13);
        wire(curve([[m[0] - 0.024, m[1] + 0.0145, m[2]], [m[0], m[1] + 0.0215, m[2] + 0.001], [m[0] + 0.024, m[1] + 0.0145, m[2]]], 5), 0.0028, 6);
      }
      limb(between(wrist, elbow, 0.03), between(wrist, elbow, 0.08), 0.0322, 0.0335, 18);
      limb(between(wrist, elbow, 0.36), between(wrist, elbow, 0.385), 0.0468, 0.0474, 18);
    });
    part({ ...M, hex: '#c9ced3', face: FACE.chrome }, () => { const m = between(wrist, elbow, 0.055); b.box(m[0], m[1] + 0.0335, m[2] + 0.014, 0.012, 0.004, 0.01); });
    part({ ...M, tint: TINT.skin }, () => limb(between(wrist, elbow, 0.36), between(wrist, elbow, 0.74), 0.036, 0.041, 16));
    part({ ...M, tint: TINT.sleeve }, () => limb(between(wrist, elbow, 0.68), between(wrist, elbow, 1.3), 0.05, 0.064, 16));
  }

  // ---------------------------------------------------------------- the rider's own hands, on all of the others: a fist round each grip, the thumb under, the forearm to the corner
  const H = { v: BOTH, move: MOVE.bars };
  for (const s of [1, -1]) {
    const [a, c] = grip(s);
    const palm = between(a, c, 0.56);
    const wrist: P3 = [palm[0] + s * 0.012, palm[1] - 0.02, palm[2] + 0.062];
    const elbow: P3 = [palm[0] + s * 0.075, palm[1] - 0.26, palm[2] + 0.36];
    part({ ...H, tint: TINT.skin }, () => {
      b.ellipsoid(palm[0], palm[1] + 0.008, palm[2] + 0.02, 0.046, 0.032, 0.038, 9, 6);
      for (let i = 0; i < 4; i++) {
        const k = between(a, c, 0.3 + i * 0.17);
        // over the grip and down its far side
        const [r, dx] = [0.0118 - (i === (s > 0 ? 3 : 0) ? 0.002 : 0), 0];
        limb([k[0] + dx, k[1] + 0.024, k[2] + 0.018], [k[0], k[1] + 0.028, k[2] - 0.016], r, r, 6);
        limb([k[0], k[1] + 0.03, k[2] - 0.014], [k[0], k[1] - 0.008, k[2] - 0.036], r, r * 0.9, 6, true);
        b.ellipsoid(k[0], k[1] + 0.029, k[2] - 0.015, r * 1.08, r * 1.08, r * 1.08, 6, 4);
      }
      limb([palm[0] - s * 0.03, palm[1] - 0.004, palm[2] + 0.026], [palm[0] - s * 0.055, palm[1] - 0.014, palm[2] - 0.004], 0.0135, 0.0115, 6, true);
      b.ellipsoid(wrist[0], wrist[1], wrist[2], 0.0288, 0.0288, 0.0288, 9, 6);
      limb(wrist, between(wrist, elbow, 0.62), 0.0275, 0.037, 9);
      limb([palm[0] + s * 0.004, palm[1] - 0.002, palm[2] + 0.03], wrist, 0.034, 0.0275, 9);
    });
    part({ ...H, tint: TINT.sleeve }, () => limb(between(wrist, elbow, 0.5), between(wrist, elbow, 1.25), 0.05, 0.068, 9));
    // a watch on the left: it is 8:25 after all
    if (s < 0) {
      part({ ...H, hex: '#22252a' }, () => limb(between(wrist, elbow, 0.06), between(wrist, elbow, 0.13), 0.0305, 0.0312, 9));
      part({ ...H, hex: '#e8edf0' }, () => b.ellipsoid(wrist[0] + 0.004, wrist[1] + 0.012, wrist[2] + 0.048, 0.017, 0.006, 0.019, 8, 4));
    }
  }

  const g = b.build();
  g.setAttribute('cockpit', new THREE.Float32BufferAttribute(info, 4));
  g.setAttribute('cockpitSpan', new THREE.Float32BufferAttribute(spans, 2));
  g.deleteAttribute('surf');
  return (geometry = g);
}

interface CockpitUniforms {
  uVehicle: { value: number };
  uTurn: { value: number };
  uSwing: { value: THREE.Vector2 };
  uDial: { value: THREE.Vector2 };
  uWay: { value: number };
  /** the pedals' turn, radians, for the knees */
  uCrank: { value: number };
  uSpan: { value: THREE.Vector2 };
  uPaint: { value: THREE.Color };
  uSkin: { value: THREE.Color };
  uSleeve: { value: THREE.Color };
  /** the motorbike's revs, 0..1 of their clock (`revsAt`) */
  uRevs: { value: number };
  /** the motorbike's two clock faces side by side (clockFace) */
  uClock: { value: THREE.Texture | null };
}

/** The clock runs to here, km/h, and its needle this far round to either side (radians) */
export const CLOCK = { top: 140, turn: 2.2 } as const;
/** Where on the clock a dial's 0..1 (rideLive.ts `dialOf`) stands, 0..1 of its own scale: the needle points at the number the road says */
const ON_CLOCK = (DRIVE_SPECS.moto.boost * 1.12 * 4.66) / CLOCK.top;
/** The revs' clock, thousands a minute: how far it goes and where the red begins */
export const REVS = { top: 10, red: 8 } as const;
/** What the revs' needle shows at a dial's 0..1: ticking over at a standstill, up through five gears, dropping back at each change */
export const revsAt = (dial: number): number => {
  const v = Math.max(0, Math.min(1, dial)) * 5;
  const gear = Math.min(4, Math.floor(v));
  return gear === 0 ? 0.12 + 0.6 * v : 0.44 + 0.3 * (v - gear);
};
/** The two faces, painted once, side by side: the marks, the numbers, and what they count */
function clockFace(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  return proceduralTexture('moto-clocks', 512, 256, (g) => {
    g.fillStyle = '#0b0e13';
    g.fillRect(0, 0, 512, 256);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const face = (cx: number, top: number, step: number, big: number, mid: number, red: number, label: string) => {
      g.save();
      g.translate(cx, 128);
      for (let v = 0; v <= top + 1e-6; v += step) {
        const a = ((v / top) * 2 - 1) * CLOCK.turn;
        const [x, y] = [Math.sin(a), -Math.cos(a)];
        const on = (n: number) => Math.abs(v / n - Math.round(v / n)) < 1e-6;
        g.strokeStyle = v >= red ? '#ff5a3a' : '#eef2f4';
        g.lineWidth = on(big) ? 5 : on(mid) ? 3 : 2;
        const inner = on(big) ? 103 : on(mid) ? 108 : 112;
        g.beginPath();
        g.moveTo(x * 121, y * 121);
        g.lineTo(x * inner, y * inner);
        g.stroke();
        if (!on(big)) continue;
        g.fillStyle = v >= red ? '#ff7a5c' : '#ffffff';
        g.font = '800 28px system-ui, sans-serif';
        g.fillText(String(Math.round(v)), x * 80, y * 82, 40);
      }
      g.fillStyle = '#b9c2c9';
      g.font = '700 20px system-ui, sans-serif';
      g.fillText(label, 0, 74);
      g.restore();
    };
    face(128, CLOCK.top, 5, 20, 10, 120, 'km/h');
    face(384, REVS.top, 0.5, 2, 1, REVS.red, 'x1000 rpm');
  });
}

export function createCockpit(shadows: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const uniforms: CockpitUniforms = {
    uVehicle: { value: 0 },
    /** the bars, radians, + to the left */
    uTurn: { value: 0 },
    /** what hangs: radians sideways and forward */
    uSwing: { value: new THREE.Vector2() },
    /** the needle 0..1 and the boost 0..1 */
    uDial: { value: new THREE.Vector2() },
    uWay: { value: 0 },
    uCrank: { value: 0 },
    uSpan: { value: new THREE.Vector2(0.9, 0.5) },
    uPaint: { value: new THREE.Color('#c8322f') },
    uSkin: { value: new THREE.Color('#c98f68') },
    uSleeve: { value: new THREE.Color('#2aa7c9') },
    uRevs: { value: 0.12 },
    uClock: { value: clockFace() },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'ride-cockpit';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, shineUniforms, { uRideSkyTop: sharedUniforms.uSkyTop, uRideSky: sharedUniforms.uSkyHorizon });
    const TURN = `
      vec3 ridePos = position;
      vec3 rideNor = normal;
      if (cockpit.y > 0.5 && cockpit.y < 1.5) {
        // round the steering head, which leans back towards the rider
        float c = cos(uTurn); float s = sin(uTurn);
        mat3 lean = mat3(1.0, 0.0, 0.0, 0.0, 0.923, 0.385, 0.0, -0.385, 0.923);
        mat3 yaw = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
        mat3 turn = lean * yaw * transpose(lean);
        ridePos = turn * (ridePos - vec3(0.0, 0.0, -0.05)) + vec3(0.0, 0.0, -0.05);
        rideNor = turn * rideNor;
      } else if (cockpit.y > 2.5) {
        // a knee: up as its pedal comes over the top, the other one down
        float leg = position.x > 0.0 ? 1.0 : -1.0;
        ridePos.y += leg * cos(uCrank) * 0.072;
        ridePos.z -= leg * sin(uCrank) * 0.045;
      } else if (cockpit.y > 1.5) {
        vec3 top = cockpit.x < 0.5 ? vec3(-0.203, 0.118, -0.04) : vec3(0.0, 0.0, -0.25);
        vec3 q = ridePos - top;
        ridePos = top + vec3(q.x - q.y * sin(uSwing.x), q.y * cos(uSwing.x), q.z - q.y * sin(uSwing.y));
        if (cockpit.x < 0.5) ridePos.x += uTurn * -0.03;
      }
      ridePos.xy += cockpitSpan * uSpan;`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 cockpit;
        attribute vec2 cockpitSpan;
        uniform float uVehicle;
        uniform float uTurn;
        uniform float uCrank;
        uniform vec2 uSwing;
        uniform vec2 uSpan;
        uniform vec3 uPaint;
        uniform vec3 uSkin;
        uniform vec3 uSleeve;
        varying vec3 vFace;`)
      .replace('#include <beginnormal_vertex>', `${TURN}\nvec3 objectNormal = rideNor;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (abs(cockpit.x - 2.0) > 0.5 || uVehicle > 3.5) && abs(cockpit.x - uVehicle) > 0.5 ? vec3(0.0) : ridePos;\nvFace = vec3(uv, cockpit.w);')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= cockpit.z < 0.5 ? vec3(1.0) : cockpit.z < 1.5 ? uPaint : cockpit.z < 2.5 ? uSkin : uSleeve;')
      // always in front of the world, its own parts still in their order
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.z * 0.01 - gl_Position.w * 0.99;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec2 uDial;
        uniform float uWay;
        uniform float uRevs;
        uniform sampler2D uClock;
        uniform vec3 uRideSkyTop;
        uniform vec3 uRideSky;
        varying vec3 vFace;
        ${SHINE_PARS}
        float rideLit = 0.2;
        float rideHash(float n) { return fract(sin(n * 91.7) * 4375.5); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFace.z > 1.5 && vFace.z < 2.5) {
          // the mirror: the road running away behind you, trees either side, the sky above
          vec2 m = vFace.xy;
          vec3 look = mix(uRideSky, uRideSkyTop, smoothstep(0.1, 1.0, m.y));
          float far = 0.06 - m.y;
          float day = mix(1.0, 0.1, uShineNight); // (behind you it is as dark as ahead)
          float bank = 0.16 + 0.32 * abs(m.x) + 0.08 * rideHash(floor(m.x * 9.0 + 4.0)) ;
          if (m.y < bank) look = mix(vec3(0.10, 0.19, 0.08), vec3(0.17, 0.28, 0.11), rideHash(floor((m.x + 2.0) * 14.0))) * day;
          if (far > 0.0) {
            float road = smoothstep(0.03, -0.03, abs(m.x) - (0.10 + far * 0.85));
            float line = step(abs(m.x), 0.012 + far * 0.035) * step(0.5, fract(0.45 / (far + 0.03) + uWay * 0.35));
            look = mix(vec3(0.16, 0.26, 0.10), vec3(0.23, 0.235, 0.25), road) * day;
            look = mix(look, vec3(0.8) * day, line * road);
          }
          // the glass is a little brighter at its upper edge
          diffuseColor.rgb = look + uRideSky * 0.12 * smoothstep(0.55, 1.0, m.y - m.x * 0.35);
          rideLit = 0.75;
        } else if (vFace.z > 5.5) {
          // the motorbike's clocks: the painted face, the needle on the number; round the revs the boost as a green arc inside the marks
          float revs = step(6.5, vFace.z);
          vec2 d = vFace.xy;
          float r = length(d);
          float turn = atan(d.x, d.y) / ${CLOCK.turn.toFixed(2)};
          vec3 look = texture2D(uClock, vec2(d.x * 0.25 + 0.25 + 0.5 * revs, d.y * 0.5 + 0.5)).rgb;
          float w = fwidth(r) + 0.004;
          float arc = revs * step(abs(turn), 1.0) * (1.0 - smoothstep(0.012, 0.012 + w, abs(r - 0.43)));
          look = mix(look, turn * 0.5 + 0.5 < uDial.y ? vec3(0.12, 0.85, 0.55) : vec3(0.1, 0.14, 0.17), arc);
          float at = (min(1.02, mix(uDial.x * ${ON_CLOCK.toFixed(4)}, uRevs, revs)) * 2.0 - 1.0) * ${CLOCK.turn.toFixed(2)};
          vec2 dir = vec2(sin(at), cos(at));
          float along = dot(d, dir);
          float off = abs(dot(d, vec2(dir.y, -dir.x)));
          look = mix(look, vec3(1.0, 0.3, 0.08), step(-0.16, along) * step(along, 0.86) * (1.0 - smoothstep(0.022, 0.022 + w, off + along * 0.012)));
          look = mix(look, vec3(0.62, 0.65, 0.68), 1.0 - smoothstep(0.1, 0.1 + w, r));
          diffuseColor.rgb = look;
          rideLit = 0.95;
        } else if (vFace.z > 0.5 && vFace.z < 1.5) {
          // the dial: a sweep of ticks, the needle, the boost as a green arc under it
          vec2 d = vFace.xy * vec2(1.55, 1.0) + vec2(0.0, 0.32);
          float r = length(d);
          float turn = atan(d.x, d.y) / 1.95;
          vec3 look = vec3(0.028, 0.036, 0.05);
          float tick = smoothstep(0.24, 0.12, abs(fract(turn * 5.0) - 0.5) * 2.0 - 0.0) ;
          float arc = step(abs(turn), 1.0) * smoothstep(0.03, 0.0, abs(r - 1.0) - 0.09);
          look = mix(look, turn > 0.62 ? vec3(0.95, 0.3, 0.16) : vec3(0.85, 0.9, 0.92), arc * (1.0 - tick * 0.0) * step(0.34, abs(fract(turn * 5.0) - 0.5)));
          float boost = step(abs(turn), 1.0) * smoothstep(0.02, 0.0, abs(r - 0.76) - 0.045);
          look = mix(look, turn * 0.5 + 0.5 < uDial.y ? vec3(0.12, 0.85, 0.55) : vec3(0.1, 0.14, 0.17), boost);
          float at = (uDial.x * 2.0 - 1.0) * 1.95 * 0.96;
          vec2 dir = vec2(sin(at), cos(at));
          float along = dot(d, dir);
          float off = abs(dot(d, vec2(dir.y, -dir.x)));
          look = mix(look, vec3(1.0, 0.42, 0.12), step(0.0, along) * step(along, 0.92) * smoothstep(0.045, 0.02, off));
          look = mix(look, vec3(0.75), smoothstep(0.15, 0.12, r));
          diffuseColor.rgb = look;
          rideLit = 0.95;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * rideLit;
        if (vFace.z > 4.5 && vFace.z < 5.5) {
          // a mirror's glass, a little bowed and tinted, turned up to the eye: the sky as it is, the haze over the horizon, the ground's tone under it. No picture of a road that is not there
          vec3 bowed = normalize(normal + vec3(vFace.xy * vec2(0.3, 0.2), 0.0) + vec3(0.0, 0.17, 0.0));
          vec3 r = (vec4(reflect(-normalize(vViewPosition), bowed), 0.0) * viewMatrix).xyz;
          float day = mix(1.0, 0.16, uShineNight);
          vec3 sky = mix(uShineLow, uShineTop, smoothstep(0.02, 0.55, r.y));
          vec3 land = mix(vec3(0.33, 0.32, 0.3), vec3(0.2, 0.2, 0.195), smoothstep(0.0, 0.5, -r.y)) * day;
          vec3 seen = mix(land, sky, smoothstep(-0.03, 0.05, r.y));
          seen = mix(seen, vec3(0.16, 0.19, 0.17) * day, 0.6 * exp(-pow((r.y - 0.015) / 0.045, 2.0)));
          float rim = smoothstep(0.8, 1.0, length(vFace.xy));
          totalEmissiveRadiance = seen * vec3(0.66, 0.74, 0.8) * (1.0 - 0.45 * rim) + vec3(1.0, 0.94, 0.82) * pow(max(dot(r, uShineSun), 0.0), 200.0) * (1.0 - uShineNight);
          diffuseColor.rgb = vec3(0.0);
        } else if (vFace.z > 2.5 && vFace.z < 4.5) {
          vec3 toEye = normalize(vViewPosition);
          vec4 shine = shineOf(normal, toEye);
          if (vFace.z < 3.5) {
            totalEmissiveRadiance += diffuseColor.rgb * shine.rgb * 0.85 + vec3(1.0, 0.93, 0.8) * shine.w * 1.6;
            diffuseColor.rgb *= 0.25;
          } else totalEmissiveRadiance += shine.rgb * (0.05 + 0.55 * shineEdge(normal, toEye)) + vec3(1.0, 0.93, 0.8) * shine.w * 0.9;
        }`);
  };
  material.customProgramCacheKey = () => 'ride-cockpit';
  material.userData.uniforms = uniforms;
  const mesh = new THREE.Mesh(cockpitGeometry(), material);
  mesh.name = 'ride-cockpit';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.matrixWorldAutoUpdate = false;
  mesh.castShadow = false;
  mesh.receiveShadow = shadows;
  return mesh;
}


/** Everything that changes from frame to frame. `steer` -1 left .. 1 right (a little past it standing still, where the bars go right over); `swing`: what hangs, radians */
export function setCockpit(mesh: THREE.Mesh, o: { vehicle: MountId; steer: number; speed: number; boost: number; way: number; swing: number; nod: number; crank?: number; paint?: string; skin?: THREE.Color; sleeve?: THREE.Color }): void {
  const u = (mesh.material as THREE.Material).userData.uniforms as CockpitUniforms;
  u.uVehicle.value = o.vehicle === 'cycle' ? CYCLE : o.vehicle === 'auto' ? 1 : o.vehicle === 'moto' ? MOTO : 0;
  u.uTurn.value = -o.steer * (o.vehicle === 'cycle' ? 0.32 : o.vehicle === 'auto' ? 0.3 : o.vehicle === 'moto' ? 0.2 : 0.24);
  u.uSwing.value.set(o.swing, o.nod);
  u.uDial.value.set(Math.max(0, Math.min(1, o.speed)), Math.max(0, Math.min(1, o.boost)));
  u.uRevs.value += (revsAt(o.speed) - u.uRevs.value) * 0.22; // the needle swings over, it does not jump
  u.uWay.value = o.way % 1000;
  u.uCrank.value = o.crank ?? 0;
  u.uPaint.value.set(o.paint ?? OWN_PAINT[o.vehicle === 'cycle' ? 'scooter' : o.vehicle]);
  if (o.skin) u.uSkin.value.copy(o.skin);
  if (o.sleeve) u.uSleeve.value.copy(o.sleeve);
}

/** `moto`: its bars stand higher in the picture and a little smaller, so that the tank shows under them on a wide screen too */
export const COCKPIT = { depth: 0.6, widest: 0.41, moto: { widest: 0.4, most: 0.8, low: 0.34, tallLow: 0.36 } } as const;
const _pos = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _tilt = new THREE.Euler();
const _scale = new THREE.Vector3();
const _in = new THREE.Matrix4();

/**
 * Where the bars stand in the lens's own frame, for a vertical lens of `fov` degrees and a picture `aspect` wide: at the bottom, as wide as the picture
 * leaves room for, both grips in it on a phone held upright too. `shake`, `roll`: the road under it. Writes the pillars' places as well
 */
export function placeCockpit(mesh: THREE.Mesh, camera: THREE.PerspectiveCamera, bob: number, roll: number): void {
  const halfH = COCKPIT.depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfW = halfH * camera.aspect;
  const u = (mesh.material as THREE.Material).userData.uniforms as CockpitUniforms;
  const moto = u.uVehicle.value === MOTO ? COCKPIT.moto : null;
  const s = Math.min(moto?.most ?? 1.12, Math.max(0.42, halfW / (moto?.widest ?? COCKPIT.widest)));
  const low = camera.aspect < 1 ? moto?.tallLow ?? 0.7 : moto?.low ?? 0.62;
  _pos.set(0, -halfH * low - 0.03 * s + bob, -COCKPIT.depth);
  _tilt.set(0.12, 0, roll);
  mesh.matrixWorld.compose(_pos, _rot.setFromEuler(_tilt), _scale.set(s, s, s));
  mesh.matrixWorld.premultiply(camera.matrixWorld);
  mesh.matrix.copy(mesh.matrixWorld);
  mesh.matrixWorldNeedsUpdate = false;
  // the pillars stand a third deeper than the bars, and the hood's edge at the top of the picture
  const deep = (COCKPIT.depth + 0.3 * s) / COCKPIT.depth;
  u.uSpan.value.set((halfW * deep * 0.965) / s, (halfH * deep * 0.8 + halfH * low) / s);
}
/** For the checks: the bars' matrix in the lens's frame alone */
export const cockpitInLens = (mesh: THREE.Mesh, camera: THREE.PerspectiveCamera): THREE.Matrix4 => _in.copy(camera.matrixWorld).invert().multiply(mesh.matrixWorld);
