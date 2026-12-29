import * as THREE from 'three';
import type { TrafficKind } from '../ride/rideRules';
import { GeoBuilder, SURF, type P2, type P3 } from '../world/geo';
import { CLUMPS, POLES as CAMPUS_POLES, shellFootprints, streetAt } from '../world/south/shell';
import { dice } from './clear';
import { VILLAGE, along, offRoad, roadAt } from './route';

/**
 * The way from the Arch Gate to the shops by the service road, as a village road here is lived in: a tea stall and a fruit cart where people stand, autos
 * waiting by the gate, tender coconuts under a tree, a bus shelter, cows, lamps down one side, wires down the other, flowers over the long walls. **None of it
 * is a real shop or a real person**, and nothing has a name on it. It stands in the strip beside the tar that a rider cannot reach (roadGround.ts `STRAY`),
 * is part of the link's one mesh (roadMesh.ts), and its trees, autos and lights are the highway's own: no draw call more
 */
/** From here to the first shops: x of the village road, which runs west */
const [EAST, WEST] = [-52, -262];
interface Place {
  x: number;
  z: number;
  /** a thing here looks at the road along its own +z */
  yaw: number;
}
const _r = { x: 0, z: 0, yaw: 0 };
const AT_X = VILLAGE.path.map((p, i) => [p[0], VILLAGE.cum[i]] as const);
/** So far beside the road's middle where it is at `x`: `side` 1 the village's, -1 the campus's */
export function laneAt(x: number, side: 1 | -1, off: number): Place {
  const i = Math.max(1, AT_X.findIndex((p) => p[0] <= x));
  const [a, b] = [AT_X[i - 1], AT_X[i]];
  roadAt(VILLAGE, a[1] + ((b[1] - a[1]) * (a[0] - x)) / (a[0] - b[0] || 1), _r);
  const { yaw } = _r;
  return { x: _r.x + Math.cos(yaw) * side * off, z: _r.z - Math.sin(yaw) * side * off, yaw: yaw - (side * Math.PI) / 2 };
}

/** Lamps on the campus's side, their arms over the road */
export const LANE_LAMPS: ReadonlyArray<Place & { head: P2 }> = Array.from({ length: 9 }, (_, i) => {
  const x = -57 - i * 25.5;
  const p = laneAt(x, -1, x > -170 ? 5.25 : 6);
  const h = laneAt(x, -1, 3.3);
  return { ...p, head: [h.x, h.z] as const };
});
/** A bulb over each stall */
export const LANE_BULBS: ReadonlyArray<{ x: number; y: number; z: number }> = ([[-66, 1], [-97, 1], [-127, 1], [-143, -1]] as const).map(([x, side]) => ({ ...laneAt(x, side, 5.2), y: 1.95 }));
/** Whoever waits there: autos by the gate, looking up and down the road */
export const LANE_PARKED: ReadonlyArray<Place & { kind: TrafficKind; paint: number }> = ([[-73.6, 1, 0, 0], [-77.2, 1, 0, 3], [-134.5, 1, 1, 4], [-160.5, -1, 0, 1]] as const).map(([x, side, turn, paint]) => {
  const p = laneAt(x, side, 5.35);
  return { ...p, yaw: p.yaw + (turn ? 1 : -1) * (Math.PI / 2) + 0.06, kind: 'auto', paint };
});

/** Rain trees and palms close by the road, where neither a house nor one of the campus's own stands */
export const LANE_TREES: ReadonlyArray<{ palm: boolean; x: number; z: number; s: number; scale: number; turn: number; tint: number }> = (() => {
  const out: Array<{ palm: boolean; x: number; z: number; s: number; scale: number; turn: number; tint: number }> = [];
  const random = dice(1973);
  const houses = shellFootprints().map((h) => {
    const [xs, zs] = [h.pts.map((p) => p[0]), h.pts.map((p) => p[1])];
    return [Math.min(...xs) - 1.6, Math.max(...xs) + 1.6, Math.min(...zs) - 1.6, Math.max(...zs) + 1.6] as const;
  });
  for (let x = EAST - 4; x > WEST - 2; x -= 8.5) for (const side of [1, -1] as const) {
    const at = x + random() * 4;
    const p = laneAt(at, side, (at < -172 ? 11.4 : 8.4) + random() * 3.4);
    const [palm, scale, turn, tint] = [random() < 0.26, 0.95 + random() * 0.5, random() * 6.28, random() * 0.54];
    if (random() < 0.12 || offRoad(VILLAGE, p.x, p.z).off < 7.4) continue;
    if (houses.some((h) => p.x > h[0] && p.x < h[1] && p.z > h[2] && p.z < h[3]) || CLUMPS.some(([cx, cz, k]) => Math.hypot(cx - p.x, cz - p.z) < 1.9 * k + 1.4)) continue;
    // nothing in the mouths of the lanes that turn off it
    if (side > 0 && [-88, -120, -124, -154, -178, -181].some((m) => Math.abs(p.x - m) < 4.2)) continue;
    out.push({ palm, x: p.x, z: p.z, s: along(p.x, p.z).s, scale, turn, tint });
  }
  return out;
})();

const SKINS = ['#8a5a3a', '#a06c46', '#74492f', '#b27c54'] as const;
/** Somebody standing about, or sitting on a bench `sits` high */
function person(b: GeoBuilder, x: number, z: number, turn: number, shirt: string, legs: string, o: { sits?: number; holds?: boolean; saree?: boolean } = {}): void {
  const skin = SKINS[Math.floor(Math.abs(x * 7.3 + z * 3.1 + turn * 2)) % 4];
  const hip = o.sits ?? 0.74;
  b.push(x, 0, z, turn);
  if (o.saree) b.mat(SURF.PAINT, legs).lathe(0, 0, [[0.23, 0.02], [0.2, 0.4], [0.165, 0.84]], 8);
  else for (const e of [1, -1]) {
    b.mat(SURF.PAINT, legs);
    if (o.sits) b.bar([e * 0.09, hip + 0.06, 0], [e * 0.11, hip + 0.04, 0.4], 0.15, 5).bar([e * 0.11, hip + 0.06, 0.4], [e * 0.11, 0.05, 0.44], 0.12, 5);
    else b.bar([e * 0.085, hip + 0.05, 0], [e * 0.1, 0.04, 0.02], 0.14, 5);
    b.mat(SURF.PAINT, '#2a2320').box(e * 0.105, 0, o.sits ? 0.5 : 0.06, 0.09, 0.06, 0.23);
  }
  b.mat(SURF.PAINT, shirt).lathe(0, 0, [[0.15, hip], [0.165, hip + 0.22], [0.2, hip + 0.45], [0.09, hip + 0.55]], 8, 1, 0.62);
  for (const e of [1, -1]) {
    const elbow: P3 = [e * 0.25, hip + 0.24, 0.03];
    b.mat(SURF.PAINT, shirt).bar([e * 0.185, hip + 0.47, 0], elbow, 0.095, 5);
    b.mat(SURF.PAINT, skin).bar(elbow, o.holds && e > 0 ? [0.1, hip + 0.42, 0.26] : [e * 0.24, hip + (o.sits ? 0.1 : 0.02), o.sits ? 0.24 : 0.07], 0.07, 5);
  }
  if (o.holds) b.mat(SURF.PAINT, '#e9e2cf').cyl(0.1, hip + 0.41, 0.28, 0.03, 0.036, 0.09, 6);
  b.mat(SURF.PAINT, skin).bar([0, hip + 0.52, 0], [0, hip + 0.64, 0.01], 0.09, 5).ellipsoid(0, hip + 0.73, 0.015, 0.09, 0.12, 0.1, 8, 5);
  b.mat(SURF.PAINT, '#17130f').ellipsoid(0, hip + 0.775, -0.012, 0.099, 0.1, 0.108, 8, 4);
  if (o.saree) b.ellipsoid(0, hip + 0.7, -0.11, 0.055, 0.055, 0.05, 6, 3);
  b.pop();
}
const bench = (b: GeoBuilder, x: number, z: number, w: number): void => {
  b.mat(SURF.PAINT, '#7a5232').box(x, 0.4, z, w, 0.06, 0.3, { bottom: true });
  for (const e of [1, -1]) b.box(x + e * (w / 2 - 0.12), 0, z, 0.07, 0.4, 0.26, { top: false });
};
/** A roof of tin or cloth on four posts, falling to the road */
function roof(b: GeoBuilder, w: number, d: number, y: number, hex: string): void {
  const [x, z] = [w / 2 + 0.16, d / 2 + 0.16];
  b.mat(SURF.PAINT, hex).quad([-x, y, z], [x, y, z], [x, y + 0.3, -z], [-x, y + 0.3, -z]);
  b.mat(SURF.PAINT, '#4d4a44').quad([x, y - 0.03, z], [-x, y - 0.03, z], [-x, y + 0.27, -z], [x, y + 0.27, -z]);
  b.mat(SURF.PAINT, hex).quad([-x, y - 0.16, z], [x, y - 0.16, z], [x, y, z], [-x, y, z]);
  b.mat(SURF.PAINT, '#5b4a38');
  for (const e of [1, -1]) for (const f of [1, -1]) b.box((e * w) / 2, 0, (f * d) / 2, 0.06, y + (f < 0 ? 0.28 : 0), 0.06, { top: false });
}
/** Tufts and small bushes, on what is not trodden bare */
function scrub(b: GeoBuilder, rich: boolean): void {
  const random = dice(408);
  for (let x = EAST - 2; x > WEST; x -= rich ? 1.7 : 4.2) for (const side of [1, -1] as const) {
    const off = x < -172 ? 5.6 + random() * 1.2 : 4.75 + random() * (side < 0 && x < -124 ? 2.4 : 0.9);
    const [r, dry, big] = [0.14 + random() * 0.2, random(), random()];
    if (random() < (side > 0 && x > -172 ? 0.5 : 0.25)) continue;
    const p = laneAt(x + random(), side, off);
    b.mat(SURF.LEAF, dry > 0.72 ? '#a8a04a' : dry > 0.35 ? '#5f8a35' : '#48702b').ellipsoid(p.x, r * 0.5, p.z, r * (big > 0.86 ? 2 : 1.2), r * (big > 0.86 ? 2 : 1), r * 1.1, 6, 3);
  }
}
/** Flowers that hang over a wall: a heap of leaves with the colour in patches on it */
function creeper(b: GeoBuilder, p: Place, y: number, wide: number, hex: string, rich: boolean): void {
  b.push(p.x, y, p.z, p.yaw);
  const n = rich ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * wide;
    const h = 0.3 + 0.16 * Math.sin(i * 2.6 + p.x);
    b.mat(SURF.LEAF, i % 2 ? '#4b7632' : '#3f6a2c').ellipsoid(u, 0.08, 0.06, (wide / n) * 0.72, h, 0.42, 7, 4);
    b.mat(SURF.LEAF, hex).ellipsoid(u + 0.16 * Math.sin(i * 4.1), 0.12 + h * 0.42, 0.2, (wide / n) * 0.44, h * 0.62, 0.32, 7, 3);
    if (rich) b.ellipsoid(u - 0.22, -0.26 - 0.14 * Math.sin(i * 1.7), 0.26, 0.24, 0.3, 0.13, 6, 3);
  }
  b.pop();
}

/** Everything beside it that is not a tree, a vehicle or a light, into the link's mesh */
export function lane(b: GeoBuilder, rich: boolean): void {
  const put = (x: number, side: 1 | -1, off: number, draw: () => void, turn = 0) => {
    const p = laneAt(x, side, off);
    b.push(p.x, 0, p.z, p.yaw + turn);
    draw();
    b.pop();
  };
  scrub(b, rich);

  // ---- the lamps
  for (const l of LANE_LAMPS) {
    b.push(l.x, 0, l.z, l.yaw).mat(SURF.PAINT, '#8f979b').cyl(0, 0, 0, 0.085, 0.05, 6, 7, { top: false }).bar([0, 5.7, 0], [0, 6.3, 1.9], 0.07, 5);
    b.mat(SURF.PAINT, '#5d666b').box(0, 0, 0, 0.26, 0.34, 0.26).box(0, 6.24, 2.02, 0.24, 0.09, 0.62, { bottom: false });
    b.mat(SURF.PAINT, '#f4f1e2').quad([-0.1, 6.235, 1.74], [0.1, 6.235, 1.74], [0.1, 6.235, 2.3], [-0.1, 6.235, 2.3]).pop();
  }
  // ---- the wires: along the campus's own poles, and on past the last of them
  {
    const own = [-168, -196, -224, -252].map((x): P3 => {
      const p = laneAt(x, 1, x > -180 ? 5.4 : 6.1);
      b.mat(SURF.CONCRETE, '#a9a59b').cyl(p.x, 0, p.z, 0.15, 0.1, 8.4, 5, { top: false });
      b.push(p.x, 7.7, p.z, p.yaw).mat(SURF.PAINT, '#4a4f52').box(0, 0, 0, 0.1, 0.1, 1.8).pop();
      return [p.x, 7.78, p.z];
    });
    const line: P3[] = [...CAMPUS_POLES.filter((x) => x < -40).map((x): P3 => {
      const { z, rot } = streetAt(x);
      return [x + Math.sin(rot) * 5, 7.78, z + Math.cos(rot) * 5];
    }).sort((p, q) => q[0] - p[0]), ...own];
    const n = rich ? 6 : 3;
    b.mat(SURF.PAINT, '#2b2d2f');
    for (let i = 1; i < line.length; i++) for (const e of rich ? [0.75, 0, -0.75] : [0]) {
      const [p, q] = [line[i - 1], line[i]];
      const at = (k: number): P3 => [p[0] + (q[0] - p[0]) * k, 7.78 - 1.1 * (1 - (2 * k - 1) ** 2), p[2] + (q[2] - p[2]) * k + e];
      for (let k = 0; k < n; k++) b.bar(at(k / n), at((k + 1) / n), 0.026, 3);
    }
  }

  // ---- the tea stall across from the gate
  put(-66, 1, 5.45, () => {
    roof(b, 2.5, 1.1, 2.12, '#2f62a8');
    b.mat(SURF.PAINT, '#c9482f').box(0, 0, 0.1, 2.2, 0.86, 0.6).mat(SURF.PAINT, '#e9dcc0').box(0, 0.86, 0.1, 2.34, 0.05, 0.7, { bottom: true });
    // the boiler, glasses in a row, jars of biscuits, bananas hanging
    b.mat(SURF.PAINT, '#c9ced1').cyl(-0.7, 0.91, 0.05, 0.16, 0.16, 0.42, 10).cyl(-0.7, 1.33, 0.05, 0.1, 0.04, 0.1, 8).cyl(-0.32, 0.91, 0.1, 0.1, 0.12, 0.13, 9);
    b.mat(SURF.PAINT, '#d8b36a');
    for (let i = 0; i < (rich ? 4 : 2); i++) b.cyl(0.12 + i * 0.25, 0.91, 0.02, 0.085, 0.085, 0.2, 7);
    b.mat(SURF.PAINT, '#c23a2c');
    for (let i = 0; i < (rich ? 4 : 2); i++) b.cyl(0.12 + i * 0.25, 1.11, 0.02, 0.09, 0.09, 0.035, 7);
    b.mat(SURF.PAINT, '#e8c430').ellipsoid(0.95, 1.72, 0.42, 0.1, 0.22, 0.1, 6, 4).ellipsoid(0.68, 1.75, 0.42, 0.09, 0.19, 0.09, 6, 4);
    person(b, -0.35, -0.38, 0.1, '#dcd6c6', '#4b4238');
  });
  put(-69, 1, 5.5, () => {
    bench(b, 0, 0, 1.5);
    person(b, -0.34, 0, 0.15, '#7fa65a', '#3b414b', { sits: 0.42, holds: true });
    if (rich) person(b, 0.38, 0, -0.35, '#c9714a', '#5a5348', { sits: 0.42 });
  });
  put(-63.4, 1, 5.2, () => person(b, 0, 0, 0.9, '#4f86c6', '#30353d', { holds: true }));

  // ---- a fruit cart under its umbrella
  put(-97, 1, 5.35, () => {
    b.mat(SURF.PAINT, '#3c8a6e').box(0, 0.62, 0, 1.9, 0.12, 0.92, { bottom: true });
    b.mat(SURF.PAINT, '#22252a');
    for (const e of [1, -1]) for (const f of [1, -1]) b.pushMatrix(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(e * 0.62, 0.28, f * 0.42)).cyl(0, -0.025, 0, 0.28, 0.28, 0.05, 10, { bottom: true }).pop();
    ([['#e07b1c', -0.62], ['#c5322c', -0.2], ['#7ea93a', 0.22], ['#e7c63a', 0.64]] as const).forEach(([hex, x]) => {
      b.mat(SURF.PAINT, hex).ellipsoid(x, 0.78, 0, 0.19, 0.16, 0.36, 7, 4);
      if (rich) for (let i = 0; i < 5; i++) b.ellipsoid(x + 0.1 * Math.sin(i * 2.4), 0.9, -0.24 + i * 0.12, 0.065, 0.065, 0.065, 6, 3);
    });
    b.mat(SURF.PAINT, '#8b8f92').bar([0, 0.7, -0.2], [0, 2.3, -0.2], 0.045, 5);
    ['#d8432f', '#f1ead8'].forEach((hex, k) => {
      b.mat(SURF.PAINT, hex);
      for (let i = k; i < 10; i += 2) {
        const [a, e] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
        const rim = (t: number): P3 => [Math.cos(t) * 1.25, 1.98, -0.2 + Math.sin(t) * 0.95];
        b.quad(rim(e), rim(a), [0, 2.36, -0.2], [0, 2.36, -0.2]).quad(rim(a), rim(e), [0, 2.33, -0.2], [0, 2.33, -0.2]);
      }
    });
    person(b, -1.2, -0.12, 0.7, '#e2d9c4', '#6a5a46');
    if (rich) person(b, 0.5, 0.72, Math.PI, '#b03a6a', '#7a2648', { saree: true });
  });

  // ---- a kiosk by the second lane, with packets hanging in strips
  put(-127, 1, 5.35, () => {
    b.mat(SURF.PAINT, '#2d7f8c').box(0, 0, 0, 1.7, 2.1, 1.05).mat(SURF.PAINT, '#a8583c').box(0, 2.1, 0.1, 2, 0.08, 1.5, { bottom: true });
    b.mat(SURF.PAINT, '#211d1a').quad([-0.68, 0.95, 0.535], [0.68, 0.95, 0.535], [0.68, 1.9, 0.535], [-0.68, 1.9, 0.535]);
    b.mat(SURF.PAINT, '#e4dbc6').box(0, 0.88, 0.62, 1.5, 0.06, 0.24, { bottom: true });
    ['#d8a51c', '#c23a2c', '#3f7fc0', '#5a9a48', '#d8a51c'].forEach((hex, i) => {
      if (rich || i % 2 === 0) b.mat(SURF.PAINT, hex).quad([-0.6 + i * 0.27, 1.3, 0.56], [-0.46 + i * 0.27, 1.3, 0.56], [-0.46 + i * 0.27, 1.88, 0.56], [-0.6 + i * 0.27, 1.88, 0.56]);
    });
    if (rich) person(b, 1.45, 0.2, -0.6, '#8a6fb0', '#2f3a4a');
  });
  // sand and bricks for somebody's wall, a blue drum
  put(-148, 1, 5.6, () => {
    b.mat(SURF.EARTH, '#c2a673').lathe(0, 0, [[1.05, 0.0], [0.7, 0.34], [0.2, 0.66], [0, 0.7]], 9, 1, 0.62);
    b.mat(SURF.BRICK, '#a8533a').box(-1.9, 0, 0, 1.15, 0.62, 0.62).box(-2.05, 0.62, 0, 0.75, 0.24, 0.6);
    b.mat(SURF.PAINT, '#2d62a3').cyl(1.45, 0, 0, 0.27, 0.27, 0.78, 10);
  });

  // ---- on the open side: tender coconuts, a bus shelter, cows by a heap of straw
  put(-143, -1, 5.7, () => {
    b.mat(SURF.PAINT, '#7a5232').box(0, 0.5, 0.1, 1.7, 0.07, 0.8, { bottom: true });
    for (const e of [1, -1]) for (const f of [1, -1]) b.box(e * 0.75, 0, 0.1 + f * 0.33, 0.07, 0.5, 0.07, { top: false });
    const n = rich ? 22 : 9;
    for (let i = 0; i < n; i++) {
      const row = i < n * 0.6 ? 0 : 1;
      const k = row ? i - Math.ceil(n * 0.6) : i;
      b.mat(SURF.PAINT, i % 4 === 3 ? '#a98b3c' : i % 2 ? '#5f8f35' : '#6f9d3c').ellipsoid(-0.66 + (k % 7) * 0.22, 0.68 + row * 0.18, -0.1 + Math.floor(k / 7) * 0.24, 0.12, 0.13, 0.12, 6, 4);
    }
    b.mat(SURF.PAINT, '#e3a51e').box(0, 1.98, -0.1, 2.1, 0.04, 1.4, { bottom: true });
    b.mat(SURF.PAINT, '#6d5a45');
    for (const e of [1, -1]) b.box(e * 0.98, 0, -0.7, 0.06, 1.98, 0.06, { top: false }).box(e * 0.98, 0, 0.52, 0.06, 1.98, 0.06, { top: false });
    person(b, 0.2, -0.62, 0, '#d9d2c0', '#c9c2ad');
    person(b, -1.35, 0.1, 1.1, '#3f7f6f', '#2b3445', { holds: true });
  });
  put(-129, -1, 6.5, () => {
    b.mat(SURF.CONCRETE, '#bdb6a6').box(0, 0, 0, 4.4, 0.16, 1.9);
    b.mat(SURF.PLASTER, '#d9c79c').box(0, 0.16, -0.85, 4.2, 2.1, 0.14).box(-2.05, 0.16, -0.2, 0.12, 2.1, 1.3).box(2.05, 0.16, -0.2, 0.12, 2.1, 1.3);
    b.mat(SURF.PLASTER, '#a8503c').box(0, 0.16, -0.76, 4.1, 0.7, 0.05, { top: false });
    b.mat(SURF.CONCRETE, '#b7b0a0').box(0, 2.26, 0, 4.8, 0.14, 2.3, { bottom: true }).box(0, 0.16, -0.5, 3.6, 0.42, 0.4);
    b.push(0, 0.16, 0);
    person(b, -1, -0.42, 0.1, '#d66a4a', '#33383f', { sits: 0.42 });
    if (rich) person(b, 0.7, -0.42, -0.2, '#4f9a8c', '#25506a', { sits: 0.42 });
    b.pop();
    person(b, 2.9, 0.5, 0.5, '#e9e6dc', '#3a4660');
  });
  put(-168, -1, 7.4, () => {
    b.mat(SURF.EARTH, '#c9ab5c').lathe(0, 0, [[1.5, 0], [1.6, 0.8], [1.1, 1.7], [0.2, 2.3], [0, 2.35]], 9);
  });
  for (const [x, off, turn, tone] of [[-163.6, 6.3, 0.9, '#e0d8c8'], [-165.4, 6.9, 2.4, '#a5673a'], [-153, 7.4, -0.5, '#5d4634']] as const) put(x, -1, off, () => {
    b.mat(SURF.PAINT, tone).ellipsoid(0, 0.84, 0, 0.29, 0.33, 0.7, 8, 5).ellipsoid(0, 1.1, 0.92, 0.12, 0.14, 0.26, 7, 4).bar([0, 0.95, 0.52], [0, 1.1, 0.86], 0.25, 6).bar([0, 0.95, -0.66], [0.04, 0.4, -0.74], 0.05, 4);
    for (const e of [1, -1]) for (const f of [0.44, -0.44]) b.box(e * 0.16, 0, f, 0.1, 0.68, 0.12, { top: false });
    b.mat(SURF.PAINT, '#cfc6ae').bar([0.07, 1.22, 0.84], [0.19, 1.4, 0.88], 0.04, 4).bar([-0.07, 1.22, 0.84], [-0.19, 1.4, 0.88], 0.04, 4);
  }, turn);

  // ---- the campus's long wall: flowers over it, old paint in blocks on it
  for (const [x, wide, hex] of [[-60, 3.2, '#cf4f8a'], [-72, 2.4, '#e0702f'], [-84, 4, '#cb4f86'], [-99, 2.8, '#e9c33c'], [-111, 3.8, '#c74485']] as const) creeper(b, laneAt(x, -1, 5.9), 1.9, wide, hex, rich);
  for (const [x, w, field, band] of [[-66, 3.4, '#2f6f9f', '#e9dcae'], [-78, 2.6, '#e6c34a', '#b4382c'], [-92, 3.8, '#c2563c', '#efe6cf'], [-105, 3, '#4b8b63', '#f0e2b2']] as const) put(x, -1, 5.77, () => {
    b.mat(SURF.PLASTER, field).quad([-w / 2, 0.42, 0], [w / 2, 0.42, 0], [w / 2, 1.62, 0], [-w / 2, 1.62, 0]);
    b.mat(SURF.PLASTER, band).quad([-w / 2 + 0.2, 1.1, 0.008], [w / 2 - 0.5, 1.1, 0.008], [w / 2 - 0.5, 1.4, 0.008], [-w / 2 + 0.2, 1.4, 0.008]).quad([-w / 2 + 0.2, 0.68, 0.008], [w / 2 - 1.2, 0.68, 0.008], [w / 2 - 1.2, 0.82, 0.008], [-w / 2 + 0.2, 0.82, 0.008]);
  });
}
/** The other long wall and the hedge past the fields, a piece of each at a time (roadMesh.ts knows where they run): what grows on them */
export function wallFlowers(b: GeoBuilder, from: P2, to: P2, i: number, rich: boolean): void {
  if (i % 3 === 1) return;
  const yaw = Math.atan2(to[0] - from[0], to[1] - from[1]) + Math.PI / 2;
  creeper(b, { x: (from[0] + to[0]) / 2, z: (from[1] + to[1]) / 2, yaw }, 1.76, 2.6 + (i % 2) * 1.2, (['#cf4f8a', '#f2cf45', '#e8702f', '#c74485'] as const)[i % 4], rich);
}
