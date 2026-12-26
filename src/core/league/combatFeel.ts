import { createStore } from '../activities/store';
import type { GearId } from './leagueRules';

/**
 * How a Ground League match feels in the hands: the kick of each piece of gear, the sway and the step in the hands seen from the eyes, the
 * dash, the numbers that pop off a splash and the streak calls. Plain numbers (no three.js, no React), stepped by the player's controller and
 * read by the gear in the hand (gearMesh.ts `viewmodelMatrix`), the lens and the HUD; `npm run verify` steps the same code.
 *
 * The rule that keeps the aim honest: nothing here ever turns the lens away from the crosshair. The kick moves the hands, the lens only
 * widens and rolls a hair about its own middle, so a splash always leaves for the point under the crosshair.
 */

// ---------------------------------------------------------------- the hands

export interface Kick {
  /** towards you (units of the gear's own size), nose up (radians), roll (radians), wider lens (share) */
  back: number;
  up: number;
  roll: number;
  fov: number;
  /** the crosshair opens by this many pixels */
  bloom: number;
}

/** The Paper Shot snaps, the bottle buzzes in the fist, the balloons are a big throw */
export const KICKS: Record<GearId, Kick> = {
  paper: { back: 0.055, up: 0.3, roll: 0.07, fov: 0.012, bloom: 7 },
  bottle: { back: 0.012, up: 0.05, roll: 0.018, fov: 0.002, bloom: 2.4 },
  balloon: { back: 0.095, up: 0.62, roll: -0.16, fov: 0.022, bloom: 12 },
};

export const FEEL = {
  /** the kick's spring, per second (critically damped would be dull: a touch under, so the hands settle with one small swing) */
  spring: { omega: 21, damp: 0.72 },
  /** the hands trail the look: radians of look per second to units of offset, and the most they trail */
  sway: { gain: 0.012, max: 0.045, ease: 12 },
  /** the step in the hands: sideways and down, walking to a run */
  bob: { x: 0.011, y: 0.009, rate: 1.75 },
  /** a new piece comes up from below, seconds */
  swap: 0.24,
  /** landing from a jump: how far the hands drop, and for how long */
  land: { drop: 0.05, seconds: 0.26 },
  /** a run tips the hands in, a strafe rolls the lens by this much (radians) */
  run: { tilt: 0.34, sink: 0.05 },
  strafeRoll: 0.016,
  /** the burst at the gear's mouth, seconds */
  flash: 0.09,
  /** the crosshair closes again, per second */
  bloomBack: 9,
} as const;

/** Written by the match (a splash let go, one landed on you) and by the controller; read by the gear in the hand and the lens */
export interface HandFeel {
  /** springs: towards you, nose up, roll, and their speeds */
  back: number;
  up: number;
  roll: number;
  fov: number;
  vBack: number;
  vUp: number;
  vRoll: number;
  vFov: number;
  swayX: number;
  swayY: number;
  phase: number;
  bobX: number;
  bobY: number;
  /** 0 just swapped .. 1 up again */
  swap: number;
  gear: GearId;
  land: number;
  hard: number;
  fall: number;
  run: number;
  strafe: number;
  /** seconds since the last splash left */
  flash: number;
  bloom: number;
}

export const newHandFeel = (): HandFeel => ({
  back: 0, up: 0, roll: 0, fov: 0, vBack: 0, vUp: 0, vRoll: 0, vFov: 0, swayX: 0, swayY: 0, phase: 0, bobX: 0, bobY: 0, swap: 1, gear: 'paper', land: 9, hard: 0, fall: 0, run: 0, strafe: 0, flash: 9, bloom: 0,
});

/** The player's own hands (there is one player to a page) */
export const handFeel = newHandFeel();

/** A splash left the hand: the kick goes in as speed, so quick shots add up without ever jumping */
export function kickHands(s: HandFeel, gear: GearId): void {
  const k = KICKS[gear];
  const w = FEEL.spring.omega;
  // the speed that peaks at the asked size for this spring (e^(-damp·atan…)): close enough at 0.45 of omega
  const into = w / 0.45;
  s.vBack += k.back * into;
  s.vUp += k.up * into;
  s.vRoll += k.roll * into;
  s.vFov += k.fov * into;
  s.flash = 0;
  s.bloom = Math.min(22, s.bloom + k.bloom);
}

/** A splash landed on you: the hands jump, the lens gives a little */
export function jolt(s: HandFeel, amount: number): void {
  const k = Math.min(1, amount / 14);
  const w = FEEL.spring.omega / 0.45;
  s.vRoll += (s.roll >= 0 ? 0.12 : -0.12) * k * w;
  s.vUp -= 0.16 * k * w;
  s.vFov -= 0.012 * k * w;
}

export interface HandInput {
  dt: number;
  /** radians the look turned this frame: yaw to the left, pitch down */
  yaw: number;
  pitch: number;
  /** units per second over the ground, along the aim and to its right */
  ahead: number;
  right: number;
  onGround: boolean;
  /** up or down, units per second */
  vy: number;
  running: boolean;
  gear: GearId;
}

/** One spring step, exact enough at 30 fps and steady at 15: two halves of semi-implicit Euler */
function spring(x: number, v: number, dt: number): [number, number] {
  const { omega, damp } = FEEL.spring;
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    v += (-omega * omega * x - 2 * damp * omega * v) * h;
    x += v * h;
  }
  return [x, v];
}
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export function stepHands(s: HandFeel, i: HandInput): void {
  const dt = Math.max(1e-4, Math.min(0.1, i.dt));
  [s.back, s.vBack] = spring(s.back, s.vBack, dt);
  [s.up, s.vUp] = spring(s.up, s.vUp, dt);
  [s.roll, s.vRoll] = spring(s.roll, s.vRoll, dt);
  [s.fov, s.vFov] = spring(s.fov, s.vFov, dt);
  // the hands trail the look
  const { sway, bob } = FEEL;
  s.swayX = ease(s.swayX, clamp((i.yaw / dt) * sway.gain, sway.max), sway.ease, dt);
  s.swayY = ease(s.swayY, clamp((i.pitch / dt) * sway.gain, sway.max), sway.ease, dt);
  // the step, only on the ground
  const pace = i.onGround ? Math.min(1, Math.hypot(i.ahead, i.right) / 7) : 0;
  s.phase += dt * bob.rate * Math.PI * 2 * (0.55 + 0.75 * pace);
  const step = pace > 0.05 ? 0.35 + 0.65 * pace : 0;
  s.bobX = ease(s.bobX, Math.sin(s.phase) * bob.x * step, 18, dt);
  s.bobY = ease(s.bobY, -Math.abs(Math.cos(s.phase)) * bob.y * step, 18, dt);
  // a new piece comes up from below
  if (i.gear !== s.gear) {
    s.gear = i.gear;
    s.swap = 0;
  } else s.swap = Math.min(1, s.swap + dt / FEEL.swap);
  // landing
  if (!i.onGround && i.vy < 0) s.fall = Math.max(s.fall, -i.vy);
  else if (i.onGround && s.fall > 0) {
    if (s.fall > 2) {
      s.land = 0;
      s.hard = Math.min(1, s.fall / 8);
    }
    s.fall = 0;
  }
  s.land += dt;
  s.run = ease(s.run, i.running && i.ahead > 2 ? 1 : 0, 10, dt);
  s.strafe = ease(s.strafe, clamp(i.right / 6, 1), 9, dt);
  s.flash += dt;
  s.bloom = ease(s.bloom, 0, FEEL.bloomBack, dt);
  if (!Number.isFinite(s.back + s.up + s.roll + s.fov + s.swayX + s.swayY + s.bobX + s.bobY + s.bloom + s.strafe + s.run)) Object.assign(s, newHandFeel(), { gear: i.gear });
}

/** The hands' offset from where they rest, in halves of the picture (x right, y up), radians and shares: what `viewmodelMatrix` adds */
export interface HandPose {
  x: number;
  y: number;
  back: number;
  pitch: number;
  roll: number;
  yaw: number;
  /** 0..1 the burst at the gear's mouth */
  flash: number;
}
const _pose: HandPose = { x: 0, y: 0, back: 0, pitch: 0, roll: 0, yaw: 0, flash: 0 };
export function handPose(s: HandFeel, out: HandPose = _pose): HandPose {
  const swap = 1 - s.swap;
  const drop = swap * swap;
  const l = s.land < FEEL.land.seconds ? Math.sin((Math.PI * s.land) / FEEL.land.seconds) * s.hard : 0;
  out.x = s.swayX * 1.6 + s.bobX * 2.2 - 0.05 * s.run;
  out.y = -s.swayY * 1.4 + s.bobY * 2.2 - 0.75 * drop - l * FEEL.land.drop * 2.4 - FEEL.run.sink * s.run;
  out.back = s.back;
  out.pitch = s.up - 0.9 * drop - 0.12 * l;
  out.roll = s.roll - s.strafe * 0.09 + FEEL.run.tilt * 0.5 * s.run;
  out.yaw = s.swayX * 2.4 + FEEL.run.tilt * s.run;
  out.flash = s.flash < FEEL.flash ? 1 - s.flash / FEEL.flash : 0;
  return out;
}

// ---------------------------------------------------------------- the dash

/**
 * A short burst the way the stick (or the keys) point, forwards when they rest: X on a laptop, Dash on a phone. It covers about two and a half
 * units, passes nothing solid (never more than a body's radius a frame) and comes back in `cool` seconds
 */
export const DASH = { speed: 12.5, seconds: 0.2, cool: 2.4, fov: 0.07 } as const;
export interface DashState {
  /** seconds of it left, and until the next one */
  left: number;
  cool: number;
  x: number;
  z: number;
  /** counted asks already answered */
  seen: number;
  /** 0..1 how much the lens shows it */
  shown: number;
}
export const newDash = (): DashState => ({ left: 0, cool: 0, x: 0, z: 0, seen: 0, shown: 0 });
export const dash = newDash();

/** Ask for a dash along (x, z), a world direction (any length; nothing asked: along `yaw`, the camera's). True when it starts */
export function startDash(d: DashState, x: number, z: number, yaw: number): boolean {
  if (d.cool > 0 || d.left > 0) return false;
  const len = Math.hypot(x, z);
  d.x = len > 0.15 ? x / len : -Math.sin(yaw);
  d.z = len > 0.15 ? z / len : -Math.cos(yaw);
  d.left = DASH.seconds;
  d.cool = DASH.cool;
  return true;
}
/** One frame: the speed to carry the body at (0: none), full for most of it and easing into a run at its end */
export function stepDash(d: DashState, dt: number): number {
  d.cool = Math.max(0, d.cool - dt);
  const on = d.left > 0;
  const k = on ? Math.min(1, d.left / (DASH.seconds * 0.35)) : 0;
  d.left = Math.max(0, d.left - dt);
  d.shown += ((on ? 1 : 0) - d.shown) * (1 - Math.exp(-(on ? 22 : 8) * dt));
  return on ? DASH.speed * (0.7 + 0.3 * k) : 0;
}
/** 0..1: ready again */
export const dashReady = (d: DashState): number => 1 - d.cool / DASH.cool;

// ---------------------------------------------------------------- the numbers that pop off a splash

/**
 * Cleanliness taken, floating off whoever you splashed. Quick hits on the same student run together into one number that grows (the squeeze
 * bottle counts up like a meter); a soak ends it with a bigger pop. Drawn as a few HTML labels over the picture: no draw calls
 */
export const POPS = { max: 6, joins: 0.85, stays: 0.95, rise: 0.55 } as const;
export interface Pop {
  id: number;
  who: number;
  amount: number;
  x: number;
  y: number;
  z: number;
  /** when it began and when it last grew (seconds) */
  from: number;
  at: number;
  /** grows by one with every hit in it, so the label can bump */
  hits: number;
  soaked: boolean;
}
export interface PopState {
  list: Pop[];
  nextId: number;
}
export const newPops = (): PopState => ({ list: [], nextId: 1 });

export function addPop(s: PopState, who: number, amount: number, x: number, y: number, z: number, now: number): Pop {
  const open = s.list.find((p) => p.who === who && !p.soaked && now - p.at < POPS.joins);
  if (open) {
    Object.assign(open, { amount: open.amount + amount, x, y, z, at: now, hits: open.hits + 1 });
    return open;
  }
  const pop: Pop = { id: s.nextId++, who, amount, x, y, z, from: now, at: now, hits: 1, soaked: false };
  s.list.push(pop);
  if (s.list.length > POPS.max) s.list.shift();
  return pop;
}
/** They are soaked through: their number says so */
export function soakPop(s: PopState, who: number, x: number, y: number, z: number, now: number): void {
  const p = s.list.find((q) => q.who === who && now - q.at < POPS.joins) ?? addPop(s, who, 0, x, y, z, now);
  Object.assign(p, { soaked: true, at: now, hits: p.hits + 1 });
}
export function stepPops(s: PopState, now: number): void {
  s.list = s.list.filter((p) => now - p.at < POPS.stays);
}
/** 0..1 of its life since it last grew, and how high it has floated */
export const popAge = (p: Pop, now: number): number => Math.max(0, Math.min(1, (now - p.at) / POPS.stays));

/** The labels the HUD lent (MatchHUD's PopLayer); the match writes them every frame, no React in between */
export const popLabels: Array<HTMLElement | null> = [];
/** The crosshair's own element: the match writes its bloom */
export const reticle: { el: HTMLElement | null; bloom: number } = { el: null, bloom: -1 };

// ---------------------------------------------------------------- the streak

export type Callout = 'double' | 'triple' | 'monsoon' | 'roll' | 'spotless';
/** Soaks within `chain` seconds of each other chain up; soaks without kneeling in between add up to a run */
export const STREAK = { chain: 6, roll: 5, spotless: 8, shows: 1.9 } as const;
export interface StreakState {
  chain: number;
  at: number;
  run: number;
}
export const newStreak = (): StreakState => ({ chain: 0, at: -99, run: 0 });
/** You soaked someone: what to call, if anything */
export function soakCall(s: StreakState, now: number): Callout | null {
  s.chain = now - s.at < STREAK.chain ? s.chain + 1 : 1;
  s.at = now;
  s.run++;
  if (s.chain >= 4) return 'monsoon';
  if (s.chain === 3) return 'triple';
  if (s.run === STREAK.spotless) return 'spotless';
  if (s.run === STREAK.roll) return 'roll';
  return s.chain === 2 ? 'double' : null;
}
export function streakLost(s: StreakState): void {
  Object.assign(s, newStreak());
}

/** What the HUD calls out, big and short; ink on the glasses when a heavy splash lands on you */
export const callout = createStore<{ id: number; kind: Callout } | null>(null);
export const inkOnGlass = createStore<{ id: number; heavy: boolean; spot: number; colour: string } | null>(null);

// ---------------------------------------------------------------- the view a match opens in

const VIEW_KEY = 'mvit_league_view_v1';
/** Eyes first (a match opens looking down your own arms), or whichever view this player last left a match in */
export function readLeagueView(): 'first' | 'third' {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'third' ? 'third' : 'first';
  } catch {
    return 'first';
  }
}
export function keepLeagueView(mode: string): void {
  if (mode !== 'first' && mode !== 'third') return;
  try {
    window.localStorage.setItem(VIEW_KEY, mode);
  } catch {
    // private mode: it opens in Eyes again next time
  }
}
