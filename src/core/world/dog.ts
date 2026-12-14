/**
 * Biscuit, the canteen dog: a fawn campus dog with a curled tail who lies near the Small Canteen. Plain rules without three.js, like
 * guardWatch.ts: DogLayer feeds it the player every frame and draws what it decides; `npm run verify` plays it through.
 *
 * - lounge: lies at home, lifts its head when you come by. Holding a snack nearby gets it up (beg).
 * - beg: sits up very politely and looks at the snack, never leaving its yard (a circle verify keeps clear of walls).
 * - eat: fed by the player (App gives through canteen/carry.ts): munches, hops, and then follows.
 * - follow: trots along the path the player actually walked (a trail of their footsteps), so it never cuts through a wall, at heel: a step
 *   to the player's right, where the follow camera sees it, closer in when a wall or post leaves less room (room()). Sits when you stop.
 *   Long sprints tire it (stamina); falling too far behind loses you. Either way it sits down, winded.
 * - winded: pants for a while. Walk back to it and it follows again; otherwise it gives up and heads home.
 * - home: walks back along the trail and, once out of sight, is home again.
 * Horn and whistle make it bark or hide behind your legs (cue()).
 */

/** Where it lies: in the open corridor south of the stall, facing the counter */
export const DOG_HOME = { x: 4.8, y: 0.05, z: -65.2, yaw: -2.8 };
/** It never begs further from home than this. Verify keeps the circle free of walls, trunks and seats */
export const DOG_YARD = 2.0;
/** Close enough to feed or pat it */
export const DOG_REACH = 1.9;
/** Holding a snack this close gets its attention */
export const DOG_NOTICE = 6;
/** Player speed that counts as sprinting (walk is 3.6, run 10.2) */
export const DOG_SPRINT = 7;
/**
 * Seconds of running it keeps up with from fresh, and how quickly it gets its breath back. Generous: an ordinary run from the canteen to
 * the Main Gate or APJ Space (well under a minute) never winds it; only a long sprint, or a snack-boosted one that outruns it, does
 */
export const DOG_STAMINA_SECONDS = 45;
export const DOG_RECOVER_SECONDS = 4;
/** Path distance behind the player at which it gives up (a corner or two of a run, not a short lag) */
export const DOG_LOST_GAP = 30;
/** Its top speed when fresh: a little above a sprint, so only a boosted sprint outruns it */
export const DOG_TOP_SPEED = 11.5;
export const WINDED_SECONDS = 8;
export const EAT_SECONDS = 2.2;
/** At heel: this far to the right of the footsteps it walks, room allowing, and how much air it keeps from a wall on that side */
export const DOG_HEEL = 0.55;
const HEEL_CLEAR = 0.3;
/** Path distance it keeps behind the player: standing, and walking (plus this much per unit of speed) */
const HEEL_BACK = { still: 0.35, moving: 0.45, perSpeed: 0.05 };
/** Footsteps closer than this are not added to the trail */
const TRAIL_STEP = 0.3;
const TRAIL_MAX = 400;

export type DogMode = 'lounge' | 'beg' | 'eat' | 'follow' | 'winded' | 'home';
/** Short acts on top of the mode */
export type DogAct = 'none' | 'hop' | 'bark' | 'cower' | 'wiggle' | 'yawn';

export type DogEvent =
  | { type: 'noticed' | 'followed' | 'winded' | 'lost' | 'back' | 'home' }
  /** sounds: DogLayer plays them if the dog is near the camera */
  | { type: 'bark' | 'yip' | 'pant' | 'munch' };

export interface DogInput {
  dt: number;
  /** the player's feet */
  px: number;
  py: number;
  pz: number;
  /** horizontal speed of the player, units per second */
  speed: number;
  /** feet on the ground (only those footsteps go on the trail) */
  grounded: boolean;
  /** a snack in the hand, free to give */
  holding: boolean;
  /** the dog is out of sight (off screen or far): it may go home in one jump */
  unseen: boolean;
}

export interface DogPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** units per second, along the way it faces */
  speed: number;
  /** 0 standing .. 1 sitting; lying is separate */
  sit: number;
  lie: number;
  /** where it looks, world */
  lookX: number;
  lookZ: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));

export class DogBrain {
  mode: DogMode = 'lounge';
  /** seconds in this mode */
  t = 0;
  act: DogAct = 'none';
  actT = 0;
  stamina = 1;
  /** a little heart over the head: 0..1, fades by itself */
  heart = 0;
  readonly pose: DogPose = { x: DOG_HOME.x, y: DOG_HOME.y, z: DOG_HOME.z, yaw: DOG_HOME.yaw, speed: 0, sit: 0, lie: 1, lookX: DOG_HOME.x, lookZ: DOG_HOME.z - 1 };
  /** the player's footsteps since it started following: x, y, z and distance along */
  private trail: Array<{ x: number; y: number; z: number; s: number }> = [];
  /** how far along the trail the dog is */
  private sd = 0;
  private stillFor = 0;
  private noticedAt = -1e9;
  private clock = 0;
  private soundAt = 0;
  /** queued sounds of an act: [time, sound] */
  private cues: Array<[number, 'bark' | 'yip']> = [];
  private pendingFeed = -1;
  /** the player, last tick */
  private p = { x: 0, y: 0, z: 0, speed: 0 };
  /** how far it walks to the right of the trail now (eases to DOG_HEEL) and the way the trail ran last */
  private heel = 0;
  private dir = { x: 0, z: -1 };
  /**
   * Free distance from (x, z) along the unit (dx, dz), up to `far`, at the dog's height: DogLayer casts a ray against the colliders, verify
   * tests the solids. Without it the dog keeps to the trail itself
   */
  room: ((x: number, z: number, dx: number, dz: number, far: number) => number) | null = null;

  get following(): boolean {
    return this.mode === 'follow';
  }

  /** Distance from the dog to the player's feet, flat */
  distanceTo(x: number, z: number): number {
    return Math.hypot(x - this.pose.x, z - this.pose.z);
  }

  /** Feeding and patting are offered next to it, except while it eats or walks off home */
  get approachable(): boolean {
    return this.mode !== 'eat' && this.pendingFeed < 0;
  }

  /** The player hands over a snack; it takes it after `delay` seconds (the arm reaching down) */
  feed(delay = 0): void {
    this.pendingFeed = Math.max(0, delay);
  }

  /** Already a friend, sitting at heel facing the player's way (`?dog=follow`, for shots and testing by hand) */
  adopt(px: number, py: number, pz: number, yaw: number): void {
    // the player faces (-sin yaw, -cos yaw); their right is (cos yaw, -sin yaw)
    let side = DOG_HEEL;
    if (this.room) side = Math.min(side, Math.max(0, this.room(px, pz, Math.cos(yaw), -Math.sin(yaw), DOG_HEEL + 0.4) - HEEL_CLEAR));
    const x = px + Math.sin(yaw) * HEEL_BACK.still + Math.cos(yaw) * side;
    const z = pz + Math.cos(yaw) * HEEL_BACK.still - Math.sin(yaw) * side;
    Object.assign(this.pose, { x, y: py, z, yaw: yaw + Math.PI, speed: 0, sit: 1, lie: 0 });
    this.p = { x: px, y: py, z: pz, speed: 0 };
    this.stamina = 1;
    this.setMode('follow');
    // already settled: the trail runs up the player's back to their feet, and it sits at heel beside it
    this.trail = [{ x: px + Math.sin(yaw) * HEEL_BACK.still, y: py, z: pz + Math.cos(yaw) * HEEL_BACK.still, s: 0 }];
    this.sd = 0;
    this.addStep(px, py, pz, true);
    this.dir = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    this.heel = side;
  }

  pat(): void {
    this.setAct('wiggle');
    this.heart = 1;
    this.cues.push([0.15, 'yip']);
  }

  /** Something to celebrate (a lap finished with it along): a hop, a heart and a yip. Only while it follows */
  cheer(): boolean {
    if (!this.following) return false;
    this.setAct('hop');
    this.heart = 1;
    this.cues.push([0.1, 'yip'], [0.45, 'yip']);
    return true;
  }

  /** The horn or a whistle somewhere near. Returns true if it reacted (App may say so) */
  cue(kind: 'horn' | 'whistle', near: boolean): boolean {
    if (!near && !this.following) return false;
    if (this.mode === 'eat') return false;
    if (kind === 'horn') {
      this.setAct('bark');
      this.cues.push([0.1, 'bark'], [0.55, 'bark']);
    } else this.setAct('cower');
    return true;
  }

  private setAct(a: DogAct): void {
    this.act = a;
    this.actT = 0;
  }

  private setMode(m: DogMode): void {
    this.mode = m;
    this.t = 0;
  }

  /** Start the trail again from the dog to the player. It starts on the trail itself and eases out to heel from there */
  private restartTrail(): void {
    const { pose: d, p } = this;
    this.trail = [{ x: d.x, y: d.y, z: d.z, s: 0 }];
    this.sd = 0;
    this.heel = 0;
    this.addStep(p.x, p.y, p.z, true);
  }

  /**
   * The way the trail runs at `s`, a unit vector (the last one is kept where it is too short to tell). Only recorded footsteps count: the
   * live straight to the player's feet would let every twitch of the body swing the dog sideways
   */
  private dirAt(s: number): { x: number; z: number } {
    const lastStep = this.trail.length ? this.trail[this.trail.length - 1].s : 0;
    const a = this.pointAt(Math.min(s - 0.4, lastStep - 0.1));
    const b = this.pointAt(Math.min(s + 0.4, lastStep));
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz);
    if (l > 0.05) this.dir = { x: dx / l, z: dz / l };
    return this.dir;
  }

  /** Room to the right of the trail at `s`, less the air kept from a wall; unlimited without a room test */
  private roomAt(s: number, rx: number, rz: number): number {
    if (!this.room) return Infinity;
    const q = this.pointAt(s);
    const free = this.room(q.x, q.z, rx, rz, DOG_HEEL + HEEL_CLEAR + 0.1);
    return Number.isFinite(free) ? Math.max(0, free - HEEL_CLEAR) : DOG_HEEL;
  }

  private addStep(x: number, y: number, z: number, force = false): void {
    const last = this.trail[this.trail.length - 1];
    const d = last ? Math.hypot(x - last.x, z - last.z) : 0;
    if (last && !force && d < TRAIL_STEP) return;
    if (last && d < 1e-4) return;
    this.trail.push({ x, y, z, s: (last?.s ?? 0) + d });
    if (this.trail.length > TRAIL_MAX) this.trail.shift();
  }

  /** Total path length from the start of the trail to the player */
  private pathEnd(): number {
    const last = this.trail[this.trail.length - 1];
    if (!last) return 0;
    return last.s + Math.hypot(this.p.x - last.x, this.p.z - last.z);
  }

  /** The point `s` along the trail; past its end, on the straight to the player */
  private pointAt(s: number): { x: number; y: number; z: number } {
    const tr = this.trail;
    if (!tr.length) return { x: this.pose.x, y: this.pose.y, z: this.pose.z };
    if (s <= tr[0].s) return tr[0];
    const last = tr[tr.length - 1];
    if (s >= last.s) {
      const rest = Math.hypot(this.p.x - last.x, this.p.z - last.z);
      const k = rest > 1e-4 ? clamp((s - last.s) / rest, 0, 1) : 0;
      return { x: last.x + (this.p.x - last.x) * k, y: last.y + (this.p.y - last.y) * k, z: last.z + (this.p.z - last.z) * k };
    }
    let lo = 0;
    let hi = tr.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (tr[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const a = tr[lo];
    const b = tr[hi];
    const k = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
  }

  /** Walks the dog to `s` on the trail, `heelGoal` to its right as far as the room there and a step ahead allows, facing the way it went */
  private moveTo(s: number, dt: number, heelGoal: number): void {
    const before = { x: this.pose.x, z: this.pose.z };
    const q = this.pointAt(s);
    this.sd = s;
    const dir = this.dirAt(s);
    const rx = -dir.z;
    const rz = dir.x;
    const roomNow = heelGoal > 0 || this.heel > 0.001 ? this.roomAt(s, rx, rz) : Infinity;
    // a post a step ahead: start moving in now, so it is in line by the time it gets there
    const goal = heelGoal > 0 ? Math.min(heelGoal, roomNow, this.roomAt(s + 1, rx, rz)) : 0;
    this.heel = Math.max(0, Math.min(ease(this.heel, goal, 6, dt), roomNow));
    Object.assign(this.pose, { x: q.x + rx * this.heel, y: q.y, z: q.z + rz * this.heel });
    const mx = this.pose.x - before.x;
    const mz = this.pose.z - before.z;
    const moved = Math.hypot(mx, mz);
    this.pose.speed = dt > 0 ? moved / dt : 0;
    if (moved > 1e-3) this.pose.yaw = turnTo(this.pose.yaw, Math.atan2(mx, mz), 10, dt);
  }

  /** Straight towards (x, z) at `speed`, inside the yard if `yard`; returns the distance left */
  private walkToward(x: number, z: number, stopAt: number, speed: number, dt: number, yard: boolean): number {
    const d = this.pose;
    const dx = x - d.x;
    const dz = z - d.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= stopAt + 1e-3) {
      d.speed = 0;
      return dist - stopAt;
    }
    const step = Math.min(speed * dt, dist - stopAt);
    let nx = d.x + (dx / dist) * step;
    let nz = d.z + (dz / dist) * step;
    if (yard) {
      const hx = nx - DOG_HOME.x;
      const hz = nz - DOG_HOME.z;
      const r = Math.hypot(hx, hz);
      if (r > DOG_YARD) {
        nx = DOG_HOME.x + (hx / r) * DOG_YARD;
        nz = DOG_HOME.z + (hz / r) * DOG_YARD;
      }
    }
    const moved = Math.hypot(nx - d.x, nz - d.z);
    d.speed = dt > 0 ? moved / dt : 0;
    if (moved > 1e-3) d.yaw = turnTo(d.yaw, Math.atan2(nx - d.x, nz - d.z), 8, dt);
    d.x = nx;
    d.z = nz;
    return dist - stopAt - moved;
  }

  /** Back to its spot by the canteen, done following (also when the player leaves for the Ground League arena) */
  sendHome(): void {
    Object.assign(this.pose, { x: DOG_HOME.x, y: DOG_HOME.y, z: DOG_HOME.z, yaw: DOG_HOME.yaw, speed: 0 });
    this.trail = [];
    this.sd = 0;
    this.stamina = 1;
    this.setMode('lounge');
  }

  tick(i: DogInput): DogEvent[] {
    const dt = Number.isFinite(i.dt) ? clamp(i.dt, 0, 0.25) : 0;
    const out: DogEvent[] = [];
    if (dt <= 0 || !Number.isFinite(i.px + i.py + i.pz)) return out;
    this.clock += dt;
    this.t += dt;
    this.p = { x: i.px, y: i.py, z: i.pz, speed: Number.isFinite(i.speed) ? Math.max(0, i.speed) : 0 };
    const d = this.pose;
    const dist = this.distanceTo(i.px, i.pz);
    const sprinting = this.p.speed > DOG_SPRINT;
    if (i.grounded && this.mode === 'follow') this.addStep(i.px, i.py, i.pz);

    // Acts and their sounds
    if (this.act !== 'none') {
      this.actT += dt;
      const length = this.act === 'cower' ? 3 : this.act === 'bark' ? 1.2 : this.act === 'wiggle' ? 1.3 : this.act === 'yawn' ? 1.6 : 0.45;
      if (this.actT >= length) this.setAct('none');
    }
    for (let k = this.cues.length - 1; k >= 0; k--) {
      this.cues[k][0] -= dt;
      if (this.cues[k][0] <= 0) {
        out.push({ type: this.cues[k][1] });
        this.cues.splice(k, 1);
      }
    }
    this.heart = Math.max(0, this.heart - dt / 2.2);

    // A snack on its way down to it
    if (this.pendingFeed >= 0) {
      this.pendingFeed -= dt;
      if (this.pendingFeed < 0) {
        this.pendingFeed = -1;
        this.setMode('eat');
        this.stamina = 1;
      }
    }

    let sitGoal = 0;
    let lieGoal = 0;
    let lookAtPlayer = dist < 9;
    switch (this.mode) {
      case 'lounge': {
        lieGoal = 1;
        d.speed = 0;
        // drift back to its spot if it begged its way across the yard
        if (Math.hypot(d.x - DOG_HOME.x, d.z - DOG_HOME.z) > 0.05) {
          lieGoal = 0;
          this.walkToward(DOG_HOME.x, DOG_HOME.z, 0, 1.6, dt, true);
        } else d.yaw = turnTo(d.yaw, DOG_HOME.yaw, 2, dt);
        lookAtPlayer = dist < 5;
        if (i.holding && dist < DOG_NOTICE) {
          this.setMode('beg');
          if (this.clock - this.noticedAt > 60) out.push({ type: 'noticed' });
          this.noticedAt = this.clock;
        } else if (this.t > 9 && this.act === 'none' && dist > 4) {
          this.setAct('yawn');
          this.t = Math.random() * 3;
        }
        break;
      }
      case 'beg': {
        const atHome = Math.hypot(d.x - DOG_HOME.x, d.z - DOG_HOME.z) <= DOG_YARD + 0.05;
        const left = atHome && dist < 3.5 ? this.walkToward(i.px, i.pz, 1.15, 2.6, dt, true) : 0;
        if (!(atHome && dist < 3.5)) d.speed = 0;
        sitGoal = left <= 0.05 ? 1 : 0;
        if (!i.holding || dist > DOG_NOTICE + 2) {
          // away from home it goes back the way it came (the trail it followed you along)
          this.setMode(atHome ? 'lounge' : 'home');
        }
        break;
      }
      case 'eat': {
        d.speed = 0;
        if (this.t < 0.05) out.push({ type: 'munch' });
        if (this.t > 0.9 && this.t - dt <= 0.9) out.push({ type: 'munch' });
        if (this.t >= EAT_SECONDS) {
          this.setAct('hop');
          this.heart = 1;
          this.cues.push([0.05, 'yip']);
          this.setMode('follow');
          this.restartTrail();
          out.push({ type: 'followed' });
        }
        break;
      }
      case 'follow': {
        if (dist > 55) {
          // the player took the map somewhere: it cannot follow that, and nobody sees it go
          this.sendHome();
          break;
        }
        this.stamina = clamp(this.stamina + (sprinting ? -dt / DOG_STAMINA_SECONDS : dt / DOG_RECOVER_SECONDS), 0, 1);
        let end = this.pathEnd();
        const tuckIn = this.act === 'cower';
        const gapGoal = tuckIn ? 0.75 : this.p.speed < 0.3 ? HEEL_BACK.still : HEEL_BACK.moving + HEEL_BACK.perSpeed * this.p.speed;
        // The player came back past it: no need to run the old loop round to them, start the trail again from here
        if (dist < gapGoal + 0.3 && end - this.sd > dist + 1.5) {
          this.restartTrail();
          end = this.pathEnd();
        }
        const want = end - gapGoal - this.sd;
        // full pace until the last fifth of its breath, then it starts to drop back
        const top = 4 + (DOG_TOP_SPEED - 4) * clamp(this.stamina * 5, 0, 1);
        const goal = clamp(want * 4, 0, top);
        const v = goal > d.speed ? Math.min(goal, d.speed + 16 * dt) : Math.max(goal, d.speed - 22 * dt);
        this.moveTo(Math.max(this.sd, Math.min(this.sd + v * dt, end - 0.3)), dt, tuckIn ? 0 : DOG_HEEL);
        this.stillFor = d.speed < 0.25 ? this.stillFor + dt : 0;
        sitGoal = this.stillFor > 0.7 && !tuckIn ? 1 : 0;
        lookAtPlayer = d.speed < 0.5;
        if (this.stamina <= 0) {
          this.setMode('winded');
          out.push({ type: 'winded' });
        } else if (end - this.sd > DOG_LOST_GAP) {
          this.setMode('winded');
          out.push({ type: 'lost' });
        }
        break;
      }
      case 'winded': {
        d.speed = 0;
        sitGoal = 1;
        this.stamina = clamp(this.stamina + dt / (DOG_RECOVER_SECONDS * 1.6), 0, 1);
        if (this.clock - this.soundAt > 0.42) {
          this.soundAt = this.clock;
          out.push({ type: 'pant' });
        }
        if (i.holding && dist < DOG_NOTICE) this.setMode('beg');
        else if (dist < 2.6 && this.t > 0.6) {
          this.stamina = Math.max(this.stamina, 0.55);
          this.setMode('follow');
          this.restartTrail();
          out.push({ type: 'back' });
        } else if (this.t > WINDED_SECONDS) {
          this.setMode('home');
          out.push({ type: 'home' });
        }
        break;
      }
      case 'home': {
        lookAtPlayer = false;
        if (i.holding && dist < DOG_NOTICE) {
          this.setMode('beg');
          break;
        }
        if (this.sd > 0.05) {
          const v = Math.min(3.2, d.speed + 6 * dt);
          this.moveTo(Math.max(0, this.sd - v * dt), dt, 0);
        } else {
          d.speed = 0;
          sitGoal = 1;
        }
        if (i.unseen || this.t > 25) this.sendHome();
        break;
      }
    }

    // Sitting and lying ease in and out; the head follows the player when it cares
    d.sit = ease(d.sit, sitGoal, sitGoal > d.sit ? 6 : 9, dt);
    d.lie = ease(d.lie, lieGoal, lieGoal > d.lie ? 2.5 : 7, dt);
    if (lookAtPlayer) {
      d.lookX = i.px;
      d.lookZ = i.pz;
      if (d.speed < 0.3 && this.mode !== 'lounge') d.yaw = turnTo(d.yaw, Math.atan2(i.px - d.x, i.pz - d.z), 3, dt);
    } else {
      d.lookX = d.x + Math.sin(d.yaw) * 3;
      d.lookZ = d.z + Math.cos(d.yaw) * 3;
    }
    return out;
  }
}

/** Turns `from` towards `to` (radians) by the shortest way */
export function turnTo(from: number, to: number, rate: number, dt: number): number {
  return wrap(from + wrap(to - from) * (1 - Math.exp(-rate * dt)));
}
