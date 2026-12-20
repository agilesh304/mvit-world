/**
 * Players are solid to each other: nobody walks into anybody. Each screen moves only its own player (the other's own game moves them), in
 * three parts, all pure (verify plays them through):
 *
 * - `steerAround()` bends the walk before the controller reads it: heading into someone, the part of the walk that goes into them turns
 *   along their shoulder, so the player slides round them at their own pace (dead on, the side is the one the walk leans to, else the tie);
 * - `keepOut()` takes out of the controller's velocity what still heads into a body (its acceleration lags the steering by a few frames);
 * - `holdApart()` puts back what is left after the move (the other moving into us, a frame of lag): all of it while walking, but never more
 *   than `SPACE.step` a frame (well under the capsule's radius, so the controller's own push out of walls this same frame keeps the player
 *   on their side of any wall or fence); standing still, only a gentle ease out, so somebody walking into you nudges you, never shoves.
 *
 * Nobody is trapped: pressing on into someone with no way round (a doorway, a wall beside them) for `SPACE.squeeze` seconds lets the player
 * squeeze past (`squeezeStep()`), solid again once clear. Seated players are solid to walkers and move nobody themselves (Player skips
 * the seated); players on another floor are not in the way. A move made together (a handshake stands at the same 0.8 m, `GREET.gap`) is
 * left alone.
 */
export const SPACE = {
  /** body centre to body centre, units (0.8 m): shoulders never meet; a handshake's own distance (greet.ts `GREET.gap`) */
  gap: 0.66,
  /** the walk starts to bend round someone this far out, units: it curves in good time instead of stopping at the shoulder */
  feel: 0.95,
  /** standing still, an overlap eases out at most this fast, units a second (under half a walk, PLAYER_MOTION.walk 3.6) */
  speed: 1.5,
  /** walking, the most one frame's hold moves the player, units: under the capsule's radius (PLAYER_MOTION.radius 0.32) */
  step: 0.1,
  /** a push against someone counts as blocked under this ground speed, units a second */
  stuck: 0.6,
  /** seconds blocked before the player squeezes past, and seconds clear before bodies are solid again */
  squeeze: 0.9,
  clear: 0.4,
  /** feet further apart than this up or down, units: another floor, not in the way */
  height: 1.0,
  /** within this of the gap, a body counts as touching */
  touch: 0.08,
} as const;

export interface Body {
  x: number;
  /** the soles' height; left out: the same floor */
  y?: number;
  z: number;
  placed: boolean;
  sit: boolean;
  away: boolean;
}

/** Another body on the same floor as soles at `y` (undefined: any) */
function inTheWay(o: Body, y: number | undefined): boolean {
  if (!o.placed || o.away) return false;
  return y === undefined || o.y === undefined || Math.abs(o.y - y) < SPACE.height;
}

/** The way from `o` to the player, unit length; two on one spot part along the tie (the two screens differ in it, so they go opposite ways) */
function awayFrom(x: number, z: number, o: Body, tie: number, out: { x: number; z: number; d: number }): { x: number; z: number; d: number } {
  const dx = x - o.x;
  const dz = z - o.z;
  const d = Math.hypot(dx, dz);
  if (d > 1e-3) {
    out.x = dx / d;
    out.z = dz / d;
  } else {
    out.x = Math.sin(tie);
    out.z = Math.cos(tie);
  }
  out.d = d;
  return out;
}
const _n = { x: 0, z: 0, d: 0 };

/** Is anyone within `reach` of the player (soles at `y`)? Touching by default; `SPACE.feel`: close enough to bend the walk */
export function touching(x: number, y: number | undefined, z: number, others: Iterable<Body>, reach: number = SPACE.gap + SPACE.touch): boolean {
  for (const o of others) if (inTheWay(o, y) && Math.hypot(x - o.x, z - o.z) < reach) return true;
  return false;
}

/**
 * The walk `(wx, wz)` (a direction on the ground) bent round whoever is in the way, into `out`: unchanged away from everyone and when it
 * leads away from them; closer in, the part that goes into a body turns along their shoulder, all of it at the shoulder. Zero length: no way on
 */
export function steerAround(x: number, y: number | undefined, z: number, wx: number, wz: number, others: Iterable<Body>, tie: number, out: { x: number; z: number }): { x: number; z: number } {
  let sx = wx;
  let sz = wz;
  for (const o of others) {
    if (!inTheWay(o, y)) continue;
    const n = awayFrom(x, z, o, tie, _n);
    if (!(n.d < SPACE.feel)) continue;
    const into = sx * n.x + sz * n.z;
    if (!(into < 0)) continue;
    const s = Math.min(1, Math.max(0, (SPACE.feel - n.d) / (SPACE.feel - SPACE.gap)));
    const k = s * s * (3 - 2 * s);
    // the shoulder to pass: the side the walk leans to; dead on, the tie's
    const lean = sx * n.z - sz * n.x;
    const side = Math.abs(lean) > 0.05 * Math.hypot(sx, sz) ? Math.sign(lean) : Math.sin(tie) >= 0 ? 1 : -1;
    const tx = side * n.z;
    const tz = -side * n.x;
    sx += k * (-into * n.x + -into * 0.8 * tx);
    sz += k * (-into * n.z + -into * 0.8 * tz);
  }
  const len = Math.hypot(sx, sz);
  if (!(len > 0.05 * Math.hypot(wx, wz))) {
    out.x = 0;
    out.z = 0;
  } else {
    out.x = sx;
    out.z = sz;
  }
  return out;
}

/** The velocity `(vx, vz)` with what heads into a touching body taken out, into `out` (what goes along or away is kept) */
export function keepOut(x: number, y: number | undefined, z: number, vx: number, vz: number, others: Iterable<Body>, tie: number, out: { x: number; z: number }): { x: number; z: number } {
  let ox = vx;
  let oz = vz;
  for (const o of others) {
    if (!inTheWay(o, y)) continue;
    const n = awayFrom(x, z, o, tie, _n);
    if (!(n.d < SPACE.gap + SPACE.touch)) continue;
    const into = ox * n.x + oz * n.z;
    if (into < 0) {
      ox -= into * n.x;
      oz -= into * n.z;
    }
  }
  out.x = ox;
  out.z = oz;
  return out;
}

/**
 * This frame's move out of anyone the player stands in, as a step (units) into `out`. Walking (`walking`): the whole overlap, at most
 * `SPACE.step`. Standing: a spring, deeper harder, never faster than `SPACE.speed`
 */
export function holdApart(x: number, y: number | undefined, z: number, others: Iterable<Body>, walking: boolean, dt: number, tie: number, out: { x: number; z: number }): { x: number; z: number } {
  let px = 0;
  let pz = 0;
  for (const o of others) {
    if (!inTheWay(o, y)) continue;
    const n = awayFrom(x, z, o, tie, _n);
    if (!(n.d < SPACE.gap)) continue;
    px += n.x * (SPACE.gap - n.d);
    pz += n.z * (SPACE.gap - n.d);
  }
  const len = Math.hypot(px, pz);
  if (!(len > 1e-6) || !(dt > 0)) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  // standing: deeper in pushes harder, eased so a brush is barely felt
  const depth = Math.min(1, len / SPACE.gap);
  const move = walking ? Math.min(len, SPACE.step) : Math.min(len, SPACE.speed * depth * (0.35 + 0.65 * depth) * dt);
  out.x = (px / len) * move;
  out.z = (pz / len) * move;
  return out;
}

export interface Squeeze {
  /** seconds pressing into someone without getting anywhere */
  blocked: number;
  /** squeezing past: bodies are not solid to this player until they are clear */
  on: boolean;
  /** seconds clear of everyone while squeezing */
  apart: number;
}
export const newSqueeze = (): Squeeze => ({ blocked: 0, on: false, apart: 0 });

/**
 * A frame of the doorway rule: `pressing` the stick with someone `close` (within `SPACE.feel`: the walk bends round them), `stalled`
 * (barely moving) for `SPACE.squeeze` seconds, and the player squeezes past; `SPACE.clear` seconds clear of everyone (or letting go while
 * clear) and they are solid again
 */
export function squeezeStep(st: Squeeze, dt: number, pressing: boolean, close: boolean, stalled: boolean): Squeeze {
  if (st.on) {
    st.apart = close ? 0 : st.apart + dt;
    if (st.apart > SPACE.clear || (!pressing && !close)) {
      st.on = false;
      st.blocked = 0;
      st.apart = 0;
    }
    return st;
  }
  st.blocked = pressing && close && stalled ? st.blocked + dt : Math.max(0, st.blocked - 2 * dt);
  if (st.blocked > SPACE.squeeze) {
    st.on = true;
    st.apart = 0;
  }
  return st;
}
