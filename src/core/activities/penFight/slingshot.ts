import type { Flick, PenBody } from './physics';

/**
 * The one-finger control: touch a spot on the pen, pull back, let go. Screen pixels in, a flick in the axes of the bench out. Works the same
 * for a mouse, and full power can always be reached before the finger leaves the screen.
 */
export interface Pull {
  grip: number;
  /** pixels pulled */
  px: number;
  /** direction of the shot on the bench, opposite to the pull */
  dx: number;
  dz: number;
  /** 0..1 */
  power: number;
}

/** A pull shorter than this is taken back */
export const CANCEL_PX = 16;
const CENTRE_SNAP = 0.2;

/** Spot on the pen nearest to a point on the bench: -1 tail .. 1 tip, and how far away it is */
export function gripAt(b: PenBody, x: number, z: number): { grip: number; away: number } {
  const [ax, az] = [Math.cos(b.a), -Math.sin(b.a)];
  const { half } = b.spec;
  const t = Math.max(-half, Math.min(half, (x - b.x) * ax + (z - b.z) * az));
  const raw = t / half;
  // The exact middle is hard to touch and worth having: a clean ram without spin
  const grip = Math.abs(raw) < CENTRE_SNAP ? 0 : (Math.sign(raw) * (Math.abs(raw) - CENTRE_SNAP)) / (1 - CENTRE_SNAP);
  return { grip: Math.max(-0.95, Math.min(0.95, grip)), away: Math.hypot(x - b.x - ax * t, z - b.z - az * t) };
}

export interface Screen {
  width: number;
  height: number;
}

/** Pixels for full power: a comfortable thumb stroke, less where the edge of the screen is near */
export function fullPull(start: { x: number; y: number }, ux: number, uy: number, { width, height }: Screen): number {
  const wish = Math.min(170, Math.max(96, Math.min(width, height) * 0.32));
  const roomX = ux > 1e-3 ? (width - start.x) / ux : ux < -1e-3 ? -start.x / ux : Infinity;
  const roomY = uy > 1e-3 ? (height - start.y) / uy : uy < -1e-3 ? -start.y / uy : Infinity;
  return Math.min(wish, Math.max(CANCEL_PX * 1.9, Math.min(roomX, roomY) - 8));
}

/** `plane` turns a step on the screen into a step on the bench: [dx per px right, dz per px right, dx per px down, dz per px down] */
export function pullBack(grip: number, start: { x: number; y: number }, now: { x: number; y: number }, plane: readonly [number, number, number, number], screen: Screen): Pull {
  const [sx, sy] = [now.x - start.x, now.y - start.y];
  const px = Math.hypot(sx, sy);
  const bx = sx * plane[0] + sy * plane[2];
  const bz = sx * plane[1] + sy * plane[3];
  const len = Math.hypot(bx, bz);
  if (px < 1 || len < 1e-9 || !Number.isFinite(len)) return { grip, px: 0, dx: 0, dz: -1, power: 0 };
  const full = fullPull(start, sx / px, sy / px, screen);
  return { grip, px, dx: -bx / len, dz: -bz / len, power: Math.min(1, Math.max(0, (px - CANCEL_PX * 0.6) / (full - CANCEL_PX * 0.6))) };
}

/** The flick after the hand has wandered by `sway` radians */
export function aimed(pull: Pull, sway: number): Flick {
  const [c, s] = [Math.cos(sway), Math.sin(sway)];
  return { grip: pull.grip, dx: pull.dx * c - pull.dz * s, dz: pull.dx * s + pull.dz * c, power: 0.12 + 0.88 * pull.power };
}
