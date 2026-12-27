import * as THREE from 'three';
import { GeoBuilder, type P3 } from '../world/geo';
import { sharedUniforms } from '../world/materials';
import { OWN_PAINT } from './paint';
import type { RideVehicleId } from './rideRules';

/**
 * What the rider sees of their own vehicle in first person: the scooter's headset with its dial, grips, levers and chrome mirrors, or the auto's
 * bars, dashboard, pillars and hood edge with a marigold string; and the rider's own two hands on the grips. One mesh, one draw call; the shader keeps
 * the vehicle asked for. It stands in the lens's own frame (+X right, +Y up, +Z towards you), the middle of the bars at the origin, and is placed
 * at draw time (`cockpitMatrix`), so it can never lag behind the picture. It is squeezed into the first hundredth of the depth range:
 * always in front of the road, never cut by a car that passes close.
 *
 * `cockpit` per vertex: which vehicle (0 scooter, 1 auto, 2 both), how it moves (`MOVE`), what colours it (`TINT`), what is drawn on it (`FACE`).
 * `cockpitSpan`: how far a vertex goes with the edges of the picture: the auto's pillars stand at the sides on a phone and on a laptop
 */
const MOVE = { still: 0, bars: 1, swing: 2 } as const;
const TINT = { none: 0, paint: 1, skin: 2, sleeve: 3 } as const;
const FACE = { none: 0, dial: 1, mirror: 2 } as const;
const BOTH = 2;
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

  // ---------------------------------------------------------------- the scooter
  const S = { v: 0, move: MOVE.bars };
  // the headset: a broad painted cowl sloping away, narrower at the grips
  part({ ...S, tint: TINT.paint }, () => {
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

  // ---------------------------------------------------------------- the rider's own hands, on both: a fist round each grip, the thumb under, the forearm to the corner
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
  uSpan: { value: THREE.Vector2 };
  uPaint: { value: THREE.Color };
  uSkin: { value: THREE.Color };
  uSleeve: { value: THREE.Color };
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
    uSpan: { value: new THREE.Vector2(0.9, 0.5) },
    uPaint: { value: new THREE.Color('#c8322f') },
    uSkin: { value: new THREE.Color('#c98f68') },
    uSleeve: { value: new THREE.Color('#2aa7c9') },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.name = 'ride-cockpit';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uRideSkyTop: sharedUniforms.uSkyTop, uRideSky: sharedUniforms.uSkyHorizon });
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
        uniform vec2 uSwing;
        uniform vec2 uSpan;
        uniform vec3 uPaint;
        uniform vec3 uSkin;
        uniform vec3 uSleeve;
        varying vec3 vFace;`)
      .replace('#include <beginnormal_vertex>', `${TURN}\nvec3 objectNormal = rideNor;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = cockpit.x < 1.5 && abs(cockpit.x - uVehicle) > 0.5 ? vec3(0.0) : ridePos;\nvFace = vec3(uv, cockpit.w);')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= cockpit.z < 0.5 ? vec3(1.0) : cockpit.z < 1.5 ? uPaint : cockpit.z < 2.5 ? uSkin : uSleeve;')
      // always in front of the world, its own parts still in their order
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.z * 0.01 - gl_Position.w * 0.99;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec2 uDial;
        uniform float uWay;
        uniform vec3 uRideSkyTop;
        uniform vec3 uRideSky;
        varying vec3 vFace;
        float rideLit = 0.2;
        float rideHash(float n) { return fract(sin(n * 91.7) * 4375.5); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFace.z > 1.5) {
          // the mirror: the road running away behind you, trees either side, the sky above
          vec2 m = vFace.xy;
          vec3 look = mix(uRideSky, uRideSkyTop, smoothstep(0.1, 1.0, m.y));
          float far = 0.06 - m.y;
          float bank = 0.16 + 0.32 * abs(m.x) + 0.08 * rideHash(floor(m.x * 9.0 + 4.0)) ;
          if (m.y < bank) look = mix(vec3(0.10, 0.19, 0.08), vec3(0.17, 0.28, 0.11), rideHash(floor((m.x + 2.0) * 14.0)));
          if (far > 0.0) {
            float road = smoothstep(0.03, -0.03, abs(m.x) - (0.10 + far * 0.85));
            float line = step(abs(m.x), 0.012 + far * 0.035) * step(0.5, fract(0.45 / (far + 0.03) + uWay * 0.35));
            look = mix(vec3(0.16, 0.26, 0.10), vec3(0.23, 0.235, 0.25), road);
            look = mix(look, vec3(0.8), line * road);
          }
          diffuseColor.rgb = look;
          rideLit = 0.75;
        } else if (vFace.z > 0.5) {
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * rideLit;');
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
export function setCockpit(mesh: THREE.Mesh, o: { vehicle: RideVehicleId; steer: number; speed: number; boost: number; way: number; swing: number; nod: number; skin?: THREE.Color; sleeve?: THREE.Color }): void {
  const u = (mesh.material as THREE.Material).userData.uniforms as CockpitUniforms;
  u.uVehicle.value = o.vehicle === 'auto' ? 1 : 0;
  u.uTurn.value = -o.steer * (o.vehicle === 'auto' ? 0.3 : 0.24);
  u.uSwing.value.set(o.swing, o.nod);
  u.uDial.value.set(Math.max(0, Math.min(1, o.speed)), Math.max(0, Math.min(1, o.boost)));
  u.uWay.value = o.way % 1000;
  u.uPaint.value.set(OWN_PAINT[o.vehicle]);
  if (o.skin) u.uSkin.value.copy(o.skin);
  if (o.sleeve) u.uSleeve.value.copy(o.sleeve);
}

export const COCKPIT = { depth: 0.6, widest: 0.41 } as const;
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
  const s = Math.min(1.12, Math.max(0.42, halfW / COCKPIT.widest));
  const low = camera.aspect < 1 ? 0.7 : 0.62;
  _pos.set(0, -halfH * low - 0.03 * s + bob, -COCKPIT.depth);
  _tilt.set(0.12, 0, roll);
  mesh.matrixWorld.compose(_pos, _rot.setFromEuler(_tilt), _scale.set(s, s, s));
  mesh.matrixWorld.premultiply(camera.matrixWorld);
  mesh.matrix.copy(mesh.matrixWorld);
  mesh.matrixWorldNeedsUpdate = false;
  const u = (mesh.material as THREE.Material).userData.uniforms as CockpitUniforms;
  // the pillars stand a third deeper than the bars, and the hood's edge at the top of the picture
  const deep = (COCKPIT.depth + 0.3 * s) / COCKPIT.depth;
  u.uSpan.value.set((halfW * deep * 0.965) / s, (halfH * deep * 0.8 + halfH * low) / s);
}
/** For the checks: the bars' matrix in the lens's frame alone */
export const cockpitInLens = (mesh: THREE.Mesh, camera: THREE.PerspectiveCamera): THREE.Matrix4 => _in.copy(camera.matrixWorld).invert().multiply(mesh.matrixWorld);
