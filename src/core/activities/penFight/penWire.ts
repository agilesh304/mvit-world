import type { PenState, SettleSnap } from './match';
import type { Flick } from './physics';

/**
 * What crosses an online Pen Fight's link (duel/duelLink.ts), numbers only: a flick (`f`, the flick number `n` it is) and, from the host,
 * where the pens settled after it (`s`). Anything else, or out of range, is dropped
 */
export type PenMsg = { t: 'f'; n: number; f: Flick } | { t: 's'; s: SettleSnap };

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 10000;

function readFlick(raw: unknown): Flick | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !num(r.grip, -1, 1) || !num(r.dx, -1.01, 1.01) || !num(r.dz, -1.01, 1.01) || !num(r.power, 0, 1)) return null;
  return { grip: r.grip, dx: r.dx, dz: r.dz, power: r.power };
}

function readPen(raw: unknown): PenState | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || !num(r.x, -5, 5) || !num(r.z, -5, 5) || !num(r.a, -1e4, 1e4) || !num(r.vx, -50, 50) || !num(r.vz, -50, 50) || !num(r.w, -500, 500)) return null;
  let fall: PenState['fall'] = null;
  if (r.fall !== null) {
    const f = r.fall as Record<string, unknown> | null;
    if (!f || typeof f !== 'object' || !['y', 'vy', 'tilt', 'tiltV', 'nx', 'nz'].every((k) => num(f[k], -1e3, 1e3)) || typeof f.landed !== 'boolean' || typeof f.rest !== 'boolean') return null;
    fall = { y: f.y as number, vy: f.vy as number, tilt: f.tilt as number, tiltV: f.tiltV as number, nx: f.nx as number, nz: f.nz as number, landed: f.landed, rest: f.rest };
  }
  return { x: r.x, z: r.z, a: r.a, vx: r.vx, vz: r.vz, w: r.w, fall };
}

export function readPenMsg(raw: unknown): PenMsg | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return null;
  if (r.t === 'f') {
    const f = readFlick(r.f);
    return f && count(r.n) ? { t: 'f', n: r.n, f } : null;
  }
  if (r.t === 's') {
    const s = r.s as Record<string, unknown> | null;
    if (!s || typeof s !== 'object' || !count(s.n) || !Array.isArray(s.pens) || s.pens.length !== 2) return null;
    const pens = s.pens.map(readPen);
    return pens[0] && pens[1] ? { t: 's', s: { n: s.n, pens: [pens[0], pens[1]] } } : null;
  }
  return null;
}
