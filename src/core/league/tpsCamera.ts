/**
 * Ground League's own camera: a third-person shooter rig, not the open-world follow camera. Plain numbers in and out (no three.js), so the
 * app and `npm run verify` place the lens with the same code.
 *
 * - **Shoulder**: the lens sits behind and to the right of the head and looks straight along the aim. The middle of the picture IS the aim,
 *   the player stands left of it and below it, and the body always faces the aim (Player.tsx turns it).
 * - **Eyes**: the lens at eye height inside the body.
 * - **Zoom** (right mouse, the Zoom button): closer over the shoulder, a narrower lens.
 *
 * The lens is a sphere (`probe`): a sideways ray sets how far right of the head it may go, five rays back along the boom set how far back.
 * So crouching against a speaker, a bus or the barricade pulls the lens in towards the head instead of into the mesh, and the near plane
 * (well inside the sphere) never cuts into a surface.
 */

/** Distance along the ray to the first surface, or Infinity. The direction is a unit vector */
export type RayFn = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number) => number;

export const TPS = {
  /** over the right shoulder: how far back, how far right, how high the pivot sits above the capsule centre (0.825 above the feet) */
  shoulder: { back: 2.15, side: 0.62, pivot: 0.56, fov: 62 },
  /** a phone held upright is narrow: nearer the middle and a little further back (never so near that the crosshair runs through the body) */
  portrait: { back: 2.6, side: 0.5, fov: 70 },
  /** precision zoom: closer, a touch further right, the lens narrowed by this share */
  zoom: { back: 1.25, side: 0.7, portraitSide: 0.55, fov: 0.7 },
  /** eye height above the capsule centre (1.35 above the feet) and the eye lens */
  eyes: { lift: 0.525, fov: 72, zoomFov: 0.72 },
  /** the lens as a ball: never closer than this to any surface */
  probe: 0.24,
  /** ducked: the head comes down by this much */
  crouch: 0.34,
  /**
   * aiming steeply down (from a bus roof or the tower): the pivot rises by up to this much, so the head sits a little below the middle of
   * the picture, well clear of the HUD's top corners, and more of the ground ahead shows
   */
  downLift: { from: 0.35, to: 1.0, lift: 0.28 },
  /** pitch limits, radians, positive looks down: never past straight up or down, so the view never flips */
  pitch: [-1.05, 1.2] as const,
  /** the near plane: inside the probe ball by a wide margin */
  near: { shoulder: 0.08, eyes: 0.05 },
  /** the last word: after the boom, no surface in any of 14 directions closer than this (wider than the near plane's corners reach) */
  clear: { shoulder: 0.2, eyes: 0.13 },
  /**
   * The boom never drops below `floor` just because a rim ray grazed an edge (a bus's corner, a banner's hem) while the middle ray is still
   * clear past it: the clearance pass pushes the ball off the edge instead. Only a surface square behind (the middle ray) brings it closer
   */
  floor: 0.62,
  /**
   * Player's spring arm on top of the boom (critically damped, `omega` per second): in fast, out slowly, and never more than `slack` past
   * what the boom allows (the clearance pass keeps the lens off surfaces inside that)
   */
  spring: { inward: 26, outward: 5.5, slack: 0.16 },
  /** the aim takes a hand's turn over a few frames (per second); a single jump of a finger is capped at `maxStep` radians */
  turn: { touch: 34, mouse: 55, maxStep: 0.6 },
} as const;

/** The six axes and the eight corners: the directions a surface can come at the lens from */
const DIRS14: ReadonlyArray<readonly [number, number, number]> = (() => {
  const d: Array<[number, number, number]> = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const k = 1 / Math.sqrt(3);
  for (const a of [-k, k]) for (const b of [-k, k]) for (const c of [-k, k]) d.push([a, b, c]);
  return d;
})();

/**
 * Push a lens off whatever is within `clear` of it: the boom's five rays miss a surface just under or beside the ball (the top of the stage
 * or a speaker when ducked beside it), this catches it. Moves `p` in place; true when the lens ends up clear
 */
export function settleLens(p: { x: number; y: number; z: number }, ray: RayFn, clear: number): boolean {
  for (let pass = 0; pass < 3; pass++) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    let near = false;
    for (const [dx, dy, dz] of DIRS14) {
      const t = ray(p.x, p.y, p.z, dx, dy, dz, clear);
      if (t < clear) {
        near = true;
        const w = clear - t;
        sx -= dx * w;
        sy -= dy * w;
        sz -= dz * w;
      }
    }
    if (!near) return true;
    const len = Math.hypot(sx, sy, sz);
    if (len < 1e-5) return false;
    const ux = sx / len;
    const uy = sy / len;
    const uz = sz / len;
    const room = ray(p.x, p.y, p.z, ux, uy, uz, len + clear);
    const step = Math.min(len, Math.max(0, room - clear));
    if (step < 1e-4) return false;
    p.x += ux * step;
    p.y += uy * step;
    p.z += uz * step;
  }
  return false;
}

export interface TpsInput {
  /** capsule centre */
  x: number;
  y: number;
  z: number;
  /** aim yaw (the camera looks along -sin, -cos) and pitch (positive down) */
  yaw: number;
  pitch: number;
  /** 0 shoulder .. 1 eyes, blended while switching */
  eyes: number;
  /** 0 standing .. 1 ducked, as the body shows it */
  crouch: number;
  /** 0 .. 1 precision zoom */
  zoom: number;
  /** width / height of the picture */
  aspect: number;
  /** the lowest ground under the player (the arena floor): the lens stays a probe's width above it even where no collider is */
  floor?: number;
}

export interface TpsFrame {
  /** lens */
  x: number;
  y: number;
  z: number;
  /** unit look direction: the aim */
  fx: number;
  fy: number;
  fz: number;
  /** the pivot the boom hangs from (over the right shoulder) */
  px: number;
  py: number;
  pz: number;
  /** how far back the boom is (0 in Eyes), and what it wanted */
  back: number;
  wanted: number;
  fov: number;
  near: number;
}

export const newTpsFrame = (): TpsFrame => ({ x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, px: 0, py: 0, pz: 0, back: 0, wanted: 0, fov: TPS.shoulder.fov, near: TPS.near.shoulder });

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));

export const clampPitch = (p: number): number => Math.min(TPS.pitch[1], Math.max(TPS.pitch[0], Number.isFinite(p) ? p : 0));

/** The shoulder framing for this screen shape and zoom: boom length, offset to the right, vertical lens (degrees) */
export function shoulderFraming(aspect: number, zoom: number): { back: number; side: number; fov: number } {
  // a landscape screen gets the full shoulder; an upright one (aspect under 0.8) the portrait one, blended in between
  const upright = clamp01((1.1 - aspect) / 0.4);
  const z = clamp01(zoom);
  const back = lerp(lerp(TPS.shoulder.back, TPS.portrait.back, upright), TPS.zoom.back, z);
  const side = lerp(lerp(TPS.shoulder.side, TPS.portrait.side, upright), lerp(TPS.zoom.side, TPS.zoom.portraitSide, upright), z);
  const fov = lerp(TPS.shoulder.fov, TPS.portrait.fov, upright) * lerp(1, TPS.zoom.fov, z);
  return { back, side, fov };
}

/**
 * Place the lens. `ray` answers against everything solid (the arena's colliders, cover, open desks). Every number that comes out is finite
 * whatever goes in: a bad input falls back to the capsule centre and a level look.
 */
export function tpsCamera(out: TpsFrame, i: TpsInput, ray: RayFn): TpsFrame {
  const x = Number.isFinite(i.x) ? i.x : 0;
  const y = Number.isFinite(i.y) ? i.y : 0;
  const z = Number.isFinite(i.z) ? i.z : 0;
  const yaw = Number.isFinite(i.yaw) ? i.yaw : 0;
  const pitch = clampPitch(i.pitch);
  const eyes = clamp01(i.eyes);
  const crouch = clamp01(i.crouch);
  const frame = shoulderFraming(i.aspect > 0 ? i.aspect : 1.6, i.zoom);

  // the aim, and the right and up of the lens
  const cp = Math.cos(pitch);
  const fx = -Math.sin(yaw) * cp;
  const fy = -Math.sin(pitch);
  const fz = -Math.cos(yaw) * cp;
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  // up = right x forward
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const R = TPS.probe;

  // 1. the head: up from the capsule centre (never through something low overhead)
  const down = Math.min(1, Math.max(0, (pitch - TPS.downLift.from) / (TPS.downLift.to - TPS.downLift.from)));
  let lift = lerp(TPS.shoulder.pivot, TPS.eyes.lift, eyes) - TPS.crouch * crouch + TPS.downLift.lift * down * down * (3 - 2 * down) * (1 - eyes);
  const overhead = ray(x, y, z, 0, 1, 0, lift + R);
  if (overhead < lift + R) lift = Math.max(0, overhead - R);
  const hy = y + lift;

  // 2. the shoulder: right of the head, as far as the room to the right allows
  let side = frame.side * (1 - eyes);
  if (side > 1e-3) {
    const room = Math.min(ray(x, hy, z, rx, 0, rz, side + R * 1.5), ray(x, hy - R * 0.7, z, rx, 0, rz, side + R * 1.5));
    // a wall on the right keeps the pivot a probe and a half off it: the lens never starts the boom hugging the wall
    if (room < side + R * 1.5) side = Math.max(0, room - R * 1.5);
  }
  const px = x + rx * side;
  const py = hy;
  const pz = z + rz * side;

  // 3. the boom: back along the aim, a ball of radius R swept by five rays (middle, left, right, above, below)
  const wanted = frame.back * (1 - eyes);
  let back = wanted;
  if (wanted > 1e-3) {
    const far = wanted + R;
    // the middle ray meets a surface square on: the ball stops a radius short. The rim rays graze the ball's edge, so they stop it
    // half a radius short (the clearance pass below catches what slips between them)
    const middle = ray(px, py, pz, -fx, -fy, -fz, far) - R;
    let limit = middle;
    const k = R * 0.85;
    for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const ox = px + (rx * sx + ux * sy) * k;
      const oy = py + uy * sy * k;
      const oz = pz + (rz * sx + uz * sy) * k;
      limit = Math.min(limit, ray(ox, oy, oz, -fx, -fy, -fz, far) - R * 0.5);
    }
    // a grazed edge never slams the lens into the head: the boom keeps a floor while the middle ray has room for it
    // (only where the picture from there is clear: a lens parked just past a speaker's edge would see nothing but the speaker)
    const floored = Math.min(TPS.floor, middle, wanted);
    if (floored > limit) {
      const lx = px - fx * floored;
      const ly = py - fy * floored;
      const lz = pz - fz * floored;
      const look = 0.32;
      let open = true;
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const dx = fx + (rx * sx + ux * sy) * 0.6;
        const dy = fy + uy * sy * 0.6;
        const dz = fz + (rz * sx + uz * sy) * 0.6;
        const n = Math.hypot(dx, dy, dz) || 1;
        if (ray(lx, ly, lz, dx / n, dy / n, dz / n, look) < look) {
          open = false;
          break;
        }
      }
      if (open) limit = floored;
    }
    if (limit < wanted) back = Math.max(0, limit);
    // looking up swings the lens down behind you: never below the floor
    const floor = Number.isFinite(i.floor) ? (i.floor as number) : -Infinity;
    if (fy > 1e-4 && py - fy * back < floor + R) back = Math.max(0, (py - floor - R) / fy);
  }

  out.x = px - fx * back;
  out.y = py - fy * back;
  out.z = pz - fz * back;

  // 4. from the eyes: a wall right in front of the face (pitched into a speaker while ducked) moves the eye back, never through the body
  if (eyes > 0.5) {
    const clear = R * 0.6;
    const ahead = ray(out.x, out.y, out.z, fx, fy, fz, clear);
    if (ahead < clear) {
      const flat = Math.hypot(fx, fz) || 1;
      const step = Math.min(0.2, clear - ahead);
      out.x -= (fx / flat) * step;
      out.z -= (fz / flat) * step;
    }
  }

  // 5. the last word: nothing within the clearance in any direction; if the lens cannot be pushed clear, come in along the boom until it can
  const clear = eyes > 0.5 ? TPS.clear.eyes : TPS.clear.shoulder;
  // and last of all the head itself: inside the capsule, so a body's width off every wall
  if (Number.isFinite(out.x + out.y + out.z) && !settleLens(out, ray, clear)) {
    let settled = false;
    for (const share of [0.66, 0.33, 0]) {
      out.x = px - fx * back * share;
      out.y = py - fy * back * share;
      out.z = pz - fz * back * share;
      if (settleLens(out, ray, clear)) {
        back *= share;
        settled = true;
        break;
      }
    }
    if (!settled) {
      out.x = x;
      out.y = hy;
      out.z = z;
      settleLens(out, ray, clear);
      back = 0;
    }
  }

  out.fx = fx;
  out.fy = fy;
  out.fz = fz;
  out.px = px;
  out.py = py;
  out.pz = pz;
  out.back = back;
  out.wanted = wanted;
  out.fov = eyes > 0.5 ? TPS.eyes.fov * lerp(1, TPS.eyes.zoomFov, clamp01(i.zoom)) : frame.fov;
  out.near = eyes > 0.5 ? TPS.near.eyes : TPS.near.shoulder;
  if (!Number.isFinite(out.x + out.y + out.z)) {
    out.x = x;
    out.y = y + TPS.eyes.lift;
    out.z = z;
  }
  return out;
}

/**
 * The spring arm over the boom: a critically damped spring (exact for a target that holds still over the step), quick inwards and slow
 * outwards, held within `slack` of the boom's own length. `state` keeps the arm's length and speed between frames
 */
export function springArm(state: { len: number; vel: number }, target: number, dt: number): number {
  if (!Number.isFinite(state.len) || !Number.isFinite(state.vel) || !Number.isFinite(target)) {
    state.len = Number.isFinite(target) ? target : 0;
    state.vel = 0;
    return state.len;
  }
  const step = Math.max(0, Math.min(dt, 0.1));
  const omega = target < state.len ? TPS.spring.inward : TPS.spring.outward;
  const x = state.len - target;
  const e = Math.exp(-omega * step);
  const temp = (state.vel + omega * x) * step;
  state.vel = (state.vel - omega * temp) * e;
  state.len = target + (x + temp) * e;
  if (state.len > target + TPS.spring.slack) {
    state.len = target + TPS.spring.slack;
    state.vel = 0;
  }
  // coming in never swings past the wall
  if (x > 0 && state.len < target) {
    state.len = target;
    state.vel = 0;
  }
  if (state.len < 0) {
    state.len = 0;
    state.vel = 0;
  }
  return state.len;
}
