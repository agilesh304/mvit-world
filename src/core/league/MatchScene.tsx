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
import { createMatch, handY, liftable, lob, mvpOf, nextGear, stepMatch, type MatchEvent, type MatchState, type PlayerInput } from './leagueMatch';
import { leagueBody, leagueInput, leagueMove, leagueView, type LeagueMove, type MatchFeedLine, type MatchView } from './leagueLive';
import type { LeagueOptions } from './leagueState';

/** The capsule's middle floats this far above the feet (AvatarKit's PLAYER_REST_HEIGHT) */
const REST = 0.825;
/** Aim help, radians either side of the middle of the picture: a thumb gets more than a mouse */
const ASSIST = { touch: 0.24, mouse: 0.09 };
const FEED_SECONDS = 6;

const _dir = new THREE.Vector3();
const _from = new THREE.Vector3();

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

  const local = useRef({ desk: leagueInput.desk, gearNext: leagueInput.gearNext, again: leagueInput.again, view: 0, feed: [] as Array<MatchFeedLine & { until: number }>, feedId: 0, landed: 0, soaked: 0, lastView: '', lastMove: '', squirt: 0, blockKey: '' });

  // the mouse: hold the left button on the picture to splash (dragging still turns the view)
  useEffect(() => {
    const dom = gl.domElement;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) leagueInput.fireMouse = true;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) leagueInput.fireMouse = false;
    };
    const letGo = () => {
      leagueInput.fireMouse = false;
      leagueInput.fire = false;
      leagueInput.highFive = false;
    };
    dom.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('blur', letGo);
    return () => {
      dom.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, [gl]);

  // keys: F splash (held), 1 2 3 gear, Q next gear, C duck, G desk, E High-Five (held)
  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyF') leagueInput.fire = true;
      if (e.code === 'KeyE') leagueInput.highFive = true;
      if (e.repeat) return;
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') leagueInput.gearPick = GEAR_ORDER[Number(e.code.slice(5)) - 1];
      if (e.code === 'KeyQ') leagueInput.gearNext++;
      if (e.code === 'KeyC') leagueInput.crouch = !leagueInput.crouch;
      if (e.code === 'KeyG') leagueInput.desk++;
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') leagueInput.fire = false;
      if (e.code === 'KeyE') leagueInput.highFive = false;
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

    // ---- the player's input
    camera.getWorldDirection(_dir);
    const heading = Math.atan2(_dir.x, _dir.z);
    const feetY = livePlayer.y - REST;
    // where the middle of the picture lands: past the player, on the first cover or the ground, at most 40 away
    const lead = Math.max(0, camera.position.distanceTo(livePlayer) * 0.9);
    _from.copy(camera.position).addScaledVector(_dir, lead);
    const far = 40;
    let t = m.world.cover.hit(_from.x, _from.y, _from.z, _from.x + _dir.x * far, _from.y + _dir.y * far, _from.z + _dir.z * far).t;
    if (_dir.y < -1e-3) t = Math.min(t, (_from.y - 0.05) / (-_dir.y * far));
    t = Math.min(1, t);
    const tx = _from.x + _dir.x * far * t;
    const ty = _from.y + _dir.y * far * t;
    const tz = _from.z + _dir.z * far * t;
    const hx = livePlayer.x + Math.sin(heading) * 0.34 + Math.cos(heading) * 0.16;
    const hz = livePlayer.z + Math.cos(heading) * 0.34 - Math.sin(heading) * 0.16;
    const aim = lob(me.gear, tx - hx, ty - handY(me), tz - hz);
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
      fire: leagueInput.fire || leagueInput.fireMouse || options.firing === true,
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
      arm: me.aim > 0 || input.fire ? 4.5 : 1,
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
          canLift: down ? down.name : null,
          lifting: down ? down.lifted / MATCH.highFive.hold : 0,
          ...(helper ? { helper: helper.name } : {}),
        },
        landed: L.landed,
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

