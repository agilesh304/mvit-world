import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { StaticCollider } from 'bvhecctrl';
import type { ActivitySceneProps } from '../activities/types';
import { sfx } from '../audio/sfx';
import { livePlayer } from '../controller/livePlayer';
import { ColliderSet } from '../world/geo';
import { TEAM_COLOURS, spawnPose } from './arenaLayout';
import { drumSolid, matchWorld } from './matchWorld';
import { createMatchVisuals } from './matchVisuals';
import { GEAR, GEAR_ORDER, MATCH, SPLASH } from './leagueRules';
import { chestY, createMatch, crosshairTarget, handAt, handY, liftable, lineClear, lob, mvpOf, nextGear, stepMatch, type MatchEvent, type MatchState, type PlayerInput } from './leagueMatch';
import { leagueAim, leagueBody, leagueInput, leagueMove, leagueView, lookBy, pointerLock, type IncomingSplash, type LeagueMove, type MatchFeedLine, type MatchView } from './leagueLive';
import type { LeagueOptions } from './leagueState';

/** The capsule's middle floats this far above the feet (AvatarKit's PLAYER_REST_HEIGHT) */
const REST = 0.825;
/**
 * Aim help, radians either side of the middle of the picture. A mouse lands where the crosshair is, so its help is a sliver; a thumb gets a
 * cone at the release and a gentle pull of the crosshair itself (MAGNET) towards a student of the other team in sight
 */
const ASSIST = { touch: 0.2, mouse: 0.035 };
const MAGNET = { cone: 0.16, firing: 3.2, idle: 1.0 };
/** The crosshair's ray reaches this far past the longest gear's range */
const AIM_REACH = 1.25;
const FEED_SECONDS = 6;
const INCOMING_SECONDS = 1.2;

const _dir = new THREE.Vector3();

/** One key per gear slot, in the HUD's order */
const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3'] as const;

/**
 * The laptop mouse in a match. The first click on the picture captures the pointer (no splash); captured, the mouse aims by its own
 * movement, the left button splashes and the right one zooms; Esc gives the cursor back. A browser that refuses the capture (or a headless
 * one) leaves the drag to aim (Player.tsx), and then a click splashes at once. The wheel picks the gear
 */
function useMatchMouse(dom: HTMLCanvasElement, touch: boolean): void {
  useEffect(() => {
    if (touch) return;
    const locked = () => document.pointerLockElement === dom;
    const canLock = typeof dom.requestPointerLock === 'function';
    if (!canLock) pointerLock.set('blocked');
    const request = () => {
      if (!canLock || pointerLock.get() === 'blocked') return;
      try {
        const asked = (dom.requestPointerLock as (o?: unknown) => Promise<void> | void).call(dom, { unadjustedMovement: true });
        if (asked && typeof (asked as Promise<void>).catch === 'function')
          (asked as Promise<void>).catch(() => {
            // raw movement is not offered everywhere: ask once more without it, and give up on a second no
            try {
              const again = dom.requestPointerLock() as unknown as Promise<void> | void;
              if (again && typeof again.catch === 'function') again.catch(() => pointerLock.set('blocked'));
            } catch {
              pointerLock.set('blocked');
            }
          });
      } catch {
        pointerLock.set('blocked');
      }
    };
    const onLockChange = () => pointerLock.set(locked() ? 'locked' : pointerLock.get() === 'blocked' ? 'blocked' : 'off');
    const onLockError = () => pointerLock.set('blocked');
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-ui-control="true"], button, input')) return;
      const aiming = locked() || pointerLock.get() === 'blocked';
      if (!locked() && pointerLock.get() !== 'blocked' && (e.button === 0 || e.button === 2)) {
        request();
        return; // the click that captures the mouse does not splash
      }
      if (!aiming) return;
      if (e.button === 0) leagueInput.fireMouse = true;
      if (e.button === 2) leagueAim.zoom = true;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) leagueInput.fireMouse = false;
      if (e.button === 2) leagueAim.zoom = false;
    };
    const move = (e: MouseEvent) => {
      if (locked()) lookBy(e.movementX, e.movementY, 'locked');
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 1) return;
      const i = GEAR_ORDER.indexOf(leagueInput.gearPick ?? leagueBody.gear);
      leagueInput.gearPick = GEAR_ORDER[(i + (e.deltaY > 0 ? 1 : GEAR_ORDER.length - 1)) % GEAR_ORDER.length];
    };
    const menu = (e: Event) => e.preventDefault();
    const letGo = () => {
      leagueInput.fireMouse = false;
      leagueAim.zoom = false;
    };
    dom.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    document.addEventListener('mousemove', move);
    dom.addEventListener('wheel', wheel, { passive: true });
    dom.addEventListener('contextmenu', menu);
    document.addEventListener('pointerlockchange', onLockChange);
    document.addEventListener('pointerlockerror', onLockError);
    window.addEventListener('blur', letGo);
    return () => {
      dom.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      document.removeEventListener('mousemove', move);
      dom.removeEventListener('wheel', wheel);
      dom.removeEventListener('contextmenu', menu);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('pointerlockerror', onLockError);
      window.removeEventListener('blur', letGo);
      letGo();
      if (locked()) document.exitPointerLock?.();
      pointerLock.set('off');
    };
  }, [dom, touch]);
}

function makeMatch(options: Partial<LeagueOptions>, seed?: number): MatchState {
  const m = createMatch(matchWorld(options.highDetail !== false), { seconds: options.clock, seed });
  if (options.gear) m.athletes[0].gear = options.gear;
  return m;
}

/** World-space colliders for what stands and falls during a match: the drums that are up and the desks that are open */
function blockerGeometry(key: string, m: MatchState): THREE.BufferGeometry | null {
  const set = new ColliderSet();
  if (key.startsWith('drum')) set.solids.push(drumSolid(Number(key.slice(4))));
  else {
    const d = m.desks.find((x) => `desk${x.id}` === key);
    if (!d) return null;
    const { width, depth, height } = MATCH.desk;
    set.box('prop', d.x, d.z, width, depth + 0.04, d.y, d.y + height, d.heading);
  }
  return set.build();
}

/**
 * The match itself, inside the Canvas (part of the lazy arena chunk): steps the rules every frame with the player's input, draws the
 * bots and the splashes, keeps the player's body and pace in step (leagueLive), and tells the HUD a few times a second.
 */
export function MatchScene({ session, paused, teleport }: ActivitySceneProps) {
  const options = (session.memory.options ?? {}) as Partial<LeagueOptions>;
  const { camera, gl } = useThree();
  const touch = useMemo(() => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || /[?&]touch=1/.test(window.location.search)), []);
  const box = useRef<{ m: MatchState }>({ m: (session.memory.match as MatchState | undefined) ?? makeMatch(options) });
  session.memory.match = box.current.m;
  const visuals = useMemo(() => createMatchVisuals(box.current.m.athletes.map((a) => ({ team: a.team, name: a.name })), options.highDetail !== false), [options.highDetail]);
  useEffect(() => () => visuals.dispose(), [visuals]);

  // drums that stand and desks that are open stop the player too: one small StaticCollider each, mounted while they are there
  const [blockers, setBlockers] = useState<string[]>([]);
  const geometries = useRef(new Map<string, THREE.BufferGeometry>());

  const local = useRef({
    desk: leagueInput.desk, gearNext: leagueInput.gearNext, again: leagueInput.again, view: 0, feed: [] as Array<MatchFeedLine & { until: number }>, feedId: 0, landed: 0, soaked: 0,
    lastView: '', lastMove: '', squirt: 0, blockKey: '', incoming: [] as Array<IncomingSplash & { until: number }>, incomingId: 0,
  });

  // the mouse: capture, aim, splash, zoom, the wheel for gear
  useMatchMouse(gl.domElement, touch);
  useEffect(() => {
    const letGo = () => {
      leagueInput.fire = false;
      leagueInput.highFive = false;
    };
    window.addEventListener('blur', letGo);
    // a hook for tests and headless shots, where nobody moves a mouse: turn the aim by radians
    const w = window as unknown as { __leagueAim?: (yaw: number, pitch: number) => void };
    w.__leagueAim = (yaw, pitch) => {
      leagueAim.yaw += Number.isFinite(yaw) ? yaw : 0;
      leagueAim.pitch += Number.isFinite(pitch) ? pitch : 0;
    };
    return () => {
      window.removeEventListener('blur', letGo);
      delete w.__leagueAim;
      letGo();
    };
  }, []);

  // keys, as in a shooter on a laptop: 1 2 3 gear, E or Q the desk, C duck (Space jumps through the controller), F High-Five (held)
  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF') leagueInput.highFive = true;
      if (e.repeat) return;
      const slot = SLOT_KEYS.indexOf(e.code as (typeof SLOT_KEYS)[number]);
      if (slot >= 0) leagueInput.gearPick = GEAR_ORDER[slot];
      if (e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'KeyG') leagueInput.desk++;
      if (e.code === 'KeyC') leagueInput.crouch = !leagueInput.crouch;
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') leagueInput.highFive = false;
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, []);

  // a fresh match puts everyone back; leaving lets the body, the pace and the HUD go
  useEffect(() => {
    leagueInput.crouch = options.duck === true;
    return () => {
      Object.assign(leagueBody, { on: false, face: null, crouch: 0, down: false, soak: 0 });
      leagueMove.set({ frozen: false, crouch: false, walk: 1, run: 1 });
      leagueView.set(null);
      Object.assign(leagueInput, { fire: false, fireMouse: false, crouch: false, highFive: false, gearPick: null });
      Object.assign(leagueAim, { yaw: 0, pitch: 0, zoom: false });
      for (const g of geometries.current.values()) g.dispose();
      geometries.current.clear();
    };
  }, [options.duck]);

  useFrame(({ clock }, delta) => {
    const L = local.current;
    let m = box.current.m;
    const dt = paused ? 0 : Math.min(delta, 0.05);

    // Play Again: a new match, everyone on their pads
    if (leagueInput.again !== L.again) {
      L.again = leagueInput.again;
      m = makeMatch(options, Math.floor(Math.random() * 1e9));
      box.current.m = m;
      session.memory.match = m;
      L.feed = [];
      L.landed = 0;
      L.soaked = 0;
      const pose = spawnPose('blue', 0);
      teleport(pose.position, pose.yaw, true);
    }
    const me = m.athletes[0];

    // ---- the player's input. The crosshair is the middle of the picture: a ray from the lens through it finds what it covers (cover, an
    // open desk, the ground, a student of the other team; teammates are looked through), and the splash leaves the right hand for that point,
    // lifted for its fall. So it lands under the crosshair near and far, whatever the shoulder offset
    camera.getWorldDirection(_dir);
    const heading = Math.atan2(_dir.x, _dir.z);
    const feetY = livePlayer.y - REST;
    const g0 = GEAR[me.gear];
    // past the player's own body: the lens's distance to the capsule along the ray, less a body's width
    const skip = Math.max(0, (livePlayer.x - camera.position.x) * _dir.x + (livePlayer.y - camera.position.y) * _dir.y + (livePlayer.z - camera.position.z) * _dir.z - MATCH.body.r);
    const aimAt = crosshairTarget(m, me.team, camera.position.x, camera.position.y, camera.position.z, _dir.x, _dir.y, _dir.z, skip, skip + g0.range * AIM_REACH + 4);
    const [hx, hy, hz] = handAt(livePlayer.x, handY(me), livePlayer.z, aimAt.x - livePlayer.x, aimAt.z - livePlayer.z);
    const aim = lob(me.gear, aimAt.x - hx, aimAt.y - hy, aimAt.z - hz);
    const firing = leagueInput.fire || leagueInput.fireMouse || options.firing === true;

    // touch: the crosshair leans towards a student of the other team in sight near it, firmly while Splash is held
    if (touch && dt > 0 && m.phase === 'play' && me.state === 'play') {
      const yawNow = Math.atan2(-_dir.x, -_dir.z);
      let best: { yaw: number; pitch: number; off: number } | null = null;
      for (const o of m.athletes) {
        if (o.team === me.team || o.state !== 'play') continue;
        const vx = o.x - camera.position.x;
        const vy = chestY(o) - camera.position.y;
        const vz = o.z - camera.position.z;
        const d = Math.hypot(vx, vy, vz);
        if (d < 1 || d > g0.range * 1.15 + skip) continue;
        const off = Math.acos(Math.min(1, Math.max(-1, (vx * _dir.x + vy * _dir.y + vz * _dir.z) / d)));
        if (off > MAGNET.cone || (best && off >= best.off)) continue;
        if (!lineClear(m, camera.position.x, camera.position.y, camera.position.z, o.x, chestY(o), o.z)) continue;
        best = { yaw: Math.atan2(-vx, -vz), pitch: -Math.atan2(vy, Math.hypot(vx, vz)), off };
      }
      if (best) {
        const k = 1 - Math.exp(-(firing ? MAGNET.firing : MAGNET.idle) * dt);
        leagueAim.yaw += Math.atan2(Math.sin(best.yaw - yawNow), Math.cos(best.yaw - yawNow)) * k;
        leagueAim.pitch += (best.pitch - leagueAim.aimPitch) * k * 0.6;
      }
    }
    if (leagueInput.gearNext !== L.gearNext) {
      L.gearNext = leagueInput.gearNext;
      leagueInput.gearPick = nextGear(me.gear);
    }
    const desk = leagueInput.desk !== L.desk;
    L.desk = leagueInput.desk;
    const input: PlayerInput = {
      x: livePlayer.x,
      y: Math.max(0, feetY),
      z: livePlayer.z,
      heading,
      aim,
      fire: firing,
      gear: leagueInput.gearPick,
      desk,
      crouch: leagueInput.crouch,
      highFive: leagueInput.highFive,
      assist: touch ? ASSIST.touch : ASSIST.mouse,
    };
    leagueInput.gearPick = null;
    if (dt > 0) stepMatch(m, dt, input);

    // ---- what happened: sounds, the feed, the player's own moments
    const events: MatchEvent[] = m.events.splice(0);
    const near = (x: number, z: number, r: number) => Math.hypot(x - livePlayer.x, z - livePlayer.z) < r;
    const line = (kind: MatchFeedLine['kind'], who: number, by: number, gear?: MatchFeedLine['gear']) => {
      const w = m.athletes[who];
      const b = m.athletes[by];
      L.feed.push({ id: ++L.feedId, kind, who: w.name, whoTeam: w.team, by: b.name, byTeam: b.team, gear, whoYou: who === 0, byYou: by === 0, until: clock.elapsedTime + FEED_SECONDS });
      if (L.feed.length > 4) L.feed.shift();
    };
    for (const e of events) {
      switch (e.kind) {
        case 'count':
          sfx.beep();
          break;
        case 'go':
          sfx.beep(true);
          sfx.whistle();
          break;
        case 'fire': {
          const a = m.athletes[e.who];
          const mine = e.who === 0;
          if (e.gear === 'paper' && (mine || near(a.x, a.z, 9))) sfx.twang();
          else if (e.gear === 'balloon' && (mine || near(a.x, a.z, 9))) sfx.lob();
          else if (e.gear === 'pichkari' && (mine || near(a.x, a.z, 7)) && clock.elapsedTime - L.squirt > 0.12) {
            L.squirt = clock.elapsedTime;
            sfx.squirt();
          }
          break;
        }
        case 'land':
          if (e.by === 0) {
            L.landed++;
            sfx.marker();
          }
          if (e.who === 0) {
            sfx.splat(e.amount > 10);
            sfx.buzz(18);
            // where it came from, as the view sees it: 0 straight ahead, positive to the right
            const b = m.athletes[e.by];
            const vx = b.x - livePlayer.x;
            const vz = b.z - livePlayer.z;
            const fl = Math.hypot(_dir.x, _dir.z) || 1;
            const fx = _dir.x / fl;
            const fz = _dir.z / fl;
            const angle = Math.atan2(vx * -fz + vz * fx, vx * fx + vz * fz);
            if (Number.isFinite(angle) && Math.hypot(vx, vz) > 0.2) {
              L.incoming.push({ id: ++L.incomingId, angle, until: clock.elapsedTime + INCOMING_SECONDS });
              if (L.incoming.length > 4) L.incoming.shift();
            }
          }
          break;
        case 'splat':
          if (e.gear === 'balloon' && near(e.x, e.z, 10)) sfx.splat(true);
          break;
        case 'soak':
          if (e.by === 0) sfx.tagged();
          if (e.who === 0) {
            L.soaked++;
            sfx.soaked();
            sfx.buzz(120);
          }
          line('soak', e.who, e.by, e.gear);
          break;
        case 'highFive':
          if (e.who === 0 || e.by === 0 || near(m.athletes[e.who].x, m.athletes[e.who].z, 14)) sfx.highFive();
          line('highFive', e.who, e.by);
          break;
        case 'respawn':
          if (e.who === 0) {
            const pose = spawnPose(me.team, me.slot);
            teleport(pose.position, pose.yaw, true);
          }
          break;
        case 'drum':
          sfx.drum();
          line('drum', e.by, e.by);
          break;
        case 'crateReady':
          sfx.crate(false);
          break;
        case 'crate':
          sfx.crate(true);
          line('crate', e.who, e.who);
          break;
        case 'desk':
          if (e.who === 0 || near(m.athletes[e.who].x, m.athletes[e.who].z, 12)) sfx.desk(true);
          break;
        case 'deskHit':
          if (e.folded) sfx.desk(false);
          break;
        case 'over':
          sfx.whistle(true);
          sfx.result(e.winner === me.team);
          break;
      }
    }
    visuals.update(m, events, dt, clock.elapsedTime);

    // ---- the player's body and pace
    const g = GEAR[me.gear];
    Object.assign(leagueBody, {
      on: true,
      crouch: me.crouch && me.state === 'play' ? 1 : 0,
      down: me.state !== 'play',
      gear: me.gear,
      arm: me.aim > 0 || input.fire || leagueAim.zoom ? 4.5 : 1,
      pull: me.gear === 'paper' ? 1 - me.cool / g.cooldown : 0,
      jersey: TEAM_COLOURS[me.team].jersey,
      splash: SPLASH[me.splashedBy],
      soak: 1 - me.clean / 100,
      team: me.team,
      face: me.aim > 0 && me.state === 'play' ? me.heading : null,
    });
    const boost = me.boost > 0 ? MATCH.crate.speed : 1;
    const move: LeagueMove = {
      frozen: paused || m.phase !== 'play' || me.state !== 'play',
      crouch: me.crouch,
      walk: g.move * boost * (me.crouch ? MATCH.speed.crouch : 1),
      run: MATCH.speed.run * g.move * boost,
    };
    const moveKey = JSON.stringify(move);
    if (moveKey !== L.lastMove) {
      L.lastMove = moveKey;
      leagueMove.set(move);
    }

    // ---- drums and desks that stop the player
    const want = [...m.drums.flatMap((d, i) => (d.up ? [`drum${i}`] : [])), ...m.desks.flatMap((d) => (d.up && d.open > 0.5 ? [`desk${d.id}`] : []))];
    const blockKey = want.join(',');
    if (blockKey !== L.blockKey) {
      L.blockKey = blockKey;
      for (const k of want) if (!geometries.current.has(k)) {
        const geo = blockerGeometry(k, m);
        if (geo) geometries.current.set(k, geo);
      }
      for (const [k, geo] of geometries.current) if (!want.includes(k)) {
        geo.dispose();
        geometries.current.delete(k);
      }
      setBlockers(want.filter((k) => geometries.current.has(k)));
    }

    // ---- the HUD, a few times a second
    L.view -= delta;
    if (L.view <= 0 || events.some((e) => e.kind === 'land' || e.kind === 'over' || e.kind === 'count' || e.kind === 'go')) {
      L.view = 0.12;
      L.feed = L.feed.filter((f) => f.until > clock.elapsedTime);
      L.incoming = L.incoming.filter((f) => f.until > clock.elapsedTime);
      const down = liftable(m, me);
      const helper = me.state === 'down' ? m.athletes.find((h) => h.helping === 0) : undefined;
      const mvp = mvpOf(m);
      const view: MatchView = {
        phase: m.phase,
        countdown: Math.ceil(m.countdown),
        clock: Math.ceil(m.clock),
        target: MATCH.target,
        score: { ...m.score },
        you: {
          clean: Math.round(me.clean),
          state: me.state,
          timer: Math.ceil(me.timer),
          lifted: me.lifted / MATCH.highFive.hold,
          gear: me.gear,
          tank: me.tank / GEAR.pichkari.tank!.size,
          balloons: me.balloons,
          desks: me.desks,
          deskReady: me.desks < MATCH.desk.charges ? 1 - me.deskClock / MATCH.desk.every : 1,
          boost: Math.ceil(me.boost),
          crouch: me.crouch,
          zoom: leagueAim.zoom,
          canLift: down ? down.name : null,
          lifting: down ? down.lifted / MATCH.highFive.hold : 0,
          ...(helper ? { helper: helper.name } : {}),
        },
        landed: L.landed,
        incoming: L.incoming.map(({ until: _u, ...i }) => i),
        soaked: L.soaked,
        crateReady: m.crate.ready && m.phase === 'play',
        feed: L.feed.map(({ until: _u, ...f }) => f),
        over:
          m.phase === 'over' && m.winner
            ? {
                winner: m.winner,
                mvp: { name: mvp.name, team: mvp.team, tags: mvp.stats.tags, hits: mvp.stats.hits, highFives: mvp.stats.highFives, you: mvp.id === 0 },
                you: { ...me.stats },
              }
            : null,
      };
      const key = JSON.stringify(view);
      if (key !== L.lastView) {
        L.lastView = key;
        leagueView.set(view);
      }
    }
  });

  return (
    <group>
      <primitive object={visuals.group} />
      {blockers.map((k) => {
        const geo = geometries.current.get(k);
        return geo ? (
          <StaticCollider key={k} bvhName="league-blocker">
            <mesh geometry={geo} visible={false}>
              <meshBasicMaterial />
            </mesh>
          </StaticCollider>
        ) : null;
      })}
    </group>
  );
}

