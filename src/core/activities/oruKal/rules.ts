/**
 * Oru Kal (General: One Stone Home): kick one stone all the way home along the avenue without picking it up. Golf on a narrow road: as few
 * kicks as you can, par 8, from the chalk cross at the avenue's west end to the chalk ring at the twin-tower hostel.
 *
 * Plain rules, no three.js and no React: the stone's roll, the kick's strike window, the run's score. StoneLayer.tsx draws and drives them
 * on campus, OruKalScene.tsx scores a run, and `npm run verify` plays them. Distances are world units (1 unit = 1.2 m), angles are yaws
 * as the body's (`liveBody.yaw`): forward is (sin yaw, cos yaw).
 */
export const ORU_KAL_ID = 'oru-kal';

/** The avenue's concrete road (layout.ts `north-service-road`, 4.6 wide on z -61.4) between the chalk cross and the hostel junction */
export const COURSE = { z: -61.4, half: 2.3, minX: -21, maxX: 50.5 } as const;
/** The chalk cross the stone waits on */
export const START = { x: -16, z: COURSE.z } as const;
/** The chalk ring at the hostel end: the stone must come to rest inside it */
export const HOME = { x: 45.5, z: COURSE.z, r: 1.5 } as const;
export const PAR = 8;

export const STONE = {
  /** a flat chip of laterite, about 10 cm across (its ring and colour make it read on a phone, not its size) */
  radius: 0.085,
  /**
   * Slowing on concrete, and on the lawn or anything else off the road (units/s²). High, so a kick leaves fast and settles: a running kick
   * starts about 1.6 times the runner's speed and pulls over 2 units clear before the runner catches it, instead of riding at the ankles
   */
  friction: 10,
  offFriction: 22,
  gravity: 22,
  /** what is left of a hop's fall after it lands */
  bounce: 0.35,
  /** slower than this counts as stopped */
  rest: 0.05,
} as const;

/**
 * The kick. The hero's foot meets the ball at 0.44 of its 0.62 s kick (heroRig.ts KICK_KEYS; verify checks the match), which is a long
 * time at a run: 2.8 units go by. So a press opens a **strike window** instead of a single moment. The stone is struck on the first frame
 * of the window that finds it in the zone in front of the feet, and either the foot is due (`contact`) or the stone is about to pass
 * under the player (`early`): pressed early at a run, it is struck as the feet arrive; pressed a touch late, the zone reaches a little
 * behind (`behind`) for as long as the player has not run clear of it.
 */
export const KICK = {
  contact: 0.27,
  window: 0.45,
  /** the zone's reach ahead of the body's middle, growing with speed (a running foot reaches further) */
  reach: 1.0,
  reachPerSpeed: 0.09,
  /** how far behind the body's middle still counts, also growing with speed... */
  behind: 0.3,
  behindPerSpeed: 0.06,
  /** ...but only this early in the window: a press made just as you ran past it. Later, a stone behind you is left behind */
  late: 0.12,
  /** half its width, growing a little with speed */
  side: 0.8,
  sidePerSpeed: 0.03,
  /** nearer than this ahead, strike now rather than wait for the foot */
  early: 0.5,
  /** ...but only for a player moving at least this fast: standing, the stone waits for the foot */
  earlyFrom: 2.5,
  /** distance the stone rolls: standing taps it, walking sends it about 6, running about 14 (all before snacks) */
  base: 1.4,
  perSpeed: 1.2,
  maxDistance: 16,
  /** speed of the stone counted as still rolling: a kick then is a dribble */
  rolling: 0.6,
} as const;

/** A gentle hand on the aim: a kick within `cone` of the way home is turned `pull` of the way towards the road ahead */
export const ASSIST = { cone: 0.5, pull: 0.3, lookAhead: 8 } as const;
/** Freshness sway (freshness.ts aimSway) is felt at this share: a tired kick wanders by 3.5 degrees at most */
export const SWAY_SHARE = 0.5;

/**
 * Only two stones answer a kick: one on the chalk cross (the kick starts a run) and one in a run. A stone left anywhere else (after a
 * run, or knocked off the cross while another errand ran) is not a toy to dribble round campus: it waits to go back to the cross
 */
export const kickable = (run: StoneRun | null, stone: Stone): boolean => (run ? run.phase === 'running' : atStart(stone));
/** Out of a run, a stone resting anywhere but the cross goes back to it after this long (at once after a run that went cold or was left) */
export const RETURN_SECONDS = 4;

/** A run ends: no kick for this long with the stone at rest, or the player this far from it */
export const COLD_SECONDS = 25;
export const LEAVE_DISTANCE = 30;
/** A stone off the road is dropped back onto it after resting there this long, a kick added */
export const DROP_AFTER = 0.5;

export interface Stone {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** height of the hop */
  y: number;
  vy: number;
}

export interface StoneRun {
  kicks: number;
  /** stones dropped back onto the road (each also counted in `kicks`) */
  drops: number;
  /** kicks while the stone still rolled */
  dribbles: number;
  elapsed: number;
  sinceKick: number;
  /** seconds the stone has rested off the road */
  offFor: number;
  phase: 'running' | 'won' | 'cold' | 'left';
}

/** A press of Kick waiting for the stone to come into the zone */
export interface StrikeWindow {
  t: number;
}

export const newStone = (): Stone => ({ x: START.x, z: START.z, vx: 0, vz: 0, y: 0, vy: 0 });
export const newRun = (kicks = 0): StoneRun => ({ kicks, drops: 0, dribbles: 0, elapsed: 0, sinceKick: 0, offFor: 0, phase: 'running' });

export const speedOf = (s: Stone): number => Math.hypot(s.vx, s.vz);
export const atRest = (s: Stone): boolean => speedOf(s) < STONE.rest && s.y <= 0;
export const onRoad = (x: number, z: number, margin = 0): boolean =>
  Math.abs(z - COURSE.z) <= COURSE.half - margin && x >= COURSE.minX + margin && x <= COURSE.maxX - margin;
export const atStart = (s: Stone): boolean => Math.hypot(s.x - START.x, s.z - START.z) < 0.05 && atRest(s);
export const inHome = (s: Stone): boolean => Math.hypot(s.x - HOME.x, s.z - HOME.z) <= HOME.r;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const finite = (v: number, or = 0): number => (Number.isFinite(v) ? v : or);

/** How far a kick at this running speed sends the stone, before it slows on the road */
export const kickDistance = (speed: number): number => Math.min(KICK.maxDistance, KICK.base + KICK.perSpeed * clamp(finite(speed), 0, 20));
/** The speed that rolls a stone `distance` on the road */
export const launchSpeed = (distance: number): number => Math.sqrt(2 * STONE.friction * Math.max(0, distance));

/** Where the stone is from the body: ahead along the facing, and to the side */
export function relative(stone: Stone, px: number, pz: number, yaw: number): { ahead: number; side: number } {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const dx = stone.x - px;
  const dz = stone.z - pz;
  return { ahead: dx * fx + dz * fz, side: dx * fz - dz * fx };
}

/** Is the stone where the foot can get it, and is it time to? (see KICK) */
export function strikes(w: StrikeWindow, stone: Stone, px: number, pz: number, yaw: number, speed: number): boolean {
  if (stone.y > 0.45) return false; // in the air at head height after a big hop: let it land
  const v = clamp(finite(speed), 0, 20);
  const { ahead, side } = relative(stone, px, pz, yaw);
  const back = w.t <= KICK.late ? KICK.behind + KICK.behindPerSpeed * v : 0;
  const inZone = ahead <= KICK.reach + KICK.reachPerSpeed * v && ahead >= -back && Math.abs(side) <= KICK.side + KICK.sidePerSpeed * v;
  // standing or strolling, the stone waits for the foot; closing in fast, it is struck as the feet arrive
  return inZone && (w.t >= KICK.contact || (ahead < KICK.early && v > KICK.earlyFrom));
}

/**
 * The way the stone leaves: the body's facing, turned a little towards the road ahead when it is already roughly that way (ASSIST), plus
 * the freshness sway in radians (already scaled by SWAY_SHARE)
 */
export function kickYaw(yaw: number, stone: Stone, sway = 0): number {
  const aheadX = Math.min(stone.x + ASSIST.lookAhead, HOME.x);
  const goal = stone.x > HOME.x - 0.5 ? Math.atan2(HOME.x - stone.x, HOME.z - stone.z) : Math.atan2(aheadX - stone.x, COURSE.z - stone.z);
  const off = wrap(yaw - goal);
  const helped = Math.abs(off) < ASSIST.cone ? yaw - off * ASSIST.pull : yaw;
  return helped + finite(sway);
}

/** Send the stone off along `yaw` from a player moving at `speed`. Returns the kick's power, 0..1, for the sound */
export function kick(stone: Stone, yaw: number, speed: number): number {
  const d = kickDistance(speed);
  const v = launchSpeed(d);
  stone.vx = Math.sin(yaw) * v;
  stone.vz = Math.cos(yaw) * v;
  stone.vy = 1.1 + 0.08 * v;
  stone.y = Math.max(stone.y, 0.001);
  return d / KICK.maxDistance;
}

export interface StoneEvents {
  /** a landing after a hop, 0..1 */
  tap: number;
  /** stopped by a student's feet */
  bumped: boolean;
}

/** People the stone stops at: their feet are about this wide */
export const FEET_RADIUS = 0.42;

/** Moves the stone by `dt`: rolling with friction (much more off the road), hops, and students' feet in the way */
export function stepStone(stone: Stone, dt: number, feet: ReadonlyArray<{ x: number; z: number }> = []): StoneEvents {
  const ev: StoneEvents = { tap: 0, bumped: false };
  const h = clamp(finite(dt), 0, 0.05);
  if (!h) return ev;
  const v = speedOf(stone);
  if (v > 0) {
    const slow = (onRoad(stone.x, stone.z) ? STONE.friction : STONE.offFriction) * h;
    const next = Math.max(0, v - slow);
    const avg = (v + next) / 2;
    const ux = stone.vx / v;
    const uz = stone.vz / v;
    const nx = stone.x + ux * avg * h;
    const nz = stone.z + uz * avg * h;
    // a student's feet: the stone stops dead in front of them, with a little knock back
    for (const f of feet) {
      const dx = nx - f.x;
      const dz = nz - f.z;
      if (dx * dx + dz * dz < FEET_RADIUS * FEET_RADIUS && dx * ux + dz * uz < 0) {
        stone.vx = -ux * 0.4;
        stone.vz = -uz * 0.4;
        ev.bumped = true;
        return ev;
      }
    }
    stone.x = nx;
    stone.z = nz;
    if (next < STONE.rest) {
      stone.vx = 0;
      stone.vz = 0;
    } else {
      stone.vx = ux * next;
      stone.vz = uz * next;
    }
  }
  if (stone.y > 0 || stone.vy > 0) {
    stone.vy -= STONE.gravity * h;
    stone.y += stone.vy * h;
    if (stone.y <= 0) {
      stone.y = 0;
      const fall = -stone.vy;
      stone.vy = fall > 1.2 ? fall * STONE.bounce : 0;
      if (fall > 0.6) ev.tap = Math.min(1, fall / 4);
    }
  }
  if (!Number.isFinite(stone.x) || !Number.isFinite(stone.z)) Object.assign(stone, newStone());
  return ev;
}

/** The point on the road where a stone that left it goes back: the nearest, a step in from the edge */
export function dropPoint(x: number, z: number): { x: number; z: number } {
  const m = 0.5;
  return { x: clamp(finite(x, START.x), COURSE.minX + m, COURSE.maxX - m), z: clamp(finite(z, COURSE.z), COURSE.z - COURSE.half + m, COURSE.z + COURSE.half - m) };
}

export type RunEvent = 'won' | 'drop' | 'cold' | 'left' | null;

/** The run's clock and its endings. Call it after stepStone, with the player's distance to the stone */
export function stepRun(run: StoneRun, stone: Stone, dt: number, playerToStone: number): RunEvent {
  if (run.phase !== 'running') return null;
  const h = clamp(finite(dt), 0, 0.05);
  run.elapsed += h;
  run.sinceKick += h;
  const rest = atRest(stone);
  if (rest && inHome(stone)) {
    run.phase = 'won';
    return 'won';
  }
  if (rest && !onRoad(stone.x, stone.z)) {
    run.offFor += h;
    if (run.offFor >= DROP_AFTER) {
      Object.assign(stone, dropPoint(stone.x, stone.z), { vx: 0, vz: 0, y: 0, vy: 0 });
      run.offFor = 0;
      run.kicks++;
      run.drops++;
      return 'drop';
    }
  } else run.offFor = 0;
  if (rest && run.sinceKick >= COLD_SECONDS) {
    run.phase = 'cold';
    return 'cold';
  }
  if (playerToStone > LEAVE_DISTANCE) {
    run.phase = 'left';
    return 'left';
  }
  return null;
}

/** Book a kick that met the stone */
export function countKick(run: StoneRun, stone: Stone): void {
  if (speedOf(stone) > KICK.rolling) run.dribbles++;
  run.kicks++;
  run.sinceKick = 0;
}

/** Best number of kicks home on this device */
const BEST_KEY = 'mvit-oru-kal-best';
export function bestKicks(): number | null {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isInteger(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
/** Keeps a better result; true when it is a new best */
export function keepBest(kicks: number): boolean {
  const best = bestKicks();
  if (best !== null && best <= kicks) return false;
  try {
    localStorage.setItem(BEST_KEY, String(kicks));
  } catch {
    // private browsing: not kept
  }
  return true;
}
