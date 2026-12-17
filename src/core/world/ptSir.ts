import { SPORTS_GROUND_SPEC } from './layout';

/**
 * PT Sir, the physical education teacher: low Campus Conduct meets the Sports Ground. Plain rules without three.js, like guardWatch.ts, so
 * `npm run verify` can play a whole chase.
 *
 *   roaming with a low meter in the day -> he appears behind you, out of sight, and whistles -> he chases along your own footsteps ->
 *   a sprint loses him (escape); a stroll does not (caught) -> cut-scene -> a redemption lap of the ground (activities/ptLap.ts)
 *
 * He runs on the player's own footsteps, never straight at them (a straight line cuts through walls), like Biscuit (dog.ts). Only the last
 * couple of steps are a straight lunge, and only where `clear()` says nothing stands between.
 */

/** Below this meter he takes an interest (On Watch is below 40, so a Regular with a few slips meets him too) */
export const PT_CONDUCT = 50;
/** He is on the ground in the day, IST */
export const PT_HOURS: readonly [number, number] = [8, 18];

export const PT = {
  /** roaming, free and eligible this long before he comes: never the moment you arrive */
  armSeconds: 35,
  /** how far back along your footsteps he appears */
  spawnBack: 22,
  /** he stands and blows the whistle this long before he runs */
  whistleLead: 1.3,
  /** units/s: a sprint (10.2) outruns him, a stroll (3.6) does not */
  speed: 8.5,
  /** units/s per second, from standing */
  accel: 7,
  catchReach: 1.1,
  /** the last stretch he takes straight at you, where nothing stands between */
  lunge: 2.6,
  /** seconds of chasing before he gives up */
  giveUp: 25,
  /** this far ahead of him along your footsteps, you lost him */
  escapeGap: 45,
  /** a blast of the whistle every so often while he runs */
  whistleEvery: 3.2,
  /** hands on knees after he loses you */
  windedSeconds: 5,
  /** he leaves the moment he is out of sight, and after this long anyway */
  leaveAfter: 12,
} as const;

/**
 * The zero-honour alert: at or below this meter he is out for you. He comes after a short while, over a longer day, a chase you escaped or a
 * lap you bailed buys only a short breather, and he runs a touch harder and reaches a little further (a sprint still loses him)
 */
export const PT_ALERT_CONDUCT = 15;
export const PT_ALERT = {
  armSeconds: 8,
  hours: [6, 21] as readonly [number, number],
  /** after a chase or a lap of any kind, seconds before he can come again (instead of the cooldown) */
  grace: 45,
  catchReach: 1.8,
  /** times PT.speed: 9.8 units/s, still under a sprint (10.2) */
  speedBoost: 1.15,
  /** this long past armSeconds with every spawn point in sight, he appears anyway: a low meter never waits forever */
  seenAfter: 6,
} as const;
export const ptAlert = (conduct: number): boolean => conduct <= PT_ALERT_CONDUCT;
/** His duty hours for this meter, IST. Outside them a meter below PT_CONDUCT still brings him: the Night Duty patrol (ptNightDuty) */
export const ptHours = (conduct: number): readonly [number, number] => (ptAlert(conduct) ? PT_ALERT.hours : PT_HOURS);
/** After hours with a meter below PT_CONDUCT: the Night Duty / emergency patrol, sent out from the nearest open corridor */
export const ptNightDuty = (conduct: number, hour: number): boolean => {
  const [from, to] = ptHours(conduct);
  return conduct < PT_CONDUCT && (hour < from || hour >= to);
};
/** Night Duty: a shorter wait than the day's (he is sent for, not passing by) */
export const PT_NIGHT = { armSeconds: 20 } as const;

/**
 * Sent for: when the player's own footsteps are too short for him to appear behind them (just arrived by the map, standing about) or every
 * spot behind is in sight, he is dispatched this long past the wait from the nearest open point `dispatch()` finds, and runs from there
 */
export const PT_DISPATCH = {
  after: 6,
  /** how far from the player the dispatch point may be */
  near: 12,
  far: 24,
} as const;

/** Seconds before he can come again: after a finished lap, an escape, a bailed lap, a lap out of time */
export const PT_COOLDOWN = { lap: 600, escape: 240, bail: 240, fail: 240 } as const;
export type PtCooldown = keyof typeof PT_COOLDOWN;

const COOLDOWN_KEY = 'mvit-pt-cooldown';
/** when (epoch ms) the last chase or lap ended: the zero-honour alert counts its short grace from here */
const SINCE_KEY = 'mvit-pt-since';
/** Until when (epoch ms) he stays away. Kept on the device, so a reload does not bring him straight back */
export function cooldownUntil(): number {
  try {
    const v = Number(localStorage.getItem(COOLDOWN_KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}
export function cooldownSince(): number {
  try {
    const v = Number(localStorage.getItem(SINCE_KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}
export function startCooldown(kind: PtCooldown, now = Date.now()): number {
  const until = now + PT_COOLDOWN[kind] * 1000;
  try {
    localStorage.setItem(COOLDOWN_KEY, String(Math.max(until, cooldownUntil())));
    localStorage.setItem(SINCE_KEY, String(now));
  } catch {
    // private browsing: this visit remembers it
  }
  return until;
}

/**
 * Does he take an interest at all? The meter, the cooldown, and a lap already run today (the lap counts once a day). Any hour: in his duty
 * hours he is on his rounds, after them the Night Duty patrol is sent (ptNightDuty). In the zero-honour alert the cooldown gives way to a
 * short grace after the last chase (`since`, epoch ms). `hour` is kept for the callers; it no longer keeps him away
 */
export function ptEligible(o: { conduct: number; hour: number; now: number; until: number; since?: number; lappedToday: boolean }): boolean {
  const rested = ptAlert(o.conduct) ? o.now >= Math.min(o.until, (o.since ?? 0) + PT_ALERT.grace * 1000) : o.now >= o.until;
  return o.conduct < PT_CONDUCT && Number.isFinite(o.hour) && rested && !o.lappedToday;
}

/**
 * What the player is doing, for him:
 * - free: walking about (no window, no errand or match of any kind, not seated, no cut-scene)
 * - paused: a window covers the campus; everything waits
 * - busy: an activity or a seat; he never starts then, and a chase is called off (Pen Fight, Tea Run, Kutty Is Missing, Sit and Chill)
 */
export type PtFreedom = 'free' | 'paused' | 'busy';

export interface PtInput {
  dt: number;
  /** the player's feet */
  x: number;
  y: number;
  z: number;
  freedom: PtFreedom;
  eligible: boolean;
  /** the zero-honour alert (ptAlert): he comes sooner, runs a touch harder, reaches further */
  alert?: boolean;
  /** Night Duty (ptNightDuty): after hours, sent for sooner */
  night?: boolean;
}

export type PtPhase = 'off' | 'whistle' | 'chase' | 'caught' | 'winded' | 'leaving' | 'coach';
export type PtEscape = 'gap' | 'time' | 'called-off';
/** `appear` carries `dispatched` when he was sent from a dispatch point rather than appearing behind the player */
export type PtEvent = { type: 'appear'; dispatched?: boolean } | { type: 'go' } | { type: 'whistle' } | { type: 'caught' } | { type: 'escaped'; why: PtEscape };

export interface PtPose {
  x: number;
  y: number;
  z: number;
  /** where the body faces: 0 looks along +Z */
  yaw: number;
  /** units/s, for the stride */
  speed: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** footsteps are recorded this far apart, and kept this far back */
const STEP = 0.5;
const KEEP = 90;
/** a move longer than this in one frame is a jump across the map (the map, a seat, a cut-scene), not a step */
const JUMP = 6;

export class PtChase {
  phase: PtPhase = 'off';
  /** seconds in this phase */
  t = 0;
  readonly pose: PtPose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
  /** seconds the player has been free and eligible */
  armed = 0;
  /** the player's footsteps: x, y, z and distance along */
  private trail: Array<{ x: number; y: number; z: number; s: number }> = [];
  /** how far along the trail he is */
  private sd = 0;
  private sinceWhistle = 0;
  /** seconds until the next dispatch search */
  private tryIn = 0;
  private p = { x: 0, y: 0, z: 0 };
  private started = false;
  /** Is the straight line between two points free at waist height? PtSirLayer casts a ray, verify tests the solids. Without it, no lunge */
  clear: ((ax: number, az: number, bx: number, bz: number) => boolean) | null = null;
  /** Is this point out of the player's sight? He appears and leaves only there. Without it, everywhere is out of sight */
  unseen: ((x: number, y: number, z: number) => boolean) | null = null;
  /**
   * The nearest open point to be sent from, PT_DISPATCH.near to .far from the player's feet, with nothing between it and them (PtSirLayer
   * tries rays round the player; verify plays the rules with a stand-in). Out of sight if any is. Without it, he is only ever sent from behind
   */
  dispatch: ((x: number, y: number, z: number) => { x: number; y: number; z: number } | null) | null = null;

  /** Is he on campus at all (drawn)? */
  get shown(): boolean {
    return this.phase !== 'off';
  }

  get chasing(): boolean {
    return this.phase === 'whistle' || this.phase === 'chase';
  }

  /** How far ahead of him the player is, along their own footsteps */
  get gap(): number {
    return this.lastS - this.sd;
  }

  /** Length of footsteps recorded since the last jump */
  get trailLength(): number {
    return this.trail.length ? this.lastS - this.trail[0].s : 0;
  }

  private get lastS(): number {
    return this.trail.length ? this.trail[this.trail.length - 1].s : 0;
  }

  private setPhase(p: PtPhase): void {
    this.phase = p;
    this.t = 0;
  }

  private restartTrail(x: number, y: number, z: number): void {
    this.trail = [{ x, y, z, s: 0 }];
    this.sd = 0;
  }

  private addStep(x: number, y: number, z: number): void {
    const last = this.trail[this.trail.length - 1];
    if (!last) return this.restartTrail(x, y, z);
    const d = Math.hypot(x - last.x, z - last.z);
    if (d < STEP) return;
    this.trail.push({ x, y, z, s: last.s + d });
    while (this.trail.length > 2 && this.trail[1].s < last.s - KEEP && this.trail[1].s < this.sd - 1) this.trail.shift();
  }

  /** A point on the trail at distance `s`, the player's live feet past the last step */
  pointAt(s: number): { x: number; y: number; z: number } {
    const tr = this.trail;
    if (!tr.length) return { ...this.p };
    if (s <= tr[0].s) return { x: tr[0].x, y: tr[0].y, z: tr[0].z };
    for (let i = 1; i < tr.length; i++) {
      if (tr[i].s >= s) {
        const a = tr[i - 1];
        const b = tr[i];
        const k = (s - a.s) / Math.max(1e-6, b.s - a.s);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
      }
    }
    const end = tr[tr.length - 1];
    const tail = Math.hypot(this.p.x - end.x, this.p.z - end.z);
    const k = tail > 1e-6 ? Math.min(1, (s - end.s) / tail) : 0;
    return { x: end.x + (this.p.x - end.x) * k, y: end.y + (this.p.y - end.y) * k, z: end.z + (this.p.z - end.z) * k };
  }

  /** Where he would appear now: `spawnBack` back along the footsteps, or null while they are too short */
  spawnPoint(): { x: number; y: number; z: number } | null {
    if (this.trailLength < PT.spawnBack + 2) return null;
    return this.pointAt(this.lastS - PT.spawnBack);
  }

  private place(at: { x: number; y: number; z: number }, s: number): void {
    Object.assign(this.pose, { x: at.x, y: at.y, z: at.z, speed: 0 });
    this.pose.yaw = Math.atan2(this.p.x - at.x, this.p.z - at.z);
    this.sd = s;
    this.sinceWhistle = 0;
  }

  /** Staging for shots and testing by hand: he appears `back` units straight behind (x, z), and whistles, or already runs */
  stageBehind(x: number, y: number, z: number, yaw: number, back: number, running = false): PtEvent[] {
    // the player faces (-sin yaw, -cos yaw): behind is (sin yaw, cos yaw)
    const bx = x + Math.sin(yaw) * back;
    const bz = z + Math.cos(yaw) * back;
    this.p = { x, y, z };
    this.trail = [{ x: bx, y, z: bz, s: 0 }, { x, y, z, s: back }];
    this.started = true;
    this.place({ x: bx, y, z: bz }, 0);
    this.setPhase(running ? 'chase' : 'whistle');
    if (running) this.pose.speed = PT.speed;
    return [{ type: 'appear' }, { type: 'whistle' }];
  }

  /** Staging for the cut-scene: he stands `ahead` units in front of the player, facing them, as at a catch */
  stageCaught(x: number, y: number, z: number, yaw: number, ahead = 1.0): void {
    const fx = x - Math.sin(yaw) * ahead;
    const fz = z - Math.cos(yaw) * ahead;
    this.p = { x, y, z };
    this.trail = [{ x, y, z, s: 0 }];
    this.started = true;
    Object.assign(this.pose, { x: fx, y, z: fz, yaw: Math.atan2(x - fx, z - fz), speed: 0 });
    this.setPhase('caught');
  }

  /** At the start line for the lap, facing `yaw` */
  coach(x: number, y: number, z: number, yaw: number): void {
    Object.assign(this.pose, { x, y, z, yaw, speed: 0 });
    this.setPhase('coach');
  }

  /** The lap is over (or never started): he walks off once out of sight */
  dismiss(): void {
    if (this.phase !== 'off') this.setPhase('leaving');
  }

  /** The player jumped across the map: his footsteps start again from where they landed */
  forgetTrail(): void {
    this.trail = [];
  }

  tick(i: PtInput): PtEvent[] {
    const out: PtEvent[] = [];
    const dt = Math.min(0.1, Math.max(0, Number.isFinite(i.dt) ? i.dt : 0));
    if (![i.x, i.y, i.z].every(Number.isFinite)) return out;
    const jumped = this.started && Math.hypot(i.x - this.p.x, i.z - this.p.z) > JUMP;
    this.p = { x: i.x, y: i.y, z: i.z };
    this.started = true;
    if (jumped) {
      this.restartTrail(i.x, i.y, i.z);
      if (this.chasing) {
        this.setPhase('off');
        out.push({ type: 'escaped', why: 'called-off' });
      }
    } else this.addStep(i.x, i.y, i.z);
    const paused = i.freedom === 'paused';
    if (!paused) this.t += dt;
    const arm = i.alert ? PT_ALERT.armSeconds : i.night ? PT_NIGHT.armSeconds : PT.armSeconds;
    const top = i.alert ? PT.speed * PT_ALERT.speedBoost : PT.speed;
    const reach = i.alert ? PT_ALERT.catchReach : PT.catchReach;

    switch (this.phase) {
      case 'off': {
        if (i.freedom === 'free' && i.eligible) this.armed += dt;
        else if (!paused) this.armed = 0;
        if (this.armed < arm) break;
        const at = this.spawnPoint();
        const anyway = i.alert === true && this.armed >= arm + PT_ALERT.seenAfter;
        if (at && (!this.unseen || this.unseen(at.x, at.y, at.z) || anyway)) {
          this.armed = 0;
          this.place(at, this.lastS - PT.spawnBack);
          this.setPhase('whistle');
          out.push({ type: 'appear' }, { type: 'whistle' });
          break;
        }
        // No spot behind the player to come from: sent for instead, from the nearest open point, never left waiting far away
        if (this.armed < arm + PT_DISPATCH.after || !this.dispatch) break;
        // a search is a ring of rays: twice a second is plenty
        if ((this.tryIn -= dt) > 0) break;
        this.tryIn = 0.5;
        const from = this.dispatch(i.x, i.y, i.z);
        if (!from || ![from.x, from.y, from.z].every(Number.isFinite)) break;
        const d = Math.hypot(i.x - from.x, i.z - from.z);
        if (d < PT_DISPATCH.near - 0.5 || d > PT_DISPATCH.far + 0.5) break;
        this.armed = 0;
        // his way in is the straight open line to the player, then their footsteps from here on
        this.trail = [{ ...from, s: 0 }, { x: i.x, y: i.y, z: i.z, s: d }];
        this.place(from, 0);
        this.setPhase('whistle');
        out.push({ type: 'appear', dispatched: true }, { type: 'whistle' });
        break;
      }
      case 'whistle':
      case 'chase': {
        if (i.freedom === 'busy') {
          this.setPhase('leaving');
          out.push({ type: 'escaped', why: 'called-off' });
          break;
        }
        if (paused) break;
        const d = Math.hypot(i.x - this.pose.x, i.z - this.pose.z);
        if (this.phase === 'whistle') {
          this.pose.yaw = Math.atan2(i.x - this.pose.x, i.z - this.pose.z);
          if (this.t >= PT.whistleLead) {
            this.setPhase('chase');
            out.push({ type: 'go' });
          }
          break;
        }
        const v = (this.pose.speed = Math.min(top, this.pose.speed + PT.accel * dt));
        const lunge = d < PT.lunge && this.clear !== null && this.clear(this.pose.x, this.pose.z, i.x, i.z);
        const was = { x: this.pose.x, z: this.pose.z };
        if (lunge) {
          const step = Math.min(v * dt, d);
          this.pose.x += ((i.x - this.pose.x) / Math.max(d, 1e-6)) * step;
          this.pose.z += ((i.z - this.pose.z) / Math.max(d, 1e-6)) * step;
          this.pose.y = i.y;
          this.sd = Math.max(this.sd, this.lastS - (d - step));
        } else {
          this.sd = Math.min(this.lastS + Math.hypot(i.x - (this.trail.at(-1)?.x ?? i.x), i.z - (this.trail.at(-1)?.z ?? i.z)), this.sd + v * dt);
          const at = this.pointAt(this.sd);
          Object.assign(this.pose, at);
        }
        const mx = this.pose.x - was.x;
        const mz = this.pose.z - was.z;
        if (Math.hypot(mx, mz) > 1e-4) this.pose.yaw = Math.atan2(mx, mz);
        this.sinceWhistle += dt;
        if (this.sinceWhistle >= PT.whistleEvery) {
          this.sinceWhistle = 0;
          out.push({ type: 'whistle' });
        }
        const near = Math.hypot(i.x - this.pose.x, i.z - this.pose.z);
        if (near < reach && (this.gap < 3 || lunge)) {
          this.pose.speed = 0;
          this.pose.yaw = Math.atan2(i.x - this.pose.x, i.z - this.pose.z);
          this.setPhase('caught');
          out.push({ type: 'caught' });
        } else if (this.gap > PT.escapeGap || this.t > PT.giveUp) {
          const why: PtEscape = this.gap > PT.escapeGap ? 'gap' : 'time';
          this.pose.speed = 0;
          this.setPhase('winded');
          out.push({ type: 'escaped', why });
        }
        break;
      }
      case 'winded':
        this.pose.yaw += wrap(Math.atan2(i.x - this.pose.x, i.z - this.pose.z) - this.pose.yaw) * Math.min(1, dt * 3);
        if (this.t >= PT.windedSeconds) this.setPhase('leaving');
        break;
      case 'leaving':
        if (this.t >= PT.leaveAfter || !this.unseen || this.unseen(this.pose.x, this.pose.y, this.pose.z)) this.setPhase('off');
        break;
      case 'coach':
        this.pose.yaw += wrap(Math.atan2(i.x - this.pose.x, i.z - this.pose.z) - this.pose.yaw) * Math.min(1, dt * 2.5);
        break;
      case 'caught':
        break;
    }
    return out;
  }
}

// ---------------------------------------------------------------- The cut-scene
/**
 * Three beats, then the lap: close on his whistle, a two-shot as the screen fades and the player is moved to the start line, wide over the
 * ground with him pointing down the lane. Skip (button, Space, Esc) jumps to the end state: the player at the start line, the lap armed
 */
export const CUT_BEATS = [
  { id: 'whistle', until: 2.6 },
  { id: 'two', until: 5.4 },
  { id: 'lane', until: 8.6 },
] as const;
export type CutBeat = (typeof CUT_BEATS)[number]['id'];
export const CUT_SECONDS = CUT_BEATS[CUT_BEATS.length - 1].until;
/** black from `out` to `in` around the move, so the jump across the map is never seen */
export const CUT_FADE = { out: 4.75, move: 5.4, in: 5.75 } as const;

export interface CutRun {
  t: number;
  moved: boolean;
  ended: boolean;
}
export const newCut = (): CutRun => ({ t: 0, moved: false, ended: false });

export const cutBeat = (t: number): number => {
  const i = CUT_BEATS.findIndex((b) => t < b.until);
  return i < 0 ? CUT_BEATS.length - 1 : i;
};
/** The screen is black (the move happens under it) */
export const cutBlack = (t: number): boolean => t >= CUT_FADE.out && t < CUT_FADE.in;

/** Moves the cut-scene on. `skip` jumps to the end. Returns what happens this step, in order: the move to the start line, then the end */
export function advanceCut(run: CutRun, dt: number, skip = false): Array<'move' | 'end'> {
  const out: Array<'move' | 'end'> = [];
  if (run.ended) return out;
  run.t = skip ? CUT_SECONDS : Math.min(CUT_SECONDS, run.t + Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0)));
  if (!run.moved && run.t >= CUT_FADE.move) {
    run.moved = true;
    out.push('move');
  }
  if (run.t >= CUT_SECONDS) {
    run.ended = true;
    out.push('end');
  }
  return out;
}

// ---------------------------------------------------------------- The redemption lap
const PITCH = SPORTS_GROUND_SPEC.pitch;
/**
 * One lap of the ground: an oval inside the touchlines, clear of the goal mouths, run anticlockwise from above (north first, along -z).
 * Eight gates, the last on the start line
 */
export const LAP = { cx: PITCH.x, cz: PITCH.z, ax: 11, bz: 17.2, gates: 8, reach: 3, seconds: 18 } as const;
/** a point on the lap at angle `a`: 0 is the start line on the west side, a quarter turn is the north end */
export const lapPoint = (a: number): [number, number] => [LAP.cx - LAP.ax * Math.cos(a), LAP.cz - LAP.bz * Math.sin(a)];
export const LAP_GATES: ReadonlyArray<readonly [number, number]> = Array.from({ length: LAP.gates }, (_, k) => lapPoint(((k + 1) / LAP.gates) * Math.PI * 2));
const [startX, startZ] = lapPoint(-0.1);
/** Just behind the line, facing down the lane (north): the player faces (-sin yaw, -cos yaw) */
export const LAP_START = { x: startX, z: startZ, yaw: 0 } as const;
/** PT Sir with his stopwatch, on the infield beside the start, facing the runner */
export const LAP_COACH = { x: startX + 2.3, z: startZ - 1.1 } as const;

/** Rough length of the lap, Ramanujan's ellipse */
export function lapLength(): number {
  const [a, b] = [LAP.ax, LAP.bz];
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
}
