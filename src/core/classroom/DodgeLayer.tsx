import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CINE, cineStage } from '../../teaser/cine';
import { useStore } from '../activities/store';
import { sfx } from '../audio/sfx';
import { HeroCrowd, type HeroDress } from '../characters/heroCrowd';
import { heroEnabled } from '../characters/heroRig';
import type { FigureCrowd, FigureDress } from '../avatar/crowd';
import { figureKit, wantFigures } from '../avatar/kit';
import { myFigures, myStyle } from '../avatar/myFigure';
import type { FigurePose } from '../avatar/rig';
import { figureOf, isFigure, specOf, topOf } from '../data/figure';
import { SEATED_LIFT, type AvatarStyle } from '../characters/avatarMesh';
import { playerLookNow } from '../characters/heroLook';
import { playerWear, santaHat } from '../presence/flair';
import { setOwnFloor, type ClassroomGeometry } from './buildClassroom';
import { BENCH, HEAD, LECTURER_WALK, PODIUM, TUMBLE, toWorld, type Pose, type V3 } from './classroomLayout';
import { classKnock, classPose, classThrower, classView, dodgeActs, dodgeHud, dodgeInput, DODGE_IDLE, releaseDodgeInput, type DodgeHud } from './classroomState';
import { DodgeFx, FX_COLOURS } from './dodgeFx';
import { LECTURER_COUNT, createLecturer, poseLecturer, type LecturerAct, type LecturerRig } from './lecturerRig';
import { COVER, DODGE, LECTURER_DOOR, newDodge, perfectWant, stepDodge, throwAt, targetOf, type DodgeEvent, type DodgeState, type Throw } from './rules';
import { loadDodgeBest, saveDodgeBest } from './dodgeBest';
import { dodgerOf, duelView, throwerOf, walkLecturer, type DuelEvent } from './duelDodge';
import type { DodgeDuel } from './dodgeDuelNet';

/**
 * Last Bench Dodge in the room (core/classroom/rules.ts drawn): the lecturers on the podium (one rig call each), the player as the hero
 * at the back bench (one clone of the hero, sat on the bench that tumbles), and every throw, telegraph, puff and the notebook in one
 * instanced call (dodgeFx.ts). The run lives in `memory.dodge` (a Canvas remount keeps it). Before a run, and in the hub and board views,
 * the first lecturer writes on the chalkboard.
 *
 * The knockout: a hit slows the game to a fraction (`SLOW`), the bench tips over backwards with the hero on it (the floor's patch under it
 * goes bare, then shows the fallen bench's shadow: setOwnFloor), the camera cuts to the aisle (`classKnock`), and the scorecard follows.
 */
export const SLOW = { scale: 0.3, seconds: 1.5, card: 2.1 } as const;
/** The telegraph's dots fade out this close to the lens, metres (the arc's end is on the player, right in front of it) */
const NEAR_DOTS = 0.9;
/** The hero's lean and duck, radians: the roll out to a side (the head lands on HEAD.left/right) and the bend onto the desk */
const LEAN = { side: 0.52, duck: 0.82 } as const;
/**
 * A duel's hit and knockout, the same on both screens (the guest's from the host's word). A hit: the hero snaps back and jolts aside
 * (`HIT.recoil`, `HIT.jolt`, gone in `HIT.seconds`), red chalk bursts at the head. The third: the solo knockout's tumble, its time slowed
 * by `DUEL_SLOW` (the duel's clock is shared, so the room slows the fall itself), within DUEL_DODGE.outHold
 */
export const HIT = { recoil: 0.5, jolt: 0.22, seconds: 0.6, decay: 6 } as const;
export const DUEL_SLOW = 0.45;
/** How far a hit's flinch has come at `t` seconds after it: 1 at once, eased out to 0 by HIT.seconds */
export const flinchAt = (t: number): number => (t < 0 || t >= HIT.seconds ? 0 : Math.exp(-t * HIT.decay) * (1 - t / HIT.seconds));

interface Memory {
  dodge?: DodgeState | null;
}
interface Flight {
  /** the throw's end: where it stopped and when (after the landing it flies on, bounces off the cover or drops) */
  end: number;
  stop?: V3;
  fall?: { at: V3; t0: number; v: V3 };
}
interface Puff {
  at: V3;
  t0: number;
  big: boolean;
  colour?: string;
}

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _n = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _zero = new THREE.Vector3();
const _p: [number, number, number] = [0, 0, 0];
const ORIGIN = new THREE.Matrix4().makeTranslation(...toWorld([0, 0, 0]));
const smooth = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The pose the keys or thumbs ask for: duck over a lean, the last side pressed when both are held */
export function wantedPose(): Pose {
  if (dodgeInput.duck) return 'duck';
  if (dodgeInput.left && dodgeInput.right) return dodgeInput.side;
  if (dodgeInput.left) return 'left';
  if (dodgeInput.right) return 'right';
  return 'up';
}

export function DodgeLayer({ geometry, memory, shirt, lanyard, bot, duel = null }: { geometry: ClassroomGeometry; memory: Memory; shirt: string; lanyard: boolean; bot: boolean; duel?: DodgeDuel | null }) {
  const view = useStore(classView);
  // made in an effect and disposed in its cleanup, so React's development double run (StrictMode) builds a fresh set, never a cleared one
  const [parts, setParts] = useState<Parts | null>(null);
  useEffect(() => {
    const p = makeParts();
    setParts(p);
    return () => {
      p.lecturers.forEach((l) => l.dispose());
      p.fx.dispose();
      p.crowd.dispose();
      p.figures?.dispose();
      p.group.clear();
    };
  }, []);
  const own = useRef<THREE.Mesh | null>(null);
  const run = useRef({ yaw: [Math.PI, Math.PI, Math.PI], stride: [0, 0, 0], flights: new Map<number, Flight>(), puffs: [] as Puff[], knock: -1, real: 0, landed: false, carded: false, hud: { ...DODGE_IDLE } as DodgeHud, best: 0, runs: 0, lean: 0, bend: 0, duelView: null as DodgeState | null, released: new Set<number>(), hitAt: -1, duelOut: false });


  /** A new run: the bench back up, the floor's shadow back under it, the camera back over the shoulder */
  const start = () => {
    const r = run.current;
    memory.dodge = newDodge((Date.now() ^ (r.runs * 2654435761)) >>> 0);
    r.flights.clear();
    r.puffs = [];
    r.knock = -1;
    r.landed = false;
    r.carded = false;
    r.best = loadDodgeBest();
    r.runs++;
    setOwnFloor(geometry, 'up');
    classKnock.set(false);
    classPose.set('up');
    publish({ ...DODGE_IDLE, phase: 'play', best: r.best, run: r.runs });
  };
  const publish = (h: DodgeHud) => {
    const r = run.current;
    const was = r.hud;
    if (Object.keys(h).every((k) => was[k as keyof DodgeHud] === h[k as keyof DodgeHud])) return;
    r.hud = h;
    dodgeHud.set(h);
  };
  dodgeActs.retry = () => {
    if (classView.get() === 'bench' && !duel) start();
  };

  // the run starts at the bench and ends when the player leaves it; everything goes back as it was
  useEffect(() => {
    if (view === 'bench' && duel) {
      // a 1v1 duel plays at the bench with no run of its own: the duel (dodgeDuelNet.ts) is the run
      memory.dodge = null;
      publish({ ...DODGE_IDLE, run: run.current.runs });
    } else if (view === 'bench') {
      if (!memory.dodge || memory.dodge.phase === 'out') start();
      else publish({ ...run.current.hud, phase: 'play' });
    } else {
      memory.dodge = null;
      releaseDodgeInput();
      setOwnFloor(geometry, 'up');
      classKnock.set(false);
      classPose.set('up');
      publish({ ...DODGE_IDLE, run: run.current.runs });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(
    () => () => {
      memory.dodge = null;
      releaseDodgeInput();
      setOwnFloor(geometry, 'up');
      classKnock.set(false);
      classThrower.set(false);
      dodgeHud.set(DODGE_IDLE);
    },
    [geometry, memory]
  );

  // the keys: A/D or the arrows lean (held), S or Down ducks (held), Space raises the notebook, R or Enter plays again after a knockout
  useEffect(() => {
    const set = (e: KeyboardEvent, on: boolean) => {
      if (classView.get() !== 'bench') return false;
      const k = e.code;
      if (k === 'KeyA' || k === 'ArrowLeft') {
        dodgeInput.left = on;
        if (on) dodgeInput.side = 'left';
      } else if (k === 'KeyD' || k === 'ArrowRight') {
        dodgeInput.right = on;
        if (on) dodgeInput.side = 'right';
      } else if (k === 'KeyS' || k === 'ArrowDown') dodgeInput.duck = on;
      else if (k === 'Space' || k === 'KeyW' || k === 'ArrowUp') {
        if (on && !e.repeat) dodgeInput.cover++;
      } else if ((k === 'KeyR' || k === 'Enter') && on && !e.repeat && dodgeHud.get().phase === 'card') dodgeActs.retry();
      else return false;
      return true;
    };
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
      if (set(e, true)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => void set(e, false);
    const blur = () => releaseDodgeInput();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  const coverSeen = useRef(0);

  useFrame(({ camera }, delta) => {
    if (!parts) return;
    const r = run.current;
    const dt = Math.min(0.1, Number.isFinite(delta) ? delta : 0);
    // a duel: the host's (or the mirrored) duel drawn as a run, one lecturer throwing what the thrower picked
    let s = memory.dodge ?? null;
    let duelEvents: DuelEvent[] = [];
    if (duel) {
      duelEvents = duel.frame(dt, wantedPose());
      s = r.duelView = duelView(duel.state, r.duelView, duel.body());
      walkLecturer(s, dt);
      const p = dodgerOf(duel.state.half) === duel.me ? s.body.to : 'up';
      if (classPose.get() !== p) classPose.set(p);
      const throwing = throwerOf(duel.state.half) === duel.me;
      if (classThrower.get() !== throwing) classThrower.set(throwing);
      // the knockout begins (the bench's floor patch goes bare; both screens' cameras go to the aisle, as in a solo run, where the whole fall
      // shows: from the lecturer's side the bench tips away behind the desk) and, at the next half, ends: the bench back up, the cameras back
      const knocked = s.phase === 'out';
      if (knocked !== r.duelOut) {
        r.duelOut = knocked;
        r.landed = false;
        setOwnFloor(geometry, knocked ? 'bare' : 'up');
        classKnock.set(knocked);
        if (knocked) releaseDodgeInput();
      }
    }
    r.real += dt;
    const fx = parts.fx;
    fx.begin();

    // ---- the run
    let events: DodgeEvent[] = [];
    let scale = 1;
    if (s && duel) {
      for (const e of duelEvents) reactDuel(e, s);
      for (const t of s.throws)
        if (t.release <= s.time && !r.released.has(t.id)) {
          r.released.add(t.id);
          if (s.time - t.release < 0.3) sfx.lob();
        }
      if (r.released.size > 64) r.released = new Set([...r.released].slice(-32));
    } else if (s) {
      if (r.knock >= 0) {
        r.knock += dt;
        scale = r.knock < SLOW.seconds ? SLOW.scale : 1;
      }
      const cover = dodgeInput.cover !== coverSeen.current;
      coverSeen.current = dodgeInput.cover;
      const want = bot ? (cineStage.caught ? 'up' : botWant(s)) : wantedPose();
      events = stepDodge(s, { want, cover }, dt * scale);
      for (const e of events) react(e, s);
      if (s.phase === 'play' && classPose.get() !== s.body.to) classPose.set(s.body.to);
      if (s.phase === 'out' && !r.carded && r.knock >= SLOW.card) {
        r.carded = true;
        publish({ ...r.hud, phase: 'card' });
      }
      if (s.phase !== 'out' || !r.carded)
        publish({
          ...r.hud,
          phase: s.phase === 'out' ? (r.carded ? 'card' : 'out') : 'play',
          score: s.score,
          close: s.close,
          wave: s.wave,
          unlocked: s.cover.unlocked,
          charges: s.cover.charges,
          cover: s.time < s.cover.until,
          blocks: s.cover.blocks,
        });
    }
    const time = s ? s.time : r.real;
    if (CINE) cineStage.dodge = s && filmed(s);

    // ---- the lecturers
    parts.lecturers.forEach((rig, i) => {
      const l = s?.lecturers[i];
      const shown = s ? time >= l!.enterAt : i === 0;
      rig.mesh.visible = shown;
      if (!shown) return;
      const x = l ? l.x : LECTURER_WALK.x0 + 1.2;
      const entering = !!l && !l.on;
      // in through the door, then onto the line in front of the board
      const z = entering ? LECTURER_DOOR[2] + (LECTURER_WALK.z - LECTURER_DOOR[2]) * smooth((x - LECTURER_DOOR[0]) / 1.4) : LECTURER_WALK.z;
      const th = l && l.throwing >= 0 ? s!.throws.find((t) => t.id === l.throwing) : undefined;
      const lastThrow = s?.throws.filter((t) => t.lecturer === i && t.release <= time).reduce<Throw | undefined>((a, t) => (!a || t.release > a.release ? t : a), undefined);
      let act: LecturerAct = 'write';
      let k = 0;
      let holds: 'chalk' | 'duster' | null = null;
      let lob = false;
      let yawTo = Math.PI;
      if (th && time < th.release) {
        act = 'windup';
        k = (time - th.warn) / Math.max(0.05, th.release - th.warn);
        holds = th.kind === 'duster' ? 'duster' : 'chalk';
        lob = th.kind === 'lob';
        yawTo = aimYaw(x, z, th);
      } else if (lastThrow && time - lastThrow.release < 0.5) {
        act = 'throw';
        k = (time - lastThrow.release) / 0.5;
        lob = lastThrow.kind === 'lob';
        yawTo = aimYaw(x, z, lastThrow);
      } else if (l && (Math.abs(l.to - l.x) > 0.04 || entering)) {
        act = entering ? 'enter' : 'walk';
        yawTo = l.to > l.x ? Math.PI / 2 : -Math.PI / 2;
      }
      const out = !!s && s.phase === 'out';
      if (out) {
        // the knockout: they stop and turn round to look, arms down
        act = 'walk';
        yawTo = 0;
        holds = null;
      }
      if ((act === 'walk' || act === 'enter') && !out) r.stride[i] += dt * DODGE.walk * 5.2;
      r.yaw[i] += wrap(yawTo - r.yaw[i]) * Math.min(1, dt * (act === 'windup' ? 14 : 8));
      const at = toWorld([x, PODIUM.h, z]);
      poseLecturer(rig, { x: at[0], y: at[1], z: at[2], yaw: r.yaw[i], act, k, holds, lob, stride: out ? 0 : r.stride[i], time, mark: act === 'windup' });
      // a soft shadow at the feet: the room has no shadow pass
      fx.add(_v.set(at[0], at[1] + 0.004, at[2]), [0.62, 0.001, 0.48], FX_COLOURS.shadow, -0.42);
    });

    // ---- throws: the telegraph through the wind-up, the flight, and what happens after the landing
    if (s) {
      for (const t of s.throws) {
        if (time < t.warn) continue;
        const colour = FX_COLOURS[t.kind];
        const flight = Math.max(0.05, t.impact - t.release);
        if (t.state === 'coming' && time < t.impact) {
          // the arc: dotted from the hand to the landing, filling in through the wind-up; after the release, the dots ahead of the piece only
          const wind = Math.min(1, (time - t.warn) / Math.max(0.05, t.release - t.warn));
          const u = time < t.release ? 0 : (time - t.release) / flight;
          const N = 13;
          for (let d = 1; d <= N; d++) {
            const du = d / N;
            if (du < u) continue;
            throwAt(t, du, _p);
            const lit = du <= wind;
            // the arc ends on the player, a metre from the lens: its dots shrink away as they come near it and are gone inside NEAR_DOTS
            // (the piece itself still flies at the face)
            _v.set(...toWorld(_p));
            const near = (_v.distanceTo(camera.position) - NEAR_DOTS) / NEAR_DOTS;
            if (near <= 0) continue;
            const size = 0.046 * (d === N ? 2.1 : 1) * Math.min(1, near);
            fx.add(_v, [size, size, size], colour, lit ? 0.95 : 0.32, [time * 3, time * 2, 0]);
          }
          if (time >= t.release) drawPiece(fx, t, u, time);
        } else if (t.state !== 'coming') {
          afterLanding(fx, r.flights, r.puffs, t, time, flight);
        }
      }
      // the Notebook Cover: up in front of the face, between the head and the board
      if (time < s.cover.until) {
        const h = headAt(s);
        const lift = smooth((time - (s.cover.until - COVER.up)) / 0.08);
        fx.add(_v.set(...toWorld([h[0], h[1] - 0.12 + 0.1 * lift, h[2] - 0.19])), [0.25, 0.32, 0.016], FX_COLOURS.notebook, 1, [0.12, 0, 0]);
        fx.add(_v.set(...toWorld([h[0] + 0.01, h[1] - 0.12 + 0.1 * lift, h[2] - 0.18])), [0.23, 0.3, 0.01], FX_COLOURS.page, 1, [0.12, 0, 0]);
      }
    }
    // chalk puffs: a ring of bits flying out and fading
    r.puffs = r.puffs.filter((p) => time - p.t0 < 0.7);
    for (const p of r.puffs) {
      const k = (time - p.t0) / 0.7;
      const n = p.big ? 10 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + p.t0 * 7;
        const rad = (p.big ? 0.34 : 0.2) * (1 - (1 - k) * (1 - k));
        const size = (p.big ? 0.07 : 0.05) * (1 - k * 0.7);
        fx.add(_v.set(...toWorld([p.at[0] + Math.cos(a) * rad, p.at[1] + Math.sin(a) * rad * 0.7 + k * 0.08, p.at[2] + Math.sin(a * 1.7) * rad * 0.4])), [size, size, size], p.colour ?? FX_COLOURS.puff, 0.9 * (1 - k), [a, a, 0]);
      }
    }

    // ---- the bench and the hero on it: the tumble after a hit
    // seconds into the knockout, in the fall's own time (a duel slows it itself: its clock is shared)
    const outT = s && s.phase === 'out' ? Math.max(0, s.time - s.outAt) * (duel ? DUEL_SLOW : 1) : 0;
    const tumble = s && s.phase === 'out' ? tumbleAngle(outT) : 0;
    if (s && s.phase === 'out') {
      const landed = outT >= TUMBLE.seconds;
      if (landed && !r.landed) {
        r.landed = true;
        setOwnFloor(geometry, 'fallen');
        sfx.clack(1, 1.6, true);
        sfx.buzz(60);
      }
    }
    const bench = own.current;
    // the bench's frame in the room: its place, tipped over its back legs' feet; in the world, under the room's origin
    _l.makeTranslation(...geometry.ownAt).multiply(_m.makeTranslation(0, 0, TUMBLE.pivot)).multiply(_n.makeRotationX(tumble)).multiply(_m.makeTranslation(0, 0, -TUMBLE.pivot));
    _w.copy(ORIGIN).multiply(_l);
    if (bench) {
      bench.matrix.copy(_l);
      bench.matrixWorldNeedsUpdate = true;
    }
    // the hero: on the seat, rolled out to a side or bent onto the desk, eased between poses as the rules move the body
    const b = s?.body ?? { from: 'up' as Pose, to: 'up' as Pose, t: 1 };
    const e = smooth(b.t);
    const roll = (p: Pose) => (p === 'left' ? LEAN.side : p === 'right' ? -LEAN.side : 0);
    const bendOf = (p: Pose) => (p === 'duck' ? LEAN.duck : 0);
    // a duel's hit: snapped back and jolted aside for a moment
    const since = r.hitAt >= 0 ? r.real - r.hitAt : -1;
    const flinch = flinchAt(since);
    r.lean = roll(b.from) + (roll(b.to) - roll(b.from)) * e + HIT.jolt * flinch * Math.sin(since * 28);
    r.bend = bendOf(b.from) + (bendOf(b.to) - bendOf(b.from)) * e - HIT.recoil * flinch;
    const seatTop = BENCH.seat.top;
    _n.copy(_w).multiply(_m.makeTranslation(0, seatTop, 0)).multiply(_m.makeRotationZ(r.lean)).multiply(_m.makeTranslation(0, SEATED_LIFT, 0));
    parts.crowd.group.matrix.copy(_n);
    parts.crowd.group.matrixWorldNeedsUpdate = true;
    const knocked = s?.phase === 'out';
    const kk = knocked ? Math.min(1, outT / TUMBLE.seconds) : 0;
    const pose: FigurePose = {
      phase: 0,
      amount: 0,
      speed: 0,
      sit: 1 - 0.35 * kk,
      seat: 1,
      arm: s && time < s.cover.until ? 4.5 : 0,
      wave: knocked ? kk : flinch * 0.7,
      lean: r.bend - 0.25 * kk,
      hip: 0,
      kick: 0,
      time: r.real,
      idle: 0.7,
      steady: true,
    };
    const dodger = duel ? dodgerOf(duel.state.half) : null;
    const theirs = duel && dodger !== duel.me ? (duel.setup.rival ?? null) : null;
    const someone = figureAt(duel && dodger !== null ? duel.setup.colours[dodger] : shirt, lanyard, theirs, !!duel && dodger !== duel.me);
    if (someone) wantFigures();
    const kit = figureKit.get();
    if (someone && kit && !parts.figures) {
      parts.figures = new kit.FigureCrowd(1, false);
      parts.crowd.group.add(parts.figures.group);
    }
    parts.crowd.begin();
    parts.figures?.begin();
    // the player sits down at the bench only: from the door and at the board they are the camera
    // in a duel the bench is the dodger's: this player's own look, or the rival's shirt when they dodge
    const dress = duel ? dressOf(duel.setup.colours[dodgerOf(duel.state.half)], dodgerOf(duel.state.half) === duel.me && lanyard) : dressOf(shirt, lanyard);
    if (view === 'bench') {
      const away = camera.position.distanceTo(_v.setFromMatrixPosition(_n));
      if (someone && parts.figures) parts.figures.draw('me', _zero, Math.PI, pose, someone, away);
      else if (!someone) parts.crowd.draw('me', _zero, Math.PI, pose, dress, away);
    }
    parts.crowd.end();
    parts.figures?.end();
    fx.end();

    // ---- a duel's moments: the wind-up shows, a dodge, a hit (a puff and a buzz, no knockout: the half plays on), the bell and the swap
    function reactDuel(e: DuelEvent, st: DodgeState) {
      if (e.type === 'throw') sfx.tick();
      else if (e.type === 'dodge') {
        sfx.whiff();
        if (e.close) sfx.snap();
      } else if (e.type === 'hit') {
        // the flinch, a white puff and a red flash at the head; the third hit a harder buzz (the tumble follows: DuelDodge.outAt)
        sfx.splat(true);
        sfx.buzz(e.lives <= 0 ? 140 : 80);
        r.hitAt = r.real;
        r.puffs.push({ at: HEAD[st.body.to], t0: st.time, big: true });
        r.puffs.push({ at: HEAD[st.body.to], t0: st.time, big: false, colour: FX_COLOURS.duster });
      } else if (e.type === 'phase') sfx.notice();
    }
    // ---- what each event sounds like, and the knockout's start
    function react(e: DodgeEvent, st: DodgeState) {
      if (e.type === 'warn') sfx.tick();
      else if (e.type === 'release') sfx.lob();
      else if (e.type === 'dodge') {
        sfx.whiff();
        if (e.close) sfx.snap();
      } else if (e.type === 'block') {
        sfx.splat(false);
        r.puffs.push({ at: notebookAt(st), t0: st.time, big: false });
      } else if (e.type === 'cover') sfx.rummage();
      else if (e.type === 'unlock') sfx.chime(3);
      else if (e.type === 'wave') sfx.notice();
      else if (e.type === 'hit') {
        sfx.splat(true);
        sfx.buzz(140);
        r.puffs.push({ at: HEAD[st.body.to], t0: st.time, big: true });
        r.knock = 0;
        setOwnFloor(geometry, 'bare');
        classKnock.set(true);
        releaseDodgeInput();
        const best = r.best;
        if (st.score > best) saveDodgeBest(st.score);
        publish({ ...r.hud, phase: 'out', score: st.score, best, newBest: st.score > best, secs: st.time, bot });
      }
    }
  });

  // the own bench is the room's mesh `class-bench-own`: found once, then driven here (its frame is the room's group)
  useEffect(() => {
    let found: THREE.Mesh | null = null;
    parts?.group.parent?.traverse((o) => {
      if (o.name === 'class-bench-own') found = o as THREE.Mesh;
    });
    own.current = found;
  });

  return parts ? <primitive object={parts.group} /> : null;
}

interface Parts {
  group: THREE.Group;
  lecturers: LecturerRig[];
  fx: DodgeFx;
  crowd: HeroCrowd;
  /** the girl or the neutral character at the bench, made when one sits there */
  figures: FigureCrowd | null;
}
function makeParts(): Parts {
  const group = new THREE.Group();
  group.name = 'class-dodge';
  const lecturers: LecturerRig[] = [];
  for (let i = 0; i < LECTURER_COUNT; i++) {
    const r = createLecturer(i);
    lecturers.push(r);
    group.add(r.mesh);
  }
  const fx = new DodgeFx();
  group.add(fx.mesh);
  const crowd = new HeroCrowd(1);
  crowd.group.matrixAutoUpdate = false;
  group.add(crowd.group);
  return { group, lecturers, fx, crowd, figures: null };
}

/** What a film's camera follows (`?cine=1`): the head and every piece on its way, in campus coordinates */
function filmed(s: DodgeState): NonNullable<typeof cineStage.dodge> {
  return {
    time: s.time,
    score: s.score,
    phase: s.phase,
    head: toWorld(headAt(s)),
    sirs: s.lecturers.map((l) => toWorld([l.x, 0, 0])[0]),
    throws: s.throws.map((t) => ({
      id: t.id, kind: t.kind, lane: t.lane, release: t.release, impact: t.impact, state: t.state,
      at: s.time >= t.release && t.state === 'coming' ? toWorld(throwAt(t, Math.min(1, (s.time - t.release) / Math.max(0.05, t.impact - t.release)), [0, 0, 0])) : null,
    })),
  };
}

/** The perfect bot for shots (`?dodge=bot`): what a player who never misses holds */
const botWant = (s: DodgeState): Pose => perfectWant(s);

function aimYaw(x: number, z: number, t: Throw): number {
  const [tx, , tz] = targetOf(t);
  return Math.atan2(tx - x, tz - z);
}

/** The head's place now (eased between poses, as the hero is drawn) */
function headAt(s: DodgeState): V3 {
  const a = HEAD[s.body.from];
  const b = HEAD[s.body.to];
  const e = smooth(s.body.t);
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
}
function notebookAt(s: DodgeState): V3 {
  const h = headAt(s);
  return [h[0], h[1] - 0.02, h[2] - 0.2];
}

/** The piece in flight: chalk spinning end over end, the duster turning flat */
function drawPiece(fx: DodgeFx, t: Throw, u: number, time: number): void {
  throwAt(t, u, _p);
  _v.set(...toWorld(_p));
  if (t.kind === 'duster') {
    fx.add(_v, [0.13, 0.026, 0.055], FX_COLOURS.duster0, 1, [0, time * 13, 0]);
    fx.add(_v.set(_v.x, _v.y - 0.024, _v.z), [0.13, 0.022, 0.055], FX_COLOURS.felt, 1, [0, time * 13, 0]);
  } else fx.add(_v, [0.075, 0.016, 0.016], FX_COLOURS.chalk, 1, [time * 17, time * 11, 0]);
}

/** After the landing: a dodged piece flies on to the back wall (or bounces off the desk), a blocked one drops; then a small puff */
function afterLanding(fx: DodgeFx, flights: Map<number, Flight>, puffs: Puff[], t: Throw, time: number, flight: number): void {
  let f = flights.get(t.id);
  if (!f) {
    f = { end: Infinity };
    flights.set(t.id, f);
    if (t.state === 'blocked' || (t.state === 'dodged' && t.kind === 'lob')) {
      throwAt(t, 1, _p);
      f.fall = { at: [_p[0], _p[1], _p[2]], t0: t.impact, v: t.state === 'blocked' ? [0.3, 1.2, -0.6] : [0.15, 1.6, 0.5] };
    }
  }
  if (time > f.end) return;
  if (t.state === 'hit') return;
  if (f.fall) {
    const k = time - f.fall.t0;
    const y = f.fall.at[1] + f.fall.v[1] * k - 4.9 * k * k;
    const floor = t.kind === 'lob' && t.state === 'dodged' ? BENCH.desk.top + 0.01 : 0.02;
    if (y <= floor && k > 0.05) {
      f.end = time;
      puffs.push({ at: [f.fall.at[0] + f.fall.v[0] * k, floor + 0.03, f.fall.at[2] + f.fall.v[2] * k], t0: time, big: false });
      if (t.kind !== 'duster') sfx.clack(0.25, 0.3);
      return;
    }
    _v.set(...toWorld([f.fall.at[0] + f.fall.v[0] * k, y, f.fall.at[2] + f.fall.v[2] * k]));
    if (t.kind === 'duster') fx.add(_v, [0.13, 0.048, 0.055], FX_COLOURS.duster0, 1, [time * 6, 0, 0]);
    else fx.add(_v, [0.075, 0.016, 0.016], FX_COLOURS.chalk, 1, [time * 17, 0, 0]);
    return;
  }
  // flying on behind the bench until the back wall
  const u = (time - t.release) / flight;
  throwAt(t, u, _p);
  if (_p[2] > 9.85 || _p[1] < 0.03 || u > 2.5) {
    f.end = time;
    puffs.push({ at: [_p[0], Math.max(0.05, _p[1]), Math.min(9.85, _p[2])], t0: time, big: false });
    sfx.clack(t.kind === 'duster' ? 0.6 : 0.2, t.kind === 'duster' ? 1 : 0.3);
    return;
  }
  drawPiece(fx, t as Throw, u, time);
}

/** The bench going over: quickly to the floor, a small bounce, still */
function tumbleAngle(t: number): number {
  const T = TUMBLE.seconds;
  if (t < T) {
    const k = t / T;
    return TUMBLE.angle * k * k;
  }
  const b = t - T;
  return TUMBLE.angle - 0.12 * Math.abs(Math.sin(b * 9)) * Math.exp(-b * 6);
}

/** Who sits at the bench when it is the girl or the neutral character: this player's own look, or a duel's rival in theirs. Null for the OG */
function figureAt(shirt: string, lanyard: boolean, rival: { style: AvatarStyle; look?: number; wear: number } | null, theirs: boolean): FigureDress | null {
  if (!heroEnabled()) return null;
  if (theirs) return rival && isFigure(rival.style) ? { look: specOf(rival.style, figureOf(rival.style, rival.look), false, rival.wear), style: rival.style, shirt, wear: rival.wear } : null;
  const style = myStyle.get();
  if (!isFigure(style)) return null;
  const look = myFigures.get()[style];
  const wear = playerWear.get();
  return { look: specOf(style, look, lanyard, wear), style, shirt: topOf(look, shirt), wear, hat: santaHat.get(), cap: shirt };
}
function dressOf(shirt: string, lanyard: boolean): HeroDress {
  return { shirt, tint: 0, id: lanyard, hat: santaHat.get(), wear: playerWear.get(), look: 0, own: playerLookNow.get() };
}
