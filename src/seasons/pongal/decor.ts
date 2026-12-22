import * as THREE from 'three';
import { GeoBuilder, SURF, type P2, type P3 } from '../../core/world/geo';
import { bigKolam, petal, sikkuKolam } from './kolam';
import { BULL, CANE, CANES, GROUND, KOLAM, LAMPS, PLANTAINS, POT, SIDE_KOLAMS, SIDE_KOLAM_R, THORANAMS, type Thoranam } from './site';

const CLAY = '#b8562e';
const CLAY_DARK = '#8a3a1f';
const MILK = '#fffdf4';
const CANE_SKIN = ['#5b2440', '#6b2c46', '#4d2338'];
const NODE = '#cdb98c';
const MANGO = ['#2f7d32', '#3c9140', '#256b2c'];
const MARIGOLD = ['#ff9a0c', '#ffc61e', '#f47a08'];
const JASMINE = '#fffbe9';
const X = new THREE.Vector3(1, 0, 0);

/** A repeatable 0..1 for piece `i`: the decor is the same on every screen */
const roll = (i: number, salt = 0): number => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** A flower head or a drop of foam: a small round body, `fine` or a coarse one for Fast */
const bead = (b: GeoBuilder, p: P3, r: number, fine: boolean, squash = 1) => b.ellipsoid(p[0], p[1], p[2], r, r * squash, r, fine ? 6 : 4, fine ? 4 : 2);

/** A flower on a string: half a `bead`'s triangles, for the hundreds that hang overhead */
const flower = (b: GeoBuilder, p: P3, r: number, fine: boolean) => b.ellipsoid(p[0], p[1], p[2], r, r, r, fine ? 5 : 4, fine ? 3 : 2);

/** A leaf seen from both sides: it runs from `p` along `dir` for `long`, bending down `droop`, `half` wide either side along `across` */
function blade(b: GeoBuilder, p: THREE.Vector3, dir: THREE.Vector3, across: THREE.Vector3, long: number, half: number, droop: number, steps: number): void {
  const at = (t: number, s: number): P3 => {
    const w = half * Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(t, 0.8))) * s;
    return [p.x + dir.x * long * t + across.x * w, p.y + dir.y * long * t - droop * t * t + across.y * w, p.z + dir.z * long * t + across.z * w];
  };
  for (let i = 0; i < steps; i++) {
    const [t0, t1] = [i / steps, (i + 1) / steps];
    b.quad(at(t0, -1), at(t0, 1), at(t1, 1), at(t1, -1)).quad(at(t0, 1), at(t0, -1), at(t1, -1), at(t1, 1));
  }
}

/** The clay pot on its hearth: milk foam over the rim, turmeric leaves round the neck, firewood under it, the plate of offerings beside */
function pongalPot(b: GeoBuilder, fine: boolean): void {
  const seg = fine ? 26 : 16;
  const H = POT.hearth;
  b.push(POT.x, POT.ground, POT.z);
  // a round of its own under the hearth, washed red with a white line, as at a front door
  b.mat(SURF.PAINT, '#8a3527').ring(0, 0, 0, 0.98, 0.034, seg + 6);
  b.mat(SURF.PAINT, '#fffaf0').ring(0, 0, 0.9, 0.94, 0.039, seg + 6);

  // the hearth: brick on three sides, open to the kolam, striped with rice flour
  b.mat(SURF.BRICK, '#c2653f');
  for (const s of [-1, 1]) b.box(s * 0.43, 0, -0.04, 0.24, H, 0.72);
  b.box(0, 0, -0.42, 1.1, H, 0.22);
  b.mat(SURF.PAINT, '#fffaf0');
  for (const s of [-1, 1]) for (const z of [-0.2, 0.06]) b.box(s * 0.43, 0, z, 0.25, H + 0.004, 0.035);
  for (const s of [-1, 1]) b.box(s * 0.43, H * 0.42, 0.322, 0.13, 0.045, 0.006, { back: false });
  // firewood, and the embers behind it
  b.mat(SURF.PAINT, '#6a4327');
  const logs: Array<[P3, P3, number]> = [[[-0.2, 0.05, 0.82], [0.05, 0.12, -0.12], 0.085], [[0.22, 0.05, 0.78], [-0.03, 0.13, -0.1], 0.08], [[0.02, 0.05, 0.88], [0.0, 0.16, -0.05], 0.09]];
  for (const [p, q, w] of logs) b.bar(p, q, w, 5);
  b.mat(SURF.PAINT, '#d9a066');
  for (const [p, q, w] of logs) {
    // the sawn ends
    const d = new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize();
    b.bar(p, [p[0] + d.x * 0.004, p[1] + d.y * 0.004, p[2] + d.z * 0.004], w * 0.86, 5);
    b.pushMatrix(new THREE.Matrix4().compose(new THREE.Vector3(p[0] + d.x * 0.005, p[1] + d.y * 0.005, p[2] + d.z * 0.005), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1)));
    b.ring(0, 0, 0, w * 0.42, 0, 6).pop();
  }
  b.mat(SURF.LAMP, '#ff6a1c');
  for (let i = 0; i < 6; i++) bead(b, [-0.16 + 0.065 * i, 0.055, 0.02 - 0.12 * roll(i)], 0.05, false, 0.7);

  // the pot: a round belly, a short neck, a turned lip
  const body: P2[] = [[0, H], [0.24, H + 0.01], [0.4, H + 0.1], [0.5, H + 0.25], [0.52, H + 0.38], [0.47, H + 0.54], [0.36, H + 0.66], [0.31, H + 0.73], [0.32, H + 0.8], [0.395, H + 0.87], [0.4, H + 0.9], [POT.mouthR, H + 0.905]];
  b.mat(SURF.PAINT, CLAY).lathe(0, 0, body, seg);
  const at = (y: number): number => {
    for (let i = 1; i < body.length; i++) if (body[i][1] >= y) return body[i - 1][0] + ((body[i][0] - body[i - 1][0]) * (y - body[i - 1][1])) / (body[i][1] - body[i - 1][1]);
    return body[body.length - 1][0];
  };
  /** a painted band round the belly, a breath off the clay */
  const band = (hex: string, y0: number, y1: number, air = 0.004) => b.mat(SURF.PAINT, hex).lathe(0, 0, [[at(H + y0) + air, H + y0], [at(H + y1) + air, H + y1]], seg);
  band(CLAY_DARK, 0.27, 0.41);
  band('#fffaf0', 0.245, 0.27, 0.006);
  band('#fffaf0', 0.41, 0.435, 0.006);
  // round it, flowers in rice flour and turmeric
  const marks = 12;
  for (let i = 0; i < marks; i++) {
    const a = (i / marks) * Math.PI * 2 + Math.PI / 2;
    const r = at(H + 0.34) + 0.008;
    bead(b.mat(SURF.PAINT, i % 2 ? '#ffcf33' : '#fffaf0'), [Math.cos(a) * r, H + 0.34, Math.sin(a) * r], i % 2 ? 0.026 : 0.036, fine);
  }
  // turmeric tied round the neck: leaves hanging out over the shoulder, the yellow roots in front
  const neck = H + 0.75;
  b.mat(SURF.LEAF, '#4c9a3a');
  const leaves = fine ? 11 : 8;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + 0.2;
    const out = new THREE.Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize();
    blade(b, new THREE.Vector3(Math.cos(a) * 0.32, neck, Math.sin(a) * 0.32), out, new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0.36 + 0.1 * roll(i), 0.055, 0.3 + 0.08 * roll(i, 2), 3);
  }
  for (const [i, a] of [1.25, 1.52, 1.8].entries()) bead(b.mat(SURF.PAINT, i % 2 ? '#f0a51a' : '#e58d12'), [Math.cos(a) * 0.36, neck + 0.01, Math.sin(a) * 0.36], 0.05, fine, 1.35);

  // the milk has boiled over: a dome of foam, and runs of it down the clay
  const top = H + 0.9;
  b.mat(SURF.PAINT, MILK).lathe(0, 0, [[0.4, top - 0.01], [0.42, top + 0.05], [0.34, top + 0.13], [0.18, top + 0.18], [0, top + 0.2]], seg);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r = i % 3 ? 0.31 : 0.16;
    bead(b, [Math.cos(a) * r, top + (i % 3 ? 0.09 : 0.17), Math.sin(a) * r], 0.1 + 0.035 * roll(i, 5), fine, 0.8);
  }
  for (const [k, a] of [1.0, 1.62, 2.35, 3.5, 4.6, 5.75, 0.2].entries()) {
    const long = 3 + Math.round(3 * roll(k, 7));
    for (let j = 0; j < long; j++) {
      const y = top - 0.02 - j * 0.085;
      const r = Math.max(at(y), j < 2 ? 0.4 : 0) + 0.012;
      bead(b, [Math.cos(a + 0.05 * Math.sin(j * 2.1 + k)) * r, y, Math.sin(a + 0.05 * Math.sin(j * 2.1 + k)) * r], (0.074 - 0.006 * j) * (j === long - 1 ? 1.22 : 1), fine, 1.25);
    }
  }
  b.pop();

  // offerings on plantain leaves either side: coconuts, bananas, a pumpkin
  for (const s of [-1, 1]) {
    b.push(POT.x + s * 0.94, GROUND + 0.034, POT.z + 0.62, s * 0.5);
    b.mat(SURF.LEAF, '#4aa13f').poly(petal(Math.PI / 2, -0.5, 0.52, 0.2, 8), 0.004);
    b.mat(SURF.LEAF, '#a7d46b').box(0, 0.004, 0, 0.022, 0.006, 0.9);
    if (s < 0) {
      bead(b.mat(SURF.PAINT, '#7a4a28'), [-0.04, 0.1, -0.14], 0.105, fine, 1.05);
      bead(b.mat(SURF.PAINT, '#86532d'), [0.07, 0.095, 0.07], 0.1, fine, 1.05);
      for (const [i, z] of [-0.14, 0.07].entries()) b.mat(SURF.PAINT, '#c69a63').cyl(i ? 0.07 : -0.04, 0.19, z, 0.035, 0, 0.06, 5, { top: false });
      bead(b.mat(SURF.PAINT, '#c8202f'), [0.0, 0.03, 0.25], 0.03, false);
    } else {
      b.push(-0.02, 0.09, -0.1).mat(SURF.PAINT, '#f08a1d');
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        b.ellipsoid(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, 0.075, 0.092, 0.075, fine ? 6 : 4, 4);
      }
      b.mat(SURF.PAINT, '#5a7a2c').cyl(0, 0.07, 0, 0.018, 0.012, 0.08, 5).pop();
      b.mat(SURF.PAINT, '#ffd02e');
      for (let i = 0; i < 5; i++) {
        const x = -0.09 + i * 0.045;
        b.bar([x, 0.05, 0.12], [x * 1.25, 0.075, 0.22], 0.05, 5).bar([x * 1.25, 0.075, 0.22], [x * 1.3, 0.06, 0.32], 0.042, 5);
      }
    }
    b.pop();
  }
}

/** One stick of sugarcane from the ground up, jointed, with its spray of leaves */
function cane(b: GeoBuilder, foot: P3, head: P3, i: number, fine: boolean): void {
  const [p, q] = [new THREE.Vector3(...foot), new THREE.Vector3(...head)];
  const joints = fine ? 8 : 6;
  const at = (t: number) => p.clone().lerp(q, t);
  const flat = (v: THREE.Vector3): P3 => [v.x, v.y, v.z];
  for (let k = 0; k < joints; k++) {
    const w = 0.078 - 0.02 * (k / joints);
    b.mat(SURF.GLOSS, CANE_SKIN[(i + k) % 3]).bar(flat(at(k / joints)), flat(at((k + 0.94) / joints)), w, fine ? 6 : 5);
    b.mat(SURF.PAINT, NODE).bar(flat(at((k + 0.935) / joints)), flat(at((k + 1) / joints)), w * 1.2, fine ? 6 : 5);
  }
  const up = q.clone().sub(p).normalize();
  const blades = fine ? 7 : 5;
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + i * 1.3;
    const dir = new THREE.Vector3(Math.cos(a) * 0.62, 0.95 + 0.4 * roll(k, i), Math.sin(a) * 0.62).addScaledVector(up, 0.3).normalize();
    const across = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    b.mat(SURF.LEAF, ['#5fa83c', '#7cbf4a', '#4b9433'][(k + i) % 3]);
    blade(b, at(0.93 + 0.07 * (k / blades)), dir, across, 0.95 + 0.35 * roll(k, i + 3), 0.036, 0.5 + 0.35 * roll(k, i + 9), fine ? 5 : 3);
  }
}

/** The bundles either side of the pot: five sticks each, spread at the foot, tied twice with coir and hung with a marigold string */
function sugarcane(b: GeoBuilder, fine: boolean): void {
  for (const [s, c] of CANES.entries()) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + s;
      const h = CANE.height - 0.35 * roll(i, s + 11);
      cane(b, [c.x + Math.cos(a) * 0.17, POT.ground, c.z + Math.sin(a) * 0.17], [c.x + c.lean + Math.cos(a) * -0.12, h, c.z + Math.sin(a) * -0.12], i + s * 5, fine);
    }
    for (const t of [0.4, 0.62]) {
      const x = c.x + c.lean * t;
      const y = CANE.height * t;
      b.mat(SURF.PAINT, '#d8b55e').cyl(x, y - 0.05, c.z, 0.1, 0.1, 0.1, fine ? 10 : 7);
      const n2 = fine ? 11 : 8;
      for (let i = 0; i < n2; i++) {
        const a = (i / n2) * Math.PI * 2;
        flower(b.mat(SURF.LEAF, MARIGOLD[i % 2]), [x + Math.cos(a) * 0.128, y + 0.075, c.z + Math.sin(a) * 0.128], 0.042, fine);
      }
    }
  }
}

/** Mango leaves and marigolds on a string, swags under it, a tassel at every tie. Leaves hang flat to the way it faces */
function thoranam(b: GeoBuilder, t: Thoranam, fine: boolean): void {
  const [a, z] = [new THREE.Vector3(...t.a), new THREE.Vector3(...t.b)];
  const len = a.distanceTo(z);
  const along = z.clone().sub(a).divideScalar(len);
  const out = new THREE.Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw));
  const at = (u: number, drop = 0, off = 0): P3 => {
    const y = a.y + (z.y - a.y) * u - t.sag * 4 * u * (1 - u) - drop;
    return [a.x + along.x * len * u + out.x * off, y, a.z + along.z * len * u + out.z * off];
  };
  b.mat(SURF.PAINT, '#c9a24a');
  const cord = Math.max(2, Math.round(len / 0.8));
  for (let i = 0; i < cord; i++) b.bar(at(i / cord), at((i + 1) / cord), 0.02, 3);
  // the leaves, every hand's breadth, tips down
  const leaves = Math.round(len / (fine ? 0.135 : 0.18));
  for (let i = 0; i < leaves; i++) {
    const u = (i + 0.5) / leaves;
    const turn = (roll(i, len) - 0.5) * 0.5;
    const dir = new THREE.Vector3(0, -1, 0).addScaledVector(along, turn * 0.45).normalize();
    const across = along.clone().multiplyScalar(Math.cos(turn)).addScaledVector(out, Math.sin(turn));
    b.mat(SURF.LEAF, MANGO[i % 3]);
    blade(b, new THREE.Vector3(...at(u, 0.0, 0.012 + 0.01 * (i % 2))), dir, across, 0.3 + 0.05 * roll(i, 3), 0.05, 0, 2);
  }
  // a row of marigolds over the leaves' stalks
  const heads = Math.round(len / (fine ? 0.2 : 0.26));
  for (let i = 0; i < heads; i++) flower(b.mat(SURF.LEAF, MARIGOLD[i % 3]), at((i + 0.5) / heads, 0.0, 0.05), 0.058, fine);
  // the swags: marigold strings looped from tie to tie, and a tassel with a jasmine tip at each tie
  const perLoop = fine ? 8 : 6;
  for (let l = 0; l < t.loops; l++) {
    for (let i = 0; i < perLoop; i++) {
      const k = (i + 0.5) / perLoop;
      flower(b.mat(SURF.LEAF, MARIGOLD[(i + l) % 2]), at((l + k) / t.loops, 0.05 + 0.3 * 4 * k * (1 - k), 0.075), 0.05, fine);
    }
  }
  for (let l = 0; l <= t.loops; l++) {
    const u = Math.min(1 - 0.05 / len, Math.max(0.05 / len, l / t.loops));
    for (let i = 0; i < 5; i++) flower(b.mat(SURF.LEAF, i === 4 ? JASMINE : MARIGOLD[(i + 1) % 3]), at(u, 0.06 + i * 0.085, 0.08), i === 4 ? 0.036 : 0.046, fine);
  }
}

/** A plantain tree cut for the gate: a pale stem, broad leaves arching off its top, the purple flower hanging */
function plantain(b: GeoBuilder, x: number, z: number, side: number, fine: boolean): void {
  b.push(x, 0.06, z);
  b.mat(SURF.LEAF, '#9fb65c').cyl(0, 0, 0, 0.125, 0.085, 2.35, fine ? 10 : 7, { top: false });
  b.mat(SURF.LEAF, '#7f9a46');
  for (const [i, h] of [0.55, 1.1, 1.65].entries()) b.cyl(0, h, 0, 0.122 - i * 0.01, 0.104 - i * 0.01, 0.3, fine ? 10 : 7, { top: false, a0: i, a1: i + 3.6 });
  const n = fine ? 7 : 5;
  for (let i = 0; i < n; i++) {
    // fanned across the post, out to the road: none reaches back into the opening's middle
    const a = -0.35 + (Math.PI + 0.7) * (i / (n - 1));
    const long = 1.05 + 0.3 * roll(i, x);
    const dir = new THREE.Vector3(Math.cos(a) * 0.72, 0.78 + 0.35 * Math.sin(a), 0.16 + 0.2 * roll(i, 4)).normalize();
    b.mat(SURF.LEAF, ['#5cab3a', '#74bd48', '#4a9a35'][i % 3]);
    blade(b, new THREE.Vector3(0, 2.28, 0), dir, new THREE.Vector3(-Math.sin(a) * 0.55, Math.cos(a) * 0.35, 0.8).normalize(), long, 0.17, 0.62, fine ? 6 : 4);
  }
  // the flower on its bent stalk, and the first small green hand of fruit
  b.mat(SURF.LEAF, '#7f9a46').bar([0, 2.25, 0.02], [side * 0.2, 2.2, 0.2], 0.05, 5).bar([side * 0.2, 2.2, 0.2], [side * 0.25, 1.86, 0.26], 0.045, 5);
  b.mat(SURF.PAINT, '#7a1f4b').ellipsoid(side * 0.255, 1.72, 0.265, 0.085, 0.17, 0.085, fine ? 8 : 5, 5);
  b.mat(SURF.PAINT, '#a9c44c');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.bar([side * 0.23 + Math.cos(a) * 0.03, 2.03, 0.23 + Math.sin(a) * 0.03], [side * 0.23 + Math.cos(a) * 0.1, 2.12, 0.23 + Math.sin(a) * 0.1], 0.045, 4);
  }
  b.pop();
}

/** The Mattu Pongal bull in painted clay: limewashed, horns in three colours, a marigold garland, bells and a silk on its back */
function bull(b: GeoBuilder, fine: boolean): void {
  const s1 = fine ? 14 : 9;
  const s2 = fine ? 8 : 6;
  const BODY = '#f2e8d8';
  const SHADE = '#b9aa95';
  b.push(BULL.x, POT.ground, BULL.z, BULL.yaw);
  // a low plinth, kaavi red with white lines
  const [hw, hd] = BULL.half;
  b.mat(SURF.PAINT, '#8a3527').box(0, 0, 0, hw * 2, BULL.plinth, hd * 2);
  b.mat(SURF.PAINT, '#fffaf0').box(0, BULL.plinth * 0.62, 0, hw * 2 + 0.012, 0.03, hd * 2 + 0.012, { top: false });
  b.push(0, BULL.plinth, 0);
  b.mat(SURF.PAINT, BODY);
  // barrel, chest, rump, the hump of a zebu, the neck and its dewlap
  b.ellipsoid(0, 0.78, -0.08, 0.29, 0.3, 0.6, s1, s2);
  b.ellipsoid(0, 0.8, 0.34, 0.27, 0.33, 0.3, s1, s2);
  b.ellipsoid(0, 0.83, -0.48, 0.265, 0.28, 0.24, s1, s2);
  b.mat(SURF.PAINT, SHADE).ellipsoid(0, 1.13, 0.2, 0.13, 0.2, 0.2, s1, s2);
  b.mat(SURF.PAINT, BODY);
  b.pushMatrix(new THREE.Matrix4().makeTranslation(0, 0.95, 0.52).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromAxisAngle(X, 0.62))));
  b.ellipsoid(0, 0.1, 0, 0.17, 0.33, 0.2, s1, s2).pop();
  b.ellipsoid(0, 0.72, 0.62, 0.05, 0.26, 0.12, 8, 6);
  // head: a long face, a pale muzzle, dark eyes, ears out
  b.pushMatrix(new THREE.Matrix4().makeTranslation(0, 1.2, 0.8).multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromAxisAngle(X, 0.5))));
  b.ellipsoid(0, 0.04, 0, 0.135, 0.145, 0.16, s1, s2);
  b.ellipsoid(0, -0.04, 0.16, 0.095, 0.095, 0.17, s1, s2);
  b.mat(SURF.PAINT, '#5b463c').ellipsoid(0, -0.06, 0.29, 0.078, 0.07, 0.055, 10, 6);
  b.mat(SURF.PAINT, '#1b1513');
  for (const k of [-1, 1]) b.ellipsoid(k * 0.112, 0.035, 0.09, 0.024, 0.032, 0.03, 7, 5);
  b.mat(SURF.PAINT, '#c8202f').ellipsoid(0, 0.09, 0.145, 0.034, 0.034, 0.02, 8, 4);
  b.pop();
  b.mat(SURF.PAINT, '#d9c5b0');
  for (const k of [-1, 1]) blade(b, new THREE.Vector3(k * 0.12, 1.26, 0.74), new THREE.Vector3(k, -0.12, -0.1).normalize(), new THREE.Vector3(0, 0.6, 0.8), 0.24, 0.055, 0.06, 3);
  // horns: up and out in a lyre, blue, red and a gold tip
  for (const k of [-1, 1]) {
    const curve = [[0.075, 1.3, 0.76], [0.17, 1.41, 0.73], [0.225, 1.55, 0.71], [0.215, 1.69, 0.72], [0.17, 1.81, 0.75]].map(([x, y, z]): P3 => [k * x, y, z]);
    const paint = ['#1f6fc4', '#1f6fc4', '#d3232f', '#ffc61e'];
    const thick = [0.078, 0.066, 0.052, 0.036];
    for (let i = 0; i < 4; i++) b.mat(SURF.GLOSS, paint[i]).bar(curve[i], curve[i + 1], thick[i], fine ? 8 : 5);
    bead(b.mat(SURF.PAINT, '#ffc61e'), curve[4], 0.03, fine);
    bead(b.mat(SURF.PAINT, '#ffc61e'), curve[2], 0.036, fine);
  }
  // legs and hooves, the tail and its tuft
  for (const [x, z] of [[-0.16, 0.42], [0.16, 0.36], [-0.16, -0.5], [0.16, -0.44]] as const) {
    b.mat(SURF.PAINT, BODY).bar([x, 0.62, z], [x, 0.3, z + 0.02], 0.17, fine ? 8 : 5).bar([x, 0.32, z + 0.02], [x, 0.08, z], 0.115, fine ? 8 : 5);
    b.mat(SURF.PAINT, '#4a3a33').cyl(x, 0, z + 0.01, 0.075, 0.062, 0.09, fine ? 9 : 6);
  }
  b.mat(SURF.PAINT, SHADE).bar([0, 1.0, -0.7], [0.03, 0.72, -0.78], 0.05, 5).bar([0.03, 0.72, -0.78], [0.05, 0.42, -0.76], 0.04, 5);
  b.mat(SURF.PAINT, '#2a201c').ellipsoid(0.052, 0.33, -0.76, 0.045, 0.12, 0.045, 7, 5);
  // the silk on its back, bordered in gold: a shell a finger over the barrel
  const silk = (z0: number, z1: number, hex: string, air: number) => {
    b.mat(SURF.PAINT, hex);
    const n = fine ? 10 : 7;
    const p = (i: number, z: number): P3 => {
      const a = -1.25 + (2.5 * i) / n;
      const k = Math.sqrt(Math.max(0, 1 - ((z + 0.08) / 0.6) ** 2));
      return [Math.sin(a) * (0.29 * k + air), 0.78 + Math.cos(a) * (0.3 * k + air), z];
    };
    for (let i = 0; i < n; i++) b.quad(p(i, z1), p(i + 1, z1), p(i + 1, z0), p(i, z0));
  };
  silk(-0.34, 0.06, '#1c8a5a', 0.03);
  silk(-0.39, -0.33, '#ffc61e', 0.034);
  silk(0.05, 0.11, '#ffc61e', 0.034);
  // the garland round its neck, two rows of marigold and jasmine, and the bell under it
  const N = fine ? 20 : 13;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const q = new THREE.Vector3(Math.cos(a) * 0.235, Math.sin(a) * 0.31, 0).applyAxisAngle(X, 0.55).add(new THREE.Vector3(0, 0.9, 0.53));
    bead(b.mat(SURF.LEAF, MARIGOLD[i % 2]), [q.x, q.y, q.z], 0.058, fine);
  }
  b.mat(SURF.GLOSS, '#e0aa2a').cyl(0, 0.44, 0.73, 0.062, 0.03, 0.1, 9);
  b.pop().pop();
}

/** A little clay lamp: a pinched bowl with its oil (the flame is steam.ts's) */
function lamp(b: GeoBuilder, [x, y, z]: P3): void {
  b.mat(SURF.PAINT, CLAY).lathe(x, z, [[0.045, y], [0.085, y + 0.045], [0.072, y + 0.048]], 8);
  b.mat(SURF.PAINT, '#e9b44c').ring(x, z, 0, 0.074, y + 0.036, 8);
}

/** The parts, by name: verify and the counts read them one at a time */
export const PONGAL_PARTS: Readonly<Record<string, (b: GeoBuilder, fine: boolean) => void>> = {
  kolam: (b, fine) => bigKolam(b, KOLAM.x, KOLAM.z, KOLAM.r, GROUND, fine),
  sikku: (b, fine) => SIDE_KOLAMS.forEach(([x, z]) => sikkuKolam(b, x, z, SIDE_KOLAM_R, GROUND, fine)),
  pot: pongalPot,
  sugarcane,
  thoranam: (b, fine) => THORANAMS.forEach((t) => thoranam(b, t, fine)),
  plantains: (b, fine) => PLANTAINS.forEach(([x, z], i) => plantain(b, x, z, i ? -1 : 1, fine)),
  bull,
  lamps: (b) => LAMPS.forEach((l) => lamp(b, l)),
};
/** Everything solid of the Pongal campus in one geometry: one draw call with the campus's own surface material. `fine`: Full's build, Fast's is about half */
export function createPongalGeometry(fine: boolean): THREE.BufferGeometry {
  const b = new GeoBuilder();
  for (const part of Object.values(PONGAL_PARTS)) part(b, fine);
  return b.build();
}
