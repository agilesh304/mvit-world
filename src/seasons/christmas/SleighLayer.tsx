import React, { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { Vector3 } from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { sfx } from '../../core/audio/sfx';
import { livePlayer } from '../../core/controller/livePlayer';
import { useCopy } from '../../core/copy/VibeContext';
import { isPreviewHost } from '../../core/net/host';
import { crowd } from '../../core/presence/campusNet';
import { GIFT_ACT, type SleighSpot } from '../../core/presence/crowd';
import { SEATED_LIFT } from '../../core/characters/avatarMesh';
import { sharedUniforms } from '../../core/world/materials';
import { createSleighMesh, placeSleigh } from './sleighMesh';
import {
  BOARD,
  BOARD_AT,
  BOARD_CLOSE,
  BOARD_REACH,
  GIFT,
  LIFT_Y,
  PAD,
  SEAT_COUNT,
  SLEIGH_SIZE,
  SLEIGH_VIEW_OFF,
  captionAt,
  daysToTakeOff,
  flightAt,
  newSleighPose,
  sameSleighView,
  seatPlace,
  sleighClock,
  sleighBridge,
  sleighLive,
  sleighNow,
  sleighPhase,
  sleighPoint,
  sleighView,
  type SeatPlace,
  type SleighPhase,
  type SleighStage,
  type SleighView,
} from './sleighRide';

/** The sign by the pad shows within this distance; the bells carry this far (softer past half of it) */
const SIGN_REACH = 30;
const BELL_REACH = 48;
/** While riding, a soft jingle this often */
const JINGLE_EVERY = 9;
/** The sign: behind the sleigh's tail, a little up */
const SIGN_AT = sleighPoint(newSleighPose(), 0, 2.7, SLEIGH_SIZE.back - 0.9, { x: 0, y: 0, z: 0 });

/**
 * Where the sign's plate goes on the screen: over its point on the sleigh, as drei does, but never above the HUD's status strip (coins,
 * sound, settings), so on a short landscape phone it can't ride up into the top bar. The strip's edge is read twice a second, not every frame
 */
const _sign = new Vector3();
const hudFloor = { y: 0, at: -1e9 };
const SIGN_GAP = 22; // half the plate's height and a little air
function signPlace(el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }): [number, number] {
  _sign.setFromMatrixPosition(el.matrixWorld).project(camera);
  const now = performance.now();
  if (now - hudFloor.at > 500) {
    hudFloor.at = now;
    const strip = typeof document === 'undefined' ? null : document.querySelector('.hud-top-strip');
    hudFloor.y = strip ? strip.getBoundingClientRect().bottom + SIGN_GAP : 0;
  }
  return [((_sign.x + 1) * size.width) / 2, Math.max(((1 - _sign.y) * size.height) / 2, hudFloor.y)];
}

/**
 * Santa's Sleigh Ride on the campus (sleighRide.ts): the sleigh (one draw call, never in the shadow pass), its riders seated on it on this
 * screen (presence/crowd.ts `sleighSeat`), the gifts dropped from it, the bells, the sign by the pad, and `sleighView` for App's buttons
 */
const SleighLayer: React.FC<{ highDetail?: boolean }> = ({ highDetail = false }) => {
  const copy = useCopy().sleigh;
  // `?sleigh=` and `?sleighat=`: Preview and local hosts only, the live site goes by the date
  const search = typeof window !== 'undefined' && isPreviewHost() ? window.location.search : '';
  const [phase, setPhase] = useState<SleighPhase>(() => sleighPhase(Date.now(), search));
  const sleigh = useMemo(() => createSleighMesh(highDetail), [highDetail]);
  const pose = useMemo(() => newSleighPose(), []);
  const state = useRef({ stage: '' as SleighStage | '', since: 0, check: 0, jingle: 0, slot: 0, gallop: 0, signNear: false });
  /** Each gift-dropping rider's bubble age last frame: a younger one is a new bubble, so one act drops one gift */
  const gifts = useRef(new Map<string, number>());
  const [signNear, setSignNear] = useState(false);
  const [view, setView] = useState<SleighView>(SLEIGH_VIEW_OFF);

  // `?sleighat=0..1`: the lap held at one moment, for shots
  useEffect(() => {
    const at = new URLSearchParams(search).get('sleighat');
    if (at !== null && Number.isFinite(Number(at))) sleighClock.hold = Math.max(0, Math.min(1, Number(at)));
    return () => {
      sleighClock.hold = -1;
    };
  }, [search]);

  useEffect(() => () => (sleigh.mesh.material as THREE.Material).dispose(), [sleigh]);

  // remote riders seated on this screen's sleigh; shown at all only while it flies here today
  useEffect(() => {
    const at: SeatPlace = { x: 0, y: 0, z: 0, yaw: 0 };
    const p = newSleighPose();
    crowd.sleighShown = phase === 'live';
    crowd.sleighSeat =
      phase === 'live'
        ? (seat: number, out: SleighSpot) => {
            seatPlace(flightAt(sleighNow(), p), seat, at);
            out.x = at.x;
            out.y = at.y + SEATED_LIFT;
            out.z = at.z;
            out.yaw = at.yaw;
            return out;
          }
        : null;
    sleighBridge.taken = () => {
      const taken = new Set<number>();
      for (const r of crowd.people.values()) if (r.placed && !r.away && r.sleighSeat >= 0) taken.add(r.sleighSeat);
      return taken;
    };
    return () => {
      crowd.sleighShown = false;
      crowd.sleighSeat = null;
      sleighBridge.taken = () => new Set();
      sleighView.set(SLEIGH_VIEW_OFF);
    };
  }, [phase]);

  /** A gift leaves seat `seat`'s place on the sleigh, carried on at some of its speed, falling to the ground */
  const drop = (seat: number) => {
    const s = state.current;
    const at = seatPlace(pose, seat, { x: 0, y: 0, z: 0, yaw: 0 });
    const k = s.slot++ % GIFT.slots;
    const carry = pose.stage === 'fly' ? pose.speed * 0.55 : 0;
    sleigh.uniforms.uGift.value[k].set(at.x, at.y + 0.6, at.z, sharedUniforms.uTime.value);
    sleigh.uniforms.uGiftV.value[k].set(Math.sin(pose.yaw) * carry, Math.cos(pose.yaw) * carry, 0, 0);
  };
  const dropRef = useRef(drop);
  dropRef.current = drop;
  useEffect(() => {
    sleighBridge.dropGift = () => {
      if (sleighLive.on) dropRef.current(sleighLive.seat);
    };
    return () => {
      sleighBridge.dropGift = () => {};
    };
  }, []);

  useFrame((_, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.1);
    s.check += dt;
    if (s.check > 30) {
      s.check = 0;
      const next = sleighPhase(Date.now(), search);
      if (next !== phase) setPhase(next);
    }
    sleigh.mesh.visible = phase !== 'off';
    if (phase === 'off') return;
    const p = flightAt(sleighNow(), pose, phase !== 'live');
    placeSleigh(sleigh, p);
    const air = p.stage === 'fly' ? 1 : Math.max(0, Math.min(1, ((p.y - PAD.y) / LIFT_Y) * 1.5));
    sleigh.uniforms.uAir.value = air;
    s.gallop += dt * (5 + p.speed * 0.35) * air;
    sleigh.uniforms.uGallop.value = s.gallop % (Math.PI * 200);

    const far = Math.hypot(livePlayer.x - p.x, livePlayer.y - p.y, livePlayer.z - p.z);
    // the bells at take-off and landing (anyone near, or on it), and now and then on the way round for its riders
    if (p.stage !== s.stage) {
      if (s.stage && (p.stage === 'lift' || p.stage === 'land') && (sleighLive.on || far < BELL_REACH)) sfx.sleighBells(true, !sleighLive.on && far > BELL_REACH / 2);
      s.stage = p.stage;
      s.jingle = 0;
    }
    if (sleighLive.on && p.stage === 'fly' && (s.jingle += dt) > JINGLE_EVERY) {
      s.jingle = 0;
      sfx.sleighBells(false, true);
    }

    // a rider's gift: dropped from their seat as this screen flies it, once for each bubble
    for (const r of crowd.people.values()) {
      const fresh = phase === 'live' && r.sleighSeat >= 0 && !r.away && r.said === GIFT_ACT && r.saidAgo < 1;
      if (!fresh) {
        gifts.current.delete(r.id);
        continue;
      }
      const last = gifts.current.get(r.id);
      if (last === undefined || r.saidAgo < last) drop(r.sleighSeat);
      gifts.current.set(r.id, r.saidAgo);
    }

    // the sign comes up near the pad
    const toPad = Math.hypot(livePlayer.x - PAD.x, livePlayer.z - PAD.z);
    const near = toPad < SIGN_REACH && !sleighLive.on;
    if (near !== s.signNear) {
      s.signNear = near;
      setSignNear(near);
      if (near) setView(sleighView.get());
    }

    // what App offers and shows, when it changes
    const taken = sleighBridge.taken();
    if (sleighLive.on && sleighLive.seat >= 0) taken.add(sleighLive.seat);
    const next: SleighView = {
      phase,
      stage: p.stage,
      left: p.stage === 'board' ? Math.max(0, Math.ceil(BOARD - BOARD_CLOSE - p.t)) : 0,
      free: SEAT_COUNT - taken.size,
      near: Math.hypot(livePlayer.x - BOARD_AT.x, livePlayer.z - BOARD_AT.z) < BOARD_REACH && livePlayer.y < 3,
      lap: p.lap,
      caption: sleighLive.on ? captionAt(p) : null,
    };
    if (!sameSleighView(next, sleighView.get())) {
      sleighView.set(next);
      if (s.signNear) setView(next);
    }
  });

  if (phase === 'off') return null;
  const line =
    phase === 'soon'
      ? copy.soon(Math.max(1, daysToTakeOff(Date.now())))
      : phase === 'parked'
        ? copy.parked
        : view.stage === 'board' && view.left > 0
          ? copy.boarding(view.left, view.free)
          : copy.flying;
  return (
    <group>
      <primitive object={sleigh.mesh} />
      {signNear && (
        <Html center position={[SIGN_AT.x, SIGN_AT.y, SIGN_AT.z]} calculatePosition={signPlace} zIndexRange={[9, 0]} pointerEvents="none">
          <span className="name-plate sleigh-sign" title={line}>
            {line}
          </span>
        </Html>
      )}
    </group>
  );
};

export default SleighLayer;
