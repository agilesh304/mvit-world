import { createStore, type Store } from '../activities/store';
import type { DuelLink, LinkStatus } from '../duel/duelLink';
import type { LiveCard } from '../presence/crowd';
import { duelSeed } from '../duel/wire';
import type { Pose } from './classroomLayout';
import {
  DUEL_DODGE,
  DUEL_KINDS,
  DUEL_LANES,
  DUEL_PHASES,
  DUEL_POSES,
  bodyAt,
  clockLeft,
  dodgerOf,
  duelPose,
  duelResult,
  duelThrow,
  newDuelDodge,
  stepDuel,
  throwBlock,
  throwerOf,
  type DuelDodge,
  type DuelEvent,
  type DuelPhase,
  type DuelResult,
  type DuelSide,
  type DuelThrow,
  type Side,
  type ThrowWhy,
} from './duelDodge';
import type { Lane, ThrowKind } from './rules';

/**
 * A 1v1 Last Bench Dodge across the direct duel link (duel/duelLink.ts: phone to phone, no campus room in between, so a match costs the
 * Cloudflare room nothing). Only numbers cross it:
 *
 *   guest -> host  `{ t: 'P', p, a }`  the guest dodger's pose (index) from host-clock moment `a`
 *                  `{ t: 'T', k, l, w }` the guest thrower's throw: kind, lane (indices), power 0..1
 *   host -> guest  `{ t: 'S', v, d, th, p }` ten times a second: the clock and phase, both sides' tallies, the throws, the dodger's poses
 *
 * The inviter (host, side 0) runs the duel (duelDodge.ts): the clock, every landing, the swap. The guest mirrors it, its clock eased to the
 * host's, and answers its own dodges on its own screen at once (the host still judges them). Anything else, or out of range, is dropped.
 *
 * Leaving: the link's own `bye` (DUEL_LEAVE) goes out on leaving, on `pagehide` and when the session ends; the other screen shows
 * "<Name> left the duel" and goes back to campus after 6 s. Never a bot.
 */
export type DodgeMsg =
  | { t: 'P'; p: Pose; a: number }
  | { t: 'T'; k: ThrowKind; l: Lane; w: number }
  | { t: 'S'; snap: DuelSnap };

export interface DuelSnap {
  time: number;
  phase: DuelPhase;
  half: Side;
  lives: number;
  x: number;
  busyUntil: number;
  lastImpact: number;
  phaseAt: number;
  halfAt: number;
  endedBy: 'time' | 'out' | null;
  /** the knockout under way, or -1 */
  outAt: number;
  sides: [DuelSide, DuelSide];
  throws: DuelThrow[];
  poses: Array<{ at: number; pose: Pose }>;
}

const STATES = ['coming', 'dodged', 'hit', 'blocked'] as const;
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const T_MAX = 600;

/** The host's snapshot as it goes on the wire: arrays of numbers */
export function packSnap(s: DuelDodge): unknown {
  const side = (d: DuelSide) => [d.dodges, d.hits, d.close, d.lost, d.survived ? 1 : 0];
  const recent = s.throws.filter((t) => t.state === 'coming' || s.time - t.impact < 1.5).slice(-8);
  return {
    t: 'S',
    v: [r3(s.time), DUEL_PHASES.indexOf(s.phase), s.half, s.lives, r3(s.x), r3(s.busyUntil), Number.isFinite(s.lastImpact) ? r3(s.lastImpact) : -1, r3(s.phaseAt), r3(s.halfAt), s.endedBy === 'time' ? 1 : s.endedBy === 'out' ? 2 : 0, s.outAt >= 0 ? r3(s.outAt) : -1],
    d: [...side(s.sides[0]), ...side(s.sides[1])],
    th: recent.map((t) => [t.id, DUEL_KINDS.indexOf(t.kind), DUEL_LANES.indexOf(t.lane), r3(t.from), r3(t.warn), r3(t.release), r3(t.impact), STATES.indexOf(t.state), t.auto ? 1 : 0, t.close ? 1 : 0]),
    p: s.poses.slice(-4).flatMap((p) => [r3(p.at), DUEL_POSES.indexOf(p.pose)]),
  };
}
const r3 = (n: number) => Math.round(n * 1000) / 1000;

function readSide(d: unknown[], o: number): DuelSide | null {
  const [dodges, hits, close, lost, survived] = d.slice(o, o + 5);
  if (!int(dodges, 0, 999) || !int(hits, 0, 999) || !int(close, 0, 999) || !int(lost, 0, 99) || !int(survived, 0, 1)) return null;
  return { dodges, hits, close, lost, survived: survived === 1 };
}

/** A message off the link, or null: numbers only, every one in range */
export function readDodgeMsg(raw: unknown): DodgeMsg | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return null;
  if (r.t === 'P') return int(r.p, 0, 3) && num(r.a, 0, T_MAX) ? { t: 'P', p: DUEL_POSES[r.p], a: r.a } : null;
  if (r.t === 'T') return int(r.k, 0, 2) && int(r.l, 0, 2) && num(r.w, 0, 1) ? { t: 'T', k: DUEL_KINDS[r.k], l: DUEL_LANES[r.l], w: r.w } : null;
  if (r.t !== 'S' || !Array.isArray(r.v) || r.v.length !== 11 || !Array.isArray(r.d) || r.d.length !== 10 || !Array.isArray(r.th) || r.th.length > 8 || !Array.isArray(r.p) || r.p.length > 8 || r.p.length % 2) return null;
  const [time, phase, half, lives, x, busyUntil, lastImpact, phaseAt, halfAt, ended, outAt] = r.v;
  if (!num(time, 0, T_MAX) || !int(phase, 0, 3) || !int(half, 0, 1) || !int(lives, 0, DUEL_DODGE.lives) || !num(x, -10, 10) || !num(busyUntil, 0, T_MAX) || !num(lastImpact, -1, T_MAX) || !num(phaseAt, 0, T_MAX) || !num(halfAt, 0, T_MAX) || !int(ended, 0, 2) || !num(outAt, -1, T_MAX)) return null;
  const a = readSide(r.d, 0);
  const b = readSide(r.d, 5);
  if (!a || !b) return null;
  const throws: DuelThrow[] = [];
  for (const row of r.th) {
    if (!Array.isArray(row) || row.length !== 10) return null;
    const [id, k, l, from, warn, release, impact, st, auto, close] = row;
    if (!int(id, 1, 1e6) || !int(k, 0, 2) || !int(l, 0, 2) || !num(from, -10, 10) || !num(warn, 0, T_MAX) || !num(release, warn, T_MAX) || !num(impact, release, T_MAX) || !int(st, 0, 3) || !int(auto, 0, 1) || !int(close, 0, 1)) return null;
    throws.push({ id, lecturer: 0, kind: DUEL_KINDS[k], lane: DUEL_LANES[l], from, warn, release, impact, state: STATES[st], auto: auto === 1, ...(close ? { close: true } : {}) });
  }
  const poses: Array<{ at: number; pose: Pose }> = [];
  for (let i = 0; i < r.p.length; i += 2) {
    const [at, p] = [r.p[i], r.p[i + 1]];
    if (!num(at, 0, T_MAX) || !int(p, 0, 3)) return null;
    poses.push({ at, pose: DUEL_POSES[p] });
  }
  return {
    t: 'S',
    snap: { time, phase: DUEL_PHASES[phase], half: half as Side, lives, x, busyUntil, lastImpact: lastImpact < 0 ? -Infinity : lastImpact, phaseAt, halfAt, endedBy: ended === 1 ? 'time' : ended === 2 ? 'out' : null, outAt: outAt < 0 ? -1 : outAt, sides: [a, b], throws, poses: poses.length ? poses : [{ at: 0, pose: 'up' }] },
  };
}

/** What the HUD shows, changed only when something it shows changes */
export interface DuelHud {
  link: LinkStatus;
  /** 'wait': the link is open, the host's first word not yet here */
  phase: DuelPhase | 'wait';
  half: Side;
  me: Side;
  names: [string, string];
  clock: number;
  lives: number;
  sides: [DuelSide, DuelSide];
  result: DuelResult | null;
  /** the other player left mid-duel: their name, and when (back to campus after DUEL_LEFT_MS) */
  left: { name: string; at: number } | null;
  /** the link never opened in time */
  noShow: boolean;
  /** this screen's last throw was refused, and why (cleared by the next good one) */
  refused: ThrowWhy | null;
  /** the lecturer's arm is free for the next throw */
  ready: boolean;
  /** hits seen so far (on both screens: the host's own landings, the guest's from the host's word), and the lives left after the last */
  hits: number;
  hitLives: number;
  /** the knockout is playing (DUEL_DODGE.outHold) */
  out: boolean;
}

/** The duel ends this long after "<Name> left the duel", and the result card goes back by itself after RESULT_BACK_MS */
export const DUEL_LEFT_MS = 6000;
export const RESULT_BACK_MS = 12000;
/** How often the host says where things are */
export const SNAP_MS = 100;

export interface DodgeDuelSetup {
  room: string;
  role: 'host' | 'guest';
  /** side 0 (the one who invited) first */
  names: [string, string];
  colours: [string, string];
  /** what the other one looks like, off their campus card (the girl and the neutral character are drawn as themselves at the bench) */
  rival?: Pick<LiveCard, 'style' | 'look' | 'wear'>;
}

export interface DodgeDuel {
  setup: DodgeDuelSetup;
  me: Side;
  /** the duel: the host's own, or the guest's mirror of the host's */
  state: DuelDodge;
  hud: Store<DuelHud>;
  /** one frame: `want` is the pose this player holds; returns what happened for the sounds */
  frame(dt: number, want: Pose): DuelEvent[];
  /** the body to draw at the bench now: this player's own when they dodge (at once), else as the host says */
  body(): { from: Pose; to: Pose; k: number; at: number };
  throwNow(kind: ThrowKind, lane: Lane, power: number): ThrowWhy | null;
  /** DUEL_LEAVE: the bye, then the link closes */
  close(): void;
}

export function createDodgeDuel(setup: DodgeDuelSetup, link: DuelLink, now: () => number = Date.now): DodgeDuel {
  const me: Side = setup.role === 'host' ? 0 : 1;
  const host = me === 0;
  const s = newDuelDodge(duelSeed(setup.room));
  /** the guest's own poses, for its own body on its own screen (the host gets them stamped) */
  let mine: Array<{ at: number; pose: Pose }> = [{ at: 0, pose: 'up' }];
  let heard = false;
  let opened = link.status.get() === 'open';
  let snapGap = 0;
  let sentPose: Pose = 'up';
  const seen = new Map<number, DuelThrow['state']>();
  const hud = createStore<DuelHud>({
    link: link.status.get(),
    phase: 'wait',
    half: 0,
    me,
    names: setup.names,
    clock: DUEL_DODGE.intro,
    lives: DUEL_DODGE.lives,
    sides: s.sides,
    result: null,
    left: null,
    noShow: false,
    refused: null,
    ready: true,
    hits: 0,
    hitLives: DUEL_DODGE.lives,
    out: false,
  });
  const rival = setup.names[host ? 1 : 0];
  const ev: DuelEvent[] = [];

  const publish = (patch: Partial<DuelHud>) => {
    const was = hud.get();
    const nextHud = { ...was, ...patch };
    if ((Object.keys(nextHud) as Array<keyof DuelHud>).every((k) => was[k] === nextHud[k])) return;
    hud.set(nextHud);
  };
  const tallies = () => {
    const was = hud.get().sides;
    const same = (a: DuelSide, b: DuelSide) => a.dodges === b.dodges && a.hits === b.hits && a.close === b.close && a.lost === b.lost && a.survived === b.survived;
    return same(was[0], s.sides[0]) && same(was[1], s.sides[1]) ? was : ([{ ...s.sides[0] }, { ...s.sides[1] }] as [DuelSide, DuelSide]);
  };

  const offStatus = link.status.subscribe(() => {
    const st = link.status.get();
    if (st === 'open') opened = true;
    if (st === 'closed') {
      const over = s.phase === 'over' && (host || heard);
      if (!opened) publish({ link: st, noShow: true });
      else if (!over && !hud.get().left) publish({ link: st, left: { name: rival, at: now() } });
      else publish({ link: st });
    } else publish({ link: st });
  });
  const pagehide = () => link.close();
  if (typeof window !== 'undefined') window.addEventListener?.('pagehide', pagehide);

  link.onMessage = (raw) => {
    const m = readDodgeMsg(raw);
    if (!m) return;
    if (host) {
      if (m.t === 'P') duelPose(s, 1, m.p, m.a);
      else if (m.t === 'T') {
        const t = duelThrow(s, 1, m.k, m.l, m.w);
        if (t) ev.push({ type: 'throw', throw: t });
      }
      return;
    }
    if (m.t !== 'S') return;
    const n = m.snap;
    const was = s.phase;
    const wasHalf = s.half;
    // the clock: eased toward the host's (a jump when far off), never backwards by much
    if (!heard || Math.abs(n.time - s.time) > 0.5) s.time = n.time;
    else s.time += (n.time - s.time) * 0.3;
    heard = true;
    Object.assign(s, { phase: n.phase, half: n.half, lives: n.lives, x: n.x, busyUntil: n.busyUntil, lastImpact: n.lastImpact, phaseAt: n.phaseAt, halfAt: n.halfAt, endedBy: n.endedBy, outAt: n.outAt, sides: n.sides, poses: n.poses });
    if (n.half !== wasHalf) mine = [{ at: n.halfAt, pose: 'up' }];
    // the throws: new ones show, landings play their sound once
    const keep = new Map(s.throws.map((t) => [t.id, t]));
    s.throws = n.throws.map((t) => {
      const old = keep.get(t.id);
      return old ? Object.assign(old, t) : t;
    });
    for (const t of s.throws) {
      const before = seen.get(t.id);
      if (before === undefined && t.state === 'coming') ev.push({ type: 'throw', throw: t });
      if (before !== t.state && (before === undefined || before === 'coming')) {
        if (t.state === 'dodged') ev.push({ type: 'dodge', throw: t, close: !!t.close });
        else if (t.state === 'hit') ev.push({ type: 'hit', throw: t, lives: n.lives });
      }
      seen.set(t.id, t.state);
    }
    if (seen.size > 64) for (const id of [...seen.keys()].slice(0, seen.size - 48)) seen.delete(id);
    if (n.phase !== was || n.half !== wasHalf) ev.push({ type: 'phase', phase: n.phase, half: n.half });
  };

  const dodging = () => dodgerOf(s.half) === me;

  return {
    setup,
    me,
    state: s,
    hud,
    frame(dt, want) {
      const out: DuelEvent[] = ev.splice(0);
      const open = link.status.get() === 'open';
      const live = open && (host || heard) && !hud.get().left;
      if (live && dt > 0) {
        if (host) {
          if (dodging()) duelPose(s, 0, want);
          out.push(...stepDuel(s, dt));
          snapGap += dt * 1000;
          if (snapGap >= SNAP_MS) {
            snapGap = 0;
            link.send(packSnap(s));
          }
        } else {
          if (s.phase !== 'over') s.time += Math.min(dt, 0.25);
          // the guest's own dodges show at once and go to the host stamped with its clock
          if (dodging() && (s.phase === 'play' || s.phase === 'intro') && want !== mine[mine.length - 1].pose) {
            mine.push({ at: s.time, pose: want });
            if (mine.length > 32) mine.splice(0, mine.length - 32);
          }
          const last = mine[mine.length - 1].pose;
          if (dodging() && last !== sentPose) {
            sentPose = last;
            link.send({ t: 'P', p: DUEL_POSES.indexOf(last), a: r3(mine[mine.length - 1].at) });
          }
        }
      }
      for (const e of out) if (e.type === 'phase' && e.phase === 'play' && e.half === 1) mine = [{ at: s.time, pose: 'up' }];
      const struck = out.filter((e): e is Extract<DuelEvent, { type: 'hit' }> => e.type === 'hit');
      if (struck.length) publish({ hits: hud.get().hits + struck.length, hitLives: struck[struck.length - 1].lives });
      publish({
        phase: host || heard ? s.phase : 'wait',
        half: s.half,
        clock: Math.ceil(clockLeft(s)),
        lives: s.lives,
        sides: tallies(),
        result: s.phase === 'over' ? (hud.get().result ?? duelResult(s.sides)) : null,
        ready: s.phase === 'play' && throwerOf(s.half) === me && s.time >= s.busyUntil && s.outAt < 0,
        out: s.outAt >= 0 && s.phase === 'play',
      });
      return out;
    },
    body() {
      if (!host && dodging()) return bodyAt(mine, s.time);
      return bodyAt(s.poses, s.time);
    },
    throwNow(kind, lane, power) {
      const why = throwBlock(s, me, kind, power);
      publish({ refused: why });
      if (why) return why;
      if (host) {
        const t = duelThrow(s, 0, kind, lane, power);
        if (t) ev.push({ type: 'throw', throw: t });
      } else {
        link.send({ t: 'T', k: DUEL_KINDS.indexOf(kind), l: DUEL_LANES.indexOf(lane), w: r3(Math.min(1, Math.max(0, power))) });
        s.busyUntil = s.time + DUEL_DODGE.windup + DUEL_DODGE.recover; // the button rests until the host's word
      }
      return null;
    },
    close() {
      offStatus();
      if (typeof window !== 'undefined') window.removeEventListener?.('pagehide', pagehide);
      link.close();
    },
  };
}

/** Seconds left on the way back (6 after a leave, 12 after the result): 0 means go now */
export const backIn = (from: number, ms: number, t: number): number => Math.max(0, Math.ceil((from + ms - t) / 1000));
