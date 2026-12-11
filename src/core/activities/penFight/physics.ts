import type { PenSpec } from '../../data/pens';
import { PEN_BENCH, floorBelowBench } from '../../world/penBench';

/**
 * Pens on a stone slab as 2D rigid bodies, in the axes of the bench (penBench.ts): x right, z towards the camera, `a` turns about +Y as in
 * three.js. Plain numbers only, so bots can try a flick on a copy and `npm run verify` can play whole matches.
 */
export const GRAVITY = 8.2; // 9.81 m/s2 with 1.2 m to the unit
/** Fixed step. At top speed a pen moves less than its own thickness */
export const STEP = 1 / 300;
const HALF_W = PEN_BENCH.width / 2;
const HALF_D = PEN_BENCH.depth / 2;
const RESTITUTION = 0.6;
const SCRAPE = 0.2;
/** The finger: how heavy it strikes, and how fast at full power */
const FINGER_MASS = 2.2;
const FINGER_SPEED = 2.9;
const FINGER_BOUNCE = 1.4;
/** Parts of the pen that carry its weight, as shares of half its length */
const FEET = [-0.9, -0.45, 0, 0.45, 0.9];

/** A pen on its way to the ground: tumbles about the edge it went over */
export interface Fall {
  y: number;
  vy: number;
  tilt: number;
  tiltV: number;
  /** outward normal of the edge */
  nx: number;
  nz: number;
  landed: boolean;
  rest: boolean;
}

export interface PenBody {
  spec: PenSpec;
  x: number;
  z: number;
  a: number;
  vx: number;
  vz: number;
  w: number;
  fall: Fall | null;
}

export interface Hit {
  /** impulse */
  force: number;
  x: number;
  z: number;
  /** share of the blow that came from spin, 0..1, for each pen */
  spin: [number, number];
}

export const newBody = (spec: PenSpec, x: number, z: number, a: number): PenBody => ({ spec, x, z, a, vx: 0, vz: 0, w: 0, fall: null });
export const copyBody = (b: PenBody): PenBody => ({ ...b, fall: b.fall && { ...b.fall } });

/** Distance from the middle of the pen to the nearest edge; negative = it goes over */
export const edgeRoom = (b: PenBody): number => Math.min(HALF_W - Math.abs(b.x), HALF_D - Math.abs(b.z));
export const onSlab = (x: number, z: number): boolean => Math.abs(x) <= HALF_W && Math.abs(z) <= HALF_D;
export const isStill = (b: PenBody): boolean => (b.fall ? b.fall.rest : b.vx === 0 && b.vz === 0 && b.w === 0);

const inertiaOf = (s: PenSpec) => s.inertia * s.mass * s.half * s.half;

export interface Flick {
  /** where along the pen, -1 tail .. 1 tip */
  grip: number;
  /** direction in the plane of the bench, unit length */
  dx: number;
  dz: number;
  /** 0..1 */
  power: number;
}

/**
 * A fingertip strikes the pen at `grip`. The further from the middle, the more of the blow turns into spin and the less into speed: that is
 * the same mass-at-the-contact-point rule the collisions use.
 */
export function applyFlick(b: PenBody, { grip, dx, dz, power }: Flick): void {
  const { mass, half } = b.spec;
  const I = inertiaOf(b.spec);
  const off = Math.max(-0.95, Math.min(0.95, grip)) * half;
  const arm = -Math.sin(b.a) * off * dx - Math.cos(b.a) * off * dz;
  const j = (FINGER_SPEED * FINGER_BOUNCE * Math.max(0, Math.min(1, power))) / (1 / FINGER_MASS + 1 / mass + (arm * arm) / I);
  b.vx += (j * dx) / mass;
  b.vz += (j * dz) / mass;
  b.w += (arm * j) / I;
}

/** Stone under the pen: dry friction on each part that still lies on the slab, so a spinning pen slides further and a sliding one stops turning */
function drag(b: PenBody, dt: number): void {
  const { mass, half, grip } = b.spec;
  const [c, s] = [Math.cos(b.a), -Math.sin(b.a)];
  let n = 0;
  for (const f of FEET) if (onSlab(b.x + c * f * half, b.z + s * f * half)) n++;
  if (!n) return;
  const limit = grip * GRAVITY * dt;
  let [jx, jz, turn] = [0, 0, 0];
  for (const f of FEET) {
    const rx = c * f * half;
    const rz = s * f * half;
    if (!onSlab(b.x + rx, b.z + rz)) continue;
    const vx = b.vx + b.w * rz;
    const vz = b.vz - b.w * rx;
    const speed = Math.hypot(vx, vz);
    const k = (-mass / n) * (speed > limit ? limit / speed : 1);
    jx += vx * k;
    jz += vz * k;
    turn += rz * vx * k - rx * vz * k;
  }
  b.vx += jx / mass;
  b.vz += jz / mass;
  b.w += turn / inertiaOf(b.spec);
  if (Math.hypot(b.vx, b.vz) < 0.012 && Math.abs(b.w) < 0.15) b.vx = b.vz = b.w = 0;
}

function tipOver(b: PenBody): void {
  const overX = Math.abs(b.x) - HALF_W;
  const overZ = Math.abs(b.z) - HALF_D;
  if (overX <= 0 && overZ <= 0) return;
  const nx = overX > overZ ? Math.sign(b.x) : 0;
  const nz = nx ? 0 : Math.sign(b.z);
  const out = b.vx * nx + b.vz * nz;
  // It has to clear the slab, also when it only just crept over the edge
  if (out < 0.35) {
    b.vx += (0.35 - out) * nx;
    b.vz += (0.35 - out) * nz;
  }
  b.fall = { y: b.spec.radius, vy: 0, tilt: 0, tiltV: 5 + 2.2 * Math.max(0, out), nx, nz, landed: false, rest: false };
}

function tumble(b: PenBody, f: Fall, dt: number): void {
  if (f.rest) return;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.a += b.w * dt;
  f.vy -= GRAVITY * dt;
  f.y += f.vy * dt;
  f.tilt += f.tiltV * dt;
  const floor = floorBelowBench(b.z) + b.spec.radius;
  if (f.landed) {
    // Lies down flat: a whole number of half turns
    const flat = Math.round(f.tilt / Math.PI) * Math.PI;
    f.tilt += (flat - f.tilt) * Math.min(1, 14 * dt);
  }
  if (f.y > floor) return;
  f.y = floor;
  f.landed = true;
  f.tiltV = 0;
  b.vx *= 0.45;
  b.vz *= 0.45;
  b.w *= 0.45;
  f.vy = -f.vy * 0.32;
  if (f.vy < 0.25) {
    f.vy = 0;
    if (Math.hypot(b.vx, b.vz) < 0.02 && Math.abs(Math.sin(f.tilt)) < 0.02) {
      f.rest = true;
      b.vx = b.vz = b.w = 0;
    }
  }
}

/** Point against segment, with the pen's end `at` (+-1) touching the side of the other. Returns the impulse */
function touch(p: PenBody, q: PenBody, at: 1 | -1, flip: boolean, found: { x: number; z: number; spinP: number; spinQ: number }): number {
  const px = p.x + Math.cos(p.a) * p.spec.half * at;
  const pz = p.z - Math.sin(p.a) * p.spec.half * at;
  const [ax, az] = [Math.cos(q.a), -Math.sin(q.a)];
  const t = Math.max(-q.spec.half, Math.min(q.spec.half, (px - q.x) * ax + (pz - q.z) * az));
  const qx = q.x + ax * t;
  const qz = q.z + az * t;
  let nx = px - qx; // from q to p
  let nz = pz - qz;
  const gap = Math.hypot(nx, nz);
  const reach = p.spec.radius + q.spec.radius;
  if (gap >= reach) return 0;
  if (gap < 1e-5) [nx, nz] = [-az, ax];
  else [nx, nz] = [nx / gap, nz / gap];
  const cx = qx + nx * q.spec.radius;
  const cz = qz + nz * q.spec.radius;
  const [rpx, rpz, rqx, rqz] = [cx - p.x, cz - p.z, cx - q.x, cz - q.z];
  const [mp, mq, Ip, Iq] = [p.spec.mass, q.spec.mass, inertiaOf(p.spec), inertiaOf(q.spec)];
  // Out of each other first, the lighter one further
  const push = (reach - gap) * 0.6;
  const share = mq / (mp + mq);
  p.x += nx * push * share;
  p.z += nz * push * share;
  q.x -= nx * push * (1 - share);
  q.z -= nz * push * (1 - share);
  const vx = p.vx + p.w * rpz - (q.vx + q.w * rqz);
  const vz = p.vz - p.w * rpx - (q.vz - q.w * rqx);
  const closing = vx * nx + vz * nz;
  if (closing >= 0) return 0;
  const spinP = Math.abs(p.w * (rpz * nx - rpx * nz));
  const spinQ = Math.abs(q.w * (rqz * nx - rqx * nz));
  const line = Math.abs(closing) + 1e-6;
  found.x = cx;
  found.z = cz;
  found.spinP = Math.min(1, spinP / line);
  found.spinQ = Math.min(1, spinQ / line);
  const strike = (dx: number, dz: number, along: number, cap: number) => {
    const ap = rpz * dx - rpx * dz;
    const aq = rqz * dx - rqx * dz;
    const j = Math.max(-cap, Math.min(cap, -along / (1 / mp + 1 / mq + (ap * ap) / Ip + (aq * aq) / Iq)));
    p.vx += (dx * j) / mp;
    p.vz += (dz * j) / mp;
    p.w += (ap * j) / Ip;
    q.vx -= (dx * j) / mq;
    q.vz -= (dz * j) / mq;
    q.w -= (aq * j) / Iq;
    return j;
  };
  const j = strike(nx, nz, closing * (1 + RESTITUTION), Infinity);
  strike(-nz, nx, -vx * nz + vz * nx, j * SCRAPE);
  if (flip) [found.spinP, found.spinQ] = [found.spinQ, found.spinP];
  return j;
}

const _found = { x: 0, z: 0, spinP: 0, spinQ: 0 };

/** One step for both pens. Returns the hardest contact, if they touched */
export function stepPens(pens: [PenBody, PenBody], dt = STEP): Hit | null {
  for (const b of pens) {
    if (b.fall) {
      tumble(b, b.fall, dt);
      continue;
    }
    if (isStill(b)) continue;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.a += b.w * dt;
    drag(b, dt);
  }
  const [p, q] = pens;
  let hit: Hit | null = null;
  if (!p.fall && !q.fall && Math.hypot(p.x - q.x, p.z - q.z) < p.spec.half + q.spec.half + p.spec.radius + q.spec.radius) {
    for (const [a, b, flip] of [[p, q, false], [q, p, true]] as const) for (const end of [1, -1] as const) {
      const force = touch(a, b, end, flip, _found);
      if (force > (hit?.force ?? 0)) hit = { force, x: _found.x, z: _found.z, spin: [_found.spinP, _found.spinQ] };
    }
  }
  for (const b of pens) if (!b.fall) tipOver(b);
  return hit;
}

/** Plays a flick to its end on copies. Used by the bots */
export function tryFlick(pens: readonly [PenBody, PenBody], who: 0 | 1, flick: Flick): { pens: [PenBody, PenBody]; touched: boolean } {
  const trial: [PenBody, PenBody] = [copyBody(pens[0]), copyBody(pens[1])];
  applyFlick(trial[who], flick);
  let touched = false;
  for (let i = 0; i < 4 / STEP; i++) {
    if (stepPens(trial)) touched = true;
    if (trial.every((b) => b.fall || isStill(b))) break;
  }
  return { pens: trial, touched };
}

/** Where a pen goes when nothing is in its way: poses along the first part of the slide, for the aim preview */
export function ghostPath(b: PenBody, flick: Flick, seconds: number, every: number): Array<{ x: number; z: number; a: number }> {
  const g = copyBody(b);
  applyFlick(g, flick);
  const out: Array<{ x: number; z: number; a: number }> = [];
  let next = every;
  for (let t = STEP; t <= seconds; t += STEP) {
    if (g.fall || isStill(g)) break;
    g.x += g.vx * STEP;
    g.z += g.vz * STEP;
    g.a += g.w * STEP;
    drag(g, STEP);
    if (edgeRoom(g) < 0) break;
    if (t + 1e-9 >= next) {
      next += every;
      out.push({ x: g.x, z: g.z, a: g.a });
    }
  }
  return out;
}
