import { useEffect, useMemo, useRef, useState } from 'react';
import { signalTask } from '../data/taskSignals';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { StaticCollider } from 'bvhecctrl';
import type { ActivitySceneProps } from '../activities/types';
import { useStore } from '../activities/store';
import { sfx } from '../audio/sfx';
import { roamAmbience } from '../audio/ambience';
import { livePlayer, liveView } from '../controller/livePlayer';
import { mobileControlState } from '../controller/MobileControls';
import { cameraShot } from '../controller/cameraShot';
import { ColliderSet } from '../world/geo';
import { TEAM_COLOURS, spawnPose } from './arenaLayout';
import { drumSolid, matchWorld } from './matchWorld';
import { createMatchVisuals } from './matchVisuals';
import { GEAR, GEAR_ORDER, MATCH, SPLASH } from './leagueRules';
import { LOCK, lockTurn, newLock, updateLock } from './aimLock';
import { athleteAt } from './seats';
import { createMatch, crosshairTarget, flightPath, handAt, handY, launchAim, liftable, lob, mvpOf, nextGear, stepMatch, type MatchEvent, type MatchState, type PlayerInput } from './leagueMatch';
import { applyDrops } from './drops';
import { applySnapshot, easeGuest, newNetTargets, snapshotOf } from './matchNet';
import { netDrops, remoteInputs, sendInput, sendSnapshot, snapInbox, squad, squadToLobby, startSquadMatch, type LeagueSetup } from './squad';
import { leagueAim, leagueBody, leagueInput, leagueMove, leagueView, lookBy, pointerLock, type IncomingSplash, type LeagueMove, type MatchFeedLine, type MatchView } from './leagueLive';
import type { LeagueOptions } from './leagueState';
import { addPop, callout, dash, dashReady, handFeel, inkOnGlass, jolt, kickHands, newPops, newStreak, popAge, popLabels, reticle, soakCall, soakPop, stepPops, streakLost, type PopState } from './combatFeel';
import { BVH_OPTIONS } from '../world/bvhOptions';

/** The capsule's middle floats this far above the feet (AvatarKit's PLAYER_REST_HEIGHT) */
const REST = 0.825;
/** The crosshair's ray reaches this far past the longest gear's range */
const AIM_REACH = 1.25;
/** The kill-feed in the top right: a few lines, gone quickly */
const FEED_SECONDS = 2.2;
const FEED_LINES = 3;
/** A room: the host's snapshots and a guest's input, per second */
const SNAP_RATE = 12;
const INPUT_RATE = 20;
const INCOMING_SECONDS = 1.2;
/** The crate's wake-up notice in the feed: a few seconds, never pinned */
const CRATE_NOTICE_SECONDS = 3;
/** The aiming arm stays up this long after the last splash, then relaxes (AvatarKit eases it down) */
const ARM_HOLD = 0.2;

const _dir = new THREE.Vector3();
const _pop = new THREE.Vector3();

/** The numbers that float off whoever you splashed: the HUD's own labels (MatchHUD), put over the picture here every frame */
function drawPops(s: PopState, camera: THREE.Camera, size: { width: number; height: number }, now: number): void {
  stepPops(s, now);
  for (let i = 0; i < popLabels.length; i++) {
    const el = popLabels[i];
    if (!el) continue;
    const p = s.list[i];
    const k = p ? popAge(p, now) : 1;
    if (p) _pop.set(p.x, p.y + 0.42 + 0.7 * (1 - (1 - k) * (1 - k)), p.z).project(camera);
    if (!p || _pop.z > 1 || Math.abs(_pop.x) > 1.1 || Math.abs(_pop.y) > 1.1) {
      if (el.style.opacity !== '0') el.style.opacity = '0';
      continue;
    }
    const said = `${p.id}:${p.hits}`;
    if (el.dataset.said !== said) {
      el.dataset.said = said;
      el.textContent = p.soaked ? `${p.amount >= 1 ? `+${Math.round(p.amount)} ` : ''}💦` : `+${Math.max(1, Math.round(p.amount))}`;
      el.className = `league-pop ${p.soaked ? 'league-pop-soak' : p.amount >= 40 ? 'league-pop-big' : ''}`;
    }
    // a bump with every hit that joins in, bigger as it grows, then it floats up and thins out
    const since = now - p.at;
    const bump = since < 0.14 ? 1 + 0.45 * (1 - since / 0.14) : 1;
    const grow = 1 + Math.min(0.75, p.amount / 90);
    // to one side of the crosshair, so it never covers what you aim at
    const x = (_pop.x * 0.5 + 0.5) * size.width + 26 + (i % 2) * 8;
    const y = (0.5 - _pop.y * 0.5) * size.height;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${(grow * bump).toFixed(3)})`;
    el.style.opacity = k < 0.6 ? '1' : ((1 - k) / 0.4).toFixed(2);
  }
}

/** One key per gear slot, in the HUD's order */
const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3'] as const;

/**
 * The laptop mouse in a match. The first click on the picture captures the pointer (no splash); captured, the mouse aims by its own
 * movement, the left button splashes and the right one zooms; Esc gives the cursor back. A browser that refuses the capture (or a headless
 * one) leaves the drag to aim (Player.tsx), and then a click splashes at once. The wheel picks the gear
 */
function useMatchMouse(dom: HTMLCanvasElement, touch: boolean, active: boolean): void {
  useEffect(() => {
    if (touch || !active) return;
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
  }, [dom, touch, active]);
}

/** The match a lobby's setup asks for, the same on every screen of a room */
function makeMatch(options: Partial<LeagueOptions>, setup: LeagueSetup, meId: number): MatchState {
  const m = createMatch(matchWorld(options.highDetail !== false), { seconds: options.clock, seed: setup.seed, teamSize: setup.teamSize, target: setup.target, humans: setup.humans, bots: setup.bots });
  if (options.gear && m.athletes[meId]) m.athletes[meId].gear = options.gear;
  return m;
}

/** This screen's athlete in a setup: the seat of its member id ('local' when solo or hosting) */
function meIdOf(setup: LeagueSetup, self: string): number {
  const h = setup.humans.find((x) => x.peer === self) ?? setup.humans[0];
  return h ? Math.max(0, athleteAt(setup, h)) : 0;
}

const _shotPos = new THREE.Vector3();
const _shotAim = new THREE.Vector3();
const _shotM = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);

/** The Squad Lobby's picture: your avatar on the floodlit pitch, seen from the front, left of the lobby panel (or above it, upright) */
function lobbyShot(aspect: number): void {
  const upright = aspect < 1;
  const feet = livePlayer.y - REST;
  // Blue's pads face down the pitch (world -z); the camera stands in front, a little to the side. Upright, the sheet covers the lower 60%:
  // the camera looks down past the player so they stand in the top of the picture
  _shotPos.set(livePlayer.x - (upright ? 0.15 : 0.55), feet + (upright ? 1.0 : 1.45), livePlayer.z - (upright ? 5.5 : 3.5));
  _shotAim.set(livePlayer.x - (upright ? 0 : 0.95), feet + (upright ? -0.62 : 0.95), livePlayer.z);
  _shotM.lookAt(_shotPos, _shotAim, _up);
  const q = new THREE.Quaternion().setFromRotationMatrix(_shotM);
  cameraShot.current = { position: _shotPos.clone(), quaternion: q, fov: upright ? 52 : 44, showsPlayer: true };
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
  const { camera, gl, size } = useThree();
  const touch = useMemo(() => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || /[?&]touch=1/.test(window.location.search)), []);
  const room = useStore(squad);
  const inLobby = room.phase === 'lobby' || !room.setup;
  const setup = room.setup;
  const meId = setup ? meIdOf(setup, room.self) : 0;
  const guest = room.role === 'guest';
  // one match per Start: kept in the session's memory, so a Canvas remount picks up the same one
  const box = useRef<{ m: MatchState | null; nonce: number }>({ m: null, nonce: -1 });
  if (setup && box.current.nonce !== setup.nonce) {
    const kept = session.memory.matchNonce === setup.nonce ? (session.memory.match as MatchState | undefined) : undefined;
    box.current = { m: kept ?? makeMatch(options, setup, meId), nonce: setup.nonce };
    session.memory.match = box.current.m;
    session.memory.matchNonce = setup.nonce;
  }
  const visuals = useMemo(
    () => (box.current.m ? createMatchVisuals(box.current.m.athletes.map((a) => ({ team: a.team, name: a.name })), options.highDetail !== false, meId) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options.highDetail, setup?.nonce, meId]
  );
  useEffect(() => () => visuals?.dispose(), [visuals]);
  const targets = useMemo(() => newNetTargets(8), []);

  // drums that stand and desks that are open stop the player too: one small StaticCollider each, mounted while they are there
  const [blockers, setBlockers] = useState<string[]>([]);
  const geometries = useRef(new Map<string, THREE.BufferGeometry>());

  const local = useRef({
    desk: leagueInput.desk, gearNext: leagueInput.gearNext, again: leagueInput.again, view: 0, feed: [] as Array<MatchFeedLine & { until: number }>, feedId: 0, landed: 0, soaked: 0,
    lastView: '', lastMove: '', squirt: 0, blockKey: '', incoming: [] as Array<IncomingSplash & { until: number }>, incomingId: 0,
    /** room traffic: events waiting for the next snapshot, the clocks of both, a desk asked for since the last input, the first snapshot */
    outEvents: [] as MatchEvent[], snapAt: 0, inputAt: 0, deskLatch: false, fresh: true, nonce: -1, staged: false,
    /** until when the aiming arm stays up; the gear asked for, kept until the athlete holds it */
    armUntil: 0, lock: newLock(), locked: -1, wasPlaying: true, wantGear: null as MatchState['athletes'][number]['gear'] | null,
    /** the numbers off your splashes, your streak, and what is called out (combatFeel.ts) */
    pops: newPops(), streak: newStreak(), callId: 0, inkId: 0,
  });

  // a new match (Start, Play again, or the host's): everyone on their pads, the feed empty. A match already there when the scene mounted
  // (`&autostart`, a Canvas remount) keeps the player where the entry put them
  const mountedWith = useRef(setup?.nonce ?? -1);
  useEffect(() => {
    if (!setup) return;
    const L = local.current;
    if (L.nonce === setup.nonce) return;
    const first = L.nonce === -1 && mountedWith.current === setup.nonce;
    L.nonce = setup.nonce;
    if (first) return;
    leagueInput.crouch = options.duck === true;
    Object.assign(L, { feed: [], landed: 0, soaked: 0, outEvents: [], fresh: true, incoming: [], pops: newPops(), streak: newStreak() });
    const me = box.current.m?.athletes[meId];
    const pose = spawnPose(me?.team ?? 'blue', me?.slot ?? 0);
    teleport(pose.position, pose.yaw, true);
    leagueAim.startPitch = leagueAim.startPitch || 0.06;
  }, [setup, meId, teleport, options.duck]);

  // the lobby borrows the camera to show you on the pitch; the match gives it back
  useEffect(() => {
    if (!inLobby) {
      cameraShot.current = null;
      return;
    }
    leagueView.set(null);
    leagueMove.set({ frozen: true, crouch: false, walk: 1, run: 1 });
    Object.assign(leagueBody, { on: true, crouch: 0, down: false, arm: 1, face: null, soak: 0, gear: options.gear ?? 'paper' });
    if (document.pointerLockElement) document.exitPointerLock?.();
    return () => {
      cameraShot.current = null;
    };
  }, [inLobby, options.gear]);

  // the mouse: capture, aim, splash, zoom, the wheel for gear
  useMatchMouse(gl.domElement, touch, !inLobby);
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

  // keys, as in a shooter on a laptop: 1 2 3 gear, E or Q the desk, X dash, C duck (Space jumps through the controller), F High-Five (held)
  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF') leagueInput.highFive = true;
      if (e.repeat) return;
      const slot = SLOT_KEYS.indexOf(e.code as (typeof SLOT_KEYS)[number]);
      if (slot >= 0) leagueInput.gearPick = GEAR_ORDER[slot];
      if (e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'KeyG') leagueInput.desk++;
      if (e.code === 'KeyX') leagueInput.dash++;
      if (e.code === 'KeyC') leagueInput.crouch = !leagueInput.crouch;
      if (e.code === 'Space') leagueInput.crouch = false; // Jump always stands you up first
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
      callout.set(null);
      inkOnGlass.set(null);
      cameraShot.current = null;
      for (const g of geometries.current.values()) g.dispose();
      geometries.current.clear();
    };
  }, [options.duck]);

  useFrame(({ clock }, delta) => {
    const L = local.current;
    // Play Again: the host (or a solo player) starts the next match; a guest waits for the host's
    if (leagueInput.again !== L.again) {
      L.again = leagueInput.again;
      // with bots off and a side empty by now there is no match to start: back to the lobby to sort the teams out
      if (!guest && !startSquadMatch()) squadToLobby();
    }
    const m = box.current.m;
    if (inLobby || !m || !visuals) {
      if (inLobby) lobbyShot(size.width / Math.max(1, size.height));
      return;
    }
    const dt = paused || room.left ? 0 : Math.min(delta, 0.05);
    const me = m.athletes[meId] ?? m.athletes[0];

    // somebody left mid-match: a guest's seat goes to a bot (host); the host gone, every other seat does and this screen runs on (guest).
    // Never in a duel (squad.ts afterLeave): there the match stops where it stands and the HUD says who left
    applyDrops(m, setup, meId, netDrops, remoteInputs);
    const runsHere = squad.get().role !== 'guest';
    // shots only: kneel (the pill above the gear bar) and a full feed (three lines) once the match is on
    // (a teammate's High-Five would lift the staged kneel: it is held down for the shot)
    if (L.staged && options.down) {
      if (me.state === 'play') Object.assign(me, { state: 'down', timer: 600, clean: 0, lifted: 0 });
      me.lifted = Math.min(me.lifted, MATCH.highFive.hold * 0.5);
    }
    if (!L.staged && m.phase === 'play' && (options.down || options.feedDemo)) {
      L.staged = true;
      if (options.down) Object.assign(me, { state: 'down', timer: 600, clean: 0 });
      if (options.feedDemo) {
        const [a, b, c] = [m.athletes[1] ?? me, m.athletes[m.athletes.length - 1] ?? me, m.athletes[2] ?? me];
        const until = clock.elapsedTime + 600;
        const at = (kind: MatchFeedLine['kind'], who: typeof a, by: typeof a) => ({ id: ++L.feedId, kind, who: who.name, whoTeam: who.team, by: by.name, byTeam: by.team, whoYou: who.id === meId, byYou: by.id === meId, until, hold: true });
        L.feed = [at('soak', b, a), at('highFive', c, a), at('crate', c, c)];
      }
    }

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

    // the sticky aim (aimLock.ts): the crosshair takes a lock on a student of the other team near the middle and turns with them, gently on a
    // thumb's look, firmly while Splash is held; a mouse is helped only while it splashes
    const tune = touch ? LOCK.touch : LOCK.mouse;
    const hand = leagueAim.hand;
    leagueAim.hand = 0;
    if (dt > 0) {
      L.locked = updateLock(L.lock, m, me, camera.position.x, camera.position.y, camera.position.z, _dir.x, _dir.y, _dir.z, tune, dt)?.id ?? -1;
      if (L.locked >= 0) {
        const turn = lockTurn(L.lock, me, m.athletes[L.locked], camera.position.x, camera.position.y, camera.position.z, Math.atan2(-_dir.x, -_dir.z), leagueAim.aimPitch, tune, firing, hand, dt);
        leagueAim.yaw += turn.yaw;
        leagueAim.pitch += turn.pitch;
      }
    }
    if (leagueInput.gearNext !== L.gearNext) {
      L.gearNext = leagueInput.gearNext;
      leagueInput.gearPick = nextGear(L.wantGear ?? me.gear);
    }
    // a pick (a slot tap, a key, the wheel) holds until the athlete has it: never lost to a paused frame, a countdown or a kneel
    if (leagueInput.gearPick) L.wantGear = leagueInput.gearPick;
    leagueInput.gearPick = null;
    if (L.wantGear === me.gear) L.wantGear = null;
    // Duck is a plain switch, nothing overhead can hold it down: the capsule is the standing one all along, so there is always room to stand.
    // Jump stands you up, and so does a kneel: back on your feet you are standing
    if (mobileControlState.jump || (me.state !== 'play' && L.wasPlaying)) leagueInput.crouch = false;
    L.wasPlaying = me.state === 'play';
    const desk = leagueInput.desk !== L.desk;
    L.desk = leagueInput.desk;
    const input: PlayerInput = {
      x: livePlayer.x,
      y: Math.max(0, feetY),
      z: livePlayer.z,
      heading,
      aim,
      fire: firing,
      gear: L.wantGear,
      desk,
      crouch: leagueInput.crouch,
      highFive: leagueInput.highFive,
      assist: tune.assist,
      lock: L.locked,
    };
    let events: MatchEvent[] = [];
    if (runsHere) {
      // solo or the host: the match runs here, with every guest's latest input; a guest left alone by the host runs its own seat
      if (dt > 0) {
        if (meId === 0) stepMatch(m, dt, input, remoteInputs);
        else stepMatch(m, dt, null, { ...remoteInputs, [meId]: input });
        for (const r of Object.values(remoteInputs)) r.desk = false;
      }
      events = m.events.splice(0);
      if (squad.get().role === 'host') {
        L.outEvents.push(...events);
        if (clock.elapsedTime - L.snapAt >= 1 / SNAP_RATE) {
          L.snapAt = clock.elapsedTime;
          sendSnapshot(snapshotOf(m, L.outEvents));
          L.outEvents = [];
        }
      }
    } else {
      // a guest: its own feet are its controller's; everything else is the host's, eased between snapshots
      me.x = input.x;
      me.y = input.y;
      me.z = input.z;
      if (me.state === 'play' && me.aim <= 0) me.heading = heading;
      // the snapshots leave these two out (they would lag behind the thumb): what this screen asked for is what it shows
      me.crouch = me.state === 'play' && input.crouch;
      if (input.gear) me.gear = input.gear;
      L.deskLatch ||= input.desk;
      if (clock.elapsedTime - L.inputAt >= 1 / INPUT_RATE) {
        L.inputAt = clock.elapsedTime;
        sendInput({ ...input, gear: me.gear, desk: L.deskLatch }); // the gear every time: a pick between two sends is not lost
        L.deskLatch = false;
      }
      while (snapInbox.length) {
        const snap = snapInbox.shift()!;
        events.push(...applySnapshot(m, snap, meId, targets, L.fresh));
        L.fresh = false;
      }
      easeGuest(m, meId, targets, dt || delta);
      m.events.length = 0;
    }

    // ---- what happened: sounds, the feed, the player's own moments
    const near = (x: number, z: number, r: number) => Math.hypot(x - livePlayer.x, z - livePlayer.z) < r;
    const line = (kind: MatchFeedLine['kind'], who: number, by: number, gear?: MatchFeedLine['gear'], seconds = FEED_SECONDS) => {
      const w = m.athletes[who];
      const b = m.athletes[by];
      if (!w || !b || options.feedDemo) return;
      L.feed.push({ id: ++L.feedId, kind, who: w.name, whoTeam: w.team, by: b.name, byTeam: b.team, gear, whoYou: who === meId, byYou: by === meId, until: clock.elapsedTime + seconds, seconds });
      if (L.feed.length > FEED_LINES) L.feed.shift();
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
          if (!a) break;
          const mine = e.who === meId;
          if (mine) kickHands(handFeel, e.gear);
          if (e.gear === 'paper' && (mine || near(a.x, a.z, 9))) sfx.twang();
          else if (e.gear === 'balloon' && (mine || near(a.x, a.z, 9))) sfx.lob();
          else if (e.gear === 'bottle' && (mine || near(a.x, a.z, 7)) && clock.elapsedTime - L.squirt > 0.12) {
            L.squirt = clock.elapsedTime;
            sfx.squirt();
          }
          break;
        }
        case 'land':
          if (e.by === meId && e.who !== meId) {
            L.landed++;
            sfx.marker(addPop(L.pops, e.who, e.amount, e.x, e.y, e.z, clock.elapsedTime).hits);
          }
          if (e.who === meId) {
            jolt(handFeel, e.amount);
            // ink on the glasses: a big splash, or the last one you can take
            if (e.amount > 4 || me.clean < 25) inkOnGlass.set({ id: ++L.inkId, heavy: e.amount > 9, spot: L.inkId % 4, colour: SPLASH[me.splashedBy] });
            sfx.splat(e.amount > 10);
            sfx.buzz(18);
            // where it came from, as the view sees it: 0 straight ahead, positive to the right
            const b = m.athletes[e.by] ?? me;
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
          roamAmbience.cheer();
          if (e.by === meId) {
            sfx.tagged();
            const w = m.athletes[e.who];
            if (w) soakPop(L.pops, e.who, w.x, w.y + 1.3, w.z, clock.elapsedTime);
            const call = soakCall(L.streak, clock.elapsedTime);
            if (call) {
              callout.set({ id: ++L.callId, kind: call });
              sfx.streak(L.streak.chain > 1 ? L.streak.chain : 4);
            }
          }
          if (e.who === meId) {
            streakLost(L.streak);
            L.soaked++;
            sfx.soaked();
            sfx.buzz(120);
          }
          line('soak', e.who, e.by, e.gear);
          break;
        case 'highFive':
          if (e.who === meId || e.by === meId || (m.athletes[e.who] && near(m.athletes[e.who].x, m.athletes[e.who].z, 14))) sfx.highFive();
          line('highFive', e.who, e.by);
          break;
        case 'respawn':
          if (e.who === meId) {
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
          line('crateReady', meId, meId, undefined, CRATE_NOTICE_SECONDS);
          break;
        case 'crate':
          sfx.crate(true);
          line('crate', e.who, e.who);
          break;
        case 'desk':
          if (e.who === meId || (m.athletes[e.who] && near(m.athletes[e.who].x, m.athletes[e.who].z, 12))) sfx.desk(true);
          break;
        case 'deskHit':
          if (e.folded) sfx.desk(false);
          break;
        case 'over':
          sfx.whistle(true);
          sfx.result(e.winner === me.team);
          signalTask('league'); // Today on Campus: a match played to the end, won or not
          break;
      }
    }
    drawPops(L.pops, camera, size, clock.elapsedTime);
    // the crosshair opens with the kick and closes again
    if (reticle.el && Math.abs(handFeel.bloom - reticle.bloom) > 0.2) {
      reticle.bloom = handFeel.bloom;
      reticle.el.style.setProperty('--bloom', `${handFeel.bloom.toFixed(1)}px`);
    }
    // ---- the player's body and pace
    if (me.state === 'play' && (me.aim > 0 || input.fire || events.some((e) => e.kind === 'fire' && e.who === meId))) L.armUntil = clock.elapsedTime + ARM_HOLD;
    const raised = me.state === 'play' && (me.aim > 0 || input.fire || leagueAim.zoom || clock.elapsedTime < L.armUntil);
    // the arc of the next throw while the arm is up, with the aim help in it: what it shows is where the splash goes
    const showArc = raised && m.phase === 'play' && me.gear !== 'bottle';
    visuals.update(m, events, dt, clock.elapsedTime, { lock: L.locked, arc: showArc ? flightPath(m, me, ...launchAim(m, me, input)) : null, eyes: liveView.eyes > 0.5 });
    const g = GEAR[me.gear];
    Object.assign(leagueBody, {
      on: true,
      crouch: me.crouch && me.state === 'play' ? 1 : 0,
      down: me.state !== 'play',
      gear: me.gear,
      // up to aim, kept up a moment after the last splash, then let down (AvatarKit eases both ways)
      arm: raised ? 4.5 : 1,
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
      const helper = me.state === 'down' ? m.athletes.find((h) => h.helping === meId) : undefined;
      const mvp = mvpOf(m);
      const view: MatchView = {
        phase: m.phase,
        countdown: Math.ceil(m.countdown),
        clock: Math.ceil(m.clock),
        target: m.target,
        score: { ...m.score },
        you: {
          clean: Math.round(me.clean),
          state: me.state,
          timer: Math.ceil(me.timer),
          lifted: me.lifted / MATCH.highFive.hold,
          gear: me.gear,
          tank: me.tank / GEAR.bottle.tank!.size,
          balloons: me.balloons,
          // how far along each piece of gear is to being ready again (1 ready): the band's draw, the tank, the next balloon
          ready: {
            paper: me.gear === 'paper' ? Math.round((1 - Math.max(0, me.cool) / GEAR.paper.cooldown) * 20) / 20 : 1,
            bottle: Math.round((me.tank / GEAR.bottle.tank!.size) * 20) / 20,
            balloon: me.balloons >= GEAR.balloon.charges!.size ? 1 : Math.round(((me.balloons + me.balloonClock / GEAR.balloon.charges!.every) / GEAR.balloon.charges!.size) * 20) / 20,
          },
          picking: L.wantGear,
          desks: me.desks,
          deskReady: me.desks < MATCH.desk.charges ? 1 - me.deskClock / MATCH.desk.every : 1,
          dashReady: Math.round(dashReady(dash) * 20) / 20,
          boost: Math.ceil(me.boost),
          crouch: me.crouch,
          zoom: leagueAim.zoom,
          locked: L.locked >= 0,
          canLift: down ? down.name : null,
          lifting: down ? down.lifted / MATCH.highFive.hold : 0,
          ...(helper ? { helper: helper.name } : {}),
        },
        landed: L.landed,
        incoming: L.incoming.map(({ until: _u, ...i }) => i),
        soaked: L.soaked,
        feed: L.feed.map(({ until: _u, ...f }) => f),
        over:
          m.phase === 'over' && m.winner
            ? {
                winner: m.winner,
                mvp: { name: mvp.name, team: mvp.team, tags: mvp.stats.tags, hits: mvp.stats.hits, highFives: mvp.stats.highFives, you: mvp.id === meId },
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

  if (!visuals) return null;
  return (
    <group>
      <primitive object={visuals.group} />
      {blockers.map((k) => {
        const geo = geometries.current.get(k);
        return geo ? (
          <StaticCollider key={k} BVHOptions={BVH_OPTIONS} bvhName="league-blocker">
            <mesh geometry={geo} visible={false}>
              <meshBasicMaterial />
            </mesh>
          </StaticCollider>
        ) : null;
      })}
    </group>
  );
}

