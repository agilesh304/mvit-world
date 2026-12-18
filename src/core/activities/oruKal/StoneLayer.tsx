import { CINE } from '../../../teaser/cine';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { sfx } from '../../audio/sfx';
import { heroActions } from '../../characters/heroRig';
import { livePlayer } from '../../controller/livePlayer';
import { aimSway } from '../../data/freshness';
import type { TwoVoices } from '../../data/types';
import type { CampusNPC } from '../../npcs/mockRoster';
import { DetailZone, tagZone } from '../../perf/detailZones';
import { liveBody } from '../../presence/flair';
import { ORU_KAL_LINES } from './index';
import { beginRun, stoneGame, stoneNear } from './live';
import {
  KICK, RETURN_SECONDS, kickable, STONE, SWAY_SHARE, atRest, atStart, countKick, kick, kickYaw, newStone, onRoad, speedOf, stepRun, stepStone, strikes,
  type StrikeWindow,
} from './rules';
import { MARK_HEIGHT, ROAD_Y, STONE_LIFT, createStoneMarks, createStoneMesh, stoneZone } from './stoneMesh';
import { selfieHidesOverlays } from '../../selfie/selfie';

interface StoneLayerProps {
  /** an Oru Kal session is on (App's activity) */
  running: boolean;
  /** A window covers the campus: the stone and the run stand still, Kick does nothing */
  paused: boolean;
  /** 0..1 from freshness.ts `steadiness`: a tired kick wanders a little */
  steady: number;
  liveNpcPositionsRef: React.MutableRefObject<Array<{ npc: CampusNPC; x: number; z: number }>>;
  /** The first kick off the chalk cross: App starts the activity if nothing else runs. false = not started (the kick is just a kick) */
  onKickOff: () => boolean;
  say: (title: TwoVoices, body: TwoVoices) => void;
}

/** Close enough to the stone for the Kick button (units) */
const NEAR = 4.5;
/** Students nearer the stone than this are checked for feet */
const FEET_SCAN = 4;
const BUMP_LINE_EVERY = 10;
/** A run that has no session after this long is over (the session ended, or never began) */
const SESSION_GRACE = 1500;

const _axis = new THREE.Vector3();
const _spin = new THREE.Quaternion();

/** `?stone=x,z` puts the stone there for a shot */
function shotStone(): { x: number; z: number } | null {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('stone')?.split(',').map(Number);
  return v && v.length === 2 && v.every(Number.isFinite) ? { x: v[0], z: v[1] } : null;
}

/**
 * The stone on the avenue, in or out of a run: drawn near the course, moved every frame, kicked by K or the Kick button
 * (`heroActions.kick`, which also swings the hero's leg). Mounted with the campus (not in Ground League).
 */
export const StoneLayer: React.FC<StoneLayerProps> = ({ running, paused, steady, liveNpcPositionsRef, onKickOff, say }) => {
  // one zone for both meshes, moved with the stone every frame
  const spec = useMemo(stoneZone, []);
  const stoneMesh = useMemo(() => tagZone(createStoneMesh(), spec), [spec]);
  const marks = useMemo(() => {
    const m = createStoneMarks();
    tagZone(m.mesh, spec);
    return m;
  }, [spec]);
  const zone = useMemo(() => new DetailZone(spec), [spec]);
  const live = useRef({ running, paused, steady, onKickOff, say });
  live.current = { running, paused, steady, onKickOff, say };
  const st = useRef({
    seen: heroActions.kick,
    window: null as StrikeWindow | null,
    speed: 0,
    px: NaN,
    pz: NaN,
    lastBump: -Infinity,
    clock: 0,
    /** a stone put somewhere for a shot (`?stone=`) stays there */
    pinned: false,
    mark: 0,
    /** seconds a stone has rested away from the cross, out of a run */
    loose: 0,
  });
  const feet = useRef<Array<{ x: number; z: number }>>([]);

  useEffect(() => {
    const at = shotStone();
    if (at) {
      Object.assign(stoneGame.stone, newStone(), at);
      st.current.pinned = true;
    }
  }, []);
  useEffect(
    () => () => {
      stoneMesh.geometry.dispose();
      (stoneMesh.material as THREE.Material).dispose();
      marks.mesh.geometry.dispose();
      (marks.mesh.material as THREE.Material).dispose();
      stoneNear.set(false);
    },
    [stoneMesh, marks]
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    const { stone } = stoneGame;
    const L = live.current;
    s.clock += dt;

    // how fast the player moves, from where the body is drawn (a jump across the map is not a speed)
    const px = livePlayer.x;
    const pz = livePlayer.z;
    if (dt > 0 && Number.isFinite(s.px)) {
      const v = Math.hypot(px - s.px, pz - s.pz) / dt;
      if (v < 30) s.speed += (v - s.speed) * (1 - Math.exp(-14 * dt));
      else s.speed = 0;
    }
    s.px = px;
    s.pz = pz;

    // a run outlives its session only for a moment (the session mounts a frame after the first kick). One that went cold, was left or
    // was ended by travel sends the stone straight back to the cross (what its line says); a won one leaves it in the ring a moment
    if (stoneGame.run && !L.running && performance.now() - stoneGame.startedAt > SESSION_GRACE) {
      if (stoneGame.run.phase !== 'won' && !s.pinned) Object.assign(stone, newStone());
      stoneGame.run = null;
    }
    const run = stoneGame.run;
    const toStone = Math.hypot(px - stone.x, pz - stone.z);

    // Kick: every press opens a strike window (rules.ts KICK); a press while seated or behind a window is ignored
    if (heroActions.kick !== s.seen) {
      s.seen = heroActions.kick;
      if (!L.paused && liveBody.sit < 0.5) s.window = { t: 0 };
    }
    if (s.window && !L.paused) {
      s.window.t += dt;
      const yaw = liveBody.yaw;
      // only a stone on the cross or in a run answers; off the cross with another errand running, nothing starts and nothing moves
      if (kickable(run, stone) && strikes(s.window, stone, px, pz, yaw, s.speed) && (run || L.onKickOff())) {
        s.window = null;
        const sway = aimSway(L.steady, s.clock) * SWAY_SHARE;
        if (run) countKick(run, stone);
        const power = kick(stone, kickYaw(yaw, stone, sway), s.speed);
        sfx.stoneKick(power);
        sfx.buzz(12);
        if (!run) beginRun(1);
      } else if (s.window.t >= KICK.window) {
        s.window = null;
        if (toStone < NEAR) sfx.whiff(); // K pressed anywhere else on campus is silent
      }
    }

    if (!L.paused) {
      // students' feet near the stone
      const f = feet.current;
      f.length = 0;
      if (speedOf(stone) > 0) for (const p of liveNpcPositionsRef.current) if (Math.abs(p.x - stone.x) < FEET_SCAN && Math.abs(p.z - stone.z) < FEET_SCAN) f.push(p);
      const ev = stepStone(stone, dt, f);
      if (ev.tap) sfx.stoneTap(ev.tap);
      if (ev.bumped) {
        sfx.stoneTap(0.6);
        if (s.clock - s.lastBump > BUMP_LINE_EVERY) {
          s.lastBump = s.clock;
          L.say(ORU_KAL_LINES.bump.title, ORU_KAL_LINES.bump.body);
        }
      }
      if (run) {
        const e = stepRun(run, stone, dt, toStone);
        if (e === 'drop') {
          sfx.drop();
          L.say(ORU_KAL_LINES.drop.title, ORU_KAL_LINES.drop.body);
        }
      } else if (!s.pinned && !atStart(stone) && atRest(stone)) {
        // out of a run, a stone resting anywhere but the cross (in the ring after a win) goes back to it
        s.loose += dt;
        if (s.loose >= RETURN_SECONDS) Object.assign(stone, newStone());
      } else s.loose = 0;
      // Kick (button and K hint) only where a kick counts: in a run, or by the stone on its cross
      stoneNear.set(run ? run.phase === 'running' : toStone < NEAR && atStart(stone));
    }

    // draw
    spec.x = stone.x;
    spec.z = stone.z;
    const drawn = zone.update().drawn;
    stoneMesh.visible = drawn;
    marks.mesh.visible = drawn;
    if (!drawn) return;
    const v = speedOf(stone);
    if (v > 0 && dt > 0) {
      // roll about the axis across the way it goes
      _axis.set(stone.vz, 0, -stone.vx).normalize();
      _spin.setFromAxisAngle(_axis, (v * dt) / (STONE.radius * 2.5)); // a flat chip tumbles, slower than a ball would roll
      stoneMesh.quaternion.premultiply(_spin);
    }
    // sunk a touch off the road, where it sits in grass and dust
    const sink = onRoad(stone.x, stone.z) ? 0 : 0.04;
    stoneMesh.position.set(stone.x, ROAD_Y + STONE_LIFT + stone.y - sink, stone.z);
    marks.uniforms.uStone.value.set(stone.x, stone.z);
    // films (`?cine=1`) and selfies show the stone and the chalk, never the game's yellow ring and chevron
    const clear = CINE || selfieHidesOverlays();
    marks.uniforms.uRing.value = clear ? 0 : run?.phase === 'running' ? 0.6 + 0.4 * Math.sin(s.clock * 5) : stoneNear.get() ? 0.95 : 0.6;
    // the chevron over it while you are by it or in a run: a stone at your feet is behind your body from the follow camera
    s.mark += ((stoneNear.get() && !clear ? 1 : 0) - s.mark) * (1 - Math.exp(-8 * dt));
    marks.uniforms.uMark.value.set(MARK_HEIGHT + stone.y + 0.07 * Math.sin(s.clock * 3.2), s.mark);
  });

  return (
    <>
      <primitive object={stoneMesh} />
      <primitive object={marks.mesh} />
    </>
  );
};
