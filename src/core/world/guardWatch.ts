import type { ConductTier } from '../data/conduct';
import {
  ALERT_OPEN, ALERT_REACH, ALERT_SECONDS, GATE_LINE, GUARDS, LOW_OPEN, LOW_REACH, guardPose, hiddenFrom, inClassHours, inCone,
  type GuardId, type GuardPose, type GuardSpec,
} from './guards';
import { PATTANI_CAR } from './pattani';

/**
 * The rules of campus security, without three.js: who sees whom, when the gate asks for your ID, how suspicion fills up and when you are
 * caught. GuardLayer calls tick() every frame and draws what it says; App turns the events into conduct, sounds and banners;
 * `npm run verify` walks a player through it.
 */

/** Seconds the gate guard waits on an answer before he whistles again (nobody is ever held at the gate) */
export const GATE_GRACE = 4.5;
/** The bag search gag, and how often it plays */
export const DIG_SECONDS = 2.2;
export const DIG_CHANCE = 0.2;
/** After arrival the camera settles this long before the gate guard speaks */
export const ARRIVAL_SETTLE = 1.0;
/** After a catch a guard lets you go for this long */
export const CAUGHT_COOLDOWN = 22;

/** What each guard is doing, for the animation */
export type GuardAct =
  | 'idle' | 'whistle' | 'point' | 'dig' | 'thumbs' | 'salute' | 'nod' | 'squint' | 'shake' | 'track' | 'catch' | 'alert';

export type WatchEvent =
  /** the gate guard whistles and asks for the ID: the button appears */
  | { type: 'gate-check' }
  /** still standing there after the grace: another whistle, no penalty */
  | { type: 'gate-remind' }
  /** walked through the arch without the ID */
  | { type: 'gate-skip' }
  /** walked back out of his cone without deciding: the button goes */
  | { type: 'gate-clear' }
  /** the ID is in the bag somewhere (rare) */
  | { type: 'dig' }
  /** the lanyard is on; `gate` when it answered the gate guard, `dug` after the bag search */
  | { type: 'id-on'; gate: boolean; dug: boolean }
  /** seen with the ID: a nod, a salute for a Model Student, a squint for a Gate Rebel */
  | { type: 'greet'; guard: GuardId; tier: ConductTier }
  /** a stealth guard starts to notice you */
  | { type: 'spotting'; guard: GuardId }
  /** his suspicion ran out: you ducked or left in time */
  | { type: 'escaped'; guard: GuardId }
  | { type: 'caught'; guard: GuardId }
  /** you clipped the ID on while he was looking */
  | { type: 'smoothed'; guard: GuardId }
  /** the horn put the parking guard on alert */
  | { type: 'alert'; guard: GuardId };

export interface WatchInput {
  dt: number;
  x: number;
  z: number;
  idWorn: boolean;
  tier: ConductTier;
  /** IST, 0..24 */
  hour: number;
  /** the player can walk: no window, no match, not seated */
  roaming: boolean;
}

export interface GuardState {
  spec: GuardSpec;
  pose: GuardPose;
  act: GuardAct;
  /** seconds into the act */
  actT: number;
  /** 0..1, stealth guards */
  suspicion: number;
  /** cone reach and opening right now */
  range: number;
  half: number;
  /** the player is inside his cone and in view */
  sees: boolean;
  /** his cone matters to the player right now (no ID, and he is on duty) */
  hunting: boolean;
  alert: boolean;
  /** turn the head (and the cone) towards the player */
  focus: boolean;
  /** over his head: nothing, a question mark, or an exclamation mark */
  mark: 'none' | 'q' | 'x';
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** How long each one-off act plays before he goes back to what he was doing */
const ACT_SECONDS: Partial<Record<GuardAct, number>> = { thumbs: 1.8, salute: 1.6, nod: 1.3, squint: 1.6, shake: 2.0, catch: 2.2, alert: 1.4, whistle: 0.9 };

export class GuardWatch {
  readonly guards: GuardState[];
  private clock = 0;
  /** each guard keeps his own time on the patrol, so stopping to look does not jump him along it later */
  private walkClock: number[];
  private gate: { phase: 'idle' | 'check' | 'dig'; t: number; unseen: number; sinceInside: number; greetUnseen: number } = { phase: 'idle', t: 0, unseen: 99, sinceInside: 99, greetUnseen: 99 };
  private stealth: Array<{ cooldown: number; spotted: boolean; greetUnseen: number; greetArmed: boolean; alertUntil: number }>;
  private roamTime = 0;
  /** the gate guard asks once per approach, and greets once per approach */
  private gateArmed = true;
  private greetArmed = true;

  constructor(specs: readonly GuardSpec[] = GUARDS) {
    this.guards = specs.map((spec) => ({
      spec,
      pose: guardPose(spec, 0),
      act: 'idle',
      actT: 0,
      suspicion: 0,
      range: spec.range,
      half: spec.half,
      sees: false,
      hunting: false,
      alert: false,
      focus: false,
      mark: 'none',
    }));
    this.walkClock = specs.map(() => 0);
    this.stealth = specs.map(() => ({ cooldown: 0, spotted: false, greetUnseen: 99, greetArmed: true, alertUntil: -99 }));
  }

  /** The gate guard is waiting for an answer */
  get checking(): boolean {
    return this.gate.phase === 'check';
  }

  get digging(): boolean {
    return this.gate.phase === 'dig';
  }

  /** Someone is looking at you for your ID right now: the action button offers to clip it on */
  get watched(): boolean {
    return this.checking || this.guards.some((g) => g.spec.id !== 'gate' && g.suspicion > 0.02 && g.hunting);
  }

  private play(g: GuardState, act: GuardAct): void {
    g.act = act;
    g.actT = 0;
  }

  /** The player clips the ID on. At the gate that is the answer to his question (now and then after a search of the bag) */
  comply(roll = Math.random()): WatchEvent[] {
    const events: WatchEvent[] = [];
    const gate = this.guards.find((g) => g.spec.id === 'gate');
    if (this.gate.phase === 'check' && gate) {
      if (roll < DIG_CHANCE) {
        this.gate.phase = 'dig';
        this.gate.t = 0;
        this.play(gate, 'dig');
        events.push({ type: 'dig' });
      } else {
        this.gate.phase = 'idle';
        this.gate.unseen = 0;
        this.gate.greetUnseen = 0;
        this.greetArmed = false;
        this.play(gate, 'thumbs');
        events.push({ type: 'id-on', gate: true, dug: false });
      }
      return events;
    }
    if (this.gate.phase === 'dig') return events; // already searching
    events.push({ type: 'id-on', gate: false, dug: false });
    this.guards.forEach((g, i) => {
      if (g.spec.id === 'gate' || g.suspicion <= 0.02) return;
      g.suspicion = 0;
      this.stealth[i].spotted = false;
      this.stealth[i].greetUnseen = 0;
      this.play(g, 'nod');
      events.push({ type: 'smoothed', guard: g.spec.id });
    });
    return events;
  }

  /** Prof. Bora's horn, honked again within a few seconds: the parking guard turns to the car */
  honkAlert(): WatchEvent[] {
    const i = this.guards.findIndex((g) => g.spec.id === 'parking');
    if (i < 0) return [];
    const was = this.clock < this.stealth[i].alertUntil;
    this.stealth[i].alertUntil = this.clock + ALERT_SECONDS;
    if (was) return [];
    this.play(this.guards[i], 'alert');
    return [{ type: 'alert', guard: 'parking' }];
  }

  /** Is any guard looking straight at this spot? (taking the ID off in front of one costs more) */
  seenBy(x: number, z: number): GuardId | null {
    for (const g of this.guards) {
      const { pose } = g;
      if (inCone(pose.x, pose.z, pose.look, g.range, g.half, x, z) && !hiddenFrom(g.spec, pose.x, pose.z, x, z)) return g.spec.id;
    }
    return null;
  }

  tick(input: WatchInput): WatchEvent[] {
    const dt = Math.min(Math.max(0, input.dt), 0.1);
    const events: WatchEvent[] = [];
    this.clock += dt;
    this.roamTime = input.roaming ? this.roamTime + dt : 0;
    const low = input.tier === 'low';
    this.guards.forEach((g, i) => {
      g.actT += dt;
      const limit = ACT_SECONDS[g.act];
      if (limit !== undefined && g.actT > limit) this.play(g, 'idle');
      if (g.spec.id === 'gate') this.tickGate(g, input, low, events);
      else this.tickStealth(g, i, input, low, dt, events);
    });
    return events;
  }

  private tickGate(g: GuardState, input: WatchInput, low: boolean, events: WatchEvent[]): void {
    const { spec } = g;
    const s = this.gate;
    const dt = Math.min(Math.max(0, input.dt), 0.1);
    guardPose(spec, this.clock, g.pose);
    g.range = spec.range * (low ? LOW_REACH : 1);
    g.half = spec.half * (low ? LOW_OPEN : 1);
    const { x, z } = input;
    const d = Math.hypot(x - g.pose.x, z - g.pose.z);
    const inside = z < GATE_LINE.inside;
    s.sinceInside = inside ? 0 : s.sinceInside + dt;
    const sees = input.roaming && inCone(g.pose.x, g.pose.z, g.pose.look, g.range, g.half, x, z);
    g.sees = sees;
    s.unseen = sees ? 0 : s.unseen + dt;
    s.greetUnseen = sees ? 0 : s.greetUnseen + dt;
    const outside = z > GATE_LINE.outside;

    if (s.phase === 'idle') {
      // Asks the way in: on the road side of the arch, in his cone, not just walked out, the camera settled, and asked nothing since you came
      if (!input.idWorn && sees && outside && s.sinceInside > 2.5 && this.roamTime > ARRIVAL_SETTLE && this.gateArmed) {
        s.phase = 'check';
        s.t = 0;
        this.gateArmed = false;
        this.play(g, 'whistle');
        events.push({ type: 'gate-check' });
      } else if (input.idWorn && sees && d < 7 && s.greetUnseen === 0 && this.greetArmed) {
        this.greetArmed = false;
        this.play(g, input.tier === 'high' ? 'salute' : low ? 'squint' : 'nod');
        events.push({ type: 'greet', guard: 'gate', tier: input.tier });
      }
    } else if (s.phase === 'check') {
      s.t += dt;
      if (inside && d < 12) {
        s.phase = 'idle';
        this.play(g, 'shake');
        events.push({ type: 'gate-skip' });
      } else if (inside) {
        // travelled by map: nobody walked past him
        s.phase = 'idle';
        this.play(g, 'idle');
        events.push({ type: 'gate-clear' });
      } else if (!input.roaming) {
        // a window opened: he waits, and so does the clock
        s.t -= dt;
      } else if (!sees && d > g.range + 1) {
        s.phase = 'idle';
        this.play(g, 'idle');
        events.push({ type: 'gate-clear' });
      } else if (s.t > GATE_GRACE) {
        s.t = 0;
        this.play(g, 'whistle');
        events.push({ type: 'gate-remind' });
      }
    } else if (s.phase === 'dig') {
      s.t += dt;
      if (s.t > DIG_SECONDS) {
        s.phase = 'idle';
        s.unseen = 0;
        s.greetUnseen = 0;
        this.play(g, 'thumbs');
        events.push({ type: 'id-on', gate: true, dug: true });
      }
    }
    // He asks again once you have been out of his sight for a while; he greets again the same way
    if (s.unseen > 2) this.gateArmed = true;
    if (s.greetUnseen > 4) this.greetArmed = true;

    g.hunting = !input.idWorn;
    g.alert = false;
    g.focus = s.phase !== 'idle' || ((g.act === 'shake' || g.act === 'nod' || g.act === 'salute' || g.act === 'squint') && d < 14) || (sees && d < 8);
    g.mark = s.phase === 'check' ? 'q' : g.act === 'shake' ? 'x' : 'none';
    if (g.act === 'idle' && s.phase === 'check' && s.t > 0.9) g.act = 'point';
    if (g.act === 'idle' && s.phase === 'dig') g.act = 'dig';
  }

  private tickStealth(g: GuardState, i: number, input: WatchInput, low: boolean, dt: number, events: WatchEvent[]): void {
    const { spec } = g;
    const st = this.stealth[i];
    const alert = this.clock < st.alertUntil;
    // He stops walking while he looks hard at someone, or acts something out
    const busy = g.suspicion > 0.25 || g.act === 'catch' || g.act === 'alert' || (g.act !== 'idle' && g.act !== 'track');
    if (!busy) this.walkClock[i] += dt;
    guardPose(spec, this.walkClock[i], g.pose);
    if (busy) g.pose.walk = 0;
    if (alert && spec.id === 'parking') {
      // Faces the car that honked, sweeping faster and wider
      const toCar = Math.atan2(PATTANI_CAR.x - g.pose.x, PATTANI_CAR.z - g.pose.z);
      g.pose.yaw = toCar;
      g.pose.look = toCar + Math.sin(this.clock * 1.6) * spec.sweep * 1.3;
    }
    const { x, z } = input;
    const dx = x - g.pose.x;
    const dz = z - g.pose.z;
    const d = Math.hypot(dx, dz);
    // Once he has noticed you, his eyes follow you
    if (g.suspicion > 0.12 || g.act === 'catch') {
      const to = Math.atan2(dx, dz);
      g.pose.look = to;
      if (g.pose.walk === 0) g.pose.yaw = g.pose.yaw + wrap(to - g.pose.yaw) * 0.6;
    }
    g.range = spec.range * (alert ? ALERT_REACH : 1) * (low ? LOW_REACH : 1);
    g.half = spec.half * (alert ? ALERT_OPEN : 1) * (low ? LOW_OPEN : 1);
    const onDuty = spec.id !== 'ground' || inClassHours(input.hour) || alert;
    const hunting = onDuty && !input.idWorn;
    g.hunting = hunting;
    g.alert = alert;
    const sees = input.roaming && inCone(g.pose.x, g.pose.z, g.pose.look, g.range, g.half, x, z) && !hiddenFrom(spec, g.pose.x, g.pose.z, x, z);
    g.sees = sees;
    st.cooldown = Math.max(0, st.cooldown - dt);
    st.greetUnseen = sees ? 0 : st.greetUnseen + dt;

    if (hunting && sees && st.cooldown === 0) {
      const rate = (alert ? 1.8 : 1) / (spec.catchSeconds * (0.55 + 0.9 * (d / g.range)));
      g.suspicion = Math.min(1, g.suspicion + dt * rate);
      if (!st.spotted && g.suspicion > 0.02) {
        st.spotted = true;
        this.play(g, 'track');
        events.push({ type: 'spotting', guard: spec.id });
      }
      if (g.suspicion >= 1) {
        g.suspicion = 0;
        st.spotted = false;
        st.cooldown = CAUGHT_COOLDOWN;
        this.play(g, 'catch');
        events.push({ type: 'caught', guard: spec.id });
      }
    } else if (g.suspicion > 0) {
      g.suspicion = Math.max(0, g.suspicion - dt * 0.45);
      if (g.suspicion === 0 && st.spotted) {
        st.spotted = false;
        if (g.act === 'track') this.play(g, 'idle');
        events.push({ type: 'escaped', guard: spec.id });
      }
    }
    if (input.idWorn && sees && d < 9 && st.cooldown === 0 && g.act === 'idle' && st.greetArmed) {
      st.greetArmed = false;
      this.play(g, input.tier === 'high' ? 'salute' : low ? 'squint' : 'nod');
      events.push({ type: 'greet', guard: spec.id, tier: input.tier });
    }
    if (st.greetUnseen > 6) st.greetArmed = true;
    g.focus = g.suspicion > 0.05 || g.act === 'catch' || ((g.act === 'nod' || g.act === 'salute' || g.act === 'squint') && d < 14);
    g.mark = g.act === 'catch' || (alert && g.act === 'alert') ? 'x' : g.suspicion > 0.05 ? 'q' : 'none';
  }
}
